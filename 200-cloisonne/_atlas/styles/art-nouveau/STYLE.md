# Art Nouveau (`art-nouveau`)

**Look.** A wide arched decorative panel leaning back against a papered wall (pale sage wallpaper with a faint lily motif,
a deep-teal panelled dado, a wooden rail, a plank floor). The panel has a teal lacquer moulding with rounded corners, a
gilt bead, a sage border band studded with gilt domes and an inner gold rule round a cream field. On the field, gilded
whiplash lines grow as raised half-elliptic metal ridges (up to ~4 cm wide, ~2 cm high) that swell on long sweeps and
thin in tight curls; leaves are bevelled matte-enamel slabs (two greens) with gilt rims and veins; small five-petal rose
blossoms sit at tendril ends; a lily of six cream-white, rose-throated petals with gilt rims and rust anthers opens
inside a double gold ring halo (old-gold band, peacock-teal disc). Flat enamel colour (dusty rose, sage, old gold, teal)
floods the cells the lines close; the vase between vine and stem stays bare cream. A warm key rakes across the face from
the upper left (~22° above the plane) so every ridge casts a hairline shadow to its lower right; neutral tone mapping,
low room environment for true enamel colours, the gilt gets its own environment gain. Captions: Optima bold, teal on a
cream pill with double gilt rules, bottom centre. All artwork is original, drawn in the manner of the movement.

Motion type: exact plan (curve growth). Every line is a precomputed curve — Hermite Béziers through seeded waypoints,
curvature-ramp "turtle" curls, Bézier joins that merge tangentially into another line — drawn by arc length on a keyed
monotone-cubic schedule (main vines) or an eased schedule with a curvature cost (everything else). Leaves, blossoms and
the lily's petals are art-directed eased poses (grow, swing out on the base, unroll; the petals slerp from a wrapped
bud frame to an open recurved frame while their shells morph). The enamel flood is precomputed, not simulated:
the finished lines are rasterised once with arrival times, cells are found by flood fill, each cell's start is after its
latest boundary arrival, and the front advances by chamfer geodesic distance from where the cell closed, warped by
smooth value noise. No physics, no claim of period accuracy.

**Signature mechanic.** The line that grows: two mirrored whiplash vines leave the bottom corners, bow in, whip back on
themselves in an S, climb, reach over toward the halo and curl; branches merge into the stem and into the halo ring,
tendrils curl out and blossom, leaves unfurl as the tip passes; once the lines have closed a cell, flat enamel floods it
from the closing point; finally a lily opens petal by petal inside the halo. The right half is an exact mirror of the
left but runs 0.22 s late and 5 % slower, so the symmetry never looks mechanical.

**Good for.** Openers and title cards with ornament and warmth; "growth", "one thing leads to another", "branching",
"from a single line"; nature, craft, design history, botany, slow reveals; a centre-piece reveal (the halo takes any
flower or emblem). **Avoid for.** Data and numbers, hard-edged tech topics, fast cuts, asymmetric stories (the look
insists on a mirror), anything needing text inside the picture.

## Files
- `spec.js` — palette, materials, lights (raking key + low fill), panel/room/wallpaper dimensions, ridge/enamel/leaf/
  blossom/lily look, caption, light sweep, sound levels.
- `vine-plan.js` — **the planner, Node-safe** (imports only `kit/time.js` and `kit/noise.js`; only + − × / sqrt and
  polynomial `psin`/`pcos`, so Node and Chrome agree to the bit; `fingerprint()` proves it).
- `style.js` — `createStyle(stage)`: room, panel, ridges, leaves, blossoms, lily, caption; `style.plan` / `style.motion`.

