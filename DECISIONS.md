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
