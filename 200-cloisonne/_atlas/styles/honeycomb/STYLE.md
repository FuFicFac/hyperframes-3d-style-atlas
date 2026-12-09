# Honeycomb (`honeycomb`)

Six sides, no gaps. A macro of new wax comb on a warm amber foundation sheet: thin pale-gold wax walls with rounded
lips and a darker foot, cell floors glowing gold as if lit from behind, amber honey with a curved meniscus, depth
colour (deep red-brown in the middle of a full cell, golden at the rim) and sharp speculars from a back light, and
ivory wax caps that grow in from the rim and dome slightly. Neutral tone mapping, room environment for the honey
reflections, light bloom, slight vignette, shallow depth of field on the rig target. While round cups are packed
together, the triangular gaps between them light up teal on the sheet.

Demo: `159-honeycomb` — "Six sides, no gaps" (15 s, 5 beats: Soft wax, one round cell / Round cells leave gaps /
Pressed together: hexagons / Same wax, the most room / Filled, then sealed in wax). Wow: beat 3 (5.75–8.3 s), the
circle-to-hexagon snap rippling ring by ring out from the seed cell while the teal gaps close.

Motion type: art-directed timing over an exact lattice. The hex lattice (axial integer coords, apothem a), the spiral
build order (integer ring walk) and the gap geometry are exact; every cell's rise / reshape / draw / fill / cap
window is art-directed (per-ring delays + hash jitter), evaluated in closed form at t. The wall cross-section is a
blend r(theta) = mix(a, a / cos(phi), m) of the touching circle and the hexagon (m snaps with outBack, so it slightly
overshoots); this is a picture of "circles pressed into hexagons", not a simulation of wax flow or bee behaviour.
The backlight is a fake (emissive gold on walls, floors, honey and caps); there is no light transport through wax.

## Signature mechanic (`comb.js`, Node-safe; `style.plan` / `style.motion`)

- `COMB` (apothem 1, wall 2 x 0.075, height 1.15, state texture 64 x 64 with offset 32, lattice region, round /
  morph height fractions, honey fill level).
- `ring(k)`, `center(q, r)`, `hexDist`, `DIRS_BY_ANGLE`.
- `createPlan(times)` → `{ cells, stateAt(t, out), cellState, events, gapAt, glowAt, fingerprint }`. Cells are in
  spiral rank order; `stateAt` gives (height, morph, fill, cap) per cell. Events (`rise`, `riseSoft`, `gaps`, `snap`
  per ring, `spread`, `fill` per ring, `hero`, `cap` per ring) → SCORE via `kit/schedule.scoreFromEvents`.
- `fingerprint`: recorded in the demo (`PLAN_HASH`) and checked in Node and the page.

## Props (`style.props`)

| prop | what |
|---|---|
| `honeycomb(plan)` | foundation sheet (fragment shader finds each pixel's cell and its two vertex neighbours: floor glow, AO, teal gap highlight) + three instanced meshes (walls, honey surfaces, caps) whose vertex shaders read the per-cell state texture; `userData.update(t)` rewrites + uploads the texture |
| `caption()` | overlay plate (bottom centre, fixed), one-line labels rolling up between beats, three-hexagon accent; `userData.show({ a, b, u })` |

`style.dof` = kit depthOfField (relative aperture, focus on the rig target).

## Sound palette

Warm pad bed (110 Hz, 900 Hz low-pass); a wax squish per cup as it rises (seed loudest, plus a pop), soft pops as the
outer rings rise, a sparkle chime as the gaps light up, a clack + pentatonic marimba note per ring as walls snap to
hexagons, a long low whoosh as the lattice spreads, paired bubbles per ring as honey fills, a chime into the hero and
a click + small squish per ring of caps. Measured, not listened to.

## Tuning knobs (spec.js)

`palette` (wax, sheet, floor, gap, honey deep/mid/rim, cap), `shade` (wallGlow, wallRim, floorGlow, sheetGlow,
gapGlow, honeyGlow, meniscus, capDome, capGlow, lipRows, angles), `materials` (honey roughness/clearcoat), `lights`
(the `back` light sets where honey speculars land), `post.bloom`, `dof`, `caption`, `sound`; in comb.js `COMB`
(wall thickness, height, hRound/hMorph, fillTop, region) and `DEFAULT_TIMES` (every window).

## Good for / avoid for

- Good for: efficiency / packing / tiling explainers, "many small units make a whole", growth spreading from a seed,
  fill-and-seal or storage metaphors, warm food and nature macros, anything about hexagonal grids.
- Avoid for: real bee biology (no bees, no comb angle, no rhombic cell bottoms), dark or cold looks, wide shots
  where cells fall under ~40 px (thin walls start to shimmer), side-on views (cells are open cups on a sheet).

## Known limitations

- Cell bottoms are the flat sheet, not the real three-rhombus pyramid; cells point up, not sideways as in a hive.
- Wall overshoot during the snap briefly makes neighbouring walls interpenetrate (hidden inside the shared wall).
- The gap highlight uses only the nearest cell's own shape, so a gap can fade a frame early or late at the morph front.
- Honey has no refraction or volume (an opaque glossy surface with depth colour); no shadows (walls are lit by the
  fake glow and a sheet AO term instead), so the comb has no cast shadows.
- Far cells beyond the demo's views fill after 15 s (they are never seen).
- Never watched in motion by the author; audio measured, not heard.
