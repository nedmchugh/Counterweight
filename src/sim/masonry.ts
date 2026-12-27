/**
 * How the castle answers a hit. The stone's flight is honest; these numbers are not, on purpose. A
 * real 10 kg stone would hardly mark a wall, so strength and shove are tuned here for fun.
 */
export type Material = 'timber' | 'rubble' | 'dressed' | 'iron';

export interface MaterialSpec {
  /** Energy that destroys one untouched block, J. */
  readonly toughness: number;
  /** How well mortar holds: cracks reach less far for higher values. Gate hinges are brittle. */
  readonly mortar: number;
  /** Mass per square meter of face, kg. Far lighter than masonry, so a stone can shift it. */
  readonly density: number;
}

export const MATERIALS: Readonly<Record<Material, MaterialSpec>> = {
  timber: { toughness: 1300, mortar: 0.8, density: 45 },
  rubble: { toughness: 2600, mortar: 1, density: 90 },
  dressed: { toughness: 4000, mortar: 1.2, density: 110 },
  iron: { toughness: 7000, mortar: 0.6, density: 130 },
};

export const MASONRY = {
  /** Fixed step for rubble, s. */
  dt: 1 / 120,
  /** Reach of a blow, m, times the cube root of its energy in joules. */
  blastReach: 0.4,
  /** Mortar cracks this far around a blow, and in everything above it, in the same units. */
  crackReach: 0.35,
  /** Above this energy, J, the rest counts for less, by this power. */
  fullEnergy: 12000,
  easing: 0.4,
  /** Stones above this mass, kg, shove no harder than one of this mass at the same energy. */
  fullMass: 25,
  /** Share of a scraping blow's sideways energy that still counts. */
  glanceShare: 0.25,
  /** Shove given to blocks inside the blast, as a multiple of the stone's momentum. */
  shove: 80,
  /** Upward lean of that shove, as a share of the sideways part. */
  lift: 0.35,
  /** The stone keeps this share of its speed as it goes into the wall. */
  stoneKeeps: 0.45,
  /** Knocks between blocks: share of the energy that harms them, and the speed change ignored, m/s. */
  knockShare: 0.4,
  knockIgnore: 3,
  /** Mortar lets go when pulled this far apart, m, or twisted this far, rad. */
  mortarStretch: 0.06,
  mortarTwist: 0.05,
  /** Mortar can hold blocks out this far beyond whatever stands under them, m. */
  overhang: 1.6,
  /** Grip between blocks; and once unsupported, so they fall instead of wedging into an arch. */
  friction: 0.75,
  slipping: 0.05,
  /** Rubble steps between looks at what is holding up what. */
  supportEvery: 12,
  /** Joints of a block this badly hurt give way, 0 to 1. */
  looseAt: 0.6,
  /** A block still counts as standing within this distance and tilt of its place, m and rad. */
  standingShift: 0.7,
  standingTilt: 0.35,
  /** Grip of the foundations on the ground, so a wall breaks where it is hit instead of sliding. */
  footing: 2.5,
  chunkLife: 2.6,
  /** The dust must settle within this long, s, or it is frozen as it is. */
  maxCollapse: 7,
  /** Settled means nothing faster than this, m/s, for this many steps. */
  stillSpeed: 0.12,
  stillSteps: 24,
} as const;

/** Share of an untouched block's health lost to a blow. Never falls as the energy rises. */
export function damageFrom(energy: number, material: Material): number {
  return Math.max(0, energy) / MATERIALS[material].toughness;
}

/**
 * The energy a hit counts for. The biggest stone carries a hundred times the energy of the smallest,
 * and unchecked it would leave no castle at all. Still always more for a harder hit.
 */
export function blowOf(energy: number): number {
  const { fullEnergy, easing } = MASONRY;
  return energy <= fullEnergy ? energy : fullEnergy * (energy / fullEnergy) ** easing;
}
