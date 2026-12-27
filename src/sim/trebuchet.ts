import {
  AUTO_RELEASE_PHI,
  AUTO_RELEASE_TIME,
  G,
  RECOIL_ARM_DAMPING,
  RECOIL_REST_TIME,
  RECOIL_WEIGHT_DAMPING,
  SWING_DT,
} from './constants';
import type { MachineSpec } from './machines';
import type { Vec } from './vec';

/** Angles are absolute, counterclockwise from +x. `w*` are the matching angular velocities. */
export interface SwingState {
  readonly theta: number;
  readonly phi: number;
  readonly psi: number;
  readonly wTheta: number;
  readonly wPhi: number;
  readonly wPsi: number;
}

type Mode = 'ground' | 'free' | 'empty';

interface Accelerations {
  readonly theta: number;
  readonly phi: number;
  readonly psi: number;
  /** Upward force of the trough on the stone, N. Zero unless in ground mode. */
  readonly normal: number;
}

/** Gaussian elimination with partial pivoting. `a` is n rows of n+1 columns and is overwritten. */
function solve(a: number[][]): number[] {
  const n = a.length;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(a[r]![col]!) > Math.abs(a[pivot]![col]!)) pivot = r;
    }
    const top = a[pivot]!;
    a[pivot] = a[col]!;
    a[col] = top;
    for (let r = col + 1; r < n; r++) {
      const row = a[r]!;
      const f = row[col]! / top[col]!;
      if (f !== 0) for (let c = col; c <= n; c++) row[c]! -= f * top[c]!;
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    const row = a[r]!;
    let sum = row[n]!;
    for (let c = r + 1; c < n; c++) sum -= row[c]! * x[c]!;
    x[r] = sum / row[r]!;
  }
  return x;
}

function armInertia(s: MachineSpec): { d: number; I: number } {
  const d = (s.L2 - s.L1) / 2;
  return { d, I: (s.ma * (s.L1 + s.L2) ** 2) / 12 + s.ma * d * d };
}

function accelerations(spec: MachineSpec, stone: number, q: SwingState, mode: Mode): Accelerations {
  const { L1, L2, L3, L4, M, ma } = spec;
  const { d, I } = armInertia(spec);
  const { theta, phi, psi, wTheta, wPhi, wPsi } = q;
  const m = mode === 'empty' ? 0 : stone;
  const P = m * L2 * L3;
  const Q = M * L1 * L4;
  const cp = Math.cos(theta - phi);
  const sp = Math.sin(theta - phi);
  const cw = Math.cos(theta - psi);
  const sw = Math.sin(theta - psi);

  const a11 = I + M * L1 * L1 + m * L2 * L2;
  const b1 =
    -P * sp * wPhi * wPhi + Q * sw * wPsi * wPsi - G * Math.cos(theta) * (ma * d + m * L2 - M * L1);
  const b2 = P * sp * wTheta * wTheta - m * G * L3 * Math.cos(phi);
  const b3 = -Q * sw * wTheta * wTheta - M * G * L4 * Math.cos(psi);
  const a33 = M * L4 * L4;

  if (mode === 'empty') {
    // Each joint is damped by a torque proportional to its own relative rate.
    const hinge = RECOIL_WEIGHT_DAMPING * a33 * (wPsi - wTheta);
    const x = solve([
      [a11, -Q * cw, b1 - RECOIL_ARM_DAMPING * a11 * wTheta + hinge],
      [-Q * cw, a33, b3 - hinge],
    ]);
    return { theta: x[0]!, phi: 0, psi: x[1]!, normal: 0 };
  }

  if (mode === 'free') {
    const x = solve([
      [a11, P * cp, -Q * cw, b1],
      [P * cp, m * L3 * L3, 0, b2],
      [-Q * cw, 0, a33, b3],
    ]);
    return { theta: x[0]!, phi: x[1]!, psi: x[2]!, normal: 0 };
  }

  // Ground: H + L2 sinθ + L3 sinφ = 0, differentiated twice, with the normal force as the unknown.
  const jt = L2 * Math.cos(theta);
  const jp = L3 * Math.cos(phi);
  const gamma = L2 * Math.sin(theta) * wTheta * wTheta + L3 * Math.sin(phi) * wPhi * wPhi;
  const x = solve([
    [a11, P * cp, -Q * cw, -jt, b1],
    [P * cp, m * L3 * L3, 0, -jp, b2],
    [-Q * cw, 0, a33, 0, b3],
    [jt, jp, 0, 0, gamma],
  ]);
  return { theta: x[0]!, phi: x[1]!, psi: x[2]!, normal: x[3]! };
}

