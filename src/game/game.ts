import type { Level } from '../levels/schema';
import { type Flight, type Path, simulateFlight, simulateTumble } from '../sim/flight';
import { MACHINES, type MachineId, type MachineSpec } from '../sim/machines';
import { Recoil, Swing, type Release, type SwingState, poseOf, startState } from '../sim/trebuchet';
import type { Vec } from '../sim/vec';
import { type HitWindow, findHitWindow } from '../sim/window';
import type { World } from '../sim/world';
import { PausableTime, ShotClock } from './clock';
import { FEEL } from './feel';
import { type State, StateMachine } from './state';

export type Outcome = 'hit' | 'short' | 'long' | 'backward' | 'groundRoll';

export interface ShotResult {
  readonly number: number;
  readonly machine: MachineId;
  readonly stone: number;
  readonly outcome: Outcome;
  readonly release: Release;
  /** True if the player never opened the sling. */
  readonly automatic: boolean;
  /** First contact, meters from the axle. */
  readonly distance: number;
  /** Highest point above the pad, m. */
  readonly peak: number;
  /** Meters short of the near face, or past the far one. Zero for a hit. */
  readonly missedBy: number;
  /** Height of the hit above the castle's base, m. */
  readonly hitHeight: number;
  readonly path: Path;
}

interface Shot {
  readonly swing: Swing;
  readonly clock: ShotClock;
  release?: Release;
  automatic: boolean;
  recoil?: Recoil;
  flight?: Flight;
  tumble?: Path;
}

/** What the renderer needs for one frame. */
export interface Frame {
  readonly state: State;
  readonly machine: MachineSpec;
  readonly stoneMass: number;
  readonly swing: SwingState;
  /** Null until the sling opens; then where the stone is. */
  readonly freeStone: Vec | null;
  /** Simulation seconds since the trigger. */
  readonly simTime: number;
  /** Speed of the slung stone, m/s, for the whoosh. Zero once it has gone. */
  readonly swingSpeed: number;
  /** Where the slung stone has just been, oldest first. */
  readonly swingTrail: readonly Vec[];
  /** The arc flown so far this shot. */
  readonly arc: readonly Vec[];
}

/** How far back the sling's motion trail reaches, simulation seconds. */
const TRAIL_TIME = 0.22;
const TRAIL_POINTS = 24;

export class Game {
  private readonly machine = new StateMachine();
  private readonly time = new PausableTime();
  private spec: MachineSpec;
  private stone: number;
  private shot: Shot | null = null;
  private readySince = -Infinity;
  private resultSince = -Infinity;
  private impactSince = -Infinity;
  private windowCache: { key: string; window: HitWindow | null } | null = null;
  readonly results: ShotResult[] = [];
  readonly world: World;

  constructor(readonly level: Level) {
    const { castle } = level;
    this.world = {
      terrain: level.terrain,
      wind: level.wind,
      boxes: [{ x: castle.x, y: castle.y, w: castle.w, h: castle.h }],
    };
    this.spec = MACHINES[level.machines[0]!];
    this.stone = level.defaultStone;
  }

  get state(): State {
    return this.machine.current;
  }

  get paused(): boolean {
    return this.time.paused;
  }

  get loadout(): { machine: MachineSpec; stone: number } {
    return { machine: this.spec, stone: this.stone };
  }

  begin(): void {
    this.machine.to('levelIntro');
  }

  finishIntro(): void {
    this.machine.to('loadout');
  }

  confirmLoadout(stamp: number): void {
    this.machine.to('ready');
    this.readySince = this.time.read(stamp);
  }

  chooseStone(mass: number): boolean {
    if (this.state !== 'loadout' && this.state !== 'ready') return false;
    if (!this.spec.stones.includes(mass)) return false;
    this.stone = mass;
    this.shot = null;
    return true;
  }

  pause(stamp: number): void {
    this.time.pause(stamp);
  }

  resume(stamp: number): void {
    this.time.resume(stamp);
  }

  /** The player's one control. `stamp` is the input event's own time stamp, in milliseconds. */
  press(stamp: number): void {
    if (this.paused) return;
    const now = this.time.read(stamp);
    const guard = FEEL.pressGuard * 1000;
    if (this.state === 'ready' && now - this.readySince >= guard) {
      this.shot = {
        swing: new Swing(this.spec, this.stone),
        clock: new ShotClock(now, this.level.timeScale),
        automatic: false,
      };
      this.machine.to('swinging');
    } else if (this.state === 'swinging') {
      const { swing, clock } = this.shot!;
      // A press that comes after the sling has already opened by itself is too late to count.
      const late = clock.simTime(now) >= swing.autoReleaseTime;
      this.open(late ? clock.realTimeOf(swing.autoReleaseTime) : now, late);
    } else if (this.state === 'shotResult' && now - this.resultSince >= guard) {
      this.shot = null;
      this.readySince = now;
      this.machine.to('ready');
    }
  }

