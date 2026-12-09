# Cutout compare (`cutout-compare`)

**Look.** The collage-atlas kit of parts (style 184) with scissors. An engraved world map on warm off-white grained paper
(mottling, foxing, two fold creases) lies on a dark walnut desk, seen almost from above (15 degree tilt), its margins
curled. The map is drawn in the MERCATOR projection, so the far north is stretched and Greenland looks as big as Africa:
a firm near-black coast, six waterline echoes, horizontal ruled seas (bare paper in the open Pacific), diagonal land
hatching (one direction per landmass), a dashed graticule whose parallels (every 15 degrees of latitude) spread apart
toward the pole, a heavier dashed equator, and a graduated border whose side bars mark 10 degrees of latitude and so grow
toward the top. One accent only, teal (`#2f8f7f` / `#3c9c8a`): the cut piece is washed teal over its own hatching, its
copies are teal, the tape strips and the FIG tag are teal. The twist: engraved black-and-white scissors (drawn in code,
paper cut-out style, with a shadow) drop onto the sheet beside Greenland, then snip round its coast; behind the blades the
solid coast becomes a bold dashed cut line. The piece turns teal, lifts off as a thick paper piece with a real offset
shadow, and leaves a hole that shows the walnut desk (procedural grain, a stylised inner shadow along its north-west
rim). As it slides south it is redrawn at every instant as its TRUE shape at its new latitude, so it shrinks. Copies then
land one at a time across Africa. Also from the family: a torn caption card with a FIG tag whose serif line types on
(bottom-left here, x = 176 px, because Greenland fills the top of every wide), cut-out "ransom note" letter squares that
slap down, loose felt-pen scribbles. Stylised coastlines, not for navigation (`world-outline.js` is a copy of
flight-arcs' hand-typed outline, unchanged). Original work in the manner of news-explainer map graphics: no wordmark, no
series name, no title card.

Motion type: exact plan (projection maths). `compare-plan.js` projects the outline to Mercator and smooths it in map
space; the piece is the polygon picked by a lat/lon box (largest ring kept). The slide moves the piece's centre along an
eased straight line on the sheet (plus a small sideways bulge); at every t the true shape (unit vectors on the sphere) is
carried to that centre by a rotation of the sphere (the local east/north/up frame at the old centre onto the frame at the
new one, plus an in-plane spin) and projected again. Nothing is scaled by hand: the shrink is the projection's. The
piece's top face maps each fragment back through the inverse rotation to where it was printed, so its outline and its
engraving are exact. The cut is an arc-length table round the coast at even speed with eased ends; the blades close 11
times at even intervals (the snip table). The 14 resting slots come from an offline seeded packing search (true shape at
each centre; minimise spill past Africa's coast and copy-on-copy overlap with a one-cell gap) and are fixed as data. The
camera, lift heights and the scissors' moves are art-directed closed forms of t. Nothing is simulated.

## Planner (`compare-plan.js`; `style.plan` / `style.motion`; THREE-free, Node-safe, imports kit/time.js, kit/noise.js, ./world-outline.js)
| call | what |
|---|---|
| `mercY(lat)` / `mercLat(y)` | Mercator ordinate in map units (degrees) and its exact inverse. |
| `makeProjection({ L, latTop, latBot })` | x = lon - L (seam at L, here 160 E), y = mercY(lat); top 84 N, bottom 60 S; world mapping (sheet centred, north = -Z). |
| `smoothOutline({ rounds, maxSeg, wobble, seed })` | what the engraving draws: rings projected first, then corner cutting, subdivision, engraver's wobble, all in map space; shared vertices (Suez, Panama), lon +-180 and the clamped pole edge stay fixed. ~6800 points, cached. |
| `pickPiece(outline, [lon0, lon1, lat0, lat1])` | the largest polygon whose box centre is in the box (Greenland: 23 raw points, 330 drawn). |
| `makePiece(ring, proj)` | the true shape as unit vectors, its area-weighted spherical centre (41.6 W, 73.2 N), its true area, its sheet area. |
| `pieceMatrix(c0, c1, spin)` / `placePiece(piece, proj, c1, spin)` | the sphere rotation and the re-projected ring at a new centre, with its area on the sheet. |
| `cutPlan(ring, { t0, t1, snips, start })` | arc-length table round the coast from the vertex nearest `start`, `progress(t)` (trapezoid speed), `heading(s)`, blade `opening(t)`, `snipTimes`. |
| `slidePlan(piece, proj, o)` | centre, spin and underside height as pure functions of t; start / end sheet areas and their ratio. |
| `copiesPlan(piece, proj, slots, { land, target })` | each slot's re-projected ring and land time; raster stats against Africa (share inside, overlap, coverage). |
| `bakeField(proj, o)` | the engraving's data: coast signed distance (scanline mask + Felzenszwalb EDT + exact band), the piece's own signed distance, hatch angle. ~1.4 s in Node for 2400 x 1629 cells. |
| `squaresPlan`, `scribbleStrokes`, `handCircle`, `monotoneCurve`, `fingerprint` | the 184 collage tables (squares accept per-index `faces` / `papers`), pen strokes, camera curves, the Node/page hash. |

## Props (`style.props`)
| prop | what |
|---|---|
| `desk()` | dark walnut plane under the sheet. |
| `sheet({ piece, outline })` | the curled sheet + desk shadow; ONE patched MeshStandardMaterial draws the engraving from the baked field (RGBA16F: coast distance, piece distance, angle). `setHole(on)` discards the piece's shape; a hole-floor quad shows walnut grain and the inner shadow. |
| `piece(piece)` | the cut piece: a top quad whose fragments are inverse-mapped (sphere rotation + Mercator both ways) to the printed sheet, teal wash, a 1.6 px ink rim just inside the cut, side walls along the re-projected ring, an offset shadow decal computed the same way. `set({ R, ring, h, teal })`. |
| `copies(items)` | one such piece per slot; each falls from above (scale 1.12 -> 1), slaps down with a short bounce. `update(t)`. |
| `scissors()` | two engraved halves (alpha-tested canvas art) turning about the pivot, each with a blurred-silhouette shadow. `set({ x, y, dir, open, h, k, visible })`. |
| `cutLine(cut)` | a paper band that blanks the coast and bold ink dashes on top, revealed by arc length behind the blades. |
| `pen(strokes)`, `strips(list)`, `squares(rows)`, `caption(plans)`, `engraving(names, rose)` | the 184 parts: felt pen, teal tape strips (scaled with the frame), letter squares (black / white / teal papers), the torn card, a compass rose. |

## Signature motion
- Scissors drop onto the sheet beside the landmass, swing onto its coast and cut round it in rhythmic snips; the coast
  becomes a dashed cut line behind them.
- The cut piece washes teal, lifts with a shadow over a hole that shows the desk, and slides; the camera pans with it at
  a CONSTANT frame width, so the shrink reads as the piece shrinking, never as a zoom.
- Copies of the piece land one by one (true size at their own latitude) until the count is visible; cut-out squares
  slap down the number.

## Sound palette (all from the plan tables)
- Low warm `pad` bed + soft `paper` rustles as the camera moves (room tone).
- One `click` per typed character, a `clack` per new FIG; a `penScratch` per scribble stroke; a `paper` settle per strip.
- Scissors: a `paper` + `clack` as they land; per blade closing (snip table) a high `clack` + a short dense `paper` tear;
  a `whoosh` as they leave.
- The teal wash: a soft two-note `marimba`; the lift: a `paper` fold; the slide: a `whoosh` under seven `paper` brushes
  whose pitch falls as the piece shrinks.
- One `marimba` tap per resting piece (14 in total, rising pentatonic) with a light `paper` tap; `paper` slap + `thud` per
  letter square; a low `chime` at the end. Measured, never listened to (see the demo's RUN.txt).

## Tuning knobs
- `spec.sheet`: `proj` (seam L, latTop, latBot), `margin`, `border`, `curl`, `field`, `coast`, `echo`, `rules` (`bare`
  lon ramps), `hatch` (`flat`: below this on-screen pitch, crowded hatching fades to its mean tone), `grat` (`lonEvery`,
  `latEvery`), `equator`, `grain`, `creases`, `angles`.
- `spec.piece`: `box` (which landmass), `thick`, `rest`, `lift`, `teal`, `shadow`, `hole` (inner shadow, wood colours),
  `rim`, `copy` (fall, h0, scale0). `spec.scissors` (length, pivot, lift, open), `spec.cut` (band, dash, duty).
- Demo data in `scene.config.js`: the cut start and timing, `SC_REST`, `SLOTS` (re-run a packing search to change them),
  the slide timing and bulge, `VIEW_KEYS` and the shots, strips, squares, strokes. Changing the plan changes the hash:
  re-record `RUN_HASH`.

## Good for / avoid for
- Good for: map-projection distortion ("how big is it really"), true-size comparisons of countries or regions, moving a
  shape across latitudes, any "cut it out and put it over there" comparison on a world map, explainers that want the
  archival, hand-made collage feel with one strong physical gesture.
- Avoid for: precise geography or areas (the outline is coarse, see below), small countries (a hand-typed outline has
  only continents and big islands), many comparisons at once, dark looks, non-cylindrical projections (the inverse map in
  the shader is Mercator only).

## Known limitations
- The storyboard asked for a sheet clipped at 80 N; it is clipped at 84 N so Greenland (to 83.6 N in the outline) is cut
  out whole. The bottom is 60 S as asked.
- The coarse outline is not exact: its Greenland is 2.26 million km^2 and its Africa 29.4 million km^2, a ratio of 13.0
  (the true figures are about 2.2 and 30.4, ratio 14). The 14 true-size copies therefore add up to 107 % of Africa's sheet
  area: they spill past the coast (16.5 % of the copy area lies outside Africa) and still cover 89 % of it; copy-on-copy
  overlap is 0.1 %. Several copies are turned (any rotation keeps the true shape) to pack better.
- Measured on the sheet: the piece's area is 3006 units^2 at rest and 188 at its resting place (ratio 16.0); Africa is
  14.1 times the resting piece.
- Pieces are a single thin slab: at a 15 degree tilt their side walls are barely visible; lift, shadow, rim and the hole
  carry the 3D read. Shadows are offset decals from a fixed light direction (pieces do not shadow each other).
- Hatching on a shrunken piece fades to its mean tone below about 4 px pitch, so small copies read as flat teal with a few
  printed graticule dashes.
- The hole floor is procedural walnut grain, not the desk's own texture; it is lighter than the desk outside the sheet.
- The dense engraving under a moving camera costs bytes: the demo was 14.1 MB at CRF 24 with a slowly drifting camera;
  holding the camera still in the wide and during the cut brought it to 9.8 MB at CRF 25.
- The map shows only "GREENLAND", "AFRICA" and "14×" (the storyboard's facts); no other place names are engraved.
