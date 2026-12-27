import { Container, Sprite, type Texture } from 'pixi.js';
import type { View } from './camera';
import { UNIT } from './ground';
import { type Rng, dustCloud, paint, spot } from './paint';
import type { Look, Weather } from './themes';
import { makeRng } from '../sim/rng';

interface Bit {
  sprite: Sprite;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  grow: number;
  /** m/s², and how quickly the air stops it. */
  fall: number;
  drag: number;
  spin: number;
  alpha: number;
}

const MOST = 420;

/** Dust, chips and flashes, in world space. For show only: the simulation never reads them. */
export class Effects {
  readonly root = new Container();
  private readonly clouds = [1, 2, 3].map((i) => dustCloud(i));
  private readonly chip = paint(16, 14, (pen) => {
    pen.fillStyle = '#fff';
    pen.beginPath();
    pen.moveTo(1, 5);
    pen.lineTo(9, 0);
    pen.lineTo(15, 7);
    pen.lineTo(8, 14);
    pen.fill();
  });
  private readonly light = spot(0.25);
  private bits: Bit[] = [];
  private spare: Sprite[] = [];
  private rng: Rng = makeRng(1);

  seed(value: number): void {
    this.clear();
    this.rng = makeRng(value);
  }

  clear(): void {
    for (const b of this.bits) this.retire(b);
    this.bits = [];
  }

  private retire(b: Bit): void {
    b.sprite.visible = false;
    this.spare.push(b.sprite);
  }

  private add(
    texture: Texture,
    x: number,
    y: number,
    tint: number,
    bit: Omit<Bit, 'sprite' | 'age'>,
  ): void {
    if (this.bits.length >= MOST) return;
    let sprite = this.spare.pop();
    if (!sprite) {
      sprite = new Sprite();
      sprite.anchor.set(0.5);
      this.root.addChild(sprite);
    }
    sprite.texture = texture;
    sprite.tint = tint;
    sprite.visible = true;
    sprite.blendMode = texture === this.light ? 'add' : 'normal';
    sprite.rotation = this.rng() * 7;
    sprite.position.set(x * UNIT, -y * UNIT);
    this.bits.push({ ...bit, sprite, age: 0 });
  }

  dust(x: number, y: number, vx: number, vy: number, size: number, color: number): void {
    const { rng } = this;
    this.add(this.clouds[Math.floor(rng() * 3)]!, x, y, color, {
      vx,
      vy,
      life: 0.9 + rng() * 1.3,
      size: size * (0.8 + rng() * 0.7),
      grow: 1.9,
      fall: -0.25,
      drag: 2.3,
      spin: (rng() - 0.5) * 0.7,
      alpha: 0.75,
    });
  }

  chips(x: number, y: number, vx: number, vy: number, color: number): void {
    const { rng } = this;
    this.add(this.chip, x, y, color, {
      vx,
      vy,
      life: 0.7 + rng() * 0.9,
      size: 0.09 + rng() * 0.2,
      grow: 0,
      fall: 9.81,
      drag: 0.15,
      spin: (rng() - 0.5) * 22,
      alpha: 1,
    });
  }

  flash(x: number, y: number, size: number): void {
    for (const [scale, life, color] of [
      [1, 0.16, 0xfff2c4],
      [2.1, 0.26, 0xff9a4a],
    ] as const) {
      this.add(this.light, x, y, color, {
        vx: 0,
        vy: 0,
        life,
        size: size * scale,
        grow: 0.5,
        fall: 0,
        drag: 0,
        spin: 0,
        alpha: 0.9,
      });
    }
  }

  /** A burst thrown off a surface. `push` is the direction it faces. */
  burst(
    x: number,
    y: number,
    push: { x: number; y: number },
    speed: number,
    count: number,
    look: Look,
    chips: boolean,
  ): void {
    const { rng } = this;
    for (let i = 0; i < count; i++) {
      const a = Math.atan2(push.y, push.x) + (rng() - 0.5) * 2.6;
      const v = speed * (0.04 + rng() * 0.17);
      this.dust(x, y, Math.cos(a) * v, Math.sin(a) * v + 0.5, 0.7 + speed * 0.012, look.dust);
      if (!chips) continue;
      const w = speed * (0.1 + rng() * 0.32);
      this.chips(x, y, Math.cos(a) * w, Math.sin(a) * w + 2, rng() < 0.5 ? look.wall : 0x5a5048);
    }
  }

  splash(x: number, y: number, speed: number, look: Look): void {
    const { rng } = this;
    for (let i = 0; i < 34; i++) {
      const vx = (rng() - 0.5) * 7;
      this.chips(x + vx * 0.08, y, vx, 3 + rng() * speed * 0.24, look.water[0]);
      if (i % 3 === 0) this.dust(x, y + 0.3, vx * 0.5, 2 + rng() * 3, 0.9, 0xf4fbff);
    }
  }

