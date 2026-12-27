import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { Level } from '../levels/schema';
import { makeRng } from '../sim/rng';
import type { Vec } from '../sim/vec';
import { groundHeight } from '../sim/world';
import type { View } from './camera';
import { type Pen, type Rng, brush, css, darker, fade, lighter, mix, paint } from './paint';
import type { Look, Prop } from './themes';

/** Drawing units per meter inside the world. Its container is scaled to the camera's zoom. */
export const UNIT = 32;
/** The turf is drawn this far below the line the stone's centre rides on, m. */
export const TURF = 0.16;
const RES = 42;

/** Depth of each sheet of paper below the turf, m. */
const SHEETS = [0, 0.55, 1.7, 4.2, 9];

interface Growth {
  readonly texture: Texture;
  /** How far it leans in the wind, 0 for rock. */
  readonly sway: number;
  /** Smallest zoom at which it is worth drawing, pixels per meter. */
  readonly from: number;
}

function blades(
  pen: Pen,
  w: number,
  h: number,
  rng: Rng,
  count: number,
  color: number,
  thick: number,
): void {
  for (let i = 0; i < count; i++) {
    const x = w * (0.25 + rng() * 0.5);
    const tip = x + (rng() - 0.5) * w * 0.8;
    const top = h * rng() * 0.55;
    pen.fillStyle = css(mix(darker(color, 0.25), lighter(color, 0.3), rng()));
    pen.beginPath();
    pen.moveTo(x - thick, h);
    pen.quadraticCurveTo(x - thick * 0.4, h * 0.6, tip, top);
    pen.quadraticCurveTo(x + thick * 0.8, h * 0.6, x + thick, h);
    pen.fill();
  }
}

/** A round-headed or pointed tree made of overlapping scraps of paper. */
function crown(
  pen: Pen,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: number,
  rng: Rng,
): void {
  for (const [count, tone] of [
    [16, darker(color, 0.35)],
    [14, color],
    [10, lighter(color, 0.28)],
  ] as const) {
    const shift = tone === color ? 0 : 0.1;
    for (let i = 0; i < count; i++) {
      const a = rng() * 7;
      const d = Math.sqrt(rng()) * 0.72;
      pen.fillStyle = css(tone, 0.92);
      pen.beginPath();
      pen.ellipse(
        x + Math.cos(a) * d * rx - shift * rx,
        y + Math.sin(a) * d * ry - (tone === darker(color, 0.35) ? -shift : shift) * ry,
        rx * 0.34,
        ry * 0.26,
        rng(),
        0,
        7,
      );
      pen.fill();
    }
  }
}

