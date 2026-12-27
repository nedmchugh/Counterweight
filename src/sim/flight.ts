import { type Segment, sweepCircle } from './collide';
import { AIR_DENSITY, DRAG_COEFFICIENT, G, SWING_DT, TUMBLE } from './constants';
import { stoneRadius } from './machines';
import { type Vec, lerpVec } from './vec';
import { type World, boxSegments, groundHeight, terrainSegments } from './world';

export interface FlightOptions {
  readonly drag?: boolean;
  readonly dt?: number;
}

export type Surface = 'ground' | 'castle';

export interface Impact {
  readonly surface: Surface;
  /** Seconds after release. */
  readonly time: number;
  readonly position: Vec;
  readonly velocity: Vec;
  readonly normal: Vec;
}

interface Body {
  p: Vec;
  v: Vec;
}

function stepBody(b: Body, wind: number, k: number, h: number): Body {
  const acc = (v: Vec): Vec => {
    const rx = v.x - wind;
    const s = Math.hypot(rx, v.y);
    return { x: -k * s * rx, y: -G - k * s * v.y };
  };
  const add = (v: Vec, a: Vec, t: number): Vec => ({ x: v.x + a.x * t, y: v.y + a.y * t });
  const a1 = acc(b.v);
  const v2 = add(b.v, a1, h / 2);
  const a2 = acc(v2);
  const v3 = add(b.v, a2, h / 2);
  const a3 = acc(v3);
  const v4 = add(b.v, a3, h);
  const a4 = acc(v4);
  return {
    p: {
      x: b.p.x + (h / 6) * (b.v.x + 2 * v2.x + 2 * v3.x + v4.x),
      y: b.p.y + (h / 6) * (b.v.y + 2 * v2.y + 2 * v3.y + v4.y),
    },
    v: {
      x: b.v.x + (h / 6) * (a1.x + 2 * a2.x + 2 * a3.x + a4.x),
      y: b.v.y + (h / 6) * (a1.y + 2 * a2.y + 2 * a3.y + a4.y),
    },
  };
}

interface Contact {
  t: number;
  normal: Vec;
  surface: Surface;
}

/** The stone's centre rides on the terrain line, as it does in the trough; walls use its radius. */
class Obstacles {
  private readonly ground: Segment[];
  private readonly walls: Segment[];

  constructor(
    world: World,
    private readonly radius: number,
  ) {
    this.ground = terrainSegments(world.terrain);
    this.walls = world.boxes.flatMap(boxSegments);
  }

  first(p: Vec, q: Vec): Contact | null {
    let best: Contact | null = null;
    const test = (segments: Segment[], radius: number, surface: Surface): void => {
      for (const s of segments) {
        const hit = sweepCircle(p, q, radius, s);
        if (hit && (!best || hit.t < best.t)) best = { ...hit, surface };
      }
    };
    test(this.ground, 0, 'ground');
    test(this.walls, this.radius, 'castle');
    return best;
  }
}

/** A sampled motion that can be read at any time, interpolating between fixed steps. */
export class Path {
  constructor(
    readonly points: readonly Vec[],
    readonly duration: number,
    private readonly dt: number,
  ) {}

  /** The path travelled so far, ending at the present position. */
  upTo(time: number): Vec[] {
    if (time <= 0) return [];
    return [...this.points.slice(0, Math.floor(time / this.dt) + 1), this.at(time)];
  }

  at(time: number): Vec {
    const last = this.points.length - 1;
    const f = Math.min(Math.max(time, 0), this.duration) / this.dt;
    const i = Math.min(Math.floor(f), last);
    if (i >= last) return this.points[last]!;
    // The final sample falls part-way through a step, at the moment of contact.
    const span = i === last - 1 ? Math.max(this.duration / this.dt - i, 1e-9) : 1;
    return lerpVec(this.points[i]!, this.points[i + 1]!, Math.min((f - i) / span, 1));
  }
}

export interface Flight {
  readonly path: Path;
  readonly impact: Impact;
  readonly apex: number;
}

const MAX_FLIGHT = 120;

