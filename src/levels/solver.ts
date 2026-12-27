import { Castle } from '../sim/castle';
import { simulateFlight, simulateTumble } from '../sim/flight';
import { MACHINES, type MachineId } from '../sim/machines';
import { Swing } from '../sim/trebuchet';
import { type HitWindow, findHitWindow } from '../sim/window';
import { type World, roundTerrain } from '../sim/world';
import type { Level } from './schema';

export interface LoadoutReport {
  readonly machine: MachineId;
  readonly stone: number;
  readonly window: HitWindow;
  /** The window in the player's real time, ms. */
  readonly windowMs: number;
}

export function worldOf(level: Level, castle: Castle): World {
  const { wind, water } = level;
  const terrain = roundTerrain(level.terrain);
  return { terrain, wind, boxes: [], walls: castle.walls(), ...(water ? { water } : {}) };
}

export function buildCastle(level: Level): Castle {
  return new Castle(level.castle, roundTerrain(level.terrain), level.id);
}

/** Every loadout that can hit the untouched castle, widest window first. */
export function workableLoadouts(level: Level): LoadoutReport[] {
  const castle = buildCastle(level);
  const world = worldOf(level, castle);
  castle.free();
  const reports: LoadoutReport[] = [];
  for (const machine of level.machines) {
    for (const stone of MACHINES[machine].stones) {
      const window = findHitWindow(new Swing(MACHINES[machine], stone), world);
      if (!window) continue;
      const windowMs = ((window.to - window.from) / level.timeScale) * 1000;
      reports.push({ machine, stone, window, windowMs });
    }
  }
  return reports.sort((a, b) => b.windowMs - a.windowMs);
}

/**
 * Play the level with every shot let go at the same point of the window as it then stands, 0 to 1.
 * Returns the integrity after each shot, stopping at the target.
 */
export function playOut(level: Level, machine: MachineId, stone: number, aim: number): number[] {
  const castle = buildCastle(level);
  const swing = new Swing(MACHINES[machine], stone);
  const after: number[] = [];
  while (after.length < level.shots && castle.integrity > level.target) {
    const world = worldOf(level, castle);
    const window = findHitWindow(swing, world, 0.002);
    if (!window) break;
    const { position, velocity } = swing.release(window.from + (window.to - window.from) * aim);
    const { impact } = simulateFlight(position, velocity, stone, world);
    const strike =
      impact.surface === 'castle' ? impact : simulateTumble(impact, stone, world).strike;
    if (strike) castle.strike(strike, stone);
    while (castle.collapsing) castle.step();
    castle.clearStone();
    after.push(castle.integrity);
  }
  castle.free();
  return after;
}
