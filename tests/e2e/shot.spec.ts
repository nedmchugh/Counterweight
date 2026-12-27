import { type Page, expect, test as base } from '@playwright/test';

interface Hook {
  useSteppedClock(): void;
  step(ms: number, frameMs?: number): void;
  read(): {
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
  await page.evaluate(() => window.__game.useSteppedClock());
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
  await expect(page.getByRole('status')).toContainText('Struck');
  await expect(page.getByRole('status')).toContainText('Release angle');
  expect((await read(page)).results[0]!.outcome).toBe('hit');
  expect((await read(page)).integrity).toBeLessThan(1);
});

test('early goes the wrong way, late falls short', async ({ page }) => {
  await toReady(page);
  await shoot(page, 0.6);
  await expect(page.getByRole('status')).toContainText('too early');
  await page.keyboard.press('Space');
  await step(page, 1000);
  await shoot(page, (await middle(page)) + 0.12);
  await expect(page.getByRole('status')).toContainText('too late');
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
  await page.keyboard.press('Space');
  await step(page, 100);
  expect(await read(page)).toMatchObject({ state: 'ready', integrity: 1, shotsLeft: 5 });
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
  for (let i = 0; i < 40 && (await state(page)) !== 'shotResult'; i++) await step(page, 250);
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
  await expect(page.getByRole('status')).toContainText('Release angle', { timeout: 30_000 });
});

test('the production build runs from a subpath without the test hook', async ({ page }) => {
  await page.goto('http://localhost:4174/counterweight/');
  await page.getByRole('button', { name: 'Begin the siege' }).click();
  await expect(page.getByRole('heading', { name: 'The Meadow' })).toBeVisible();
  expect(await page.evaluate(() => '__game' in window)).toBe(false);
});
