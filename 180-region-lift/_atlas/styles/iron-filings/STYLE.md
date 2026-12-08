# Iron Filings (`iron-filings`)

See the invisible field. A sheet of white paper lies 5 cm above a pale birch table, seen from above with a 16° tilt and
a locked camera. About 8,600 dark steel filings (one InstancedMesh of thin box rods, stock MeshStandardMaterial,
so `instanceMatrix`/`instanceColor` are applied by three's own shader) are scattered on it. Red-and-blue bar magnets
lie on the table under the sheet: the paper is a transparent material that hides them at rest (opacity 0.93) and goes
semi-clear (0.32) like a cutaway whenever a magnet moves. Filings turn into the field, stand up near the poles and
clump toward them; faint blue traced field lines draw over the pattern. A fixed dark caption plate sits bottom-left.

Demo: `140-iron-filings` — "See the invisible field" (15 s, 5 beats at 0/3/6/9/12: Scattered iron, no pattern / Slide
a magnet underneath / Every grain turns in line / Opposite poles: bridges / Like poles: a wall between). Wow: the snap
at 6.08 s, a ripple of alignment spreading out from the poles.

Motion type: exact field, art-directed filings. The field is exact for a stated model: each bar magnet is two opposite
magnetic "charges" (pole model) a little inside its ends, 34 mm below the paper; the field at a rod is the closed-form
sum q(p − c)/|p − c|³ evaluated at t. The rods are not simulated: each blends its random angle toward the field angle
(in doubled-angle space, rods have no head or tail) with an eased weight that ripples out from the poles after a tap,
weaker where the field is weak; a few-mm drift toward the nearest pole; a tilt from the vertical field component; a
per-rod lag when magnets move; seeded hops on taps. The like-pole "wall" (rods pushed out of a band on the bisector)
and the slightly denser opposite-pole "bridge" (rods drawn toward the axis in the gap) are art-directed emphasis on
top of the field, not a consequence of it. Real filings only turn when tapped and never follow a moving magnet this
smoothly. Field lines are traced once at load (fixed-step RK2 in the paper plane, projected field).

## Signature mechanic (`field.js`, Node-safe; `style.plan` / `style.motion`)

- `SHEET`, `MAG`, `ROD` geometry; `chargesOf(mags, magY)`, `field(x, z, charges, y)`, `traceLines(charges, opts)`.
- `createPlan(cfg)` → `{ N, magnetsAt, chargesAt, clearAt, alignAt, rodsAt(t, out), newBuffers, home, events }`.
  cfg: seed, count, magnet tracks (`appear`, keyed x/z/angle with eases), taps, snap (time, ripple, dur, reach),
  sprinkle (pre-landed share, sweep window, fall, drop), cutaway windows, alignment knobs (spec `filings`), events.
- `rodsAt` writes position/yaw/tilt/length for every rod: a pure function of t (memo only within one call).
- `fingerprint(plan)` for tooling. Sound cues come only from the event table (fixed times), so Node and Chrome cannot
  disagree about them; the demo does not gate on a picture fingerprint.

## Props (`style.props`)

| prop | what |
|---|---|
| `table()` | pale birch board plane |
| `paper()` | transparent paper sheet; `userData.setClear(0..1)` (cutaway) |
| `magnet(name)` | rounded red N / blue S halves with white letters; `userData.setPose({x, z, a} or null)` |
| `filings(plan)` | the instanced rods; `userData.update(t)` writes every instance matrix from `plan.rodsAt(t)` |
| `fieldLines(polys, { level })` | kit screenLines, normal blending, dark blue ink; drive `setProgress` / `setLevel` |
| `caption()` | fixed overlay plate (bottom-left), two-line labels rolling between beats |

## Sound palette

Pad bed (110 Hz, 900 Hz low-pass), high rustles + grain ticks for the sprinkle, a soft whoosh as the paper clears,
low servo slides and turns, a clack when a magnet stops, thud + rustle taps, a sparkle chime + rustle on the snap,
pen scratches as the field lines draw, a soft chime into the hero. Measured, not listened to.

## Tuning knobs (spec.js)

`filings.count`, `len`, `b0`/`b1`/`wMin` (where alignment is strong), `elK`/`elMax` (standing up), `drift`/`driftReach`
(clumping), `wall` (half-width, reach, pole-gap window), `bridge` (pull, band), `lag`; `paper.opacity`/`clearOpacity`;
`lines` (width, colour, level, `later`); `caption`; palette.

## Good for / avoid for

- Good for: fields, forces and "invisible made visible" explainers, attraction/repulsion, before/after order from
  chaos, alignment and consensus metaphors, magnet and compass topics.
- Avoid for: anything needing real filing physics (chains, bristling 3D tufts, friction), close macro shots (the rods
  are simple boxes), dark looks, moving cameras (dense detail is expensive to encode).

## Known limitations

- Pole model, not a real bar magnet's distributed magnetisation; the field is evaluated at the paper plane only.
- Rods are uniformly seeded, so lines read as a flow texture rather than true chains of touching filings; far corners
  stay random by design (weak field).
- The wall and bridge emphasis are art-directed displacements (see Motion type).
- Rods never collide; near the poles they overlap.
- Never watched in motion by the author; audio measured, not heard.
