import './ui/style.css';
import { Sound } from './audio/sound';
import { GAME_NAME } from './config';
import { Game } from './game/game';
import { LEVELS } from './levels/data';
import { levelProblems } from './levels/schema';
import { initRubble } from './sim/castle';
import { Scene } from './render/scene';
import { Ui } from './ui/ui';

const byId = (id: string): HTMLElement => document.getElementById(id)!;

async function start(): Promise<void> {
  document.title = GAME_NAME;
  const level = LEVELS[0]!;
  const problems = levelProblems(level);
  if (problems.length > 0) throw new Error(`Level ${level.id}: ${problems.join('; ')}`);

  await initRubble();
  const game = new Game(level);
  const sound = new Sound();
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const scene = new Scene(game, () => calm.matches);
  await scene.init(byId('stage'));

  // Browser tests drive this clock by hand. Otherwise every time is the event's own time stamp.
  let stepped: number | null = null;
  const stampOf = (e: number): number => stepped ?? e;

  const ui: Ui = new Ui(byId('ui'), game, {
    begin: () => game.begin(),
    finishIntro: () => game.finishIntro(),
    confirmLoadout: (t) => game.confirmLoadout(stampOf(t)),
    chooseStone: (mass) => game.chooseStone(mass),
    retry: (t) => game.retry(stampOf(t)),
    resume: (t) => game.resume(stampOf(t)),
    toggleMute,
  });

  function toggleMute(): void {
    sound.setMuted(!sound.muted);
    ui.setMuted(sound.muted);
  }

  const inMenu = (): boolean =>
    game.paused || ['title', 'levelIntro', 'loadout', 'levelWon', 'levelLost'].includes(game.state);

  window.addEventListener('keydown', (e) => {
    sound.unlock();
    if (e.code === 'Space') {
      if (inMenu()) {
        // Let a focused button take the press, but never a key that is merely being held down.
        if (e.repeat || !(e.target instanceof HTMLButtonElement)) e.preventDefault();
        return;
      }
      e.preventDefault();
      if (!e.repeat) game.press(stampOf(e.timeStamp));
    } else if (!e.repeat && e.code === 'KeyM') {
      toggleMute();
    } else if (!e.repeat && e.code === 'KeyR' && !game.paused) {
      if (game.state === 'shotResult') game.press(stampOf(e.timeStamp));
      else game.retry(stampOf(e.timeStamp));
    } else if (!e.repeat && e.code === 'Escape') {
      if (game.paused) game.resume(stampOf(e.timeStamp));
      else if (!inMenu()) game.pause(stampOf(e.timeStamp));
    }
  });

  scene.canvas.addEventListener('pointerdown', (e) => {
    sound.unlock();
    if (e.button === 0 && !inMenu()) game.press(stampOf(e.timeStamp));
  });
  window.addEventListener('pointerdown', () => sound.unlock());
  window.addEventListener('blur', () => {
    if (!inMenu()) game.pause(stampOf(performance.now()));
  });

  const tick = (stamp: number, present = true): void => {
    const frame = game.frame(stamp);
    ui.update(frame);
    sound.update(frame, game.impact, game.paused);
    scene.draw(frame, stamp, present);
  };
  const loop = (stamp: number): void => {
    if (stepped === null) tick(stamp);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  if (__TEST_HOOK__) {
    (window as unknown as Record<string, unknown>).__game = {
      useSteppedClock: () => {
        stepped = performance.now();
        tick(stepped);
      },
      step: (ms: number, frameMs = 1000 / 60) => {
        const end = (stepped ?? 0) + ms;
        while (stepped !== null && stepped < end) {
          stepped = Math.min(stepped + frameMs, end);
          // Every frame runs in full, but only the last is worth putting on screen.
          tick(stepped, stepped >= end);
        }
      },
      read: () => ({
        state: game.state,
        paused: game.paused,
        muted: sound.muted,
        simTime: game.frame(stepped ?? performance.now()).simTime,
        results: game.results.map((r) => ({ ...r, path: undefined })),
        window: game.goodWindow,
        integrity: game.integrity,
        shotsLeft: game.shotsLeft,
        stars: game.score.stars,
        timeScale: game.level.timeScale,
      }),
    };
  }
}

void start();
