import { describe, expect, it } from 'vitest';
import type { ShotResult } from '../../src/game/game';
import { LEVELS } from '../../src/levels/data';
import { LIMITS, SHOT_KINDS, type ShotFacts, classifyShot } from '../../src/narrator/classify';
import * as lines from '../../src/narrator/lines';
import { LinePicker, Narrator, sayTime } from '../../src/narrator/narrator';

const level = LEVELS[5]!; // The one with a ridge.
const facts = (f: Partial<ShotFacts> & { angle?: number } = {}): ShotFacts => ({
  outcome: 'short',
  automatic: false,
  distance: 50,
  missedBy: 100,
  before: 1,
  after: 1,
  ...f,
  release: { angleDeg: f.angle ?? 45 },
});
const kind = (f: Parameters<typeof facts>[0]): string => classifyShot(facts(f), level);

describe('shot classifier', () => {
  it('knows every kind of shot', () => {
    const seen = [
      kind({ automatic: true }),
      kind({ outcome: 'groundRoll', distance: -1, angle: 180 }),
      kind({ outcome: 'backward', distance: -30, angle: 130 }),
      kind({ outcome: 'backward', distance: -5, angle: 95 }),
      kind({ angle: -40, distance: 9 }),
      kind({ distance: level.obstacle!.from + 5 }),
      kind({}),
      kind({ missedBy: 4, distance: 300 }),
      kind({ outcome: 'long', missedBy: 60, distance: 400 }),
      kind({ outcome: 'long', missedBy: 6, distance: 360 }),
      kind({ outcome: 'hit', after: 0.97 }),
      kind({ outcome: 'hit', after: 0.88 }),
      kind({ outcome: 'hit', after: 0.5 }),
    ];
    expect(seen).toEqual([...SHOT_KINDS]);
  });

  it('puts each boundary on the documented side', () => {
    const hit = (lost: number): string =>
      kind({ outcome: 'hit', before: 0.92, after: 0.92 - lost });
    expect(hit(LIMITS.solidFrom)).toBe('solidHit');
    expect(hit(LIMITS.solidFrom - 0.002)).toBe('glancingHit');
    expect(hit(LIMITS.devastatingFrom)).toBe('devastatingHit');
    expect(hit(LIMITS.devastatingFrom - 0.002)).toBe('solidHit');
    expect(kind({ missedBy: LIMITS.nearWithin, distance: 300 })).toBe('nearShort');
    expect(kind({ missedBy: LIMITS.nearWithin + 0.1, distance: 300 })).toBe('farShort');
    expect(kind({ angle: LIMITS.upFrom })).toBe('straightUp');
    expect(kind({ angle: LIMITS.upFrom - 0.1 })).toBe('farShort');
    expect(kind({ angle: LIMITS.upTo, distance: -9 })).toBe('straightUp');
    expect(kind({ angle: LIMITS.upTo + 0.1, distance: -9 })).toBe('backward');
    expect(kind({ angle: LIMITS.downFrom })).toBe('slammedDown');
    expect(kind({ distance: level.obstacle!.to })).toBe('hitObstacle');
    expect(kind({ distance: level.obstacle!.to + 0.1 })).toBe('farShort');
    expect(classifyShot(facts({ distance: 148 }), LEVELS[0]!)).toBe('farShort');
  });

  it('counts a stone that hit something as a hit, even if nobody opened the sling', () => {
    expect(kind({ outcome: 'hit', automatic: true, after: 0.9 })).toBe('solidHit');
    expect(kind({ outcome: 'skip', after: 0.99 })).toBe('glancingHit');
  });
});

describe('the script', () => {
  const pools = Object.entries({
    ...lines.REACTIONS,
    early: lines.EARLY,
    late: lines.LATE,
    repeat: lines.REPEAT,
    last: lines.LAST_SHOT,
    won: lines.WON,
    first: lines.FIRST_TRY,
    lost: lines.LOST,
  });
  it.each(pools)('has eight different lines for %s', (_, pool) => {
    expect(new Set(pool).size).toBeGreaterThanOrEqual(8);
  });
  it('has three introductions for every level', () => {
    for (const { id } of LEVELS) expect(new Set(lines.INTROS[id]).size).toBeGreaterThanOrEqual(3);
  });
  it('never uses the same line for two things', () => {
    const all = [...pools.flatMap(([, p]) => p), ...Object.values(lines.INTROS).flat()];
    expect(new Set(all).size).toBe(all.length);
  });
  it('keeps timing advice out of the lines that are not about timing', () => {
    for (const line of Object.values(lines.REACTIONS).flat()) {
      expect(line).not.toMatch(
        /\b(early|late|later|sooner|earlier|hold on|let go (of it )?(now|when))\b/i,
      );
    }
  });
  it('says the right thing in the lines that are', () => {
    for (const line of [...lines.EARLY, ...lines.KIND_EARLY]) {
      expect(line).not.toMatch(/\b(late|sooner|earlier)\b/i);
      expect(line).toMatch(/early|soon|later|longer|wait|patience/i);
    }
    for (const line of [...lines.LATE, ...lines.KIND_LATE]) {
      expect(line).not.toMatch(/\b(early|later|longer|wait)\b/i);
      expect(line).toMatch(/late|sooner|earlier|too long/i);
    }
  });
});

