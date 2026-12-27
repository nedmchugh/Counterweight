import { Container, Sprite, type Texture, TilingSprite } from 'pixi.js';
import { makeRng } from '../sim/rng';
import type { View } from './camera';
import { type Pen, type Rng, brush, css, darker, fade, lighter, mix, paint, spot } from './paint';
import type { Layer, Look, Skyline } from './themes';

const W = 2048;
const H = 640;
/** Where a layer's horizon sits in its texture. Below it the paper just carries on. */
const BASE = 520;

/** A skyline that meets itself at the edges, as a height from 0 to 1 at a place from 0 to 1. */
function swell(rng: Rng, waves: readonly number[]): (t: number) => number {
  const parts = waves.map((n, i) => ({ n, phase: rng() * 7, size: 1 / (i + 1.4) }));
  const total = parts.reduce((sum, p) => sum + p.size, 0);
  return (t) =>
    0.5 +
    parts.reduce((s, p) => s + Math.sin(t * Math.PI * 2 * p.n + p.phase) * p.size, 0) / total / 2;
}

/** Straight lines between random points, for rock. */
function jagged(rng: Rng, count: number, sharp: number): (t: number) => number {
  const heights = Array.from({ length: count }, (_, i) =>
    i % 2 === 0 ? 0.55 + rng() * 0.45 : 0.1 + rng() * sharp,
  );
  return (t) => {
    const at = (((t % 1) + 1) % 1) * count;
    const i = Math.floor(at);
    const a = heights[i % count]!;
    return a + (heights[(i + 1) % count]! - a) * (at - i);
  };
}

function outline(shape: Skyline, rng: Rng): (t: number) => number {
  switch (shape) {
    case 'peaks':
      return jagged(rng, 14, 0.3);
    case 'crags':
      return jagged(rng, 34, 0.45);
    case 'mesas': {
      const f = swell(rng, [3, 5, 8]);
      return (t) => {
        const v = f(t);
        return v > 0.6 ? 0.96 : v > 0.52 ? 0.55 + (v - 0.52) * 5 : 0.2 + v * 0.4;
      };
    }
    case 'cliffs': {
      const f = swell(rng, [1, 2, 7]);
      return (t) => {
        const v = f(t);
        const face = Math.min(1, Math.max(0, (v - 0.44) * 16));
        return 0.02 + face * (0.62 + v * 0.3);
      };
    }
    case 'dunes': {
      const f = swell(rng, [2, 3]);
      return (t) => f(t) ** 1.6;
    }
    case 'sea':
      return (t) => 0.9 + 0.08 * Math.sin(t * Math.PI * 2 * 40);
    case 'cone': {
      const f = jagged(rng, 40, 0.4);
      return (t) => {
        const d = Math.abs((((t % 1) + 1) % 1) - 0.42);
        return Math.max(0.12 + f(t) * 0.12, Math.min(0.98, 1.08 - d * 6.2 + f(t) * 0.03));
      };
    }
    case 'deadwood':
    case 'pines':
    case 'poplars': {
      const f = swell(rng, [2, 3, 5]);
      return (t) => 0.2 + f(t) * 0.4;
    }
    default:
      return swell(rng, [2, 3, 5]);
  }
}

/** Trees standing along a skyline, all in one color, like the hill they stand on. */
function drawTrees(
  pen: Pen,
  shape: Skyline,
  line: (x: number) => number,
  tall: number,
  rng: Rng,
): void {
  const gap = shape === 'pines' ? 30 : shape === 'poplars' ? 74 : 96;
  for (let x = 0; x < W; x += gap * (0.5 + rng())) {
    if (shape === 'poplars' && rng() < 0.35) continue;
    const size = tall * (0.55 + rng() * 0.6);
    const width = size * (shape === 'pines' ? 0.24 : 0.16);
    const forks = Array.from({ length: 5 }, () => rng());
    // Anything over an edge is drawn on the other side as well, so the texture still repeats.
    for (const at of [x - W, x, x + W]) {
      if (at < -200 || at > W + 200) continue;
      const y = line(x) + 6;
      pen.beginPath();
      if (shape === 'pines') {
        for (let k = 0; k < 4; k++) {
          const top = y - size + (k * size) / 5;
          const reach = width * (0.45 + k * 0.28);
          pen.moveTo(at, top);
          pen.lineTo(at + reach, top + size * 0.36);
          pen.lineTo(at - reach, top + size * 0.36);
        }
        pen.rect(at - 2, y - size * 0.2, 4, size * 0.24);
        pen.fill();
      } else if (shape === 'poplars') {
        pen.ellipse(at, y - size * 0.55, width, size * 0.5, 0, 0, 7);
        pen.rect(at - 2, y - size * 0.2, 4, size * 0.24);
        pen.fill();
      } else {
        pen.strokeStyle = pen.fillStyle;
        pen.lineCap = 'round';
        pen.lineWidth = size * 0.06;
        pen.moveTo(at, y);
        pen.quadraticCurveTo(at + size * 0.08 * (forks[0]! - 0.5), y - size / 2, at, y - size);
        pen.stroke();
        forks.forEach((f, i) => {
          const from = y - size * (0.45 + i * 0.12);
          const side = i % 2 === 0 ? 1 : -1;
          pen.lineWidth = size * 0.028;
          pen.beginPath();
          pen.moveTo(at, from);
          pen.quadraticCurveTo(
            at + side * size * 0.16,
            from - size * 0.02,
            at + side * size * (0.2 + f * 0.14),
            from - size * (0.12 + f * 0.12),
          );
          pen.stroke();
        });
      }
    }
  }
}

