import type { ShotResult } from '../game/game';
import type { Level } from '../levels/schema';

export const SHOT_KINDS = [
  'neverReleased',
  'groundRoll',
  'backward',
  'straightUp',
  'slammedDown',
  'hitObstacle',
  'farShort',
  'nearShort',
  'farLong',
  'nearLong',
  'glancingHit',
  'solidHit',
  'devastatingHit',
] as const;
export type ShotKind = (typeof SHOT_KINDS)[number];

/** Boundaries between kinds. Each value belongs to the kind named. */
export const LIMITS = {
  /** Share of the wall a hit must bring down. */
  solidFrom: 0.08,
  devastatingFrom: 0.2,
  /** Meters from the castle that still count as near. */
  nearWithin: 15,
  /** Launch angles that count as straight up, degrees. */
  upFrom: 75,
  upTo: 105,
  /** At or below this launch angle a stone is thrown at the ground. */
  downFrom: -3,
} as const;

export type ShotFacts = Pick<
  ShotResult,
  'outcome' | 'automatic' | 'distance' | 'missedBy' | 'before' | 'after'
> & { readonly release: Pick<ShotResult['release'], 'angleDeg'> };

export function classifyShot(shot: ShotFacts, level: Pick<Level, 'obstacle'>): ShotKind {
  const { outcome, distance, missedBy } = shot;
  if (outcome === 'hit' || outcome === 'skip') {
    // Rounding keeps 0.92 → 0.84 on the right side of an 8% boundary.
    const lost = Math.round((shot.before - shot.after) * 1000) / 1000;
    if (lost >= LIMITS.devastatingFrom) return 'devastatingHit';
    return lost >= LIMITS.solidFrom ? 'solidHit' : 'glancingHit';
  }
  if (shot.automatic) return 'neverReleased';
  if (outcome === 'groundRoll') return 'groundRoll';
  const { angleDeg } = shot.release;
  if (angleDeg >= LIMITS.upFrom && angleDeg <= LIMITS.upTo) return 'straightUp';
  if (distance < 0) return 'backward';
  if (angleDeg <= LIMITS.downFrom) return 'slammedDown';
  const { obstacle } = level;
  if (obstacle && distance >= obstacle.from && distance <= obstacle.to) return 'hitObstacle';
  const near = missedBy <= LIMITS.nearWithin;
  if (outcome === 'long') return near ? 'nearLong' : 'farLong';
  return near ? 'nearShort' : 'farShort';
}

export const isHit = (kind: ShotKind): boolean => kind.endsWith('Hit');
