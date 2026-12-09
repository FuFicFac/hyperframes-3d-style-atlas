# Sandcastle (`sandcastle`)

Just add water. A bright beach at noon-ish: pale fresh dry sand, a mid-tan beach, darker damp sand, glossy wet sand,
turquoise water with a white foam line, a glossy red bucket and a blue-and-yellow spade that move on their own. The
beach is ONE height field (a 272 x 266 grid, 1.15 cm spacing over the action, coarser outside) rewritten from the plan
every frame: the dry heap, the spade's scoops, the moat, the tide's smooth mound. Per-vertex wetness drives the colour
(fresh dry -> dry -> damp -> wet) and, through an `onBeforeCompile` hook, the roughness (wet sand turns glossy); a foam
line follows the water and a swash mark is left at the highest reach. The water is a flat sheet at the planned level on
the same grid, coloured and faded by its depth over the sand. Moulded pieces (bucket towers with rib grooves and six
merlons, crenellated walls) are real meshes so their edges stay crisp. A raking sun from the left gives the heap and
towers their modelling; neutral tone mapping, exposure 0.8. Overlay caption (fixed plate, top centre) and a 2D macro
inset (grains, then water bridges) drawn after post.

Demo: `136-sandcastle` — "Just add water" (15 s, 5 beats: Dry sand just slides away / Add water: grains hold on /
Pack, flip, tap, lift / Towers, walls and a moat / The tide takes it all back). Wow: the lift (7.95–8.85 s) and the
wave (12.15–13.8 s).

Motion type: art-directed. Nothing is simulated — no granular physics, no capillary model, no fluid. The dry heap is
an analytical shape: a truncated cone whose flank slope eases from the bucket's own taper to tan 33 deg (a typical angle
of repose for dry sand) while its volume stays equal to one bucket (R solved from V = pi Ht (R^2 + R a + a^2) / 3) — the
33 deg figure is a textbook value, not measured. Tools follow hand-keyed eased poses. Loose grains and splash drops are
seeded closed-form paths. The tide is a planned water level (two sines of swell + one eased run-in and a slow backwash);
each piece starts to slump when the level first reaches its base (scanned on a fixed 1 ms grid) and deforms by a
closed-form squash / bulge / sag (battlements melt first), handing over to gaussian mounds. "Grains bridged by water" in
the inset is a diagram, not to scale.

## Signature mechanic (`mould.js`, Node-safe; `style.plan` / `style.motion`)

- `BEACH` (slope, drop to the water, sea level, grid spec), `base(x, z)`, `gridAxis(...)`; `PILE`, `CASTLE`, `BUCKET`,
  `TOWER`, `WALL`, `MOAT` geometry.
- `PILE_V`, `CONE` (H 15.7 cm, R 24.2 cm), `pileShape(e)` (volume-kept collapse), `pileHeight(r, P)`.
- `createPlan(cfg)` → `{ T, pieces, bucketAt, spadeAt, streamAt, streamCurve, grainAt, dropAt, flagAt, level, maxLevel,
  slumpAt, stateAt, insetAt, events, ... }`. Every function is closed form in t.
- `groundSample(x, z, base, n1, n2, state, pieces, out)` → height, wetness, foam, fresh-heap factor for one vertex.
- `events` → SCORE via `kit/schedule.scoreFromEvents`; `fingerprint(plan)` is recorded in the demo and checked in Node
  and the page.

## Props (`style.props`)

| prop | what |
|---|---|
| `beach(plan)` | height-field sand + water sheet on one grid; `userData.update(t)` → the plan state |
| `castle(plan)` | keep, 4 towers, 4 walls (crisp meshes, slump deformation), flag with waving cloth; `userData.update(t, state)` |
| `bucket()` | lathe bucket with ribs, rolled rim, handle, lugs, a sand fill disc; `userData.set(pose)` |
| `spade()` | curved blade, collar, shaft, grip, a damp clump; rotation order YXZ; `userData.set(pose)` |
| `particles(plan)` | instanced dry grains + splash drops, the pour stream (`liveTube`); `userData.update(t)` |
| `caption()` | overlay plate, one line, rolls up between beats; `userData.show({ a, b, u })` |
| `inset(anchor)` | overlay macro lens with a leader to a screen point; grains, water bridges grow; `userData.show(s)` |

## Sound palette

Warm pad bed (147 Hz, low-pass 1.1 kHz), soft surf whooshes, a dry `rustle` hiss while the column collapses with a few
grain ticks, bubbles for the pour, a blip + sparkle as the inset opens, thuds and squishes for the clumps and pats, a
whoosh for the flip, clacks for the taps, a suction squish + chime at the lift, a thud + pop per stamped tower, rustles
for the walls and the dig, pop + chime for the flag, a long low whoosh + rumble for the wave, one squish per slumping
piece, a backwash whoosh and a quiet foam fizz. Measured, not listened to.

## Tuning knobs (spec.js / mould.js)

`palette.sandFresh / sandDry / sandDamp / sandWet`, `beach.roughWet`, `beach.mottle`, `water.{alpha, shallowDepth,
deepDepth, foamDepth}`, sun position (keep it raking or the dry heap vanishes against the beach), `world.exposure`,
`caption`, `inset`; in `mould.js`: `BEACH.grid` (density vs. per-frame cost), `T` (every beat time), `TIDE.peak`
(how far the swash runs: it sets where the swash mark lands), piece `mound` / `sigma`.

## Good for / avoid for

- Good for: cohesion / "add a little X and it holds", moulding and casting, build-then-erase stories, impermanence,
  erosion, before/after comparisons, playful how-to sequences with toy tools.
- Avoid for: accurate granular or coastal physics, night scenes, long static holds on the height field (it is rebuilt
  every frame: ~30 ms CPU), very close macro of the sand surface (no grain texture by design — file size).

## Known limitations

- The dry heap on the dry beach reads only through raking light and the paler "fresh" colour; a high noon sun flattens it.
- Water is a flat sheet with per-vertex alpha: the shallow edge shows slight grid stepping at 1.15 cm spacing, and the
  moving swash is a rising level, not a bore with a lip.
- Slumping is a deformation of each piece's own mesh; mid-slump the back towers read as flattened discs before the mound
  takes over, and pieces simply vanish once fully slumped (hidden inside the mound).
- Bucket and spade can pass through each other or a piece if keys are changed carelessly (no collision checks).
- The inset is a 2D diagram on the overlay; its leader points at a screen point computed from the camera keys.
- Never watched in motion by the author; audio measured, not heard.
