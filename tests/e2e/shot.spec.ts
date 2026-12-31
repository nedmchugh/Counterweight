import { type Page, expect, test as base } from '@playwright/test';
import { EARLY, LATE } from '../../src/narrator/lines';

interface Hook {
  useSteppedClock(): void;
  step(ms: number, frameMs?: number): void;
  setSeed(seed: number): void;
  open(id: number): void;
  show(): void;
  read(): {
    level: number;
    state: string;
    paused: boolean;
    muted: boolean;
    simTime: number;
    results: { outcome: string; automatic: boolean; distance: number; release: { time: number } }[];
    window: { from: number; to: number } | null;
    timeScale: number;
    integrity: number;
    shotsLeft: number;
    stars: number;
  };
}
declare global {
  interface Window {
    __game: Hook;
  }
}

/** Every test also fails on any console error or uncaught exception. */
const test = base.extend<{ page: Page }>({
  page: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await use(page);
    expect(errors).toEqual([]);
  },
});

const read = (page: Page) => page.evaluate(() => window.__game.read());
const step = (page: Page, ms: number) => page.evaluate((t) => window.__game.step(t), ms);
const state = async (page: Page) => (await read(page)).state;

async function open(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => '__game' in window);
  await page.evaluate(() => {
    window.__game.setSeed(1);
    window.__game.useSteppedClock();
  });
}

/** Through the menus with the keyboard alone, to a loaded machine. */
async function toReady(page: Page, stone?: number): Promise<void> {
  await open(page);
  for (const next of ['levelIntro', 'loadout']) {
    await page.keyboard.press('Space');
    await step(page, 20);
    expect(await state(page)).toBe(next);
  }
  if (stone) {
    await page.locator(`.panel [data-stone="${stone}"]`).click();
    await step(page, 20);
  }
  await page.keyboard.press('Space');
  await step(page, 20);
  expect(await state(page)).toBe('ready');
  await step(page, 1000);
}

async function shoot(page: Page, releaseSim: number | null): Promise<void> {
  await page.keyboard.press('Space');
  expect(await state(page)).toBe('swinging');
  if (releaseSim !== null) {
    await step(page, (releaseSim / (await read(page)).timeScale) * 1000);
    await page.keyboard.press('Space');
    expect(await state(page)).toBe('inFlight');
  }
  for (let i = 0; i < 40 && (await state(page)) !== 'shotResult'; i++) await step(page, 500);
  expect(await state(page)).toBe('shotResult');
  // Outlast the guard that ignores leftover presses.
  await step(page, 500);
}

async function middle(page: Page): Promise<number> {
  const w = (await read(page)).window!;
  return (w.from + w.to) / 2;
}

test('title to result with two Space presses, and a good release hits', async ({ page }) => {
  await toReady(page);
  await shoot(page, await middle(page));
  await expect(page.locator('.result')).toContainText('Struck');
  await expect(page.locator('.result')).toContainText('Release angle');
  expect((await read(page)).results[0]!.outcome).toBe('hit');
  expect((await read(page)).integrity).toBeLessThan(1);
});

test('early goes the wrong way, late falls short', async ({ page }) => {
  await toReady(page);
  await shoot(page, 0.6);
  await expect(page.locator('.result')).toContainText('too early');
  const said = async (): Promise<string> => (await page.locator('.unseen').textContent()) ?? '';
  const early = await said();
  expect(EARLY.some((line) => early.includes(line))).toBe(true);
  await page.keyboard.press('Space');
  await step(page, 1000);
  await shoot(page, (await middle(page)) + 0.12);
  await expect(page.locator('.result')).toContainText('too late');
  const late = await said();
  expect(LATE.some((line) => late.includes(line))).toBe(true);
  expect((await read(page)).results.map((r) => r.outcome)).toEqual(['backward', 'short']);
});

