import { Texture } from 'pixi.js';
import { makeRng } from '../sim/rng';

/** Everything on screen is painted here in code, on small canvases that become textures. */
export type Pen = CanvasRenderingContext2D;
export type Rng = () => number;

export function paint(w: number, h: number, draw: (pen: Pen) => void, repeat = false): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w);
  canvas.height = Math.ceil(h);
  draw(canvas.getContext('2d')!);
  const texture = Texture.from(canvas, true);
  if (repeat) texture.source.addressMode = 'repeat';
  return texture;
}

export const css = (color: number, alpha = 1): string =>
  `rgb(${color >> 16} ${(color >> 8) & 255} ${color & 255} / ${alpha})`;

export function mix(a: number, b: number, t: number): number {
  const part = (shift: number): number => {
    const from = (a >> shift) & 255;
    return Math.round(from + (((b >> shift) & 255) - from) * t) << shift;
  };
  return part(16) | part(8) | part(0);
}

export const lighter = (color: number, t: number): number => mix(color, 0xfff4dc, t);
export const darker = (color: number, t: number): number => mix(color, 0x1a1420, t);

export function fade(pen: Pen, y0: number, y1: number, ...stops: string[]): CanvasGradient {
  const g = pen.createLinearGradient(0, y0, 0, y1);
  stops.forEach((s, i) => g.addColorStop(i / Math.max(1, stops.length - 1), s));
  return g;
}

/** Short soft strokes over whatever is already painted, like a dry brush. */
export function brush(
  pen: Pen,
  w: number,
  h: number,
  rng: Rng,
  count: number,
  strength: number,
  length = 60,
): void {
  pen.save();
  pen.globalCompositeOperation = 'source-atop';
  pen.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const long = length * (0.3 + rng());
    pen.strokeStyle =
      rng() < 0.5 ? css(0xffffff, strength * rng()) : css(0x1a1018, strength * rng());
    pen.lineWidth = 1 + rng() * 3;
    pen.beginPath();
    pen.moveTo(x, y);
    pen.quadraticCurveTo(x + long / 2, y + (rng() - 0.5) * 6, x + long, y + (rng() - 0.5) * 4);
    pen.stroke();
  }
  pen.restore();
}

/** Fibers and flecks, laid over the whole picture to tie it together. */
export function paperGrain(): Texture {
  const size = 256;
  return paint(
    size,
    size,
    (pen) => {
      const rng = makeRng(7);
      const image = pen.createImageData(size, size);
      for (let i = 0; i < image.data.length; i += 4) {
        const v = 226 + rng() * 29;
        image.data.set([v, v, v * 0.985, 255], i);
      }
      pen.putImageData(image, 0, 0);
      for (let i = 0; i < 130; i++) {
        const x = 20 + rng() * (size - 40);
        const y = 20 + rng() * (size - 40);
        pen.strokeStyle = rng() < 0.5 ? css(0xffffff, 0.5) : css(0x6a5a48, 0.12);
        pen.lineWidth = 0.7;
        pen.beginPath();
        pen.moveTo(x, y);
        pen.quadraticCurveTo(x + rng() * 12, y + rng() * 12, x + rng() * 24 - 12, y + rng() * 18);
        pen.stroke();
      }
    },
    true,
  );
}

/** A soft round spot: dust, glow, mist and embers are all made of these. */
export function spot(core = 0.1): Texture {
  return paint(64, 64, (pen) => {
    const g = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, css(0xffffff, 1));
    g.addColorStop(core, css(0xffffff, 0.85));
    g.addColorStop(0.55, css(0xffffff, 0.28));
    g.addColorStop(1, css(0xffffff, 0));
    pen.fillStyle = g;
    pen.fillRect(0, 0, 64, 64);
  });
}

/** Dust with a torn edge, so clouds of it do not look like bubbles. */
export function dustCloud(seed: number): Texture {
  return paint(96, 96, (pen) => {
    const rng = makeRng(seed);
    for (let i = 0; i < 16; i++) {
      const a = rng() * 7;
      const d = rng() * 24;
      const r = 10 + rng() * 14;
      const x = 48 + Math.cos(a) * d;
      const y = 48 + Math.sin(a) * d;
      const g = pen.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, css(0xffffff, 0.34));
      g.addColorStop(0.7, css(0xffffff, 0.16));
      g.addColorStop(1, css(0xffffff, 0));
      pen.fillStyle = g;
      pen.fillRect(0, 0, 96, 96);
    }
  });
}

// Timber -------------------------------------------------------------------------------------------

