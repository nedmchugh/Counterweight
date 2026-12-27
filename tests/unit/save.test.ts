import { describe, expect, it } from 'vitest';
import {
  NEW_SAVE,
  SAVE_KEY,
  SAVE_VERSION,
  SaveStore,
  isUnlocked,
  parseSave,
  recordWin,
} from '../../src/game/save';

describe('save data', () => {
  it('starts fresh from nothing, nonsense, or a version from the future', () => {
    for (const text of [
      null,
      '',
      '{',
      'null',
      '7',
      '[]',
      '{"version":99}',
      '{"version":0}',
      '{}',
    ]) {
      expect(parseSave(text)).toEqual(NEW_SAVE);
    }
  });

  it('brings version 1 up to date without losing anything', () => {
    const old = { version: 1, levels: { 1: { stars: 3, best: 800 } }, settings: { muted: true } };
    const save = parseSave(JSON.stringify(old));
    expect(save.version).toBe(SAVE_VERSION);
    expect(save.levels[1]).toEqual({ stars: 3, best: 800 });
    expect(save.settings.muted).toBe(true);
    expect(save.endlessBest).toBe(0);
  });

  it('keeps what makes sense and repairs the rest', () => {
    const save = parseSave(
      JSON.stringify({
        version: 2,
        levels: { 1: { stars: 9, best: -4 }, 2: 'won', x: { stars: 1 }, 3: {} },
        settings: { effects: 'loud', ambience: 7, assist: true, reducedMotion: false },
        endlessBest: 'many',
      }),
    );
    expect(save.levels).toEqual({ 1: { stars: 3, best: 0 }, 3: { stars: 1, best: 0 } });
    expect(save.settings).toEqual({
      ...NEW_SAVE.settings,
      ambience: 1,
      assist: true,
      reducedMotion: false,
    });
    expect(save.endlessBest).toBe(0);
    expect(parseSave('{"version":2,"levels":[],"settings":3}')).toEqual(NEW_SAVE);
  });

  it('keeps the best result and unlocks the next level', () => {
    let save = recordWin(NEW_SAVE, 1, 2, 500);
    save = recordWin(save, 1, 1, 900);
    expect(save.levels[1]).toEqual({ stars: 2, best: 900 });
    expect([1, 2, 3].map((id) => isUnlocked(save, id))).toEqual([true, true, false]);
    expect(isUnlocked(NEW_SAVE, 2)).toBe(false);
  });

  it('writes, reads back and resets, keeping the settings', () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
    const store = new SaveStore(() => storage);
    const settings = { ...store.current.settings, assist: true };
    store.update({ ...recordWin(store.current, 1, 3, 700), settings });
    expect(data.has(SAVE_KEY)).toBe(true);
    expect(new SaveStore(() => storage).current).toEqual(store.current);
    store.reset();
    expect(store.current).toEqual({ ...NEW_SAVE, settings });
  });

  it('plays on when storage is blocked', () => {
    const store = new SaveStore(() => {
      throw new Error('blocked');
    });
    store.update(recordWin(store.current, 1, 1, 1));
    expect(store.current.levels[1]?.stars).toBe(1);
  });
});