test('good shots breach the wall, and the level can be played again', async ({ page }) => {
  await toReady(page);
  while ((await state(page)) === 'ready') {
    await shoot(page, await middle(page));
    await page.keyboard.press('Space');
    await step(page, 1000);
  }
  expect(await read(page)).toMatchObject({ state: 'levelWon', stars: 3 });
  await expect(page.getByRole('heading', { name: 'The wall is breached' })).toBeVisible();
  await expect(page.getByRole('img', { name: '3 of 3 stars' })).toBeVisible();
  await page.getByRole('button', { name: 'Play again' }).click();
  await step(page, 100);
  expect(await read(page)).toMatchObject({ state: 'ready', integrity: 1, shotsLeft: 5 });
});

test('winning opens the next level, and a reload remembers it', async ({ page }) => {
  await toReady(page);
  while ((await state(page)) === 'ready') {
    await shoot(page, await middle(page));
    await page.keyboard.press('Space');
    await step(page, 1000);
  }
  await expect(page.getByRole('button', { name: 'Next castle' })).toBeFocused();
  await page.keyboard.press('Space');
  await step(page, 100);
  expect(await read(page)).toMatchObject({ level: 2, state: 'levelIntro' });
  await open(page);
  await expect(page.getByRole('button', { name: 'Continue the campaign' })).toBeVisible();
  await page.getByRole('button', { name: 'Map' }).click();
  await step(page, 20);
  await expect(page.getByRole('button', { name: /^2\. Rolling Hills/ })).toBeEnabled();
  await expect(page.getByRole('button', { name: /^3\. River Valley/ })).toBeDisabled();
});

test('settings persist, and progress can be erased only after confirming', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  await step(page, 20);
  await page.getByLabel('Assist mode').check();
  await step(page, 20);
  await page.getByLabel('Reduced motion').check();
  await step(page, 20);
  await open(page);
  expect((await read(page)).timeScale).toBeCloseTo(0.15);
  await page.getByRole('button', { name: 'Settings' }).click();
  await step(page, 20);
  await expect(page.getByLabel('Reduced motion')).toBeChecked();
  await page.getByRole('button', { name: 'Reset progress' }).click();
  await step(page, 20);
  await expect(page.getByRole('button', { name: 'Keep my progress' })).toBeFocused();
  await page.keyboard.press('Escape');
  await step(page, 20);
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
});

test('running out of shots offers a retry', async ({ page }) => {
  await toReady(page);
  while ((await state(page)) === 'ready') {
    await shoot(page, 0.2);
    await page.keyboard.press('Space');
    await step(page, 1000);
  }
  expect(await state(page)).toBe('levelLost');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeFocused();
  await page.keyboard.press('r');
  await step(page, 20);
  expect(await read(page)).toMatchObject({ state: 'ready', shotsLeft: 5 });
});

test('never pressing again still resolves', async ({ page }) => {
  await toReady(page);
  await shoot(page, null);
  expect((await read(page)).results[0]!.automatic).toBe(true);
});

test('holding Space does not run through the menus', async ({ page }) => {
  await open(page);
  await page.keyboard.down('Space');
  for (let i = 0; i < 10; i++) await page.keyboard.down('Space');
  await page.keyboard.up('Space');
  await step(page, 20);
  expect(await state(page)).toBe('levelIntro');
});

test('holding or mashing Space neither fires twice nor skips a state', async ({ page }) => {
  await toReady(page);
  await page.keyboard.down('Space');
  for (let i = 0; i < 10; i++) {
    await step(page, 50);
    await page.keyboard.down('Space');
  }
  expect(await state(page)).toBe('swinging');
  await page.keyboard.up('Space');
  await step(page, ((await middle(page)) / 0.25) * 1000 - 500);
  for (let i = 0; i < 6; i++) await page.keyboard.press('Space');
  expect(await state(page)).toBe('inFlight');
  for (let i = 0; i < 80 && (await state(page)) !== 'shotResult'; i++) await step(page, 250);
  await page.keyboard.press('Space');
  await step(page, 1000);
  expect((await read(page)).results).toHaveLength(1);
});

