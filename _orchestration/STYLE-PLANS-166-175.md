# Style plans 166–175: maps and journeys (written 2026-12-07, run 8)

Ten new styles. The owner asked on 2026-12-07 for "3D styles that really center around travel: different ways to visualize
maps and journeys on maps". One agent builds one style, four at a time, on the M1 MacBook Pro, straight onto Panther.
Builders: Opus 5.5 at extra-high effort. Orchestrator: Claude (the session that ran 85–100 and 113–124).

A builder needs: `BUILDER-BRIEF.md`, "Rules for every builder" in `STYLE-BRIEFS-91-100.md`, "Rules for this run" in
`STYLE-PLANS-113-124.md`, then **"Run 8 rules" below (they win where they differ)** and its own section.
Ignore the paths, the `run.sh` wrapper and the `prior/` folder named in the run 6 and run 7 documents: those were for another machine.

## Run 8 rules (these override the older docs)

- **Paths.** `SK` = `~/Library/CloudStorage/Dropbox/D Second Brain/Skills/3d-style-atlas`.
  `PILOT` = `/Volumes/Panther/3D Style Atlas`. Your demo is `PILOT/NN-<id>/`. Call `node "$SK/scripts/build.mjs"` and
  `check-frames.mjs` directly (no wrapper). Up to four builders share the machine: use 10-minute timeouts.
- **Write only** inside `SK/styles/<id>/` and `PILOT/NN-<id>/`. Temp files go inside your own project folder and are removed
  when done. Nothing in `/tmp`. No kit, script or reference edits, no installs or downloads, no git, no index or gallery
  scripts, no preview servers, never kill a process you did not start.
- **Topic = the map idea itself**, built as storyboarded: beat times, labels word for word, title, look, mechanic.
  Every label is 26 characters or fewer (checked). Change one only if it cannot be made readable, and say so.
- **Geography.** No map files, tiles, images or downloads: everything is drawn in code.
  - Styles marked *fictional* invent their land with a seeded planner. Invented place names only, or none.
  - Styles marked *world* (166, 170, 175) use a hand-typed, simplified table of real coastlines as lat/lon points
    (roughly 250–450 points for the continents and big islands; recognisable, not accurate). File name `world-outline.js`,
    Node-safe, exporting plain arrays. **166 writes it first. 170 and 175: if `SK/styles/flight-arcs/world-outline.js`
    exists, copy that file into your own style folder (copy, never import across styles) so all three share one world.**
    `STYLE.md` must say "stylised coastlines, not for navigation". Check a still: the continents must be recognisable.
  - Cities in *world* styles sit at their real lat/lon. No on-screen distances, times, speeds or other numbers unless the
    section asks for them. Compass letters (N, E, S, W) are fine.
- **Captions:** cap height at least 3 % of frame height, bold, on a contrasting plate, in ONE fixed region for the whole
  demo, never in the top-left 140 × 110 px (the reels put a number badge there), exactly one label visible at every
  instant 0–15 s, each fully readable for 1.5 s or more, never covered by the subject. Check the middle of camera moves.
- **A label never runs ahead of its picture. A reveal is never visible before its beat** (hide it, do not just dim it).
- **A map must look like a map, and be three-dimensional.** Paper has thickness, curl and a shadow; land has relief or
  raised detail; the camera moves in depth. A flat full-screen 2D graphic is a failure even if it is pretty.
- **Fill the frame; bright by default.** The map fills the width as well as the height in every shot, including the final
  wide. Something moves in the first second. The named wow moment lands and reads in a 640 px still.
- **Fine detail bloats the MP4.** Hatching, stipple, tiny lettering and dense grids cost megabytes: keep them coarse, keep
  them still where you can, and expect to need CRF 24–26 if you use them.
- **No hands, no people, no characters, no brands, no real map-app or airline look-alikes.** Tools move on their own.
- **Planner first, Node-safe, seeded; nothing steps in `renderAt(t)`.** Precompute under ~3 s at load. Where picture
  (Chrome) and sound (Node) depend on the same decision, derive it from integer or table data, or compare fingerprints.
- **Done** = build exit 0, lint 0 errors and 0 warnings, `determinism: OK`, `deep self-check: OK`, mp4-vs-code OK, audio
  max between −1 and −3 dBFS and mean between −20 and −28 dB, MP4 15.000 s and 12 MB or less (CRF 26 at most), `STYLE.md`
  honest with a `Motion type:` line, `renders/checks/RUN.txt` and stills left in the project.
