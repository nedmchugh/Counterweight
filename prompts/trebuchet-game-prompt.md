# Build "Counterweight": a trebuchet siege game for the browser

"Counterweight" is a working title. Keep the display name in one constant so it is easy to change.

## 1. What you are building

A single-player, side-view 2D game that runs in a desktop web browser. The player chooses a trebuchet and a stone, then knocks down a castle wall across varied terrain. Two presses of the spacebar control each shot:

1. **First press** trips the trigger. The counterweight falls and the arm swings.
2. **Second press** opens the sling. The exact moment sets the launch angle and speed, and so the whole arc.

The skill is in the timing of the second press. A witty narrator introduces each level, encourages the player and teases bad shots.

What matters most, in order:

1. **The shot feels good.** Timing is learnable, the swing has weight and the impact is satisfying.
2. **The flight is honest.** The arc comes from simulated physics. Never nudge, home or fake a trajectory.
3. **It looks professional.** It should look like a finished indie game, not a tech demo.
4. **It is tested.** Physics, rules and the real browser game are all covered.

### How to work

- Start with a short plan in `PLAN.md`, then build in the milestone order in section 13. Do not stop for approval between milestones.
- Make sensible decisions yourself where this document is silent, and record notable ones in `DECISIONS.md`.
- Run the game and look at it. Take Playwright screenshots at each visual milestone, open them, criticize them and fix what looks wrong.
- Never weaken, skip or delete a test to make it pass.
- If a number here proves wrong or unfun, change it and record why. The rules in sections 3.4 and 4 marked **must** are not negotiable.

## 2. Technology

- TypeScript in strict mode, Vite, and current stable versions of everything. Check that the chosen versions work together, especially TypeScript with the linter.
- **PixiJS** (WebGL) for rendering.
- **Rapier 2D, deterministic build** (`@dimforge/rapier2d-deterministic-compat`) for castle rubble and stone impacts only.
- **A hand-written integrator** for the trebuchet and the stone's flight. Do not build the trebuchet from physics-engine joints: they are soft under a counterweight-to-stone mass ratio of 100:1 or more, and make the timing inconsistent.
- Menus and HUD in plain HTML/CSS over the canvas. No UI framework is needed.
- Web Audio for sound, Vitest for unit tests, Playwright for browser tests, ESLint and Prettier.
- Static build with no backend, accounts, analytics or runtime network calls. It must work from a subpath such as GitHub Pages.

### Architecture

Keep the simulation separate from the presentation. Code in `src/sim/` must not import PixiJS, touch the DOM, read the clock or call `Math.random()`.

```
src/
  sim/        trebuchet, flight, castle, damage, scoring, seeded RNG
  game/       state machine, level flow, progression, save data
  levels/     level data and schema validation
  narrator/   lines, shot classifier, line picker, speech
  render/     scene, terrain, trebuchet, castle, particles, camera
  audio/
  ui/
tools/        level solver
tests/unit/  tests/e2e/
```

- Fixed simulation step of 1/480 s for the swing and flight, and 1/120 s for rubble. Interpolate when rendering.
- The same inputs and seed must always produce the same result.
- Use SI units in the simulation. Convert to pixels only in the renderer.
- Use an explicit state machine: `title → levelIntro → loadout → ready → swinging → inFlight → impact → shotResult → (ready | levelWon | levelLost)`. Reject invalid transitions.

## 3. The trebuchet

### 3.1 Model

Use a hinged-counterweight trebuchet with a sling, with three degrees of freedom. All angles are absolute, measured counterclockwise from +x. The castle is toward +x. The origin is on the ground directly below the axle.

- `θ`: direction from the axle to the long tip of the arm
- `φ`: direction from the arm tip to the stone
- `ψ`: direction from the short end of the arm to the counterweight

Parameters: short arm `L1`, long arm `L2`, sling `L3`, counterweight hanger `L4`, axle height `H`, counterweight mass `M`, arm mass `ma`, stone mass `m`. Then `d = (L2 − L1)/2` and arm inertia about the axle `I = ma(L1+L2)²/12 + ma·d²`.

```
tip    = (0, H) + L2(cosθ, sinθ)
stone  = tip + L3(cosφ, sinφ)
weight = (0, H) − L1(cosθ, sinθ) + L4(cosψ, sinψ)
```