function layerTexture(layer: Layer, haze: number, seed: number, snowy: boolean): Texture {
  return paint(
    W,
    H,
    (pen) => {
      const rng = makeRng(seed);
      const f = outline(layer.shape, rng);
      const wooded = ['pines', 'poplars', 'deadwood'].includes(layer.shape);
      const rise = layer.height * (BASE - 20);
      const line = (x: number): number => BASE - f(x / W) * rise * (wooded ? 0.62 : 1);
      const trace = (): void => {
        pen.beginPath();
        pen.moveTo(-60, H + 60);
        for (let x = -60; x <= W + 60; x += 4) pen.lineTo(x, line(x));
        pen.lineTo(W + 60, H + 60);
        pen.closePath();
      };
      const color = fade(
        pen,
        BASE - rise,
        H,
        css(lighter(layer.color, 0.14)),
        css(layer.color),
        css(mix(layer.color, haze, 0.35)),
      );
      // Each layer is a sheet of paper with a soft shadow on the one behind.
      pen.save();
      pen.shadowColor = css(darker(layer.color, 0.7), 0.4);
      pen.shadowBlur = 16;
      pen.shadowOffsetY = -3;
      pen.fillStyle = color;
      trace();
      pen.fill();
      pen.restore();
      pen.fillStyle = css(lighter(layer.color, 0.05));
      if (wooded) drawTrees(pen, layer.shape, line, rise * 0.5, makeRng(seed + 1));

      pen.save();
      trace();
      pen.clip();
      if (layer.shape === 'peaks') {
        // Snow above a ragged line.
        pen.fillStyle = css(mix(0xffffff, haze, snowy ? 0.1 : 0.35), 0.85);
        pen.beginPath();
        pen.moveTo(0, 0);
        const limit = BASE - rise * 0.66;
        for (let x = 0; x <= W; x += 16) pen.lineTo(x, limit + ((x / 16) % 2 ? 22 : -8));
        pen.lineTo(W, 0);
        pen.fill();
      }
      if (layer.shape === 'mesas') {
        for (let y = BASE - rise; y < BASE; y += 26) {
          pen.fillStyle = css(darker(layer.color, 0.3), 0.28);
          pen.fillRect(0, y + rng() * 8, W, 6);
        }
      }
      if (layer.shape === 'sea') {
        for (let i = 0; i < 220; i++) {
          pen.fillStyle = css(0xffffff, 0.1 + rng() * 0.25);
          pen.fillRect(rng() * (W - 80), BASE - rise + rng() * 260, 14 + rng() * 60, 1.5);
        }
      }
      if (layer.shape === 'cone') {
        const crater = 0.42 * W;
        const top = line(crater);
        const g = pen.createRadialGradient(crater, top, 4, crater, top, 210);
        g.addColorStop(0, 'rgb(255 214 110 / 1)');
        g.addColorStop(0.3, 'rgb(255 110 30 / .7)');
        g.addColorStop(1, 'rgb(255 60 10 / 0)');
        pen.fillStyle = g;
        pen.fillRect(crater - 220, top - 10, 440, 240);
        pen.lineCap = 'round';
        for (const [dx, long] of [
          [-34, 210],
          [6, 330],
          [44, 180],
        ] as const) {
          for (const [width, tone] of [
            [13, 'rgb(255 80 20 / .55)'],
            [5, 'rgb(255 205 90 / .95)'],
          ] as const) {
            pen.strokeStyle = tone;
            pen.lineWidth = width;
            pen.beginPath();
            pen.moveTo(crater + dx * 0.3, top);
            pen.bezierCurveTo(
              crater + dx,
              top + long * 0.3,
              crater + dx * 0.6,
              top + long * 0.6,
              crater + dx * 2.1,
              top + long,
            );
            pen.stroke();
          }
        }
      }
      pen.restore();
      brush(pen, W, H, rng, 420, 0.07, 90);
      // The lit edge of the paper.
      pen.strokeStyle = css(lighter(layer.color, 0.55), 0.5);
      pen.lineWidth = 2;
      pen.beginPath();
      for (let x = -8; x <= W + 8; x += 4) pen.lineTo(x, line(x) + 1);
      if (!wooded) pen.stroke();
    },
    true,
  );
}

