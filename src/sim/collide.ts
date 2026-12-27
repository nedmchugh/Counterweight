import type { Vec } from './vec';

export interface Segment {
  readonly a: Vec;
  readonly b: Vec;
}

export interface SweepHit {
  /** Fraction of the motion completed at first contact, 0 to 1. */
  readonly t: number;
  /** Unit normal, pointing back toward the mover. */
  readonly normal: Vec;
}

/** First contact of a circle moving from `p` to `q` with a segment, or null. */
export function sweepCircle(p: Vec, q: Vec, radius: number, s: Segment): SweepHit | null {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const ex = s.b.x - s.a.x;
  const ey = s.b.y - s.a.y;
  const len = Math.hypot(ex, ey);
  let best: SweepHit | null = null;

  if (len > 0) {
    let nx = -ey / len;
    let ny = ex / len;
    let side = (p.x - s.a.x) * nx + (p.y - s.a.y) * ny;
    if (side < 0) {
      nx = -nx;
      ny = -ny;
      side = -side;
    }
    const closing = -(dx * nx + dy * ny);
    if (closing > 0) {
      const t = Math.max(0, (side - radius) / closing);
      if (t <= 1) {
        const along = ((p.x + dx * t - s.a.x) * ex + (p.y + dy * t - s.a.y) * ey) / (len * len);
        if (along >= 0 && along <= 1) best = { t, normal: { x: nx, y: ny } };
      }
    }
  }

  if (radius > 0) {
    for (const c of [s.a, s.b]) {
      const fx = p.x - c.x;
      const fy = p.y - c.y;
      const A = dx * dx + dy * dy;
      const B = fx * dx + fy * dy;
      const C = fx * fx + fy * fy - radius * radius;
      const disc = B * B - A * C;
      if (A === 0 || B >= 0 || disc < 0) continue;
      const t = Math.max(0, (-B - Math.sqrt(disc)) / A);
      if (t > 1 || (best && best.t <= t)) continue;
      const hx = fx + dx * t;
      const hy = fy + dy * t;
      const h = Math.hypot(hx, hy) || 1;
      best = { t, normal: { x: hx / h, y: hy / h } };
    }
  }
  return best;
}
