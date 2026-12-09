# Collage atlas (`collage-atlas`)

**Look.** An engraved antique world map on warm off-white paper (faint mottling, a few foxing spots, two soft fold
creases), seen almost from above (15 degree tilt) as a real sheet lying on a dark walnut desk: its margins curl up and
throw a soft shadow (the final wide fills the frame with the sheet). Printed black ink only: a firm near-black ~3 px
coastline (drawn from the outline smoothed by corner cutting plus a little engraver's wobble), 6 waterline echoes that follow every coast outward at growing gaps, thin horizontal rules across open
water (clear mid-grey) that thin out to bare paper in the open Pacific, dark diagonal hatching on land (one direction per landmass,
swelling toward the coast like engraved shading), a dashed 30-degree graticule, a black-and-white graduated border, a
compass rose, wide-tracked serif capitals for land names and italic capitals for sea names. One accent only, mustard
yellow: a flat fill for the place that matters now (clipped to the drawn coast, hatching showing through, a black edge
along its inland border), typewriter tape strips that grow with the frame so the wide can read them, a few cut-out squares, the FIG tag.
Collage pieces sit ABOVE the sheet with offset shadows that tighten as they land: a torn paper caption card with a tiny
"FIG. 0N" tape tag whose serif line types on; mismatched cut-out "ransom note" letter squares (black/white/mustard paper,
Bodoni, Rockwell, Impact, Didot, American Typewriter, DIN Condensed, Georgia italic, Futura, SuperClarendon) that slap
down one at a time; loose black felt-pen scribbles; engraved ship cut-outs (drawn in code: hatched hull and sails on a
white paper cut-out) that ride the tip of a dashed voyage line and are left behind as grey ghosts when lost.
Stylised coastlines, not for navigation (`world-outline.js` is a copy of flight-arcs' hand-typed outline, unchanged).
Original work in the manner of news-explainer map graphics: no wordmark, no series name, no title card.

Motion type: exact plan. `voyage-plan.js` smooths hand-placed lat/lon waypoints (centripetal Catmull-Rom, checked in
water against the outline) into an arc-length table; the lead ship's arc length is a monotone cubic of t (keys are art-
directed); the convoy trails at lead - i x gap(s); each loss stops the trailing ship where it reaches a planned arc
length, which gives an integer ship-count table (5, 4, 3, 2, 1) shared by picture and sound. The cut-out squares,
strips, scribbles and the caption typing are tables with land / drop / start times. The camera is computed from the
plan (it leads the convoy, then pushes in and pulls back) and replayed by framing gates. Nothing is simulated; the
voyage path and its timing are a stylised illustration, not a historical track.

## Planner (`voyage-plan.js`; `style.plan` / `style.motion`; THREE-free, Node-safe, imports kit/time.js + ./world-outline.js)
| call | what |
|---|---|
| `makeProjection({ L, k, top, bot })` | equirectangular with standard parallels (x = (lon - L) k, y = lat); the sheet is cut at longitude L (the seam), so a round-the-world route leaves the left edge and comes back in at the right edge. Map <-> world, wrap. |
| `buildRoute(waypoints, proj)` | unwrapped lon (continuous round the world), centripetal Catmull-Rom, arc-length table, `at(s)`, `heading(s, r)`, named stations, drawing pieces split at the seam with the exact crossing on both edges. |
| `smoothOutline({ rounds, maxSeg, wobble, seed })` | what the engraving DRAWS: two rounds of corner cutting, long edges subdivided, a little value-noise wobble along the normal; vertices shared by two polygons (Suez, Panama) and points on lon +-180 / the pole stay fixed so neighbours still meet. ~5400 points, cached. `world-outline.js` itself is unchanged. |
| `checkRouteInWater(route, proj)` / `landAt(lon, lat, outline)` | samples the smoothed route every 0.5 units against the drawn (smoothed) outline (even-odd per polygon, inland seas count as water). |
| `monotoneCurve(keys)` / `solveTime` | Fritsch-Carlson monotone cubic through [t, v] keys (also used log-space for the frame width); bisection for "when does f reach v". |
| `fleetPlan(route, { lead, gap, ships, losses })` | per-ship state at any t, the loss times (rounded to 0.01 s) and the ship-count table. |
| `squaresPlan(groups, { seed, faces })` | the cut-out squares table {ch, face, paper, angle, x, y, size, land, tilt}; faces never repeat side by side, papers never twice in a row, mustard by index, narrow word spaces. |
| `scribbleStrokes(defs)` / `handCircle(...)` | wobbly felt-pen polylines with reveal times; an open hand-drawn ellipse. |
| `bakeCoastField(proj, o)` | the engraving's data: from the smoothed outline: scanline land mask, Felzenszwalb EDT both ways, exact segment distance within 1.6 units of the coast (shared polygon edges and the pole edge skipped), hatch angle spread into the sea, two softened region masks. ~0.75 s for 2160 x 1248 cells (7200 segments). |
| `fingerprint(obj)` | hash of route length + ship table + squares; recorded in `scene.config.js` (`RUN_HASH`) and checked in Node and in the page. |

## Props (`style.props`)
| prop | what |
|---|---|
| `desk()` | dark walnut plane under the sheet. |
| `sheet({ regions })` | the curled paper sheet + its desk shadow; ONE patched MeshStandardMaterial draws the whole engraving from the baked field (R16F distance + RGBA8 angle/masks): coast (2.7-3.5 px), echoes (first one nearly as dark and wider), ruled seas and hatching whose in-between lines fade in at close range (density stays an engraver's on screen), bare Pacific, coastal hatch swell, graticule, graduated border, mustard fills (`setFill(a, b)`) with a black inland edge, mottling, foxing, creases. |
| `engraving(names, rose)` | printed decals: serif / italic names, a 16-point compass rose. |
| `route(routePlan)` | dashed ribbon (width in map units with a pixel floor, dashes by arc length, crisp reveal at the lead ship). `update(s)`. |
| `pen(strokes)` | felt-pen ribbons revealed stroke by stroke. `update(t)`. |
| `fleet(n)` | ship cut-outs (alpha-tested canvas art) + blurred-silhouette shadows; bow rides the line tip; faces by the long-range heading (never edge-on); a lost ship stops, settles flat, turns grey (`ghostTint`) and stops growing at `ghostGrow` x its size when lost. `update(t, states, size)`. |
| `strips(list)` / `squares(rows)` | tape strips that drop into place and `update(t, grow)` with the camera, growing away from the place they label (`anchor`); letter squares that fall from above (scale 1.3 -> 1, spin out) and slap down with a small bounce; offset soft shadows from height. |
| `caption(plans)` | overlay torn card (exact pixels, painted soft shadow, -1.1 degree tilt), mustard FIG tag, one serif line typed per the typing plan; always exactly one line. |

## Signature motion
- The camera looks almost straight down at one big sheet and moves along the voyage: close on a place, a following
  pan, a push-in, a final pull-back to the whole sheet (held still for the last 1.5 s).
- The dashed line draws at the lead ship's pace; the convoy rides its tip and thins as ships are left behind.
- Mustard marks the place of the moment, dims to a third when the story moves on, and comes back for the ending.
- Cut-out numbers and the closing phrase slap down one square at a time; felt-pen marks draw stroke by stroke.

## Sound palette (all from the plan tables)
- Low warm `pad` bed + soft `paper` rustles as the sheet moves (room tone).
- One `click` per typed character (from the same typing plans as the card), a `clack` per new FIG.
- A `paper` slap + light `thud` per cut-out square; a `paper` settle per strip; a high `penScratch` per scribble stroke.
- A low `chime` (bell) at beat 4; a rising `marimba` figure (pentatonic from 392 Hz) that loses a note at every loss
  (5, 4, 3, 2, 1 notes, from the ship-count table); soft `whoosh`es for the long pan and the pull-back; a `chime` on
  arrival. Measured, never listened to (see the demo's RUN.txt).

## Tuning knobs
- `spec.sheet`: `proj` (seam L, k, lat range), `margin`, `border`, `curl`, `field` (step, band), `coast`, `echo`
  (offsets, alpha, px), `rules` (spacing, alpha, `bare` lon ramps), `hatch`, `grat`, `grain`, `creases`, `angles`.
- `spec.route` / `spec.pen` (world half-width + pixel floor), `spec.ship` (lift, ghost, settle, bow, ghostGrow),
  `spec.square`, `spec.strip`, `spec.shadow` (offset per unit height, blur growth), `spec.fonts`, `spec.caption`.
- Demo data in `scene.config.js`: waypoints, `LEAD_KEYS`, `gapAt`, `LOSSES`, `VIEW_KEYS`, shots, strips, squares
  groups, strokes, names. Changing route/squares/losses changes the hash: re-record `RUN_HASH`.

## Good for / avoid for
- Good for: voyages, expeditions, trade and migration routes on the real world, "where it happened" stories, dates and
  key numbers as collage, history explainers that want an archival, hand-made feel.
- Avoid for: precise geography (simplified outline, 991 points in 42 polygons), dense data maps (choropleths, many routes), small
  regions at street scale, dark looks, anything needing country borders beyond one hand-typed region mask.

## Known limitations
- The outline is coarse: at the closest shots coasts are visibly polygonal, small islands are missing (no Visayas,
  no Canaries), the Strait of Magellan is not cut through, so the route rounds the southern tip in open water.
- Waterlines beyond 1.6 units come from a grid distance transform (0.125-unit cells): the outer echoes show faint kinks
  in close-ups. Smoothing rounds the coarse outline into soft blobs at close range (the Philippines read as two rounded
  islands, not a real archipelago).
- Pieces and ships keep a readable screen size by growing (less than) with the frame width; ghosts stop at 2x their
  size when lost. Labels and pieces made for close-ups are small in the final wide.
- Shadows are offset decals from a fixed light direction (no shadow maps): pieces do not shadow each other.
- The dark engraving under a moving camera costs bytes: the demo is 11.1 MB at CRF 24.
