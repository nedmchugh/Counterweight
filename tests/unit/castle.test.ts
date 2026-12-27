import { beforeAll, describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/levels/data';
import { Castle, initRubble, planCastle } from '../../src/sim/castle';
import type { Impact } from '../../src/sim/flight';
import { type Material, MATERIALS, blowOf, damageFrom } from '../../src/sim/masonry';
import { makeRng } from '../../src/sim/rng';
import { roundTerrain } from '../../src/sim/world';

beforeAll(initRubble);

const level = LEVELS[0]!;
const build = (): Castle => new Castle(level.castle, level.terrain, level.id);
const settle = (castle: Castle): void => {
  while (castle.collapsing) castle.step();
};
const blow = (speed: number, y = 2): Impact => ({
  surface: 'castle',
  time: 0,
  position: { x: level.castle.x - 0.13, y },
  velocity: { x: speed, y: 0 },
  normal: { x: -1, y: 0 },
});

describe.each(LEVELS)('the castle of level $id', ({ castle: plan, terrain: points, id }) => {
  const terrain = roundTerrain(points);
  it('fills its plan, without overlaps', () => {
    const blocks = planCastle(plan);
    for (const b of blocks) {
      expect(b.x - b.w / 2).toBeGreaterThanOrEqual(plan.x - 1e-6);
      expect(b.x + b.w / 2).toBeLessThanOrEqual(plan.x + plan.w + 1e-6);
      expect(b.y + b.h / 2).toBeLessThanOrEqual(plan.y + plan.h + 1e-6);
      for (const c of blocks) {
        const overlap =
          Math.abs(b.x - c.x) < (b.w + c.w) / 2 - 1e-6 &&
          Math.abs(b.y - c.y) < (b.h + c.h) / 2 - 1e-6;
        expect(overlap && b !== c).toBe(false);
      }
    }
  });

  it('stands untouched for ten seconds, even when woken', () => {
    const castle = new Castle(plan, terrain, id);
    const before = castle.blockViews();
    for (let i = 0; i < 1200; i++) {
      // Wake it again whenever it dozes off, so all ten seconds are really simulated.
      if (!castle.collapsing) castle.disturb();
      castle.step();
    }
    const after = castle.blockViews();
    expect(after).toHaveLength(before.length);
    after.forEach((b, i) => {
      expect(b.damage).toBe(0);
      expect(Math.hypot(b.x - before[i]!.x, b.y - before[i]!.y)).toBeLessThan(0.02);
    });
    expect(castle.integrity).toBe(1);
  });
});

describe('damage', () => {
  it.each(Object.keys(MATERIALS) as Material[])('never falls as energy rises: %s', (material) => {
    let last = 0;
    for (let e = -10; e < 200_000; e += 500) {
      const d = damageFrom(e, material);
      expect(d).toBeGreaterThanOrEqual(last);
      last = d;
    }
    expect(last).toBeGreaterThan(1);
  });

  it('counts a harder hit for more, always, but eases off for giants', () => {
    let last = -1;
    for (let e = 0; e < 2e6; e += 1000) {
      expect(blowOf(e)).toBeGreaterThan(last);
      last = blowOf(e);
    }
    expect(blowOf(9000)).toBe(9000);
    expect(last).toBeLessThan(1e5);
  });

  it('ranks timber, rubble and dressed stone', () => {
    const at = (m: Material): number => damageFrom(1000, m);
    expect(at('timber')).toBeGreaterThan(at('rubble'));
    expect(at('rubble')).toBeGreaterThan(at('dressed'));
  });

  it('shows on every clean hit, and stronger hits do more', () => {
    const hurt = [12, 25, 50].map((speed) => {
      const castle = build();
      const count = castle.blockViews().length;
      castle.strike(blow(speed), 25);
      const left = castle.blockViews();
      return count - left.length + left.reduce((sum, b) => sum + b.damage, 0);
    });
    expect(hurt[0]).toBeGreaterThan(0.1);
    expect(hurt[1]).toBeGreaterThan(hurt[0]!);
    expect(hurt[2]).toBeGreaterThan(hurt[1]!);
  });
});

describe('collapse', () => {
  it('follows when the supports are taken away', () => {
    const castle = build();
    const { x, y } = level.castle;
    castle.disturb((b) => b.x < x + 6 && b.y < y + 2);
    const gone = castle.integrity;
    settle(castle);
    // More comes down than was removed.
    expect(castle.integrity).toBeLessThan(gone - 0.1);
  });

  it('settles, clears its chunks and then stays put', () => {
    const castle = build();
    castle.strike(blow(35), 25);
    expect(castle.chunkViews().length).toBeGreaterThan(0);
    settle(castle);
    expect(castle.elapsed).toBeLessThanOrEqual(7.01);
    expect(castle.chunkViews()).toEqual([]);
    expect(castle.stoneAt()).not.toBeNull();
    const still = castle.blockViews();
    castle.step();
    expect(castle.blockViews()).toEqual(still);
    castle.clearStone();
    castle.clearStone();
    expect(castle.stoneAt()).toBeNull();
    castle.free();
  });

  it('opens a hole a stone can pass through', () => {
    const castle = build();
    const sides = castle.walls().length;
    castle.strike(blow(35), 25);
    settle(castle);
    expect(castle.walls().length).toBeLessThan(sides);
  });
});

describe('seeded randomness', () => {
  it('repeats for a seed, differs between seeds, and stays in range', () => {
    const draw = (seed: number): number[] => Array.from({ length: 200 }, makeRng(seed));
    expect(draw(1)).toEqual(draw(1));
    expect(draw(1)).not.toEqual(draw(2));
    expect(draw(3).every((v) => v >= 0 && v < 1)).toBe(true);
  });
});
