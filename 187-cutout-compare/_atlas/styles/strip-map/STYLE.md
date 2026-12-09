# Strip Map (`strip-map`, #173)

**Look.** A soft, slightly rubbery relief map lying on a pale birch desk in bright, even light: a patchwork of green and
wheat fields with darker hedges, raised low-poly tufts for woods, a blue river in a shallow channel, a sea coast with a
sand strip, and a bold red road with a cream centre dash winding through it in an S. Five chunky toy landmarks stand
beside the road (church tower, windmill with turning sails, stone arch bridge, water tower, striped lighthouse) and a
small red car with a white roof drives it. The map is a thick slab with an olive rubber edge. Fictional land, no names.

Motion type: exact warp (art-directed timing). Every point of the map band has road coordinates (s, d) (arc length,
signed offset); its original position is P(s) + d·N(s). The warp scales every road heading by (1 - e) and
re-integrates the centreline from the fixed midpoint, so e = 0 is the original S and e = 1 is exactly (s - L/2, d), the
storyboard's straight strip; heights are kept. This "unbending" path was chosen over a straight position mix because its
area element (1 - (1 - e)·k(s)·d) stays positive for |d| < 1/k_max, so nothing can fold: the planner checks 49 warp
values (including the overshoot) and reports 0 flipped triangles (minimum area ratio 0.50); a nearest-point check
confirms the band does not overlap itself in the original map. The timing of e(t), the wobble past straight, the car
run and the hops are hand-set closed forms. The inner side of each bend is stretched along the road in the strip (up to
about 7x at the band edge) and the outer side compressed: that is the honest cost of straightening and it shows as long
fields on one side.

## Good for / avoid for
- Good for: route explainers, "what you pass on the way", itineraries, turning a messy path into an ordered list,
  timelines that wander, before/after "simplify it" stories, old road strip maps (one road, landmarks in order).
- Avoid for: networks with junctions (one road only), real geography (fictional land), anything that must keep true
  distances or areas across the road (the strip stretches the inside of bends), long roads with tight hairpins (the
  band must stay narrower than the tightest bend radius).

## Files
- `spec.js` — palette, materials (desk wood, rubber edge, stone, slate, roof, lantern glow, car paint), map painting
  knobs (texture width, hedge width, dashes, casing, banks, sand), ghost card, clamps, caption plate, sound bed.
- `style.js` — `createStyle(stage)`; paints the map canvas from the plan (per-pixel fields/woods, canvas strokes for the
  sea, road and river), builds the warped band mesh (CPU positions + normals per frame), its skirt, the far field (with a
  fragment discard inside the band so the two never overlap), tufts, landmarks, car, clamps, ghost card, caption.
- `strip-plan.js` — the planner (pure, Node-safe): the curvature-defined S road (`ROAD`, `KMAX`, `D`), `lineAt(e)`,
  `pointAt(line, s, d)`, `roadCoords(x, z)` (nearest-point search with straight run-ins), `RECT`, `RIVER`, `COAST`,
  `SEA_POLY`, `WOODS`, `FIELDS`/`fieldAt`, `heightAt`, `bandLayout`, `farLayout`, `tuftPlan`, `flippedCount`, timeline
  `T` with `warpE`, `farFade`, `farSink`, `lift`, `carS`, `hop`, `clampOn`, `ghostOn`, `sailAngle`, and `fingerprint`.

## Props
| prop | what | time hook |
|---|---|---|
| `desk()` | 60 m plane, pale birch boards | — |
| `map()` | warped band (s, d grid 288 × 64) + rubber skirt + far field + wood tufts (band tufts ride the warp) | `userData.update({ line, lift, farA, sink })` |
| `landmarks()` | church, windmill (sails turn), bridge, water tower, lighthouse at plan (s, d); ride the warp upright, turn with the road | `userData.update({ line, lift, t })` (hops from `plan.hop`) |
| `car()` | small red car on the near lane; rides the bridge deck | `userData.update({ line, lift, s, t })` |
| `clamps()` | two bar clamps gripping the road's ends (the visible cause of the pull) | `userData.update({ line, lift, on })` |
| `ghost()` | small framed copy of the original S map (unlit, slightly translucent) | `userData.update({ on, pose })` |
| `caption()` | fixed dark plate, bottom centre, rolling swap | `userData.show({ a, b, u })` |
| `bridge()` … `lighthouse()` | the landmark builders on their own (local x along the road, +z toward it) | — |

## Signature motion
- The map is whole; then the far field (outside the band) fades and sinks while the band lifts and two clamps snap
  onto the road's ends.
- The pull: the S unbends (slow start, faster in beat 3) until the road is a line, overshoots a hair and settles (thud).
  Fields, river, woods and the coast shear and swing with it; landmarks stay upright and turn with the road.
- In the strip, the car drives the road and each landmark hops as it passes (one marimba note each).
- The ribbon turns to run across the frame; a small copy of the original S map appears above it.

## Sound palette
Warm pad bed; a soft whir under the car runs; a whoosh-out and paper rustle as the far field drops; a double clack as the
clamps bite; a rubbery servo tone that rises with the warp plus a riser into straight; a thud and a low plucked "boing"
when the road is straight; five rising marimba notes (C D E G A) for the hops; a chime for the ghost map; a marimba
chord at the end.

## Tuning knobs
`ROAD` (length, end heading `theta`, curvature `ramp`), `BAND.dr` (band half-width as a fraction of the tightest radius;
higher = wider strip but more stretch on the inside of bends), `LANDMARKS` (s, d), `RIVER` control points, `COAST_D`,
`WOODS`, `FIELD` (cell size, rotation, jitter), `HILLS`, `H0`, timeline `T` (`farFade`, `lift`, `warp`, `wobble`, `hops`,
`car1`, `carEnd`, `ghost`, `clamps`), `WARP_POW`; spec `map.*`, `ghost.*`, `clamp.*`, `caption.*`.

## Limitations (met in the demo)
- One road, one band: the strip is the map within ~1 m of the road; the rest of the map (far field) fades away rather
  than warping, because beyond the tightest bend radius the nearest-point coordinates fold.
- The inside of each bend is stretched along the road in the strip (long fields on one side, compressed on the other).
  The river crosses at the S's inflection (zero curvature) so it stays a clean square band in the strip; a crossing on
  a bend fans out (seen in an early pass).
- The landmark order along the road is church, windmill, bridge, water tower, lighthouse (the bridge must sit at the
  inflection, see above), not the order the storyboard lists them in.
- Hills are low (a few centimetres); most of the relief comes from the tufts, the river channel, the slab edge and the
  landmarks.
- The band mesh is rebuilt on the CPU every frame (positions + `computeVertexNormals`, ~19 k vertices): fine at 1080p,
  but it would need a vertex-shader version for much finer grids.
- The ghost map in the final shot is a framed flat card; with the strip filling the lower half, the desk still shows
  at the top corners of the final frame.
