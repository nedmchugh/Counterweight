import { GAME_NAME } from '../config';
import type { Frame, Game, ShotResult } from '../game/game';
import { type Save, type Settings, isUnlocked } from '../game/save';
import { shotCost } from '../game/scoring';
import type { State } from '../game/state';
import { timingError, verdict } from '../game/verdict';
import { LEVELS } from '../levels/data';
import { ENDLESS_FROM } from '../levels/endless';
import { MACHINES, type MachineId } from '../sim/machines';
import { MACHINE_ART, MAP_ART, MAP_PLACES, PORTRAIT, TITLE_ART } from './art';
import { el, svg } from './dom';

export interface UiActions {
  /** Open a level by number. */
  open(id: number): void;
  openEndless(): void;
  next(): void;
  quit(): void;
  finishIntro(): void;
  confirmLoadout(stamp: number): void;
  chooseMachine(id: MachineId): void;
  chooseStone(mass: number): void;
  retry(stamp: number): void;
  rethink(): void;
  pause(stamp: number): void;
  resume(stamp: number): void;
  change(settings: Partial<Settings>): void;
  resetProgress(): void;
}

/** What to show in front of the title scene, or over a paused game. */
type Sheet = 'title' | 'map' | 'settings' | 'reset' | 'credits' | 'scouting';

const STONE_NOTES: Readonly<Record<number, string>> = {
  10: 'Flies far, and lands like a remark.',
  25: 'A sensible stone for sensible people.',
  50: 'Has some weight to its opinions.',
  100: 'Two people to lift, one to regret it.',
  200: 'Less a stone than a decision.',
};
const MACHINE_NOTES: Readonly<Record<MachineId, string>> = {
  small: 'Quick, cheap and easily underestimated.',
  medium: 'The workhorse. Eats like one too.',
  large: 'Two storeys high. Has its own weather.',
};
const ALL_STONES = [10, 25, 50, 100, 200];
const TYPING_SPEED = 48;
const MENUS: readonly State[] = ['title', 'levelIntro', 'loadout', 'levelWon', 'levelLost'];

/** Phones and tablets have no keys to name. A laptop with a touchscreen still does. */
const fingers = window.matchMedia('(pointer: coarse)');

export class Ui {
  private readonly panel = el('section', { className: 'panel' });
  private readonly prompt = el('p', { className: 'prompt' });
  private readonly result = el('div', { className: 'result', role: 'status' });
  private readonly status = el('p', { className: 'status' });
  private readonly wall = el('div', { className: 'wall' });
  private readonly picker = el('div', {
    className: 'picker',
    role: 'group',
    'aria-label': 'Stone',
  });
  private readonly tools = el('div', { className: 'tools' });
  private readonly mute = el('button', { type: 'button', className: 'tool' });
  private readonly speech = el('div', { className: 'speech' });
  private readonly typed = el('p', { 'aria-hidden': 'true' });
  /** Screen readers get each line whole, and once. */
  private readonly spoken = el('p', { className: 'unseen', role: 'status', 'aria-live': 'polite' });

  private sheet: Sheet = 'title';
  private sheetFrom: Sheet | null = null;
  private shown = '';
  private line = { text: '', since: 0 };
  private readonly pause = el('button', { type: 'button', className: 'tool' });
  private keepFocus: string | null = null;

  constructor(
    host: HTMLElement,
    private readonly game: Game,
    private readonly save: () => Save,
    private readonly calm: () => boolean,
    private readonly act: UiActions,
  ) {
    this.mute.addEventListener('click', () => {
      act.change({ muted: !this.save().settings.muted });
      this.mute.blur();
    });
    this.pause.addEventListener('click', (e) => act.pause(e.timeStamp));
    this.tools.append(this.pause, this.mute);
    this.speech.append(svg(PORTRAIT, 'portrait'), this.typed);
    host.append(
      this.status,
      this.wall,
      this.tools,
      this.picker,
      this.result,
      this.speech,
      this.prompt,
      this.panel,
      this.spoken,
    );
  }

  /** Give the narrator something to say. */
  say(text: string, stamp: number): void {
    this.line = { text, since: stamp };
    this.spoken.textContent = text;
  }

  go(sheet: Sheet): void {
    this.sheet = sheet;
    this.sheetFrom = null;
  }

  /** Settings and the like can open over the title or over a paused game. */
  private visit(sheet: Sheet): void {
    this.sheetFrom = this.sheet;
    this.sheet = sheet;
  }

