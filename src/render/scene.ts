import { Application, Graphics, Text } from 'pixi.js';
import type { Frame, Game } from '../game/game';
import { stoneRadius } from '../sim/machines';
import type { Material } from '../sim/masonry';
import { poseOf, stoneVelocity } from '../sim/trebuchet';
import type { Vec } from '../sim/vec';
import { groundHeight } from '../sim/world';
import { type View, follow, idealView } from './camera';
import { LooseRope } from './rope';

// Plain colors for milestone 2. The painted look comes in milestone 6.
const C = {
  sky: [0xf6dfb8, 0xf2d3a6, 0xe9c79c, 0xd9c2a0],
  sun: 0xfff3d6,
  farHill: 0xb9c0a0,
  midHill: 0x93a67c,
  nearHill: 0x748f5f,
  grass: 0x55743f,
  soil: 0x3f4f2e,
  timber: 0x6d4a2c,
  timberDark: 0x4b321d,
  iron: 0x3a3c42,
  rope: 0x5b4128,
  stone: 0x5d5a57,
  mortar: 0x6f675b,
  wallDark: 0x82796c,
  ink: 0x2b2118,
  glow: 0xffb21f,
  ghost: 0xffffff,
  dust: 0xcbb891,
} as const;

/** The turf is drawn this far below the line the stone's centre rides on, m. */
const TURF = 0.16;

const FACE: Readonly<Record<Material, number>> = {
  timber: 0x8a6239,
  rubble: 0x978c7c,
  dressed: 0xb0a797,
  iron: 0x54402c,
};

/** Maps a point on a turned block to screen coordinates. */
function turned(
  b: { x: number; y: number; angle: number },
  X: (x: number) => number,
  Y: (y: number) => number,
): (x: number, y: number) => [number, number] {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  return (x, y) => [X(b.x + c * x - s * y), Y(b.y + s * x + c * y)];
}

interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
}

export class Scene {
  private readonly app = new Application();
  private readonly back = new Graphics();
  private readonly world = new Graphics();
  private readonly inset = new Graphics();
  private readonly ghostLabel = new Text({
    text: '',
    style: { fontFamily: 'Georgia, serif', fontSize: 15, fill: 0x2b2118, fontWeight: 'bold' },
  });
  private host!: HTMLElement;
  private view: View | null = null;
  private last = 0;
  private rope: LooseRope | null = null;
  private puffs: Puff[] = [];
  private shake = 0;
  private previous: Frame['state'] = 'title';
  private chunkCount = 0;
  private stretch: { key: string; points: Vec[] } = { key: '', points: [] };

  constructor(
    private readonly game: Game,
    private readonly calm: () => boolean,
  ) {}

  async init(host: HTMLElement): Promise<void> {
    this.host = host;
    await this.app.init({
      preference: 'webgl',
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      width: host.clientWidth,
      height: host.clientHeight,
      autoStart: false,
      background: C.sky[0],
    });
    this.app.stage.addChild(this.back, this.world, this.ghostLabel, this.inset);
    this.app.canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(this.app.canvas);
  }

  get canvas(): HTMLCanvasElement {
    return this.app.canvas;
  }

  draw(frame: Frame, stamp: number, present = true): void {
    // Only on a real change: resizing reallocates the canvas, which is far too slow for every frame.
    const { clientWidth, clientHeight } = this.host;
    const screen = this.app.screen;
    if (screen.width !== clientWidth || screen.height !== clientHeight) {
      this.app.renderer.resize(clientWidth, clientHeight);
    }
    const { width: w, height: h } = this.app.screen;
    const dt = Math.min(Math.max((stamp - this.last) / 1000, 0), 0.1);
    this.last = stamp;
    const impact = this.game.impact;
    this.react(frame);

    const target = idealView(frame, impact?.position ?? null, this.game.level, w, h);
    this.view ??= { ...target };
    follow(this.view, target, dt, frame.state === 'inFlight' ? 5 : 3.2);
    this.shake *= Math.exp(-dt * 7);
    const wobble = this.calm() ? 0 : this.shake * Math.sin(stamp / 17);
    const v = { ...this.view, y: this.view.y + wobble / this.view.scale };
    const X = (x: number): number => w / 2 + (x - v.x) * v.scale;
    const Y = (y: number): number => h / 2 - (y - v.y) * v.scale;

    this.agePuffs(dt);
    this.rope?.update(poseOf(frame.machine, frame.swing).tip, dt);
    // A stepped clock passes through many frames that nobody will see.
    if (!present) return;

    this.drawBackdrop(v, w, h, Y);
    const g = this.world.clear();
    this.drawGround(g, X, Y, w, h);
    this.drawCastle(g, frame, X, Y, v.scale);
    this.drawGhost(g, frame, X, Y);
    this.drawGlow(g, frame, X, Y, v.scale);
    this.drawMachine(g, frame, X, Y, v.scale);
    this.drawPuffs(g, X, Y, v.scale);
    this.drawInset(frame, w);
    this.app.render();
  }

