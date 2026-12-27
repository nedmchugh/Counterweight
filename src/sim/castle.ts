import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import type { Segment } from './collide';
import { G } from './constants';
import type { Impact } from './flight';
import { stoneRadius } from './machines';
import { MASONRY, MATERIALS, type Material, blowOf, damageFrom } from './masonry';
import { makeRng } from './rng';
import type { Vec } from './vec';
import { terrainSegments } from './world';

/** Must finish once before any castle is built. */
export async function initRubble(): Promise<void> {
  await RAPIER.init();
}

export interface BlockPlan {
  /** Centre, m. */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly material: Material;
}

export type CastleStyle = 'twin' | 'keep' | 'stair' | 'citadel';

export interface CastlePlan {
  /** Near face, base height, width and height, m. */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly style?: CastleStyle;
  /** Multiplies the toughness of every block. 1 if left out. */
  readonly strength?: number;
}

const COURSE = 1.4;
const BLOCK = 2;

interface Part {
  /** Share of the castle's width, and of its height. */
  readonly share: number;
  readonly tall: number;
  readonly material: Material;
  readonly gate?: boolean;
}

/** Each castle is a row of towers (dressed stone) and curtain walls (rubble), left to right. */
const STYLES: Readonly<Record<CastleStyle, readonly Part[]>> = {
  twin: [
    { share: 0.25, tall: 1, material: 'dressed' },
    { share: 0.5, tall: 0.7, material: 'rubble', gate: true },
    { share: 0.25, tall: 1, material: 'dressed' },
  ],
  keep: [
    { share: 0.27, tall: 0.55, material: 'rubble' },
    { share: 0.46, tall: 1, material: 'dressed', gate: true },
    { share: 0.27, tall: 0.55, material: 'rubble' },
  ],
  stair: [
    { share: 0.3, tall: 0.5, material: 'rubble' },
    { share: 0.4, tall: 0.75, material: 'rubble', gate: true },
    { share: 0.3, tall: 1, material: 'dressed' },
  ],
  citadel: [
    { share: 0.2, tall: 0.75, material: 'dressed' },
    { share: 0.15, tall: 0.5, material: 'rubble' },
    { share: 0.3, tall: 1, material: 'dressed', gate: true },
    { share: 0.15, tall: 0.5, material: 'rubble' },
    { share: 0.2, tall: 0.75, material: 'dressed' },
  ],
};

export function planCastle({ x, y, w, h, style = 'twin' }: CastlePlan): BlockPlan[] {
  const plan: BlockPlan[] = [];
  const put = (left: number, bottom: number, bw: number, bh: number, material: Material): void => {
    plan.push({ x: x + left + bw / 2, y: y + bottom + bh / 2, w: bw, h: bh, material });
  };
  const courses = Math.max(3, Math.round(h / COURSE));
  const course = h / courses;
  const gateCourses = 2;

  // Alternate courses start with a half block, so the joints are staggered.
  const row = (left: number, right: number, i: number, material: Material): void => {
    let at = left;
    if (i % 2 === 1 && right - left > BLOCK / 2) {
      put(at, i * course, BLOCK / 2, course, material);
      at += BLOCK / 2;
    }
    while (right - at > 1e-6) {
      const bw = Math.min(BLOCK, right - at);
      put(at, i * course, bw, course, material);
      at += bw;
    }
  };

  let from = 0;
  let sum = 0;
  const parts = STYLES[style].map((part) => {
    sum += part.share;
    const left = from;
    from = Math.round(sum * w);
    return { ...part, left, right: from, rows: Math.round((courses - 1) * part.tall) };
  });
  parts.forEach(({ left, right, rows, material, gate }, n) => {
    const gateLeft = (left + right) / 2 - 1.5;
    for (let i = 0; i < rows; i++) {
      if (gate && i < gateCourses) {
        row(left, gateLeft, i, material);
        put(gateLeft, i * course, 3, course, 'iron');
        row(gateLeft + 3, right, i, material);
      } else if (gate && i === gateCourses) {
        // One long lintel carries the wall over the gate.
        const a = Math.max(left, gateLeft - 1);
        const b = Math.min(right, gateLeft + 4);
        row(left, a, i, material);
        put(a, i * course, b - a, course, 'dressed');
        row(b, right, i, material);
      } else {
        row(left, right, i, material);
      }
    }
    // Timber hoardings along the top, set in a little where a taller neighbour stands.
    const a = left + ((parts[n - 1]?.rows ?? 0) > rows ? 0.8 : 0);
    const b = right - ((parts[n + 1]?.rows ?? 0) > rows ? 0.8 : 0);
    const gaps = Math.floor((b - a) / 2.4);
    for (let k = 0; k <= gaps; k++) {
      const at = gaps === 0 ? (b - a - 1.2) / 2 : ((b - a - 1.2) * k) / gaps;
      put(a + at, rows * course, 1.2, course * 0.9, 'timber');
    }
  });
  return plan;
}

