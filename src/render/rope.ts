import type { Vec } from '../sim/vec';

const NODES = 9;
const STEP = 1 / 240;

/** The empty sling after a shot. Purely for show: nothing in the simulation reads it. */
export class LooseRope {
  private now: { x: number; y: number }[] = [];
  private before: { x: number; y: number }[] = [];
  private carry = 0;

  constructor(from: Vec, to: Vec, velocity: Vec) {
    for (let i = 0; i < NODES; i++) {
      const f = i / (NODES - 1);
      const p = { x: from.x + (to.x - from.x) * f, y: from.y + (to.y - from.y) * f };
      this.now.push(p);
      this.before.push({
        x: p.x - velocity.x * f * STEP * 0.4,
        y: p.y - velocity.y * f * STEP * 0.4,
      });
    }
    this.link = Math.hypot(to.x - from.x, to.y - from.y) / (NODES - 1);
  }

  private readonly link: number;

  update(anchor: Vec, seconds: number): readonly Vec[] {
    this.carry = Math.min(this.carry + seconds, 0.1);
    for (; this.carry >= STEP; this.carry -= STEP) {
      for (let i = 1; i < NODES; i++) {
        const p = this.now[i]!;
        const q = this.before[i]!;
        const vx = (p.x - q.x) * 0.996;
        const vy = (p.y - q.y) * 0.996;
        this.before[i] = { ...p };
        p.x += vx;
        p.y = Math.max(0, p.y + vy - 9.81 * STEP * STEP);
      }
      for (let pass = 0; pass < 12; pass++) {
        this.now[0] = { ...anchor };
        for (let i = 1; i < NODES; i++) {
          const a = this.now[i - 1]!;
          const b = this.now[i]!;
          const d = Math.hypot(b.x - a.x, b.y - a.y) || 1e-6;
          const pull = ((d - this.link) / d) * (i === 1 ? 1 : 0.5);
          const dx = (b.x - a.x) * pull;
          const dy = (b.y - a.y) * pull;
          b.x -= dx;
          b.y -= dy;
          if (i > 1) {
            a.x += dx;
            a.y += dy;
          }
        }
      }
    }
    return this.now;
  }
}
