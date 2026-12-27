import { MACHINES, type MachineId } from '../sim/machines';
import type { Vec } from '../sim/vec';

export interface Level {
  readonly id: number;
  readonly name: string;
  readonly intro: string;
  readonly terrain: readonly Vec[];
  /** Near face, base height, width and height, m. */
  readonly castle: {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
  };
  /** The wall is breached when its integrity falls to this share, 0 to 1. */
  readonly target: number;
  readonly shots: number;
  /** Siege points that may be spent and still earn the third star. */
  readonly budget: number;
  /** m/s; negative blows toward the player. */
  readonly wind: number;
  /** Simulation seconds per real second during the swing. */
  readonly timeScale: number;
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
  const { castle, terrain } = level;
  need(Number.isInteger(level.id) && level.id > 0, 'id must be a positive whole number');
  need(level.name.trim() !== '', 'name is empty');
  need(level.intro.trim() !== '', 'intro is empty');
  need(terrain.length > 0, 'terrain is empty');
  need(
    terrain.every((p, i) => i === 0 || p.x > terrain[i - 1]!.x),
    'terrain must run left to right',
  );
  need(castle.x > 0 && castle.w > 0 && castle.h > 0, 'castle must be ahead and have a size');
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
    level.machines.some((id) => MACHINES[id]?.stones.includes(level.defaultStone)),
    'no allowed machine can throw the default stone',
  );
  return problems;
}