  age(dt: number, wind: number): void {
    this.bits = this.bits.filter((b) => {
      b.age += dt;
      if (b.age >= b.life) {
        this.retire(b);
        return false;
      }
      const f = b.age / b.life;
      const slow = Math.exp(-dt * b.drag);
      const blown = b.fall <= 0 ? wind * 0.25 : 0;
      b.vx = blown + (b.vx - blown) * slow;
      b.vy = b.vy * slow - b.fall * dt;
      const { sprite } = b;
      sprite.x += b.vx * dt * UNIT;
      sprite.y -= b.vy * dt * UNIT;
      sprite.rotation += b.spin * dt;
      const size = b.size * (1 + f * b.grow) * UNIT;
      sprite.width = size;
      sprite.height = size;
      sprite.alpha = b.alpha * (1 - f) ** (b.grow > 0 ? 1.4 : 0.5);
      return true;
    });
  }

  destroy(): void {
    this.root.destroy({ children: true });
    for (const t of [...this.clouds, this.chip, this.light]) t.destroy(true);
  }
}

interface Air {
  readonly count: number;
  readonly color: number;
  readonly size: number;
  /** Pixels per second across for each m/s of wind, and downward. */
  readonly blow: number;
  readonly sink: number;
  readonly wander: number;
  readonly alpha: number;
  readonly glow?: boolean;
  readonly stretch?: number;
}

const AIR: Readonly<Record<Exclude<Weather, 'none'>, Air>> = {
  pollen: { count: 26, color: 0xfff6c0, size: 5, blow: 5, sink: -5, wander: 26, alpha: 0.7 },
  leaves: { count: 20, color: 0xc4641f, size: 11, blow: 8, sink: 30, wander: 46, alpha: 0.95 },
  spray: {
    count: 46,
    color: 0xf2f8fa,
    size: 5,
    blow: 42,
    sink: 46,
    wander: 6,
    alpha: 0.5,
    stretch: 6,
  },
  sand: {
    count: 46,
    color: 0xffdf9c,
    size: 4,
    blow: 60,
    sink: 9,
    wander: 12,
    alpha: 0.55,
    stretch: 9,
  },
  mist: { count: 8, color: 0xd6dcb4, size: 420, blow: 2, sink: 0, wander: 20, alpha: 0.2 },
  fireflies: {
    count: 24,
    color: 0xe6ff8a,
    size: 11,
    blow: 0.6,
    sink: -3,
    wander: 60,
    alpha: 1,
    glow: true,
  },
  snow: { count: 100, color: 0xffffff, size: 7, blow: 14, sink: 62, wander: 24, alpha: 0.9 },
  embers: {
    count: 52,
    color: 0xff9a3c,
    size: 8,
    blow: 7,
    sink: -58,
    wander: 34,
    alpha: 0.95,
    glow: true,
  },
};

/** What drifts in front of the scene. Each speck's place depends only on the time. */
export class Air2D {
  readonly root = new Container();
  private readonly texture = spot(0.35);
  private readonly specks: {
    sprite: Sprite;
    air: Air;
    x: number;
    y: number;
    z: number;
    phase: number;
  }[] = [];

  constructor(
    weather: Weather,
    private readonly wind: number,
    seed: number,
  ) {
    const rng = makeRng(seed);
    const kinds: Weather[] = weather === 'fireflies' ? ['mist', 'fireflies'] : [weather];
    for (const kind of kinds) {
      if (kind === 'none') continue;
      const air = AIR[kind];
      for (let i = 0; i < air.count; i++) {
        const sprite = new Sprite(this.texture);
        sprite.anchor.set(0.5);
        sprite.tint = air.color;
        if (air.glow) sprite.blendMode = 'add';
        this.root.addChild(sprite);
        this.specks.push({
          sprite,
          air,
          x: rng(),
          y: rng(),
          z: 0.5 + rng() * 0.8,
          phase: rng() * 7,
        });
      }
    }
  }

  update(view: View, w: number, h: number, time: number): void {
    for (const { sprite, air, x, y, z, phase } of this.specks) {
      const margin = air.size * 2;
      const spanX = w + margin * 2;
      const spanY = h + margin * 2;
      const wind = this.wind === 0 ? 1.5 : this.wind;
      const px =
        x * spanX +
        time * wind * air.blow * z +
        Math.sin(time * 0.9 + phase) * air.wander -
        view.x * 8 * z;
      const mist = air.size > 100;
      const py =
        (mist ? 0.55 + y * 0.35 : y) * spanY +
        time * air.sink * z +
        Math.cos(time * 0.7 + phase) * air.wander * 0.6;
      sprite.x = (((px % spanX) + spanX) % spanX) - margin;
      sprite.y = (((py % spanY) + spanY) % spanY) - margin;
      sprite.width = air.size * z * (air.stretch ?? (mist ? 2.6 : 1));
      sprite.height = air.size * z;
      if (air.stretch) sprite.rotation = Math.atan2(air.sink, wind * air.blow);
      sprite.alpha = air.alpha * (air.glow ? 0.45 + 0.55 * Math.sin(time * 2.2 + phase) ** 2 : 1);
    }
  }

  destroy(): void {
    this.root.destroy({ children: true });
    this.texture.destroy(true);
  }
}
