# Flow Line (`flow-line`)

**Look.** News-explainer map graphics built as a physical relief model. A dusty, desaturated terrain slab stands in for
satellite imagery: sand in low-frequency patches, pale rock on a ridged range to the north, crease/crest shading
(cavity) for crisp relief, a faint two-scale grain, a deep navy sea along the south edge with a lighter shelf and a pale
surf line (the coastline is analytic, so it never zig-zags). One river runs from a mountain source to the sea in a
carved valley: a thick glowing mid-blue ribbon (bright line down the middle, slow streaks moving downstream, soft halo
plus bloom) lying on a pale dry bed. Small solid blue triangles stand on the banks pointing downstream. Three invented
countries (TAVRO, KELMI, BENNA) meet along the river, split by hairline dark borders draped on the land and named in
big, semi-transparent, wide-tracked white heavy condensed caps that float a little above the ground and cast real
glyph-shaped shadows. Coral dam bars stamp across the river like ticks on a ruler: a flat lake fills behind each one
and the ribbon below steps thinner, the dry bed and the shrinking fertile strip showing what is missing. The upstream
country washes toward cream, the downstream one dims to its own muted tone; one amber ring is saved for the delta.
Neutral tone mapping, light bloom, faint vignette, no grain. Overlay: one flat charcoal caption plate, bottom left,
heavy condensed caps with a small blue flow triangle. Invented land and names only; no numbers on screen.

Motion type: exact flow budget over seeded terrain. `river-plan.js` builds the height field, finds the river as a
least-cost path to the sea, carves the channel and holds an INTEGER budget (100 units at the source; the three dams
keep 35, 25 and 25 for their own countries; 15 reach the sea). Ribbon width = w0 x units / 100, evaluated per pixel in
the shader from the same closed form as `plan.flowAt(s, t)`. Art-directed on top: each dam's cut travels downstream as
a front at a constant 2.6 m/s (a picture of "less arrives later", not hydraulics), the lakes (a flat level 4.5 cm
above the river, 0.85 m long, a seeded two-lobe shore clipped by the real terrain), the draw speed, the pops, the
camera. It is a diagram of upstream control, not a hydrological model.

## Planner (`river-plan.js`; `style.plan` / `style.motion`; THREE-free, Node-safe, imports kit/noise.js + kit/time.js)
| call | what |
|---|---|
| `createRiver(spec.plan, timing)` | 3 cm height grid over a 22.5 x 17.7 m slab: coastal plain rising inland from a wavy analytic coast, ridged range (crease rounded), a broad valley trough + narrow thalweg along a seeded guide (never deep enough to let the sea in), low hills, soft fbm. Least-cost path (8-neighbour Dijkstra on the 6 cm sub-grid; cost = length x (flat + low x height) + rise x uphill) from the source to the first sea cell, extended past the coast, Chaikin + box-filtered (arithmetic only), resampled at 1 cm. Water level = running minimum of the ground along the path, box-filtered, monotone. The channel is carved by stamping every station's profile into an envelope (dry bed 6 mm under the water, banks, an outer wall that starts flat and rises without bound so no cliff is left), then ground = smooth-min(land, envelope); the nearest station of each cell is kept. Two borders cross the river exactly once (checked), country per cell, name footprints checked to stay on land in their own country, dam stations at the straightest reach near their target, bank markers every 0.38 m (alternating banks, clear of dams and borders), integer budget checks, FNV `hash`. |
| `flowAt(s, t)`, `widthAt`, `frontAt(k, t)` | the budget at arc length s and time t (exact integers once every front has passed). |
| `drawS(t)`, `popScale(m, t)`, `damPose(d, t)`, `lakeK/lakeY(k, t)`, `wash/dim/markerDim(t)` | every timed thing as a pure function of t. |
| `events()` | SOUND: draw start/end, the mouth, every marker pop, dam drop/land/lake, each cut reaching the sea, wash, dim, ring. |
| `pointAt(s)`, `tangentAt(s)`, `heightAt(x, z)`, `countryOf(x, z)`, `coast`, `borderLines`, `names`, `markers`, `dams` | geometry for props, camera keys and gates. |

Demo numbers (from the run): grid 751 x 591, river 9.52 m (coast at 9.03 m), 17 markers, dams at s = 1.63 / 3.18 /
5.48 m; planner ~0.6 s in Node; hash `f7120125` recorded in `scene.config.js` and checked in Node and in the page.

