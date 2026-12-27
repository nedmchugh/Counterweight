import { beforeAll, describe, expect, it } from 'vitest';
import { Game } from '../../src/game/game';
import { LEVELS } from '../../src/levels/data';
import { ENDLESS_FROM, endlessLevel } from '../../src/levels/endless';
import { type Level, levelProblems } from '../../src/levels/schema';
import { playOut, workableLoadouts } from '../../src/levels/solver';
import { initRubble } from '../../src/sim/castle';
import { MACHINES } from '../../src/sim/machines';

beforeAll(initRubble);

describe('level data', () => {
  it('has ten sound levels, numbered in order, each with its own theme', () => {
    expect(LEVELS.map((l) => l.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(LEVELS.flatMap(levelProblems)).toEqual([]);
    expect(new Set(LEVELS.map((l) => l.theme)).size).toBe(10);
  });

  it('catches bad data', () => {
    const base = LEVELS[5]!;
    const bad = (change: Partial<Level>): string[] => levelProblems({ ...base, ...change });
    expect(bad({ terrain: [] })).toContain('terrain must start at the height of the pad');
    expect(bad({ terrain: [...base.terrain].reverse() }).join()).toMatch(/left to right/);
    expect(
      bad({
        terrain: [
          { x: 0, y: 0 },
          { x: 5, y: 3 },
        ],
      }).join(),
    ).toMatch(/pad must be flat/);
    expect(bad({ castle: { ...base.castle, y: 9 } }).join()).toMatch(/under the castle/);
    expect(bad({ castle: { ...base.castle, w: 3, strength: 0 } })).toHaveLength(2);
    expect(bad({ water: { from: 5, to: 2 } }).join()).toMatch(/water/);
    expect(bad({ machines: [] }).join()).toMatch(/no machine/);
    expect(bad({ wind: NaN, id: 1.5, target: 0 })).toHaveLength(3);
  });
});

describe('solver', () => {
  it('finds the brief’s window on level 1 and wins with it', () => {
    const [best] = workableLoadouts(LEVELS[0]!);
    expect(best).toMatchObject({ machine: 'small', stone: 25 });
    expect(best!.windowMs).toBeGreaterThan(150);
    const after = playOut(LEVELS[0]!, 'small', 25, 0.5);
    expect(after.at(-1)).toBeLessThanOrEqual(0.7);
    expect(playOut(LEVELS[0]!, 'small', 50, 0.5)).toEqual([]);
  });
});

describe('endless siege', () => {
  it('makes the same fair level from the same seed', () => {
    const level = endlessLevel(5, 1);
    expect(level.id).toBe(ENDLESS_FROM + 1);
    expect(levelProblems(level)).toEqual([]);
    expect(endlessLevel(5, 1)).toEqual(level);
    expect(endlessLevel(6, 2)).not.toEqual(level);
  });
});

describe('choosing a level and a machine', () => {
  it('opens a level with its own loadout, and keeps to the machines allowed', () => {
    const game = new Game(LEVELS[0]!);
    game.load(LEVELS[5]!);
    expect(game.state).toBe('levelIntro');
    expect(game.loadout).toEqual({ machine: MACHINES.medium, stone: 50 });
    expect(game.chooseMachine('large')).toBe(false);
    game.finishIntro();
    expect(game.chooseMachine('small')).toBe(false);
    expect(game.chooseMachine('large')).toBe(true);
    expect(game.loadout.stone).toBe(50);
    game.load(LEVELS[1]!);
    game.finishIntro();
    game.chooseMachine('small');
    // The small machine cannot throw the stone that was chosen, so it takes its heaviest.
    expect(game.loadout).toEqual({ machine: MACHINES.small, stone: 50 });
    game.leave();
    expect(game.state).toBe('title');
  });

  it('slows the swing and shows the glow in assist mode', () => {
    const game = new Game(LEVELS[3]!);
    const usual = game.timeScale;
    expect(game.timingGlow).toBe(false);
    game.assist = true;
    expect(game.timeScale).toBeLessThan(usual);
    expect(game.timingGlow).toBe(true);
  });
});
