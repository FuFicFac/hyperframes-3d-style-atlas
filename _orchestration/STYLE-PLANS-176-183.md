# Style plans 176–183: news-explainer map graphics (written 2026-12-08, run 9)

Eight new styles. The owner asked on 2026-12-08 to study the map and graphics techniques in Vox's explainer videos and
"recreate some of their styles". The study is `VOX-STYLE-NOTES.md` (four videos, 78 stills, 17 techniques, a ranked
shortlist). These eight are ORIGINAL atlas styles built from those techniques: the grammar is borrowed, nothing else is.
One agent builds one style, four at a time, on the M1 MacBook Pro, straight onto Panther. Builders: Opus 5.5, extra-high.

A builder needs: `BUILDER-BRIEF.md`, "Rules for every builder" in `STYLE-BRIEFS-91-100.md`, "Rules for this run" in
`STYLE-PLANS-113-124.md`, "Run 8 rules" in `STYLE-PLANS-166-175.md` (all of them still apply: paths, write-only-your-two-
folders, captions, planner first, done list, report), then **"Run 9 rules" below (they win where they differ)**, the
technique entries your section names in `VOX-STYLE-NOTES.md`, and your own section.

## Run 9 rules (added to the Run 8 rules)

- **Original, not a copy.** Do not use the word "Vox" or any series name anywhere in code, labels, STYLE.md or file names
  (STYLE.md may say "news-explainer map graphics"). No wordmark or logo in any corner, least of all top-right. No title
  card. No real countries, borders, rivers, companies, documents or events: every place is invented by a seeded planner,
  and place names are invented (short, pronounceable, e.g. "NORVA", "ELMARA", "TESK") or absent. Choose your own actor
  colours from the palette below; do not pair a real country with a colour. No real photos, satellite images or
  engravings: procedural stand-ins only.
- **The shared grammar (this is what makes the eight a family):**
  - *Neutral ground, rationed colour.* The base is charcoal, pale paper-grey, dusty sand or cream. Each actor gets ONE
    saturated hue for the whole demo. One accent is saved for the key moment. Saturated colour stays under about a tenth
    of the frame until the final beat.
  - *Palette to draw from:* charcoal `#262626`–`#303030`, paper-grey `#cfcdc9`–`#e4e3df`, cream `#efe9d6`, sand `#d6ccba`,
    sea navy `#1c2230`; actor hues terracotta `#c2704c`, slate navy `#3f5266`, sage `#689868`, coral `#f0645a`, sky
    `#3d9bcb`, teal `#3c7c6c`; accents amber `#e88a1c`, pale yellow `#e8e696`.
  - *Dim, don't remove.* When the story moves on, earlier elements drop to about 30–40 % strength and stay.
  - *Type.* Names and headings: heavy condensed sans, ALL CAPS, from the system stack
    `"Avenir Next Condensed", "DIN Condensed", "Arial Narrow", sans-serif` at heavy/bold weight. Never download a font.
    Descriptor lines: a regular sans in sentence case. Labels sit on flat solid plates (no border, no gradient) or
    directly on the map with a faint shadow. Two-tier labels (small line above a big name) are welcome.
  - *Motion.* Calm and eased: slow camera drift and dolly (2–4 % over 5 s), lines that draw at an even speed, short
    ease-out pops (0.3–0.4 s) for plates and chips, cross-fades of about 1 s for tints. Nothing bounces wildly or spins.
- **Still a 3D object.** The source look is flat; ours is not. The map is a physical slab or relief model on a table
  under an oblique camera (20–35° off top-down), regions have thickness or relief, labels and plates float a little above
  the surface and cast soft shadows, and the camera move shows parallax. A flat full-screen graphic is a failure.
- **The beat caption** follows the usual caption rules (one fixed region, cap height ≥ 3 % of frame height, bold, on a
  plate, never top-left 140 × 110 px, one at a time) and is set in the same heavy condensed caps as the map labels so it
  belongs to the look. Keep it out of the top-right corner too.
