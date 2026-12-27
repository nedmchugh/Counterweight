import type { Segment } from './collide';
import type { Vec } from './vec';

/** A solid axis-aligned box standing in the stone's way. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface World {
  /** Ground line, left to right. Ends extend level to infinity. */
  readonly terrain: readonly Vec[];
  readonly boxes: readonly Box[];
  /** Loose sides of whatever else the stone can hit, such as the blocks of a castle. */
  readonly walls?: readonly Segment[];
  /** A stretch of open water, whose surface is the terrain line. Stones that touch it sink. */
  readonly water?: { readonly from: number; readonly to: number };
  /** Horizontal wind, m/s. Negative blows from the castle toward the player. */
  readonly wind: number;
}

export const FLAT_WORLD: World = { terrain: [{ x: 0, y: 0 }], boxes: [], wind: 0 };

export function groundHeight(terrain: readonly Vec[], x: number): number {
  const first = terrain[0];
  const last = terrain.at(-1);
  if (!first || !last) return 0;
  if (x <= first.x) return first.y;
  for (let i = 1; i < terrain.length; i++) {
    const b = terrain[i]!;
    if (x <= b.x) {
      const a = terrain[i - 1]!;
      return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
    }
  }
  return last.y;
}

const FAR = 1e5;

export function terrainSegments(terrain: readonly Vec[]): Segment[] {
  const first = terrain[0] ?? { x: 0, y: 0 };
  const last = terrain.at(-1) ?? first;
  const points = [{ x: -FAR, y: first.y }, ...terrain, { x: FAR, y: last.y }];
  return points.slice(1).map((b, i) => ({ a: points[i]!, b }));
}

export function boxSegments(box: Box): Segment[] {
  const { x, y, w, h } = box;
  const bl = { x, y };
  const tl = { x, y: y + h };
  const tr = { x: x + w, y: y + h };
  const br = { x: x + w, y };
  return [
    { a: bl, b: tl },
    { a: tl, b: tr },
    { a: tr, b: br },
  ];
}

/**
 * Fill in a rounded ground line between the points given in the level data. It eases from one height
 * to the next, so it never rises above or dips below them and flat stretches stay flat.
 */
export function roundTerrain(points: readonly Vec[], step = 3): Vec[] {
  const out: Vec[] = points.slice(0, 1);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const parts = a.y === b.y ? 1 : Math.max(1, Math.round((b.x - a.x) / step));
    for (let k = 1; k <= parts; k++) {
      const f = k / parts;
      out.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * (f * f * (3 - 2 * f)) });
    }
  }
  return out;
}
