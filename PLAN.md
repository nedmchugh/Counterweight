# Plan

Milestones follow section 13 of `prompts/trebuchet-game-prompt.md`. The owner checked
the feel after milestones 2 and 3, then asked for the rest in one go.

- [x] 1. Physics core: machines, swing, recoil, flight, collision, unit tests, CI
- [x] 2. Playable shot: state machine, shot clock, plain renderer, level 1 with a solid target
- [x] 3. Destruction: Rapier castle, damage, win and lose
- [x] 4. All levels: terrain, wind, obstacles, loadouts, budget, `npm run solve`
- [x] 5. Narrator: classifier, script, presentation
- [x] 6. Art and sound
- [x] 7. Polish: menus, progress, accessibility, Endless Siege, performance, docs

## How timing works

1. The trigger computes the whole swing up front, at 1/480 s.
2. `ShotClock` maps wall time to simulation time: slow during the swing, easing to full speed after
   release. It is a pure function of time stamps, so frame rate plays no part.
3. The release key's own time stamp goes through that clock and the swing is read at that exact time.