- **Dark-by-design (177, 183):** allowed because the subject glows. It must fill the frame and read in a 640 px still;
  keep the ground charcoal, not black, and give lines real brightness.
- **Numbers.** Step numerals (1–5) are fine. Any count or year on screen must be true of the invented scene or carry a
  small visible "SAMPLE" tag.

| # | id | Demo title | Signature mechanic | From notes | Motion type |
|---|---|---|---|---|---|
| 176 | relief-atlas | One line, two sides | a border draws across shaded-relief paper terrain and each side takes a tint | T7, T8 | Exact plan over seeded terrain |
| 177 | slate-network | Everything routes through one | glowing outlines on charcoal; right-angle links build a web that dies when one node is cut | T1, T4 | Precomputed routes |
| 178 | flow-line | Whoever is upstream decides | a glowing river with downstream arrows; each dam bar thins what reaches the sea | T6 | Exact flow budget |
| 179 | contested-hatch | Claimed by both | two tints flood one valley and resolve into two-colour diagonal stripes with angled plates | T9, T10 | Exact plan |
| 180 | region-lift | Lift it out to look closer | one region rises as a slab and brightens while the rest dims; detail draws on only there | T5, T2 | Exact plan |
| 181 | chip-chain | One product, four places | numbered step chips pop into tinted boxes and a rule and arrow hop between regions | T3 | Exact plan |
| 182 | choropleth-ring | Same map, bigger number | regions fill in waves while a counter ring swaps the old figure for the new | T15 | Precomputed spread |
| 183 | marked-record | What the record says | a paper record on dark: push in, a highlighter bar wipes the key line, a year types on | T11, T12 | Exact plan |

Default beat starts are 0.0 / 3.0 / 6.0 / 9.0 / 12.0.

---

## 176 · relief-atlas — "One line, two sides"

**Look.** A pale paper-grey table map with mottled drafting-paper blotches and a faint graticule. One invented island
fills the frame as crisp embossed relief lit from the upper left; it sits a few millimetres proud of the paper with a
hairline shadow and a thin dark coast edge. Tints are laid like a multiply so the relief shows through: terracotta for
the north, slate navy for the south, untinted cream before the split. Oblique camera, slow dolly.

**Mechanic and planner.** `atlas-plan.js`: seeded island outline and heightfield (ridged noise, one mountain spine);
the border is a least-cost path coast to coast that follows a ridge and a river valley, smoothed; a point-in-side test
(signed distance to the border polyline) gives each land vertex its side. Border progress is a pure function of t at
even speed and ends in a small white bead at each coast. Tints cross-fade per side over about 1 s. Two-scale labels:
a small all-caps name inside the smaller side, a much larger one over the bigger side, floating above the relief.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | An island, drawn in relief | Slow drift over the cream island; mountains read as embossed. |
| 2 | 3.0 | A border draws across it | The near-black line traces coast to coast over about 3 s; white beads land at both ends. |
| 3 | 6.0 | North takes one colour | The north cross-fades to terracotta; its big label fades up with a small upward drift. |
| 4 | 9.0 | South takes another | The south turns slate navy; its smaller label arrives. |
| 5 | 12.0 | One line, two sides | Camera lifts to the whole island; the border line pulses once in amber. |

**Camera.** Oblique 25–30°, continuous dolly, a low pass along the border in beat 2. **Sound.** Soft pad; a pencil-like
scratch tone while the line draws, a bead tick at each coast, a low swell per tint, one amber chime at the end.
**Wow.** Beat 2: the line crawling over the embossed terrain. **Watch out for.** Relief too soft to read at 640 px
(exaggerate and rake the light); tints that hide the relief; pale-on-pale before the tints (keep the coast edge and
shadow strong). **Differs from.** topo-stack (plywood layers), trail-profile (a route and its chart), weather-map.

## 177 · slate-network — "Everything routes through one"