test('a different stone changes the result for the same timing', async ({ page }) => {
  await toReady(page);
  const at = await middle(page);
  await shoot(page, at);
  await page.keyboard.press('Space');
  await step(page, 1000);
  await page.locator('.picker [data-stone="10"]').click();
  await step(page, 20);
  await shoot(page, at);
  const [a, b] = (await read(page)).results;
  expect(Math.abs(a!.distance - b!.distance)).toBeGreaterThan(5);
});

test('pause, resume, mute, click to fire, and resize', async ({ page }) => {
  await toReady(page);
  await page.locator('canvas').click({ position: { x: 600, y: 300 } });
  expect(await state(page)).toBe('swinging');
  await step(page, 400);
  await page.keyboard.press('Escape');
  await step(page, 20);
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
  const before = (await read(page)).simTime;
  await step(page, 3000);
  expect((await read(page)).simTime).toBeCloseTo(before, 6);
  await page.keyboard.press('Space');
  await step(page, 100);
  const after = await read(page);
  expect(after).toMatchObject({ state: 'swinging', paused: false });
  expect(after.simTime).toBeGreaterThan(before);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  expect((await read(page)).paused).toBe(true);
  await page.keyboard.press('m');
  expect((await read(page)).muted).toBe(true);
  await page.setViewportSize({ width: 1024, height: 640 });
  await step(page, 100);
  expect(await page.locator('canvas').evaluate((c) => c.clientWidth)).toBe(1024);
});

test.describe('on a touchscreen', () => {
  for (const [held, width, height] of [
    ['upright', 390, 740],
    ['sideways', 740, 340],
  ] as const) {
    test.describe(held, () => {
      test.use({ hasTouch: true, viewport: { width, height } });

      test('taps alone play a shot, and the buttons stay clear', async ({ page }) => {
        await open(page);
        for (const name of ['Begin the siege', 'Continue', 'To the field']) {
          await page.getByRole('button', { name }).tap();
          await step(page, 20);
        }
        await step(page, 1000);
        // A tap fails if anything else covers the button.
        await page.locator('.picker [data-stone="25"]').tap();
        await page.getByRole('button', { name: 'Pause' }).tap();
        await step(page, 20);
        expect(await read(page)).toMatchObject({ state: 'ready', paused: true });
        await page.getByRole('button', { name: 'Resume' }).tap();
        await step(page, 500);

        const coarse = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
        await expect(page.locator('.prompt')).toHaveText(
          `${coarse ? 'Tap' : 'Space'} to drop the counterweight`,
        );
        const at = await middle(page);
        await page.touchscreen.tap(width / 2, height / 2);
        expect(await state(page)).toBe('swinging');
        await step(page, (at / (await read(page)).timeScale) * 1000);
        await page.touchscreen.tap(width / 2, height / 2);
        expect(await state(page)).toBe('inFlight');
        for (let i = 0; i < 40 && (await state(page)) !== 'shotResult'; i++) await step(page, 500);
        expect((await read(page)).results[0]!.outcome).toBe('hit');
        await step(page, 500);
        // The cards let a tap through to the field.
        await page.locator('.speech').tap({ force: true });
        await step(page, 20);
        expect(await state(page)).toBe('ready');
      });
    });
  }
});

test('the real clock works too, by real key time stamps', async ({ page }) => {
  await page.goto('/');
  for (const name of ['Begin the siege', 'Continue', 'To the field']) {
    await page.getByRole('button', { name }).click();
  }
  await expect(page.getByText('Space to drop')).toBeVisible();
  // Outlast the guard against leftover presses.
  await expect
    .poll(async () => {
      if ((await state(page)) === 'ready') await page.keyboard.press('Space');
      return state(page);
    })
    .toBe('swinging');
  await expect.poll(async () => (await read(page)).simTime).toBeGreaterThan(0.5);
  await page.keyboard.press('Space');
  await expect(page.locator('.result')).toContainText('Release angle', { timeout: 30_000 });
});

