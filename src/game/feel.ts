/**
 * Everything that shapes how a shot feels, apart from the physics. Real seconds unless noted.
 * The slow-motion factor itself is per level: see `timeScale` in src/levels/data.ts.
 */
export const FEEL = {
  /** How long the world takes to return to full speed after the sling opens. */
  easeToFullSpeed: 0.6,
  /** The world stops dead for a moment when a stone strikes the castle, ms, by force of the blow. */
  hitStopLeast: 35,
  hitStopMost: 95,
  /** Assist mode plays the swing at this share of its usual speed. */
  assistScale: 0.6,
  /** The shortest and longest time to watch the stone settle before the result appears. */
  minImpactTime: 0.9,
  maxImpactTime: 2.4,
  /** Presses this soon after a result or a reload are leftovers from mashing, so ignore them. */
  pressGuard: 0.35,
} as const;