**Look.** A charcoal slab map: land only slightly lighter than the ground with faint hillshade, no sea colour, no
grid. Two invented countries outlined in glowing lines, coral and sky, each with a two-tier label in its own colour.
Between and around them, small outlined node boxes on islands and coasts. Links are thin glowing lines routed with crisp
right-angle elbows, in bundles with fixed gaps, hovering just above the slab so they cast a faint glow on it.

**Mechanic and planner.** `network-plan.js`: seeded coast blobs; 10–14 nodes; one small island node is the choke: every
route between the two rivals' halves passes through it (enforced by construction, verified by removing it and checking
that no rival-to-rival path remains; report that check). Routes are orthogonal polylines (Manhattan routing with lane
offsets so parallel lines never overlap). Each line grows at constant speed from its source. At the cut, every line
that depends on the choke node dims to 15 % in order of distance from it; the rest stay lit.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | Two rivals, outlined | The coral outline strokes on, then the sky one; labels wipe in. |
| 2 | 3.0 | Each builds its own links | Coral lines and sky lines grow outward through nearby nodes. |
| 3 | 6.0 | Both lines meet here | The bundles converge on one small island; camera pushes toward it. |
| 4 | 9.0 | One small island holds it | The island's outline lights amber and gets a cream label plate; everything else dims to 35 %. |
| 5 | 12.0 | Cut it: the web goes dark | The island's light goes out; lines die outward from it in a wave; only local stubs stay lit. |

**Camera.** Oblique, slow push to the island, pull back for the blackout. **Sound.** Low pad; a rising tick per line
segment (pitch by actor), a held tone at convergence, a soft pop for the plate, a descending run as the web dies.
**Wow.** Beat 5: the wave of lines going dark from one point. **Watch out for.** A dark frame with thin lines (lines at
least 4 px with real bloom-like glow; fill the frame); elbows that overlap into a blob; too many nodes to read.
**Differs from.** circuit-board, subway-map, flight-arcs (166: curved arcs on a globe), isochrone.

## 178 · flow-line — "Whoever is upstream decides"

**Look.** A dusty, desaturated procedural terrain slab standing in for satellite imagery: sand and pale rock from
layered noise with soft relief, a deep navy sea along one edge. Three invented countries meet along the river; borders
are hairline dark lines and names are large, semi-transparent, wide-tracked white caps set into the land. The river is
a thick glowing mid-blue ribbon lying in its valley. Flow markers are small solid blue triangles along the banks. Dams
are short coral bars across the river, like ticks on a ruler.

**Mechanic and planner.** `river-plan.js`: seeded heightfield; the river is a downhill path from a mountain source to
the sea, smoothed. A flow budget is an integer table: start 100 units; each dam keeps a stated share for its own
country (three dams), so the ribbon's width steps down after each dam and the delta is visibly thin. Ribbon growth,
triangle stagger (downstream order) and dam stamps are pure functions of t. Do not print the numbers; width shows it.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | A river, source to sea | The blue ribbon draws from the mountains down to the sea over about 3 s. |
| 2 | 3.0 | Arrows show the way down | Triangles pop in along the banks in downstream order; camera drifts downstream. |
| 3 | 6.0 | A dam upstream | The first coral bar stamps across near the source; the ribbon below it narrows. |
| 4 | 9.0 | Then another, and another | Two more bars stamp on; the ribbon steps thinner each time; upstream country brightens. |
| 5 | 12.0 | Less reaches the sea | Wide shot: fat river at the top, a thread at the delta; the downstream country dims. |

**Camera.** Oblique flyover drifting downstream, settling to a near top-down wide. **Sound.** Water-like pad that thins
with the flow, tick per triangle, a heavy thud per dam, a quiet final note. **Wow.** Beats 3–4: the river visibly
thinning below each bar. **Watch out for.** Terrain noise bloating the MP4 (keep it soft and low-frequency); the
ribbon z-fighting the terrain; labels unreadable on sand. **Differs from.** weather-map, canal-lock, isochrone.

## 179 · contested-hatch — "Claimed by both"

