import { Game } from '../../src/game/game';
import { LEVELS } from '../../src/levels/data';

export const level = LEVELS[0]!;
export const T0 = 1000;
export const TRIGGER = T0 + 500;

export function ready(stone = 25): Game {
  const game = new Game(level);
  game.begin();
  game.finishIntro();
  game.chooseStone(stone);
  game.confirmLoadout(T0);
  return game;
}

/** Play a shot at a given frame rate. `releaseSim` null means never press again. */
export function play(releaseSim: number | null, hz = 60, stone = 25, game = ready(stone)): Game {
  const releaseAt =
    releaseSim === null ? Infinity : TRIGGER + (releaseSim / level.timeScale) * 1000;
  let fired = false;
  let released = false;
  for (let now = T0; game.state !== 'shotResult'; now += 1000 / hz) {
    // Key events are handled between frames, carrying the time at which they really happened.
    if (!fired && now >= TRIGGER) {
      game.press(TRIGGER);
      fired = true;
    }
    if (!released && now >= releaseAt) {
      game.press(releaseAt);
      released = true;
    }
    game.frame(now);
    if (now > 60_000) throw new Error('The shot never resolved');
  }
  return game;
}

let centre: number | null = null;

/** The middle of level 1's window for the default stone. */
export function middle(): number {
  if (centre === null) {
    const w = ready().goodWindow!;
    centre = (w.from + w.to) / 2;
  }
  return centre;
}
