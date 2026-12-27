import type { Level } from '../levels/schema';
import { buildCastle, worldOf } from '../levels/solver';
import type { BlockView, Castle, ChunkView } from '../sim/castle';
import {
  type Flight,
  type Impact,
  type Path,
  type Tumble,
  simulateFlight,
  simulateTumble,
} from '../sim/flight';
import { MASONRY } from '../sim/masonry';
import { MACHINES, type MachineId, type MachineSpec } from '../sim/machines';
import { Recoil, Swing, type Release, type SwingState, poseOf, startState } from '../sim/trebuchet';
import type { Vec } from '../sim/vec';
import { type HitWindow, findHitWindow } from '../sim/window';
import { type World, roundTerrain } from '../sim/world';
import { PausableTime, ShotClock } from './clock';
import { FEEL } from './feel';
import { type Score, scoreLevel } from './scoring';
import { type State, StateMachine } from './state';

/** A `skip` touches the ground first and then runs into the wall. */
export type Outcome = 'hit' | 'skip' | 'short' | 'long' | 'backward' | 'groundRoll';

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
  /** Standing share of the wall before and after, 1 to 0. */
  readonly before: number;
  readonly after: number;
  /** Release times that would have hit the wall as it stood. */
  readonly window: HitWindow | null;
}

interface Shot {
  readonly window: HitWindow | null;
  readonly before: number;
  struck: boolean;
  /** Fixed steps of falling masonry already taken. */
  rubbleSteps: number;
  readonly swing: Swing;
  readonly clock: ShotClock;
  release?: Release;
  automatic: boolean;
  recoil?: Recoil;
  flight?: Flight;
  tumble?: Tumble;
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
  readonly blocks: readonly BlockView[];
  readonly chunks: readonly ChunkView[];
  /** True while masonry is still falling. */
  readonly collapsing: boolean;
}

/** The most rubble steps in one frame, so a hitch is caught up gradually and not all at once. */
const MAX_RUBBLE_STEPS = 16;

/** How far back the sling's motion trail reaches, simulation seconds. */
const TRAIL_TIME = 0.22;
const TRAIL_POINTS = 24;

/** When and how the stone reaches the castle, timed from the release, or null if it never does. */
function strikeOf(shot: Shot): Impact | null {
  if (!shot.flight || !shot.tumble) return null;
  const { impact } = shot.flight;
  if (impact.surface === 'castle') return impact;
  const { strike } = shot.tumble;
  return strike && { ...strike, time: impact.time + strike.time };
}

export class Game {
  private machine = new StateMachine();
  private time = new PausableTime();
  private spec: MachineSpec;
  private stone: number;
  private shot: Shot | null = null;
  private readySince = -Infinity;
  private resultSince = -Infinity;
  private impactSince = -Infinity;
  private windowCache: { key: string; window: HitWindow | null } | null = null;
  results: ShotResult[] = [];
  /** Slower swings, chosen by the player. */
  assist = false;
  /** No hit-stop. Set for players who want less motion. */
  calm = false;
  /** How often this level has been started since it was opened. */
  attempts = 1;
  private castle: Castle;
  private world: World;

  constructor(public level: Level) {
    this.castle = buildCastle(level);
    this.world = this.survey();
    this.terrain = roundTerrain(level.terrain);
    [this.spec, this.stone] = this.usualLoadout();
  }

  /** The ground line as simulated and drawn. */
  terrain: readonly Vec[];

  private usualLoadout(): [MachineSpec, number] {
    const { machines, defaultStone } = this.level;
    return [MACHINES[machines[0]!], defaultStone];
  }

  /** Simulation seconds per real second of the swing. */
  get timeScale(): number {
    return this.level.timeScale * (this.assist ? FEEL.assistScale : 1);
  }

  get timingGlow(): boolean {
    return this.level.timingGlow || this.assist;
  }

  /** Leave whatever is going on and open a level at its introduction. */
  load(level: Level): void {
    this.leave();
    this.level = level;
    this.terrain = roundTerrain(level.terrain);
    this.rebuild();
    this.attempts = 1;
    [this.spec, this.stone] = this.usualLoadout();
    this.machine.to('levelIntro');
  }

  /** Back to the title. A fresh start and not a step in the play, so any state will do. */
  leave(): void {
    this.machine = new StateMachine();
    this.time = new PausableTime();
    this.shot = null;
    this.results = [];
  }

  private rebuild(): void {
    this.castle.free();
    this.castle = buildCastle(this.level);
    this.results = [];
    this.shot = null;
    this.world = this.survey();
  }

  /** The world as the next stone will find it. */
  private survey(): World {
    this.windowCache = null;
    return worldOf(this.level, this.castle);
  }

  get integrity(): number {
    return this.castle.integrity;
  }

  get shotsLeft(): number {
    return this.level.shots - this.results.length;
  }

  get score(): Score {
    return scoreLevel(this.level, this.integrity, this.results);
  }