Equations of motion, solved as a 3×3 linear system for the accelerations at each step, with `P = m·L2·L3` and `Q = M·L1·L4`:

```
(I + M·L1² + m·L2²)θ'' + P·cos(θ−φ)φ'' − Q·cos(θ−ψ)ψ''
    = −P·sin(θ−φ)φ'² + Q·sin(θ−ψ)ψ'² − g·cosθ(ma·d + m·L2 − M·L1)

P·cos(θ−φ)θ'' + m·L3²φ''  =  P·sin(θ−φ)θ'² − m·g·L3·cosφ

−Q·cos(θ−ψ)θ'' + M·L4²ψ'' = −Q·sin(θ−ψ)θ'² − M·g·L4·cosψ
```

**Ground phase.** The stone first slides along a frictionless trough at `y = 0`. Add the constraint `H + L2·sinθ + L3·sinφ = 0` with a Lagrange multiplier for the normal force. When that force drops to zero, remove the constraint and let the stone swing free.

**Start.** `θ₀ = π + asin(0.98·H/L2)`, `φ₀ = −asin((H + L2·sinθ₀)/L3)`, `ψ₀ = −π/2`, all at rest. The arm turns clockwise, so `θ` and `φ` decrease.

**Integration.** RK4 at 1/480 s. Before release there is no damping, so total energy must be conserved.

**After release.** Drop the stone from the system, keep simulating the arm and counterweight, and add light damping so the machine rocks convincingly to rest.

### 3.2 Loadouts

| Trebuchet | L1 | L2 | L3 | L4 | H | M (kg) | ma (kg) | Stones (kg) |
|---|---|---|---|---|---|---|---|---|
| Small | 1.0 | 4.0 | 3.6 | 0.8 | 2.8 | 1,200 | 60 | 10, 25, 50 |
| Medium | 1.6 | 6.4 | 5.8 | 1.3 | 4.5 | 5,000 | 250 | 10, 25, 50, 100, 200 |
| Large | 2.5 | 10.0 | 9.0 | 2.0 | 7.0 | 14,000 | 900 | 10, 25, 50, 100, 200 |

Lengths are in meters. A stone is a sphere of density 2,600 kg/m³, and its drawn size follows from its mass. Disable stones the chosen trebuchet cannot throw, and say why.

Give the player a real choice. Heavy stones hit harder but fly shorter. Bigger machines throw farther, but cost more points from the level's siege budget. A level may restrict which machines are available.

### 3.3 Flight

Gravity 9.81 m/s², quadratic drag with `Cd = 0.47`, air density 1.225 kg/m³, and drag computed from velocity relative to the wind. Use swept collision tests so fast stones never pass through walls or terrain.

### 3.4 Timing: the most important design detail

I simulated this model. At real speed the sling turns so fast that the launch angle changes by about 0.4–1.1° per **millisecond**. The window that gives at least 90% of maximum range is only about 30–85 ms. Played at real speed, the second press would feel random. Therefore:

- The swing **must** play in slow motion, at the per-level time scale in section 5. Ease back to normal speed after release. Do not change the simulation itself, only how fast it is played.
- The release **must** use the key event's own timestamp, not the frame in which it was handled. Convert it to simulation time and interpolate between steps, so 60 Hz and 144 Hz displays play identically.
- Read `keydown` only, ignore `event.repeat`, and prevent the page from scrolling.
- Do not show a predicted landing point. Do teach timing:
  - Show the sling clearly, with a motion trail.
  - Play a rising creak or whoosh through the swing, so players can learn the rhythm by ear.
  - Keep a faint ghost of the previous arc, with its release angle marked.
  - After each shot, show release angle, speed, distance and peak height.
  - On level 1 only, show a soft glow on the good part of the swing.

**Bad releases are allowed, and should be funny.** The simulation decides what happens:

- Released before the stone lifts off: it trundles along the ground.
- Released early: it goes straight up or backward. It may damage the player's own camp, for comedy only.
- Released late: it slams into the ground in front.
- Never released: open the sling automatically when `φ` reaches `−2π`, or after 4 simulated seconds.

### 3.5 Reference results

Independently computed with the model above, for a stone landing at pad level with no wind. Use them as test fixtures. Allow ±2% on range and speed, ±2° on angle and ±0.02 s on time. Times are simulation time from the trigger.

