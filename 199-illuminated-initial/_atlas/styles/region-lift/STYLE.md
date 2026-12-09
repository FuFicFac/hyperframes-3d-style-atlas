# Region Lift (`region-lift`)

**Look.** News-explainer map graphics built as a physical slab map on a table under an oblique camera (about 33 deg off
top-down, dropping to about 42 deg during the lift). A dusty sand-toned land slab, a procedural stand-in for a graded
satellite image (soft low-frequency hills, ridged patches, pale dust on high ground, warm darker low ground, hillshade
from a raking north-west sun), split into seven invented countries by thin dark hairline borders, with large dim
charcoal wide-tracked names set into the land. The land is a slab 0.3 m thick: a navy sea plate lies below its cut coast
on the north-east side. The chosen country (KAVRIN) is a separate piece of the same slab. Its border thickens from a
hairline to terracotta `#c2704c` (its one hue) and a cream plate with its name pops in and floats above it with a real
shadow. Then the piece rises out of the map as a thick slab whose cut edge shows layered strata in two sand tones, while
the rest of the map dims toward its own grey and an amber `#e88a1c` rim (the one accent, used only while the piece is up)
marks the dark hole it leaves. Only the lifted piece washes toward cream-white and gains detail the others never get: sky
blue `#3d9bcb` rivers that draw on and town dots that pop. It sets back into its hole with the detail kept and the
region re-brightens. Neutral tone mapping, a faint vignette, no bloom, no grain. Type: "Avenir Next Condensed" /
"DIN Condensed" / "Arial Narrow" heavy caps (names, plate, caption). Every place and name is invented; no real
geography, no wordmark, no title card.

Motion type: exact plan. `lift-plan.js` computes everything once at load (seeded, Node-safe) and every frame reads it
for t: the countries are a Voronoi diagram pushed through one smooth domain warp; the relief, the albedo and the coast
are closed-form noise functions; lift height, dimming, wash, border thickening, rim, plate pop, town pops and camera keys
are eased closed forms of t; rivers draw by arc length at one even speed. The rivers are art-directed downhill traces:
steepest descent on the relief plus a pull toward the piece's border point nearest the sea (main river) or toward the
nearest earlier river (tributaries), not a hydrology model. The hillshade uses 1.8x vertical exaggeration in the normals
only.

## Planner (`lift-plan.js`; `style.plan` / `style.motion`; THREE-free, Node-safe, imports kit/noise.js + kit/time.js)
| call | what |
|---|---|
| `sites()`, `warp(x, z)`, `plan().countries` | seven seeded Voronoi sites (one in the middle, six round it), cells clipped to the sheet by tagged half-planes; every edge subdivided at 1 cm and warped by ONE smooth field, shared edges generated once so neighbours share exact points (warp Jacobian checked > 0: no folds). |
| `landSD`, `coastR`, `coastLine()` | the coast as r = coastR(s) across the sheet (+ land); one polyline for the cliff. |
| `heightAt`, `sampleAt`, `toneAt` | relief (hills, cubed ridged noise in masked patches, detail, a tilt to the sea, a beach drop) and the albedo controls (tone, rock). |
| `polyField(poly)` | exact inside test (row bands) + bucketed distance: the chosen country's signed distance (+ inside). |
| `plan().rivers` | main river + 3 tributaries (see Motion type), Chaikin-smoothed, 1 cm resampled; tributaries end on the river they meet. |
| `PLATE`, `plateHides`, `plan().plate` | where the floating name plate stands: the spot whose hidden ground (seen from the push-in and final bearings) holds the least river, at least 0.4 m inside the border. |
| `plan().towns` | six seeded greedy picks near the rivers, 0.4 m apart, off the plate's hidden ground; the one nearest the middle is the capital. |
| `plan().names` | a box per neighbour name that fits inside its own country, on land, near the middle of the opening shot. |
| `TIMES`, `liftAt`, `dimAt`, `washAt`, `pickAt`, `plateAt`, `nameAt`, `rimAt`, `riverAt`, `townAt`, `ownNameAt` | every time in the demo. |
| `SHOTS`, `cameraKeys()` | the camera as kit rig keys (`path: "arc"`): drift, push, an orbit of about 72 deg during the lift, a push in that swings back, a pull back to the wide. |
| `planEvents()` | sound events from the same plan (name ticks, pen scratch, plate pop, stone slide, orbit whoosh, river whirs, town ticks, slide down, seat thud, chord). |
| `fingerprint()` | FNV hash of the piece outline, rivers, towns, names and plate; the demo records it and checks Node == page. |