- **Report** in the brief's format, under 250 words, name the weakest still honestly, quote BOTH audio levels (sfx.wav
  and the rendered MP4, max and mean), and state "not watched in motion; audio measured, not heard."

| # | id | Demo title | Signature mechanic | Land | Motion type |
|---|---|---|---|---|---|
| 166 | flight-arcs | The short way is curved | great-circle arcs lift off a globe between cities | world | Exact geometry |
| 167 | treasure-map | X marks the spot | an inked dashed trail draws itself and landmarks rise from the parchment | fictional | Exact plan |
| 168 | trail-profile | The climb, laid bare | a curtain hangs under a mountain trail and unrolls into its elevation profile | fictional | Exact plan over seeded terrain |
| 169 | folding-map | Unfold the road ahead | a paper road map unfolds on rigid creases and refolds with the route on top | fictional | Exact fold kinematics |
| 170 | map-projection | Flattening the globe | a globe is slit and unrolled flat; equal circles stretch near the poles | world | Exact morph |
| 171 | isochrone | How far can you get? | travel time floods outward along a road network in coloured bands | fictional | Precomputed shortest paths |
| 172 | nautical-chart | Sailing into the wind | a ship tacks upwind across a sea chart; brass dividers step off the track | fictional | Exact plan |
| 173 | strip-map | Straighten the road | the whole map bends like rubber until a winding road is a straight line | fictional | Exact warp |
| 174 | sat-nav | Missed the turn | a route line through a 3D city is recomputed the moment a turn is missed | fictional | Precomputed shortest paths |
| 175 | day-night-map | Chasing the sun | the day-night edge sweeps a world map while a westbound plane stays in dusk | world | Exact sun geometry, staged speeds |

Default beat starts are 0.0 / 3.0 / 6.0 / 9.0 / 12.0.

---

## 166 · flight-arcs — "The short way is curved"

**Look.** A large matte desk globe that fills the frame: pale blue-grey ocean, warm cream land raised a hair above the sea
with a soft edge shadow, thin graticule, bright studio light. City pins are small brass studs. Routes are glowing
orange-coral tubes that lift off the surface, highest at mid-route. A tiny white plane rides the leading end of each arc.

**Mechanic and planner.** `arcs-plan.js`: cities as lat/lon; each route is the great circle between two cities (slerp of
unit vectors), lifted by `h = k · sin(π·u)` scaled with angular length. Arc growth is a function of t per route (start
time, duration from angular length). Beat 4's network is 40–60 routes among ~24 real cities, picked by a seeded rule
(no duplicates, staggered starts). Also writes `world-outline.js` (see Run 8 rules) and draws land from it onto the
globe texture (canvas, equirectangular) plus a slight raised shell or normal detail.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | Two cities on a globe | Globe turning slowly; two studs pulse (a northern Atlantic pair). |
| 2 | 3.0 | The short way is curved | One arc grows between them, plane at its tip; camera swings to look along it. |
| 3 | 6.0 | Over the pole, not across | A second, long route (northern America to eastern Asia) arcs up over the Arctic; camera rises over the pole to show it is the straight line. |
| 4 | 9.0 | Add every route | The network blooms, arcs staggered, globe rotating a third of a turn. |
| 5 | 12.0 | The world, stitched by air | Slow hero orbit, all arcs glowing, planes still gliding. |

**Camera.** Always close: the globe is wider than the frame height. **Sound.** Soft pad, a rising whoosh per arc (pitch
from arc length), a bright chime at each landing, a wash for the bloom. **Wow.** Beat 3: seen from above the pole the
"curved" route is plainly the shortest. **Watch out for.** Dark globe in a dark room (keep it daylight-bright);
unrecognisable continents; arcs too thin to read at 640 px; back-of-globe arcs showing through (depth test on).
**Differs from.** tiny-planet (a walkable world), city-lights (totals), star-chart (sky).

## 167 · treasure-map — "X marks the spot"

**Look.** A thick hand-made parchment on a dark plank table, edges torn and slightly curled, warm lantern-side light
with real shadows. Sepia ink island with hatched shore, a compass rose, a sea serpent-free plain sea (no characters).
The trail is fat red-brown ink dashes. Landmarks are flat ink drawings that stand up as small paper cut-outs.