| Trebuchet | Stone (kg) | Lift-off (s) | Best release (s) | Angle | Speed (m/s) | Range from axle (m) |
|---|---|---|---|---|---|---|
| Small | 10 | 0.31 | 0.83 | 42° | 52 | 236 |
| Small | 25 | 0.34 | 0.94 | 44° | 30 | 93 |
| Small | 50 | 0.39 | 1.09 | 38° | 19 | 39 |
| Medium | 25 | 0.39 | 1.02 | 39° | 76 | 473 |
| Medium | 50 | 0.41 | 1.08 | 42° | 61 | 336 |
| Medium | 100 | 0.44 | 1.18 | 45° | 39 | 157 |
| Large | 50 | 0.51 | 1.31 | 38° | 97 | 718 |
| Large | 100 | 0.53 | 1.36 | 40° | 83 | 592 |
| Large | 200 | 0.55 | 1.46 | 43° | 61 | 363 |

The best release time in that table is where range peaks, so range changes slowly around it. Compare the computed maximum range first. If a result falls outside tolerance, look for a bug in the equations before changing the fixture.

## 4. The castle

- Build walls, towers, battlements and a gate from individual blocks simulated as rigid bodies, held together by breakable mortar joints.
- Blocks have health. Damage comes from impact energy, so a heavy, fast hit does more than a glancing one. Damaged blocks show cracks, then split into chunks and dust.
- Materials: timber (weak), rubble stone (medium), dressed stone (strong) and iron-bound gates (strong, but brittle hinges).
- Blocks should topple, slide and bring down what they were supporting. Reward hits on weak points such as a tower base or gate.
- **Be deliberate about realism here.** A real 10 kg stone would barely mark a multi-ton block. Keep the stone's flight strictly physical, but tune masonry strength and impact impulse for fun, using named constants in one file. A clean hit must always do something visible.
- The castle **must** stand perfectly still until hit. Settle it before play, then put it to sleep. A level that collapses by itself is a bug.
- Remove or freeze settled debris to protect the frame rate.

**Winning.** Each level has a "wall integrity" bar and a target, such as reducing the standing wall height to 40%. Give 5 shots on early levels and 4 later. Damage carries over between shots. Losing gives an instant retry.

**Stars.** One star for winning, two for winning with shots to spare, and three for also staying under the siege budget. Show the score breakdown.

## 5. Levels

Ten levels, defined as validated data and not code. The trebuchet's flat pad is at x = 0, y = 0. Distance is from the axle to the near face of the castle. Elevation is the castle's base relative to the pad.

| # | Terrain | Distance (m) | Elevation (m) | Castle w × h (m) | Wind (m/s) | Obstacle (x, top height) | Time scale | Trebuchets | Best hit window (ms) |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Meadow | 75 | 0 | 24 × 14 | 0 | none | 0.25 | S | 183 |
| 2 | Rolling hills | 135 | +6 | 24 × 14 | 0 | low hills | 0.25 | S, M | 158 |
| 3 | River valley | 155 | −15 | 22 × 14 | 0 | river | 0.25 | S, M | 150 |
| 4 | Hilltop keep | 255 | +35 | 22 × 14 | 0 | none | 0.26 | M | 128 |
| 5 | Windy coast | 260 | +10 | 22 × 15 | −8 | sea inlet | 0.28 | M | 112 |
| 6 | Forest ridge | 295 | 0 | 20 × 13 | 0 | ridge (148, 55) | 0.30 | M, L | 104 |
| 7 | Desert mesa | 305 | +60 | 20 × 14 | +5 | canyon | 0.32 | M, L | 85 |
| 8 | Misty swamp | 285 | −5 | 18 × 12 | −10 | marsh | 0.35 | M, L | 83 |
| 9 | Mountain pass | 445 | +40 | 18 × 14 | −6 | peak (222, 90) | 0.38 | M, L | 71 |
| 10 | Volcano | 415 | +90 | 18 × 16 | −12 | crag (249, 120) | 0.40 | L | 62 |

Negative wind blows from the castle toward the player.

"Best hit window" is how long, in the player's real time, a release will hit the castle using the best loadout. I computed it by treating the castle as a solid box and each obstacle as a thin peak. Real terrain shapes will change it, so re-tune with the solver.

**Write a level solver** (`npm run solve`). For every level and loadout, it sweeps release times and reports the hit window. It fails if:

- any level has no loadout that can hit
- the best window does not shrink, or stay level, from each level to the next (allow 5 ms)
- the best window is under 150 ms on level 1, or under 50 ms on any level
- any level's win target cannot be reached with its number of shots, simulating full castle damage with well-timed shots

Run it in CI. Aim for at least two workable loadouts wherever a level offers two trebuchets, so the choice stays interesting.

After level 10, unlock **Endless Siege**. It generates seeded levels that the solver checks before showing them.

## 6. Narrator

A dry-witted siege master who has seen far too many sieges. He is affectionate, pompous and fond of terrible metaphors. He teases the shot, never the player's worth, and is never crude.

He speaks:

- **At the start of each level**, describing the terrain and the challenge it brings, with a practical hint inside the joke.
- **After each shot**, reacting to what actually happened.
- **On winning or losing**, always with encouragement.

Classify every shot from simulation data: `neverReleased`, `groundRoll`, `backward`, `straightUp`, `slammedDown`, `hitObstacle`, `farShort`, `nearShort`, `farLong`, `nearLong`, `glancingHit`, `solidHit` and `devastatingHit`. Add modifiers for a repeat of the same mistake, the last shot, and a first-try win.

Example tone, not to be used as the full set:

- *Level intro:* "A river valley. Charming, damp, and downhill all the way, so your stone will travel farther than you expect. Much like my last apprentice."
- *Straight up:* "Magnificent height. I suggest we all take one large step to the left."
- *Near short:* "So close the castle flinched. Hold on a hair less next time."
- *Backward:* "The enemy is the *other* castle-shaped thing."

Requirements:

- At least 8 lines per shot type and 3 intros per level. No line repeats until its pool is used up.
- Where a joke includes advice, the advice **must** be correct. Early releases launch steeper and late releases launch flatter, so work out from the release angle whether the player was early or late, and do not infer it from distance alone.
- After three misses in a row, he gives clearer and kinder help.
- Show lines as text with a drawn portrait and a typewriter effect. Lines are skippable and never delay the next shot.
- Optional speech uses the browser's built-in Web Speech API. It is off by default, has its own toggle, and the game must work fully without it.
- All lines are written in advance and stored as data. Do not call an AI service.

## 7. Visual design

Aim for a cohesive, painterly, layered-paper storybook style with rich light. All art must be original and made in code (vector shapes, gradients, procedural texture, shaders), with no downloaded art and no placeholder rectangles.

- **Terrain:** 4–6 parallax layers per level, each with its own palette, sky, time of day and moving life: drifting clouds, swaying grass, water, snow, sand, mist or embers. Every level must be recognizable from a small thumbnail.
- **Trebuchet:** believable timber framing with grain, iron fittings, rope and a counterweight box. Three visibly different machines. The sling and rope should bend and the frame should flex and creak.
- **Castle:** textured masonry with shading, moss, banners and lit windows. Banners follow the actual wind.
- **Effects:** dust, stone chips, debris trails, impact flashes, brief hit-stop and restrained camera shake.
- **Camera:** close on the machine during the swing, following the stone in flight, then settling on the castle for impact. At these distances the castle is off screen during the swing, so include an inset or scouting pan showing the target, and an overview before the first shot.
- **Interface:** a distinctive display typeface paired with a readable one, both open-licensed and bundled locally. Consistent spacing and polished hover, focus and transition states. Avoid the generic web-dashboard look.

Target 60 fps at 1920×1080 on an ordinary laptop with integrated graphics. Support window sizes down to 1024×640 and high-density displays.

## 8. Sound

Synthesize everything with Web Audio: timber creak, rope strain, sling whoosh, wind, stone impacts that vary with energy and material, collapse rumble, a victory flourish and light ambience for each terrain. Provide separate volume controls and a mute. Start audio only after the player's first input.

## 9. Controls and accessibility

- Space is the main control. The loadout screen works with mouse or keyboard, and `R` retries, `Esc` pauses and `M` mutes.
- A click or tap on the play area does the same as Space.
- Ignore Space during menus or narration, except to skip narration. That same press must never also fire the trebuchet.
- Pause automatically when the window loses focus.
- Settings for reduced motion (which also respects the system preference), high-contrast interface, and an **assist mode** with slower swings and the timing glow on all levels. Assist mode is offered without judgement and does not block progress.
- Never rely on color alone. Narrator text and menus must be readable by screen readers.

