import { simulateFlight } from '../../src/sim/flight';
import type { Release, Swing } from '../../src/sim/trebuchet';
import { FLAT_WORLD } from '../../src/sim/world';

export function rangeAt(swing: Swing, time: number): number {
  const r = swing.release(time);
  return simulateFlight(r.position, r.velocity, swing.stoneMass, FLAT_WORLD).impact.position.x;
}

const cache = new WeakMap<Swing, { release: Release; range: number }>();

/** The release with the greatest range on flat ground, to the nearest millisecond. */
export function bestShot(swing: Swing): { release: Release; range: number } {
  const known = cache.get(swing);
  if (known) return known;
  let time = 0;
  let range = -Infinity;
  const sweep = (from: number, to: number, step: number): void => {
    for (let t = from; t <= to; t += step) {
      const x = rangeAt(swing, t);
      if (x > range) [time, range] = [t, x];
    }
  };
  sweep(swing.liftOffTime, swing.autoReleaseTime, 0.01);
  sweep(time - 0.01, time + 0.01, 0.001);
  const result = { release: swing.release(time), range };
  cache.set(swing, result);
  return result;
}
