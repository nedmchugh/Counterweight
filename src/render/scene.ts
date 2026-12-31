import {
  Application,
  Container,
  Graphics,
  Sprite,
  Text,
  type Texture,
  TilingSprite,
} from 'pixi.js';
import type { Frame, Game } from '../game/game';
import type { Level } from '../levels/schema';
import { stoneRadius } from '../sim/machines';
import { poseOf, stoneVelocity } from '../sim/trebuchet';
import type { Vec } from '../sim/vec';
import { groundHeight } from '../sim/world';
import { Backdrop } from './backdrop';
import { type View, follow, idealView } from './camera';
import { CastleArt } from './castle';
import { Air2D, Effects } from './effects';
import { Ground, UNIT } from './ground';
import { MachineArt } from './machine';
import { boulder, css, paint, paperGrain } from './paint';
import { LooseRope } from './rope';
import { LOOKS, type Look } from './themes';

const INK = 0x2b2118;
const GLOW = 0xffb21f;
const PAPER = 0xf7ecd2;

function vignette(): Texture {
  return paint(256, 256, (pen) => {
    const g = pen.createRadialGradient(128, 118, 70, 128, 128, 186);
    g.addColorStop(0, css(0x1a0f18, 0));
    g.addColorStop(1, css(0x1a0f18, 0.5));
    pen.fillStyle = g;
    pen.fillRect(0, 0, 256, 256);
  });
}

/** Everything painted for one level. */
interface Set {
  readonly level: Level;
  readonly look: Look;
  readonly backdrop: Backdrop;
  readonly ground: Ground;
  readonly castle: CastleArt;
  readonly air: Air2D;
}