**Mechanic and planner.** `trail-plan.js`: seeded island outline (noise-perturbed blob), four landmark sites, a smooth
trail spline through them; dashes are placed by arc length and appear when the pen tip passes (`s(t)`), each with a
small ink-bloom scale-in. A landmark hinges up from flat to standing when the tip arrives (ease with one overshoot,
closed form). The X is two brush strokes, then a red wax-like blot.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | Start at the old oak | Close on the shore; an oak cut-out stands up; first dashes ink in. |
| 2 | 3.0 | Twenty paces to the creek | Camera tracks the dashes to a blue ink creek that floods along its channel. |
| 3 | 6.0 | Round the skull rock | Trail curls round a rock cut-out that rises as it passes. |
| 4 | 9.0 | Through the palm grove | Five palm cut-outs pop up in sequence along the trail. |
| 5 | 12.0 | X marks the spot | The X is struck in two strokes; camera lifts to show the whole island and trail. |

**Camera.** Low travelling shot following the pen tip, then a rising pull-back. **Sound.** Quill scratch ticks per dash,
a wooden knock per pop-up, water trickle for the creek, two drum hits and a chime for the X. **Wow.** The flat drawings
standing up out of the paper as the trail reaches them. **Watch out for.** Brown on brown (keep the parchment pale and
the ink dark); dashes too small in the final wide (thicken with camera distance); empty opening.
**Differs from.** paper-pop-up (a book), evidence-board (cork and thread), ink-wash (painting).

## 168 · trail-profile — "The climb, laid bare"

**Look.** A bright tabletop terrain model: pale green lowlands to grey rock to white summits, crisp raking sun, soft
contour banding. The trail is a bold orange line with small cairn posts. The curtain is a translucent sheet hanging
from the trail down to a flat base level, coloured by slope (green gentle, amber steady, red steep).

**Mechanic and planner.** `terrain-plan.js`: seeded heightfield (ridged noise, one valley, one saddle); trail found by a
least-cost path on the grid with a slope penalty, then smoothed, so it switchbacks on the steep face. Curtain = quad
strip from trail height to base. Unroll: each curtain column moves from its map position to `(s, 0)` on a chart plane,
with a wave-front along `s` driven by t (pure function). Slope from finite differences along `s`.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | A trail over the ridge | Orbit of the terrain; trail draws from the valley floor. |
| 2 | 3.0 | Follow it up the valley | Low chase along the trail through the switchbacks to the saddle. |
| 3 | 6.0 | Drop a curtain below it | Curtain falls from the trail to the base, column by column. |
| 4 | 9.0 | Flatten it: the profile | Curtain peels off the mountain and unrolls into a flat profile standing in front of the model. |
| 5 | 12.0 | Steepest part, in red | Profile fills the frame; the red stretch pulses and the matching trail section lights on the model behind. |

**Camera.** Orbit, chase, then a front-on hero of the profile with the model still visible. **Sound.** Wind pad, boot-step
ticks along the trail, a cloth swish for the curtain, a paper snap when flat, one low note for the red stretch.
**Wow.** Beat 4: the curtain leaving the mountain and straightening into the chart. **Watch out for.** Profile too thin
(exaggerate height ×2–3 and say so in STYLE.md); a muddy terrain (keep it pale); the model shrinking in the final shot.
**Differs from.** topo-stack (stacked plywood layers), weather-map, tiny-diorama.

## 169 · folding-map — "Unfold the road ahead"

**Look.** A printed paper road map on a light wooden table in daylight: cream paper with visible thickness, soft creases
that catch the light, pastel land, blue lakes, white and yellow roads, small invented town dots (no readable names
needed). A fat translucent yellow-green highlighter stroke for the route, a red map pin for "you are here".

