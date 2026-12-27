import { beforeAll, describe, expect, it } from 'vitest';
import { initRubble } from '../../src/sim/castle';
import type { Game } from '../../src/game/game';
import type { State } from '../../src/game/state';
import { scoreLevel, shotCost } from '../../src/game/scoring';
import { T0, level, ready } from './play';

beforeAll(initRubble);

describe('a siege', () => {
  /** Shoot on, each time at `aim` of the present window, until the level ends. */
  const siege = (aim: number | null): { game: Game; now: number } => {
    const game = ready();
    let now = T0 + 1000;
    while (game.state === 'ready') {
      const w = game.goodWindow;
      game.press(now);
      if (aim !== null && w) {
        game.press(now + ((w.from + (w.to - w.from) * aim) / level.timeScale) * 1000);
      }
      do game.frame((now += 1000 / 60));
      while ((game.state as State) !== 'shotResult');
      game.press((now += 1000));
      game.frame((now += 1000));
    }
    return { game, now };
  };

  it('is won by good shots, with all three stars, and can be played again', () => {
    const { game, now } = siege(0.5);
    expect(game.state).toBe('levelWon');
    expect(game.integrity).toBeLessThanOrEqual(level.target);
    expect(game.shotsLeft).toBeGreaterThan(0);
    expect(game.score.stars).toBe(3);
    for (const [i, r] of game.results.entries()) {
      expect(r.after).toBeLessThan(r.before);
      // Damage carries over from shot to shot.
      if (i > 0) expect(r.before).toBe(game.results[i - 1]!.after);
    }
    game.retry(now + 1000);
    expect(game.state).toBe('ready');
    expect(game.integrity).toBe(1);
    expect(game.shotsLeft).toBe(level.shots);
  });

  it('is lost when the shots run out, and offers a retry', () => {
    const { game, now } = siege(null);
    expect(game.state).toBe('levelLost');
    expect(game.results).toHaveLength(level.shots);
    expect(game.score.stars).toBe(0);
    game.press(now + 5000);
    expect(game.state).toBe('levelLost');
    game.retry(now + 5000);
    expect(game.state).toBe('ready');
    game.retry(now + 9000);
    expect(game.state).toBe('ready');
    expect(game.attempts).toBe(2);
  });

  it('lets a beaten player choose another machine', () => {
    const { game } = siege(null);
    game.rethink();
    expect(game.state).toBe('loadout');
    expect(game.results).toEqual([]);
    expect(game.attempts).toBe(2);
  });

  it('brings down the same stones every time', () => {
    const a = siege(0.8).game;
    const b = siege(0.8).game;
    // Compared as text: exact to the last digit, and quick for thousands of path points.
    expect(JSON.stringify(b.results)).toBe(JSON.stringify(a.results));
    expect(JSON.stringify(b.frame(1e7).blocks)).toBe(JSON.stringify(a.frame(1e7).blocks));
  });
});

describe('scoring', () => {
  const rules = { target: 0.7, shots: 5, budget: 12 };
  const shots = (n: number, stone = 25) => Array(n).fill({ machine: 'small' as const, stone });
  it('gives one, two and three stars', () => {
    expect(scoreLevel(rules, 0.71, shots(5)).stars).toBe(0);
    expect(scoreLevel(rules, 0.7, shots(5)).stars).toBe(1);
    expect(scoreLevel(rules, 0.7, shots(4)).stars).toBe(2);
    expect(scoreLevel(rules, 0.7, shots(3)).stars).toBe(3);
    expect(scoreLevel(rules, 0.7, shots(3)).total).toBe(300 + 500);
    expect(scoreLevel(rules, 0.5, shots(2)).total).toBe(500 + 750 + 200);
    expect(scoreLevel(rules, 0.9, shots(2)).total).toBe(100);
  });
  it('charges more for bigger machines and stones', () => {
    expect(shotCost('large', 25)).toBeGreaterThan(shotCost('small', 25));
    expect(shotCost('small', 50)).toBeGreaterThan(shotCost('small', 10));
  });
});