function skyTexture(look: Look, seed: number): Texture {
  const w = 1024;
  const h = 640;
  return paint(w, h, (pen) => {
    const rng = makeRng(seed);
    pen.fillStyle = fade(pen, 0, h * 0.82, ...look.sky.map((c) => css(c)));
    pen.fillRect(0, 0, w, h);
    const { sun } = look;
    const x = sun.x * w;
    const y = sun.y * h;
    const glow = pen.createRadialGradient(x, y, 0, x, y, 420);
    glow.addColorStop(0, css(sun.color, 0.75));
    glow.addColorStop(0.25, css(sun.color, 0.28));
    glow.addColorStop(1, css(sun.color, 0));
    pen.fillStyle = glow;
    pen.fillRect(0, 0, w, h);
    brush(pen, w, h, rng, 700, 0.045, 160);
    if (look.stars) {
      for (let i = 0; i < 170; i++) {
        pen.fillStyle = css(0xffffff, 0.25 + rng() * 0.7);
        pen.beginPath();
        pen.arc(rng() * w, rng() ** 1.5 * h * 0.7, 0.5 + rng() * 1.1, 0, 7);
        pen.fill();
      }
    }
  });
}

function sunTexture(look: Look): Texture {
  return paint(256, 256, (pen) => {
    pen.shadowColor = css(look.sun.color, 0.9);
    pen.shadowBlur = 40;
    pen.fillStyle = css(look.sun.color);
    pen.beginPath();
    pen.arc(128, 128, 84, 0, 7);
    pen.fill();
    pen.shadowBlur = 0;
    pen.globalCompositeOperation = 'source-atop';
    if (look.stars) {
      for (const [x, y, r] of [
        [104, 108, 17],
        [150, 142, 24],
        [118, 166, 11],
      ] as const) {
        pen.fillStyle = css(0xa9b8d8, 0.5);
        pen.beginPath();
        pen.arc(x, y, r, 0, 7);
        pen.fill();
      }
    }
  });
}

function cloudTexture(seed: number): Texture {
  return paint(420, 170, (pen) => {
    const rng = makeRng(seed);
    const lobes = Array.from({ length: 9 }, (_, i) => {
      const t = i / 8;
      return { x: 60 + t * 300, r: 22 + Math.sin(t * Math.PI) * 34 + rng() * 14 };
    });
    for (const [lift, tone] of [
      [0, css(0xd8d4dc)],
      [-9, css(0xf2eef0)],
      [-20, css(0xffffff)],
    ] as const) {
      pen.save();
      pen.shadowColor = 'rgb(60 50 80 / .22)';
      pen.shadowBlur = 8;
      pen.fillStyle = tone;
      pen.beginPath();
      for (const { x, r } of lobes) {
        const shrunk = r * (1 + lift / 70);
        pen.moveTo(x + shrunk, 124 + lift - r * 0.3);
        pen.arc(x, 124 + lift - r * 0.3, shrunk, 0, 7);
      }
      pen.fill();
      pen.restore();
    }
    brush(pen, 420, 170, rng, 60, 0.06, 50);
    pen.globalCompositeOperation = 'destination-out';
    pen.fillStyle = fade(pen, 118, 158, 'rgb(0 0 0 / 0)', 'rgb(0 0 0 / 1)');
    pen.fillRect(0, 118, 420, 60);
  });
}

/** Sky, sun, clouds and the painted distance. Nothing here takes part in the simulation. */
export class Backdrop {
  readonly root = new Container();
  private readonly sky: Sprite;
  private readonly sun: Sprite;
  private readonly plume: Sprite[] = [];
  private readonly clouds: {
    sprite: Sprite;
    at: number;
    y: number;
    depth: number;
    size: number;
  }[] = [];
  private readonly layers: { sprite: TilingSprite; depth: number }[] = [];
  private readonly textures: Texture[] = [];