  private react(frame: Frame): void {
    // Each block that bursts leaves a cloud where it was.
    for (const c of frame.chunks.slice(this.chunkCount)) this.puff(c.x, c.y, 0.4, 0.5, 0.45);
    this.chunkCount = frame.chunks.length;
    if (frame.state === this.previous) return;
    if (frame.state === 'ready') this.rope = null;
    if (frame.state === 'inFlight') {
      const pose = poseOf(frame.machine, frame.swing);
      this.rope = new LooseRope(pose.tip, pose.stone, stoneVelocity(frame.machine, frame.swing));
      this.shake = 3;
    }
    const impact = this.game.impact;
    if (frame.state === 'impact' && impact) {
      const speed = Math.hypot(impact.velocity.x, impact.velocity.y);
      const energy = 0.5 * frame.stoneMass * speed * speed;
      this.shake = Math.min(14, Math.sqrt(energy) / 11);
      const count = Math.min(40, 6 + Math.round(speed));
      for (let i = 0; i < count; i++) {
        const spread = (i / count) * Math.PI;
        const push = 1 + Math.random() * speed * 0.16;
        this.puff(
          impact.position.x,
          impact.position.y,
          impact.normal.x * push + Math.cos(spread) * push * 0.7,
          Math.sin(spread) * push * 0.8 + 0.6,
          0.25,
        );
      }
    }
    this.previous = frame.state;
  }

  private puff(x: number, y: number, vx: number, vy: number, size: number): void {
    const life = 0.7 + Math.random() * 0.9;
    this.puffs.push({ x, y, vx, vy, age: 0, life, size: size + Math.random() * 0.55 });
  }

  private drawBackdrop(v: View, w: number, h: number, Y: (y: number) => number): void {
    const g = this.back.clear();
    C.sky.forEach((color, i) => g.rect(0, (h * i) / 4, w, h / 4 + 1).fill(color));
    g.circle(w * 0.78 - v.x * 0.6, h * 0.2, 42).fill({ color: C.sun, alpha: 0.9 });
    const hills = [
      { color: C.farHill, depth: 0.12, base: 9, swell: 3.5, wave: 0.045 },
      { color: C.midHill, depth: 0.3, base: 5, swell: 2, wave: 0.08 },
      { color: C.nearHill, depth: 0.55, base: 2, swell: 1, wave: 0.13 },
    ];
    for (const { color, depth, base, swell, wave } of hills) {
      const scale = 8 + (v.scale - 8) * depth;
      const horizon = Y(-TURF);
      g.moveTo(0, h);
      for (let x = 0; x <= w + 16; x += 16) {
        const at = (x - w / 2) / scale + v.x * depth;
        const lift = base + swell * (Math.sin(at * wave) + 0.5 * Math.sin(at * wave * 2.3 + 1));
        g.lineTo(x, horizon - lift * scale);
      }
      g.lineTo(w + 16, h).fill(color);
    }
  }

