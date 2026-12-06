# Archimedes Screw (`archimedes-screw`)

Turn it and water climbs. A sunny tilt-shift miniature of a water-lifting screw: a honey-pine single-start helix on an
oak shaft, turning in an open oak-stave trough bound with iron hoops, its foot in a teal pond with sand banks and reeds,
its head carried by a gallows frame (on the far side, so the pour stays in view) over a pale stone cistern on a terrace.
A stone channel and an earth head-ditch feed a tilled field of brown furrows. Pockets of bright aqua water with white
rims ride up inside the trough; a small iron crank turns with the shaft on its own. Low-poly trees, neutral tone
mapping, light tilt-shift aimed at the camera target.

Demo: `164-archimedes-screw` — "Turn it and water climbs" (15 s, 5 beats: Water low, the field high / A spiral inside a
trough / Each turn scoops a pocket / Pockets ride up the spiral / It spills out at the top). Wow: beat 4 (9.0 s), the
near half of the trough turns to glass and a low side view shows a staircase of pockets, each with a dead-level
waterline, climbing the tilted trough; the glass stays on into the hero so the pockets are seen arriving and spilling.

Motion type: exact pocket kinematics, art-directed turn plan and field flow. The screw's turn count is the exact
integral of a piecewise-linear speed plan (start from rest, steady, then twice as fast); the steady speed is solved so
the first spill lands on a whole turn at 11.55 s. Pocket geometry is exact for the drawn screw: each pocket is sealed
when the crest of its channel (the highest point of the shaft-top path beside the flight, ψ* = 2π − asin(a/b)) leaves
the pond, and because flight, trough and gravity are unchanged by the screw motion the pocket then keeps its exact
shape and a flat level surface, sliding one pitch up the axis per turn; its surface is drawn as a horizontal plane
clipped in the shader to its own turn of the helical channel. `checkContainment` samples the sealed pocket and proves it
never reaches an open rim (margin 0.14 rad). The discharge is approximate: the pocket is clipped at the trough end as it
slides out (no level drop), the pour is a free-fall parabola leaving the lip at the axial speed, and the basin steps,
channel, ditch and furrow fronts are art-directed timings (no volume bookkeeping). Toy scale: 0.9 m screw, 5.3 m trough,
30° slope, 0.8 m pitch, 23–46 rpm.

## Signature mechanic (`helix.js`, Node-safe; `style.plan` / `style.motion`)

- `SCREW` geometry (axis start A, slope 30° with exact sin/cos, flight radius 0.45, shaft 0.12, pitch 0.8, trough
  radius 0.462, asymmetric trough arc ψ 100°–315°, pond level 0), `worldAt(s, ρ, ψ)`, `screwCoords(P)`, `yBottom(s)`,
  `psiCrest()`, `depth()` (pocket depth over the trough bottom at its flight, 0.324 m), `sCut()`, `troughLen()`, `tau0()`.
- `createPlan(cfg)` → `{ turns, rate, theta, timeOfTurn, pockets[{ j, n, tCut, tSpill }], pocketAt, pocketsAt, flowAt,
  basinLevel, basinWet, channelFront, ditchFront, furrowFront, events, Lt, d, w1, w2 }`. cfg: `firstSpill`, `start`,
  `faster`, `k`, `field` (spec.field timings).
- Events (sound): `start` creak, `knock` every half turn, `seal` per pocket, `spill` per pocket (whole turns), `first`,
  `furrow` per furrow reached. All from bisection on the piecewise-quadratic turn plan (arithmetic only).
- `checkContainment()`, `fingerprint(plan)` (recorded in the demo and checked in Node and the page).

## Props (`style.props`)

| prop | what |
|---|---|
| `screwSet(plan)` | the whole set; `userData.update(t, { ghost })` drives screw, pockets, skin, pour, field water |
| `screw()` | frame (trough + spinning shaft/flight/crank) + gallows head frame + trestles; `userData.set(turns)` |
| `trough()` | oak-stave trough in two halves with iron hoops; `userData.setGhost(k)` turns the near half to glass |
| `waterSkin(plan)` | the water seen against the trough wall (pocket and pond levels per chamber): the x-ray view |
| `pockets(plan)` | one level water plane per pocket, clipped to its chamber in the shader, white meniscus rim |
| `pond()`, `stream(plan)`, `fieldWater(plan)` | pond with ripples; the pour + splash; basin, channel, ditch, furrow fronts |
| `cistern()`, `trees()`, `reeds()` | stone cistern + channel, low-poly trees, reeds |
| `caption()` | overlay plate (bottom right, fixed), one line, cross-fading; `userData.show({ a, b, u })` |

Helpers: `lowerHeight(x, z)`, `terraceHeight(x, z)` (the ground), `worldAt`.

## Sound palette

Warm pastoral pad (A, low-pass 1400 Hz) and a low water rumble bed; a servo creak as the screw starts; a soft wooden
clack every half turn (alternating pan); a low bubble + tiny thud as each pocket seals; on every spill a splash rumble,
three bubbles and a rising marimba note (one step per pocket); a chime for the first spill; a small bubble as each furrow
takes water. Measured, not listened to.

## Tuning knobs (spec.js)

`terrace`, `basin`, `channel`, `ditch`, `field` (layout + fronts' speeds and lags, basin step), `pond` (bowl), `water`
(roughness, env, ripple, rim width), `stream.radius`, `trees.count`, `caption`, `sound` gains, palette. Screw geometry,
`m` (turns to first spill) and `c0` live in `helix.SCREW`; the turn plan in the demo's `createPlan` call.

## Good for / avoid for

- Good for: "small steps add up" and pipeline/queue stories, lifting/pumping, simple machines, history of engineering,
  any "each cycle carries one unit forward" explainer; calm, bright, pastoral.
- Avoid for: fast action, multi-start screws or real fluid dynamics (no sloshing, no leakage past the flight), night
  moods, top-down maps (the pockets read best from above-side or through the glass side).

## Known limitations

- The pocket keeps its exact shape until it reaches the trough end, then is simply clipped as it slides out; real
  discharge drains the pocket as it opens.
- The water skin and pocket planes are opaque surfaces (no refraction); the pond hides everything below its surface.
- The x-ray ghosting is a 20 % opacity near half; mid-fade (9.0–9.55 s) the near wall shows faint dark streaks.
- Furrow ridges are smooth heightfield rolls (no clods); the pour is a smooth tube, not spray.
- Field flow (channel, ditch, furrows) is timed, not volume-conserving.
- Never watched in motion by the author; audio measured, not heard.
