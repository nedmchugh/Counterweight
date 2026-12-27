import type { Frame } from '../game/game';
import type { Settings } from '../game/save';
import type { Level, Theme } from '../levels/schema';
import type { Impact } from '../sim/flight';
import type { Material } from '../sim/masonry';
import { AIRS, type Call } from './ambience';

interface Voice {
  readonly filter: BiquadFilterNode;
  readonly gain: GainNode;
}

interface Tone {
  readonly type: OscillatorType;
  readonly from: number;
  readonly to: number;
  readonly length: number;
  readonly level: number;
  readonly delay?: number;
  /** Opens slowly, like a breath, where otherwise it is struck. */
  readonly soft?: boolean;
  readonly cut?: number;
}

/** How each material answers a blow: the body's pitch, the grit's brightness, and any ring. */
const HIT: Readonly<Record<Material | 'ground', { body: number; grit: number; ring: number }>> = {
  timber: { body: 150, grit: 1400, ring: 0 },
  rubble: { body: 62, grit: 900, ring: 0 },
  dressed: { body: 78, grit: 2100, ring: 0 },
  iron: { body: 110, grit: 1800, ring: 640 },
  ground: { body: 46, grit: 260, ring: 0 },
};

/** Every sound is made here, from noise and oscillators. Nothing starts before the first input. */
export class Sound {
  private ctx: AudioContext | null = null;
  private effects!: GainNode;
  private ambience!: GainNode;
  private noise!: AudioBuffer;
  private whoosh!: Voice;
  private strain!: Voice;
  private rumble!: Voice;
  private wind!: Voice;
  private water!: Voice;
  private deep!: Voice;
  private creak!: { osc: OscillatorNode; gain: GainNode };
  private settings: Pick<Settings, 'muted' | 'effects' | 'ambience'> = {
    muted: false,
    effects: 0.8,
    ambience: 0.5,
  };
  private previous: Frame['state'] = 'title';
  private chunks = 0;
  private theme: Theme | null = null;
  private nextCall = 0;
  private nextCreak = 0;

