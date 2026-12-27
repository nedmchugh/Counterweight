import type { Level } from './schema';

export const LEVELS: readonly Level[] = [
  {
    id: 1,
    name: 'The Meadow',
    intro:
      'A flat meadow, a still morning and a wall that has never done anything to you. ' +
      'Trip the trigger, watch the stone climb, and open the sling just before it reaches the top.',
    terrain: [{ x: 0, y: 0 }],
    castle: { x: 75, y: 0, w: 24, h: 14 },
    target: 0.7,
    shots: 5,
    budget: 16,
    wind: 0,
    timeScale: 0.25,
    machines: ['small'],
    defaultStone: 25,
    timingGlow: true,
  },
];
