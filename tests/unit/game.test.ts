import { describe, expect, it } from 'vitest';
import { PausableTime, ShotClock } from '../../src/game/clock';
import { FEEL } from '../../src/game/feel';
import { Game } from '../../src/game/game';
import { StateMachine, TRANSITIONS, type State } from '../../src/game/state';
import { timingError, verdict } from '../../src/game/verdict';
import { LEVELS } from '../../src/levels/data';
import { levelProblems } from '../../src/levels/schema';

const level = LEVELS[0]!;
const T0 = 1000;
const TRIGGER = T0 + 500;

function ready(stone = 25): Game {
  const game = new Game(level);
  game.begin();
  game.finishIntro();
  game.chooseStone(stone);
  game.confirmLoadout(T0);
  return game;
}

/** Play a shot at a given frame rate. `releaseSim` null means never press again. */
function play(releaseSim: number | null, hz = 60, stone = 25, game = ready(stone)): Game {
  const releaseAt =
    releaseSim === null ? Infinity : TRIGGER + (releaseSim / level.timeScale) * 1000;
  let fired = false;
  let released = false;
  for (let now = T0; game.state !== 'shotResult'; now += 1000 / hz) {
    // Key events are handled between frames, carrying the time at which they really happened.
    if (!fired && now >= TRIGGER) {
      game.press(TRIGGER);
      fired = true;
    }
    if (!released && now >= releaseAt) {
      game.press(releaseAt);
      released = true;
    }
    game.frame(now);
    if (now > 60_000) throw new Error('The shot never resolved');
  }
  return game;
}

const middle = (): number => {
  const w = ready().goodWindow!;
  return (w.from + w.to) / 2;
};

describe('state machine', () => {
  const states = Object.keys(TRANSITIONS) as State[];
  const reach = (target: State): StateMachine => {
    const routes: State[][] = [[]];
    for (const route of routes) {
      const at = route.at(-1) ?? 'title';
      if (at === target) {
        const m = new StateMachine();
        route.forEach((s) => m.to(s));
        return m;
      }
      if (route.length < 9) TRANSITIONS[at].forEach((s) => routes.push([...route, s]));
    }
    throw new Error(`unreachable: ${target}`);
  };
  it.each(states.flatMap((a) => states.map((b) => [a, b] as const)))('%s -> %s', (a, b) => {
    const m = reach(a);
    if (TRANSITIONS[a].includes(b)) {
      m.to(b);
      expect(m.current).toBe(b);
    } else {
      expect(() => m.to(b)).toThrow('Invalid transition');
      expect(m.current).toBe(a);
    }
  });
});

describe('shot clock', () => {
  it('runs slow, then eases smoothly to full speed', () => {
    const clock = new ShotClock(0, 0.25);
    expect(clock.simTime(-5)).toBe(0);
    expect(clock.simTime(4000)).toBeCloseTo(1);
    expect(clock.realTimeOf(1)).toBeCloseTo(4000);
    clock.releaseAt(4000);
    const rate = (t: number): number => (clock.simTime(t + 1) - clock.simTime(t)) * 1000;
    expect(rate(4000)).toBeCloseTo(0.25, 1);
    expect(rate(4000 + FEEL.easeToFullSpeed * 500)).toBeCloseTo(0.625, 1);
    expect(rate(4000 + FEEL.easeToFullSpeed * 1000 + 5)).toBeCloseTo(1);
  });

  it('leaves out paused time', () => {
    const time = new PausableTime();
    time.pause(100);
    time.pause(150);
    expect(time.read(400)).toBe(100);
    time.resume(500);
    time.resume(900);
    expect(time.read(600)).toBe(200);
  });
});

describe('timing', () => {
  it('gives the same launch at 30, 60 and 144 Hz', () => {
    const at = middle() + 0.00123;
    const [a, b, c] = [30, 60, 144].map((hz) => play(at, hz).results[0]!);
    expect(b).toEqual(a);
    expect(c).toEqual(a);
    expect(a!.release.time).toBeCloseTo(at, 9);
  });

  it('is the same after a pause in mid-swing', () => {
    const straight = play(middle()).results[0]!;
    const game = ready();
    game.press(TRIGGER);
    game.pause(TRIGGER + 200);
    game.press(TRIGGER + 300);
    expect(game.state).toBe('swinging');
    game.resume(TRIGGER + 5200);
    game.press(TRIGGER + 5000 + (middle() / level.timeScale) * 1000);
    let now = TRIGGER + 9000;
    while (game.state !== 'shotResult') game.frame((now += 16));
    expect(game.results[0]!.distance).toBeCloseTo(straight.distance, 6);
  });
});

