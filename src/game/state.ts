export type State =
  | 'title'
  | 'levelIntro'
  | 'loadout'
  | 'ready'
  | 'swinging'
  | 'inFlight'
  | 'impact'
  | 'shotResult'
  | 'levelWon'
  | 'levelLost';

export const TRANSITIONS: Readonly<Record<State, readonly State[]>> = {
  title: ['levelIntro'],
  levelIntro: ['loadout'],
  loadout: ['ready'],
  ready: ['swinging'],
  swinging: ['inFlight'],
  inFlight: ['impact'],
  impact: ['shotResult'],
  shotResult: ['ready', 'levelWon', 'levelLost'],
  levelWon: ['ready', 'loadout', 'levelIntro', 'title'],
  levelLost: ['ready', 'loadout', 'levelIntro', 'title'],
};

export class StateMachine {
  private state: State = 'title';

  get current(): State {
    return this.state;
  }

  to(next: State): void {
    if (!TRANSITIONS[this.state].includes(next)) {
      throw new Error(`Invalid transition: ${this.state} -> ${next}`);
    }
    this.state = next;
  }
}