  /** Straight back to the machine, with the castle rebuilt. */
  retry(stamp: number): void {
    const now = this.time.read(stamp);
    if (this.state !== 'levelWon' && this.state !== 'levelLost') return;
    if (now - this.resultSince < FEEL.pressGuard * 1000) return;
    this.machine.to('ready');
    this.attempts++;
    this.rebuild();
    this.reload(now);
  }

  private reload(now: number): void {
    this.shot = null;
    this.castle.clearStone();
    this.world = this.survey();
    this.readySince = now;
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
    this.reload(this.time.read(stamp));
  }

  /** Machines are settled before the first shot; stones may change between shots. */
  chooseMachine(id: MachineId): boolean {
    if (this.state !== 'loadout' || !this.level.machines.includes(id)) return false;
    this.spec = MACHINES[id];
    if (!this.spec.stones.includes(this.stone)) this.stone = this.spec.stones.at(-1)!;
    return true;
  }

  /** From a finished level, back to choosing a machine, with the castle rebuilt. */
  rethink(): void {
    this.machine.to('loadout');
    this.attempts++;
    this.rebuild();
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
        clock: new ShotClock(now, this.timeScale),
        automatic: false,
        window: this.goodWindow,
        before: this.integrity,
        struck: false,
        rubbleSteps: 0,
      };
      this.machine.to('swinging');
    } else if (this.state === 'swinging') {
      const { swing, clock } = this.shot!;
      // A press that comes after the sling has already opened by itself is too late to count.
      const late = clock.simTime(now) >= swing.autoReleaseTime;
      this.open(late ? clock.realTimeOf(swing.autoReleaseTime) : now, late);
    } else if (this.state === 'shotResult' && now - this.resultSince >= guard) {
      this.resultSince = now;
      if (this.score.won) {
        this.machine.to('levelWon');
      } else if (this.shotsLeft < 1) {
        this.machine.to('levelLost');
      } else {
        this.machine.to('ready');
        this.reload(now);
      }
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
      const strike = strikeOf(shot);
      if (strike && this.state === 'impact') this.crumble(shot, strike, sinceRelease, now);
      if (this.state === 'impact') {
        const watched = (now - this.impactSince) / 1000;
        const settled = Math.max(FEEL.minImpactTime, shot.tumble.path.duration);
        const done = strike
          ? shot.struck && !this.castle.collapsing && watched >= FEEL.minImpactTime
          : watched >= Math.min(settled, FEEL.maxImpactTime);
        if (done) {
          this.results.push(this.describe(shot as Required<Shot>));
          this.machine.to('shotResult');
          this.resultSince = now;
        }
      }
    }
    return this.snapshot(now);
  }

  /**
   * Bring the falling masonry up to date. The number of steps already taken, and never the frame
   * rate, decides what happens in each one.
   */
  private crumble(shot: Shot, strike: Impact, sinceRelease: number, now: number): void {
    const since = sinceRelease - strike.time;
    if (since < 0) return;
    if (!shot.struck) {
      this.castle.strike(strike, this.stone);
      shot.struck = true;
      if (!this.calm) {
        const { x, y } = strike.velocity;
        const force = Math.min((this.stone * (x * x + y * y)) / 2 / 200_000, 1);
        const { hitStopLeast, hitStopMost } = FEEL;
        this.time.freeze(now, hitStopLeast + (hitStopMost - hitStopLeast) * Math.sqrt(force));
      }
    }
    const due = Math.floor(since / MASONRY.dt);
    for (let i = 0; i < MAX_RUBBLE_STEPS && shot.rubbleSteps < due; i++) {
      if (!this.castle.collapsing) break;
      this.castle.step();
      shot.rubbleSteps++;
    }
  }

  private snapshot(now: number): Frame {
    // Between two steps of falling masonry, show the moment in between.
    let part = 1;
    const falling = this.castle.collapsing;
    if (falling && this.shot?.release) {
      const strike = strikeOf(this.shot);
      const since = this.shot.clock.simTime(now) - this.shot.release.time - (strike?.time ?? 0);
      part = Math.min(Math.max(since / MASONRY.dt - this.shot.rubbleSteps, 0), 1);
    }
    const base = {
      state: this.state,
      machine: this.spec,
      stoneMass: this.stone,
      blocks: this.castle.blockViews(part),
      chunks: this.castle.chunkViews(part),
      collapsing: falling,
    };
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
      freeStone:
        (shot.struck ? this.castle.stoneAt(part) : null) ??
        (since < impact.time ? path.at(since) : shot.tumble.path.at(since - impact.time)),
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
    else if (shot.tumble.strike) outcome = 'skip';
    else if (shot.release.beforeLiftOff) outcome = 'groundRoll';
    else if (x < 0) outcome = 'backward';
    else outcome = x < castle.x ? 'short' : 'long';
    const missedBy =
      outcome === 'hit' || outcome === 'skip'
        ? 0
        : outcome === 'long'
          ? x - (castle.x + castle.w)
          : castle.x - x;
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
      before: shot.before,
      after: this.integrity,
      window: shot.window,
    };
  }

  /** The first contact of this shot, for sounds and effects. */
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
