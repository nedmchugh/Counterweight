import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { shotCost } from '../src/game/scoring';
import { LEVELS } from '../src/levels/data';
import { type Level, levelProblems } from '../src/levels/schema';
import { playOut, workableLoadouts } from '../src/levels/solver';
import { initRubble } from '../src/sim/castle';

/** Limits from the design brief, in the player's real milliseconds. */
const FIRST_WINDOW = 150;
const LEAST_WINDOW = 50;
const SLACK = 5;
/** Where in the window each trial siege lets go. */
const AIMS = [0.5, 0.25, 0.75];
/** Damage is played out only for the loadouts a player is likely to manage. */
const PLAYED = 3;

interface Report {
  readonly id: number;
  readonly best: number;
  readonly text: string;
  readonly failures: readonly string[];
}

function solve(level: Level): Report {
  const failures = levelProblems(level);
  const loadouts = workableLoadouts(level);
  const lines = [
    `${level.id}. ${level.name}: ${level.shots} shots, target ${Math.round(level.target * 100)}%`,
  ];
  let winnable = false;
  let starry = false;
  loadouts.forEach(({ machine, stone, window, windowMs }, i) => {
    let line =
      `  ${machine.padEnd(6)} ${String(stone).padStart(3)} kg ${windowMs.toFixed(0).padStart(4)} ms` +
      `  ${window.from.toFixed(3)}-${window.to.toFixed(3)} s`;
    if (i < PLAYED) {
      const runs = AIMS.map((aim) => playOut(level, machine, stone, aim));
      const wins = runs.filter((r) => (r.at(-1) ?? 1) <= level.target).map((r) => r.length);
      if (wins.length > 0) winnable = true;
      const cost = shotCost(machine, stone);
      if (wins.some((n) => n < level.shots && n * cost <= level.budget)) starry = true;
      line +=
        wins.length > 0
          ? `  wins ${wins.length} of ${AIMS.length}, in ${wins.join('/')} shots, ` +
            `from ${Math.min(...wins) * shotCost(machine, stone)} of ${level.budget} points`
          : '  does not win';
    }
    lines.push(line);
  });
  const best = loadouts[0]?.windowMs ?? 0;
  if (loadouts.length === 0) failures.push('no loadout can hit the castle');
  else if (!winnable) failures.push('the target cannot be reached with the shots allowed');
  if (winnable && !starry) failures.push('three stars cannot be earned');
  if (level.machines.length > 1 && loadouts.length < 2)
    failures.push('needs two workable loadouts');
  const least = level.id === 1 ? FIRST_WINDOW : LEAST_WINDOW;
  if (best < least) failures.push(`best window ${best.toFixed(0)} ms is under ${least} ms`);
  return { id: level.id, best, text: lines.join('\n'), failures };
}

if (isMainThread) {
  const queue = [...LEVELS];
  const reports: Report[] = [];
  const runWorker = async (): Promise<void> => {
    for (let level = queue.shift(); level; level = queue.shift()) {
      const id = level.id;
      reports.push(
        await new Promise<Report>((resolve, reject) => {
          const worker = new Worker(new URL(import.meta.url), { workerData: id });
          worker.once('message', resolve);
          worker.once('error', reject);
        }),
      );
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, runWorker));
  reports.sort((a, b) => a.id - b.id);
  const failures = reports.flatMap((r) => r.failures.map((f) => `Level ${r.id}: ${f}`));
  reports.forEach((r, i) => {
    const before = reports[i - 1];
    if (before && r.best > before.best + SLACK) {
      failures.push(`Level ${r.id}: its best window is longer than that of level ${before.id}`);
    }
  });
  process.stdout.write(`${reports.map((r) => r.text).join('\n\n')}\n\n`);
  process.stdout.write(
    failures.length > 0 ? `FAILED\n${failures.join('\n')}\n` : 'All levels pass.\n',
  );
  process.exitCode = failures.length > 0 ? 1 : 0;
} else {
  await initRubble();
  parentPort!.postMessage(solve(LEVELS.find((l) => l.id === workerData)!));
}