**Look.** The relief-paper family: pale paper-grey ground, embossed land. Two invented countries, sage green to the west
and terracotta to the east, with an untinted cream valley between them. Tag plates in each faction's colour with white
heavy caps and a black sentence-case descriptor beneath, lined up on the left margin. The disputed fill is 45° stripes
in the two colours with the relief showing through, and its labels sit on long plates rotated to the stripe angle.

**Mechanic and planner.** `claim-plan.js`: seeded terrain and three region masks (west, valley, east). Stripe field =
`floor((x + y) / w) mod 2` in map space, so stripes are stable under the camera. The green claim floods the valley from
the west edge as a moving front; then the terracotta claim floods from the east; where both are present the fill
resolves to stripes through a diagonal wipe. Rotated plates slide in along their own long axis. All fronts are pure
functions of t.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | Green land, orange land | Both countries tinted; their tag plates slide in from the left. |
| 2 | 3.0 | Between them: a valley | Camera pushes to the cream valley; its outline draws on. |
| 3 | 6.0 | Green says: ours | Green floods the valley from the west. |
| 4 | 9.0 | Orange says: ours | Terracotta floods from the east over the green. |
| 5 | 12.0 | Striped means disputed | A diagonal wipe turns the valley to two-colour stripes; two angled plates slide in. |

**Camera.** Oblique, push in, slight pull back for the stripes. **Sound.** Pad; a soft whoosh per plate, a rising note
per flood (two different pitches), a zipper-like run for the stripe wipe. **Wow.** Beat 5: the stripes wiping in over
the relief. **Watch out for.** Stripes shimmering or bloating the file (make them wide: 8–10 across the valley);
the two floods looking like a plain cross-fade (show a moving front); plates covering the valley.
**Differs from.** relief-atlas (176: one line splits a land), op-art, risograph.

## 180 · region-lift — "Lift it out to look closer"

**Look.** A dusty sand-toned slab map of an invented region with six or seven countries divided by hairline borders,
large dim charcoal neighbour names set into the land, navy sea at one side. The chosen country is a separate piece: it
rises out of the map as a thick slab with a visible cut edge (layered strata in two sand tones), washes toward
cream-white, and gains detail the others never get: blue river lines, town dots, a cream label plate with its name.

**Mechanic and planner.** `lift-plan.js`: seeded Voronoi-like countries with noise-perturbed borders; the chosen one is
extruded as its own mesh and leaves a matching dark hole with a soft inner shadow. Lift height, wash and the dimming of
the rest are eased functions of t. Rivers (downhill paths) and towns appear only on the lifted piece and draw on by arc
length. It lowers back flush at the end with the detail kept.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | A crowded region | Drift over the whole map; borders and dim neighbour names. |
| 2 | 3.0 | Pick one country | One country's border thickens and its name plate pops in. |
| 3 | 6.0 | Lift it; dim the rest | The piece rises as a slab; the map around it darkens; the hole shows beneath. |
| 4 | 9.0 | Now its rivers and towns | Camera pushes in on the raised slab; rivers draw, town dots pop. |
| 5 | 12.0 | Set it back in place | The slab lowers into its hole; the region re-brightens with that one country still detailed. |

**Camera.** Oblique wide, orbit a quarter turn during the lift to show the edge, push in, wide. **Sound.** Pad; a stone
slide for the lift, small ticks for towns, a soft seat-in thud. **Wow.** Beat 3: the country rising out of the map
with its cut edge and the hole below. **Watch out for.** The slab too thin to read as lifted (thick, with strata);
dimming that makes the frame muddy; the piece shrinking in frame. **Differs from.** exploded-view, topo-stack,
jigsaw-like styles, relief-atlas.

## 181 · chip-chain — "One product, four places"

**Look.** The charcoal slab family. Four invented coastal regions spread across a sea, each with a thin-outlined
rectangle hovering above it, tinted 10–15 % in that region's hue, its name in small caps at the top. Inside the boxes:
round chips, each with a large step numeral in the region's colour and a small white line pictogram overlapping its
edge (pencil, gear, flask, box, tick: generic shapes drawn in code), with a tiny white caption beneath (DESIGN, PARTS,
BUILD, TEST, SHIP). Thin rules join the chips and end in a solid arrowhead.

