/** Progress and settings, kept in the browser. Never throws: a broken save is just a new game. */
export interface Settings {
  readonly effects: number;
  readonly ambience: number;
  readonly muted: boolean;
  readonly speech: boolean;
  /** Null follows the system's own preference. */
  readonly reducedMotion: boolean | null;
  readonly highContrast: boolean;
  readonly assist: boolean;
}

export interface LevelRecord {
  readonly stars: number;
  readonly best: number;
}

export interface Save {
  readonly version: number;
  /** Results by level number. A level with a record has been won. */
  readonly levels: Readonly<Record<number, LevelRecord>>;
  readonly settings: Settings;
  /** The furthest siege won in Endless Siege. */
  readonly endlessBest: number;
}

export const SAVE_KEY = 'counterweight.save';
export const SAVE_VERSION = 2;

export const NEW_SAVE: Save = {
  version: SAVE_VERSION,
  levels: {},
  settings: {
    effects: 0.8,
    ambience: 0.5,
    muted: false,
    speech: false,
    reducedMotion: null,
    highContrast: false,
    assist: false,
  },
  endlessBest: 0,
};

type Loose = Record<string, unknown>;
const isObject = (v: unknown): v is Loose =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Each entry turns a save of that version into the next one. */
const MIGRATIONS: Readonly<Record<number, (old: Loose) => Loose>> = {
  // Version 1 came before Endless Siege.
  1: (old) => ({ ...old, version: 2, endlessBest: 0 }),
};

const number = (v: unknown, low: number, high: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(Math.max(v, low), high) : fallback;
const flag = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);

/** Keep whatever makes sense and replace the rest with defaults. */
export function parseSave(text: string | null): Save {
  let data: unknown;
  try {
    data = JSON.parse(text ?? 'null');
  } catch {
    return NEW_SAVE;
  }
  if (!isObject(data)) return NEW_SAVE;
  while (typeof data.version === 'number' && data.version < SAVE_VERSION) {
    const step = MIGRATIONS[data.version];
    if (!step) return NEW_SAVE;
    data = step(data as Loose);
    if (!isObject(data)) return NEW_SAVE;
  }
  if (data.version !== SAVE_VERSION) return NEW_SAVE;

  const levels: Record<number, LevelRecord> = {};
  for (const [id, record] of Object.entries(isObject(data.levels) ? data.levels : {})) {
    if (!/^[1-9]\d*$/.test(id) || !isObject(record)) continue;
    levels[Number(id)] = {
      stars: Math.round(number(record.stars, 1, 3, 1)),
      best: Math.round(number(record.best, 0, 1e6, 0)),
    };
  }
  const s = isObject(data.settings) ? data.settings : {};
  const base = NEW_SAVE.settings;
  return {
    version: SAVE_VERSION,
    levels,
    settings: {
      effects: number(s.effects, 0, 1, base.effects),
      ambience: number(s.ambience, 0, 1, base.ambience),
      muted: flag(s.muted, base.muted),
      speech: flag(s.speech, base.speech),
      reducedMotion: typeof s.reducedMotion === 'boolean' ? s.reducedMotion : null,
      highContrast: flag(s.highContrast, base.highContrast),
      assist: flag(s.assist, base.assist),
    },
    endlessBest: Math.round(number(data.endlessBest, 0, 1e6, 0)),
  };
}

export function recordWin(save: Save, id: number, stars: number, points: number): Save {
  const old = save.levels[id];
  const record = {
    stars: Math.max(stars, old?.stars ?? 0),
    best: Math.max(points, old?.best ?? 0),
  };
  return { ...save, levels: { ...save.levels, [id]: record } };
}

/** Level 1 is always open; each win opens the next. */
export function isUnlocked(save: Save, id: number): boolean {
  return id === 1 || !!save.levels[id - 1] || !!save.levels[id];
}

export class SaveStore {
  current: Save;

  /** `storage` is a function because merely touching localStorage can throw when it is blocked. */
  constructor(private readonly storage: () => Pick<Storage, 'getItem' | 'setItem'>) {
    let text: string | null = null;
    try {
      text = storage().getItem(SAVE_KEY);
    } catch {
      // Blocked storage: play on without it.
    }
    this.current = parseSave(text);
  }

  update(next: Save): void {
    this.current = next;
    try {
      this.storage().setItem(SAVE_KEY, JSON.stringify(next));
    } catch {
      // Full or blocked storage: progress lasts until the page closes.
    }
  }

  /** Forget progress but keep the player's settings. */
  reset(): void {
    this.update({ ...NEW_SAVE, settings: this.current.settings });
  }
}
