import type { Theme } from '../levels/schema';

export type Call = 'bird' | 'owl' | 'gull' | 'frog' | 'cricket' | 'drip' | 'crackle' | 'none';

export interface Air {
  /** Pitch of the wind through this landscape, Hz, and its share of the mix. */
  readonly wind: number;
  readonly breeze: number;
  /** Moving water: steady for a river, in slow waves for the sea. */
  readonly water: number;
  readonly surf: boolean;
  /** Something large and unhappy under the ground. */
  readonly rumble: number;
  readonly calls: readonly Call[];
  /** Mean time between calls, s. */
  readonly every: number;
}

const base: Air = {
  wind: 420,
  breeze: 0.05,
  water: 0,
  surf: false,
  rumble: 0,
  calls: ['none'],
  every: 5,
};

export const AIRS: Readonly<Record<Theme, Air>> = {
  meadow: { ...base, calls: ['bird'], every: 2.6 },
  hills: { ...base, wind: 360, calls: ['bird', 'cricket'], every: 3.2 },
  river: { ...base, water: 0.16, calls: ['bird', 'drip'], every: 3 },
  hilltop: { ...base, wind: 300, breeze: 0.07, calls: ['cricket'], every: 1.6 },
  coast: { ...base, wind: 520, water: 0.3, surf: true, calls: ['gull'], every: 5 },
  forest: { ...base, wind: 260, breeze: 0.06, calls: ['bird', 'owl'], every: 3.4 },
  desert: { ...base, wind: 700, breeze: 0.07 },
  swamp: {
    ...base,
    wind: 200,
    water: 0.04,
    calls: ['frog', 'frog', 'cricket', 'drip'],
    every: 1.3,
  },
  mountain: { ...base, wind: 620, breeze: 0.1, calls: ['owl'], every: 11 },
  volcano: { ...base, wind: 160, rumble: 0.5, calls: ['crackle'], every: 0.5 },
};