/** A baulk of timber from left to right, with grain, knots, a lit edge and iron straps. */
export function drawBeam(
  pen: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  color: number,
  rng: Rng,
  straps: readonly number[] = [],
): void {
  pen.save();
  pen.translate(x, y);
  pen.beginPath();
  pen.roundRect(0, 0, w, h, h * 0.14);
  pen.fillStyle = fade(
    pen,
    0,
    h,
    css(lighter(color, 0.28)),
    css(color),
    css(darker(color, 0.2)),
    css(darker(color, 0.5)),
  );
  pen.fill();
  pen.clip();
  for (let i = 0; i < 4 + h / 3; i++) {
    const at = rng() * h;
    pen.strokeStyle = css(darker(color, 0.6), 0.18 + rng() * 0.3);
    pen.lineWidth = 0.6 + rng() * 1.3;
    pen.beginPath();
    pen.moveTo(0, at);
    pen.bezierCurveTo(
      w / 3,
      at + (rng() - 0.5) * h * 0.3,
      (w * 2) / 3,
      at + (rng() - 0.5) * h * 0.3,
      w,
      at,
    );
    pen.stroke();
  }
  for (let i = 0; i < w / 190; i++) {
    const kx = rng() * w;
    pen.strokeStyle = css(darker(color, 0.65), 0.5);
    for (const r of [0.08, 0.17]) {
      pen.beginPath();
      pen.ellipse(kx, h * (0.35 + rng() * 0.3), h * r * 2, h * r, 0, 0, 7);
      pen.stroke();
    }
  }
  pen.restore();
  pen.strokeStyle = css(darker(color, 0.75), 0.75);
  pen.lineWidth = Math.max(1, h * 0.05);
  pen.beginPath();
  pen.roundRect(x, y, w, h, h * 0.14);
  pen.stroke();
  for (const f of straps) drawStrap(pen, x + w * f - h * 0.22, y - h * 0.07, h * 0.44, h * 1.14);
}

export function drawStrap(pen: Pen, x: number, y: number, w: number, h: number): void {
  pen.fillStyle = fade(pen, y, y + h, '#7b7d84', '#44464e', '#1f2026');
  pen.beginPath();
  pen.roundRect(x, y, w, h, 2);
  pen.fill();
  const upright = h > w;
  for (const f of [0.2, 0.8]) {
    const bx = upright ? x + w / 2 : x + w * f;
    const by = upright ? y + h * f : y + h / 2;
    const r = Math.min(w, h) * 0.17;
    pen.fillStyle = '#15161a';
    pen.beginPath();
    pen.arc(bx, by + r * 0.3, r * 1.25, 0, 7);
    pen.fill();
    pen.fillStyle = '#a3a6ae';
    pen.beginPath();
    pen.arc(bx, by, r, 0, 7);
    pen.fill();
  }
}

/** A beam between two points. */
export function drawBeamBetween(
  pen: Pen,
  a: readonly [number, number],
  b: readonly [number, number],
  thick: number,
  color: number,
  rng: Rng,
  straps: readonly number[] = [],
): void {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  pen.save();
  pen.translate(a[0], a[1]);
  pen.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]));
  drawBeam(pen, -thick / 2, -thick / 2, long + thick, thick, color, rng, straps);
  pen.restore();
}

// Stone --------------------------------------------------------------------------------------------

export function boulder(seed: number): Texture {
  return paint(128, 128, (pen) => {
    const rng = makeRng(seed);
    const edge = Array.from({ length: 11 }, (_, i) => {
      const a = (i / 11) * Math.PI * 2;
      const r = 55 + rng() * 7;
      return [64 + Math.cos(a) * r, 64 + Math.sin(a) * r] as const;
    });
    pen.beginPath();
    edge.forEach(([x, y], i) => {
      const [nx, ny] = edge[(i + 1) % edge.length]!;
      if (i === 0) pen.moveTo((x + nx) / 2, (y + ny) / 2);
      const [mx, my] = edge[(i + 2) % edge.length]!;
      pen.quadraticCurveTo(nx, ny, (nx + mx) / 2, (ny + my) / 2);
    });
    pen.closePath();
    const g = pen.createRadialGradient(44, 40, 8, 64, 64, 66);
    g.addColorStop(0, '#c9c2b4');
    g.addColorStop(0.55, '#88817a');
    g.addColorStop(1, '#3f3b40');
    pen.fillStyle = g;
    pen.fill();
    pen.save();
    pen.clip();
    for (let i = 0; i < 46; i++) {
      pen.fillStyle = rng() < 0.5 ? css(0xffffff, 0.12) : css(0x201a20, 0.16);
      pen.beginPath();
      pen.ellipse(rng() * 128, rng() * 128, 2 + rng() * 9, 1 + rng() * 5, rng() * 3, 0, 7);
      pen.fill();
    }
    pen.restore();
    pen.lineWidth = 5;
    pen.strokeStyle = '#2a2224';
    pen.stroke();
  });
}

export type Face = 'timber' | 'rubble' | 'dressed' | 'iron';

/** Texture pixels per meter of wall. */
export const WALL_RES = 44;

