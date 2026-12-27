import { FEEL } from './feel';

/**
 * Maps real time to simulation time for one shot. Slow while the machine swings, then easing up to
 * full speed after the release. It is a pure function of time stamps: how often it is read, and
 * therefore the frame rate, cannot change the answer.
 */
export class ShotClock {
  private releaseReal = Infinity;

  /** Real times are in milliseconds, simulation times in seconds. */
  constructor(
    private readonly start: number,
    private readonly scale: number,
  ) {}

  simTime(real: number): number {
    const swing = Math.max(0, Math.min(real, this.releaseReal) - this.start) / 1000;
    if (real <= this.releaseReal) return swing * this.scale;
    const after = (real - this.releaseReal) / 1000;
    const ease = FEEL.easeToFullSpeed;
    const u = Math.min(after / ease, 1);
    // Integral of scale + (1 − scale)·smoothstep(u), then full speed.
    const eased = ease * (this.scale * u + (1 - this.scale) * (u ** 3 - u ** 4 / 2));
    return swing * this.scale + eased + Math.max(0, after - ease);
  }

  releaseAt(real: number): void {
    this.releaseReal = real;
  }

  /** The real moment at which an unreleased swing reaches a simulation time. */
  realTimeOf(sim: number): number {
    return this.start + (sim / this.scale) * 1000;
  }
}

/** Real time with the paused stretches cut out. */
export class PausableTime {
  private lost = 0;
  private pausedAt: number | null = null;
  private hold: { from: number; length: number } | null = null;

  get paused(): boolean {
    return this.pausedAt !== null;
  }

  read(stamp: number): number {
    const time = (this.pausedAt === null ? stamp : Math.min(stamp, this.pausedAt)) - this.lost;
    if (!this.hold || time <= this.hold.from) return time;
    return Math.max(this.hold.from, time - this.hold.length);
  }

  /** Stand still for a moment, starting at a time that `read` gave. This is the hit-stop. */
  freeze(from: number, length: number): void {
    if (this.hold) this.lost += this.hold.length;
    this.hold = { from, length };
  }

  pause(stamp: number): void {
    this.pausedAt ??= stamp;
  }

  resume(stamp: number): void {
    if (this.pausedAt === null) return;
    this.lost += Math.max(0, stamp - this.pausedAt);
    this.pausedAt = null;
  }
}