**Mechanic and planner.** `fold-plan.js`: the sheet is a 4 × 2 grid of rigid panels. Fold order: accordion across the four
columns, then one half fold. Each crease angle is a pure function of t (staggered, eased), and panel transforms are
composed along the hinge chain so nothing interpenetrates (small paper-thickness offsets). The map artwork is one
canvas texture split by panel UVs; roads from a seeded network; the route is a shortest path between two towns. The
highlighter grows by arc length. Refold: a different order that leaves the route's panel facing up.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | A map, folded small | The folded packet lands and rocks slightly; the cover panel faces up. |
| 2 | 3.0 | Open it: panel by panel | Half fold opens, then the accordion springs out; camera pulls back with it. |
| 3 | 6.0 | Mark where you are | Red pin drops into a town; a ring ripples out. |
| 4 | 9.0 | Highlight the way | Highlighter stroke runs along the roads to the far town; camera follows. |
| 5 | 12.0 | Fold it: route on top | The sheet refolds so the highlighted panel ends on top, filling the frame. |

**Camera.** Close three-quarter view; always fills the width. **Sound.** Paper rustle and crisp crease snaps on each fold,
a pin tick, a felt-tip squeak sweep, soft pad. **Wow.** Beat 2: the accordion springing open, creases catching light.
**Watch out for.** Panels passing through each other; a flat-looking sheet when open (keep ~6–10° residual crease
angles); fine road detail bloating the file. **Differs from.** origami, paper-pop-up, subway-map.

## 170 · map-projection — "Flattening the globe"

**Look.** A paper-skinned globe on a bright neutral studio sweep: pale ocean, coloured land, a regular grid of bold
orange discs of equal size on its surface (about 30° apart). Scissor line shown as a dashed red meridian. Unrolled, it
is a sheet of paper with slight thickness, curl and a drop shadow.

**Mechanic and planner.** `projection-plan.js`: one mesh, vertices indexed by (lat, lon). Position = blend of three exact
shapes by t: sphere → cylinder wrapped round the equator (opened at the cut meridian) → flat plane (unroll by reducing
curvature: radius → ∞ with arc length preserved along the equator), then a final latitude stretch from equirectangular
toward Mercator (clamped at ±75°). Discs are part of the texture, so they deform with the mesh; also compute each
disc's exact stretch factor for the sound and a highlight. Copy `world-outline.js` from flight-arcs if it exists.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | A globe will not lie flat | Globe spins; the equal discs are plainly the same size everywhere. |
| 2 | 3.0 | Slit it along one line | The dashed meridian is cut pole to pole; the edges lift slightly. |
| 3 | 6.0 | Unroll it into a sheet | The skin opens round the back and unrolls flat toward the camera. |
| 4 | 9.0 | The top and bottom stretch | The sheet stretches upward; polar discs balloon into big ovals while equator discs stay small. |
| 5 | 12.0 | Every flat map bends truth | Hero of the flat map; a small ghost globe sits beside it, a far-north land outlined on both for comparison. |

**Camera.** Front three-quarter, slowly centring as it flattens. **Sound.** Pad, a scissor snip run, a long paper unroll,
a rising stretch tone tied to the stretch factor, a soft chord at the end. **Wow.** Beat 4: the equal discs ballooning
near the poles. **Watch out for.** Mesh tearing or texture seam at the cut; the unroll reading as a fade (it must be a
continuous bend); the flat map not filling the frame. **Differs from.** tiny-planet, tessellation-morph, origami.

## 171 · isochrone — "How far can you get?"

**Look.** A clean architectural town model seen from a raised angle in bright light: white ground, pale grey low blocks,
roads as slightly sunken channels (wide for the fast road, narrow for streets), a glossy blue river with one bridge.
Travel time is a coloured liquid light filling the road channels and spilling into the blocks beside them: five bands,
yellow → orange → coral → magenta → violet.

**Mechanic and planner.** `reach-plan.js`: seeded road graph (irregular grid, one diagonal fast road, a river crossing
only at the bridge); edge time = length / speed class; Dijkstra from the start pin gives arrival time at every node,
interpolated along edges. At time `τ(t)` every road segment is filled up to where arrival ≤ τ. Blocks take the band of
their nearest road point. Integer-quantised times so Node and Chrome agree; fingerprint the arrival table.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | One town, one starting pin | Orbit of the white town; a pin drops and pulses. |
| 2 | 3.0 | Spread out along the roads | Yellow floods outward along every street from the pin. |
| 3 | 6.0 | Fast roads reach farther | The front races along the wide road; the shape grows a long arm. |
| 4 | 9.0 | The river blocks the east | The flood stalls at the bank, squeezes over the one bridge and fans out late. |
| 5 | 12.0 | Bands of equal travel time | Blocks take their band colours; top-down-ish hero of the banded town. |

