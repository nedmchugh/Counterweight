/** Gravity, m/s². */
export const G = 9.81;
/** Fixed step for the swing and the flight, s. */
export const SWING_DT = 1 / 480;
/** Open the sling on its own after this long without a release, s of simulation time. */
export const AUTO_RELEASE_TIME = 4;
/** ...or once the sling has gone all the way round, rad. */
export const AUTO_RELEASE_PHI = -2 * Math.PI;

export const STONE_DENSITY = 2600;
export const DRAG_COEFFICIENT = 0.47;
export const AIR_DENSITY = 1.225;

/** Viscous damping of the empty machine, as a rate (1/s) on each joint. Applied only after release. */
export const RECOIL_ARM_DAMPING = 0.8;
export const RECOIL_WEIGHT_DAMPING = 1.4;

/** By now the empty machine is at rest, s. Later times need no further simulation. */
export const RECOIL_REST_TIME = 40;

/** What a stone does once it has touched something. Cosmetic: scoring uses the first contact. */
export const TUMBLE = {
  restitution: 0.28,
  tangentialKeep: 0.72,
  /** Below this rebound speed (m/s) a stone rolls instead of bouncing. */
  rollBelow: 1.2,
  /** Rolling resistance, as a fraction of g. */
  rollingResistance: 0.22,
  maxTime: 8,
} as const;