## 10. Progress

Save unlocked levels, stars, best scores and settings in `localStorage`, with a version number. Handle missing, corrupt or blocked storage without crashing. Include a level-select map and a reset option that asks for confirmation.

## 11. Tests

### Unit tests (Vitest)

- **Trebuchet:** the reference table in 3.5; energy drift before release below 0.01% of `M·g·L1`; halving the time step changes range by less than 0.5%; the ground constraint holds until lift-off; earlier releases give steeper launches within the forward window.
- **Flight:** matches the exact parabola with drag off; drag shortens range; headwind and tailwind act in the right direction; a fast stone cannot tunnel through a thin wall.
- **Timing:** the same key timestamp gives the same launch at simulated 30, 60 and 144 Hz.
- **Castle:** every level's castle stands untouched for 10 simulated seconds without losing health; more impact energy never does less damage to a block; removing a support causes a collapse.
- **Rules:** win, loss, stars, budget, shot count, every valid state transition and rejected invalid ones.
- **Narrator:** each shot type is classified correctly, including boundary cases; early and late advice is correct; lines do not repeat early; every category and level has enough lines.
- **Levels and saves:** schema validation, solver checks, seeded determinism, corrupt saves and version migration.

Require at least 90% line coverage for `src/sim`, `src/game` and `src/narrator`.

### Browser tests (Playwright, on Chromium, Firefox and WebKit)

Provide a test-only hook, removed from production builds, that can set the seed, step the simulation clock, read state and report the simulation time. Tests must still press the real Space key. Use the stepped clock, not sleeps, so results are not flaky.

- Title → level 1 → choose loadout → two Space presses → stone lands → result appears.
- A well-timed release hits the castle and lowers its integrity. An early and a late release produce the expected outcomes and narrator categories.
- Never pressing the second time still resolves the shot.
- Holding Space or mashing it does not fire twice or skip a state.
- Winning unlocks the next level and survives a page reload. Running out of shots offers a retry.
- Changing the trebuchet or stone changes the result for the same release time.
- Pause, resume, resize, mute and reduced motion all work.
- All ten levels load with no console errors and can be won by scripted, solver-chosen shots.
- One screenshot baseline per level in Chromium, with a sensible tolerance.
- The production build loads from a subpath and does not expose the test hook.

### Continuous integration

GitHub Actions on every pull request: type check, lint, unit tests with coverage, level solver, build and browser tests. Upload Playwright traces on failure. Add a separate workflow to deploy the main branch to GitHub Pages.

## 12. Project files

- `README.md` with a screenshot, how to play, setup, commands, architecture and how to add a level
- `CLAUDE.md` with commands, architecture rules and conventions
- `LICENSE` using MPL-2.0, plus notices for bundled fonts and libraries
- Scripts: `dev`, `build`, `preview`, `test`, `test:e2e`, `solve`, `lint`, `typecheck` and `check` (everything CI runs)

## 13. Milestones

Finish each one, with its tests passing, before starting the next. Commit at each milestone.

1. **Physics core.** Project setup, CI, trebuchet and flight with all physics tests passing. No graphics yet.
2. **Playable shot.** Plain visuals, two-press control, slow motion and one flat level. **Tune the feel here before continuing.**
3. **Destruction.** Castle, damage, winning and losing.
4. **All levels.** Terrain, wind, obstacles, loadouts, budget and the solver.
5. **Narrator.** Classifier, full script and presentation.
6. **Art and sound.** Full visual pass, camera, effects and audio, reviewed through screenshots.
7. **Polish.** Menus, progress, accessibility, Endless Siege, performance and documentation.

## 14. Definition of done

- `npm run check` passes from a clean clone.
- You have won every level in a real browser through scripted input, and reviewed screenshots of each.
- A first-time player can understand level 1 without reading instructions.
- There are no console errors, placeholder art, dead buttons or unfinished `TODO`s.
- Your final message says how to run the game, what you changed from this document and why, and anything you could not verify. In particular, say plainly that you cannot judge by hand how the timing *feels*, and list the constants the owner should adjust after playing.

## 15. Out of scope

Multiplayer, accounts, servers, purchases, mobile-specific layouts, 3D rendering and AI-generated narration at runtime.