**Camera.** Raised orbit, a push toward the bridge in beat 4, wide hero. **Sound.** Soft pad, a filling shimmer whose
pitch follows τ, ticks as the front crosses junctions, a held note at the river, a five-note rising run for the bands.
**Wow.** Beat 4: the colour piling up at the river and pouring through the single bridge. **Watch out for.** Pale on
pale before the colour arrives (give blocks real shadows); colour only on thin lines (it must spill into blocks);
roads too fine for the encoder. **Differs from.** subway-map, percolation, circuit-board, thermal-camera.

## 172 · nautical-chart — "Sailing into the wind"

**Look.** A sea chart on a chart table: off-white paper with pale blue shallows, buff land, a large compass rose,
straight rhumb lines, a few coarse depth marks (dots, not numerals). On it, a small wooden model ship with two cream
sails, brass dividers, and a row of little wind-arrow pennants. Warm brass-lamp light, bright paper.

**Mechanic and planner.** `tack-plan.js`: wind blows straight from the island toward the harbour. The ship cannot sail
closer than 45° to the wind, so the plan is a zigzag of legs at ±45° inside a corridor; leg ends (tacks) are exact
intersections. Ship position, heading and sail side are functions of arc length; at each tack the sails swing across
and the hull heels the other way (closed form). The wake is an ink line drawn behind. Dividers pivot leg over leg along
the straight line for beat 4 (exact step count from an integer table).

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | Harbour to island: upwind | Chart overview; pennants flutter toward the harbour; a straight pencil line is drawn harbour to island. |
| 2 | 3.0 | A sail cannot point there | Ship noses onto the line, sails flap and it stalls; a grey 90° no-go wedge fans out from the bow. |
| 3 | 6.0 | So zigzag: tack and tack | Ship bears away and sails the zigzag, sails swinging across at each tack; inked wake behind. |
| 4 | 9.0 | Dividers step the distance | Brass dividers walk the straight line while the ship keeps tacking. |
| 5 | 12.0 | The crooked way gets there | Ship reaches the island; wide shot of straight line and zigzag together. |

**Camera.** Low over the paper, following the ship, then a rising wide. **Sound.** Creaking-rope ticks, a canvas snap at
each tack, a tap per divider step, a bell at arrival, sea pad. **Wow.** Beat 3: the sails swinging across and the hull
heeling at each tack. **Watch out for.** Ship too small (it should be about a tenth of the frame width in the chase);
the no-go wedge unclear; fine rhumb lines shimmering. **Differs from.** ship-in-bottle, weather-map, treasure-map.

## 173 · strip-map — "Straighten the road"

**Look.** A soft, slightly rubbery relief map on a pale desk: green fields, darker woods as raised tufts, a blue river,
a bold red road winding in an S through the land with five landmark models beside it (bridge, church tower, windmill,
water tower, lighthouse), all chunky and simple. Bright, even light.

**Mechanic and planner.** `strip-plan.js`: road centreline as a smooth spline; every map vertex gets road coordinates
`(s, d)` (arc length along the road, signed distance from it) by nearest-point search at load. Warp(w): position =
mix(original xy, (s − s_mid, d), ease(w)), with heights kept. Landmarks ride the same warp and stay upright. Beyond a
distance limit the land fades into a ribbon edge so the far field does not fold over itself (clamp d, check for
flipped triangles in the planner and report the count: it must be 0).

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | A winding road on a map | Orbit of the map; a small red car model runs the bends. |
| 2 | 3.0 | Pull it straight | The road's two ends are pulled apart; the map starts to flex. |
| 3 | 6.0 | The land bends instead | Full warp: fields, river and woods shear and swing as the road becomes a line. |
| 4 | 9.0 | Landmarks line up in order | Camera slides along the straight ribbon; each landmark hops as it passes. |
| 5 | 12.0 | One road, read like a list | The ribbon turns to run across the frame; five landmarks in a row; a ghost of the original S map sits small above. |

**Camera.** High three-quarter, then a side slide, then front-on ribbon filling the width. **Sound.** Rubber-stretch
rising tone tied to w, a soft thud when straight, five marimba notes for the landmarks, pad. **Wow.** Beat 3: the whole
countryside bending like rubber. **Watch out for.** Mesh folding over itself; the final ribbon being a thin strip in an
empty frame (make it wide: clamp d generously and tilt the camera); the warp reading as a cross-fade.
**Differs from.** subway-map (schematic network), tessellation-morph, conveyor-factory.