export function drawBlock(
  pen: Pen,
  w: number,
  h: number,
  material: Face,
  color: number,
  seed: number,
  moss: number,
): void {
  const rng = makeRng(seed);
  if (material === 'timber' || material === 'iron') {
    const planks = Math.max(1, Math.round(h / (material === 'iron' ? 20 : 26)));
    for (let i = 0; i < planks; i++) {
      drawBeam(pen, 0.5, (h * i) / planks + 0.5, w - 1, h / planks - 1, 0x80573a, rng);
    }
    if (material === 'iron') {
      drawStrap(pen, 0, h * 0.14, w, h * 0.2);
      drawStrap(pen, 0, h * 0.66, w, h * 0.2);
    }
    return;
  }
  pen.fillStyle = css(darker(color, 0.5));
  pen.fillRect(0, 0, w, h);
  const stone = (x: number, y: number, sw: number, sh: number): void => {
    const base = mix(color, rng() < 0.5 ? 0xd9b98c : 0x7d8391, rng() * 0.3);
    pen.fillStyle = fade(
      pen,
      y,
      y + sh,
      css(lighter(base, 0.3)),
      css(base),
      css(darker(base, 0.24)),
    );
    pen.beginPath();
    pen.roundRect(x, y, sw, sh, Math.min(sw, sh) * (material === 'rubble' ? 0.3 : 0.1));
    pen.fill();
    pen.save();
    pen.clip();
    for (let i = 0; i < (sw * sh) / 90; i++) {
      pen.fillStyle = rng() < 0.45 ? css(0xffffff, 0.13) : css(0x2a2028, 0.13);
      pen.beginPath();
      pen.ellipse(x + rng() * sw, y + rng() * sh, 1 + rng() * 6, 0.6 + rng() * 2, 0, 0, 7);
      pen.fill();
    }
    pen.restore();
    pen.strokeStyle = css(0xfff4dc, 0.35);
    pen.lineWidth = 1;
    pen.beginPath();
    pen.moveTo(x + 3, y + 1);
    pen.lineTo(x + sw - 3, y + 1);
    pen.stroke();
  };
  if (material === 'dressed') {
    stone(1.5, 1.5, w - 3, h - 3);
  } else {
    const rows = 2;
    for (let r = 0; r < rows; r++) {
      let x = 1;
      while (x < w - 2) {
        let sw = 18 + rng() * 26;
        if (w - x - sw < 14) sw = w - x - 1;
        stone(x, 1 + (r * h) / rows, sw - 2, h / rows - 2);
        x += sw;
      }
    }
  }
  if (moss > 0) {
    for (let i = 0; i < moss * w * 0.5; i++) {
      const mx = rng() * w;
      const my = h - Math.abs(rng() - rng()) * h * 0.9;
      pen.fillStyle = css(mix(0x4c6b34, 0x8ea14d, rng()), 0.5 + rng() * 0.3);
      pen.beginPath();
      pen.ellipse(mx, my, 2 + rng() * 6, 1 + rng() * 3, 0, 0, 7);
      pen.fill();
    }
  }
}

/** Cracks for a block, worse at each of four stages. Stretched to fit the block. */
export function cracks(stage: number, seed: number): Texture {
  return paint(96, 72, (pen) => {
    const rng = makeRng(seed);
    const cx = 48 + (rng() - 0.5) * 26;
    const cy = 36 + (rng() - 0.5) * 18;
    pen.lineJoin = 'round';
    for (let i = 0; i < 2 + stage * 2; i++) {
      const a = (i / (2 + stage * 2)) * Math.PI * 2 + rng() * 0.7;
      const points: [number, number][] = [[cx, cy]];
      for (let k = 1; k <= 5; k++) {
        const r = k * (3 + stage * 3);
        const bend = a + (rng() - 0.5) * 0.7;
        points.push([cx + Math.cos(bend) * r * 1.25, cy + Math.sin(bend) * r]);
      }
      for (const [color, width, shift] of [
        [css(0xfff2dc, 0.45), 1.2, 1.4],
        [css(0x1b1216, 0.8), 0.7 + stage * 0.4, 0],
      ] as const) {
        pen.strokeStyle = color;
        pen.beginPath();
        points.forEach(([x, y]) => {
          pen.lineWidth = width;
          pen.lineTo(x + shift, y + shift);
        });
        pen.stroke();
      }
    }
  });
}

/** An arched window with a lamp behind it. */
export function litWindow(): Texture {
  return paint(40, 60, (pen) => {
    const arch = (inset: number): void => {
      pen.beginPath();
      pen.moveTo(inset, 58 - inset);
      pen.lineTo(inset, 22);
      pen.arc(20, 22, 20 - inset, Math.PI, 0);
      pen.lineTo(40 - inset, 58 - inset);
      pen.closePath();
    };
    arch(2);
    pen.fillStyle = '#4a4048';
    pen.fill();
    arch(8);
    const g = pen.createRadialGradient(20, 38, 2, 20, 34, 28);
    g.addColorStop(0, '#fff3b8');
    g.addColorStop(0.45, '#ffc14f');
    g.addColorStop(1, '#a34a18');
    pen.fillStyle = g;
    pen.fill();
    pen.strokeStyle = '#3a2a24';
    pen.lineWidth = 2.5;
    pen.beginPath();
    pen.moveTo(20, 9);
    pen.lineTo(20, 50);
    pen.moveTo(8, 32);
    pen.lineTo(32, 32);
    pen.stroke();
  });
}
