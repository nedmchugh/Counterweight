import { Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import type { Frame } from '../game/game';
import type { MachineSpec } from '../sim/machines';
import { type Pose, poseOf } from '../sim/trebuchet';
import type { Vec } from '../sim/vec';
import { UNIT } from './ground';
import { type Pen, css, drawBeam, drawBeamBetween, drawStrap, fade, paint } from './paint';
import { makeRng } from '../sim/rng';

const OAK = 0x9a6a3e;
const OLD = 0x6e4a30;
const ARM = 0xb07a44;
const JOINTS = 9;

type Point2 = readonly [number, number];

/** One side of the frame. Every machine has its own carpentry. */
function drawFrame(
  pen: Pen,
  spec: MachineSpec,
  res: number,
  at: (x: number, y: number) => Point2,
  far: boolean,
): void {
  const { H, id } = spec;
  const rng = makeRng(H * 10 + (far ? 1 : 0));
  const color = far ? OLD : OAK;
  const t = (id === 'small' ? 0.075 : id === 'medium' ? 0.07 : 0.062) * H * res;
  const beam = (a: Point2, b: Point2, thick: number, straps: number[] = []): void =>
    drawBeamBetween(
      pen,
      at(a[0] * H, a[1] * H),
      at(b[0] * H, b[1] * H),
      t * thick,
      color,
      rng,
      straps,
    );
  const plate = (x: number, y: number, r: number): void => {
    const [px, py] = at(x * H, y * H);
    drawStrap(pen, px - r * t, py - r * t * 0.6, r * t * 2, r * t * 1.2);
  };

  if (id === 'small') {
    // Two light poles, lashed. A machine that could leave in a hurry.
    beam([-0.5, 0.03], [0, 1], 0.85);
    beam([0.5, 0.03], [0, 1], 0.85);
    beam([-0.27, 0.45], [0.27, 0.45], 0.7);
    beam([-0.95, 0.04], [0.75, 0.04], 1.05, far ? [] : [0.08, 0.92]);
    if (!far) {
      const [x, y] = at(0, H * 0.985);
      pen.strokeStyle = '#d3b483';
      pen.lineWidth = t * 0.16;
      for (let i = -3; i <= 3; i++) {
        pen.beginPath();
        pen.moveTo(x - t * 0.8, y + i * t * 0.17 + t * 0.3);
        pen.lineTo(x + t * 0.8, y + i * t * 0.17);
        pen.stroke();
      }
    }
  } else if (id === 'medium') {
    beam([-0.42, 0.42], [0.2, 0.05], 0.65);
    beam([0.42, 0.42], [-0.2, 0.05], 0.65);
    beam([-0.62, 0.03], [0, 1], 1, far ? [] : [0.5]);
    beam([0.62, 0.03], [0, 1], 1, far ? [] : [0.5]);
    beam([-0.42, 0.36], [0.42, 0.36], 0.8, far ? [] : [0.12, 0.88]);
    beam([-0.2, 0.7], [0.2, 0.7], 0.75);
    beam([-1.15, 0.04], [0.95, 0.04], 1.3, far ? [] : [0.06, 0.26, 0.76, 0.94]);
    if (!far) plate(0, 0.98, 1);
  } else {
    beam([-0.56, 0.05], [-0.3, 0.52], 0.7);
    beam([0.56, 0.05], [0.3, 0.52], 0.7);
    beam([-0.34, 0.5], [0.12, 0.78], 0.6);
    beam([0.34, 0.5], [-0.12, 0.78], 0.6);
    beam([-0.44, 0.08], [0.32, 0.5], 0.6);
    beam([0.44, 0.08], [-0.32, 0.5], 0.6);
    beam([-0.7, 0.03], [0, 1], 1.1, far ? [] : [0.28, 0.7]);
    beam([0.7, 0.03], [0, 1], 1.1, far ? [] : [0.28, 0.7]);
    beam([0, 0.05], [0, 0.96], 0.8);
    beam([-0.44, 0.5], [0.44, 0.5], 1, far ? [] : [0.1, 0.5, 0.9]);
    beam([-0.24, 0.77], [0.24, 0.77], 0.85);
    beam([-1.25, 0.04], [1.05, 0.04], 1.6, far ? [] : [0.04, 0.2, 0.36, 0.64, 0.8, 0.96]);
    if (!far) {
      // The treadwheel that winds it all up again.
      const [x, y] = at(-0.86 * H, 0.27 * H);
      const r = 0.2 * H * res;
      pen.lineWidth = t * 0.55;
      pen.strokeStyle = css(OLD);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI + 0.2;
        pen.beginPath();
        pen.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r);
        pen.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        pen.stroke();
      }
      for (const [width, tone] of [
        [0.8, '#3a281c'],
        [0.6, css(OAK)],
        [0.15, 'rgb(255 236 200 / .4)'],
      ] as const) {
        pen.lineWidth = t * width;
        pen.strokeStyle = tone;
        pen.beginPath();
        pen.arc(x, y, r, 0, 7);
        pen.stroke();
      }
      plate(-0.86, 0.27, 0.5);
      plate(0, 0.98, 1.2);
    }
  }
}