## 174 · sat-nav — "Missed the turn"

**Look.** A bright daytime 3D city: pale blocks with soft pastel roofs, light grey streets, green park squares, a river
edge. The route is a thick glowing blue ribbon lying on the streets; the vehicle is a white arrowhead puck. Turn cue is
a big white arrow chevron standing at the junction. Original look: no interface chrome copied from any app.

**Mechanic and planner.** `route-plan.js`: seeded street grid with some blocked streets and one-way-free simplicity;
shortest path A from start to goal by Dijkstra. The puck follows A, then at the second turn deliberately carries
straight on. From the first node after the miss, shortest path B to the goal is computed. The old ribbon beyond the
miss greys and retracts; B draws from the puck by arc length. Puck motion is a pure function of t along a
concatenated polyline with eased corners. Fingerprint both paths (integer node lists).

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | The route: a blue line | High view of the city; the blue ribbon draws from start to a flag at the goal. |
| 2 | 3.0 | Turn left at the corner | Camera drops behind the puck; it takes the first turn under a chevron. |
| 3 | 6.0 | Missed it | Next chevron points left; the puck sails straight through; chevron flashes amber, ribbon behind greys. |
| 4 | 9.0 | A new route, at once | Camera lifts; the grey ribbon retracts and a fresh blue ribbon snaps out from the puck to the flag. |
| 5 | 12.0 | Still gets you there | Puck runs the new route and reaches the flag; wide hero with old (grey ghost) and new (blue) routes. |

**Camera.** High wide, low chase, lift, wide. **Sound.** Soft drive hum, a two-note cue at each chevron, a low "wrong"
note at the miss, a quick rising run for the new route, a chime at the flag. **Wow.** Beat 4: the new route snapping
out across the city. **Watch out for.** Blocks hiding the puck in the chase (keep blocks low: 1–3 storeys); ribbon
z-fighting with the street; a dark or grey city (keep it sunny). **Differs from.** subway-map, circuit-board,
city-lights, isochrone (171 floods every road; this draws one path and replaces it).

## 175 · day-night-map — "Chasing the sun"

**Look.** A large world map as a thick slab on a wall, lit so the map itself carries the light: the day side is a bright
pastel map, the night side deep blue with small warm city lights, and the edge between them is a soft orange-pink
dusk band. A small white plane model with a short shadow flies just above the surface.

**Mechanic and planner.** `sun-plan.js`: equirectangular map. The sub-solar point is (declination fixed near +10°,
longitude moving west with t). A point is lit when `sin(lat)·sin(dec) + cos(lat)·cos(dec)·cos(lon − lonSun) > 0`;
the dusk band is a smooth step around 0. That is exact; do it in the map's shader or per-vertex colour. City lights
(real lat/lon, ~60 cities) fade in below the edge. The plane flies a high-latitude westbound great-circle-ish leg whose
ground speed is staged to match the edge's westward speed, so it stays in the dusk band from take-off to landing.
Copy `world-outline.js` from flight-arcs if it exists. STYLE.md states that the speeds are staged.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | Half the map is night | The whole map; the curved night shadow covers the right half, city lights glinting. |
| 2 | 3.0 | The edge sweeps westward | The dusk band slides west; lights come on behind it. |
| 3 | 6.0 | A plane leaves at sunset | Push in on a northern city in the dusk band; the plane lifts off. |
| 4 | 9.0 | Flying west, dusk lasts | Camera tracks the plane west; the dusk band travels with it while the map scrolls beneath. |
| 5 | 12.0 | It lands: still sunset | Plane descends at a far-west city, still in the orange band; pull back to the whole map. |

**Camera.** Wide, push in, tracking, pull back; the map always fills the width. **Sound.** Warm pad whose brightness
follows the sun, a soft engine tone for the plane, tiny ticks as city lights come on, a chime at landing.
**Wow.** Beat 4: the plane holding its place in the sunset band while the night chases it. **Watch out for.** The night
half too dark to read as a map (keep land visible in blue); a straight vertical edge (the edge must be the real curved
shape); the plane too small. **Differs from.** city-lights (totals at night), weather-map, sundial (150).
