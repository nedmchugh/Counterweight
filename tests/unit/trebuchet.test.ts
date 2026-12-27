import { describe, expect, it } from 'vitest';
import { SWING_DT } from '../../src/sim/constants';
import { simulateFlight } from '../../src/sim/flight';
import { MACHINES, type MachineId } from '../../src/sim/machines';
import { Recoil, Swing, energyOf, poseOf } from '../../src/sim/trebuchet';
import { FLAT_WORLD } from '../../src/sim/world';
import { bestShot, rangeAt } from './helpers';

// Section 3.5 of the design brief: machine, stone, lift-off, best release, angle, speed, range.
const REFERENCE: [MachineId, number, number, number, number, number, number][] = [
  ['small', 10, 0.31, 0.83, 42, 52, 236],
  ['small', 25, 0.34, 0.94, 44, 30, 93],
  ['small', 50, 0.39, 1.09, 38, 19, 39],
  ['medium', 25, 0.39, 1.02, 39, 76, 473],
  ['medium', 50, 0.41, 1.08, 42, 61, 336],
  ['medium', 100, 0.44, 1.18, 45, 39, 157],
  ['large', 50, 0.51, 1.31, 38, 97, 718],
  ['large', 100, 0.53, 1.36, 40, 83, 592],
  ['large', 200, 0.55, 1.46, 43, 61, 363],
];

const ALL = Object.values(MACHINES).flatMap((spec) =>
  spec.stones.map((stone) => [spec.id, stone] as const),
);

describe('reference table', () => {
  it.each(REFERENCE)('%s with %i kg', (id, stone, liftOff, best, angle, speed, range) => {
    const swing = new Swing(MACHINES[id], stone);
    const shot = bestShot(swing);
    // The table prints whole numbers, so allow for its rounding as well as the 2%.
    expect(Math.abs(shot.range - range)).toBeLessThanOrEqual(0.02 * range + 0.5);
    expect(Math.abs(shot.release.speed - speed)).toBeLessThanOrEqual(0.02 * speed + 0.5);
    expect(Math.abs(shot.release.angleDeg - angle)).toBeLessThanOrEqual(2);
    expect(Math.abs(shot.release.time - best)).toBeLessThanOrEqual(0.02);
    expect(Math.abs(swing.liftOffTime - liftOff)).toBeLessThanOrEqual(0.02);
  });
});

describe.each(ALL)('%s with %i kg', (id, stone) => {
  const spec = MACHINES[id];
  const swing = new Swing(spec, stone);

  it('conserves energy before release', () => {
    const start = energyOf(spec, stone, swing.at(0));
    const allowed = 1e-4 * spec.M * 9.81 * spec.L1;
    let worst = 0;
    for (let t = 0; t < swing.autoReleaseTime; t += SWING_DT) {
      worst = Math.max(worst, Math.abs(energyOf(spec, stone, swing.at(t)) - start));
    }
    expect(worst).toBeLessThan(allowed);
  });

  it('keeps the stone in the trough until lift-off, and out of the ground after', () => {
    expect(swing.liftOffTime).toBeGreaterThan(0.1);
    for (let t = 0; t < swing.liftOffTime; t += SWING_DT) {
      expect(Math.abs(poseOf(spec, swing.at(t)).stone.y)).toBeLessThan(1e-6);
    }
    const best = bestShot(swing).release.time;
    for (let t = swing.liftOffTime; t < best; t += SWING_DT) {
      expect(poseOf(spec, swing.at(t)).stone.y).toBeGreaterThan(-1e-6);
    }
  });

  it('is not sensitive to the time step', () => {
    const best = bestShot(swing).release.time;
    const fine = new Swing(spec, stone, SWING_DT / 2);
    const a = rangeAt(swing, best);
    const r = fine.release(best);
    const b = simulateFlight(r.position, r.velocity, stone, FLAT_WORLD, { dt: SWING_DT / 2 }).impact
      .position.x;
    expect(Math.abs(a - b) / b).toBeLessThan(0.005);
  });

  it('launches steeper when released earlier, within the forward window', () => {
    const best = bestShot(swing).release.time;
    let previous = Infinity;
    for (let t = best - 0.04; t <= best + 0.04; t += 0.002) {
      const { angleDeg } = swing.release(t);
      expect(angleDeg).toBeLessThan(previous);
      previous = angleDeg;
    }
  });

  it('opens by itself in the end', () => {
    expect(swing.autoReleaseTime).toBeLessThanOrEqual(4);
    expect(swing.release(99).time).toBe(swing.autoReleaseTime);
  });

  it('rocks to rest after release without reaching the ground', () => {
    const recoil = new Recoil(spec, bestShot(swing).release.state);
    for (let t = 0; t < 30; t += 0.05) {
      expect(poseOf(spec, recoil.at(t)).tip.y).toBeGreaterThan(0);
    }
    const q = recoil.at(30);
    // An hour on the result screen must not mean an hour of simulation.
    expect(recoil.at(3600)).toEqual(recoil.at(40));
    expect(Math.abs(q.wTheta)).toBeLessThan(0.01);
    expect(Math.sin(q.theta)).toBeCloseTo(1, 2);
  });
});