  /** Esc steps back out of a menu. Returns false if there was nowhere to go. */
  back(): boolean {
    if (this.sheet === 'scouting') return false;
    if (this.sheet === 'reset') this.sheet = 'settings';
    else if (this.sheetFrom) {
      this.sheet = this.sheetFrom;
      this.sheetFrom = null;
    } else if (this.sheet === 'map' && this.game.state === 'title') this.sheet = 'title';
    else return false;
    return true;
  }

  update(frame: Frame, stamp: number): void {
    this.type(stamp);
    this.showWall(frame);
    const save = this.save();
    const { level, results, loadout } = this.game;
    const key = JSON.stringify([
      frame.state,
      this.game.paused,
      this.sheet,
      level.id,
      loadout.stone,
      loadout.machine.id,
      results.length,
      save.settings,
      Object.keys(save.levels).length,
      fingers.matches,
    ]);
    if (key === this.shown) return;
    this.shown = key;
    const playing = !MENUS.includes(frame.state);
    const { paused } = this.game;

    const keyed = (label: string, key: string): string =>
      fingers.matches ? label : `${label} (${key})`;
    this.pause.textContent = keyed('Pause', 'Esc');
    this.mute.textContent = keyed(save.settings.muted ? 'Sound off' : 'Sound on', 'M');
    this.mute.setAttribute('aria-pressed', String(save.settings.muted));
    this.tools.hidden = !playing || paused;

    this.status.hidden = !playing;
    const shot = results.length + (frame.state === 'shotResult' ? 0 : 1);
    const wind =
      level.wind === 0
        ? 'No wind'
        : `Wind ${Math.abs(level.wind)} m/s ${level.wind < 0 ? '← against us' : '→ behind us'}`;
    this.status.replaceChildren(
      el('strong', {}, level.name),
      el('span', {}, `Shot ${shot} of ${level.shots}`),
      el('span', {}, `${level.castle.x} m · ${wind}`),
    );

    this.picker.hidden = frame.state !== 'ready' || paused;
    if (!this.picker.hidden) {
      this.picker.replaceChildren(...loadout.machine.stones.map((s) => this.stoneButton(s, false)));
    }

    const ended = this.game.score.won || this.game.shotsLeft < 1;
    const press = fingers.matches ? 'Tap' : 'Space';
    const text: Partial<Record<State, string>> = {
      ready: `${press} to drop the counterweight`,
      swinging: `${press} to open the sling`,
      shotResult: `${press} to ${ended ? 'continue' : 'load another stone'}`,
    };
    this.prompt.textContent = paused ? '' : (text[frame.state] ?? '');
    this.prompt.hidden = this.prompt.textContent === '';

    this.result.hidden = frame.state !== 'shotResult' || paused;
    if (!this.result.hidden) this.showResult(results.at(-1)!);
    this.speech.hidden = frame.state !== 'shotResult' || paused;
    this.showPanel(frame.state);
  }

  private type(stamp: number): void {
    const { text, since } = this.line;
    const count = this.calm()
      ? text.length
      : Math.min(text.length, Math.floor(((stamp - since) / 1000) * TYPING_SPEED));
    const now = text.slice(0, count);
    for (const target of [this.typed, this.panel.querySelector('.line')]) {
      if (target && target.textContent !== now) target.textContent = now;
    }
  }

  // Loadout -----------------------------------------------------------------------------------

  private choice(
    key: string,
    label: string,
    chosen: boolean,
    reason: string | null,
    choose: () => void,
    ...more: (Node | string)[]
  ): HTMLButtonElement {
    const button = el(
      'button',
      {
        type: 'button',
        className: 'choice',
        disabled: reason !== null,
        'data-key': key,
        'aria-pressed': chosen,
      },
      el('b', {}, label),
      ...more,
      reason === null ? null : el('small', { className: 'reason' }, reason),
    );
    button.addEventListener('click', (e) => {
      // Keyboard players stay where they are; after a click, Space should move things along.
      this.keepFocus = e.detail === 0 ? key : null;
      choose();
      if (this.game.state === 'ready') button.blur();
    });
    return button;
  }

  private stoneButton(mass: number, full: boolean): HTMLButtonElement {
    const { machine, stone } = this.game.loadout;
    const heavy = !machine.stones.includes(mass);
    const button = this.choice(
      `stone-${mass}`,
      `${mass} kg`,
      mass === stone,
      heavy ? `Too heavy for the ${machine.name.toLowerCase()} machine` : null,
      () => this.act.chooseStone(mass),
      ...(full && !heavy ? [el('small', {}, STONE_NOTES[mass] ?? '')] : []),
    );
    button.dataset.stone = String(mass);
    return button;
  }