interface Place {
  x: number;
  y: number;
  angle: number;
}

interface Block {
  /** Built directly on the ground. */
  readonly grounded: boolean;
  readonly plan: BlockPlan;
  readonly body: RAPIER.RigidBody;
  home: Place;
  /** 1 is untouched, 0 is gone. */
  health: number;
  speed: Vec;
  before: Place;
}

interface Bond {
  readonly a: Block;
  readonly b: Block;
  readonly joint: RAPIER.ImpulseJoint;
  readonly onA: Vec;
  readonly onB: Vec;
  readonly strength: number;
}

/** Two blocks built touching. The link outlives its mortar: a loose block can still carry another. */
interface Link {
  readonly a: Block;
  readonly b: Block;
  /** Set when one was laid on top of the other. */
  readonly lower: Block | null;
}

interface Chunk {
  readonly body: RAPIER.RigidBody;
  readonly w: number;
  readonly h: number;
  readonly material: Material;
  age: number;
  before: Place;
}

export interface BlockView extends Place {
  /** Where it was built. The same object every time, so it also tells blocks apart. */
  readonly plan: BlockPlan;
  readonly w: number;
  readonly h: number;
  readonly material: Material;
  /** 0 untouched to 1 destroyed. */
  readonly damage: number;
}

export interface ChunkView extends Place {
  readonly w: number;
  readonly h: number;
  readonly material: Material;
  /** 1 when fresh, fading to 0. */
  readonly fade: number;
}

const SOLID = 0x0001;
const CHUNK = 0x0002;
const groups = (member: number, filter: number): number => ((member << 16) | filter) >>> 0;

const between = (a: Place, b: Place, t: number): Place => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  angle: a.angle + (b.angle - a.angle) * t,
});

const worldPoint = (p: Place, v: Vec): Vec => {
  const c = Math.cos(p.angle);
  const s = Math.sin(p.angle);
  return { x: p.x + c * v.x - s * v.y, y: p.y + s * v.x + c * v.y };
};

export class Castle {
  private readonly physics = new RAPIER.World({ x: 0, y: -G });
  private readonly random: () => number;
  private blocks: Block[] = [];
  private bonds: Bond[] = [];
  private links: Link[] = [];
  private chunks: Chunk[] = [];
  private stone: { body: RAPIER.RigidBody; before: Place } | null = null;
  private stillFor = 0;
  private steps = 0;
  private active = false;
  private readonly strength: number;
  private readonly fullArea: number;