export class Scene {
  private readonly app = new Application();
  private readonly far = new Container();
  private readonly world = new Container();
  private readonly near = new Container();
  private readonly marks = new Graphics();
  private readonly glow = new Graphics();
  private readonly inset = new Container();
  private readonly map = new Graphics();
  private readonly mapStone = new Graphics();
  private readonly ghostLabel = new Text({
    text: '',
    style: {
      fontFamily: 'Alegreya, Georgia, serif',
      fontSize: 18,
      fill: 0xffffff,
      fontWeight: 'bold',
      stroke: { color: INK, width: 4 },
    },
  });
  private grain!: TilingSprite;
  private shade!: Sprite;
  private stone!: Sprite;
  private effects!: Effects;
  private host!: HTMLElement;
  private set: Set | null = null;
  private machine: MachineArt | null = null;
  private view: View | null = null;
  private last: number | null = null;
  private time = 0;
  private entered = 0;
  private rope: LooseRope | null = null;
  private shake = 0;
  private previous: Frame['state'] = 'title';
  private chunkCount = 0;
  private trailing = 0;
  private wet = false;
  private stretch: { key: string; points: Vec[] } = { key: '', points: [] };
  private mapKey = '';
  private painted = '';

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
      background: 0x2b2118,
    });
    this.effects = new Effects();
    this.stone = new Sprite(boulder(4));
    this.stone.anchor.set(0.5);
    this.grain = new TilingSprite({ texture: paperGrain(), width: 10, height: 10 });
    this.grain.blendMode = 'multiply';
    this.grain.alpha = 0.5;
    this.shade = new Sprite(vignette());
    this.inset.addChild(this.map, this.mapStone);
    this.app.stage.addChild(
      this.far,
      this.world,
      this.near,
      this.marks,
      this.ghostLabel,
      this.shade,
      this.grain,
      this.inset,
    );
    this.app.canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(this.app.canvas);
  }

  get canvas(): HTMLCanvasElement {
    return this.app.canvas;
  }

  /** Start every moving decoration afresh, so that tests always see the same picture. */
  seed(value: number): void {
    this.effects.seed(value);
    this.time = 0;
    this.last = null;
  }

  /** Paint a level's scenery the first time it is shown. */
  private stage(): Set {
    const { level, terrain } = this.game;
    if (this.set?.level === level) return this.set;
    if (this.set) {
      for (const part of ['backdrop', 'ground', 'castle', 'air'] as const) this.set[part].destroy();
    }
    this.effects.clear();
    const look = LOOKS[level.theme];
    const seed = level.id * 101;
    const set: Set = {
      level,
      look,
      backdrop: new Backdrop(look, level.wind, seed),
      ground: new Ground(level, terrain, look, seed + 1),
      castle: new CastleArt(level, look),
      air: new Air2D(look.weather, level.wind, seed + 2),
    };
    this.set = set;
    this.far.addChild(set.backdrop.root);
    this.near.addChild(set.air.root);
    this.arrange();
    this.view = null;
    this.mapKey = '';
    return set;
  }

  private build(frame: Frame): MachineArt {
    if (this.machine?.spec !== frame.machine) {
      this.machine?.destroy();
      this.machine = new MachineArt(frame.machine);
      this.arrange();
    }
    return this.machine!;
  }

  private arrange(): void {
    this.world.removeChildren();
    const { set } = this;
    if (!set) return;
    this.world.addChild(set.ground.behind, set.ground.root, set.castle.root, this.glow);
    if (this.machine) this.world.addChild(this.machine.root);
    this.world.addChild(this.stone, this.effects.root);
  }

  draw(frame: Frame, stamp: number, present = true): void {
    // Only on a real change: resizing reallocates the canvas, which is far too slow for every frame.
    const { clientWidth, clientHeight } = this.host;
    const screen = this.app.screen;
    if (screen.width !== clientWidth || screen.height !== clientHeight) {
      this.app.renderer.resize(clientWidth, clientHeight);
    }
    const { width: w, height: h } = this.app.screen;
    const dt = this.last === null ? 0 : Math.min(Math.max((stamp - this.last) / 1000, 0), 0.1);
    this.last = stamp;
    const calm = this.calm();
    const live = this.game.paused ? 0 : dt;
    this.time += live;
    const { time } = this;

    const set = this.stage();
    const machine = this.build(frame);
    this.react(frame, set);

    const target = idealView(
      {
        frame,
        level: this.game.level,
        terrain: this.game.terrain,
        impact: this.game.impact?.position ?? null,
        since: time - this.entered,
        calm,
      },
      w,
      h,
    );
    this.view ??= { ...target };
    const rate = frame.state === 'inFlight' ? 9 : frame.state === 'levelIntro' ? 1.7 : 3.2;
    follow(this.view, target, live, calm ? 30 : rate);
    this.shake *= Math.exp(-live * 7);
    const wobble = calm ? 0 : this.shake;
    const v: View = {
      ...this.view,
      x: this.view.x + (wobble * 0.5 * Math.sin(time * 71)) / this.view.scale,
      y: this.view.y + (wobble * Math.sin(time * 59)) / this.view.scale,
    };

    const pose = machine.update(frame, live, calm);
    this.effects.age(live, this.game.level.wind);
    const loose = this.rope?.update(machine.tip, live) ?? null;
    // A stepped clock passes through many frames that nobody will see.
    if (!present) return;

    const X = (x: number): number => w / 2 + (x - v.x) * v.scale;
    const Y = (y: number): number => h / 2 - (y - v.y) * v.scale;
    this.world.position.set(X(0), Y(0));
    this.world.scale.set(v.scale / UNIT);
    const drift = calm ? 0 : time;
    set.backdrop.update(v, Y(groundHeight(this.game.terrain, v.x)), w, h, drift);
    set.ground.update(v, w, drift);
    set.castle.update(frame, time, calm);
    set.air.root.visible = !calm;
    if (!calm) set.air.update(v, w, h, time);

    this.drawStone(frame, pose.stone, loose, machine, v.scale);
    this.drawGlow(frame);
    this.drawMarks(frame, X, Y);
    this.drawInset(frame, set, w);
    const size = `${w}x${h}`;
    if (this.painted !== size) {
      this.painted = size;
      for (const sheet of [this.grain, this.shade]) {
        sheet.width = w;
        sheet.height = h;
      }
    }
    this.app.render();
  }

  private react(frame: Frame, { look }: Set): void {
    const { effects, game } = this;
    // Each block that bursts leaves a cloud and chips where it was.
    for (const c of frame.chunks.slice(this.chunkCount)) {
      effects.dust(c.x, c.y, Math.sin(c.x * 9) * 1.2, 0.7, 1.3, look.dust);
    }
    this.chunkCount = frame.chunks.length;
    if (frame.collapsing && ++this.trailing % 3 === 0) {
      // Falling masonry trails dust.
      const c = frame.chunks[this.trailing % Math.max(1, frame.chunks.length)];
      if (c && c.fade > 0.6) effects.dust(c.x, c.y, 0, 0.3, 0.6, look.dust);
    }
    if (frame.state === 'inFlight' && frame.freeStone && ++this.trailing % 4 === 0) {
      effects.dust(frame.freeStone.x, frame.freeStone.y, 0, 0, 0.22, look.dust);
    }
    const { water } = game.level;
    const p = frame.freeStone;
    if (p && water && p.x > water.from && p.x < water.to && !this.wet) {
      const top = groundHeight(game.terrain, p.x);
      if (p.y < top + 0.4 && frame.state === 'impact') {
        this.wet = true;
        effects.splash(p.x, top, 26, look);
      }
    }
    if (frame.state === this.previous) return;
    this.entered = this.time;
    if (frame.state === 'ready') {
      this.rope = null;
      this.wet = false;
      this.trailing = 0;
    }
    if (frame.state === 'inFlight') {
      const { tip } = this.machine!;
      const from = poseOf(frame.machine, frame.swing).stone;
      this.rope = new LooseRope(tip, from, stoneVelocity(frame.machine, frame.swing));
      this.shake = 3;
    }
    const { impact } = game;
    if (frame.state === 'impact' && impact && !this.wet) {
      const { position: at, normal, velocity } = impact;
      const speed = Math.hypot(velocity.x, velocity.y);
      const energy = 0.5 * frame.stoneMass * speed * speed;
      const force = Math.min(1, Math.sqrt(energy) / 450);
      const wall = impact.surface === 'castle';
      this.shake = 2 + 12 * force;
      effects.burst(at.x, at.y, normal, speed, 16 + Math.round(30 * force), look, wall);
      if (wall && !this.calm()) effects.flash(at.x, at.y, 3 + 5 * force);
    }
    this.previous = frame.state;
  }

  private drawStone(
    frame: Frame,
    held: Vec,
    loose: readonly Vec[] | null,
    machine: MachineArt,
    scale: number,
  ): void {
    const p = frame.freeStone ?? held;
    const radius = stoneRadius(frame.stoneMass);
    // Never let the stone shrink out of sight when the camera is far away.
    const shown = Math.max(radius, 6 / scale);
    this.stone.position.set(p.x * UNIT, -p.y * UNIT);
    this.stone.width = shown * 2 * UNIT;
    this.stone.height = shown * 2 * UNIT;
    this.stone.rotation = frame.freeStone ? p.x * 0.35 : 0;
    this.stone.visible = !this.wet || !frame.freeStone || frame.state === 'inFlight';
    if (frame.freeStone) {
      if (loose) machine.drawSling(loose, false, 0);
      return;
    }
    // The cords bow out behind the stone, the more so the faster it moves.
    const { tip } = machine;
    const [a, b] = frame.swingTrail.slice(-2);
    const speed = Math.min(frame.swingSpeed, 40);
    const dx = a && b ? b.x - a.x : 0;
    const dy = a && b ? b.y - a.y : 0;
    const d = Math.hypot(dx, dy) || 1;
    const bow = speed * 0.006 * frame.machine.L3;
    const slack = 0.05 * frame.machine.L3 * Math.max(0, 1 - speed / 8);
    const line = Array.from({ length: 9 }, (_, i) => {
      const t = i / 8;
      const arch = Math.sin(t * Math.PI) * 0.35;
      return {
        x: tip.x + (p.x - tip.x) * t - (dx / d) * bow * arch,
        y: tip.y + (p.y - tip.y) * t - (dy / d) * bow * arch - slack * arch,
      };
    });
    machine.drawSling(line, true, shown);
  }

  private drawGlow(frame: Frame): void {
    const { game, glow } = this;
    glow.visible = game.timingGlow && (frame.state === 'ready' || frame.state === 'swinging');
    if (!glow.visible) return;
    const key = `${game.level.id}/${frame.machine.id}/${frame.stoneMass}/${game.attempts}/${game.results.length}`;
    if (this.stretch.key === key) return;
    this.stretch = { key, points: game.goodStretch() };
    glow.clear();
    const line = this.stretch.points.flatMap((p) => [p.x * UNIT, -p.y * UNIT]);
    if (line.length === 0) return;
    for (const [width, alpha, color] of [
      [1.9, 0.12, GLOW],
      [1.3, 0.18, GLOW],
      [0.75, 0.4, GLOW],
      [0.2, 0.8, 0xfff0b8],
    ] as const) {
      glow
        .poly(line, false)
        .stroke({ width: width * UNIT, color, alpha, cap: 'round', join: 'round' });
    }
  }

  /** Trails, and the dotted path of the last shot. Drawn in pixels, so they stay fine at any zoom. */
  private drawMarks(frame: Frame, X: (x: number) => number, Y: (y: number) => number): void {
    const g = this.marks.clear();
    const { swingTrail: trail, arc } = frame;
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1]!;
      const b = trail[i]!;
      const f = i / trail.length;
      g.moveTo(X(a.x), Y(a.y))
        .lineTo(X(b.x), Y(b.y))
        .stroke({ width: 1 + 7 * f, color: 0xffffff, alpha: 0.6 * f * f, cap: 'round' });
    }
    if (arc.length > 1) {
      const step = Math.max(1, Math.floor(arc.length / 160));
      const line = arc
        .filter((_, i) => i % step === 0 || i === arc.length - 1)
        .flatMap((p) => [X(p.x), Y(p.y)]);
      g.poly(line, false).stroke({ width: 5, color: INK, alpha: 0.18, join: 'round' });
      g.poly(line, false).stroke({ width: 2.5, color: 0xffffff, alpha: 0.75, join: 'round' });
    }

    const ghost = this.game.results.at(-1);
    const aiming = frame.state === 'ready' || frame.state === 'swinging';
    this.ghostLabel.visible = aiming && !!ghost;
    if (!ghost || !(aiming || frame.state === 'inFlight')) return;
    const { points } = ghost.path;
    const { width, height } = this.app.screen;
    for (let i = 0; i < points.length; i += 12) {
      const x = X(points[i]!.x);
      const y = Y(points[i]!.y);
      if (x < -5 || x > width + 5 || y < -5 || y > height + 5) continue;
      g.circle(x, y, 3.2).fill({ color: INK, alpha: 0.35 });
      g.circle(x, y, 2.2).fill({ color: 0xffffff, alpha: 0.85 });
    }
    if (!aiming) return;
    const { position, angleDeg } = ghost.release;
    const a = (angleDeg * Math.PI) / 180;
    const x = X(position.x);
    const y = Y(position.y);
    const tip = { x: x + Math.cos(a) * 52, y: y - Math.sin(a) * 52 };
    for (const [thick, color] of [
      [5, INK],
      [2.5, 0xffffff],
    ] as const) {
      g.circle(x, y, 7).stroke({ width: thick, color });
      g.moveTo(x, y).lineTo(tip.x, tip.y).stroke({ width: thick, color, cap: 'round' });
      for (const turn of [2.6, -2.6]) {
        g.moveTo(tip.x, tip.y)
          .lineTo(tip.x + Math.cos(a + turn) * 11, tip.y - Math.sin(a + turn) * 11)
          .stroke({ width: thick, color, cap: 'round' });
      }
    }
    this.ghostLabel.text = `last ${angleDeg.toFixed(0)}°`;
    this.ghostLabel.position.set(x - this.ghostLabel.width - 14, y - 28);
  }

  /** The castle is off screen during the swing, so a scout's sketch shows the whole field. */
  private drawInset(frame: Frame, { look }: Set, w: number): void {
    const { game } = this;
    this.inset.visible = ['ready', 'swinging', 'inFlight'].includes(frame.state);
    if (!this.inset.visible) return;
    const { castle, water } = game.level;
    const { terrain } = game;
    const width = Math.min(380, w * 0.34);
    const height = 156;
    const pad = 12;
    const x0 = -18;
    const x1 = castle.x + castle.w + 12;
    const ys = terrain.filter((p) => p.x > x0 && p.x < x1).map((p) => p.y);
    const low = Math.min(0, ...ys);
    const high = Math.max(castle.y + castle.h + 6, 40, ...ys);
    const s = Math.min((width - pad * 2) / (x1 - x0), (height - pad * 2 - 12) / (high - low));
    const X = (x: number): number => width / 2 + (x - (x0 + x1) / 2) * s;
    const Y = (y: number): number => height - pad - 10 - (y - low) * s;
    // On a narrow screen there is no room beside the panels at the top left, so it goes below them.
    this.inset.position.set(w - width - 20, w < 560 ? 150 : 18);

    const key = [game.level.id, game.results.length, game.attempts, frame.machine.id, width].join(
      '/',
    );
    if (key !== this.mapKey) {
      this.mapKey = key;
      const g = this.map.clear();
      g.roundRect(4, 6, width, height, 6).fill({ color: 0x1a0f0a, alpha: 0.3 });
      g.roundRect(0, 0, width, height, 6).fill(PAPER).stroke({ width: 1.5, color: 0x8a6d4a });
      g.roundRect(5, 5, width - 10, height - 10, 3).stroke({
        width: 1,
        color: 0x8a6d4a,
        alpha: 0.5,
      });
      const line: number[] = [];
      const steps = 120;
      for (let i = 0; i <= steps; i++) {
        const px = pad + ((width - pad * 2) * i) / steps;
        const x = (x0 + x1) / 2 + (px - width / 2) / s;
        line.push(px, Math.max(Y(groundHeight(terrain, x)), pad));
      }
      const floor = height - pad;
      g.poly([...line, width - pad, floor, pad, floor]).fill({
        color: look.ground[1]!,
        alpha: 0.75,
      });
      if (water) {
        const top = Y(groundHeight(terrain, (water.from + water.to) / 2));
        g.rect(X(water.from), top, X(water.to) - X(water.from), floor - top).fill(look.water[1]);
      }
      g.poly(line, false).stroke({ width: 2, color: INK, join: 'round' });
      for (const b of frame.blocks) {
        g.rect(X(b.x - b.w / 2), Y(b.y + b.h / 2), Math.max(1, b.w * s), Math.max(1, b.h * s)).fill(
          0x6b4a3a,
        );
      }
      const { H, L2 } = frame.machine;
      const size = Math.max(1, 5 / (H * s));
      g.poly([
        X(-H * 0.7 * size),
        Y(0),
        X(0),
        Y((H + L2 * 0.4) * size),
        X(H * 0.7 * size),
        Y(0),
      ]).fill(0x4b321d);
      const past = game.results.at(-1)?.path.points ?? [];
      for (let i = 0; i < past.length; i += 36) {
        const x = X(past[i]!.x);
        const y = Y(past[i]!.y);
        if (x < 8 || x > width - 8 || y < 8 || y > height - 8) continue;
        g.circle(x, y, 1.3).fill({ color: INK, alpha: 0.6 });
      }
    }
    const g = this.mapStone.clear();
    if (frame.freeStone) {
      // Hold a stone that leaves the map at its edge, so it never just disappears.
      const x = Math.min(Math.max(X(frame.freeStone.x), 9), width - 9);
      const y = Math.min(Math.max(Y(frame.freeStone.y), 9), height - 9);
      g.circle(x, y, 5).fill(0xb8442f).stroke({ width: 1.5, color: 0xffffff });
    }
  }
}