/** The counterweight on its hanger, drawn hanging straight down from the arm's short end. */
function weightTexture(spec: MachineSpec, res: number): { texture: Texture; anchor: Point2 } {
  const half = Math.cbrt(spec.M / 2400) / 2;
  const w = (half * 2.5 + 0.2) * res;
  const top = 0.25 * res;
  const mid = top + spec.L4 * res;
  const h = mid + (half + 0.12) * res;
  const x = w / 2;
  const r = half * res;
  const texture = paint(w, h, (pen) => {
    const rng = makeRng(spec.M);
    const t = 0.16 * half * 2 * res;
    for (const side of [-0.5, 0.5]) {
      drawBeamBetween(pen, [x, top], [x + side * r * 1.3, mid - r * 0.6], t, OLD, rng);
    }
    drawStrap(pen, x - t * 0.7, top - t * 0.7, t * 1.4, t * 1.4);
    if (spec.id === 'small') {
      // An open crate of field stones.
      for (let i = 0; i < 12; i++) {
        const sx = x + (rng() - 0.5) * r * 1.6;
        const sy = mid - r * (0.65 + rng() * 0.45);
        const g = pen.createRadialGradient(sx - 3, sy - 3, 1, sx, sy, r * 0.36);
        g.addColorStop(0, '#c4bcae');
        g.addColorStop(1, '#5a5350');
        pen.fillStyle = g;
        pen.beginPath();
        pen.ellipse(sx, sy, r * 0.32, r * 0.25, rng(), 0, 7);
        pen.fill();
      }
      for (let i = 0; i < 3; i++) {
        drawBeam(pen, x - r, mid - r * 0.7 + i * r * 0.56, r * 2, r * 0.52, OAK, rng);
      }
      for (const side of [-1, 0.8])
        drawBeam(pen, x + side * r, mid - r * 0.8, r * 0.2, r * 1.8, OLD, rng);
      return;
    }
    pen.save();
    const wide = spec.id === 'medium' ? 0.82 : 1.16;
    const low = spec.id === 'medium' ? 1.08 : 0.72;
    pen.beginPath();
    pen.moveTo(x - r * wide, mid - r);
    pen.lineTo(x + r * wide, mid - r);
    pen.lineTo(x + r * low, mid + r);
    pen.lineTo(x - r * low, mid + r);
    pen.closePath();
    pen.save();
    pen.clip();
    const planks = spec.id === 'medium' ? 4 : 6;
    for (let i = 0; i < planks; i++) {
      drawBeam(
        pen,
        x - r * 1.25,
        mid - r + (i * 2 * r) / planks,
        r * 2.5,
        (2 * r) / planks,
        OAK,
        rng,
      );
    }
    for (const f of spec.id === 'medium' ? [-0.55, 0.45] : [-0.72, -0.05, 0.62]) {
      drawStrap(pen, x + f * r, mid - r, r * 0.13, r * 2);
    }
    pen.fillStyle = fade(pen, mid - r, mid + r, 'rgb(20 10 10 / 0)', 'rgb(20 10 10 / .35)');
    pen.fillRect(x - r * 1.3, mid - r, r * 2.6, r * 2);
    pen.restore();
    pen.lineWidth = r * 0.1;
    pen.strokeStyle = '#2c2a30';
    pen.stroke();
    pen.restore();
    drawStrap(pen, x - r * wide * 1.02, mid - r * 1.06, r * wide * 2.04, r * 0.16);
  });
  return { texture, anchor: [0.5, top / h] };
}

