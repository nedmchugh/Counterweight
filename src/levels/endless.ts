import { makeRng } from '../sim/rng';
import type { Vec } from '../sim/vec';
import { THEMES, type Level } from './schema';
import { playOut, workableLoadouts } from './solver';

/** Endless levels are numbered from here, clear of the ten made by hand. */
export const ENDLESS_FROM = 1000;

const LEAST_WINDOW = 60;
const TRIES = 40;

const NAMES = ['Castle', 'Fort', 'Keep', 'Bastion', 'Stronghold', 'Tower'];
const PLACES = ['Grumble', 'Muckle', 'Thistle', 'Crook', 'Barrow', 'Wither', 'Pottage', 'Dunnock'];
const ENDS = ['mere', 'stead', 'wick', 'holt', 'fell', 'combe'];

function draft(seed: number, round: number): Level {
  const random = makeRng(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const span = (low: number, high: number): number => Math.round(low + random() * (high - low));
  // Loadouts with generous windows, and the distance at which each is at its best on the level.
  const [machine, stone, reach] = pick([
    ['small', 25, 78],
    ['medium', 100, 140],
    ['medium', 50, 305],
    ['large', 200, 335],
    ['large', 100, 535],
  ] as const);
  const y = span(-10, Math.min(30, 6 + round * 3)) + 0;
  const x = Math.round(reach - y * 0.9 + span(-6, 6));
  const w = span(8, 12) * 2;
  const terrain: Vec[] = [
    { x: 0, y: 0 },
    { x: 20, y: 0 },
  ];
  for (let at = 20 + span(18, 30); at < x - 24; at += span(22, 40)) {
    const middle = 1 - Math.abs((2 * at) / x - 1);
    terrain.push({ x: at, y: Math.round((y * at) / x + span(-6, 10 + reach * 0.09) * middle) });
  }
  terrain.push({ x: x - 7, y }, { x: x + w + 7, y }, { x: x + w + 50, y: y + span(-4, 12) });
  return {
    id: ENDLESS_FROM + round,
    name: `${pick(NAMES)} ${pick(PLACES)}${pick(ENDS)}`,
    theme: pick(THEMES),
    terrain,
    castle: {
      x,
      y,
      w,
      h: span(11, 16),
      style: pick(['twin', 'keep', 'stair', 'citadel'] as const),
      strength: machine === 'small' ? 1 : Math.min(3.5, 1.8 + round * 0.15),
    },
    target: 0.6,
    shots: 5,
    budget: 30,
    wind: span(-Math.min(10, 2 + round), Math.min(6, 2 + round)) + 0,
    timeScale: Math.min(0.4, 0.25 + round * 0.01),
    machines: machine === 'large' ? ['large', 'medium'] : [machine],
    defaultStone: stone,
    timingGlow: false,
  };
}

/** Make a level for this round, and offer it only once the solver has hit and beaten it. */
export function endlessLevel(seed: number, round: number): Level {
  for (let i = 0; i < TRIES; i++) {
    const level = draft(seed * 7919 + round * 104729 + i * 31, round);
    const best = workableLoadouts({
      ...level,
      machines: [level.machines[0]!],
    }).find((r) => r.stone === level.defaultStone);
    if (!best || best.windowMs < LEAST_WINDOW) continue;
    const after = playOut(level, best.machine, best.stone, 0.5);
    if ((after.at(-1) ?? 1) <= level.target) return level;
  }
  throw new Error('No fair siege could be found');
}
