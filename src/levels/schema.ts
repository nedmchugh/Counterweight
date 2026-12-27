import type { CastlePlan, CastleStyle } from '../sim/castle';
import { MACHINES, type MachineId } from '../sim/machines';
import type { Vec } from '../sim/vec';
import { groundHeight, roundTerrain } from '../sim/world';

export const THEMES = [
  'meadow',
  'hills',
  'river',
  'hilltop',
  'coast',
  'forest',
  'desert',
  'swamp',
  'mountain',
  'volcano',
] as const;
export type Theme = (typeof THEMES)[number];

const STYLES: readonly CastleStyle[] = ['twin', 'keep', 'stair', 'citadel'];

export interface Level {
  readonly id: number;
  readonly name: string;
  readonly theme: Theme;
  /** Corners of the ground line, left to right, m. The pad at the origin must be flat. */
  readonly terrain: readonly Vec[];
  readonly castle: CastlePlan;
  /** The high ground in the way, if any, for telling the player what was hit. */
  readonly obstacle?: { readonly from: number; readonly to: number; readonly name: string };
  readonly water?: { readonly from: number; readonly to: number };
  /** The wall is breached when its integrity falls to this share, 0 to 1. */
  readonly target: number;
  readonly shots: number;
  /** Siege points that may be spent and still earn the third star. */
  readonly budget: number;
  /** m/s; negative blows toward the player. */
  readonly wind: number;
  /** Simulation seconds per real second during the swing. */
  readonly timeScale: number;
  /** The first is offered by default. */
  readonly machines: readonly MachineId[];
  readonly defaultStone: number;
  /** Show the glow on the good part of the swing. */
  readonly timingGlow: boolean;
}

/** Every problem found, in plain words. Empty means the level is sound. */
export function levelProblems(level: Level): string[] {
  const problems: string[] = [];
  const need = (ok: boolean, text: string): void => {
    if (!ok) problems.push(text);
  };
  const { castle, terrain, water } = level;
  const line = roundTerrain(terrain);
  const isFlat = (from: number, to: number, y: number): boolean =>
    [from, ...line.map((p) => p.x).filter((x) => x > from && x < to), to].every(
      (x) => Math.abs(groundHeight(line, x) - y) < 1e-6,
    );
  need(Number.isInteger(level.id) && level.id > 0, 'id must be a positive whole number');
  need(level.name.trim() !== '', 'name is empty');
  need(THEMES.includes(level.theme), 'unknown theme');
  need(terrain.length > 0 && terrain[0]!.y === 0, 'terrain must start at the height of the pad');
  need(
    terrain.every((p, i) => i === 0 || p.x > terrain[i - 1]!.x),
    'terrain must run left to right',
  );
  need(isFlat(-20, 16, 0), 'the pad must be flat');
  need(castle.x > 0 && castle.w >= 12 && castle.h >= 5, 'castle must be ahead and have a size');
  need(STYLES.includes(castle.style ?? 'twin'), 'unknown castle style');
  need((castle.strength ?? 1) > 0, 'castle strength must be above 0');
  need(
    isFlat(castle.x - 3, castle.x + castle.w + 3, castle.y),
    'the ground under the castle must be flat and at its base',
  );
  need(!water || (water.from < water.to && water.from > 16), 'water must lie beyond the pad');
  need(level.target > 0 && level.target < 1, 'target must be between 0 and 1');
  need(Number.isInteger(level.shots) && level.shots > 0, 'shots must be a positive whole number');
  need(level.budget > 0, 'budget must be above 0');
  need(Number.isFinite(level.wind), 'wind must be a number');
  need(level.timeScale > 0 && level.timeScale <= 1, 'timeScale must be above 0 and at most 1');
  need(level.machines.length > 0, 'no machine is allowed');
  need(
    level.machines.every((id) => id in MACHINES),
    'unknown machine',
  );
  need(
    !!MACHINES[level.machines[0]!]?.stones.includes(level.defaultStone),
    'the first machine cannot throw the default stone',
  );
  return problems;
}
