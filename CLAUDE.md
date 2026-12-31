# Counterweight

Browser trebuchet game. TypeScript, Vite, PixiJS, Rapier (deterministic build). The full brief is in
`prompts/trebuchet-game-prompt.md`. Read `DECISIONS.md` before changing physics or levels.

## Commands

- `npm run dev`, `npm run build`, `npm run preview`
- `npm run typecheck`, `npm run lint`, `npm run format`
- `npm test`: unit tests with coverage (about 20 s)
- `npm run solve`: checks every level (about 30 s). Run it after touching `src/sim` or `src/levels`
- `npm run test:e2e:docker`: browser tests, for machines without browser libraries
- `npm run check`: everything CI runs
- `./build-and-run`: builds the Docker image and serves the game on port 8080 (`--help` for network
  and HTTPS). It replaces the running `counterweight` container

## Architecture rules

- `src/sim` imports nothing from the other folders, and never touches the DOM, the clock or
  `Math.random`. The same input must give the same shot, always.
- The outcome of a shot may depend on time stamps, never on frame rate. Fixed steps only.
- Never nudge, fake or predict a flight for the player. No landing marker.
- The renderer and sound only read `Frame` and `Game`. What they add for show must not flow back.
- Presses use the event's own `timeStamp`, on `keydown`, ignoring `repeat`.
- Levels are data. No code for a single level.
- Timing advice comes from the release against the hit window, never from the distance.
- All art and sound is made in code. No downloaded assets apart from the two fonts.
- `window.__game` exists only in `--mode test` builds.

## Conventions

- Meters, kilograms, seconds and radians in the simulation, y up. Milliseconds for real time.
- Prettier with single quotes and 100 columns. Strict TypeScript, no `any`.
- Comments say why, briefly, in whole sentences.
- Never weaken, skip or delete a test to make it pass.
- Tunable constants live in `src/game/feel.ts`, `src/sim/masonry.ts`, `src/sim/constants.ts` and
  `src/levels/data.ts`. Record changes to the brief's numbers in `DECISIONS.md`.
- After changing the art, update the baselines (see `README.md`) and look at them.