**Mechanic and planner.** `chain-plan.js`: five steps assigned to four places (table); chips pop in order with a small
overshoot (closed form), then the rule draws through them and an arrow extends to the next place along a right-angle
route over the sea. When the story leaves a box it dims to 30 % and stays. The camera pans to follow the arrow. In the
final beat every box re-lights in sequence and the full chain is drawn as one line.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | Step one: design it here | Box one fades in; chip 1 pops; the arrow extends east. |
| 2 | 3.0 | Steps two, three: there | Camera pans; box two; chips 2 and 3 pop; rule draws through; arrow extends. |
| 3 | 6.0 | Step four: across the sea | A long elbowed arrow crosses the sea to box three; chip 4 pops. |
| 4 | 9.0 | Step five: back home | The arrow returns to a fourth box near the first; chip 5 pops. |
| 5 | 12.0 | One product, four places | Pull back: all four boxes re-light in order; the whole chain glows as one path. |

**Camera.** Oblique, panning with the arrow, final wide. **Sound.** Pad; a pop per chip (rising scale, five notes), a
drawn tone per rule, a whoosh for the sea crossing, a five-note chord at the end. **Wow.** Beat 5: the whole chain
lighting as one path across the map. **Watch out for.** Chips too small (each at least 6 % of frame width when
active); captions under chips unreadable; boxes lying flat and invisible from the camera (they hover and face up-ish).
**Differs from.** slate-network (177: many links, one choke point), conveyor-factory, circuit-board, subway-map.

## 182 · choropleth-ring — "Same map, bigger number"

**Look.** A charcoal slab with one invented continent made of exactly forty regions, each a separate low tile in
mid-grey with hairline gaps, faint relief on top. Affected regions rise a little and take a flat fill: ochre for the
first wave, khaki-yellow for the second. In open sea sits a thin white ring holding a small all-caps label and a large
heavy numeral; a smaller dim ring beside it keeps the previous figure. A small "SAMPLE" tag sits under the ring.

**Mechanic and planner.** `spread-plan.js`: forty seeded regions with an adjacency graph. Wave one: a breadth-first
spread from one seed region until exactly 12 are reached; wave two: from a second seed until exactly 20 more are
reached (32 in total). Each region's flip time comes from its graph distance, so the fill travels as a wave. The ring
counts up in step with the tiles actually flipped (the number on screen always equals the coloured tiles: assert it).
Integer tables only, so sound and picture agree.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | A map of forty regions | Drift over the grey continent; the empty ring fades in over the sea. |
| 2 | 3.0 | First wave: twelve turn | Ochre spreads tile by tile from one region; the ring counts to 12. |
| 3 | 6.0 | Second wave: twenty more | Khaki-yellow spreads from another seed; a second count runs to 20. |
| 4 | 9.0 | The first count shrinks | The 12 slides into the small dim ring; the main ring shows 32. |
| 5 | 12.0 | Same map, bigger number | Wide hero: two colours across the continent, big ring and small ring side by side. |

**Camera.** Oblique wide, slight push toward each wave's seed, wide. **Sound.** Pad; a soft tick per tile (pitch rising
with the count), a ring chime when each count lands, a low swell at the swap. **Wow.** Beats 2–3: the colour travelling
tile to tile while the number climbs in step. **Watch out for.** Ring and numeral too small (ring at least a quarter of
frame height); ochre and khaki too close to tell apart; grey tiles on charcoal reading as one blob (keep gaps and edge
light). **Differs from.** percolation, isochrone (171: travel time on roads), city-lights, thermal-camera.

## 183 · marked-record — "What the record says"