test('the production build runs from a subpath without the test hook', async ({ page }) => {
  await page.goto('http://localhost:4174/counterweight/');
  await page.getByRole('button', { name: 'Begin the siege' }).click();
  await expect(page.getByRole('heading', { name: 'The Meadow' })).toBeVisible();
  expect(await page.evaluate(() => '__game' in window)).toBe(false);
});

for (let level = 1; level <= 10; level++) {
  test(`level ${level} loads cleanly and can be won`, async ({ page }) => {
    test.slow();
    await open(page);
    await page.evaluate((id) => window.__game.open(id), level);
    for (const name of ['Continue', 'To the field']) {
      await expect(page.getByRole('button', { name })).toBeFocused();
      await page.keyboard.press('Space');
      await step(page, 20);
    }
    await step(page, 1000);
    while ((await state(page)) === 'ready') {
      await shoot(page, await middle(page));
      await page.keyboard.press('Space');
      await step(page, 1000);
    }
    expect(await read(page)).toMatchObject({ level, state: 'levelWon' });
  });
}

test('stones too heavy for the machine are refused, with the reason', async ({ page }) => {
  await open(page);
  for (let i = 0; i < 2; i++) {
    await page.keyboard.press('Space');
    await step(page, 20);
  }
  const heavy = page.locator('.panel [data-stone="100"]');
  await expect(heavy).toBeDisabled();
  await expect(heavy).toContainText('Too heavy for the small machine');
});

test('reduced motion follows the system: whole lines at once, and no animation', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await expect(page.locator('html')).toHaveClass(/calm/);
  await page.keyboard.press('Space');
  await step(page, 20);
  const line = await page.locator('.unseen').textContent();
  expect(line!.length).toBeGreaterThan(20);
  await expect(page.locator('.panel .line')).toHaveText(line!);
});

test('the narrator types a line out, and skipping it fires nothing', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Space');
  await step(page, 100);
  const whole = (await page.locator('.unseen').textContent())!;
  expect((await page.locator('.panel .line').textContent())!.length).toBeLessThan(whole.length);
  await page.keyboard.press('Space');
  await step(page, 100);
  expect(await state(page)).toBe('loadout');
});

test('a finished campaign opens Endless Siege, which finds a siege of its own', async ({
  page,
}) => {
  const levels = Object.fromEntries(
    Array.from({ length: 10 }, (_, i) => [i + 1, { stars: 2, best: 500 }]),
  );
  await page.addInitScript(
    (save) => localStorage.setItem('counterweight.save', save),
    JSON.stringify({ version: 2, levels }),
  );
  await open(page);
  await page.getByRole('button', { name: 'Endless Siege' }).click();
  await step(page, 20);
  await expect(page.getByRole('heading', { name: 'The scouts are out' })).toBeVisible();
  await expect
    .poll(
      async () => {
        await step(page, 20);
        return state(page);
      },
      { timeout: 30_000 },
    )
    .toBe('levelIntro');
  expect((await read(page)).level).toBe(1001);
});

test('a corrupt save starts afresh instead of failing', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('counterweight.save', '{"version":2,"lev'));
  await open(page);
  await expect(page.getByRole('button', { name: 'Begin the siege' })).toBeVisible();
});

for (let level = 1; level <= 10; level++) {
  test(`level ${level} looks as it did`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'One browser is enough to notice a change in the art');
    await open(page);
    await page.evaluate((id) => {
      window.__game.open(id);
      window.__game.step(7000);
    }, level);
    await page.keyboard.press('Space');
    await step(page, 100);
    await page.keyboard.press('Space');
    await step(page, 4000);
    await page.evaluate(() => window.__game.show());
    await expect(page).toHaveScreenshot(`level-${level}.png`, {
      maxDiffPixelRatio: 0.03,
      // Without a GPU, a full picture can take a few seconds to settle.
      timeout: 30_000,
    });
  });
}
