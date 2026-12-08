# Nautical Chart

A bright sea chart lies on a dark chart table under a warm brass-lamp light from the south-west. The chart is off-white
paper with pale blue shallows hugging every coast, buff land raised a couple of millimetres in relief tiers (with
matching contour lines), a large navy-and-magenta compass rose with straight rhumb lines, coarse depth dots (no
numerals), a dotted depth contour, magenta light flares, a harbour with two breakwaters and an anchor mark, and a ladder
border. The sheet has thickness, curled corners and rolled edges that cast real shadows. On it: a wooden model schooner
(varnished hull, teak deck, two masts, two cream sails on booms, a red burgee), five map-pin pennants streaming
downwind, a pencil that rules a straight graphite line, and a pair of brass dividers that walk that line. A grey 90-degree
no-go wedge fans out from the bow, and the ship's track is inked in crimson behind it.

Motion type: Exact plan with art-directed timing. The course is exact geometry: legs at exactly +-45 degrees to the wind
inside a corridor of half-width w = straight distance / (2 x tacks); each tack point is the exact intersection of a leg
with a corridor edge, so the last leg lands exactly on the island end of the line; corners are exact circular fillets.
The ship's arc length is a chain of cubic Hermite segments through hand-set table times (bear away 6.0 s, tacks 7.05 /
8.65 / 10.25 / 11.85 s, arrival 12.75 s), slowing at each tack. Heading is the path tangent; heel = -H sin(2 yaw) scaled by
speed and boom angle = -B tanh(yaw / w) are closed forms chosen to look right (not a sailing-physics model: no
apparent wind, leeway or real heel dynamics). Sail camber, luffing flutter, pennant and burgee flutter are art-directed
sine waves of t. The dividers are a rigid isosceles pair; each step is a half turn about the planted point with a
sin-shaped lift, 7 equal spans from an integer table. The land is invented by a seeded planner (no place names);
stylised coastlines, not for navigation.

## Good for / avoid for

- Good for: "the direct way is blocked, so go around" stories (constraints, workarounds, iteration), comparing a
  straight-line plan with the path actually taken, measuring and estimating, navigation and route planning, anything
  about wind, sailing, or progress against resistance.
- Avoid for: real geography (the land is fictional; use flight-arcs / map-projection for real coastlines), night or dark
  looks (the chart needs bright paper), dense labelling or numbers (fine lettering bloats the MP4 and is avoided).

## Props (style.props)

| prop | what it is |
|---|---|
| `chart(plan)` | everything below wired to one plan; `update(t)` sets every pose and uniform. Adds itself to the scene |
| `table()` | 4.4 x 3.2 m dark plank plane (`woodTexture`, spec.wood) |
| chart sheet (inside `chart`) | one mesh from the plan's 681 x 461 height grid (curled corners, rolled north/south edges, mainland + breakwaters embossed 2.2 mm, island with two more relief tiers), a 1.2 mm edge wall, a plain underside, and the static art canvas (4080 x 2760 px) |
| pencil line / wake (inside `chart`) | ribbons on the paper revealed by arc length in a patched MeshStandardMaterial (round caps, analytic AA); the pencil ribbon also draws the divider ticks and pricks as they land |
| no-go wedge (inside `chart`) | a fan on the paper: translucent grey fill, dashed 45-degree edges, rim; opens with an outBack, follows the bow, fades in beat 3 |
| `ship()` | lofted hull (texture: planks, sheer stripe, boot top), teak deck, transom, cabin, hatch, two masts with brass caps, booms on pivots, two cambered sails rebuilt every frame from the pose, a burgee; `update(pose, t, groundY)` |
| `pennant(pn, plan)` | brass foot, steel pin, brass knob, an orange pennant flag fluttering toward the harbour (west) |
| `dividersProp(plan)` | brass legs with steel points, hinge disc, screw, handle and ball; placed by the plan's pose (planted foot, direction, lift) |
| `pencilProp()` | hexagonal pencil, sharpened cone, graphite tip, leaning back from the tip |
| `caption()` | overlay plate (bottom-left, exact colours, navy with a brass bar); `show(prev, text, u)` rolls the old line up and out as the new one rolls in, starting AT the beat |