**Look.** Dark charcoal space with fine grain. A stack of off-white paper sheets with real thickness and soft shadows
floats at a slight tilt; faintly behind them, a ghosted outline of an invented country at about 10 % white. The top
sheet is a typed report: a heavy caps heading, a small source tag strip at the top (invented body and "SAMPLE"), body
text as rows of grey greeked bars, and ONE readable invented sentence. The highlighter is a flat coral bar that wipes
behind that sentence; a thin vertical amber bar and a typed two-line caption (a year, then a short phrase) sit beside
the page.

**Mechanic and planner.** `record-plan.js`: seeded page layout (line boxes), the key sentence split over two lines, the
highlighter wiping left to right at even speed line by line, and a type-on at about 18 characters per second. All
invented text: the sentence is "THE RESERVOIR WILL NOT REFILL", the heading "WATER BOARD REVIEW", the year "1987" with
a "SAMPLE" tag. Camera push and drift are continuous. The other sheets fan out slightly in depth for parallax.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | A report, filed and dark | The stack drifts in the dark; the ghost outline behind; grain. |
| 2 | 3.0 | Push in on one page | The top sheet slides forward off the stack toward the camera; the heading becomes readable. |
| 3 | 6.0 | Highlight the key line | The coral bar wipes across the two-line sentence, left to right, line by line. |
| 4 | 9.0 | Stamp the year it was said | The amber bar grows down; the year and phrase type on beside the page. |
| 5 | 12.0 | The record, on the record | Slow pull back: highlighted page in front, the fanned stack behind, everything else dim. |

**Camera.** Slow push with slight roll and parallax between sheets. **Sound.** Low room tone; a paper slide, a felt
marker sweep per line, typewriter ticks for the type-on (one per character from the same table), a low final note.
**Wow.** Beat 3: the highlighter wiping across the one readable line in a page of grey bars. **Watch out for.** A dark
frame with a small page (the page fills at least half the frame from beat 2); greeked bars shimmering; text too small
to read at 640 px. **Differs from.** evidence-board, typewriter (72), newspaper-press, film-projector.

---

## 184 · collage-atlas — "Five ships, one came home"   (added 2026-12-08 from a reference the owner sent)

**Why this one is different.** The owner sent a 44 s clip (an X post) as the look they mean by "Vox-style": an engraved
antique atlas with cut-out lettering. I sampled 11 stills from it. This section replaces the Run 9 type and palette rules
for 184 only; every other Run 8 and Run 9 rule still applies (original work, no brand marks, captions out of the
top-left 140 × 110 px, done list, report). Do NOT retell that clip's story (it was about a land sale); ours is a voyage.

**Look (what the stills show, rebuilt in our own layout).**
- *Paper.* Warm off-white stock (`#eeeae0`–`#f4f1e8`) with visible grain and faint mottling, lying on a dark desk so
  the sheet's edge and shadow show at the frame corners in wide shots.
- *Engraved map.* Black ink only. Coastlines are a firm 2–3 px line. The sea is drawn with "waterlines": 4–6 thin
  echo lines that follow the coast outward at growing gaps, then long thin horizontal rules across open water. Land is
  filled with fine parallel diagonal hatching (one direction per landmass). A dashed graticule crosses everything.
  Place names are wide-tracked serif capitals in dark grey; sea names are italic capitals. A small compass rose.
- *One accent.* Mustard yellow (`#d9a92b`–`#e3b53a`) and nothing else: a flat fill for the place that matters right
  now, and small label strips (typewriter capitals on a yellow tape strip) pinned beside key points.
- *Caption card.* A torn-edged paper card (lighter than the map, soft shadow, slightly rotated) holding a tiny yellow
  "FIG. 01" tag and one line of large serif text that types on. This card IS the beat caption. Because the reels put
  a number badge in the top-left 140 × 110 px, the card sits at top-left but starts at x ≥ 170 px. The FIG number
  counts up with the beats (FIG. 01 … FIG. 05).
- *Cut-out lettering.* Key numbers and the closing phrase are built from separate little paper squares, one character
  each, like letters cut from different magazines: black squares with white type, white squares with black type, a few
  mustard squares with black type; mixed serif, slab and condensed faces from system fonts; each square rotated a few
  degrees and offset, with its own drop shadow. They land one at a time with a small slap.
