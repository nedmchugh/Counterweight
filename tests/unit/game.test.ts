import { beforeAll, describe, expect, it } from 'vitest';
import { PausableTime, ShotClock } from '../../src/game/clock';
import { FEEL } from '../../src/game/feel';
import { StateMachine, TRANSITIONS, type State } from '../../src/game/state';
import { initRubble } from '../../src/sim/castle';
import { TRIGGER, level, middle, play, ready } from './play';

beforeAll(initRubble);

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

  it('stands still for a hit-stop and then carries on, never going back', () => {
    const time = new PausableTime();
    time.freeze(100, 50);
    expect([90, 120, 150, 170].map((t) => time.read(t))).toEqual([90, 100, 100, 120]);
    time.freeze(300, 40);
    expect([360, 390, 400].map((t) => time.read(t))).toEqual([300, 300, 310]);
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
    const games = [30, 60, 144].map((hz) => play(at, hz));
    const a = games[0]!.results[0];
    // The launch, the flight and every fallen block must agree exactly.
    const [x, y, z] = games.map((g) => JSON.stringify([g.results, g.frame(1e7).blocks]));
    expect(y === x).toBe(true);
    expect(z === x).toBe(true);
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