function armTexture(spec: MachineSpec, res: number): Texture {
  const long = (spec.L1 + spec.L2) * res;
  const thick = (spec.id === 'small' ? 0.24 : spec.id === 'medium' ? 0.42 : 0.66) * res;
  return paint(long, thick, (pen) => {
    const rng = makeRng(spec.ma);
    const at = (f: number): number => f * long;
    pen.beginPath();
    pen.moveTo(0, thick * 0.04);
    pen.lineTo(at(0.35), thick * 0.02);
    pen.lineTo(long, thick * 0.3);
    pen.lineTo(long, thick * 0.7);
    pen.lineTo(at(0.35), thick * 0.98);
    pen.lineTo(0, thick * 0.96);
    pen.closePath();
    pen.save();
    pen.clip();
    drawBeam(pen, 0, 0, long, thick, ARM, rng);
    pen.restore();
    pen.strokeStyle = 'rgb(48 28 18 / .8)';
    pen.lineWidth = Math.max(1.5, thick * 0.05);
    pen.stroke();
    const share = spec.L1 / (spec.L1 + spec.L2);
    // Iron at the axle, and rope wound where the arm is spliced.
    drawStrap(pen, at(share) - thick * 0.34, 0, thick * 0.68, thick);
    drawStrap(pen, thick * 0.1, 0, thick * 0.3, thick);
    const splices =
      spec.id === 'small' ? [0.62] : spec.id === 'medium' ? [0.45, 0.7] : [0.38, 0.56, 0.74];
    for (const f of splices) {
      const slim = thick * (0.96 - Math.max(0, f - 0.35) * 0.86);
      for (let i = 0; i < 6; i++) {
        pen.strokeStyle = i % 2 === 0 ? '#d8bb8a' : '#a98755';
        pen.lineWidth = thick * 0.11;
        pen.beginPath();
        pen.moveTo(at(f) + i * thick * 0.11, (thick - slim) / 2);
        pen.lineTo(at(f) + i * thick * 0.11 + thick * 0.05, (thick + slim) / 2);
        pen.stroke();
      }
    }
  });
}

/** One of the three trebuchets, moved by the simulation and bent a little for show. */
export class MachineArt {
  readonly root = new Container();
  private readonly frame = new Container();
  private readonly textures: Texture[] = [];
  private readonly weight: Sprite;
  /** The arm in short lengths, so that it can bend in any renderer. */
  private readonly arm: Sprite[] = [];
  private readonly cords = new Graphics();
  /** Bend at the arm's tip and lean of the frame. Both spring back. */
  private flex = { at: 0, speed: 0 };
  private lean = { at: 0, speed: 0 };
  tip: Vec = { x: 0, y: 0 };

  constructor(readonly spec: MachineSpec) {
    const { H } = spec;
    const res = Math.min(130, 420 / H);
    const keep = (t: Texture): Texture => {
      this.textures.push(t);
      return t;
    };
    const left = 1.4 * H;
    const side = (far: boolean): Sprite => {
      const texture = keep(
        paint((left + 1.2 * H) * res, (H * 1.14 + 0.3) * res, (pen) =>
          drawFrame(pen, spec, res, (x, y) => [(x + left) * res, (H * 1.14 - y) * res], far),
        ),
      );
      const sprite = new Sprite(texture);
      sprite.anchor.set(left / (left + 1.2 * H), (H * 1.14) / (H * 1.14 + 0.3));
      sprite.scale.set(UNIT / res);
      return sprite;
    };
    const back = side(true);
    back.position.set(0.05 * H * UNIT, -0.03 * H * UNIT);
    const hung = weightTexture(spec, res);
    this.weight = new Sprite(keep(hung.texture));
    this.weight.anchor.set(...hung.anchor);
    this.weight.scale.set(UNIT / res);

    const whole = keep(armTexture(spec, res));
    const arm = new Container();
    const piece = whole.width / (JOINTS - 1);
    for (let i = 0; i < JOINTS - 1; i++) {
      // A little of the next length is drawn as well, so no gap opens at a joint.
      const extra = i < JOINTS - 2 ? 3 : 0;
      const frame = new Rectangle(i * piece, 0, piece + extra, whole.height);
      const sprite = new Sprite(keep(new Texture({ source: whole.source, frame })));
      sprite.anchor.set(0, 0.5);
      sprite.scale.set(UNIT / res);
      this.arm.push(sprite);
      arm.addChild(sprite);
    }
    const shade = new Graphics()
      .ellipse(-0.1 * H * UNIT, 0.12 * UNIT, 1.2 * H * UNIT, 0.16 * UNIT)
      .fill({ color: 0x1a1018, alpha: 0.35 });
    this.frame.addChild(back, this.weight, arm, side(false));
    this.root.addChild(shade, this.frame, this.cords);
  }