  private drawGround(
    g: Graphics,
    X: (x: number) => number,
    Y: (y: number) => number,
    w: number,
    h: number,
  ): void {
    const { terrain } = this.game.level;
    const line: number[] = [-10, Y(groundHeight(terrain, -1e4) - TURF)];
    for (const p of terrain) line.push(X(p.x), Y(p.y - TURF));
    line.push(w + 10, Y(groundHeight(terrain, 1e4) - TURF));
    g.poly([...line, w + 10, h + 50, -10, h + 50]).fill(C.grass);
    g.poly(line, false).stroke({ width: 3, color: C.soil, alpha: 0.6 });
    // Distance posts every ten meters, so the ground gives a sense of speed.
    for (let x = -50; x <= 300; x += 10) {
      if (X(x) < -20 || X(x) > w + 20) continue;
      const y = groundHeight(terrain, x) - TURF;
      const tall = x % 50 === 0 ? 0.9 : 0.45;
      g.moveTo(X(x), Y(y - 0.5))
        .lineTo(X(x), Y(y - 0.5 - tall))
        .stroke({
          width: 2,
          color: C.soil,
          alpha: 0.7,
        });
    }
  }

  private drawCastle(
    g: Graphics,
    frame: Frame,
    X: (x: number) => number,
    Y: (y: number) => number,
    s: number,
  ): void {
    // Blocks rest on the simulated ground line, so a footing hides the gap down to the turf.
    const { castle } = this.game.level;
    g.rect(X(castle.x - 0.4), Y(castle.y), (castle.w + 0.8) * s, TURF * s + 1).fill(C.mortar);

    for (const b of frame.blocks) {
      const at = turned(b, X, Y);
      const w = b.w / 2;
      const h = b.h / 2;
      g.poly([...at(-w, -h), ...at(w, -h), ...at(w, h), ...at(-w, h)])
        .fill(FACE[b.material])
        .stroke({ width: Math.max(0.07 * s, 1), color: C.mortar, alignment: 1 });
      if (b.material === 'iron') {
        for (const y of [-0.5, 0.5]) {
          g.poly([...at(-w, y * h), ...at(w, y * h)], false).stroke({
            width: 0.14 * s,
            color: C.iron,
          });
        }
      }
      // Cracks spread as the block weakens. Their shape comes from its size, so they never flicker.
      const cracks = b.damage < 0.04 ? 0 : 1 + Math.floor(b.damage * 4);
      for (let i = 0; i < cracks; i++) {
        const a = i * 2.4 + b.w * 1.7;
        const far = 0.55 + 0.4 * b.damage;
        g.poly(
          [
            ...at(0.15 * w * Math.cos(a), 0.15 * h * Math.sin(a)),
            ...at(far * 0.55 * w * Math.cos(a + 0.35), far * 0.55 * h * Math.sin(a + 0.35)),
            ...at(far * w * Math.cos(a), far * h * Math.sin(a)),
          ],
          false,
        ).stroke({ width: Math.max(0.05 * s, 1.2), color: C.ink, alpha: 0.75 });
      }
    }
    for (const c of frame.chunks) {
      const at = turned(c, X, Y);
      const w = c.w / 2;
      const h = c.h / 2;
      g.poly([...at(-w, -h), ...at(w, -h * 0.7), ...at(w * 0.8, h), ...at(-w * 0.7, h * 0.8)]).fill(
        {
          color: FACE[c.material],
          alpha: Math.min(1, c.fade * 2.5),
        },
      );
    }
  }

  private drawGhost(
    g: Graphics,
    frame: Frame,
    X: (x: number) => number,
    Y: (y: number) => number,
  ): void {
    const ghost = this.game.results.at(-1);
    this.ghostLabel.visible = false;
    if (!ghost) return;
    const points = ghost.path.points;
    const gap = 12;
    for (let i = 0; i < points.length; i += gap) {
      const p = points[i]!;
      g.circle(X(p.x), Y(p.y), 2.2).fill({ color: C.ghost, alpha: 0.55 });
    }
    if (frame.state !== 'ready' && frame.state !== 'swinging') return;
    const { position, angleDeg } = ghost.release;
    const a = (angleDeg * Math.PI) / 180;
    const x = X(position.x);
    const y = Y(position.y);
    g.circle(x, y, 6).stroke({ width: 2, color: C.ink, alpha: 0.8 });
    g.moveTo(x, y)
      .lineTo(x + Math.cos(a) * 52, y - Math.sin(a) * 52)
      .stroke({ width: 2, color: C.ink, alpha: 0.8 });
    this.ghostLabel.text = `last ${angleDeg.toFixed(0)}°`;
    this.ghostLabel.position.set(x - this.ghostLabel.width - 12, y - 24);
    this.ghostLabel.visible = true;
  }

