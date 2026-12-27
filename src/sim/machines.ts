import { STONE_DENSITY } from './constants';

export type MachineId = 'small' | 'medium' | 'large';

/** Lengths in meters, masses in kilograms. Names follow section 3.1 of the design brief. */
export interface MachineSpec {
  readonly id: MachineId;
  readonly name: string;
  /** Short arm. */
  readonly L1: number;
  /** Long arm. */
  readonly L2: number;
  /** Sling. */
  readonly L3: number;
  /** Counterweight hanger. */
  readonly L4: number;
  /** Axle height. */
  readonly H: number;
  /** Counterweight mass. */
  readonly M: number;
  /** Arm mass. */
  readonly ma: number;
  readonly stones: readonly number[];
}

export const MACHINES: Readonly<Record<MachineId, MachineSpec>> = {
  small: {
    id: 'small',
    name: 'Small',
    L1: 1.0,
    L2: 4.0,
    L3: 3.6,
    L4: 0.8,
    H: 2.8,
    M: 1200,
    ma: 60,
    stones: [10, 25, 50],
  },
  medium: {
    id: 'medium',
    name: 'Medium',
    L1: 1.6,
    L2: 6.4,
    L3: 5.8,
    L4: 1.3,
    H: 4.5,
    M: 5000,
    ma: 250,
    stones: [10, 25, 50, 100, 200],
  },
  large: {
    id: 'large',
    name: 'Large',
    L1: 2.5,
    L2: 10.0,
    L3: 9.0,
    L4: 2.0,
    H: 7.0,
    M: 14000,
    ma: 900,
    stones: [10, 25, 50, 100, 200],
  },
};

export function stoneRadius(mass: number): number {
  return Math.cbrt((3 * mass) / (4 * Math.PI * STONE_DENSITY));
}