  constructor(
    readonly plan: CastlePlan,
    terrain: readonly Vec[],
    seed: number,
  ) {
    this.random = makeRng(seed);
    this.strength = plan.strength ?? 1;
    this.physics.timestep = MASONRY.dt;
    for (const { a, b } of terrainSegments(terrain)) {
      // Solid ground, not a thin line, so nothing can be squeezed through it.
      const ax = Math.max(a.x, plan.x - 250);
      const bx = Math.min(b.x, plan.x + 250);
      if (bx <= ax) continue;
      const hull = RAPIER.ColliderDesc.convexHull(
        new Float32Array([
          ax - plan.x,
          a.y - plan.y,
          bx - plan.x,
          b.y - plan.y,
          bx - plan.x,
          b.y - plan.y - 40,
          ax - plan.x,
          a.y - plan.y - 40,
        ]),
      );
      if (hull)
        this.physics.createCollider(
          hull
            .setFriction(MASONRY.footing)
            .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Max),
        );
    }
    for (const p of planCastle(plan)) this.addBlock(p);
    this.layMortar();
    for (let i = 0; i < 60; i++) this.physics.step();
    for (const b of this.blocks) {
      b.home = this.placeOf(b.body);
      b.before = b.home;
    }
    this.fullArea = this.standingArea();
    this.freeze();
  }

  /**
   * Rapier works in 32-bit numbers, too coarse for joints hundreds of meters out. So it sees every
   * castle standing at its own origin, and only this class knows the difference.
   */
  private placeOf(body: RAPIER.RigidBody): Place {
    const { x, y } = body.translation();
    return { x: x + this.plan.x, y: y + this.plan.y, angle: body.rotation() };
  }

  private local(p: Vec): Vec {
    return { x: p.x - this.plan.x, y: p.y - this.plan.y };
  }

  private addBlock(plan: BlockPlan): void {
    const body = this.physics.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(plan.x - this.plan.x, plan.y - this.plan.y)
        .setLinearDamping(0.05)
        .setAngularDamping(0.2),
    );
    this.physics.createCollider(
      RAPIER.ColliderDesc.cuboid(plan.w / 2, plan.h / 2)
        .setDensity(MATERIALS[plan.material].density)
        .setFriction(MASONRY.friction)
        .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min)
        .setRestitution(0.02)
        .setCollisionGroups(groups(SOLID, SOLID | CHUNK)),
      body,
    );
    const home = this.placeOf(body);
    const grounded = plan.y - plan.h / 2 < this.plan.y + 0.01;
    this.blocks.push({
      grounded,
      plan,
      body,
      home,
      before: home,
      health: 1,
      speed: { x: 0, y: 0 },
    });
  }

  private layMortar(): void {
    const touch = 0.02;
    for (let i = 0; i < this.blocks.length; i++) {
      for (let j = i + 1; j < this.blocks.length; j++) {
        const a = this.blocks[i]!;
        const b = this.blocks[j]!;
        const p = a.plan;
        const q = b.plan;
        const left = Math.max(p.x - p.w / 2, q.x - q.w / 2);
        const right = Math.min(p.x + p.w / 2, q.x + q.w / 2);
        const low = Math.max(p.y - p.h / 2, q.y - q.h / 2);
        const high = Math.min(p.y + p.h / 2, q.y + q.h / 2);
        // Neighbours share a side: they overlap along one axis and just meet along the other.
        const beside = Math.abs(right - left) < touch && high - low > 0.3;
        const above = Math.abs(high - low) < touch && right - left > 0.3;
        if (!beside && !above) continue;
        this.links.push({ a, b, lower: beside ? null : p.y < q.y ? a : b });
        const x = (left + right) / 2;
        const y = (low + high) / 2;
        const onA = { x: x - p.x, y: y - p.y };
        const onB = { x: x - q.x, y: y - q.y };
        const joint = this.physics.createImpulseJoint(
          RAPIER.JointData.fixed(onA, 0, onB, 0),
          a.body,
          b.body,
          true,
        );
        // Mortar already holds these two apart. Contact as well makes the solver fight itself, and a
        // castle at rest can shake itself to pieces.
        joint.setContactsEnabled(false);
        const strength = Math.min(MATERIALS[p.material].mortar, MATERIALS[q.material].mortar);
        this.bonds.push({ a, b, joint, onA, onB, strength });
      }
    }
  }

  /** Is anything still moving after the last strike? */
  get collapsing(): boolean {
    return this.active;
  }

  /** Seconds simulated since the last strike. */
  get elapsed(): number {
    return this.steps * MASONRY.dt;
  }

  /** The stone arrives. Everything after this is up to `step`. */
  strike(impact: Impact, mass: number): void {
    const { velocity: v, normal: n, position: at } = impact;
    const speed = Math.hypot(v.x, v.y);
    const into = Math.min(0, v.x * n.x + v.y * n.y);
    const direct = into * into;
    const full = 0.5 * mass * (direct + MASONRY.glanceShare * (speed * speed - direct));
    const energy = blowOf(full) / this.strength;
    const reach = MASONRY.blastReach * Math.cbrt(energy) + stoneRadius(mass);
    const aim = { x: v.x / (speed || 1), y: v.y / (speed || 1) };

    this.active = true;
    this.steps = 0;
    this.stillFor = 0;
    this.stone = this.throwStone(at, v, mass);

    const force = new Map<Block, number>();
    for (const b of this.blocks) {
      b.body.wakeUp();
      const p = this.placeOf(b.body);
      const c = Math.cos(p.angle);
      const s = Math.sin(p.angle);
      const lx = c * (at.x - p.x) + s * (at.y - p.y);
      const ly = -s * (at.x - p.x) + c * (at.y - p.y);
      const gap = Math.hypot(
        Math.max(Math.abs(lx) - b.plan.w / 2, 0),
        Math.max(Math.abs(ly) - b.plan.h / 2, 0),
      );
      const share = Math.max(0, 1 - gap / reach) ** 2;
      if (share > 0) force.set(b, share);
    }
    // The same easing as for energy, so a huge stone does not blow the castle over the horizon.
    const momentum =
      Math.sqrt(2 * mass * energy) * Math.sqrt(MASONRY.fullMass / Math.max(mass, MASONRY.fullMass));
    const total = [...force.values()].reduce((sum, f) => sum + f, 0);
    const crack = MASONRY.crackReach * Math.cbrt(energy);
    this.breakBonds((bond) => {
      const p = worldPoint(this.placeOf(bond.a.body), bond.onA);
      const reachHere = crack / bond.strength;
      // What stood on the broken part comes loose too, so a low hit can bring down a whole tower.
      const drop = p.y > at.y ? 0 : at.y - p.y;
      return Math.hypot(p.x - at.x, drop) < reachHere;
    });
    for (const [b, share] of force) {
      const push = (MASONRY.shove * momentum * share) / total;
      const p = this.placeOf(b.body);
      const away = Math.hypot(p.x - at.x, p.y - at.y) || 1;
      // Onward with the stone and outward from the blow. Never down: the blocks below would hold.
      const dx = aim.x + (p.x - at.x) / away;
      const dy = Math.max(aim.y + (p.y - at.y) / away, 0) + MASONRY.lift;
      const d = Math.hypot(dx, dy);
      b.body.applyImpulseAtPoint(
        { x: (dx / d) * push, y: (dy / d) * push },
        this.local({ x: p.x, y: p.y + b.plan.h * 0.15 }),
        true,
      );
      const { x, y } = b.body.linvel();
      b.speed = { x, y };
      this.hurt(b, energy * share);
    }
    this.sweep();
  }

  private throwStone(at: Vec, v: Vec, mass: number): { body: RAPIER.RigidBody; before: Place } {
    const r = stoneRadius(mass);
    const body = this.physics.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(at.x - this.plan.x, at.y - this.plan.y)
        .setLinvel(v.x * MASONRY.stoneKeeps, v.y * MASONRY.stoneKeeps)
        .setAngularDamping(1.5)
        .setCcdEnabled(true),
    );
    this.physics.createCollider(
      RAPIER.ColliderDesc.ball(r)
        .setMass(mass)
        .setFriction(0.6)
        .setRestitution(0.15)
        .setCollisionGroups(groups(SOLID, SOLID)),
      body,
    );
    return { body, before: this.placeOf(body) };
  }

  private hurt(b: Block, energy: number): void {
    b.health = Math.max(0, b.health - damageFrom(energy, b.plan.material));
  }

  private breakBonds(broken: (bond: Bond) => boolean): void {
    this.bonds = this.bonds.filter((bond) => {
      if (!broken(bond)) return true;
      this.physics.removeImpulseJoint(bond.joint, true);
      return false;
    });
  }

  /** Clear away blocks that have been destroyed, leaving chunks where they stood. */
  private sweep(): void {
    const weak = 1 - MASONRY.looseAt;
    this.breakBonds((bond) => bond.a.health <= weak || bond.b.health <= weak);
    const dead = this.blocks.filter((b) => b.health <= 0);
    if (dead.length === 0) return;
    this.blocks = this.blocks.filter((b) => b.health > 0);
    for (const b of dead) {
      this.shatter(b);
      this.physics.removeRigidBody(b.body);
    }
    // Whatever rested on a lost block must notice.
    for (const b of this.blocks) b.body.wakeUp();
  }

  /**
   * Physics joints are far stiffer than real mortar and would hold a tower out over thin air. So
   * find how far each block hangs out past solid support, and let go of those too far out.
   */
  private dropOverhangs(): void {
    const standing = this.blocks.filter((b) => this.stands(b));
    const reach = new Map(standing.map((b) => [b, b.grounded ? 0 : Infinity]));
    const under = new Map<Block, Block[]>(standing.map((b) => [b, []]));
    const held = new Map<Block, { by: Block; cost: number }[]>(standing.map((b) => [b, []]));
    for (const { a, b, lower } of this.links) {
      if (!reach.has(a) || !reach.has(b)) continue;
      if (lower) under.get(lower === a ? b : a)!.push(lower);
    }
    for (const { a, b } of this.bonds) {
      if (!reach.has(a) || !reach.has(b)) continue;
      const beside = Math.abs(a.plan.y - b.plan.y) < 0.1;
      // Hanging beside or below a neighbour needs mortar, and costs the length of the block hung.
      if (beside || a.plan.y < b.plan.y)
        held.get(a)!.push({ by: b, cost: beside ? a.plan.w : a.plan.h });
      if (beside || b.plan.y < a.plan.y)
        held.get(b)!.push({ by: a, cost: beside ? b.plan.w : b.plan.h });
    }
    const resting = (b: Block): number => {
      let left = Infinity;
      let right = Infinity;
      let best = Infinity;
      for (const l of under.get(b)!) {
        const at = reach.get(l)!;
        const off = l.plan.x - b.plan.x;
        // Squarely over one block is as good as that block. Off its edge is a further step out.
        const square = Math.abs(off) < l.plan.w / 2 - 0.1;
        best = Math.min(best, square ? at : at + Math.abs(off));
        if (off <= 0) left = Math.min(left, at);
        if (off >= 0) right = Math.min(right, at);
      }
      // Bridging two blocks is as good as the worse of them.
      return Math.min(best, Math.max(left, right));
    };
    for (let changed = true; changed;) {
      changed = false;
      for (const b of standing) {
        let next = Math.min(reach.get(b)!, resting(b));
        for (const { by, cost } of held.get(b)!) next = Math.min(next, reach.get(by)! + cost);
        if (next < reach.get(b)! - 1e-9) {
          reach.set(b, next);
          changed = true;
        }
      }
    }
    const falls = (b: Block): boolean => (reach.get(b) ?? Infinity) > MASONRY.overhang;
    this.breakBonds((bond) => falls(bond.a) || falls(bond.b));
    for (const b of standing) if (falls(b)) b.body.collider(0).setFriction(MASONRY.slipping);
  }

  private shatter(b: Block): void {
    const at = this.placeOf(b.body);
    const v = b.body.linvel();
    const w = b.plan.w / 2;
    const h = b.plan.h / 2;
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ] as const) {
      const size = 0.55 + this.random() * 0.35;
      const p = worldPoint(at, { x: (sx * w) / 2, y: (sy * h) / 2 });
      const body = this.physics.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(p.x - this.plan.x, p.y - this.plan.y)
          .setRotation(at.angle)
          .setLinvel(v.x + sx * this.random() * 3, v.y + this.random() * 4)
          .setAngvel((this.random() - 0.5) * 12),
      );
      this.physics.createCollider(
        RAPIER.ColliderDesc.cuboid((w * size) / 2, (h * size) / 2)
          .setDensity(10)
          .setFriction(0.8)
          .setCollisionGroups(groups(CHUNK, SOLID)),
        body,
      );
      this.chunks.push({
        body,
        w: w * size,
        h: h * size,
        material: b.plan.material,
        age: 0,
        before: this.placeOf(body),
      });
    }
  }

  /** One fixed step of falling masonry. Does nothing once all is still. */
  step(): void {
    if (!this.active) return;
    this.steps++;
    for (const b of this.blocks) b.before = this.placeOf(b.body);
    for (const c of this.chunks) c.before = this.placeOf(c.body);
    if (this.stone) this.stone.before = this.placeOf(this.stone.body);
    this.physics.step();

    let fastest = this.stone ? Math.hypot(...speedOf(this.stone.body)) * 0.2 : 0;
    for (const b of this.blocks) {
      const [vx, vy] = speedOf(b.body);
      const change = Math.hypot(vx - b.speed.x, vy - b.speed.y) - MASONRY.knockIgnore;
      if (change > 0)
        this.hurt(b, (0.5 * b.body.mass() * change * change * MASONRY.knockShare) / this.strength);
      b.speed = { x: vx, y: vy };
      fastest = Math.max(fastest, Math.hypot(vx, vy));
    }
    this.breakBonds((bond) => {
      const a = this.placeOf(bond.a.body);
      const b = this.placeOf(bond.b.body);
      const p = worldPoint(a, bond.onA);
      const q = worldPoint(b, bond.onB);
      return (
        Math.hypot(p.x - q.x, p.y - q.y) > MASONRY.mortarStretch ||
        Math.abs(a.angle - b.angle) > MASONRY.mortarTwist
      );
    });
    this.sweep();
    if (this.steps % MASONRY.supportEvery === 1) this.dropOverhangs();
    this.chunks = this.chunks.filter((c) => {
      c.age += MASONRY.dt;
      if (c.age < MASONRY.chunkLife) return true;
      this.physics.removeRigidBody(c.body);
      return false;
    });

    this.stillFor = fastest < MASONRY.stillSpeed ? this.stillFor + 1 : 0;
    const quiet = this.stillFor >= MASONRY.stillSteps && this.chunks.length === 0;
    if (quiet || this.elapsed >= MASONRY.maxCollapse) this.freeze();
  }

  private freeze(): void {
    this.active = false;
    for (const b of this.blocks) {
      b.body.setLinvel({ x: 0, y: 0 }, false);
      b.body.setAngvel(0, false);
      b.body.collider(0).setFriction(MASONRY.friction);
      b.body.sleep();
      b.speed = { x: 0, y: 0 };
      b.before = this.placeOf(b.body);
    }
    for (const c of this.chunks) this.physics.removeRigidBody(c.body);
    this.chunks = [];
    if (this.stone) this.stone.before = this.placeOf(this.stone.body);
  }

  /** Take the spent stone away before the next shot. */
  clearStone(): void {
    if (this.stone) this.physics.removeRigidBody(this.stone.body);
    this.stone = null;
  }

  private stands(b: Block): boolean {
    const p = this.placeOf(b.body);
    return (
      Math.hypot(p.x - b.home.x, p.y - b.home.y) < MASONRY.standingShift &&
      Math.abs(p.angle - b.home.angle) < MASONRY.standingTilt
    );
  }

  /** Face of the wall still in its place, m². */
  private standingArea(): number {
    return this.blocks
      .filter((b) => this.stands(b))
      .reduce((sum, { plan }) => sum + plan.w * plan.h, 0);
  }

  /** Share of the wall still standing where it was built, 1 to 0. */
  get integrity(): number {
    return this.standingArea() / this.fullArea;
  }

  /** Every side of every block, for the stone to hit. */
  walls(): Segment[] {
    return this.blocks.flatMap((b) => {
      const p = this.placeOf(b.body);
      const w = b.plan.w / 2;
      const h = b.plan.h / 2;
      const c = [
        worldPoint(p, { x: -w, y: -h }),
        worldPoint(p, { x: -w, y: h }),
        worldPoint(p, { x: w, y: h }),
        worldPoint(p, { x: w, y: -h }),
      ];
      return c.map((a, i) => ({ a, b: c[(i + 1) % 4]! }));
    });
  }

  /** `t` runs from the last step's start, 0, to its end, 1. */
  blockViews(t = 1): BlockView[] {
    return this.blocks.map((b) => ({
      ...between(b.before, this.placeOf(b.body), t),
      plan: b.plan,
      w: b.plan.w,
      h: b.plan.h,
      material: b.plan.material,
      damage: 1 - b.health,
    }));
  }

  chunkViews(t = 1): ChunkView[] {
    return this.chunks.map((c) => ({
      ...between(c.before, this.placeOf(c.body), t),
      w: c.w,
      h: c.h,
      material: c.material,
      fade: 1 - c.age / MASONRY.chunkLife,
    }));
  }

  stoneAt(t = 1): Vec | null {
    return this.stone ? between(this.stone.before, this.placeOf(this.stone.body), t) : null;
  }

  /** Release the memory held outside JavaScript. The castle is unusable afterwards. */
  free(): void {
    this.physics.free();
  }

  /** For tests: wake everything without touching it, or knock one block out. */
  disturb(remove?: (plan: BlockPlan) => boolean): void {
    this.active = true;
    this.steps = 0;
    this.stillFor = 0;
    for (const b of this.blocks) {
      if (remove?.(b.plan)) b.health = 0;
      b.body.wakeUp();
    }
    this.sweep();
  }
}

function speedOf(body: RAPIER.RigidBody): [number, number] {
  const { x, y } = body.linvel();
  return [x, y];
}