function grow(prop: Prop, look: Look, seed: number): Growth {
  const rng = makeRng(seed);
  const turf = look.ground[0]!;
  const near = look.layers.at(-1)!.color;
  const make = (w: number, h: number, draw: (pen: Pen, w: number, h: number) => void): Texture =>
    paint(w * RES, h * RES, (pen) => {
      draw(pen, w * RES, h * RES);
      brush(pen, w * RES, h * RES, rng, 40, 0.08, 20);
    });
  const trunk = (pen: Pen, x: number, y: number, h: number, w: number): void => {
    pen.fillStyle = fade(pen, y, y + h, '#6b4a34', '#35231c');
    pen.beginPath();
    pen.moveTo(x - w * 0.3, y);
    pen.lineTo(x + w * 0.3, y);
    pen.lineTo(x + w * 0.6, y + h);
    pen.lineTo(x - w * 0.6, y + h);
    pen.fill();
  };
  switch (prop) {
    case 'tuft':
      return {
        texture: make(1.4, 0.7, (p, w, h) => blades(p, w, h, rng, 15, turf, 2)),
        sway: 0.16,
        from: 7,
      };
    case 'reed':
      return {
        texture: make(1.4, 2.3, (p, w, h) => {
          blades(p, w, h, rng, 11, mix(turf, 0xa9a05a, 0.4), 2);
          for (let i = 0; i < 3; i++) {
            const x = w * (0.3 + i * 0.2);
            p.fillStyle = '#7c6a3a';
            p.fillRect(x - 1, h * 0.2, 2, h * 0.8);
            p.fillStyle = '#4d2f1e';
            p.beginPath();
            p.roundRect(x - 4, h * (0.08 + rng() * 0.08), 8, h * 0.22, 4);
            p.fill();
          }
        }),
        sway: 0.12,
        from: 4,
      };
    case 'flower':
      return {
        texture: make(1.3, 0.8, (p, w, h) => {
          blades(p, w, h, rng, 6, turf, 1.5);
          for (let i = 0; i < 6; i++) {
            const x = w * (0.12 + rng() * 0.76);
            const y = h * (0.14 + rng() * 0.45);
            p.strokeStyle = css(darker(turf, 0.2));
            p.lineWidth = 1.5;
            p.beginPath();
            p.moveTo(x, y);
            p.lineTo(w / 2 + (x - w / 2) * 0.5, h);
            p.stroke();
            p.fillStyle = ['#f7f1e2', '#e4503f', '#f3bd3a'][Math.floor(rng() * 3)]!;
            for (let k = 0; k < 5; k++) {
              p.beginPath();
              p.arc(x + Math.cos(k * 1.257) * 2.6, y + Math.sin(k * 1.257) * 2.6, 2.2, 0, 7);
              p.fill();
            }
            p.fillStyle = '#7b4a1c';
            p.beginPath();
            p.arc(x, y, 1.6, 0, 7);
            p.fill();
          }
        }),
        sway: 0.14,
        from: 7,
      };
    case 'tree':
      return {
        texture: make(5, 6.4, (p, w, h) => {
          trunk(p, w / 2, h * 0.45, h * 0.55, 16);
          crown(p, w / 2, h * 0.36, w * 0.44, h * 0.32, mix(near, turf, 0.5), rng);
        }),
        sway: 0.03,
        from: 0,
      };
    case 'cypress':
      return {
        texture: make(1.9, 6.6, (p, w, h) => {
          trunk(p, w / 2, h * 0.8, h * 0.2, 10);
          // Three sheets of paper, each narrower and lighter than the one behind.
          for (const [reach, tone] of [
            [0.44, darker(near, 0.35)],
            [0.33, darker(near, 0.1)],
            [0.17, lighter(near, 0.12)],
          ] as const) {
            const x = w * (0.5 - (0.44 - reach) * 0.35);
            p.fillStyle = css(tone);
            p.beginPath();
            p.moveTo(x, h * (0.02 + (0.44 - reach) * 0.5));
            p.bezierCurveTo(x + w * reach, h * 0.35, x + w * reach * 1.2, h * 0.75, x, h * 0.9);
            p.bezierCurveTo(
              x - w * reach * 1.2,
              h * 0.75,
              x - w * reach,
              h * 0.35,
              x,
              h * (0.02 + (0.44 - reach) * 0.5),
            );
            p.fill();
          }
        }),
        sway: 0.04,
        from: 0,
      };
    case 'pine':
    case 'snowpine':
      return {
        texture: make(3.6, 7.2, (p, w, h) => {
          trunk(p, w / 2, h * 0.75, h * 0.25, 12);
          for (let k = 5; k >= 0; k--) {
            const top = h * (0.02 + k * 0.125);
            const reach = w * (0.13 + k * 0.065);
            const low = top + h * 0.21;
            p.save();
            p.shadowColor = 'rgb(10 20 20 / .5)';
            p.shadowBlur = 5;
            p.fillStyle = fade(p, top, low, css(lighter(near, 0.16)), css(darker(near, 0.15)));
            p.beginPath();
            p.moveTo(w / 2, top);
            p.quadraticCurveTo(w / 2 + reach * 0.4, low - 14, w / 2 + reach, low);
            for (let j = 1; j < 6; j++) {
              p.lineTo(w / 2 + reach * (1 - j / 3), low - (j % 2 ? 6 : -2));
            }
            p.lineTo(w / 2 - reach, low);
            p.quadraticCurveTo(w / 2 - reach * 0.4, low - 14, w / 2, top);
            p.fill();
            p.restore();
            if (prop === 'snowpine') {
              p.fillStyle = 'rgb(240 246 255 / .92)';
              p.beginPath();
              p.moveTo(w / 2, top);
              p.quadraticCurveTo(w / 2 - reach * 0.4, low - 16, w / 2 - reach * 0.95, low - 2);
              p.quadraticCurveTo(w / 2 - reach * 0.2, low - 12, w / 2 + reach * 0.5, low - 12);
              p.fill();
            }
          }
        }),
        sway: 0.025,
        from: 0,
      };
    case 'cactus':
      return {
        texture: make(2.4, 3.6, (p, w, h) => {
          p.lineCap = 'round';
          p.lineJoin = 'round';
          for (const [tone, width, dx] of [
            ['#2f5a3c', 20, 0],
            ['#5d8f52', 11, -3],
          ] as const) {
            p.strokeStyle = tone;
            p.lineWidth = width;
            p.beginPath();
            p.moveTo(w / 2 + dx, h + 8);
            p.lineTo(w / 2 + dx, h * 0.12);
            p.moveTo(w / 2 + dx, h * 0.66);
            p.lineTo(w * 0.2 + dx, h * 0.6);
            p.lineTo(w * 0.2 + dx, h * 0.36);
            p.moveTo(w / 2 + dx, h * 0.54);
            p.lineTo(w * 0.8 + dx, h * 0.48);
            p.lineTo(w * 0.8 + dx, h * 0.24);
            p.stroke();
          }
        }),
        sway: 0,
        from: 0,
      };
    case 'rock':
      return {
        texture: make(2.4, 1.3, (p, w, h) => {
          const base = mix(look.ground[1]!, 0x8a8684, 0.45);
          for (const [x, r] of [
            [0.68, 0.5],
            [0.36, 0.86],
          ] as const) {
            p.fillStyle = fade(
              p,
              h * (1 - r),
              h,
              css(lighter(base, 0.35)),
              css(darker(base, 0.45)),
            );
            p.beginPath();
            p.moveTo(w * (x - 0.3 * r - 0.08), h);
            p.lineTo(w * (x - 0.24 * r), h * (1 - r * 0.6));
            p.lineTo(w * (x - 0.05), h * (1 - r));
            p.lineTo(w * (x + 0.2 * r), h * (1 - r * 0.7));
            p.lineTo(w * (x + 0.36 * r), h);
            p.fill();
          }
          if (look.stars) {
            p.fillStyle = 'rgb(240 246 255 / .9)';
            p.beginPath();
            p.ellipse(w * 0.34, h * 0.24, w * 0.15, h * 0.1, -0.2, 0, 7);
            p.fill();
          }
        }),
        sway: 0,
        from: 0,
      };
    case 'deadtree':
      return {
        texture: make(4, 5.6, (p, w, h) => {
          p.strokeStyle = css(darker(near, 0.35));
          p.lineCap = 'round';
          const limb = (x: number, y: number, a: number, long: number, thick: number): void => {
            const nx = x + Math.cos(a) * long;
            const ny = y + Math.sin(a) * long;
            p.lineWidth = thick;
            p.beginPath();
            p.moveTo(x, y);
            p.quadraticCurveTo(x + (nx - x) * 0.4 + 5, y + (ny - y) * 0.6, nx, ny);
            p.stroke();
            if (thick < 2.5) return;
            for (const side of [-1, 1])
              limb(nx, ny, a + side * (0.35 + rng() * 0.4), long * 0.68, thick * 0.6);
          };
          limb(w / 2, h, -Math.PI / 2 + 0.06, h * 0.34, 15);
        }),
        sway: 0.012,
        from: 0,
      };
    case 'bale':
      return {
        texture: make(1.8, 1.5, (p, w, h) => {
          const r = h * 0.48;
          const g = p.createRadialGradient(w * 0.42, h * 0.4, 3, w / 2, h / 2, r);
          g.addColorStop(0, '#f5d983');
          g.addColorStop(1, '#a8742c');
          p.fillStyle = g;
          p.beginPath();
          p.arc(w / 2, h - r, r, 0, 7);
          p.fill();
          p.strokeStyle = 'rgb(110 66 20 / .6)';
          p.lineWidth = 1.5;
          p.beginPath();
          for (let a = 0; a < 26; a += 0.2) {
            p.lineTo(w / 2 + Math.cos(a) * a * (r / 27), h - r + Math.sin(a) * a * (r / 27));
          }
          p.stroke();
        }),
        sway: 0,
        from: 0,
      };
    case 'ember':
      return {
        texture: make(3, 0.8, (p, w, h) => {
          const g = p.createRadialGradient(w / 2, h, 2, w / 2, h, w / 2);
          g.addColorStop(0, 'rgb(255 220 120 / .95)');
          g.addColorStop(0.3, 'rgb(255 110 30 / .6)');
          g.addColorStop(1, 'rgb(255 60 10 / 0)');
          p.fillStyle = g;
          p.fillRect(0, 0, w, h);
        }),
        sway: 0,
        from: 0,
      };
  }
}

