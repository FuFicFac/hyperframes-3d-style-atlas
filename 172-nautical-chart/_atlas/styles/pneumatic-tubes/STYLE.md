# Pneumatic Tubes (`pneumatic-tubes`)

A bright cutaway of a cream 1930s-style office wall, three floors high: sage wainscot, walnut trim, warm globe sconces,
framed notice panels and floor slabs cut open as sections. In front of the wall run glass message tubes (a Fresnel glass
shader, no transmission pass) with brass couplings and slab collars, on octilinear routes with rounded bends: a riser from
the floor-1 sending desk, a brass diverter box with a glass front and a coral flap, a left and a right branch to floor-3
catch trays, and an express line behind the diverter. Teal clear-coated capsules with felt rings and a knurled brass lid
carry a rolled memo. Air is drawn as blue chevrons and a pale pressure column in the tube below the capsule. Neutral tone
mapping, one soft PCF key, light bloom. Demo: `3d-style-atlas-125-149/137-pneumatic-tubes/` ("Messages by air").

Motion type: exact routing, art-directed timing. Routes are exact octilinear polylines (kit `pathmath.octilinearRoute`,
0.05 m grid, 0.42 m fillets); each capsule's arc length s(t) is a C1 cubic Hermite through hand-set (t, s, v) keys, checked
monotone at load; its pose is route.at(s). The exit from the mouth is a ballistic drop (g = 9.81) into the tray, then an
eased slide with a damped hop. Flap, lid, note unroll, bell and the camera are art-directed functions of t. Air is a
picture, not a flow simulation; speeds and pressures are not those of any real system.

**Good for:** routing and delivery (message queues, packet switching, load balancers, mail, logistics), "how does it get
from A to B", switches and decisions on a path, retro office / infrastructure explainers, anything where a ride along the
path is the payoff.

**Avoid for:** dark or serious topics; dense networks (more than ~4 routes reads as spaghetti on the wall); exact
engineering of real pneumatic systems.

## Files
| File | What it is |
|---|---|
| `spec.js` | palette, materials, wall/floors/slab sizes, the network waypoints, tube/capsule/diverter/note/air sizes, stations, caption, bed |
| `network.js` | the planner (Node-safe): `hermite`, `buildNetwork`, `createPlan`, `DEFAULT_PLAN`, `fingerprint` |
| `style.js` | `createStyle`: props `building`, `system(plan)`, `capsule`, `note`, `caption`, `tray`, `bell` |

## Planner (`network.js`)
- `buildNetwork(spec)`: routes `hero` (S1 inlet → diverter → left branch → S3 mouth), `right` (diverter → S2), `cross`
  (express line at `network.crossZ`), the junction point and its arc length `sJ`, slab collars (where a route crosses a
  slab face) and couplings every `tube.coupling` m (kept off collars and the diverter box).
- `createPlan(spec, P)`: `heroPose(t)` (cradle → slide → route → fall → land/rest; `dir` = the lid end), `crossPose(t)`,
  `flapAngle(t)` (+A → −A with outBack), `lidState(t)` (twist on, ride, twist off), `noteState(t)` (drop, inside, out,
  unroll), `events` (every sound cue: note drop, lid ticks, seat, slide, launch, couplings, collars, flap, junction, express,
  bends, ride, exit, land, bell, lid pop, unroll) and `times`. Crossing times are bisections on the monotone s(t).
- `fingerprint(plan)`: the demo records it (`PLAN_HASH`) and the page throws if its plan differs from Node's.

## Props
| Prop | Notes |
|---|---|
| `system(plan)` | everything that reads the plan; call `sys.userData.update(t)` |
| `building(net)` | wall, wainscot, rails, notice panels, sconces, slab sections with gaps where tubes pass, station desks |
| tubes | `sweepGeometry` along each route with the Fresnel glass + a faint back-face body; brass couplings with two rings; slab collars; open-end rims |
| diverter | brass back plate + frame + rivets, glass front pane, coral flap on a pin (rotation.z = `flapAngle`) |
| `capsule(material)` | open-top body (inner wall + floor visible), brass dome end, two felt rings, lid group (cap, dome, felt, 14 knurl ribs, grip bar) |
| `note()` | a 2 × `rows` strip; `setUnroll(u)`: flat part hangs from the top edge, the rest is an Archimedean-like spiral (radius linear in length, angle by ∫dv/r) curling back, printed side out |
| `tray`, `bell` | half-pipe catch trough with end stop and stands; wall-bracket bell with a striker swinging on `rotation.z` |
| air | 34 instanced chevrons + an open cylinder "pressure column" from the inlet to the capsule's tail |
| `caption()` | overlay teal enamel sign with a capsule icon; labels flip (one drawn at any instant) |

## Sound palette
Warm pad bed; paper + tick as the note drops in; ticks while the lid twists, a clack as it seats; a servo slide; a whoosh +
low rumble + whir when the air starts; a tick at every coupling and a soft thud at every slab collar the capsule passes (from
the plan's crossing times); a whoosh + heavy clack for the flap; a clack at the junction; a long whoosh for the express
capsule; a whoosh + riser for the ride and short whooshes at bends; a pop at the mouth, thud + clack on landing, a chime
for the bell, ticks + pop for the lid, paper for the unroll.

## Tuning knobs
`network.hero/right/cross` (grid waypoints; keep 45° legs as equal integer steps), `network.radius` (bend fillets),
`tube.coupling`, `capsule.*`, `diverter.angle`, `air.speed/spacing/column`, `note.w/h/rOuter`, `stations.*`. In the demo:
the hero speed keys in `DEFAULT_PLAN.hero` (strings `"J"`, `"J+x"`, `"END"` resolve against the route), `flap`, `cross`,
`noteTop`, `lidRest`, and the camera functions in scene.config.js (`LOAD`, `track`, `SWITCH`/`SWITCH_IN`, `chase`, `HERO`).

## Limitations (met while building)
- The capsule passes through the tube visually only because the glass is transparent; the felt rings do not touch the
  glass exactly, and inside the diverter the hero tube and both branches simply overlap (no modelled Y-fitting).
- The flap is a blade inside the box; it does not physically block the right branch in 3D.
- The express line and the right branch are decoration in the demo (only the express capsule moves on them).
- The rolled note reads as a white cylinder until it unrolls; the memo text is only readable in the last ~1 s.
- The final wide is a medium shot of the arrival desk (note, tray, bell, mouth, lid), so the capsule fills about a quarter
  of the frame width there, not more; a wider network shot would make it a speck.
- The camera is sampled per frame from functions of the plan (451 linear keys); framing is gated by `framingReport`
  (capsule, diverter, tray, lid, bell and note never under the caption, never out of frame).