  private machineButton(id: MachineId): HTMLButtonElement {
    const allowed = this.game.level.machines.includes(id);
    const button = this.choice(
      `machine-${id}`,
      MACHINES[id].name,
      this.game.loadout.machine.id === id,
      allowed ? null : 'Not available for this siege',
      () => this.act.chooseMachine(id),
      ...(allowed ? [el('small', {}, MACHINE_NOTES[id])] : []),
    );
    button.prepend(svg(MACHINE_ART[id], 'machine-art'));
    button.dataset.machine = id;
    return button;
  }

  private loadout(): (Node | string)[] {
    const { machine, stone } = this.game.loadout;
    const { level, goodWindow, timeScale } = this.game;
    const cost = shotCost(machine.id, stone);
    const real = goodWindow ? ((goodWindow.to - goodWindow.from) / timeScale) * 1000 : 0;
    const timing =
      real === 0
        ? 'This stone cannot reach the wall from here.'
        : `Timing: ${real >= 120 ? 'forgiving' : real >= 55 ? 'demanding' : 'merciless'}.`;
    return [
      el('h2', {}, 'Choose your engine'),
      el(
        'div',
        { className: 'choices three', role: 'group', 'aria-label': 'Trebuchet' },
        ...(['small', 'medium', 'large'] as const).map((id) => this.machineButton(id)),
      ),
      el(
        'div',
        { className: 'choices five', role: 'group', 'aria-label': 'Stone' },
        ...ALL_STONES.map((s) => this.stoneButton(s, true)),
      ),
      el(
        'p',
        { className: 'summary' },
        `${timing} ${cost} points a shot, from a budget of ${level.budget}. ${level.shots} shots.`,
      ),
      this.button('To the field', (t) => this.act.confirmLoadout(t), true),
    ];
  }

  // Results -----------------------------------------------------------------------------------

