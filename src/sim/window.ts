import { simulateFlight } from './flight';
import type { Swing } from './trebuchet';
import type { World } from './world';

export interface HitWindow {
  /** Simulation seconds since the trigger. */
  readonly from: number;
  readonly to: number;
}

/** The longest unbroken span of release times whose stone hits the castle, or null. */
export function findHitWindow(swing: Swing, world: World, step = 0.001): HitWindow | null {
  let best: HitWindow | null = null;
  let start = -1;
  const count = Math.floor(swing.autoReleaseTime / step);
  const first = Math.ceil(Math.min(swing.liftOffTime, swing.autoReleaseTime) / step);
  for (let i = first; i <= count + 1; i++) {
    let hit = false;
    if (i <= count) {
      const r = swing.release(i * step);
      // Only a forward launch can reach the castle; skipping the rest keeps this quick.
      hit =
        r.velocity.x > 0 &&
        simulateFlight(r.position, r.velocity, swing.stoneMass, world, { dt: 1 / 120 }).impact
          .surface === 'castle';
    }
    if (hit && start < 0) start = i;
    if (!hit && start >= 0) {
      const found = { from: start * step, to: (i - 1) * step };
      if (!best || found.to - found.from > best.to - best.from) best = found;
      start = -1;
    }
  }
  return best;
}
