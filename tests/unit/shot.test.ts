import { beforeAll, describe, expect, it } from 'vitest';
import { initRubble } from '../../src/sim/castle';
import { T0, TRIGGER, middle, play, ready } from './play';

beforeAll(initRubble);

describe('a shot', () => {
  it('hits when well timed', () => {
    const result = play(middle()).results[0]!;
    expect(result.outcome).toBe('hit');
    expect(result.missedBy).toBe(0);
    expect(result.hitHeight).toBeGreaterThanOrEqual(0);
    expect(result.hitHeight).toBeLessThan(15);
  });

  it('goes backward when early, short when late, and rolls before lift-off', () => {
    expect(play(0.6).results[0]!.outcome).toBe('backward');
    expect(play(middle() + 0.12).results[0]!.outcome).toBe('short');
    expect(play(0.2).results[0]!.outcome).toBe('groundRoll');
  });

  it('can fly right over the castle', () => {
    const result = play(0.85, 60, 10).results[0]!;
    expect(result.outcome).toBe('long');
    expect(result.missedBy).toBeGreaterThan(50);
  });

  it('resolves without a second press', () => {
    const result = play(null).results[0]!;
    expect(result.automatic).toBe(true);
  });

  it('treats a press after the sling has opened itself as no press', () => {
    const game = ready();
    game.press(TRIGGER);
    game.press(TRIGGER + 30_000);
    expect(game.state).toBe('inFlight');
    expect(play(null, 60, 25, ready()).results[0]!.automatic).toBe(true);
  });

  it('depends on the stone', () => {
    const at = middle();
    expect(play(at, 60, 10).results[0]!.distance).not.toBeCloseTo(
      play(at, 60, 25).results[0]!.distance,
      0,
    );
  });

  it('ignores mashing between shots', () => {
    const game = ready();
    game.press(T0 + 50);
    expect(game.state).toBe('ready');
    play(middle(), 60, 25, game);
    const now = 60_000;
    game.press(0);
    expect(game.state).toBe('shotResult');
    game.press(now);
    game.press(now + 50);
    expect(game.state).toBe('ready');
    expect(game.frame(now + 60).freeStone).toBeNull();
  });

  it('fixes the stone once the swing starts', () => {
    const game = ready();
    expect(game.chooseStone(100)).toBe(false);
    expect(game.chooseStone(10)).toBe(true);
    game.press(TRIGGER);
    expect(game.chooseStone(25)).toBe(false);
    expect(game.loadout.stone).toBe(10);
    expect(game.frame(TRIGGER + 2000).swingTrail.length).toBeGreaterThan(5);
  });
});
