import { GAME_NAME } from '../config';
import type { Frame, Game } from '../game/game';
import { timingError, verdict } from '../game/verdict';

export interface UiActions {
  begin(): void;
  finishIntro(): void;
  confirmLoadout(stamp: number): void;
  chooseStone(mass: number): void;
  resume(stamp: number): void;
  toggleMute(): void;
}

const STONE_NOTES: Record<number, string> = {
  10: 'Light. Flies far, lands soft.',
  25: 'A sensible stone for sensible people.',
  50: 'Heavy. Hits hard, tires quickly.',
  100: 'Very heavy. Bring a big machine.',
  200: 'Less a stone than a decision.',
};

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

export class Ui {
  private readonly panel = el('section', { className: 'panel' });
  private readonly prompt = el('p', { className: 'prompt' });
  private readonly result = el('div', { className: 'result' });
  private readonly status = el('p', { className: 'status' });
  private readonly picker = el('div', { className: 'picker' });
  private readonly mute = el('button', { className: 'mute', type: 'button' });
  private shown = '';

  constructor(
    host: HTMLElement,
    private readonly game: Game,
    private readonly actions: UiActions,
  ) {
    this.result.setAttribute('role', 'status');
    this.mute.addEventListener('click', () => {
      actions.toggleMute();
      this.mute.blur();
    });
    this.setMuted(false);
    host.append(this.status, this.mute, this.picker, this.result, this.prompt, this.panel);
  }

  setMuted(muted: boolean): void {
    this.mute.textContent = muted ? 'Sound off (M)' : 'Sound on (M)';
    this.mute.setAttribute('aria-pressed', String(muted));
  }

  update(frame: Frame): void {
    const key = `${frame.state}/${this.game.paused}/${frame.stoneMass}/${this.game.results.length}`;
    if (key === this.shown) return;
    this.shown = key;
    const playing = !['title', 'levelIntro', 'loadout'].includes(frame.state);
    const { level, results } = this.game;

    this.status.hidden = !playing;
    const shot = results.length + (frame.state === 'shotResult' ? 0 : 1);
    this.status.textContent = `${level.name} · ${level.castle.x} m · Shot ${shot}`;

    this.picker.hidden = frame.state !== 'ready' || this.game.paused;
    if (!this.picker.hidden) this.picker.replaceChildren(...this.stoneButtons(false));

    const text: Partial<Record<Frame['state'], string>> = {
      ready: 'Space to drop the counterweight',
      swinging: 'Space to open the sling',
      shotResult: 'Space to load another stone',
    };
    this.prompt.textContent = this.game.paused ? '' : (text[frame.state] ?? '');
    this.prompt.hidden = this.prompt.textContent === '';

    this.result.hidden = frame.state !== 'shotResult';
    if (!this.result.hidden) this.showResult();
    this.showPanel(frame);
  }

  private stoneButtons(notes: boolean): HTMLElement[] {
    const { machine, stone } = this.game.loadout;
    return machine.stones.map((mass) => {
      const button = el('button', { type: 'button', className: 'stone' }, `${mass} kg`);
      if (notes) button.append(el('small', {}, STONE_NOTES[mass] ?? ''));
      button.setAttribute('aria-pressed', String(mass === stone));
      button.dataset.stone = String(mass);
      button.addEventListener('click', () => {
        this.actions.chooseStone(mass);
        // In play, hand the keyboard back so Space fires the machine and not this button.
        button.blur();
        if (notes) this.panel.querySelector<HTMLElement>('.primary')?.focus();
      });
      return button;
    });
  }

  private showResult(): void {
    const result = this.game.results.at(-1)!;
    const window = this.game.goodWindow;
    const error = timingError(result.release.time, window, this.game.level.timeScale);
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

  private showPanel(frame: Frame): void {
    const primary = (label: string, act: (stamp: number) => void): HTMLButtonElement => {
      const button = el('button', { type: 'button', className: 'primary' }, label);
      button.addEventListener('click', (e) => act(e.timeStamp));
      return button;
    };
    let content: (Node | string)[] = [];
    if (this.game.paused) {
      content = [el('h2', {}, 'Paused'), primary('Resume', (t) => this.actions.resume(t))];
    } else if (frame.state === 'title') {
      content = [
        el('h1', {}, GAME_NAME),
        el('p', {}, 'One machine. One wall. Two presses of the spacebar.'),
        primary('Begin the siege', () => this.actions.begin()),
      ];
    } else if (frame.state === 'levelIntro') {
      content = [
        el('h2', {}, `${this.game.level.id}. ${this.game.level.name}`),
        el('p', {}, this.game.level.intro),
        primary('Continue', () => this.actions.finishIntro()),
      ];
    } else if (frame.state === 'loadout') {
      content = [
        el('h2', {}, 'Choose a stone'),
        el('p', {}, `${this.game.loadout.machine.name} trebuchet`),
        el('div', { className: 'stones' }, ...this.stoneButtons(true)),
        primary('To the field', (t) => this.actions.confirmLoadout(t)),
      ];
    }
    this.panel.hidden = content.length === 0;
    this.panel.replaceChildren(...content);
    const button = this.panel.querySelector<HTMLElement>('.primary');
    if (button) button.focus();
    else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }
}
