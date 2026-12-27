import type { Level } from '../levels/schema';
import type { MachineId } from '../sim/machines';

/** Siege points for each shot. Bigger machines and stones cost more. */
const MACHINE_COST: Readonly<Record<MachineId, number>> = { small: 2, medium: 4, large: 7 };
const STONE_COST: Readonly<Record<number, number>> = { 10: 1, 25: 2, 50: 3, 100: 5, 200: 8 };

export function shotCost(machine: MachineId, stone: number): number {
  return MACHINE_COST[machine] + (STONE_COST[stone] ?? 0);
}

export interface Score {
  readonly won: boolean;
  /** One for winning, two with shots to spare, three for also staying within budget. */
  readonly stars: 0 | 1 | 2 | 3;
  readonly spent: number;
  readonly budget: number;
  readonly shotsLeft: number;
  readonly parts: readonly { readonly label: string; readonly points: number }[];
  readonly total: number;
}

export function scoreLevel(
  level: Pick<Level, 'target' | 'shots' | 'budget'>,
  integrity: number,
  shots: readonly { readonly machine: MachineId; readonly stone: number }[],
): Score {
  const won = integrity <= level.target;
  const shotsLeft = level.shots - shots.length;
  const spent = shots.reduce((sum, s) => sum + shotCost(s.machine, s.stone), 0);
  const thrifty = spent <= level.budget;
  const stars = !won ? 0 : shotsLeft < 1 ? 1 : thrifty ? 3 : 2;
  const parts = [
    { label: 'Wall brought down', points: Math.round((1 - integrity) * 1000) },
    { label: 'Shots to spare', points: won ? shotsLeft * 250 : 0 },
    { label: 'Budget unspent', points: won ? Math.max(0, level.budget - spent) * 50 : 0 },
  ];
  const total = parts.reduce((sum, p) => sum + p.points, 0);
  return { won, stars, spent, budget: level.budget, shotsLeft, parts, total };
}