  private open(now: number, automatic: boolean): void {
    const shot = this.shot!;
    shot.release = shot.swing.release(shot.clock.simTime(now));
    shot.automatic = automatic;
    shot.clock.releaseAt(now);
    shot.recoil = new Recoil(this.spec, shot.release.state);
    const { position, velocity } = shot.release;
    shot.flight = simulateFlight(position, velocity, this.stone, this.world);
    shot.tumble = simulateTumble(shot.flight.impact, this.stone, this.world);
    this.machine.to('inFlight');
  }

  /** Move the game along to a moment in real time and describe what is there. */
  frame(stamp: number): Frame {
    const now = this.time.read(stamp);
    const shot = this.shot;
    if (shot && this.state === 'swinging') {
      const end = shot.clock.realTimeOf(shot.swing.autoReleaseTime);
      if (now >= end) this.open(end, true);
    }
    if (shot?.release && shot.flight && shot.tumble) {
      const sinceRelease = shot.clock.simTime(now) - shot.release.time;
      if (this.state === 'inFlight' && sinceRelease >= shot.flight.impact.time) {
        this.machine.to('impact');
        this.impactSince = now;
      }
      if (this.state === 'impact') {
        const watched = (now - this.impactSince) / 1000;
        const settled = Math.max(FEEL.minImpactTime, shot.tumble.duration);
        if (watched >= Math.min(settled, FEEL.maxImpactTime)) {
          this.results.push(this.describe(shot as Required<Shot>));
          this.machine.to('shotResult');
          this.resultSince = now;
        }
      }
    }
    return this.snapshot(now);
  }

  private snapshot(now: number): Frame {
    const base = { state: this.state, machine: this.spec, stoneMass: this.stone };
    const shot = this.shot;
    const still = { freeStone: null, swingSpeed: 0, swingTrail: [], arc: [] };
    if (!shot) return { ...base, ...still, swing: startState(this.spec), simTime: 0 };
    const simTime = shot.clock.simTime(now);
    if (!shot.release || !shot.recoil || !shot.flight || !shot.tumble) {
      const swingTrail = Array.from({ length: TRAIL_POINTS + 1 }, (_, i) => {
        const t = simTime - TRAIL_TIME * (1 - i / TRAIL_POINTS);
        return poseOf(this.spec, shot.swing.at(t)).stone;
      });
      const { state: swing, speed } = shot.swing.release(simTime);
      return { ...base, ...still, swing, simTime, swingSpeed: speed, swingTrail };
    }
    const since = simTime - shot.release.time;
    const { impact, path } = shot.flight;
    return {
      ...base,
      swing: shot.recoil.at(since),
      freeStone: since < impact.time ? path.at(since) : shot.tumble.at(since - impact.time),
      simTime,
      swingSpeed: 0,
      swingTrail: [],
      arc: path.upTo(since),
    };
  }

  private describe(shot: Required<Shot>): ShotResult {
    const { castle } = this.level;
    const { impact, apex, path } = shot.flight;
    const x = impact.position.x;
    let outcome: Outcome;
    if (impact.surface === 'castle') outcome = 'hit';
    else if (shot.release.beforeLiftOff) outcome = 'groundRoll';
    else if (x < 0) outcome = 'backward';
    else outcome = x < castle.x ? 'short' : 'long';
    const missedBy =
      outcome === 'hit' ? 0 : outcome === 'long' ? x - (castle.x + castle.w) : castle.x - x;
    return {
      number: this.results.length + 1,
      machine: this.spec.id,
      stone: shot.swing.stoneMass,
      outcome,
      release: shot.release,
      automatic: shot.automatic,
      distance: x,
      peak: apex,
      missedBy,
      hitHeight: outcome === 'hit' ? impact.position.y - castle.y : 0,
      path,
    };
  }

  /** The flight in progress or just finished, for sounds and effects. */
  get impact(): Flight['impact'] | null {
    return this.shot?.flight?.impact ?? null;
  }

  /** The stretch of the stone's swing where a release would hit, for the level 1 glow. */
  goodStretch(): Vec[] {
    const window = this.goodWindow;
    if (!window) return [];
    const swing = new Swing(this.spec, this.stone);
    return Array.from({ length: 17 }, (_, i) => {
      const t = window.from + ((window.to - window.from) * i) / 16;
      return poseOf(this.spec, swing.at(t)).stone;
    });
  }

  /** The swing now loaded or under way, and the release times that would hit. */
  get goodWindow(): HitWindow | null {
    const key = `${this.spec.id}/${this.stone}`;
    if (this.windowCache?.key !== key) {
      const swing = new Swing(this.spec, this.stone);
      this.windowCache = { key, window: findHitWindow(swing, this.world) };
    }
    return this.windowCache.window;
  }
}