  private drawGlow(
    g: Graphics,
    frame: Frame,
    X: (x: number) => number,
    Y: (y: number) => number,
    s: number,
  ): void {
    if (!this.game.level.timingGlow) return;
    if (frame.state !== 'ready' && frame.state !== 'swinging') return;
    const key = `${frame.machine.id}/${frame.stoneMass}/${this.game.results.length}/${frame.blocks.length}`;
    if (this.stretch.key !== key) this.stretch = { key, points: this.game.goodStretch() };
    const line = this.stretch.points.flatMap((p) => [X(p.x), Y(p.y)]);
    if (line.length === 0) return;
    for (const [width, alpha] of [
      [1.5, 0.14],
      [0.95, 0.2],
      [0.45, 0.45],
    ] as const) {
      g.poly(line, false).stroke({
        width: width * s,
        color: C.glow,
        alpha,
        cap: 'round',
        join: 'round',
      });
    }
  }

  private drawMachine(
    g: Graphics,
    frame: Frame,
    X: (x: number) => number,
    Y: (y: number) => number,
    s: number,
  ): void {
    const spec = frame.machine;
    const pose = poseOf(spec, frame.swing);
    const beam = (a: Vec, b: Vec, width: number, color: number): void => {
      g.moveTo(X(a.x), Y(a.y))
        .lineTo(X(b.x), Y(b.y))
        .stroke({
          width: Math.max(width * s, 1.5),
          color,
          cap: 'round',
        });
    };
    const size = spec.L2 / 4;
    const foot = spec.H * 0.62;
    beam({ x: -foot * 1.5, y: 0 }, { x: foot * 1.3, y: 0 }, 0.26 * size, C.timberDark);
    beam({ x: -foot, y: 0 }, pose.axle, 0.24 * size, C.timberDark);
    beam({ x: foot, y: 0 }, pose.axle, 0.24 * size, C.timberDark);

    // Counterweight box, hung from the short end and sized by its mass.
    beam(pose.butt, pose.weight, 0.12 * size, C.iron);
    const half = Math.cbrt(spec.M / 2400) / 2;
    const lean = Math.atan2(pose.butt.x - pose.weight.x, pose.butt.y - pose.weight.y);
    const corner = (cx: number, cy: number): number[] => [
      X(pose.weight.x + cx * Math.cos(lean) + cy * Math.sin(lean)),
      Y(pose.weight.y - cx * Math.sin(lean) + cy * Math.cos(lean)),
    ];
    g.poly([
      ...corner(-half, -half),
      ...corner(half, -half),
      ...corner(half, half),
      ...corner(-half, half),
    ])
      .fill(C.timber)
      .stroke({ width: Math.max(0.09 * size * s, 1.5), color: C.iron });

    // Trails go under the arm and stone.
    const trail = frame.swingTrail;
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1]!;
      const b = trail[i]!;
      const f = i / trail.length;
      g.moveTo(X(a.x), Y(a.y))
        .lineTo(X(b.x), Y(b.y))
        .stroke({ width: 1 + 6 * f, color: C.ghost, alpha: 0.7 * f * f, cap: 'round' });
    }
    if (frame.arc.length > 1) {
      const step = Math.max(1, Math.floor(frame.arc.length / 160));
      const line = frame.arc
        .filter((_, i) => i % step === 0 || i === frame.arc.length - 1)
        .flatMap((p) => [X(p.x), Y(p.y)]);
      g.poly(line, false).stroke({ width: 3, color: C.ghost, alpha: 0.6 });
    }

    beam(pose.butt, pose.tip, 0.2 * size, C.timber);
    g.circle(X(pose.axle.x), Y(pose.axle.y), 0.17 * size * s).fill(C.iron);

    const thick = Math.max(2.5, 0.06 * size * s);
    if (frame.freeStone && this.rope) {
      const line = this.rope.update(pose.tip, 0).flatMap((p) => [X(p.x), Y(p.y)]);
      g.poly(line, false).stroke({ width: thick, color: C.rope });
    } else {
      g.moveTo(X(pose.tip.x), Y(pose.tip.y))
        .lineTo(X(pose.stone.x), Y(pose.stone.y))
        .stroke({ width: thick, color: C.rope });
    }

    const p = frame.freeStone ?? pose.stone;
    // Never let the stone shrink out of sight when the camera is far away.
    const r = Math.max(stoneRadius(frame.stoneMass) * s, 6);
    g.circle(X(p.x), Y(p.y), r).fill(C.stone).stroke({ width: 1.5, color: C.ink });
    g.circle(X(p.x) - r * 0.3, Y(p.y) - r * 0.3, r * 0.35).fill({ color: 0xffffff, alpha: 0.25 });
  }

  private agePuffs(dt: number): void {
    this.puffs = this.puffs.filter((p) => (p.age += dt) < p.life);
    for (const p of this.puffs) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-dt * 2.2);
      p.vy = p.vy * Math.exp(-dt * 2.2) - 0.8 * dt;
    }
  }

  private drawPuffs(
    g: Graphics,
    X: (x: number) => number,
    Y: (y: number) => number,
    s: number,
  ): void {
    for (const p of this.puffs) {
      const f = p.age / p.life;
      g.circle(X(p.x), Y(p.y), p.size * (1 + f * 1.8) * s).fill({
        color: C.dust,
        alpha: 0.55 * (1 - f),
      });
    }
  }

  /** The castle is off screen during the swing, so a scout's sketch shows the whole field. */
  private drawInset(frame: Frame, w: number): void {
    const g = this.inset.clear();
    const wanted = ['ready', 'swinging', 'inFlight'].includes(frame.state);
    if (!wanted) return;
    const { castle, terrain } = this.game.level;
    const width = Math.min(380, w * 0.34);
    const height = 150;
    const left = w - width - 20;
    const top = 20;
    const x0 = -16;
    const s = width / (castle.x + castle.w + 12 - x0);
    const floor = top + height - 14;
    const X = (x: number): number => left + (x - x0) * s;
    const Y = (y: number): number => floor - y * s;
    const inside = (p: Vec): boolean =>
      X(p.x) > left + 3 && X(p.x) < left + width - 3 && Y(p.y) > top + 3 && Y(p.y) < floor + 8;
    g.roundRect(left, top, width, height, 8)
      .fill({ color: 0xf7ecd2, alpha: 0.93 })
      .stroke({ width: 2, color: C.ink, alpha: 0.7 });
    for (let x = 0; x < castle.x + castle.w; x += 2) {
      g.moveTo(X(x), Y(groundHeight(terrain, x)))
        .lineTo(X(x + 2), Y(groundHeight(terrain, x + 2)))
        .stroke({ width: 2, color: C.grass });
    }
    for (const b of frame.blocks) {
      const at = turned(b, X, Y);
      const w = b.w / 2;
      const h = b.h / 2;
      g.poly([...at(-w, -h), ...at(w, -h), ...at(w, h), ...at(-w, h)]).fill(C.wallDark);
    }
    const { H, L2 } = frame.machine;
    g.poly([X(-H * 0.7), Y(0), X(0), Y(H + L2 * 0.4), X(H * 0.7), Y(0)]).fill(C.timberDark);
    const ghost = this.game.results.at(-1)?.path.points ?? [];
    for (let i = 0; i < ghost.length; i += 40) {
      if (inside(ghost[i]!)) {
        g.circle(X(ghost[i]!.x), Y(ghost[i]!.y), 1.3).fill({ color: C.ink, alpha: 0.4 });
      }
    }
    if (frame.freeStone) {
      // Hold a stone that leaves the map at its edge, so it never just disappears.
      const x = Math.min(Math.max(X(frame.freeStone.x), left + 7), left + width - 7);
      const y = Math.max(Y(frame.freeStone.y), top + 7);
      g.circle(x, y, 4).fill(0x9d3b2f);
    }
  }
}
