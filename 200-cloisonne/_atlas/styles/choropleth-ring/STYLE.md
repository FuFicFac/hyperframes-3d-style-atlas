# Choropleth Ring (`choropleth-ring`)

**Look.** News-explainer map graphics built as a physical table model under an oblique camera (about 34 deg off
top-down). A charcoal slab is the sea (renders about `#2f2f2f`, faint mottle, a very faint 1 m graticule). One invented
continent sits on it as exactly forty separate low tiles (7.5 cm thick) in mid-grey with 2.4 cm hairline gaps, faint fbm
relief and a few low ridges on top, a light rim on every top edge, and lit walls, so each region reads as its own
piece. Affected tiles rise 5 cm and take a flat fill: ochre `#c68e58` for the first wave, khaki-yellow `#cac46c` for the
second (lighter and yellower, so the two never blur). In open sea a thin white ring floats above the slab facing the
camera, with a soft projected shadow: a small all-caps label (REGIONS), a large heavy numeral, and forty segments round
the rim, one per region, lit in the wave colours as the tiles turn. A smaller dim ring (BEFORE) appears beside it for
the previous figure; a small SAMPLE tag sits under the main ring. One accent, pale yellow `#ece898`, is kept for the new
total. Type: "Avenir Next Condensed" / "DIN Condensed" / "Arial Narrow" heavy caps (system fonts only). Neutral tone
mapping, a faint vignette, no bloom, no grain. Every place is invented; no names, no wordmark, no title card.

Motion type: precomputed spread (exact plan). `spread-plan.js` computes everything once at load (seeded, Node-safe,
about 0.9 s): the coast field, the forty regions, their adjacency graph, both breadth-first waves and an integer-ms flip
table; every frame reads that table for t (tile lift = outCubic over 0.34 s, colour cross-fade 0.12 s, rim flash
0.55 s), and the ring's numerals and segments count the same table. Camera keys, ring pops, the numeral's arc between
the rings and the fold-flip from "+20" to "32" are eased closed forms. Art-directed, not simulated: the "spread" is a
graph BFS, not an epidemic or diffusion model.