Demo numbers (from the run): plan built in about 0.45 s in Node; land lattice 593 x 593 at 2.5 cm (one mesh, deep sea
and the hole's middle carry no triangles); piece 2.7 x 2.2 m, slab 0.3 m, lift 0.95 m; rivers 2.48 / 1.28 / 0.94 /
0.74 m; hash 6b964b32 recorded in `scene.config.js`; framing replay (piece outline + plate, caption clear) and map-fill
ray check gate the build.

## Props (`style.props`)
| prop | what |
|---|---|
| `map()` | the land top (ONE lattice mesh; patched MeshStandardMaterial: names-in-the-land from one mask texture with a branch-free nearest-anchor lookup for per-name fades, the dimming, and the sea side and hole cut per pixel after every derivative, with a 1.5 mm lip over the hole edge), the navy base plate (sea with a shallow band and a faint graticule; inside the hole, a dark floor darkened toward the walls), the coast cliff (strata walls), the hairline borders (kit screen lines, dimmed by colour). `update(t)`. |
| `hole()` | inward strata walls along the chosen outline and the amber rim line (width grows from 0 while the piece is up). `update(t)`. |
| `piece()` | ONE group lifted by the plan: a top grid on the SAME lattice as the land (identical samples, so it matches exactly when seated; custom depth material so only the country casts a shadow), outward strata walls, a bottom, the chosen border (hairline -> 6 px terracotta), four river lines, instanced town discs (dark ring + cream core, the capital larger) and the floating name plate (faces the camera in yaw, leans back 15 deg). `update(t, cameraPos)`. |
| `caption()` | overlay caption plate bottom-left (charcoal, white heavy condensed caps, cap height 46 px = 4.3 %, a small "lifted piece over its socket" mark); the old label rolls out as the new one rolls in over 0.12 s from the beat start. |

## Signature motion
- Neighbour names fade up one by one while the camera drifts over the crowded map.
- The chosen border thickens from a hairline to terracotta and a cream name plate pops in above it.
- The piece rises out of the slab (moving at once, easing to a hover) while the camera orbits about a quarter turn to
  show its strata edge and the hole; the rest dims toward its own grey; an amber rim marks the hole.
- On the raised piece only, rivers draw from their sources at one even speed and town dots pop in a sweep.
- The piece sets back into its hole and lands with a little speed; the region re-brightens with the detail kept.

## Sound palette (all from the plan)
- `pad` bed (110 Hz, fifth, octave, minor tenth, twelfth; warm 860 Hz cutoff).
- A quiet `tick` per neighbour name, `penScratch` as the border thickens, `pop` + `tick` for the plate.
- The lift: `rumble` + a low gliding `servo` (50 -> 84 Hz) + `rustle` (a stone slide), a long quiet `whoosh` for the
  orbit, a two-note `marimba` as it settles into its hover.
- A faint `whir` per river while it draws; a `tick` + `blip` per town (rising pitch; the capital gets a fifth).
- Setting back: the servo gliding down + rumble, a `thud` + `clack` at the seat, a three-note `marimba` as the region
  re-brightens. Measured, never listened to (see the demo's RUN.txt).

## Tuning knobs
- `COUNTRIES` (names, ring radius and jitter), `WARP`, `COAST`, `RELIEF`, `RIVERS`, `TOWNS`, `PLATE`, `NAMES`, `TIMES`,
  `SHOTS`. Changing the land changes the hash: re-record `PLAN_HASH` in the demo (set it to "RECORD", read `PLAN_HASH_NOW`).
- `spec.map` (roughness, shadeExag, names strength and canvas rect, dim amount/level/tint, wash contrast, hole lip, sea
  shallow band and graticule), `spec.strata` (band height, irregularity, wave, top soil, AO per wall kind), `spec.lines`,
  `spec.plate`, `spec.towns`, `spec.caption`, `spec.sound`, the palette.

## Good for / avoid for
- Good for: "let's look closer at this one country/region/district", introducing a place among its neighbours, before
  and after detail, focusing a story on one piece of a map while keeping its context visible.
- Avoid for: real borders or real places (everything here is invented; do not pair a real country with a colour),
  comparing several regions at once (one piece lifts), coastal or island pieces (the chosen country must be landlocked:
  the planner throws if it comes within 0.45 m of the sea), dark looks.

## Known limitations
- The neighbour names are laid flat in the land and read straight only from the south: during the orbit (about 72 deg)
  they turn with the map. They are dimmed then, but they are visibly rotated.
- The plate is a billboard in yaw (it turns to face the camera as the camera orbits); its shadow turns with it.
- The plate stands near the west edge of the piece (where it hides the least river); in the opening of beat 2 the dim
  set-in name in the middle fades while the plate pops about 0.85 m to the west of it.
- The hole floor and walls are dark by design; only a crescent of the hole shows below the raised slab (the camera
  is above it), so the hole reads by its darkness, the amber rim and the slab's cast shadow more than by its walls.
- The sea fills about a sixth of the frame (top-left) during the lift and push-in because the orbit looks toward it.
- Lines use normal blending at level 1 and are dimmed by colour (a translucent screen line shows dots at its joints).
- Town discs are simple dark-ring/cream-core cylinders; there are no town names.
