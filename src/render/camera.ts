import type { Frame } from '../game/game';
import type { Level } from '../levels/schema';
import type { Vec } from '../sim/vec';
import { groundHeight } from '../sim/world';

export interface View {
  /** World point at the middle of the screen, m. */
  x: number;
  y: number;
  /** Pixels per meter. */
  scale: number;
}

function fit(x0: number, x1: number, y0: number, y1: number, w: number, h: number): View {
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, scale: Math.min(w / (x1 - x0), h / (y1 - y0)) };
}

export interface Subject {
  readonly frame: Frame;
  readonly level: Level;
  readonly terrain: readonly Vec[];
  readonly impact: Vec | null;
  /** Seconds in the present state. */
  readonly since: number;
  readonly calm: boolean;
}

/** How long the scouts look at the castle before the view draws back, s. */
const SCOUTING = 1.6;

/** Machine and castle in one picture, with whatever lies between. */
function overview({ level, terrain, frame }: Subject, w: number, h: number): View {
  const { castle } = level;
  const right = castle.x + castle.w + 16;
  const seen = terrain.filter((p) => p.x > -20 && p.x < right).map((p) => p.y);
  const top = Math.max(castle.y + castle.h + 10, ...seen);
  const bottom = Math.min(0, ...seen);
  // While the narrator talks at the bottom of the screen, the land is shown above the words.
  const floor = frame.state === 'levelIntro' ? 0.47 : 0.28;
  const view = fit(-20, right, bottom, top, w, h * (0.92 - floor));
  return { ...view, y: bottom + (h * (0.5 - floor)) / view.scale };
}

function castleView({ level, impact }: Subject, w: number, h: number): View {
  const { castle } = level;
  const x = impact?.x ?? castle.x;
  const near = x > castle.x - 40 && x < castle.x + castle.w + 40;
  const x0 = near ? Math.min(x, castle.x) - 9 : x - 18;
  const x1 = near ? Math.max(x, castle.x + castle.w) + 9 : x + 18;
  const y = near ? castle.y : (impact?.y ?? castle.y);
  return fit(x0, x1, y - 15, y + castle.h + 13, w, h);
}

/** Where the camera would like to be for a frame. */
export function idealView(subject: Subject, w: number, h: number): View {
  const { frame, level, terrain, since, calm } = subject;
  const { castle } = level;
  const reach = frame.machine.L2 + frame.machine.L3;
  switch (frame.state) {
    case 'ready':
    case 'swinging':
      return fit(-reach * 1.35, reach * 1.35, -reach * 0.42, reach * 1.55, w, h);
    case 'inFlight': {
      const p = frame.freeStone ?? { x: 0, y: 0 };
      const ground = groundHeight(terrain, p.x);
      const top = Math.max(p.y + 7, ground + reach * 1.7);
      const bottom = ground - (top - ground) * 0.22;
      // Bring the castle into the picture as the stone comes up to it.
      const close =
        Math.min(1, Math.max(0, 1 - (castle.x - p.x) / 90)) * (p.x < castle.x + 45 ? 1 : 0);
      const right = p.x + 20 + close * Math.max(0, castle.x + castle.w + 6 - p.x - 20);
      const low = bottom + close * (Math.min(bottom, castle.y - 8) - bottom);
      const high = top + close * (Math.max(top, castle.y + castle.h + 6) - top);
      return fit(p.x - 16, right, low, high, w, h);
    }
    case 'impact':
    case 'shotResult':
    case 'levelWon':
    case 'levelLost':
      return castleView(subject, w, h);
    case 'levelIntro':
      return since < SCOUTING && !calm
        ? castleView({ ...subject, impact: null }, w, h)
        : overview(subject, w, h);
    default:
      return overview(subject, w, h);
  }
}

/** Move toward the target by an amount that depends on elapsed time, not on frame count. */
export function follow(view: View, target: View, seconds: number, rate: number): void {
  const k = 1 - Math.exp(-seconds * rate);
  view.x += (target.x - view.x) * k;
  view.y += (target.y - view.y) * k;
  view.scale *= (target.scale / view.scale) ** k;
}
