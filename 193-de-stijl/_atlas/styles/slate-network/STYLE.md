# Slate Network (`slate-network`)

**Look.** News-explainer map graphics built as a physical object: a charcoal slab map under an oblique camera
(28–33° off top-down). Land is only slightly lighter than the ground (on screen about `#36` on `#2a`) with a faint
hillshade from a raking upper-left key; there is no sea colour and no grid. Islands are raised discs with soft
shadows. Two invented rival countries (STATE OF DELVA, UNION OF ORUMA) are outlined in thin glowing lines, coral and
sky, draped on the land, each with a two-tier heavy-condensed-caps label lying on the map and floating a little
above it with a soft shadow decal. Small dark node blocks float over coasts and islands, each with a glowing square
outline on its top (grey until a line reaches it, then the actor's hue) and a real cast shadow. Links are thin glowing
lines routed with crisp right-angle elbows, in bundles with fixed 150 mm lane gaps, hovering 0.42 m above sea level
and throwing a soft glow onto the slab beneath (a second, wide, dim ribbon draped on the terrain, offset by parallax).
One small island in the strait is the choke node: it lights amber and takes a cream plate (a thin floating block,
real shadow), then is cut. Neutral tone mapping, a tight bloom (threshold 0.95: only link cores reach it), light
vignette, no grain. Overlay: one flat cream caption plate, bottom centre, heavy condensed caps; labels roll up at
each beat start. All places and names are invented; no wordmark, no title card.

Motion type: precomputed routes (exact on their own grid) with art-directed timing. `network-plan.js` routes every
line as an orthogonal polyline on a 25 mm integer grid, assigns lanes in every shared corridor by exhaustive
permutation search (0 crossings, no overlaps), and checks the choke by graph search (with the island, all 36
coral-sky node pairs are connected; with it removed, 0 are). Lines grow at one constant speed (3.2 m/s); trunks are
timed by their arrival at the island; the cut is a wave at constant speed (8 m/s) along each trunk's arc length,
measured from the island. Coastlines, countries and relief are seeded procedural fields, not geography. The
camera keys, the dims, the plate pop, the island flicker and every envelope are art-directed closed forms of t.

## Files
| file | what |
|---|---|
| `spec.js` | STYLE_SPEC: palette, light rig, the whole `plan` block (coasts, regions, islands, nodes, lines, speeds, the cut), glow looks, labels, plate, caption, bloom, sound. |
| `style.js` | `createStyle(stage)`: the props below + the `glowLayer` ribbon shader. |
| `network-plan.js` | THREE-free planner (`style.plan` / `style.motion`), imported by the page AND by `scene.config.js` (SCORE, camera gate). |

## Planner (`network-plan.js`)
| call | what |
|---|---|
| `makeFields(L)` | seeded implicit fields: `land` (two continents with wandering coasts + 2D wobble, smooth-union headlands under coastal nodes, islands under island nodes and six neutral islets), `height` (sea 0, plateau, faint ridged hills), `region` (convex polygon seen through a smooth domain warp + edge wobble), `country` = land ∩ region, `island(id)`. |
| `contourLoops`, `orientLoop`, `rdp`, `loopArea` | marching squares (saddles by cell centre, forced-outside border so loops close), chaining, RDP, start point + screen-clockwise orientation. Used for the country outlines and the island outline. |
| `createPlan(L)` | routes (centreline per line from its node list, one elbow per leg `hv`/`vh`; corridors by union-find of collinear overlapping legs; lane order per corridor by permutation search minimising crossings, overlaps forbidden; a line may not run under a box it does not visit), timing (`t0`, `t1`, node arrival `sNode`), node `lit` times and colours, the choke check (`chokeCheck`, throws if it fails), the cut (`waveR(t)`, per-line `dead`, per-node `dies`; nodes with a stub never die), sound events (`elbows`, `xArrivals`, `meet`, `deaths`), outlines, FNV `hash` of the integer routes + start times. |

Demo numbers (from the run): 13 nodes, 8 lines (2 stubs, 6 trunks), 5 shared corridors, 0 crossings; choke check
36 / 36 connected with the island, 0 without; plan + outlines build in ~0.15 s in Node; hash `a9c46e80` recorded in
`scene.config.js` and checked in Node and in the page.

## Props (`style.props`)
| prop | what |
|---|---|
| `slab(plan)` | 34 × 22 m displaced plane (0.08 m grid), vertex colours (sea / land / hill tops), MeshStandard, receives shadows; a dark skirt below. |
| `network(plan)` | `links` (glowLayer: core 4.6 px + gaussian halo, HDR core reaches the bloom), `linkGlow` (the same paths draped on the terrain, wide and dim: the light the hovering lines throw on the slab), node blocks (dark, 0.24 m tall, cast shadows), `boxOutlines` (glowLayer squares on the block tops). `update(t, { dim, boxIn(n), isle, isleOut })`. |
| `outlines(plan)` | country outlines + the choke island's outline (amber), draped on the land; `update({ draw[], level, isleDraw, isleLevel })` (draw = arc-length progress, even speed). |
| `countryLabel(plan, name)` | two tiers (small line above the big name) as canvas planes lying on the map, floating `labels.hover` above the highest land under them, with a blurred shadow decal offset away from the key light; both wipe in left to right. `update(wSmall, wBig, level)`. |
| `islePlate()` | thin cream block (unlit face, lit edges) on a tilted pivot, real shadow; `update(pop, level)`. |
| `caption()` | overlay plate + two clipped text layers; `show(labels, t)` rolls old up / new up over `caption.roll` s from each beat start. |
| `helpers.glowLayer(stage, paths, look, opts)` | ONE instanced screen-space ribbon mesh for any set of polylines: exact pixel widths, analytic AA, core + gaussian halo, per-path uniform arrays (`uHead` grown length, `uLevel`, `uWave` cut radius, `uColor`), dead level + bright front behind/at the wave, MAX blending (bundles and joints never double). |

## Signature motion
- Outlines stroke on at an even speed along coast and border; the two-tier labels wipe in.
- Lines grow from each capital through nearby nodes at one constant speed, elbows taken crisply, lanes held.
- The bundles converge on the island from both sides; it lights cream when both have arrived (the held tone).
- The island lights amber, a cream plate pops; everything else steps back to 35 % (perceived).
- The cut: the island flickers out; every line through it goes dark from the island outward in a wave with a
  white-hot front; dependent nodes go dark as it passes; only the local stubs and their nodes stay lit.

## Sound palette (all from the plan)
- Low `pad` bed (55 Hz, minor colour). Two `whoosh`es for the outlines, a `click` per label.
- A quiet `blip` per block popping in; a `tick` per elbow / line end (coral pitch 1.35, sky 0.95, rising through the
  build); a `blip` when a line lights a node; a `pluck` per trunk arriving at the island (coral 440 Hz, sky 330 Hz).
- The held tone: a `pad` (220 Hz, fifth + octave) from the moment both sides have arrived to the end of beat 3.
- Beat 4: a soft `chime` (amber) and a `pop` for the plate.
- The cut: `thud` + `clack`, an outgoing `whoosh`, and a descending `marimba` run, one note every 0.2 s from the
  wave start to the last death, each note's gain = the share of trunk length still lit; a low closing `chime`.
- Measured, never listened to (see the demo's RUN.txt).

## Tuning knobs
- `spec.plan`: `coast`, `wobble`, `bays`, `blend`, `islands`, `isle`, `height`, `regions` (poly, warp, edge),
  `countries`, `outline`, `nodes` (at, box, anchor, island), `lines` (via, bend, start | meet), `net` (speed, hover,
  gap, clear), `cut` (at, wave, speed). Changing nodes or lines changes the hash: re-record `RUN_HASH`
  (`NET_RECORD=1`).
- `spec.glow`: per family core / halo px and gains; `line.dead` (perceived 15 %), `flash`, `flashLen`, `soft`.
- `spec.labels`, `spec.plate`, `spec.caption`, `spec.post.bloom`, `spec.palette`, `spec.lights`, `spec.sound`.

## Good for / avoid for
- Good for: dependence and single points of failure, chokepoints, supply routes, "everything goes through X",
  rival blocs and their networks, cable / pipeline / shipping explainers, any graph whose cut-set is one node.
- Avoid for: real geography (the coasts are seeded fields; there is no projection), bright daytime looks,
  dense networks (beyond ~10 lines the lanes and labels crowd), curved great-circle routes (use flight-arcs).

## Known limitations
- Neutral tone mapping has a strong toe (`out ≈ 6.25·x²` below 0.08): the charcoal ground needs high light levels
  (hemisphere 2.5, key 5.4) to sit at `#2a`, not black. Line cores sit in the curve's shoulder, so "35 %" and "15 %"
  are applied as perceived brightness (linear 0.14 and 0.045).
- Line widths are screen pixels: in close shots the bundle gaps grow while the lines do not (map-graphics style,
  not physical tubes). Lines do not cast shadow-map shadows; the slab glow ribbon stands in for their light.
- Lanes are optimised per corridor; the router supports one elbow per leg only (plan routes with waypoints or
  more nodes for anything fancier). The choke check is on the line graph, not on geometry.
- Saturated colour peaks at ~12 % of pixels in the beat-3 push-in (strict count including dim glow); ~4–9 % elsewhere.
- Labels lie flat on the map: readable within the 28–33° oblique range used, foreshortened beyond.
