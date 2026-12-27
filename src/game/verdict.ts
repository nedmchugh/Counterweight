import type { HitWindow } from '../sim/window';
import type { ShotResult } from './game';

/**
 * How far outside the good window a release was, in the player's own seconds. Negative is early,
 * positive late, zero inside it. Null when no timing could have worked.
 */
export function timingError(
  release: number,
  window: HitWindow | null,
  timeScale: number,
): number | null {
  if (!window) return null;
  if (release < window.from) return (release - window.from) / timeScale;
  if (release > window.to) return (release - window.to) / timeScale;
  return 0;
}

/** Plain words for a shot, until the narrator arrives in milestone 5. */
export function verdict(
  result: ShotResult,
  error: number | null,
): { title: string; detail: string } {
  if (result.outcome === 'hit') {
    const lost = Math.round(result.before * 100) - Math.round(result.after * 100);
    const at = `Struck ${result.hitHeight.toFixed(1)} m up`;
    if (lost < 1) return { title: 'Hit!', detail: `${at}. The wall is cracked but standing.` };
    const title = lost >= 20 ? 'Devastating!' : lost >= 8 ? 'Solid hit!' : 'Hit!';
    return { title, detail: `${at} and brought down ${lost}% of the wall.` };
  }
  const title = {
    skip: 'Skipped into the wall',
    short: `Short by ${result.missedBy.toFixed(0)} m`,
    long: `Long by ${result.missedBy.toFixed(0)} m`,
    backward: 'Wrong way',
    groundRoll: 'It never left the ground',
  }[result.outcome];
  if (error === null) {
    return { title, detail: 'This stone cannot reach the wall from here. Try another.' };
  }
  if (result.automatic) {
    return { title, detail: 'The sling was never opened. Press Space again during the swing.' };
  }
  const by = `${Math.abs(error).toFixed(2)} s`;
  if (error < 0) return { title, detail: `Released ${by} too early. Hold on a little longer.` };
  if (error > 0) return { title, detail: `Released ${by} too late. Let go a little sooner.` };
  return { title, detail: 'The timing was right on the edge.' };
}
