import type { Frame } from '../game/game';
import type { Impact } from '../sim/flight';

/** The least sound that lets a player learn the rhythm by ear. The full mix comes in milestone 6. */
export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private whoosh!: { filter: BiquadFilterNode; gain: GainNode };
  private creak!: { osc: OscillatorNode; gain: GainNode };
  private previous: Frame['state'] = 'title';
  private chunks = 0;
  muted = false;

  /** Browsers allow sound only after the player has done something. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    if (typeof AudioContext === 'undefined') return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = new GainNode(ctx, { gain: this.muted ? 0 : 0.6 });
    this.master.connect(ctx.destination);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const source = new AudioBufferSourceNode(ctx, { buffer: this.noise, loop: true });
    const filter = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 120, Q: 2.5 });
    const gain = new GainNode(ctx, { gain: 0 });
    source.connect(filter).connect(gain).connect(this.master);
    source.start();
    this.whoosh = { filter, gain };

    const osc = new OscillatorNode(ctx, { type: 'sawtooth', frequency: 40 });
    const soft = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 420 });
    const creakGain = new GainNode(ctx, { gain: 0 });
    osc.connect(soft).connect(creakGain).connect(this.master);
    osc.start();
    this.creak = { osc, gain: creakGain };
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : 0.6, this.ctx.currentTime, 0.02);
  }

  update(frame: Frame, impact: Impact | null, paused: boolean): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    // Pitch and loudness follow the stone's real speed, so the peak always sounds the same.
    const speed = paused ? 0 : frame.swingSpeed;
    this.whoosh.filter.frequency.setTargetAtTime(120 + speed * 30, now, 0.03);
    this.whoosh.gain.gain.setTargetAtTime(Math.min(speed / 28, 1.2) ** 2 * 0.9, now, 0.03);
    this.creak.osc.frequency.setTargetAtTime(34 + speed * 2.6, now, 0.05);
    this.creak.gain.gain.setTargetAtTime(speed > 0.2 ? 0.07 : 0, now, 0.05);

    // Masonry bursting: louder the more of it goes at once.
    const burst = frame.chunks.length - this.chunks;
    this.chunks = frame.chunks.length;
    if (burst > 0) this.thump(46 + burst, 0.5, Math.min(0.15 + burst * 0.03, 0.7));

    if (frame.state !== this.previous) {
      if (frame.state === 'swinging') this.thump(90, 0.12, 0.5);
      if (frame.state === 'inFlight') this.thump(240, 0.09, 0.6);
      if (frame.state === 'impact' && impact) {
        const v = Math.hypot(impact.velocity.x, impact.velocity.y);
        const force = Math.min(1, Math.sqrt(0.5 * frame.stoneMass * v * v) / 150);
        const onWall = impact.surface === 'castle';
        this.thump(onWall ? 75 : 50, onWall ? 0.5 : 0.3, 0.3 + force);
      }
      this.previous = frame.state;
    }
  }

  private thump(pitch: number, length: number, level: number): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const body = new OscillatorNode(ctx, { type: 'triangle', frequency: pitch * 1.8 });
    body.frequency.exponentialRampToValueAtTime(pitch * 0.6, now + length);
    const grit = new AudioBufferSourceNode(ctx, { buffer: this.noise });
    const low = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: pitch * 9 });
    const gain = new GainNode(ctx, { gain: level });
    gain.gain.exponentialRampToValueAtTime(0.001, now + length);
    body.connect(gain);
    grit.connect(low).connect(gain);
    gain.connect(this.master);
    body.start(now);
    grit.start(now);
    body.stop(now + length);
    grit.stop(now + length);
  }
}
