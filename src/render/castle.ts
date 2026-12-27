import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { Frame } from '../game/game';
import type { Level } from '../levels/schema';
import type { BlockPlan } from '../sim/castle';
import { TURF, UNIT } from './ground';
import { WALL_RES, cracks, darker, drawBlock, lighter, litWindow, mix, paint } from './paint';
import type { Look } from './themes';

const STAGES = 4;
const POLE = 3.2;
const CLOTH = 8;

/** The same number between 0 and 1 for the same place, whoever asks. */
function chance(x: number, y: number, salt: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + salt * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

interface Piece {
  readonly root: Container;
  readonly crack: Sprite;
  readonly lamp: Sprite | null;
  stage: number;
  seen: number;
}

/** Masonry, windows and banners, following the simulated blocks. */
export class CastleArt {
  readonly root = new Container();
  readonly banners = new Graphics();
  private readonly stones = new Container();
  private readonly pieces = new Map<BlockPlan, Piece>();
  private readonly textures = new Map<string, Texture>();
  private readonly cracks: Texture[] = [];
  private readonly lamp = litWindow();
  private readonly chunks: Sprite[] = [];
  private poles: BlockPlan[] | null = null;
  private round = 0;

  constructor(
    private readonly level: Level,
    private readonly look: Look,
  ) {
    for (let stage = 1; stage <= STAGES; stage++) {
      for (let i = 0; i < 3; i++) this.cracks.push(cracks(stage, stage * 17 + i));
    }
    const { castle } = level;
    // Blocks rest on the simulated ground line, so a footing hides the gap down to the turf.
    const plinth = new Graphics()
      .rect((castle.x - 0.5) * UNIT, -castle.y * UNIT, (castle.w + 1) * UNIT, (TURF + 0.22) * UNIT)
      .fill(darker(look.wall, 0.55))
      .rect((castle.x - 0.5) * UNIT, -castle.y * UNIT, (castle.w + 1) * UNIT, 0.09 * UNIT)
      .fill(darker(look.wall, 0.25));
    this.root.addChild(this.banners, this.stones, plinth);
  }

  private face(
    material: BlockPlan['material'],
    w: number,
    h: number,
    kind: number,
    moss: number,
  ): Texture {
    const key = `${material}/${w.toFixed(2)}/${h.toFixed(2)}/${kind}/${moss.toFixed(1)}`;
    let texture = this.textures.get(key);
    if (!texture) {
      const wide = Math.round(w * WALL_RES);
      const high = Math.round(h * WALL_RES);
      const seed = kind * 97 + wide * 3 + high + moss * 11;
      const color = material === 'rubble' ? darker(this.look.wall, 0.16) : this.look.wall;
      texture = paint(wide, high, (pen) => drawBlock(pen, wide, high, material, color, seed, moss));
      this.textures.set(key, texture);
    }
    return texture;
  }

  private build(plan: BlockPlan): Piece {
    const { castle } = this.level;
    const x = plan.x - castle.x;
    const y = plan.y - castle.y;
    const root = new Container();
    const low = y < 1.5 ? 1 : y < 3 ? 0.5 : chance(x, y, 3) < 0.12 ? 0.6 : 0;
    const moss =
      plan.material === 'dressed' || plan.material === 'rubble' ? low * this.look.moss : 0;
    const face = new Sprite(
      this.face(
        plan.material,
        plan.w,
        plan.h,
        Math.floor(chance(x, y, 1) * 3),
        Math.round(moss * 2) / 2,
      ),
    );
    face.anchor.set(0.5);
    face.width = plan.w * UNIT;
    face.height = plan.h * UNIT;
    // Light falls from the sun's side, and rises a little toward the battlements.
    const side = this.look.sun.x < 0.5 ? 1 - x / castle.w : x / castle.w;
    const tone =
      0.62 + 0.2 * side + 0.16 * Math.min(1, y / castle.h) + (chance(x, y, 2) - 0.5) * 0.08;
    face.tint = mix(0x2a2438, this.look.light, Math.min(1, tone));
    root.addChild(face);

    let lamp: Sprite | null = null;
    const course = Math.round(y / plan.h);
    if (
      plan.material === 'dressed' &&
      plan.w > 1.6 &&
      y > 3.4 &&
      course % 2 === 0 &&
      chance(x, y, 4) < 0.34
    ) {
      lamp = new Sprite(this.lamp);
      lamp.anchor.set(0.5);
      lamp.width = 0.68 * UNIT;
      lamp.height = 1.02 * UNIT;
      root.addChild(lamp);
    }
    const crack = new Sprite(this.cracks[0]!);
    crack.anchor.set(0.5);
    crack.width = plan.w * UNIT * 0.98;
    crack.height = plan.h * UNIT * 0.98;
    crack.visible = false;
    root.addChild(crack);
    this.stones.addChild(root);
    return { root, crack, lamp, stage: 0, seen: 0 };
  }

  /** The left-most, right-most and highest merlons fly a banner each. */
  private choosePoles(frame: Frame): BlockPlan[] {
    const plans = frame.blocks.map((b) => b.plan);
    const top = plans.filter(
      (p) => !plans.some((q) => q !== p && Math.abs(q.x - p.x) < 0.7 && q.y > p.y),
    );
    top.sort((a, b) => a.x - b.x);
    if (top.length === 0) return [];
    const peak = top.reduce((best, p) => (p.y > best.y + 0.1 ? p : best));
    const right = top.filter((p) => p.y >= peak.y - 0.1).at(-1)!;
    return [...new Set([top[0]!, peak, right])];
  }

  update(frame: Frame, time: number, calm: boolean): void {
    this.round++;
    if (!this.poles || (frame.state === 'ready' && frame.blocks.length > this.pieces.size)) {
      this.poles = this.choosePoles(frame);
    }
    const { castle, wind } = this.level;
    const g = this.banners.clear();
    for (const b of frame.blocks) {
      let piece = this.pieces.get(b.plan);
      if (!piece) this.pieces.set(b.plan, (piece = this.build(b.plan)));
      piece.seen = this.round;
      piece.root.position.set(b.x * UNIT, -b.y * UNIT);
      piece.root.rotation = -b.angle;
      const stage = b.damage < 0.04 ? 0 : Math.min(STAGES, 1 + Math.floor(b.damage * STAGES));
      if (stage !== piece.stage) {
        piece.stage = stage;
        piece.crack.visible = stage > 0;
        if (stage > 0) {
          const pick = Math.floor(chance(b.plan.x, b.plan.y, 5) * 3);
          piece.crack.texture = this.cracks[(stage - 1) * 3 + pick]!;
        }
      }
      if (piece.lamp) {
        // A lamp goes out when its wall is badly hurt or has moved.
        const moved = Math.abs(b.x - b.plan.x) + Math.abs(b.y - b.plan.y) > 0.5;
        const flicker = 0.95 + 0.05 * Math.sin(time * 6 + b.plan.x * 3);
        piece.lamp.tint = moved || b.damage > 0.5 ? 0x3a3440 : mix(0, 0xffffff, calm ? 1 : flicker);
      }
      if (this.poles.includes(b.plan)) this.drawBanner(g, b, wind, calm ? 0 : time, castle.x);
    }
    for (const [plan, piece] of this.pieces) {
      if (piece.seen === this.round) continue;
      piece.root.destroy({ children: true });
      this.pieces.delete(plan);
    }

    frame.chunks.forEach((c, i) => {
      let sprite = this.chunks[i];
      if (!sprite) {
        sprite = new Sprite();
        sprite.anchor.set(0.5);
        this.chunks.push(sprite);
        this.root.addChild(sprite);
      }
      sprite.visible = true;
      sprite.texture = this.face(c.material, 0.7, 0.6, i % 3, 0);
      sprite.width = c.w * UNIT;
      sprite.height = c.h * UNIT;
      sprite.tint = mix(0x2a2438, this.look.light, 0.8);
      sprite.position.set(c.x * UNIT, -c.y * UNIT);
      sprite.rotation = -c.angle;
      sprite.alpha = Math.min(1, c.fade * 2.5);
    });
    for (let i = frame.chunks.length; i < this.chunks.length; i++) this.chunks[i]!.visible = false;
  }

  /** Cloth streams with the wind of the level, and hangs when there is none. */
  private drawBanner(
    g: Graphics,
    b: Frame['blocks'][number],
    wind: number,
    time: number,
    castleX: number,
  ): void {
    const c = Math.cos(b.angle);
    const s = Math.sin(b.angle);
    const foot = { x: b.x - s * (b.h / 2 - 0.3), y: b.y + c * (b.h / 2 - 0.3) };
    const top = { x: b.x - s * (b.h / 2 + POLE), y: b.y + c * (b.h / 2 + POLE) };
    g.moveTo(foot.x * UNIT, -foot.y * UNIT)
      .lineTo(top.x * UNIT, -top.y * UNIT)
      .stroke({ width: 0.12 * UNIT, color: 0x3a2618, cap: 'round' });
    g.circle(top.x * UNIT, -top.y * UNIT, 0.13 * UNIT).fill(0xe0b04a);

    const force = Math.abs(wind);
    const dir = wind < 0 ? -1 : 1;
    // From hanging straight down to nearly level.
    const lift = Math.atan(force / 4);
    const long = 2.5;
    const upper: number[] = [];
    const lower: number[] = [];
    const phase = castleX + b.plan.x;
    for (let i = 0; i <= CLOTH; i++) {
      const f = i / CLOTH;
      const sway = Math.sin(time * (2 + force * 0.8) - f * 5 + phase) * f * (0.1 + force * 0.018);
      const out = long * f * Math.sin(lift) + sway * Math.cos(lift);
      const down = long * f * Math.cos(lift) * 0.8 + sway * Math.sin(lift);
      const deep = 1.15 * (1 - f * 0.35) * (0.45 + 0.55 * Math.sin(lift));
      const x = top.x + dir * (out + (0.06 + 0.5 * f) * (1 - Math.sin(lift)));
      const y = top.y - 0.15 - down;
      upper.push(x * UNIT, -y * UNIT);
      lower.push((x + dir * (1 - Math.sin(lift)) * 0.5) * UNIT, -(y - deep) * UNIT);
    }
    const back: number[] = [];
    for (let i = lower.length - 2; i >= 0; i -= 2) back.push(lower[i]!, lower[i + 1]!);
    // A swallowtail at the free end.
    const n = upper.length;
    const notch = [
      ((upper[n - 2]! + lower[n - 2]!) / 2) * 0.75 + ((upper[n - 6]! + lower[n - 6]!) / 2) * 0.25,
      ((upper[n - 1]! + lower[n - 1]!) / 2) * 0.75 + ((upper[n - 5]! + lower[n - 5]!) / 2) * 0.25,
    ];
    const { banner } = this.look;
    g.poly([...upper, ...notch, ...back]).fill(banner);
    const stripe = upper.map((v, i) => v + (lower[i]! - v) * 0.36);
    const under = upper.map((v, i) => v + (lower[i]! - v) * 0.62);
    const rest: number[] = [];
    for (let i = under.length - 2; i >= 0; i -= 2) rest.push(under[i]!, under[i + 1]!);
    g.poly([...stripe, ...rest]).fill({ color: lighter(banner, 0.6), alpha: 0.85 });
    g.poly([...upper, ...notch, ...back]).stroke({
      width: 1.2,
      color: darker(banner, 0.6),
      alpha: 0.7,
    });
  }

  destroy(): void {
    this.root.destroy({ children: true });
    for (const t of [...this.textures.values(), ...this.cracks, this.lamp]) t.destroy(true);
  }
}