describe('line picker', () => {
  const pool = ['a', 'b', 'c', 'd'];
  it('repeats nothing until the pool is used up, nor twice running', () => {
    const picker = new LinePicker(3);
    let last = '';
    for (let round = 0; round < 50; round++) {
      const dealt = pool.map(() => picker.pick(pool));
      expect([...dealt].sort()).toEqual(pool);
      expect(dealt[0]).not.toBe(last);
      last = dealt.at(-1)!;
    }
  });
  it('follows its seed', () => {
    const deal = (seed: number): string => {
      const picker = new LinePicker(seed);
      return Array.from({ length: 12 }, () => picker.pick(pool)).join('');
    };
    expect(deal(1)).toBe(deal(1));
    expect(deal(1)).not.toBe(deal(2));
  });
});

describe('narrator', () => {
  const shot = (time: number, more: Partial<ShotResult> = {}): ShotResult => ({
    ...facts(),
    number: 1,
    machine: 'medium',
    stone: 50,
    peak: 10,
    hitHeight: 0,
    path: null as never,
    window: { from: 1, to: 1.03 },
    ...more,
    release: { angleDeg: more.release?.angleDeg ?? 45, time } as ShotResult['release'],
  });
  const has = (text: string, pool: readonly string[]): boolean =>
    pool.some((l) => text.includes(l));

  it('advises from the release and not from the distance', () => {
    const n = new Narrator(1);
    expect(has(n.shot(shot(0.98), level, 3, 0.3), lines.EARLY)).toBe(true);
    // Just as short, but this time from letting go too late.
    expect(has(n.shot(shot(1.1), level, 3, 0.3), lines.LATE)).toBe(true);
  });

  it('notices the same mistake twice', () => {
    const n = new Narrator(1);
    expect(has(n.shot(shot(0.98), level, 3, 0.3), lines.REACTIONS.farShort)).toBe(true);
    expect(has(n.shot(shot(0.98), level, 3, 0.3), lines.REPEAT)).toBe(true);
  });

  it('turns kind and exact after three misses, until something hits', () => {
    const n = new Narrator(1);
    n.shot(shot(0.98), level, 3, 0.3);
    n.shot(shot(0.98), level, 3, 0.3);
    expect(n.shot(shot(0.94), level, 3, 0.3)).toMatch(/0\.2 seconds/);
    expect(n.shot(shot(1.06), level, 3, 0.3)).toMatch(/0\.1 seconds/);
    expect(has(n.shot(shot(0.9, { automatic: true }), level, 3, 0.3), lines.KIND_SILENT)).toBe(
      true,
    );
    expect(has(n.shot(shot(0.9, { window: null }), level, 3, 0.3), lines.CANNOT_REACH)).toBe(true);
    expect(has(n.shot(shot(1.01), level, 3, 0.3), lines.REACTIONS.farShort)).toBe(true);
    const hit = n.shot(shot(1.01, { outcome: 'hit', after: 0.9 }), level, 3, 0.3);
    expect(lines.REACTIONS.solidHit).toContain(hit);
    expect(has(n.shot(shot(0.98), level, 3, 0.3), lines.REACTIONS.farShort)).toBe(true);
  });

  it('mentions the last shot only if the wall still stands', () => {
    const n = new Narrator(1);
    expect(has(n.shot(shot(0.98), level, 1, 0.3), lines.LAST_SHOT)).toBe(true);
    const won = n.shot(shot(1.01, { outcome: 'hit', after: 0.1 }), level, 1, 0.3);
    expect(has(won, lines.LAST_SHOT)).toBe(false);
  });

  it('tells the player when the stone was the problem, or skipped in', () => {
    const n = new Narrator(1);
    expect(has(n.shot(shot(1, { window: null }), level, 3, 0.3), lines.CANNOT_REACH)).toBe(true);
    const skip = shot(1.1, { outcome: 'skip', after: 0.98 });
    expect(has(n.shot(skip, level, 3, 0.3), lines.LATE)).toBe(true);
    expect(n.shot(shot(1.01), level, 3, 0.3)).not.toMatch(/early|late/i);
  });

  it('opens and closes a siege', () => {
    const n = new Narrator(1);
    expect(lines.INTROS[6]).toContain(n.intro(level));
    expect(lines.ENDLESS_INTROS).toContain(n.intro({ id: 1003 }));
    expect(lines.WON).toContain(n.ending(true, false));
    expect(lines.FIRST_TRY).toContain(n.ending(true, true));
    expect(lines.LOST).toContain(n.ending(false, true));
  });

  it('says times a person can use', () => {
    expect([sayTime(-0.23), sayTime(1.02), sayTime(0.03)]).toEqual([
      '0.2 seconds',
      'one second',
      'a hair',
    ]);
  });
});