describe('a shot', () => {
  it('hits when well timed', () => {
    const result = play(middle()).results[0]!;
    expect(result.outcome).toBe('hit');
    expect(result.missedBy).toBe(0);
    expect(result.hitHeight).toBeGreaterThanOrEqual(0);
    expect(result.hitHeight).toBeLessThan(15);
  });

  it('goes backward when early, short when late, and rolls before lift-off', () => {
    expect(play(0.6).results[0]!.outcome).toBe('backward');
    expect(play(middle() + 0.07).results[0]!.outcome).toBe('short');
    expect(play(0.2).results[0]!.outcome).toBe('groundRoll');
  });

  it('can fly right over the castle', () => {
    const result = play(0.85, 60, 10).results[0]!;
    expect(result.outcome).toBe('long');
    expect(result.missedBy).toBeGreaterThan(50);
  });

  it('resolves without a second press', () => {
    const result = play(null).results[0]!;
    expect(result.automatic).toBe(true);
  });

  it('treats a press after the sling has opened itself as no press', () => {
    const game = ready();
    game.press(TRIGGER);
    game.press(TRIGGER + 30_000);
    expect(game.state).toBe('inFlight');
    expect(play(null, 60, 25, ready()).results[0]!.automatic).toBe(true);
  });

  it('depends on the stone', () => {
    const at = middle();
    expect(play(at, 60, 10).results[0]!.distance).not.toBeCloseTo(
      play(at, 60, 25).results[0]!.distance,
      0,
    );
  });

  it('ignores mashing between shots', () => {
    const game = ready();
    game.press(T0 + 50);
    expect(game.state).toBe('ready');
    play(middle(), 60, 25, game);
    const now = 60_000;
    game.press(0);
    expect(game.state).toBe('shotResult');
    game.press(now);
    game.press(now + 50);
    expect(game.state).toBe('ready');
    expect(game.frame(now + 60).freeStone).toBeNull();
  });

  it('fixes the stone once the swing starts', () => {
    const game = ready();
    expect(game.chooseStone(100)).toBe(false);
    expect(game.chooseStone(10)).toBe(true);
    game.press(TRIGGER);
    expect(game.chooseStone(25)).toBe(false);
    expect(game.loadout.stone).toBe(10);
    expect(game.frame(TRIGGER + 2000).swingTrail.length).toBeGreaterThan(5);
  });
});

describe('level 1', () => {
  it('has a window of at least 150 ms with the best stone, all of it hits', () => {
    const game = ready();
    const w = game.goodWindow!;
    expect((w.to - w.from) / level.timeScale).toBeGreaterThan(0.15);
    for (const t of [w.from, (w.from + w.to) / 2, w.to]) {
      expect(play(t).results[0]!.outcome).toBe('hit');
    }
    expect(play(w.from - 0.004).results[0]!.outcome).not.toBe('hit');
    expect(play(w.to + 0.004).results[0]!.outcome).not.toBe('hit');
    expect(game.goodStretch()).toHaveLength(17);
    expect(ready(50).goodStretch()).toEqual([]);
  });

  it('is valid data, and bad data is caught', () => {
    expect(LEVELS.flatMap(levelProblems)).toEqual([]);
    expect(levelProblems({ ...level, timeScale: 0, name: ' ', defaultStone: 200 })).toHaveLength(3);
  });
});

describe('verdict', () => {
  const window = { from: 0.9, to: 0.95 };
  it('gives early and late the right way round, in real seconds', () => {
    expect(timingError(0.85, window, 0.25)).toBeCloseTo(-0.2);
    expect(timingError(1.0, window, 0.25)).toBeCloseTo(0.2);
    expect(timingError(0.92, window, 0.25)).toBe(0);
    expect(timingError(0.92, null, 0.25)).toBeNull();
  });

  it('describes each kind of shot', () => {
    const say = (t: number | null, stone = 25): string => {
      const r = play(t, 60, stone).results[0]!;
      const v = verdict(r, timingError(r.release.time, ready(stone).goodWindow, level.timeScale));
      return `${v.title} ${v.detail}`;
    };
    expect(say(middle())).toMatch(/^Hit! /);
    expect(say(0.6)).toMatch(/^Wrong way .*too early/);
    expect(say(middle() + 0.07)).toMatch(/^Short .*too late/);
    expect(say(0.2)).toMatch(/never left the ground .*too early/);
    expect(say(null)).toMatch(/never opened/);
    expect(say(0.85, 10)).toMatch(/^Long .*too early/);
    expect(say(1.09, 50)).toMatch(/cannot reach/);
    const hit = play(middle()).results[0]!;
    expect(verdict({ ...hit, outcome: 'short' }, 0).detail).toMatch(/edge/);
  });
});