/** Turf, the sheets of earth below it, water, and everything that grows. */
export class Ground {
  readonly behind = new Container();
  readonly root = new Container();
  private readonly waves = new Graphics();
  private readonly plants: { sprite: Sprite; x: number; growth: Growth; phase: number }[] = [];
  private readonly growths: Growth[] = [];

  constructor(
    private readonly level: Level,
    private readonly terrain: readonly Vec[],
    private readonly look: Look,
    seed: number,
  ) {
    const { castle, water } = level;
    const x0 = -260;
    const x1 = castle.x + castle.w + 320;
    const rng = makeRng(seed);
    const earth = new Graphics();
    const deep = 260;
    SHEETS.forEach((depth, i) => {
      const line: number[] = [];
      const wave = rng() * 9;
      for (let x = x0; x <= x1; x += 0.5) {
        const ragged =
          i === 0
            ? 0
            : (Math.sin(x * 0.55 + wave) * 0.12 +
                Math.sin(x * 1.7 + wave * 2) * 0.05 +
                Math.sin(x * 4.3 + wave * 3) * 0.02) *
              (1 + i);
        line.push(x * UNIT, (TURF + depth + ragged - groundHeight(terrain, x)) * UNIT);
      }
      const color = look.ground[i]!;
      const bottom = [x1 * UNIT, deep * UNIT, x0 * UNIT, deep * UNIT];
      if (i > 0) {
        // The sheet above throws a soft shadow on this one.
        earth.poly([...line, ...bottom]).fill(darker(color, 0.34));
        const lit = line.map((v, k) => (k % 2 === 1 ? v + (0.13 + i * 0.05) * UNIT : v));
        earth.poly([...lit, ...bottom]).fill(color);
      } else {
        earth.poly([...line, ...bottom]).fill(color);
        const lip = lighter(color, 0.42);
        earth
          .poly(line, false)
          .stroke({ width: 0.12 * UNIT, color: lip, alpha: 0.9, alignment: 0 });
      }
    });
    if (water) {
      const top = groundHeight(terrain, (water.from + water.to) / 2);
      const basin: number[] = [];
      const steps = 40;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const bed = 6 * Math.min(1, Math.sin(t * Math.PI) * 2.2) + Math.sin(i * 1.3) * 0.25;
        const x = water.from + (water.to - water.from) * t;
        basin.push(x * UNIT, (TURF - top + Math.max(0, bed)) * UNIT);
      }
      earth.poly(basin).fill(darker(look.water[1], 0.25));
      const shallow = basin.map((v, k) => (k % 2 === 1 ? v - 0.6 * (v + (top - TURF) * UNIT) : v));
      earth.poly(shallow).fill(look.water[1]);
    }
    this.root.addChild(earth, this.waves);

