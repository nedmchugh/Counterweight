import './ui/style.css';
import { Sound } from './audio/sound';
import { GAME_NAME } from './config';
import { Game } from './game/game';
import { SaveStore, type Settings, isUnlocked, recordWin } from './game/save';
import type { State } from './game/state';
import { LEVELS } from './levels/data';
import { ENDLESS_FROM } from './levels/endless';
import { type Level, levelProblems } from './levels/schema';
import { Narrator } from './narrator/narrator';
import { hush, speak } from './narrator/speech';
import { Scene } from './render/scene';
import { initRubble } from './sim/castle';
import { Ui } from './ui/ui';

const byId = (id: string): HTMLElement => document.getElementById(id)!;

async function start(): Promise<void> {
  document.title = GAME_NAME;
  for (const level of LEVELS) {
    const problems = levelProblems(level);
    if (problems.length > 0) throw new Error(`Level ${level.id}: ${problems.join('; ')}`);
  }

  await initRubble();
  const store = new SaveStore(() => window.localStorage);
  const game = new Game(LEVELS[0]!);
  const sound = new Sound();
  let seed = Math.floor(Math.random() * 1e9);
  let narrator = new Narrator(seed);

  const prefersCalm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const calm = (): boolean => store.current.settings.reducedMotion ?? prefersCalm.matches;

  const scene = new Scene(game, calm);
  await scene.init(byId('stage'));

  // Browser tests drive this clock by hand. Otherwise every time is the event's own time stamp.
  let stepped: number | null = null;
  const stampOf = (e: number): number => stepped ?? e;
  const now = (): number => stepped ?? performance.now();

  function applySettings(): void {
    const { settings } = store.current;
    game.assist = settings.assist;
    game.calm = calm();
    sound.configure(settings);
    document.documentElement.classList.toggle('contrast', settings.highContrast);
    document.documentElement.classList.toggle('calm', calm());
    if (!settings.speech || settings.muted) hush();
  }

  function change(next: Partial<Settings>): void {
    store.update({ ...store.current, settings: { ...store.current.settings, ...next } });
    applySettings();
  }

  function say(text: string): void {
    const { speech, muted, effects } = store.current.settings;
    ui.say(text, now());
    speak(text, speech && !muted, effects);
  }

  function open(level: Level): void {
    hush();
    game.load(level);
    ui.go('title');
    say(narrator.intro(level));
  }

  let scouts: Worker | null = null;
  function openEndless(round: number): void {
    hush();
    if (round === 1) seed = (seed * 48271 + 11) % 2147483647;
    game.leave();
    ui.go('scouting');
    scouts?.terminate();
    scouts = new Worker(new URL('./levels/endless.worker.ts', import.meta.url), { type: 'module' });
    scouts.onmessage = (e: MessageEvent<Level>) => {
      scouts?.terminate();
      scouts = null;
      open(e.data);
    };
    scouts.onerror = () => ui.go('map');
    scouts.postMessage({ seed, round });
  }

  const ui: Ui = new Ui(byId('ui'), game, () => store.current, calm, {
    open: (id) => {
      const level = LEVELS.find((l) => l.id === id);
      if (level && isUnlocked(store.current, id)) open(level);
    },
    openEndless: () => openEndless(1),
    next: () => {
      const { id } = game.level;
      if (id >= ENDLESS_FROM) openEndless(id - ENDLESS_FROM + 1);
      else if (id === LEVELS.length) openEndless(1);
      else open(LEVELS[id]!);
    },
    quit: () => {
      hush();
      scouts?.terminate();
      scouts = null;
      game.leave();
      ui.go('map');
    },
    finishIntro: () => {
      hush();
      game.finishIntro();
    },
    confirmLoadout: (t) => game.confirmLoadout(stampOf(t)),
    chooseMachine: (id) => game.chooseMachine(id),
    chooseStone: (mass) => game.chooseStone(mass),
    retry: (t) => game.retry(stampOf(t)),
    rethink: () => game.rethink(),
    pause: (t) => game.pause(stampOf(t)),
    resume: (t) => game.resume(stampOf(t)),
    change,
    resetProgress: () => store.reset(),
  });
  applySettings();
  prefersCalm.addEventListener('change', applySettings);

  const inMenu = (): boolean =>
    game.paused || ['title', 'levelIntro', 'loadout', 'levelWon', 'levelLost'].includes(game.state);

  window.addEventListener('keydown', (e) => {
    sound.unlock();
    if (e.code === 'Space') {
      if (inMenu()) {
        // Let a focused control take the press, but never a key that is merely being held down.
        const control =
          e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement;
        if (e.repeat || !control) e.preventDefault();
        return;
      }
      e.preventDefault();
      if (!e.repeat) game.press(stampOf(e.timeStamp));
      return;
    }
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyM') {
      change({ muted: !store.current.settings.muted });
    } else if (e.code === 'KeyR' && !game.paused) {
      if (game.state === 'shotResult') game.press(stampOf(e.timeStamp));
      else game.retry(stampOf(e.timeStamp));
    } else if (e.code === 'Escape' && !ui.back()) {
      if (game.paused) game.resume(stampOf(e.timeStamp));
      else if (!inMenu()) game.pause(stampOf(e.timeStamp));
    }
  });

  scene.canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 0 && !inMenu()) game.press(stampOf(e.timeStamp));
  });
  window.addEventListener('pointerdown', () => sound.unlock());
  // A finger going down does not count as permission to play sound. Lifting it does.
  window.addEventListener('touchend', () => sound.unlock());
  window.addEventListener('blur', () => {
    if (!inMenu()) game.pause(now());
  });

  let previous: State = 'title';
  /** Things that happen once, as the game enters a state. */
  function entered(state: State): void {
    if (state === previous) return;
    previous = state;
    if (state === 'ready') hush();
    if (state === 'shotResult') {
      say(narrator.shot(game.results.at(-1)!, game.level, game.shotsLeft, game.timeScale));
    }
    if (state === 'levelWon' || state === 'levelLost') {
      const { score, level } = game;
      const firstTry = game.attempts === 1 && !store.current.levels[level.id];
      if (score.won && level.id < ENDLESS_FROM) {
        store.update(recordWin(store.current, level.id, score.stars, score.total));
      } else if (score.won) {
        const run = level.id - ENDLESS_FROM;
        const endlessBest = Math.max(store.current.endlessBest, run);
        store.update({ ...store.current, endlessBest });
      }
      say(narrator.ending(score.won, firstTry));
    }
  }

  const tick = (stamp: number, present = true): void => {
    const frame = game.frame(stamp);
    entered(frame.state);
    ui.update(frame, stamp);
    sound.update(frame, game, stepped === null);
    scene.draw(frame, stamp, present);
  };
  const loop = (stamp: number): void => {
    if (stepped === null) tick(stamp);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  if (__TEST_HOOK__) {
    let steps = 0;
    (window as unknown as Record<string, unknown>).__game = {
      useSteppedClock: () => {
        stepped = performance.now();
        tick(stepped);
      },
      setSeed: (value: number) => {
        seed = value;
        narrator = new Narrator(value);
        scene.seed(value);
      },
      step: (ms: number, frameMs = 1000 / 60) => {
        const end = (stepped ?? 0) + ms;
        while (stepped !== null && stepped < end) {
          stepped = Math.min(stepped + frameMs, end);
          // Every frame runs in full, but drawing them all would swamp a machine without a GPU.
          tick(stepped, stepped >= end && ++steps % 12 === 0);
        }
      },
      /** Draw the present moment. */
      show: () => tick(now()),
      open: (id: number) => {
        open(LEVELS[id - 1]!);
        tick(now());
      },
      read: () => ({
        level: game.level.id,
        state: game.state,
        paused: game.paused,
        muted: store.current.settings.muted,
        simTime: game.frame(now()).simTime,
        results: game.results.map((r) => ({ ...r, path: undefined })),
        window: game.goodWindow,
        integrity: game.integrity,
        shotsLeft: game.shotsLeft,
        stars: game.score.stars,
        timeScale: game.timeScale,
      }),
    };
  }
}

void start();