/** From release to first contact. */
export function simulateFlight(
  position: Vec,
  velocity: Vec,
  mass: number,
  world: World,
  options: FlightOptions = {},
): Flight {
  const dt = options.dt ?? SWING_DT;
  const radius = stoneRadius(mass);
  const k =
    options.drag === false
      ? 0
      : (0.5 * AIR_DENSITY * DRAG_COEFFICIENT * Math.PI * radius * radius) / mass;
  const obstacles = new Obstacles(world, radius);
  // Rounding can leave a stone from the trough a hair underground, where a sweep would miss it.
  const start = {
    x: position.x,
    y: Math.max(position.y, groundHeight(world.terrain, position.x) + 1e-9),
  };
  const points: Vec[] = [start];
  let body: Body = { p: start, v: velocity };
  let apex = position.y;
  for (let i = 0; i < MAX_FLIGHT / dt; i++) {
    const next = stepBody(body, world.wind, k, dt);
    const hit = obstacles.first(body.p, next.p);
    if (hit) {
      const at = lerpVec(body.p, next.p, hit.t);
      points.push(at);
      const time = (i + hit.t) * dt;
      return {
        path: new Path(points, time, dt),
        apex: Math.max(apex, at.y),
        impact: {
          surface: hit.surface,
          time,
          position: at,
          velocity: lerpVec(body.v, next.v, hit.t),
          normal: hit.normal,
        },
      };
    }
    body = next;
    apex = Math.max(apex, body.p.y);
    points.push(body.p);
  }
  throw new Error('The stone never came down');
}

/** After first contact: bounce, roll and stop. */
export function simulateTumble(impact: Impact, mass: number, world: World): Path {
  const dt = SWING_DT;
  const radius = stoneRadius(mass);
  const obstacles = new Obstacles(world, radius);
  const points: Vec[] = [impact.position];
  const bounce = (v: Vec, n: Vec, surface: Surface): Vec => {
    const vn = v.x * n.x + v.y * n.y;
    const e = surface === 'castle' ? TUMBLE.wallRestitution : TUMBLE.restitution;
    const k = TUMBLE.tangentialKeep;
    return {
      x: (v.x - vn * n.x) * k - e * vn * n.x,
      y: (v.y - vn * n.y) * k - e * vn * n.y,
    };
  };
  const nudge = (p: Vec, n: Vec): Vec => ({ x: p.x + n.x * 1e-6, y: p.y + n.y * 1e-6 });

  // A stone let go in the trough is already rolling, so it keeps its speed.
  const sliding = Math.abs(impact.velocity.y) < 0.5 && impact.surface === 'ground';
  let v = sliding ? impact.velocity : bounce(impact.velocity, impact.normal, impact.surface);
  let p = nudge(impact.position, impact.normal);
  let rolling = sliding;
  const steps = TUMBLE.maxTime / dt;
  for (let i = 0; i < steps; i++) {
    if (!rolling) {
      const next = stepBody({ p, v }, 0, 0, dt);
      const hit = obstacles.first(p, next.p);
      if (hit) {
        p = nudge(lerpVec(p, next.p, hit.t), hit.normal);
        v = bounce(next.v, hit.normal, hit.surface);
        rolling =
          hit.surface === 'ground' && v.x * hit.normal.x + v.y * hit.normal.y < TUMBLE.rollBelow;
      } else {
        p = next.p;
        v = next.v;
      }
    } else {
      const slope =
        (groundHeight(world.terrain, p.x + 0.05) - groundHeight(world.terrain, p.x - 0.05)) / 0.1;
      const push = v.x - (G * slope * dt) / (1 + slope * slope);
      const grip = TUMBLE.rollingResistance * G * dt;
      const vx = Math.abs(push) <= grip ? 0 : push - Math.sign(push) * grip;
      if (vx === 0) break;
      const x = p.x + vx * dt;
      const q = { x, y: groundHeight(world.terrain, x) + 1e-6 };
      const hit = obstacles.first(p, q);
      if (hit?.surface === 'castle') {
        v = { x: -vx * TUMBLE.wallRestitution, y: 0 };
      } else {
        p = q;
        v = { x: vx, y: 0 };
      }
    }
    points.push(p);
  }
  return new Path(points, (points.length - 1) * dt, dt);
}