Planner `tack-plan.js` (Node-safe, seeded; `style.plan`): `createTackPlan(cfg)` -> the straight line `H`, `I`,
corridor `w`, exact `corners`, the filleted ship `path` (+ `at(s)`), `sOf(t)`, `shipPose(t)` (x, z, yaw, heel, boom,
fill, luff, pitch), `shipToWorld`, `wakeHead(t)`, `wedge(t)`, `pencil(t)`, `dividers(t)` + `dividerPoints`, `swings`,
`landings`, `tickTimes`, land (`coastXAt`, `mainCoast`, `isle`, `tiers`, `moles`, `landDist`), `dots`, `pennants`,
`paper` (lazy height grid, `heightAt`), `events()`, `fingerprint()` and `checks` (ship never touches land; dividers
never come within 1.2 cm of the ship: measured 6.2 cm minimum; corridor ends exactly on the line). The demo records
`fingerprint()` and throws in Node or Chrome if they differ (`NAUTICAL_RECORD=1` to re-record after changing timings).

## Signature motion (the demo, 15 s)

1. 0 s "Harbour to island: upwind": chart overview; pennants flutter toward the harbour; a pencil rules a straight
   graphite line from the harbour to the island (0.3-2.45 s) and lifts away.
2. 3 s "A sail cannot point there": the camera swoops low to the harbour mouth; the schooner noses onto the line
   pointing straight upwind, its sails luff and ripple, it stalls and drifts back; a grey 90-degree no-go wedge fans
   out from the bow (3.3-4.0 s).
3. 6 s "So zigzag: tack and tack": the ship bears away onto a 45-degree leg; a low chase follows it through two tacks
   (7.05, 8.65 s) where the sails swing across and the hull rolls upright and over to the other side (the wow); the
   crimson wake inks the zigzag behind it.
4. 9 s "Dividers step the distance": brass dividers drop onto the island end of the pencil line and walk it back to
   the harbour in 7 equal spans (one half turn per span, a tick and a prick at every landing) while the ship tacks twice
   more; the swing sides come from a table so the free leg never passes the ship.
5. 12 s "The crooked way gets there": the ship rounds up at the island (12.75 s) and the bell rings twice; the camera
   rises to a wide of the whole chart: the straight ticked line and the inked zigzag together.

## Sound palette

`pad` bed (110 Hz, warm) + a low `rustle` sea wash; pennant flutter `rustle`; a `penScratch` for the ruled line; sail
flaps (`paper`) on the luffing flutter's crests in beat 2; a soft `whoosh` + `tick` as the wedge opens; at the bear-away
and each tack a canvas snap (`paper` with fold, `thud`, `clack`, a short `whoosh`); rope creaks (`clack` + low `tick`)
along the legs; a brass tap (`tick` + high `marimba`) at every divider landing, a faint `whoosh` per swing; two ship's
bell strikes (`marimba` 1046 Hz + `chime`) at arrival; a slow `whoosh` for the rising camera. Every cue comes from
`plan.events()`.

## Tuning knobs (spec.js)

- `art`: canvas px per metre, mottling, shallow band widths/colours, dotted contour, coast/contour/rhumb widths, rhumb
  count and alpha, border ladder sizes, rock marks. `ink`: pencil and wake half-widths, tick size, prick radius.
- `wedge`: radius, fill alpha, edge width, dash length. `ship`: hull length/beam/freeboard/draft, mast positions and
  heights, boom lengths, sail camber and flutter. `pennant`, `dividers`, `pencilProp` dimensions.
- Lights: the `key` stays fairly high from the south-west so shadows fall away from the camera; the hemisphere `fill`
  keeps the paper bright. `caption`: plate, font, roll. `sound` gains.
- Planner (`PLAN_DEFAULTS`, overridable per scene): sheet size and curl, land (coast, bay, moles, island terms and
  tiers, emboss), course (line ends, zigzag start, tack count, first side, fillet radii), ship (start, heel, boom,
  speed at tacks), pennants, compass, dividers (spans, leg, timing, swing sides), all timings.

## Known limitations (hit while building)

- Heel and boom are closed forms of the heading, not dynamics: the hull rolls through upright exactly at head-to-wind
  with no lag; the ship is a waterline model sliding on paper (the hull is sunk into the sheet to its waterline).
- The divider swing sides are hand-picked from a table and checked against this schedule only: a retimed ship needs
  `checks.dividerClearance` re-checked (the scene throws below 1.2 cm).
- The dividers appear at 9.0 s with their legs entering from the top of the frame (no fly-in before the beat); in the
  final wide they stand at the harbour end and overlap the north breakwater on screen.
- The final wide shows a small dark table corner beyond the curled top-right corner (chart covers about 98 % of frame).
- In the final wide the ship is small (about 6 % of frame width); the chase shots carry its detail.
- The chart art (4080 x 2760 canvas) and the height grid are built at page load (about 1-2 s).
- Fonts: caption uses the system stack (Avenir Next / Helvetica Neue); compass letters are Georgia.