function advance(q: SwingState, k: SwingState, h: number): SwingState {
  return {
    theta: q.theta + h * k.theta,
    phi: q.phi + h * k.phi,
    psi: q.psi + h * k.psi,
    wTheta: q.wTheta + h * k.wTheta,
    wPhi: q.wPhi + h * k.wPhi,
    wPsi: q.wPsi + h * k.wPsi,
  };
}

function rk4(spec: MachineSpec, stone: number, q: SwingState, h: number, mode: Mode): SwingState {
  const f = (s: SwingState): SwingState => {
    const a = accelerations(spec, stone, s, mode);
    return {
      theta: s.wTheta,
      phi: s.wPhi,
      psi: s.wPsi,
      wTheta: a.theta,
      wPhi: a.phi,
      wPsi: a.psi,
    };
  };
  const k1 = f(q);
  const k2 = f(advance(q, k1, h / 2));
  const k3 = f(advance(q, k2, h / 2));
  const k4 = f(advance(q, k3, h));
  return advance(
    q,
    {
      theta: (k1.theta + 2 * k2.theta + 2 * k3.theta + k4.theta) / 6,
      phi: (k1.phi + 2 * k2.phi + 2 * k3.phi + k4.phi) / 6,
      psi: (k1.psi + 2 * k2.psi + 2 * k3.psi + k4.psi) / 6,
      wTheta: (k1.wTheta + 2 * k2.wTheta + 2 * k3.wTheta + k4.wTheta) / 6,
      wPhi: (k1.wPhi + 2 * k2.wPhi + 2 * k3.wPhi + k4.wPhi) / 6,
      wPsi: (k1.wPsi + 2 * k2.wPsi + 2 * k3.wPsi + k4.wPsi) / 6,
    },
    h,
  );
}

export function startState(spec: MachineSpec): SwingState {
  const theta = Math.PI + Math.asin((0.98 * spec.H) / spec.L2);
  const phi = -Math.asin((spec.H + spec.L2 * Math.sin(theta)) / spec.L3);
  return { theta, phi, psi: -Math.PI / 2, wTheta: 0, wPhi: 0, wPsi: 0 };
}

export interface Pose {
  readonly axle: Vec;
  readonly tip: Vec;
  readonly butt: Vec;
  readonly weight: Vec;
  readonly stone: Vec;
}

export function poseOf(spec: MachineSpec, q: SwingState): Pose {
  const { L1, L2, L3, L4, H } = spec;
  const c = Math.cos(q.theta);
  const s = Math.sin(q.theta);
  const tip = { x: L2 * c, y: H + L2 * s };
  const butt = { x: -L1 * c, y: H - L1 * s };
  return {
    axle: { x: 0, y: H },
    tip,
    butt,
    weight: { x: butt.x + L4 * Math.cos(q.psi), y: butt.y + L4 * Math.sin(q.psi) },
    stone: { x: tip.x + L3 * Math.cos(q.phi), y: tip.y + L3 * Math.sin(q.phi) },
  };
}

export function stoneVelocity(spec: MachineSpec, q: SwingState): Vec {
  return {
    x: -spec.L2 * q.wTheta * Math.sin(q.theta) - spec.L3 * q.wPhi * Math.sin(q.phi),
    y: spec.L2 * q.wTheta * Math.cos(q.theta) + spec.L3 * q.wPhi * Math.cos(q.phi),
  };
}

/** Total mechanical energy, J, measured from ground level. */
export function energyOf(spec: MachineSpec, stone: number, q: SwingState): number {
  const { L1, L4, H, M, ma } = spec;
  const { d, I } = armInertia(spec);
  const p = poseOf(spec, q);
  const v = stoneVelocity(spec, q);
  const wx = L1 * q.wTheta * Math.sin(q.theta) - L4 * q.wPsi * Math.sin(q.psi);
  const wy = -L1 * q.wTheta * Math.cos(q.theta) + L4 * q.wPsi * Math.cos(q.psi);
  const kinetic =
    0.5 * I * q.wTheta ** 2 + 0.5 * stone * (v.x ** 2 + v.y ** 2) + 0.5 * M * (wx ** 2 + wy ** 2);
  const potential = G * (ma * (H + d * Math.sin(q.theta)) + stone * p.stone.y + M * p.weight.y);
  return kinetic + potential;
}