    for (const [prop, gap] of look.props) {
      const kinds = [0, 1, 2].map((i) => grow(prop, look, seed + prop.length * 31 + i * 7));
      this.growths.push(...kinds);
      for (let x = x0 / 2; x < x1 - 60; x += gap * (0.45 + rng() * 1.1)) {
        const wet = water && x > water.from - 1 && x < water.to + 1;
        const small = kinds[0]!.from > 0;
        const clear = small ? 0 : 5;
        const pad = !small && x > -26 && x < 19;
        if (wet || pad || (x > castle.x - 2 - clear && x < castle.x + castle.w + 2 + clear))
          continue;
        const growth = kinds[Math.floor(rng() * 3)]!;
        const sprite = new Sprite(growth.texture);
        sprite.anchor.set(0.5, 0.96);
        const size = (UNIT / RES) * (0.7 + rng() * 0.55);
        sprite.scale.set(rng() < 0.5 ? size : -size, size);
        sprite.position.set(
          x * UNIT,
          (TURF * (small ? 1.4 : 1.8) - groundHeight(terrain, x)) * UNIT,
        );
        if (!small) sprite.tint = mix(0xffffff, look.sky.at(-1)!, rng() * 0.25);
        this.plants.push({ sprite, x, growth, phase: rng() * 7 });
        (small ? this.root : this.behind).addChild(sprite);
      }
    }
  }

  update(view: View, w: number, time: number): void {
    const half = w / 2 / view.scale + 4;
    const { wind, water } = this.level;
    const lean = Math.atan(wind / 9) * 0.8;
    for (const p of this.plants) {
      p.sprite.visible = Math.abs(p.x - view.x) < half && view.scale >= p.growth.from;
      if (!p.sprite.visible || p.growth.sway === 0) continue;
      const gust = Math.sin(time * 1.3 + p.x * 0.09) + 0.5 * Math.sin(time * 3.1 + p.phase);
      p.sprite.skew.x = -p.growth.sway * (lean * 1.6 + gust * (0.35 + Math.abs(lean) * 0.5));
    }

    const g = this.waves.clear();
    if (!water) return;
    const from = Math.max(water.from, view.x - half);
    const to = Math.min(water.to, view.x + half);
    if (from >= to) return;
    const top = -groundHeight(this.terrain, (water.from + water.to) / 2) + TURF;
    const step = Math.max((to - from) / 130, 0.25);
    const swell = 0.05 + Math.abs(wind) * 0.012;
    const surface = lighter(this.look.water[0], 0.1);
    for (const [depth, alpha, speed, long] of [
      [0.75, 0.3, 0.6, 0.5],
      [0.32, 0.5, 0.9, 0.8],
      [0, 1, 1.3, 1.1],
    ] as const) {
      const crest: number[] = [];
      const under: number[] = [];
      for (let x = from; x < to + step; x += step) {
        const at = Math.min(x, to);
        const edge = Math.min(1, (at - water.from) / 2, (water.to - at) / 2);
        const y =
          top +
          depth * edge +
          Math.sin(at * long - time * speed * Math.sign(wind || 1)) * swell * edge;
        crest.push(at * UNIT, y * UNIT);
        under.unshift(at * UNIT, (y + 0.42 * Math.max(edge, 0.05)) * UNIT);
      }
      g.poly([...crest, ...under]).fill({
        color: depth === 0 ? surface : this.look.water[0],
        alpha,
      });
    }
  }

  destroy(): void {
    this.behind.destroy({ children: true });
    this.root.destroy({ children: true });
    for (const g of this.growths) g.texture.destroy(true);
  }
}