## Props (`style.props`)
| prop | what |
|---|---|
| `terrain(plan)` | one indexed mesh from the grid (sea floor flattened under the water line); vertex colours = patches, rock, steep, beach, dry bed, cavity; patched MeshStandardMaterial adds the two-scale detail texture, the analytic sea + shelf + surf line, the fertile strip (as wide and as green as `flowFracSoft(s)`), and per-country wash / dim (one-hot country attribute). `update(t)`. |
| `river(plan)` | ONE strip (two vertices per 1 cm station, wider near dams). Vertex shader: behind each dam the strip stands at the lake level. Fragment shader: the flow budget, round draw head, halo, core line, streaks, lake extra width (seeded lobes, deeper tint), fade into the sea. `update(t)`. |
| `markers(plan)` | InstancedMesh of extruded triangles (shadows on), soft outBack pop in downstream order, then a step back to their own muted mid-tone. |
| `dams(plan)` | coral rounded bars: 0.22 s drop, squash on landing, a coral landing ring (no depth test). |
| `borders(plan)` | kit `screenLines`, 2 px, opaque charcoal (overlapping caps never bead), draped 1.6 cm above the land. |
| `names(plan)` | canvas labels lying flat, turned to `plan.nameYaw`; an invisible alpha-tested twin casts the glyph shadow (three copies the caster's alphaTest into the depth pass, so the visible soft label could only cast its rectangle). |
| `deltaRing(plan)` | the amber accent at the mouth (last beat only). |
| `caption()` | overlay plate; `show(labels, t, { pop })`: the new label replaces the old AT its beat and pops in (10 px rise + fade from 60 %, 0.25 s) — exactly one label at every instant. |

## Signature motion
- The ribbon draws from the source to the sea at an even speed over the dry bed (the valley shows where it will go).
- Bank triangles pop in downstream order (first one at the beat).
- A coral bar drops across the river, a lake fills behind it, and the thinner flow travels down to the sea; then
  another, and another. The upstream country brightens; at the end the downstream one dims and an amber ring marks
  the thread at the delta.
- Demo camera: oblique (55-68 deg), diagonal bearing for the wide shots (the river crosses the 16:9 frame), a slightly
  turned bearing for the close dam shots so the upper river never runs through the badge corner, settling to a near
  top-down hero. `scene.config.js` replays the rig: the slab covers the frame at every sample, `framingReport` keeps
  each beat's subject inside the window and clear of the caption + badge, and a corner check keeps the river, lakes,
  dams and markers out of the top-left 150 x 120 px. Wide shots are fitted with `framing.fitShot`.

## Sound palette (all from the plan)
- Water bed: a `pad` (110 Hz, fifths) in four segments, each darker and quieter after a dam lands; a `rustle` babble
  every 0.42 s whose gain follows the flow reaching the sea and whose pitch rises as it thins.
- Draw: a long soft `whoosh`, a `bubble` when the head reaches the mouth. A `tick` per marker pop (pitch along s).
- Each dam: a short `whoosh` drop, a `thud`, a low `rumble`, a slow `whoosh` pour as the lake fills.
- Wash: a quiet `riser`; dim: a low dark `pad`; the ring: one quiet `marimba` note.
- Measured, never listened to.

## Tuning knobs
- `spec.plan`: `map` (slab, cell), `sea`, `plain`, `mountains`, `hills`, `valley` (guide, trough, thalweg), `search`,
  `path`, `channel`, `fertile`, `ribbon` (w0, taper), `budget` (start + dams: at, keep, country — integers),
  `front` (speed, soft), `reservoir`, `borders`, `markers`, `nameYaw`, `names`. Changing terrain or path changes the
  hash: re-record `RUN_HASH` (run with `RIVER_RECORD=1`).
- `spec.look`: patches, rock, cavity, detail grain, fertile strip, wash/dim, river (halo, streaks, lake tint), dam,
  border, names (size, tracking, opacity), ring. `spec.caption`, lights, post.

## Good for / avoid for
- Good for: upstream / downstream dependence, shared rivers and water rights, any budget split along a chain (supply
  lines, pipelines, bandwidth along a route), "each stop keeps a share", choke points, before/after of a flow.
- Avoid for: real rivers, countries or volumes (all invented; the shares are design numbers), many rivers at once,
  dark or night looks, close macro shots of the ground (the satellite stand-in is a 3 cm vertex field: soft up close).

## Known limitations
- The ground is a 3 cm vertex-colour field with a grain texture; at the close dam shots (~5 m) it reads soft.
- Lakes are part of the ribbon (a raised strip with a seeded shore), clipped by the terrain: at the grid's resolution
  a shore can show small steps where it meets a bank.
- The narrowing front is a constant-speed picture device, not routed water; the delta is a single mouth with a fan.
- Labels lie flat at one bearing (`nameYaw`): in the close shots, which turn ~20 deg, they read slightly rotated.
- The dam landing rings ignore depth by design (a pulse graphic over the banks).
