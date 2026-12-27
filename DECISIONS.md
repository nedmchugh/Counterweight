# Decisions

- **TypeScript 6.0, not 7.** `typescript-eslint` 8 supports TypeScript below 6.1 only.
- **The swing is precomputed at the trigger.** A release is a lookup at an exact time, so a key event
  delivered a frame late still gives the right launch.
- **A stone still in the sling when it hits the ground opens the sling.** The brief names two
  automatic openings (`φ = −2π` and 4 s), but in most loadouts the slung stone meets the ground
  first. Without this it would swing through the earth.
- **The stone's centre rides on the ground line**, as in the brief's trough at `y = 0`. The renderer
  draws the turf slightly lower so the stone does not look buried.
- **Reference table tolerance.** The table is rounded to whole numbers, so range and speed allow
  half a unit on top of the 2%.
- **Milestone 2 target.** Until the real castle arrives in milestone 3, the wall is one solid,
  indestructible box and shots are unlimited.
- **The stone can be changed between shots** from the `ready` state, without a new state transition.
- **A result waits for a press** (Space, `R` or click) before the next stone is loaded. Presses in the
  first 0.35 s are ignored so that mashing cannot skip it.
- **Early and late are measured from the release times that would hit**, not guessed from distance,
  and are shown in the player's own seconds.
- **A little sound arrived early.** The rising whoosh teaches the rhythm, so the feel cannot be
  judged without it. It is synthesized; the full mix is still milestone 6.
- **Browser tests run in Playwright's Docker image** (`npm run test:e2e:docker`) where the machine
  lacks browser libraries. `npm run test:e2e` works where they are installed.

## Constants to adjust after playing

| What                               | Where                                                  | Now          |
| ---------------------------------- | ------------------------------------------------------ | ------------ |
| Slow motion in the swing           | `timeScale` in `src/levels/data.ts`                    | 0.25         |
| Return to full speed after release | `easeToFullSpeed` in `src/game/feel.ts`                | 0.6 s        |
| Time spent watching the impact     | `minImpactTime`, `maxImpactTime` in `src/game/feel.ts` | 0.9 s, 2.4 s |
| Guard against leftover presses     | `pressGuard` in `src/game/feel.ts`                     | 0.35 s       |
| Glow on the good part of the swing | `timingGlow` in `src/levels/data.ts`                   | on           |
| Rocking of the empty machine       | `RECOIL_*_DAMPING` in `src/sim/constants.ts`           | 0.8, 1.4     |
