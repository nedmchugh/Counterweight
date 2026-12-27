import type { Frame } from '../game/game';
import type { Level } from '../levels/schema';
import type { Vec } from '../sim/vec';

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

/** Where the camera would like to be for a frame. */
export function idealView(
  frame: Frame,
  impact: Vec | null,
  level: Level,
  w: number,
  h: number,
): View {
  const { castle } = level;
  const reach = frame.machine.L2 + frame.machine.L3;
  switch (frame.state) {
    case 'ready':
    case 'swinging':
      return fit(-reach * 1.35, reach * 1.35, -reach * 0.42, reach * 1.55, w, h);
    case 'inFlight': {
      const p = frame.freeStone ?? { x: 0, y: 0 };
      const top = Math.max(p.y + 6, reach * 1.7);
      return fit(p.x - 14, p.x + 20, -top * 0.24, top, w, h);
    }
    case 'impact':
    case 'shotResult': {
      const x = impact?.x ?? castle.x;
      const near = x > castle.x - 40 && x < castle.x + castle.w + 40;
      const x0 = near ? Math.min(x, castle.x) - 9 : x - 18;
      const x1 = near ? Math.max(x, castle.x + castle.w) + 9 : x + 18;
      return fit(x0, x1, castle.y - 7, castle.y + castle.h + 13, w, h);
    }
    default:
      return fit(-14, castle.x + castle.w + 10, -20, 30, w, h);
  }
}

/** Move toward the target by an amount that depends on elapsed time, not on frame count. */
export function follow(view: View, target: View, seconds: number, rate: number): void {
  const k = 1 - Math.exp(-seconds * rate);
  view.x += (target.x - view.x) * k;
  view.y += (target.y - view.y) * k;
  view.scale *= (target.scale / view.scale) ** k;
}
