# Folding Map (`folding-map`)

Unfold the road ahead. A printed paper road map on a light birch table in daylight: cream paper with real thickness
(0.7 mm per layer, eight layers in the packet, layer lines on the cut edges), pastel land-cover patches, a blue sea
with a water-lined coast, lakes and a river, white minor roads, yellow main roads and an orange highway, small
invented towns (dots, rings and red city squares, no names), a dashed regional boundary, a compass rose with an "N",
a white margin with a double navy border. The backs carry a bold cover (coral, navy, teal hills, a sun and a yellow
road; no title text), a legend, an inset of the whole country and colourful index pages. The sheet is eight rigid
0.24 m panels joined by rounded crease bends; at rest it lies in a shallow W with ~10 degree residual creases so the
panels alternate light and shade under a low back-left sun. A fat, multiply-blended yellow-green highlighter stroke
marks the route, a glossy red map pin marks "you are here", a highlighter pen draws the stroke on its own.

Demo: `169-folding-map` — "Unfold the road ahead" (15 s, 5 beats: A map, folded small / Open it: panel by panel /
Mark where you are / Highlight the way / Fold it: route on top). Wow: beat 2, about 3.8–4.6 s — the accordion springs
out of the opened strip, a column swinging over while the creases catch the light.

Motion type: exact fold kinematics (rigid panels, closed-form hinge rotations composed along two hinge trees), with
art-directed timing. Every crease angle is an eased pure function of t (outBack overshoot for the accordion "spring"),
not a simulation. The unfold couples A2 = -A1 so the middle column stays parallel to the table and nothing passes
below it; the root panel then tilts so the open sheet rests on its valley creases. The refold happens in the air (the
sheet lifts 0.27 m — staged, not physical — so the columns can tuck under the route panel), then the packet is set down.
The packet's drop and rock are a closed-form damped cosine about the low edge. Crease bends are Hermite curves between
the panel edges (a visual model of a paper crease, not paper mechanics). The row-1 hinges are exactly consistent only
while the accordion is fully closed or flat; at rest (both residuals on) adjacent far-row panels differ by about a
millimetre at the far edge, hidden by the bends.

## Signature mechanic (`fold-plan.js`, Node-safe; `style.plan` / `style.motion`)

- `SHEET` (4 x 2 panels, 0.24 m, t = 0.7 mm), `PANELS`, `pid(c, r)`, `ROUTE_PANEL` (col 3, row 0), `COVER_PANEL`.
- Affine helpers (3 x 4 flat arrays): `mul`, `apply`, `applyDir`, `rotUN` / `rotVN` (rotations about crease lines in
  sheet coordinates), `TO_WORLD`.
- `TM` (the schedule, table data), `FOLD` (residual angle, sprung packet angle, lift), `foldState(t)`,
  `panelMatrices(state)`, `matricesAt(t)`, `panelCorners`, `allCorners`.
  - Unfold tree (root = bottom layer, col 0 row 0): half fold first — every row-1 layer rotates about one world axis
    3.5 t above the root (per column: offset (-1)^c (3.5 - c) t, angle sign (-1)^c); then the accordion (valley /
    mountain / valley, hinge axes +-t/2 so a 180 deg fold lands exactly one layer up).
  - Refold tree (root = the route panel): far row tucks under (axis -t/2), then a roll-under: col 0 under col 1 (axis
    -1.5 t), {0,1} under col 2 (-2.5 t), {0,1,2} under col 3 (-3.5 t); each block lands one stack below. The route panel
    ends face up on top (a table-bound sequence of valley folds can never put a printed face on top: hence the lift).
- `CREASES`, `creaseStrips(M)`: front/back surfaces of ten rounded bends (tangent magnitude 2 x gap, so 180 deg folds of
  m-layer stacks bulge m t / 2 and nest like real paper).
- `MAP`: seeded towns (dart throwing, kept off water and creases), a Gabriel-graph road network (long and wet edges
  dropped), highway = shortest path between the two cities; the route panel's six towns, its lake and its roads are
  placed by hand so the route stays on one panel; `MAP.route` = Dijkstra's shortest path S -> D over the WHOLE network
  (the southern alternative is 27 % longer). `HILITE` = route minus the start town, plus a loop round the
  destination, resampled per mm; `hiliteHead(t)`, `hilitePoint(s)`.
- `pinState`, `ringState`, `penState`, `EVENTS` (sound), `tableCheck()` (min world height of every panel corner over
  the 15 s: 0), `penetrationCheck()` (edge-vs-rectangle crossings and same-layer overlap for all panel pairs: 0 hits),
  `fingerprint()` (towns, edges, route; recorded in the demo and checked in Node and the page).

## Props (`style.props`)

| prop | what |
|---|---|
| `table()` | pale birch table plane (woodTexture) |
| `map()` | the whole sheet: 8 panel boxes (front map canvas 1024 px, route panel 2048 px; back canvas; layered edge texture), 10 dynamic crease bends, the highlighter ribbon (multiply blend, `uHead`), pin + double ripple ring, highlighter pen; `userData.update(t)` reads the plan |
| `caption()` | overlay plate (bottom centre, fixed), one-line labels rolling over 0.13 s at each beat |

## Sound palette

Warm pad bed (F, 1100 Hz low-pass); a short whoosh as the packet drops, thud + paper on landing, soft clicks on the
rocks; a rustle as the half fold opens and a fold thump as it lands; whoosh + rustle under the accordion with a click +
crease thump at each crease snap; a settle rustle; a small whoosh, tick and thud for the pin, a three-note chime for the
ripple; a felt-tip penScratch for the whole stroke and a pop when the loop closes; lift whoosh, fold rustle and four
fold snaps for the refold, a landing thud and a hero chime. Measured, not listened to.

## Tuning knobs

spec.js: `palette` (land, water, roads, cover, highlighter), `art` (canvas sizes, road widths, crease wear), `hilite`
(width, colour, strength), `lights` (the low back-left sun sets the crease contrast), `caption`, `sound`. fold-plan.js:
`SHEET` (panel size, thickness), `FOLD` (residual angle beta, far-row residual, sprung packet angle, lift height), `TM`
(every phase window), the route panel's towns/lake/roads (`RT`, `RE`) and the dart-throwing seed.

## Good for / avoid for

- Good for: journeys and routes, "plan before you go", revealing a region of a bigger map, before/after (folded /
  open), paper-craft explainers, anything where a big sheet should open panel by panel.
- Avoid for: maps of real places (the land is invented; no names), very long routes across many panels (the
  highlighter is a ribbon on one rigid panel), crumpled or curled paper (panels are rigid), more than 4 x 2 panels
  without re-planning the hinge offsets.

## Known limitations

- The refold is staged in the air (lift 0.27 m) because tucking panels under the route panel needs room below it.
- Mid-refold (about 12.5–13.4 s) the 4 x 1 strip and the 2-panel block are wide and thin, so the map covers roughly
  half the frame height while the camera moves; the table shows above and below.
- Around 3.5–3.8 s the opened strip shows only backs (index pages) and covers about a third of the frame width.
- The packet's sprung top flap and the residual creases are art-directed angles; paper does not sag between creases.
- The crease bends are plain cream / back-colour surfaces (no map art on them); visible only on folded edges.
- Never watched in motion by the author; audio measured, not heard.