  /** `loose` is the empty sling once the stone has gone. */
  update(frame: Frame, dt: number, calm: boolean): Pose {
    const { spec } = this;
    const pose = poseOf(spec, frame.swing);
    const long = spec.L1 + spec.L2;
    const along = { x: (pose.tip.x - pose.butt.x) / long, y: (pose.tip.y - pose.butt.y) / long };
    const across = { x: -along.y, y: along.x };
    const cord = {
      x: (pose.stone.x - pose.tip.x) / spec.L3,
      y: (pose.stone.y - pose.tip.y) / spec.L3,
    };
    // The faster the stone goes round, the harder the sling pulls the arm out of true.
    const pull = Math.min((frame.swingSpeed / 32) ** 2, 1.2);
    const bend = pull * (cord.x * across.x + cord.y * across.y) * spec.L2 * 0.05;
    const swing = (pose.weight.x - pose.butt.x) / spec.L4;
    this.spring(this.flex, calm ? 0 : bend, 30, 5, dt);
    this.spring(this.lean, calm ? 0 : swing * 0.022, 22, 3.5, dt);

    const start = spec.L1 / long;
    const joint = (i: number): Vec => {
      const t = i / (JOINTS - 1);
      const out = Math.max(0, (t - start) / (1 - start)) ** 2 * this.flex.at;
      return {
        x: pose.butt.x + along.x * long * t + across.x * out,
        y: pose.butt.y + along.y * long * t + across.y * out,
      };
    };
    this.arm.forEach((sprite, i) => {
      const a = joint(i);
      const b = joint(i + 1);
      sprite.position.set(a.x * UNIT, -a.y * UNIT);
      sprite.rotation = -Math.atan2(b.y - a.y, b.x - a.x);
    });
    this.tip = {
      x: pose.tip.x + across.x * this.flex.at,
      y: pose.tip.y + across.y * this.flex.at,
    };
    this.weight.position.set(pose.butt.x * UNIT, -pose.butt.y * UNIT);
    this.weight.rotation = Math.atan2(
      -(pose.weight.x - pose.butt.x),
      -(pose.weight.y - pose.butt.y),
    );
    this.frame.skew.x = this.lean.at;
    return pose;
  }

  private spring(
    s: { at: number; speed: number },
    to: number,
    stiff: number,
    damp: number,
    dt: number,
  ): void {
    const steps = Math.max(1, Math.ceil(dt * 240));
    for (let i = 0; i < steps; i++) {
      s.speed += ((to - s.at) * stiff * stiff - s.speed * damp) * (dt / steps);
      s.at += s.speed * (dt / steps);
    }
    if (!Number.isFinite(s.at)) Object.assign(s, { at: 0, speed: 0 });
  }

  /** The sling: two cords and a leather pouch, from the arm to the stone or trailing free. */
  drawSling(line: readonly Vec[], held: boolean, radius: number): void {
    const g = this.cords.clear();
    const thick = 0.02 * Math.sqrt(this.spec.H) * UNIT;
    const at = line.map((p) => ({ x: p.x * UNIT, y: -p.y * UNIT }));
    const end = at.at(-1)!;
    const before = at.at(-2)!;
    const a = Math.atan2(end.y - before.y, end.x - before.x);
    const r = radius * UNIT * 1.12;
    const nx = -Math.sin(a) * r;
    const ny = Math.cos(a) * r;
    for (const side of held ? [-1, 1] : [1]) {
      const cord = at.flatMap((p, i) => {
        const f = i / (at.length - 1);
        return [p.x + nx * f * side, p.y + ny * f * side];
      });
      g.poly(cord, false).stroke({
        width: thick * 2.1,
        color: 0x3b2817,
        join: 'round',
        cap: 'round',
      });
      g.poly(cord, false).stroke({
        width: thick * 1.2,
        color: 0xd9b987,
        join: 'round',
        cap: 'round',
      });
    }
    if (held) {
      g.moveTo(end.x + nx, end.y + ny)
        .arc(end.x, end.y, r, a + Math.PI / 2, a - Math.PI / 2, true)
        .stroke({ width: thick * 4, color: 0x5a3420, cap: 'round' });
    } else {
      g.circle(end.x, end.y, thick * 3).fill(0x5a3420);
    }
  }

  destroy(): void {
    this.root.destroy({ children: true });
    for (const t of this.textures) if (!t.destroyed) t.destroy(true);
  }
}
