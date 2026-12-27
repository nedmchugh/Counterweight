import { beforeAll, describe, expect, it } from 'vitest';
import { initRubble } from '../../src/sim/castle';
import { timingError, verdict } from '../../src/game/verdict';
import { LEVELS } from '../../src/levels/data';
import { levelProblems } from '../../src/levels/schema';
import { level, middle, play, ready } from './play';

beforeAll(initRubble);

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
    expect(levelProblems({ ...level, target: 1, shots: 1.5, budget: 0 })).toHaveLength(3);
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
    expect(say(middle())).toMatch(/^(Hit|Solid hit|Devastating)! Struck/);
    expect(say(0.6)).toMatch(/^Wrong way .*too early/);
    expect(say(middle() + 0.12)).toMatch(/^Short .*too late/);
    expect(say(0.2)).toMatch(/never left the ground .*too early/);
    expect(say(null)).toMatch(/never opened/);
    expect(say(0.85, 10)).toMatch(/^Long .*too early/);
    expect(say(1.09, 50)).toMatch(/cannot reach/);
    const hit = play(middle()).results[0]!;
    const fell = (after: number): string => verdict({ ...hit, before: 1, after }, 0).title;
    expect([fell(1), fell(0.95), fell(0.9), fell(0.75)]).toEqual([
      'Hit!',
      'Hit!',
      'Solid hit!',
      'Devastating!',
    ]);
    expect(verdict({ ...hit, outcome: 'skip' }, 0.1).title).toMatch(/Skipped/);
    expect(verdict({ ...hit, outcome: 'short' }, 0).detail).toMatch(/edge/);
  });
});
