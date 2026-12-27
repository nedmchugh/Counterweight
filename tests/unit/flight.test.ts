import { describe, expect, it } from 'vitest';
import { sweepCircle } from '../../src/sim/collide';
import { G } from '../../src/sim/constants';
import { simulateFlight, simulateTumble } from '../../src/sim/flight';
import { FLAT_WORLD, groundHeight, roundTerrain, type World } from '../../src/sim/world';

const start = { x: 0, y: 0 };
const launch = { x: 30, y: 30 };
const range = (world: World, drag = true): number =>
  simulateFlight(start, launch, 25, world, { drag }).impact.position.x;

describe('flight', () => {
  it('matches the exact parabola with drag off', () => {
    const f = simulateFlight({ x: 2, y: 5 }, launch, 25, FLAT_WORLD, { drag: false });
    const time = (30 + Math.sqrt(900 + 2 * G * 5)) / G;
    expect(f.impact.time).toBeCloseTo(time, 4);
    expect(f.impact.position.x).toBeCloseTo(2 + 30 * time, 3);
    expect(f.apex).toBeCloseTo(5 + 900 / (2 * G), 3);
    const mid = f.path.at(1.2345);
    expect(mid.x).toBeCloseTo(2 + 30 * 1.2345, 4);
    expect(mid.y).toBeCloseTo(5 + 30 * 1.2345 - (G / 2) * 1.2345 ** 2, 3);
  });

  it('is shortened by drag', () => {
    expect(range(FLAT_WORLD)).toBeLessThan(range(FLAT_WORLD, false));
  });

  it('is shortened by a headwind and lengthened by a tailwind', () => {
    expect(range({ ...FLAT_WORLD, wind: -10 })).toBeLessThan(range(FLAT_WORLD));
    expect(range({ ...FLAT_WORLD, wind: 10 })).toBeGreaterThan(range(FLAT_WORLD));
  });

  it('cannot tunnel through a thin wall', () => {
    const world = { ...FLAT_WORLD, boxes: [{ x: 50, y: 0, w: 0.001, h: 40 }] };
    const f = simulateFlight({ x: 0, y: 10 }, { x: 5000, y: 0 }, 10, world);
    expect(f.impact.surface).toBe('castle');
    expect(f.impact.position.x).toBeLessThan(50);
    expect(f.impact.normal.x).toBe(-1);
  });

  it('lands on sloping ground', () => {
    const terrain = [
      { x: 0, y: 0 },
      { x: 100, y: 50 },
    ];
    const { position } = simulateFlight({ x: 0, y: 1 }, launch, 25, {
      ...FLAT_WORLD,
      terrain,
    }).impact;
    expect(position.y).toBeCloseTo(groundHeight(terrain, position.x), 6);
    expect(groundHeight(terrain, -5)).toBe(0);
    expect(groundHeight(terrain, 500)).toBe(50);
  });

  it('refuses to run for ever', () => {
    const pit = { ...FLAT_WORLD, terrain: [{ x: 0, y: -1e6 }] };
    expect(() => simulateFlight(start, launch, 25, pit, { drag: false })).toThrow();
  });
});

describe('tumble', () => {
  it('bounces, rolls and stops above ground', () => {
    const f = simulateFlight(start, launch, 25, FLAT_WORLD);
    const { path, strike } = simulateTumble(f.impact, 25, FLAT_WORLD);
    expect(strike).toBeNull();
    expect(path.duration).toBeLessThan(8);
    expect(path.points.every((p) => p.y >= 0)).toBe(true);
    expect(path.at(99).x).toBeGreaterThan(f.impact.position.x);
  });

  it('stops at the castle and reports the blow, bouncing or rolling', () => {
    const world = { ...FLAT_WORLD, boxes: [{ x: 20, y: 0, w: 5, h: 10 }] };
    for (const v of [
      { x: 15, y: 4 },
      { x: 25, y: 0 },
    ]) {
      const f = simulateFlight(start, v, 25, world);
      expect(f.impact.surface).toBe('ground');
      const { path, strike } = simulateTumble(f.impact, 25, world);
      expect(path.points.every((p) => p.x < 20)).toBe(true);
      expect(strike?.velocity.x).toBeGreaterThan(1);
      expect(strike?.time).toBe(path.duration);
      expect(path.at(99)).toEqual(strike?.position);
    }
  });
});

describe('water', () => {
  it('swallows a stone, whether it lands there or bounces in', () => {
    const f = simulateFlight(start, launch, 25, FLAT_WORLD);
    const x = f.impact.position.x;
    for (const water of [
      { from: x - 5, to: x + 5 },
      { from: x + 3, to: x + 90 },
    ]) {
      const { path, strike } = simulateTumble(f.impact, 25, { ...FLAT_WORLD, water });
      expect(strike).toBeNull();
      expect(path.at(99).y).toBeLessThan(-1);
    }
  });
});

describe('rounded terrain', () => {
  it('keeps every given point, stays between them, and leaves flats flat', () => {
    const points = [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 60, y: 30 },
      { x: 90, y: -5 },
    ];
    const line = roundTerrain(points);
    for (const p of points) expect(groundHeight(line, p.x)).toBeCloseTo(p.y);
    expect(line.every((p, i) => i === 0 || p.x > line[i - 1]!.x)).toBe(true);
    expect(Math.max(...line.map((p) => p.y))).toBe(30);
    expect(Math.min(...line.map((p) => p.y))).toBe(-5);
    expect(groundHeight(line, 10)).toBe(0);
    expect(roundTerrain([{ x: 0, y: 0 }])).toHaveLength(1);
  });
});

describe('sweepCircle', () => {
  const wall = { a: { x: 0, y: 0 }, b: { x: 0, y: 2 } };
  it('hits the face, the end cap, or nothing', () => {
    expect(sweepCircle({ x: -2, y: 1 }, { x: 0, y: 1 }, 0.5, wall)?.t).toBeCloseTo(0.75);
    expect(sweepCircle({ x: -2, y: 2.3 }, { x: 2, y: 2.3 }, 0.5, wall)?.t).toBeCloseTo(0.4);
    expect(sweepCircle({ x: -2, y: 3 }, { x: 2, y: 3 }, 0.5, wall)).toBeNull();
    expect(sweepCircle({ x: -2, y: 1 }, { x: -4, y: 1 }, 0.5, wall)).toBeNull();
  });
});