  private showResult(result: ShotResult): void {
    const error = timingError(result.release.time, result.window, this.game.timeScale);
    const { title, detail } = verdict(result, error);
    const facts: [string, string][] = [
      ['Release angle', `${result.release.angleDeg.toFixed(0)}°`],
      ['Speed', `${result.release.speed.toFixed(1)} m/s`],
      ['Distance', `${result.distance.toFixed(0)} m`],
      ['Peak height', `${result.peak.toFixed(1)} m`],
    ];
    this.result.replaceChildren(
      el('h2', {}, title),
      el('p', {}, detail),
      el('dl', {}, ...facts.map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v)))),
    );
  }

  /** The bar follows the wall as it falls, with a mark at the target. */
  private showWall(frame: Frame): void {
    const { level, integrity } = this.game;
    const now = Math.round(integrity * 100);
    const goal = Math.round(level.target * 100);
    this.wall.hidden = MENUS.includes(frame.state);
    const key = `${now}/${goal}`;
    if (this.wall.dataset.key === key) return;
    this.wall.dataset.key = key;
    this.wall.setAttribute('role', 'meter');
    this.wall.setAttribute('aria-label', `Wall integrity, breached at ${goal}%`);
    this.wall.setAttribute('aria-valuemin', '0');
    this.wall.setAttribute('aria-valuemax', '100');
    this.wall.setAttribute('aria-valuenow', String(now));
    this.wall.replaceChildren(
      el('span', {}, `Wall ${now}%`),
      el('span', {}, now <= goal ? 'Breached!' : `Breach at ${goal}%`),
      el(
        'div',
        { className: 'bar' },
        el('div', { className: 'fill', style: `width:${now}%` }),
        el('div', { className: 'mark', style: `left:${goal}%` }),
      ),
    );
  }

  private stars(count: number): HTMLElement {
    return el(
      'p',
      { className: 'stars', role: 'img', 'aria-label': `${count} of 3 stars` },
      '★'.repeat(count) + '☆'.repeat(3 - count),
    );
  }

  private ending(): (Node | string)[] {
    const { score, level } = this.game;
    const rows = [...score.parts, { label: 'Total', points: score.total }].map(
      ({ label, points }) => el('div', {}, el('dt', {}, label), el('dd', {}, String(points))),
    );
    const next = !score.won
      ? 'Aim low at a tower and the rest may follow.'
      : score.stars === 1
        ? 'Win with a shot to spare for a second star.'
        : score.stars === 2
          ? `You spent ${score.spent} points. Stay within ${score.budget} for the third star.`
          : 'Shots to spare, and within budget. A model siege.';
    const endless = level.id >= ENDLESS_FROM;
    const last = level.id === LEVELS.length;
    const again = (first: boolean): HTMLButtonElement =>
      this.button(score.won ? 'Play again' : 'Try again', (t) => this.act.retry(t), first);
    const onward = this.button(
      endless ? 'Next siege' : last ? 'Endless Siege' : 'Next castle',
      () => this.act.next(),
      true,
    );
    return [
      el('h2', {}, score.won ? 'The wall is breached' : 'The wall still stands'),
      score.won ? this.stars(score.stars) : '',
      this.narration(),
      el('dl', { className: 'score' }, ...rows),
      el('p', { className: 'hint' }, next),
      el(
        'div',
        { className: 'buttons' },
        score.won ? onward : again(true),
        score.won ? again(false) : this.button('Change engine', () => this.act.rethink()),
        this.button('Map', () => this.act.quit()),
        !score.won &&
          !this.save().settings.assist &&
          this.button('Slow the swings down', () => this.act.change({ assist: true })),
      ),
    ];
  }

  // Menus -------------------------------------------------------------------------------------

  private button(
    label: string,
    act: (stamp: number) => void,
    primary = false,
    disabled = false,
  ): HTMLButtonElement {
    const className = primary ? 'primary' : 'secondary';
    const button = el('button', { type: 'button', className, disabled }, label);
    button.addEventListener('click', (e) => act(e.timeStamp));
    return button;
  }

  private narration(): HTMLElement {
    return el(
      'div',
      { className: 'narration' },
      svg(PORTRAIT, 'portrait'),
      el('p', { className: 'line', 'aria-hidden': 'true' }),
    );
  }

  private title(): (Node | string)[] {
    const save = this.save();
    const next = LEVELS.find((l) => !save.levels[l.id]);
    const fresh = Object.keys(save.levels).length === 0;
    return [
      el('h1', {}, GAME_NAME),
      svg(TITLE_ART, 'flourish'),
      el('p', {}, 'One machine. One wall. Two well-timed presses.'),
      this.button(
        fresh ? 'Begin the siege' : next ? 'Continue the campaign' : 'Endless Siege',
        () => (next ? this.act.open(next.id) : this.act.openEndless()),
        true,
      ),
      el(
        'div',
        { className: 'buttons' },
        this.button('Map', () => this.go('map')),
        this.button('Settings', () => this.visit('settings')),
        this.button('Credits', () => this.visit('credits')),
      ),
    ];
  }

  private map(): (Node | string)[] {
    const save = this.save();
    const current = LEVELS.find((l) => !save.levels[l.id])?.id ?? LEVELS.length;
    const nodes = LEVELS.map((level, i) => {
      const open = isUnlocked(save, level.id);
      const stars = save.levels[level.id]?.stars ?? 0;
      const [x, y] = MAP_PLACES[i]!;
      const about = open ? `${stars} of 3 stars` : 'locked';
      const button = el(
        'button',
        {
          type: 'button',
          className: `place${level.id === current ? ' primary' : ''}`,
          disabled: !open,
          'aria-label': `${level.id}. ${level.name}, ${about}`,
          'data-level': level.id,
          style: `left:${x}%;top:${y}%`,
        },
        el('b', {}, String(level.id)),
        el('span', {}, level.name),
        el('i', {}, open ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : 'Locked'),
      );
      button.addEventListener('click', () => this.act.open(level.id));
      return button;
    });
    const all = !!save.levels[LEVELS.length];
    const total = Object.values(save.levels).reduce((sum, l) => sum + l.stars, 0);
    return [
      el('h2', {}, 'The campaign'),
      el('div', { className: 'map' }, svg(MAP_ART), ...nodes),
      el(
        'p',
        { className: 'hint' },
        `${total} of ${LEVELS.length * 3} stars. ` +
          (all
            ? `Furthest siege won in Endless Siege: ${save.endlessBest}.`
            : 'Win at the volcano to open Endless Siege.'),
      ),
      el(
        'div',
        { className: 'buttons' },
        this.button('Endless Siege', () => this.act.openEndless(), false, !all),
        this.button('Back', () => this.go('title')),
      ),
    ];
  }

  private settings(): (Node | string)[] {
    const { settings } = this.save();
    const slider = (label: string, key: 'effects' | 'ambience'): HTMLElement => {
      const input = el('input', { type: 'range', min: '0', max: '100', step: '5' });
      input.value = String(Math.round(settings[key] * 100));
      input.dataset.key = key;
      input.addEventListener('input', () => {
        this.keepFocus = key;
        this.act.change({ [key]: Number(input.value) / 100 });
      });
      return el('label', {}, el('span', {}, label), input);
    };
    const toggle = (label: string, note: string, key: keyof Settings, on: boolean): HTMLElement => {
      const input = el('input', { type: 'checkbox', checked: on, 'data-key': key });
      input.addEventListener('change', () => {
        this.keepFocus = key;
        this.act.change({ [key]: input.checked });
      });
      return el('label', {}, el('span', {}, label, el('small', {}, note)), input);
    };
    return [
      el('h2', {}, 'Settings'),
      el(
        'div',
        { className: 'settings' },
        slider('Effects', 'effects'),
        slider('Ambience', 'ambience'),
        toggle('Mute', 'Also the M key.', 'muted', settings.muted),
        toggle('Read lines aloud', "Uses your browser's own voice.", 'speech', settings.speech),
        toggle(
          'Assist mode',
          'Slower swings, and the golden glow on every level.',
          'assist',
          settings.assist,
        ),
        toggle(
          'Reduced motion',
          'No shake, freeze or typing effect.',
          'reducedMotion',
          this.calm(),
        ),
        toggle(
          'High contrast',
          'Plain, strong colors in the interface.',
          'highContrast',
          settings.highContrast,
        ),
      ),
      el(
        'div',
        { className: 'buttons' },
        this.button('Done', () => void this.back(), true),
        this.game.state === 'title' && this.button('Reset progress', () => (this.sheet = 'reset')),
      ),
    ];
  }

  private reset(): (Node | string)[] {
    return [
      el('h2', {}, 'Forget every victory?'),
      el('p', {}, 'All stars, scores and unlocked castles will be erased. Your settings stay.'),
      el(
        'div',
        { className: 'buttons' },
        this.button('Keep my progress', () => void this.back(), true),
        this.button('Erase it', () => {
          this.act.resetProgress();
          this.go('title');
        }),
      ),
    ];
  }

  private credits(): (Node | string)[] {
    return [
      el('h2', {}, 'Credits'),
      el('p', {}, 'Created by Ned McHugh with Claude Code.'),
      el('p', {}, 'Physics, drawings, sounds and jokes all made in code for this game.'),
      el(
        'p',
        {},
        'Set in Almendra by Ana Sanfelippo and Alegreya by Juan Pablo del Peral, under the SIL Open Font License. Drawn with PixiJS (MIT). Rubble by Rapier (Apache 2.0).',
      ),
      this.button('Back', () => void this.back(), true),
    ];
  }

  private pauseMenu(): (Node | string)[] {
    return [
      el('h2', {}, 'Paused'),
      el('p', {}, 'The counterweight waits. It is good at that.'),
      this.button('Resume', (t) => this.act.resume(t), true),
      el(
        'div',
        { className: 'buttons' },
        this.button('Settings', () => this.visit('settings')),
        this.button('Leave the siege', () => this.act.quit()),
      ),
    ];
  }

  private showPanel(state: State): void {
    const sheets: Record<Sheet, () => (Node | string)[]> = {
      title: () => this.title(),
      map: () => this.map(),
      settings: () => this.settings(),
      reset: () => this.reset(),
      credits: () => this.credits(),
      scouting: () => [
        el('h2', {}, 'The scouts are out'),
        el('p', {}, 'Looking for a castle worth the trouble…'),
        this.button('Call them back', () => this.act.quit(), true),
      ],
    };
    let content: (Node | string)[] = [];
    let name: string = state;
    if (this.sheetFrom || state === 'title') {
      name = this.sheet;
      content = sheets[this.sheet]();
    } else if (this.game.paused) {
      name = 'paused';
      content = this.pauseMenu();
    } else if (state === 'levelIntro') {
      const { id, name: place } = this.game.level;
      content = [
        el(
          'h2',
          {},
          id >= ENDLESS_FROM ? `Siege ${id - ENDLESS_FROM}: ${place}` : `${id}. ${place}`,
        ),
        this.narration(),
        this.button('Continue', () => this.act.finishIntro(), true),
      ];
    } else if (state === 'loadout') {
      content = this.loadout();
    } else if (state === 'levelWon' || state === 'levelLost') {
      content = this.ending();
    }
    this.panel.hidden = content.length === 0;
    this.panel.className = `panel panel-${name}`;
    this.panel.replaceChildren(...content);
    const kept =
      this.keepFocus && this.panel.querySelector<HTMLElement>(`[data-key="${this.keepFocus}"]`);
    this.keepFocus = null;
    const target = kept || this.panel.querySelector<HTMLElement>('.primary');
    if (target) target.focus();
    else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }
}
