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
- **The stone can be changed between shots** from the `ready` state, without a new state transition.
- **A result waits for a press** (Space, `R` or click) before the next stone is loaded. Presses in the
  first 0.35 s are ignored so that mashing cannot skip it.
- **Early and late are measured from the release times that would hit**, not guessed from distance,
  and are shown in the player's own seconds.
- **A little sound arrived early.** The rising whoosh teaches the rhythm, so the feel cannot be
  judged without it, so it came with milestone 2.
- **Browser tests run in Playwright's Docker image** (`npm run test:e2e:docker`) where the machine
  lacks browser libraries. `npm run test:e2e` works where they are installed.

- **Integrity is the share of the wall still in its place**, by area. Measuring only the height of
  each column scored a tower full of holes as untouched.
- **Level 1 is breached at 70%**, not the brief's example of 40%. That takes three or four good hits
  out of five shots. The budget of 16 points allows four 25 kg stones.
- **Mortar has an explicit overhang limit.** Physics joints are so stiff that a tower with its base
  removed hung in the air. Blocks too far from solid support now come loose and slip.
- **A hit loosens everything above it**, so low hits on a tower are the best ones.
- **A stone can skip off the ground into the wall.** It does less harm, and counts as mistimed.
- **`levelWon` and `levelLost` may go straight to `ready`**, so that a retry is instant.
- **The empty machine stops being simulated after 40 s**, when it is at rest. Before this, an idle
  result screen used more and more memory.

## Levels

- **Castles of levels 4, 5, 6, 8, 9 and 10 stand farther away** than in the brief's table (288, 303,
  325, 313, 526 and 464 m). The table treats the castle as a solid box. With real terrain and stones
  that may also hit a wall from above, its distances gave windows that did not shrink from level to
  level. The solver now measures 184, 160, 148, 127, 111, 100, 84, 84, 74 and 58 ms.
- **Time scales of levels 8 and 9 are 0.37 and 0.42**, not 0.35 and 0.38, for the same reason.
- **Later castles are stronger** (`castle.strength`), as heavy stones otherwise won in one shot.
- **Very heavy blows are eased** (`blowOf` in `src/sim/masonry.ts`): twice the energy always does
  more harm, but not twice as much.
- **Stones sink in water.** They neither bounce nor skip off a river, the sea or the marsh.
- **The first machine in a level's list is the suggested one**, and `defaultStone` goes with it.
- **The hit window is the longest unbroken one.** Some loadouts have a second, tiny one.
- **Some second choices are hard.** Every level with two machines has at least two loadouts that
  win, but some leave only 10 to 50 ms. The loadout screen says so: forgiving, demanding, merciless.
- **Each castle is simulated around its own origin.** Rapier uses 32-bit numbers, and 500 m out they
  were coarse enough for a wall to creep by itself.
- **Blocks joined by mortar do not collide with each other.** Joint and contact fought, and a castle
  at rest could shake itself apart.
- **Endless Siege** draws a level from a seed and a round, and keeps it only if the solver finds a
  fair window and a win. That takes a second or two, so it runs in a worker. The run ends when you
  leave; the furthest siege won is saved.

## Narrator

- **Advice comes from the release time against the hit window**, never from the distance, as a stone
  can fall short from letting go early or late.
- **The result card and the narrator are separate.** The card always states the facts plainly, so a
  joke never hides what happened.
- **Space during a result also moves on.** It loads the next stone and cannot fire it.

## Touch

- **A tap on the field is a press of Space**, taken as the finger lands, by the event's time stamp.
  In menus only the buttons answer, so a stray finger cannot start anything.
- **Hints say Tap instead of Space where the main pointer is a finger** (`pointer: coarse`).
- **Small screens have a compact layout**, though the brief left that out: the prompt covered the
  Pause button and the panels covered each other.

## Art and sound

- **All textures are painted in code at start-up** on 2D canvases (`src/render/paint.ts`), then drawn
  by PixiJS in about a dozen draw calls a frame.
- **The arm bends, the frame leans and the cords bow for show only.** The simulation is rigid.
- **Hit-stop holds the clock**, not the simulation, so it cannot change where anything lands.
- **Fonts:** Almendra for display, Alegreya for reading, both under the SIL Open Font License.
- **Browser tests draw only some of the frames they step through**, since they run without a GPU.

## Hosting with Docker

- **nginx serves the game, not Vite.** The build is plain static files, so the final image needs
  neither Node nor Vite, and `vite preview` is not meant for production.
- **Both stages use Ubuntu 24.04**, whose own Node is too old for this project. The build stage takes
  a pinned official release and verifies its checksum. An upgrade changes the version and both
  checksums in the `Dockerfile`.
- **Only this machine can connect by default.** `--network` opens the game to others on purpose. It
  takes an address, as Docker publishes a port on an address and cannot limit it to a subnet.
- **HTTP is the default and HTTPS is optional**, as certificates are a chore on a home network.
- **The container has few rights:** no root, no capabilities, and a read-only file system apart from
  `/tmp`. For HTTPS it runs as the caller, so that the private key can stay readable by them alone.
- **`index.html` is checked on every visit, and `assets/` is cached for a year.** Vite puts a hash in
  the asset names, so a new build is still picked up at once.

## Constants to adjust after playing

| What                               | Where                                                       | Now           |
| ---------------------------------- | ----------------------------------------------------------- | ------------- |
| Slow motion in the swing           | `timeScale` in `src/levels/data.ts`                         | 0.25 to 0.42  |
| Assist mode's extra slowness       | `assistScale` in `src/game/feel.ts`                         | 0.6           |
| Freeze when a stone strikes        | `hitStopLeast`, `hitStopMost` in `src/game/feel.ts`         | 35 ms, 95 ms  |
| Difficulty of each level           | `castle.x` and `castle.strength` in `src/levels/data.ts`    | see file      |
| What counts as near, solid, etc.   | `LIMITS` in `src/narrator/classify.ts`                      | see file      |
| Camera speed                       | `rate` in `src/render/scene.ts`                             | 1.7, 3.2, 9   |
| Camera shake                       | `this.shake` in `src/render/scene.ts`                       | 2 to 14 px    |
| Return to full speed after release | `easeToFullSpeed` in `src/game/feel.ts`                     | 0.6 s         |
| Time spent watching the impact     | `minImpactTime`, `maxImpactTime` in `src/game/feel.ts`      | 0.9 s, 2.4 s  |
| Guard against leftover presses     | `pressGuard` in `src/game/feel.ts`                          | 0.35 s        |
| Glow on the good part of the swing | `timingGlow` in `src/levels/data.ts`                        | level 1       |
| Rocking of the empty machine       | `RECOIL_*_DAMPING` in `src/sim/constants.ts`                | 0.8, 1.4      |
| Force of a hit                     | `blastReach`, `shove`, `crackReach` in `src/sim/masonry.ts` | 0.4, 80, 0.35 |
| Strength of each material          | `MATERIALS` in `src/sim/masonry.ts`                         | see file      |
| Breach, shots and budget           | `target`, `shots`, `budget` in `src/levels/data.ts`         | see file      |
