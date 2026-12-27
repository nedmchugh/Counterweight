import type { ShotResult } from '../game/game';
import { timingError } from '../game/verdict';
import type { Level } from '../levels/schema';
import { makeRng } from '../sim/rng';
import { type ShotKind, classifyShot, isHit } from './classify';
import * as lines from './lines';

/** Deals lines from each pool in a random order, repeating none until the pool runs out. */
export class LinePicker {
  private readonly random: () => number;
  private readonly bags = new Map<readonly string[], string[]>();
  private readonly last = new Map<readonly string[], string>();

  constructor(seed: number) {
    this.random = makeRng(seed);
  }

  pick(pool: readonly string[]): string {
    let bag = this.bags.get(pool);
    if (!bag || bag.length === 0) {
      bag = [...pool];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j]!, bag[i]!];
      }
      // Lines are dealt from the end, so the last one heard must not be there.
      if (bag.length > 1 && bag.at(-1) === this.last.get(pool)) bag.unshift(bag.pop()!);
      this.bags.set(pool, bag);
    }
    const line = bag.pop()!;
    this.last.set(pool, line);
    return line;
  }
}

/** "0.2 seconds", or "a hair" when the number would be too small to act on. */
export function sayTime(seconds: number): string {
  const rounded = Math.round(Math.abs(seconds) * 10) / 10;
  if (rounded < 0.1) return 'a hair';
  return rounded === 1 ? 'one second' : `${rounded} seconds`;
}

const MISSES_FOR_KINDNESS = 3;

export class Narrator {
  private readonly picker: LinePicker;
  private misses = 0;
  private previous: ShotKind | null = null;

  constructor(seed: number) {
    this.picker = new LinePicker(seed);
  }

  intro(level: Pick<Level, 'id'>): string {
    this.misses = 0;
    this.previous = null;
    return this.picker.pick(lines.INTROS[level.id] ?? lines.ENDLESS_INTROS);
  }

  shot(result: ShotResult, level: Level, shotsLeft: number, timeScale: number): string {
    const kind = classifyShot(result, level);
    const repeated = kind === this.previous && !isHit(kind);
    this.previous = kind;
    const said: string[] = [];

    if (isHit(kind)) {
      this.misses = 0;
      said.push(this.picker.pick(lines.REACTIONS[kind]));
      // A stone that skipped in off the grass was still mistimed, and can be told so.
      if (result.outcome === 'skip') said.push(this.advice(result, timeScale));
    } else if (++this.misses >= MISSES_FOR_KINDNESS) {
      said.push(this.kindness(kind, result, timeScale));
    } else {
      said.push(this.picker.pick(repeated ? lines.REPEAT : lines.REACTIONS[kind]));
      if (kind !== 'neverReleased') said.push(this.advice(result, timeScale));
    }
    if (shotsLeft === 1 && result.after > level.target) {
      said.push(this.picker.pick(lines.LAST_SHOT));
    }
    return said.filter(Boolean).join(' ');
  }

  ending(won: boolean, firstTry: boolean): string {
    this.misses = 0;
    this.previous = null;
    return this.picker.pick(won ? (firstTry ? lines.FIRST_TRY : lines.WON) : lines.LOST);
  }

  /** Early or late comes from the release itself, never from where the stone happened to land. */
  private advice(result: ShotResult, timeScale: number): string {
    const error = timingError(result.release.time, result.window, timeScale);
    if (error === null) return this.picker.pick(lines.CANNOT_REACH);
    if (error === 0) return '';
    return this.picker.pick(error < 0 ? lines.EARLY : lines.LATE);
  }

  private kindness(kind: ShotKind, result: ShotResult, timeScale: number): string {
    if (kind === 'neverReleased') return this.picker.pick(lines.KIND_SILENT);
    const error = timingError(result.release.time, result.window, timeScale);
    if (error === null) return this.picker.pick(lines.CANNOT_REACH);
    if (error === 0) return this.picker.pick(lines.REACTIONS[kind]);
    const pool = error < 0 ? lines.KIND_EARLY : lines.KIND_LATE;
    return this.picker.pick(pool).replace('{time}', sayTime(error));
  }
}