## Planner (`spread-plan.js`; `style.plan` / `style.motion`; THREE-free, Node-safe, imports kit/noise.js + kit/time.js)
| call | what |
|---|---|
| `buildPlan()` | memoised. Coast on a 1.5 cm grid (594 x 424): a star-shaped field (ellipse radius modulated by value noise of the DIRECTION vector, so no trig), domain-warped and crinkled, normalised by its grid gradient. 40 seeds by best-candidate sampling against a seeded spacing field (region sizes vary about 2x) + 2 Lloyd steps, Voronoi in a slightly warped space (borders wobble). Tile i = `min(cellSD_i - gap/2, coast) > 0`; one connected piece each (specks < 40 points dropped, a real exclave throws). Adjacency = shared border of 5+ grid edges (96 edges, degree 2-7). |
| `WAVES`, `planWaves` | wave one: BFS from the tile nearest a western point until exactly 12; wave two: BFS from an eastern seed through tiles wave one did not take until exactly 20 (8 stay grey). Each BFS layer gets a slice of the wave's span weighted by (size + 1.5), split evenly inside the layer by distance from the seed; times rounded to integer ms; asserts 12/20 and a minimum 55 ms gap (measured 110 ms). |
| `isOn`, `countAt`, `tileState`, `ringState`, `lastFlip` | the ONE test (`t*1000 >= flipMs`) that both tiles and counters use; tile lift / colour / flash / dim; what each ring shows. |
| `assertCounts(fps, dur)` | at every frame the wave-one numeral and its lit segments equal the coloured wave-one tiles, "+N" and its segments equal the wave-two tiles, the total equals both; end state 12 + 20 = 32; neither wave starts before its beat. Called by the demo's scene.config.js (Node and page). |
| `tileMesh(i)` | plain arrays: marching-squares fill of the tile's field for the top (corner points + edge crossings, relief normals from the grid), vertical walls along the contour (winding from the clockwise cell polygon), `info` = edge distance (rim light) and wall coordinate. 132k vertices / 234k triangles for all forty, 73 ms. |
| `RING`, `ringBasis`, `ringPoints` | ring centres, radii, segment geometry; both rings face the hero camera direction. |
| `TIMES`, `SHOTS`, `cameraKeys()` | every time in the demo; camera keys (wide, slight push toward each wave's seed, toward the rings, wide). |
| `planEvents()` | sound events from the same plan: one per tile flip (with its running count), a landing chime per wave, the swap. |
| `fingerprint()` | FNV hash of the integer tables (grid size, seeds to 1e-5, tile point counts, adjacency, flip table, BFS orders); the demo records it and checks Node == page. |

## Props (`style.props`)
| prop | what |
|---|---|
| `slab()` | the sea: one plane with vertex-colour mottle and a faint analytic graticule (fwidth AA, no branches). |
| `tiles()` | forty meshes from `tileMesh`, one MeshStandardMaterial each sharing one program (`customProgramCacheKey`); per-tile uniforms: fill colour (dimmed toward its own grey on the CPU), colour mix, rim flash; wall shading + a small wall glow so gap interiors never go black; lift is plain `position.y`. `update(t)`. |
| `rings()` | the main ring (cylinder disc with white rim + a canvas face: 40 segments, white ring line, label), its SAMPLE tag and soft projected shadow; three numeral planes (wave-one count, "+N", the total) whose canvases redraw only when their string changes and upload at once (`uploadTexture`); the small BEFORE ring. The wave-one numeral flies along a quadratic arc whose control point sits in front of both ring planes. `update(t)`. |
| `caption()` | overlay caption plate bottom-left (paper-grey `#e4e3df`, charcoal heavy condensed caps, cap 44 px = 4.1 %, a small two-colour ring as the mark); the old label rolls out as the new one rolls in over 0.12 s from the beat start. |

## Signature motion
- A wave travels along the region graph: each tile rises 5 cm with a short ease-out and turns to its wave's flat colour
  with a light rim flaring on its edge; the ring's numeral steps and pulses, one rim segment lights per tile.
- While wave two runs, wave-one tiles, numeral and segments move 34 % of the way toward their own grey, and come back for the wide.
- The swap: the small ring pops in beside the main one, the old figure slides out on an arc and settles into it, dim;
  "+20" rises into the main slot and folds shut, and the new total opens out of the fold in the accent colour.

## Sound palette (all from the plan)
- `pad` bed (110 Hz, fifths, minor third, warm 760 Hz cutoff).
- Per tile: a soft `tick` (pitch rising with the total count) + a quiet `marimba` note climbing a pentatonic scale over
  each wave (wave two a third higher), panned by the tile's east-west position.
- A `chime` when each count lands, a low `pad` + `rumble` swell into the swap, a `whoosh` for the slide, a `tick` as it
  docks, a `chime` + three-note `marimba` as the total opens, whooshes for the pushes and the pull back, a closing marimba.
- Measured, never listened to (see the demo's RUN.txt).

## Tuning knobs
- `LAND` (centre, radii, lobes, warp, crinkle), `VOR` (warp, spacing field, Lloyd steps, adjacency threshold), `TILE`
  (thickness, gap, relief, ridges, lift), `WAVES` (sizes, seed points, start, span), `LAYER_PAD`, `TIMES`, `SHOTS`, `RING`.
  Changing the land or the waves changes the hash: re-record `PLAN_HASH` in the demo (set it to "RECORD", read `PLAN_HASH_NOW`).
- `spec.tiles` (rim, flash rim, wall shading and glow, dim target and depth), `spec.ring` (label, caps, positions as
  fractions of R, shadow), `spec.slab`, `spec.caption`, `spec.sound`, palette hues and the three lights.

## Good for / avoid for
- Good for: "how far has it spread", before/after counts on the same map, outbreaks, adoption, outages, coverage, any
  count of affected areas where the number must visibly match the map.
- Avoid for: real countries or real figures (everything here is invented; the count is the scene's own and carries a
  SAMPLE tag), more than two categories (two fills + grey is the budget), continuous data (use a heat or relief style).

## Known limitations
- Colour rationing is bent by the storyboard: 32 of 40 tiles end coloured, so saturated colour covers roughly a third of
  the frame from beat 3 on (the run-9 guide asks for under a tenth until the final beat). Wave one moves 34 % toward its own
  grey while wave two runs (a gentler dim than the guide's 30-40 % strength, so the ochre stays ochre), which keeps the current wave in front.
- The ochre renders slightly more orange than its hex under the warm key light; ochre vs khaki stays clearly distinct.
- The slab's edge is never in frame (the map fills every shot); "object" reads through tile thickness, lifted tiles,
  lit walls, cast shadows and the floating rings with their shadows and parallax.
- The rings are not coplanar (the small one floats nearer the camera); the flying numeral passes over the BEFORE label for
  about 0.15 s on its way in.
- Tile walls are vertical with no bevel; at sharp coastal corners the field gradient gives smoothed wall normals.
- The ring shadows are projected soft blobs (they fade with the rings), not shadow-mapped; the tiles' shadows are real.
- The "spread" is a BFS on a region graph with art-directed layer timing, not a model of anything.