- *Marker scribbles.* Loose black felt-pen handwriting drawn stroke by stroke over the map: a curved arrow, an X, a
  circle round a place, one short scrawled word. Slightly wobbly, never closed perfectly.
- *Route.* A dashed black line that draws along the voyage, with small engraved-style ship cut-outs (drawn in code as
  black-and-white hatch silhouettes on paper, with shadows) riding its tip.

**Geography and facts.** This is the one style in the run that uses the REAL world: copy
`SK/styles/flight-arcs/world-outline.js` into your folder unchanged (see "Geography" in the Run 8 rules) and draw the
engraving from it (equirectangular, centred so the Atlantic, the Americas, the Pacific and south-east Asia all show).
STYLE.md must say "stylised coastlines, not for navigation". The story is the first voyage round the world, and only
these facts appear on screen: it left Spain in **1519** with **five ships**; it rounded the southern tip of South
America; it crossed the Pacific; its captain was killed in the Philippines in **1521**; **one ship** returned to Spain
in **1522**. Do not add other numbers, names of people, crew counts, dates or claims. Place strips: SPAIN, STRAIT,
PACIFIC, PHILIPPINES. The route is a hand-placed list of lat/lon waypoints that stays in water (check it against the
outline in a still).

**Mechanic and planner.** `voyage-plan.js`: the waypoint route with arc-length parameter; ship count along the route as
an integer table (5 at the start, dropping to 1 by the end, drops placed at the strait, mid-Pacific and the
Philippines so the fleet visibly thins); dash reveal by arc length; waterlines built once at load by offsetting the
coast in a distance field drawn to a canvas (keep it under ~3 s and coarse enough for the encoder); cut-out squares as
a table of {character, face, paper, angle, offset, land time}; scribbles as polylines revealed by length. Camera pans
and pushes across the one big sheet. Everything a pure function of t; the type-on, slaps and ticks in the sound come
from the same tables.

| Beat | t | Label (on the paper card) | Picture |
|---|---|---|---|
| 1 | 0.0 | 1519: five ships sail west | Close on Spain: mustard fill, SPAIN strip; cut-out "1519" slaps down; five ship cut-outs set off on the dashed line. |
| 2 | 3.0 | South, to find a way round | Camera follows the route down the Atlantic coast of South America; a scribbled arrow curls round the tip; STRAIT strip; four ships emerge. |
| 3 | 6.0 | Across an ocean, unmapped | Long pan across the Pacific, the dashed line drawing; the hatching thins to bare paper with waterlines only; PACIFIC in italic; three ships. |
| 4 | 9.0 | The captain dies here | Push in on the Philippines: mustard fill, a scribbled X and circle, cut-out "1521"; the fleet is two ships. |
| 5 | 12.0 | 1522: one ship comes home | Pull back to the whole sheet as the line closes the loop to Spain; one ship arrives; cut-out letters slap down: "ONE CAME HOME". |

**Camera.** Mostly top-down with a 12–18° tilt so the paper pieces' shadows and edges read; slow pans that follow the
route; one push-in, one pull-back. **Sound.** Paper room tone; soft typewriter ticks for the card text; a paper slap
per cut-out square; a felt-pen squeak per scribble; a low bell at beat 4; a rising five-note figure that loses a note
each time a ship is lost. **Wow.** Beat 5: the loop closing round the world and the cut-out phrase slapping down
letter by letter. **Watch out for.** Fine hatching and waterlines shimmering or bloating the MP4 (keep line spacing at
4 px or more at 1080p, keep them still, expect CRF 24–26); a flat full-screen graphic (the card, strips, squares and
ships are separate pieces with real shadows above the sheet); unrecognisable continents; the route crossing land; the
card or squares covering the ships; text too small in the wide. **Differs from.** treasure-map (167: an invented
island and a quill), nautical-chart (172), newspaper-press, evidence-board, flight-arcs (166).