export interface Release {
  /** Simulation seconds since the trigger. */
  readonly time: number;
  readonly state: SwingState;
  readonly position: Vec;
  readonly velocity: Vec;
  readonly speed: number;
  /** Launch direction in degrees above the forward horizontal, −180 to 180. */
  readonly angleDeg: number;
  readonly beforeLiftOff: boolean;
}

/**
 * One whole swing, computed up front as if the sling never opened. A release is then a lookup at an
 * exact time, so the frame rate cannot affect it and a late-arriving key event is not a problem.
 */
export class Swing {
  readonly liftOffTime: number;
  readonly autoReleaseTime: number;
  private readonly states: SwingState[] = [];
  private readonly liftOffStep: number;

  constructor(
    readonly spec: MachineSpec,
    readonly stoneMass: number,
    private readonly dt: number = SWING_DT,
  ) {
    let q = startState(spec);
    let liftOff = -1;
    let struckGround = false;
    this.states.push(q);
    const maxSteps = Math.round(AUTO_RELEASE_TIME / dt);
    for (let i = 0; i < maxSteps && q.phi > AUTO_RELEASE_PHI && !struckGround; i++) {
      if (liftOff < 0 && accelerations(spec, stoneMass, q, 'ground').normal <= 0) liftOff = i;
      q = rk4(spec, stoneMass, q, dt, liftOff < 0 ? 'ground' : 'free');
      this.states.push(q);
      // A stone still in the sling when it comes back to earth ends the swing there and then.
      struckGround = liftOff >= 0 && i > liftOff + 1 && poseOf(spec, q).stone.y < 0;
    }
    this.liftOffStep = liftOff < 0 ? Infinity : liftOff;
    this.liftOffTime = this.liftOffStep * dt;
    const last = this.states.length - 1;
    const before = this.states[last - 1]!;
    let part = 1;
    if (q.phi <= AUTO_RELEASE_PHI) {
      part = (before.phi - AUTO_RELEASE_PHI) / (before.phi - q.phi);
    }
    if (struckGround) {
      const from = poseOf(spec, before).stone.y;
      part = Math.min(part, from / (from - poseOf(spec, q).stone.y));
    }
    this.autoReleaseTime = (last - 1 + part) * dt;
  }

  /** State at any time up to the automatic release: the stored step plus one exact partial step. */
  at(time: number): SwingState {
    const t = Math.min(Math.max(time, 0), this.autoReleaseTime);
    const i = Math.min(Math.floor(t / this.dt), this.states.length - 1);
    const q = this.states[i]!;
    const rest = t - i * this.dt;
    if (rest <= 1e-12) return q;
    return rk4(this.spec, this.stoneMass, q, rest, i < this.liftOffStep ? 'ground' : 'free');
  }

  release(time: number): Release {
    const t = Math.min(Math.max(time, 0), this.autoReleaseTime);
    const state = this.at(t);
    const velocity = stoneVelocity(this.spec, state);
    return {
      time: t,
      state,
      position: poseOf(this.spec, state).stone,
      velocity,
      speed: Math.hypot(velocity.x, velocity.y),
      angleDeg: (Math.atan2(velocity.y, velocity.x) * 180) / Math.PI,
      beforeLiftOff: t < this.liftOffTime,
    };
  }
}

/** The machine after the stone has gone: arm and counterweight only, lightly damped. */
export class Recoil {
  private readonly states: SwingState[];

  constructor(
    private readonly spec: MachineSpec,
    from: SwingState,
  ) {
    this.states = [from];
  }

  at(time: number): SwingState {
    const t = Math.min(Math.max(time, 0), RECOIL_REST_TIME);
    const i = Math.floor(t / SWING_DT);
    while (this.states.length <= i) {
      this.states.push(rk4(this.spec, 0, this.states.at(-1)!, SWING_DT, 'empty'));
    }
    const q = this.states[i]!;
    const rest = t - i * SWING_DT;
    return rest <= 1e-12 ? q : rk4(this.spec, 0, q, rest, 'empty');
  }
}