## Planner (`vine-plan.js`)
| call | what |
|---|---|
| `defaultDesign(seed)` | the composition (left half): field + arch, halo rings, vine waypoints + curl + growth keys, branches (`join` to the stem or a ring), tendrils with blossoms, stem with paired leaves, ring windows. Seed jitters waypoints ±1.2 cm and headings ±3°. |
| `createVinePlan({ design?, seed?, timing?, raster? })` | `{ field, halo, curves, byId, leaves, blossoms, lily, cells, outline, archY, sAt(c,t), timeAtS(c,s), pointAt(c,s), tipAt(c,t), growEnd, events(), fingerprint() }` |
| `curves[i]` | `{ id, role (vine/branch/tendril/stem/ring), side, X, Y, TX, TY, K, S, W (width per sample), n, L, ds, t0, t1, end }` |
| `timing` | `{ lag, stretch, fill:{ from, step, after, minDur, maxDur }, lily:{ bud:[t0,t1], open:[t0, step, dur], order:[6], stamens:[t0,t1] }, leafDur, bloomDur }` |
| `cells` | raster (2.5 mm px): `{ W, H, px, x0, time (Float32 flood arrival per px), colourIdx, owner, cells:[{ area, cx, cy, rMean, closure, seed, colour, start, dur }], palette }` |
| `events()` | sound events: `pluck` (every 0.3 m of a vine, pitch climbs), `pluckLow` (stem), `branch`, `ring`, `leaf`, `bloom`, `fill`, `bud`, `petal`, `bloomLily`, `stamens` |
| `panelToWorld(panel, x, y, z)`, `offsetOutline(pts, d)`, `fieldOutline(F)`, `LEAF_TEMPLATES`, `PETAL_TEMPLATE`, `templateOutline`, `templateVein`, `psin`, `pcos`, `COLOUR_KEYS` | helpers (pure) |

Plan cost: ~0.2 s in Node (curves + 600 k-pixel cell raster, labelling, Dial's chamfer flood, noise warp).

## Props (`style.props`)
| prop | what |
|---|---|
| `nouveau(plan)` | everything (room + panel group + lines + leaves + blossoms + lily) → `{ group, panelGroup, lines, leaves, blossoms, lily, uniforms, update(t) }` |
| `room()` | wallpaper (canvas tile), dado + panels, rail, skirting, plank floor |
| `panel(plan, U)` | body, field face (cell shader: half-float DataTexture of colour + flood time), border band, teal moulding (mitred cyclic sweep), gilt bead, inner gold rule, gilt studs |
| `lines(plan)` | one BufferGeometry of half-elliptic ridges for every curve, rewritten from t (round growing nose, round free ends), + an instanced hot bead per growing tip |
| `leaves(plan)`, `blossoms(plan)` | enamel slabs with gilt rims/veins; grow, swing out, unroll |
| `lily(plan)` | six parametric petal shells (wrapped bud → cupped, creased, recurved), live gilt rim tubes, stamens + pistil, gilt boss |
| `caption()` | overlay pill (exact colours), the old line rolls up and out as the new one rolls in (0.3 s, 0.2 s before the beat) |

## Sound palette
Pad bed (D major 7, 950 Hz), harp plucks (`pluck`) rising a D-major pentatonic as each vine climbs, a low pluck on the
stem, a soft pluck per branch, a whoosh + open-fifth strum per halo ring, a rustle per leaf, a chime per blossom, a soft
whoosh per flooding cell, a riser under the bud, a harp note + chime per lily petal, a sparkle for the stamens, and a warm
chord at the end (brighter pad + six-note strum + marimba). Measured, not listened to.

## Tuning knobs
`spec.line.heightRatio` (ridge relief), `spec.lights` key position/intensity (shadow length), `spec.enamel` (flood edge,
wet band), `spec.lilyLook` (petal length, cup, crease, recurve, tilt; bud size and wrap), `spec.lightSweep`,
design `wps`/`keys`/`leaves` in `vine-plan.js`, `timing.fill.step` (cell stagger), `timing.lily.order/open`.

## Known limitations (hit while building)
- **three.js depth-sorts same-material meshes by a bounding sphere it computes ONCE (first render).** Morphing geometry
  (the lily petals, the ridge mesh) therefore got a history-dependent draw order, and the coplanar overlaps of the wrapped
  bud z-fought differently depending on which frame rendered first (13–28 px, up to 44 levels; the in-page deep check did
  not catch it, separate page loads did). Fixed by `computeBoundingSphere()` after every rewrite plus a fixed
  `renderOrder` per petal. Kit candidate: `liveTube` already does this; any style that rewrites geometry should too.
- Beat 1 shows a lot of bare cream field (the two lines start 2.5 m apart); the field is the canvas by design.
- Cells come from a raster: a line ending close to another can close a sliver (< 6 cm² slivers are absorbed into the lines).
- The panel was made wide (2.8 × 1.94 m with the frame) instead of the storyboard's "tall" so the final wide fills ~80 % of
  the frame width; the arch keeps the tall centre.
- Petal tips reach slightly over the inner halo ring; stamens are short from the front (they stand toward the viewer).