  constructor(
    private readonly look: Look,
    private readonly wind: number,
    seed: number,
  ) {
    const keep = (t: Texture): Texture => {
      this.textures.push(t);
      return t;
    };
    this.sky = new Sprite(keep(skyTexture(look, seed)));
    this.sun = new Sprite(keep(sunTexture(look)));
    this.sun.anchor.set(0.5);
    this.root.addChild(this.sky, this.sun);
    const rng = makeRng(seed + 5);
    const shapes = [0, 1, 2].map((i) => keep(cloudTexture(seed + 20 + i)));
    for (let i = 0; i < look.cloud.count; i++) {
      const sprite = new Sprite(shapes[i % 3]!);
      sprite.anchor.set(0.5);
      sprite.tint = look.cloud.color;
      sprite.alpha = look.cloud.alpha * (0.7 + rng() * 0.3);
      const at = (i + rng() * 0.7) / look.cloud.count;
      const size = 0.5 + rng() * 0.75;
      this.clouds.push({ sprite, at, y: 0.05 + rng() * 0.33, depth: 0.02 + rng() * 0.05, size });
      this.root.addChild(sprite);
    }
    const haze = look.sky.at(-1)!;
    look.layers.forEach((layer, i) => {
      const texture = keep(layerTexture(layer, haze, seed + 40 + i * 7, look.stars));
      const sprite = new TilingSprite({ texture, width: 10, height: H });
      this.layers.push({ sprite, depth: layer.depth });
      this.root.addChild(sprite);
      if (layer.shape === 'cone') {
        const smoke = keep(spot(0.2));
        for (let k = 0; k < 14; k++) {
          const puff = new Sprite(smoke);
          puff.anchor.set(0.5);
          this.plume.push(puff);
          this.root.addChildAt(puff, this.root.getChildIndex(sprite));
        }
      }
    });
  }

  /** `ground` is where the ground under the middle of the view lies on the screen. */
  update(view: View, ground: number, w: number, h: number, time: number): void {
    const unit = Math.max(h / 720, w / 1600);
    this.sky.width = w;
    this.sky.height = h;
    const { sun } = this.look;
    this.sun.position.set(w * sun.x, h * sun.y);
    this.sun.scale.set((sun.r * unit) / 84);

    const breeze = this.wind === 0 ? 1.2 : this.wind;
    for (const c of this.clouds) {
      const span = w + 460 * c.size * unit;
      const drift = c.at * span + (time * breeze * 1.6 - view.x * 6 * c.depth) * unit;
      c.sprite.x = (((drift % span) + span) % span) - 230 * c.size * unit;
      c.sprite.y = h * c.y;
      c.sprite.scale.set(c.size * unit);
    }

    const zoom = Math.log2(view.scale / 12);
    for (const { sprite, depth } of this.layers) {
      const scale = unit * 2 ** (zoom * depth * 0.45);
      // Distant sheets stay near the middle of the screen, near ones stick to the ground.
      const horizon = h * 0.76 + (ground - h * 0.76) * (0.12 + depth * 0.6);
      sprite.tileScale.set(scale);
      sprite.width = w;
      // Skip the first rows: they would blend with the bottom ones, which meet them in the tiling.
      const skip = 2 * scale;
      sprite.height = Math.max(1, H * scale - skip * 2);
      sprite.y = horizon - BASE * scale + skip;
      sprite.tilePosition.y = -skip;
      sprite.tilePosition.x = w / 2 - (view.x * 9 * depth + 760) * scale;
    }

    const cone = this.layers[0]!.sprite;
    this.plume.forEach((puff, i) => {
      const f = (time * 0.035 + i / this.plume.length) % 1;
      const scale = cone.tileScale.x;
      puff.x = cone.tilePosition.x + (0.42 * W + f * f * this.wind * 40) * scale;
      puff.y = cone.y + (BASE - 0.98 * 0.95 * (BASE - 20) - f * 230) * scale;
      puff.scale.set((1.6 + f * 6) * scale);
      puff.tint = mix(0xff9a40, 0x2a1a22, Math.min(1, f * 4));
      puff.alpha = 0.7 * (1 - f) * Math.min(1, f * 12);
    });
  }

  /** The paper that shows below the last layer, if anything does. */
  get floor(): number {
    return this.look.layers.at(-1)!.color;
  }

  destroy(): void {
    this.root.destroy({ children: true });
    for (const t of this.textures) t.destroy(true);
  }
}