  /** Browsers allow sound only after the player has done something. */
  unlock(): void {
    if (this.ctx) {
      // Leaving the page rejects this, which is nobody's problem.
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => undefined);
      return;
    }
    if (typeof AudioContext === 'undefined') return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    // Many stones may land at once. The compressor keeps that from tearing the speakers.
    const out = new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 6 });
    out.connect(ctx.destination);
    this.effects = new GainNode(ctx, { gain: 0 });
    this.ambience = new GainNode(ctx, { gain: 0 });
    this.effects.connect(out);
    this.ambience.connect(out);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    this.whoosh = this.voice('bandpass', 120, 2.5, this.effects);
    this.strain = this.voice('bandpass', 500, 14, this.effects);
    this.rumble = this.voice('lowpass', 110, 0.8, this.effects);
    this.wind = this.voice('bandpass', 400, 1.6, this.ambience);
    this.water = this.voice('lowpass', 900, 0.4, this.ambience);
    this.deep = this.voice('lowpass', 60, 1, this.ambience);

    const osc = new OscillatorNode(ctx, { type: 'sawtooth', frequency: 40 });
    const body = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 380, Q: 3 });
    const gain = new GainNode(ctx, { gain: 0 });
    osc.connect(body).connect(gain).connect(this.effects);
    osc.start();
    this.creak = { osc, gain };
    this.level();
  }

  /** A steady stream of filtered noise, silent until its gain is raised. */
  private voice(type: BiquadFilterType, frequency: number, Q: number, to: GainNode): Voice {
    const ctx = this.ctx!;
    const source = new AudioBufferSourceNode(ctx, { buffer: this.noise, loop: true });
    const filter = new BiquadFilterNode(ctx, { type, frequency, Q });
    const gain = new GainNode(ctx, { gain: 0 });
    source.connect(filter).connect(gain).connect(to);
    source.start(0, Math.random() * 2);
    return { filter, gain };
  }

  configure(settings: Settings): void {
    this.settings = settings;
    this.level();
  }

  private level(): void {
    if (!this.ctx) return;
    const { muted, effects, ambience } = this.settings;
    const now = this.ctx.currentTime;
    // Squared, because ears judge loudness that way.
    this.effects.gain.setTargetAtTime(muted ? 0 : effects ** 2, now, 0.03);
    this.ambience.gain.setTargetAtTime(muted ? 0 : ambience ** 2, now, 0.05);
  }

  /** `live` is false when a test steps the clock, where events would pile up in no time at all. */
  update(
    frame: Frame,
    game: { impact: Impact | null; paused: boolean; level: Level },
    live: boolean,
  ): void {
    const { ctx } = this;
    if (!ctx || !live) return;
    const now = ctx.currentTime;
    const { impact, paused, level } = game;
    this.surroundings(level, paused, now);

    // Pitch and loudness follow the stone's real speed, so the peak always sounds the same.
    const speed = paused ? 0 : frame.swingSpeed;
    this.whoosh.filter.frequency.setTargetAtTime(120 + speed * 30, now, 0.03);
    this.whoosh.gain.gain.setTargetAtTime(Math.min(speed / 28, 1.2) ** 2 * 1.1, now, 0.03);
    // The rope sings under load.
    this.strain.filter.frequency.setTargetAtTime(420 + speed * 26, now, 0.04);
    this.strain.gain.gain.setTargetAtTime(Math.min(speed / 30, 1) ** 1.5 * 0.7, now, 0.04);
    // Timber complains in fits and starts.
    if (now > this.nextCreak) {
      this.nextCreak = now + 0.05 + Math.random() * 0.16;
      const busy = speed > 0.2 && frame.state === 'swinging';
      const pitch = (30 + speed * 2.4) * (0.8 + Math.random() * 0.5);
      this.creak.osc.frequency.setTargetAtTime(pitch, now, 0.02);
      const loud = busy ? 0.1 + Math.random() * 0.35 : 0;
      this.creak.gain.gain.setTargetAtTime(loud, now, 0.025);
    }

    // Masonry bursting and settling: louder the more of it goes at once.
    const burst = frame.chunks.length - this.chunks;
    this.chunks = frame.chunks.length;
    if (burst > 0)
      this.strike(burst > 6 ? 'rubble' : 'dressed', Math.min(0.15 + burst * 0.03, 0.8));
    const falling = frame.collapsing && !paused ? Math.min(frame.chunks.length / 60, 1) : 0;
    this.rumble.gain.gain.setTargetAtTime(falling * 1.6, now, falling > 0 ? 0.08 : 0.5);

    if (frame.state === this.previous) return;
    this.previous = frame.state;
    if (frame.state === 'swinging') {
      this.tone({ type: 'square', from: 300, to: 70, length: 0.12, level: 0.25, cut: 900 });
      this.burst(1200, 0.08, 0.5);
    }
    if (frame.state === 'inFlight') {
      this.tone({ type: 'triangle', from: 520, to: 130, length: 0.16, level: 0.55 });
      this.burst(2600, 0.12, 0.45);
    }
    if (frame.state === 'impact' && impact) this.land(frame, impact, level);
    if (frame.state === 'levelWon') this.flourish();
    if (frame.state === 'levelLost') {
      this.horn(146.8, 0, 0.6, 0.3);
      this.horn(110, 0.55, 1.3, 0.3);
    }
  }

  private land(frame: Frame, impact: Impact, { water }: Level): void {
    const { velocity: v, position: at } = impact;
    const energy = 0.5 * frame.stoneMass * (v.x * v.x + v.y * v.y);
    const force = Math.min(1, Math.sqrt(energy) / 450);
    if (water && at.x > water.from && at.x < water.to) {
      this.burst(1500, 0.7, 0.4 + force * 0.5);
      this.tone({ type: 'sine', from: 260, to: 60, length: 0.4, level: 0.5 });
      return;
    }
    let material: Material | 'ground' = 'ground';
    if (impact.surface === 'castle') {
      const near = frame.blocks.reduce<{ d: number; m: Material }>(
        (best, b) => {
          const d = Math.hypot(b.plan.x - at.x, b.plan.y - at.y);
          return d < best.d ? { d, m: b.material } : best;
        },
        { d: Infinity, m: 'dressed' },
      );
      material = near.m;
    }
    this.strike(material, 0.35 + force * 0.9);
  }

  private strike(material: Material | 'ground', level: number): void {
    const { body, grit, ring } = HIT[material];
    const length = 0.25 + level * 0.45;
    this.tone({ type: 'triangle', from: body * 2, to: body * 0.6, length, level });
    this.burst(grit * (0.7 + level * 0.6), length * 0.8, level * 0.9);
    if (ring > 0) {
      this.tone({ type: 'sine', from: ring, to: ring * 0.98, length: 0.9, level: level * 0.2 });
      this.tone({
        type: 'sine',
        from: ring * 2.76,
        to: ring * 2.7,
        length: 0.5,
        level: level * 0.1,
      });
    }
  }

  // The landscape ------------------------------------------------------------------------------

  private surroundings(level: Level, paused: boolean, now: number): void {
    const air = AIRS[level.theme];
    if (this.theme !== level.theme) {
      this.theme = level.theme;
      this.nextCall = now + 1.5;
    }
    const gust = 0.6 + 0.25 * Math.sin(now * 0.53) + 0.15 * Math.sin(now * 1.37 + 2);
    const force = Math.abs(level.wind);
    this.wind.filter.frequency.setTargetAtTime(air.wind * (0.75 + gust * 0.5), now, 0.4);
    this.wind.gain.gain.setTargetAtTime((air.breeze * 5 + force * 0.09) * gust * 2, now, 0.4);
    const swell = air.surf ? 0.25 + 0.75 * Math.max(0, Math.sin(now * 0.7)) ** 2 : 1;
    this.water.gain.gain.setTargetAtTime(air.water * swell * 1.6, now, 0.3);
    this.deep.gain.gain.setTargetAtTime(air.rumble * 3 * gust, now, 0.5);
    if (paused || now < this.nextCall) return;
    this.nextCall = now + air.every * (0.4 + Math.random() * 1.2);
    this.call(air.calls[Math.floor(Math.random() * air.calls.length)]!);
  }

  private call(kind: Call): void {
    const to = this.ambience;
    const r = Math.random();
    if (kind === 'bird') {
      const pitch = 2100 + r * 1700;
      const notes = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < notes; i++) {
        const from = pitch * (0.9 + Math.random() * 0.35);
        const bend = from * (Math.random() < 0.5 ? 1.25 : 0.8);
        this.tone(
          { type: 'sine', from, to: bend, length: 0.09, level: 0.13, delay: i * 0.12, soft: true },
          to,
        );
      }
    } else if (kind === 'owl') {
      for (const [delay, length] of [
        [0, 0.22],
        [0.4, 0.5],
      ] as const) {
        this.tone(
          { type: 'sine', from: 390 + r * 40, to: 350, length, level: 0.2, delay, soft: true },
          to,
        );
      }
    } else if (kind === 'gull') {
      for (let i = 0; i < 3; i++) {
        const from = 1250 + r * 250 - i * 60;
        this.tone(
          {
            type: 'sawtooth',
            from,
            to: from * 0.68,
            length: 0.26,
            level: 0.09,
            delay: i * 0.33,
            soft: true,
            cut: 2200,
          },
          to,
        );
      }
    } else if (kind === 'frog') {
      for (let i = 0; i < 2 + r * 3; i++) {
        this.tone(
          {
            type: 'sawtooth',
            from: 105 + r * 70,
            to: 80 + r * 60,
            length: 0.13,
            level: 0.22,
            delay: i * 0.2,
            soft: true,
            cut: 700,
          },
          to,
        );
      }
    } else if (kind === 'cricket') {
      for (let i = 0; i < 7; i++) {
        this.tone(
          {
            type: 'sine',
            from: 4300 + r * 300,
            to: 4300,
            length: 0.035,
            level: 0.06,
            delay: i * 0.06,
            soft: true,
          },
          to,
        );
      }
    } else if (kind === 'drip') {
      this.tone(
        { type: 'sine', from: 700 + r * 500, to: 1500 + r * 500, length: 0.07, level: 0.14 },
        to,
      );
    } else if (kind === 'crackle') {
      this.burst(1500 + r * 2500, 0.03 + r * 0.05, 0.2, to);
    }
  }

  // Building blocks ------------------------------------------------------------------------------

  private flourish(): void {
    // A small brass band, slightly too pleased with itself.
    const notes = [293.7, 370, 440, 587.3];
    notes.forEach((pitch, i) => this.horn(pitch, i * 0.14, i === 3 ? 1.5 : 0.22, 0.26));
    this.horn(440, 0.42, 1.5, 0.18);
    this.horn(370, 0.42, 1.5, 0.18);
    for (const delay of [0, 0.42]) this.burst(180, 0.35, 0.8, this.effects, delay);
  }

  private horn(pitch: number, delay: number, length: number, level: number): void {
    const from = pitch;
    this.tone({
      type: 'sawtooth',
      from,
      to: pitch,
      length,
      level,
      delay,
      soft: true,
      cut: pitch * 4,
    });
    this.tone({
      type: 'square',
      from,
      to: pitch,
      length,
      level: level * 0.4,
      delay,
      soft: true,
      cut: pitch * 3,
    });
  }

  private tone(t: Tone, to: GainNode = this.effects): void {
    const ctx = this.ctx!;
    const start = ctx.currentTime + (t.delay ?? 0);
    const end = start + t.length;
    const osc = new OscillatorNode(ctx, { type: t.type, frequency: t.from });
    osc.frequency.setValueAtTime(t.from, start);
    osc.frequency.exponentialRampToValueAtTime(t.to, end);
    const gain = new GainNode(ctx, { gain: 0 });
    gain.gain.setValueAtTime(t.soft ? 0.0001 : t.level, start);
    if (t.soft)
      gain.gain.exponentialRampToValueAtTime(t.level, start + Math.min(0.04, t.length / 3));
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    if (t.cut) {
      osc.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: t.cut })).connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(to);
    osc.start(start);
    osc.stop(end);
  }

  private burst(pitch: number, length: number, level: number, to = this.effects, delay = 0): void {
    const ctx = this.ctx!;
    const start = ctx.currentTime + delay;
    const source = new AudioBufferSourceNode(ctx, { buffer: this.noise });
    const filter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: pitch });
    filter.frequency.setValueAtTime(pitch, start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, pitch * 0.25), start + length);
    const gain = new GainNode(ctx, { gain: 0 });
    gain.gain.setValueAtTime(level, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    source.connect(filter).connect(gain).connect(to);
    source.start(start, Math.random() * 2);
    source.stop(start + length);
  }
}
