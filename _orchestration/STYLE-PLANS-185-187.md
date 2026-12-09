# Style plans 185–187: three twists on the collage atlas (written 2026-12-08, run 10)

The owner asked for three more styles that are "variations" on the news-explainer collage look of 184 collage-atlas:
"similar, but with their own unique twist". Each of these keeps the 184 kit of parts and changes ONE big thing.
One agent builds one style, all three at once, on the M1 MacBook Pro, straight onto Panther. Builders: Opus 5.5, extra-high.

## Run 10 rules

- Everything in "Run 8 rules" (`STYLE-PLANS-166-175.md`) and "Run 9 rules" (`STYLE-PLANS-176-183.md`) applies, EXCEPT
  that the Run 9 type and palette bullets are replaced by the look of **"184 · collage-atlas"** in that same file. Read
  that section in full, then read `SK/styles/collage-atlas/` (STYLE.md, spec.js, style.js, voyage-plan.js) and look at
  the stills in `PILOT/184-collage-atlas/renders/checks/`. That is the family you belong to.
- **Shared kit of parts (from 184):** warm off-white grained paper on a dark desk; black-ink engraving (firm coastline,
  waterlines echoing the coast, fine diagonal land hatching, dashed graticule, wide-tracked serif place names); ONE
  accent colour; the torn-edged caption card with a small "FIG. 0N" tag and one line of large serif text that types on
  (this card IS the beat caption; it starts at x ≥ 170 px and stays out of the top-right corner); cut-out lettering
  (one paper square per character, mixed system faces, each rotated a few degrees with its own shadow, landing one at a
  time); loose felt-pen scribbles drawn stroke by stroke. You may copy code from `SK/styles/collage-atlas/` into your
  own style folder and adapt it. Do not import from it and do not edit it.
- **Your twist must dominate.** A viewer who has seen 184 must see within two seconds that this is a different style.
  Each section names the accent colour (not mustard) and the one thing that is new.
- **Geography.** 185 and 187 use the real world: copy `SK/styles/flight-arcs/world-outline.js` into your folder
  unchanged; STYLE.md says "stylised coastlines, not for navigation". 186 is an invented place.
- **Facts.** Only the facts written in your section may appear on screen. No other numbers, names, dates or claims.
- Still original work: never write "Vox" or any series name anywhere; no wordmark or logo; no real photos.
- Engraving lines stay still and at least 4 px apart at 1080p (shimmer and file size). Expect CRF 24–26.

| # | id | Demo title | The twist | Accent | Motion type |
|---|---|---|---|---|---|
| 185 | collage-globe | Five lines round the world | the engraving is wrapped on a paper globe built from gores, turning on a stand | vermilion red | Exact plan |
| 186 | paper-tear | What the old chart hides | the engraved sheet is torn away in strips to show a glowing charcoal map beneath | sky blue glow | Precomputed tear paths |
| 187 | cutout-compare | Cut it out, slide it over | a landmass is scissored out of the sheet, lifted, and slid over another to compare true size | teal green | Exact plan (projection maths) |

Beat starts are 0.0 / 3.0 / 6.0 / 9.0 / 12.0.

---

## 185 · collage-globe — "Five lines round the world"

**The twist.** The map is no longer a flat sheet: it is a paper globe. Twelve engraved gores (lens-shaped paper
strips) are glued round a sphere, their seams faintly visible and a few edges lifting a hair, on a simple turned wooden
stand with a brass meridian arc, standing on the dark desk. Everything from the 184 kit now lives on or around a
sphere: label strips are little paper flags on pins stuck into the globe; cut-out squares land on the desk in front.

**Look.** Engraved world from `world-outline.js` mapped to the sphere: coast line, three or four waterlines, land
hatching, dashed graticule. Paper is warm off-white with a soft terminator (key light upper left) so it reads as a
ball. Accent: vermilion red (`#d2442b`–`#de4f33`) only: the five circles are red tape-like bands laid round the globe.

**Facts (only these).** Five named circles of latitude: ARCTIC CIRCLE, TROPIC OF CANCER, EQUATOR, TROPIC OF
CAPRICORN, ANTARCTIC CIRCLE. The tropics are at 23.4° north and south; the polar circles at 66.6° north and south;
the equator at 0°. You may print the names; print degrees only as "0°", "23.4°", "66.6°". Nothing else.

**Mechanic and planner.** `globe-plan.js`: gore geometry (12 gores, seam longitudes), the five circles as {name,
latitude, draw start, draw duration}, pin-flag positions (longitude chosen so each flag faces the camera when it
lands, given the spin), cut-out table, scribbles. Globe spin angle is a closed-form eased function of t (about 200°
over the clip, never stopping dead). Each band draws round the globe by longitude at even speed, starting on the far
side and coming round to the front.

| Beat | t | Label (on the paper card) | Picture |
|---|---|---|---|
| 1 | 0.0 | A globe, glued from paper | The gores are already on; the globe turns; the last gore's edge presses flat; seams and engraving read. |
| 2 | 3.0 | Round the middle: the equator | A red band draws round the widest part; a pin flag EQUATOR 0° sticks in. |
| 3 | 6.0 | Two tropics, either side | Two bands draw at 23.4° N and S; flags TROPIC OF CANCER and TROPIC OF CAPRICORN. |
| 4 | 9.0 | Two circles near the poles | Camera rises a little, then dips: bands at 66.6° N and S; flags ARCTIC CIRCLE, ANTARCTIC CIRCLE. |
| 5 | 12.0 | Five lines round the world | Pull back to globe and stand; cut-out letters slap onto the desk: "FIVE LINES"; a scribbled arrow points at the equator. |

**Camera.** Slow orbit against the spin, 15–25° above the equator; the globe fills at least 70 % of frame height in
every shot. **Sound.** Paper room tone, a soft wooden creak with the spin, a tape-pull tone per band (five rising
pitches), a pin tick per flag, slaps for the cut-outs. **Wow.** Beat 3: two red bands running round a turning engraved
paper ball at once. **Watch out for.** Hatching moiré on a moving sphere (hatch in texture space at a coarse pitch,
generous mipmaps/anisotropy, test mid-spin stills); flags hidden behind the globe; the caption card covering the
globe; a dark frame (light the desk; the paper must be bright). **Differs from.** collage-atlas (184: flat sheet),
flight-arcs (166: glowing arcs on a dark globe), orrery, map-projection (170), day-night-map (175).

## 186 · paper-tear — "What the old chart hides"

**The twist.** Two maps of the same invented port, one on top of the other. On top: the 184 engraved paper chart.
Beneath: a charcoal slab map with glowing sky-blue lines (the look of 177 slate-network: read its STYLE.md). The story
is told by TEARING the paper away in strips. Each tear leaves a ragged white fibrous edge, the strip curls up and away
with its underside visible, and the dark glowing map shows through the hole.

**Look.** Paper chart of an invented harbour town "PORT ELMARA": coastline, waterlines, hatched land, a few engraved
quays, wide-tracked serif names, compass rose. Under-map: charcoal ground `#262626`–`#303030`, same coastline as a faint
lighter outline, with glowing sky-blue (`#3d9bcb`, brighter core) right-angle cable and pipe routes, node boxes, and
small heavy condensed caps labels. Accent is that blue glow and nothing else; no mustard. The torn edge is the
signature: a 6–10 px band of bright white fibre with irregular teeth, and a shadow cast onto the dark map below, so
the paper visibly sits above it.

**Mechanic and planner.** `tear-plan.js`: seeded coastline shared by both maps; three tear paths as jagged seeded
polylines running roughly parallel across the sheet; each strip = the region between two tear lines. Per strip: tear
front position along its length (even speed), then peel: the freed part bends about a moving fold line (a cylinder
bend, closed form) and lifts off toward the camera side, then slides out of frame. The under-map's lines "wake" just
behind the tear front (reveal by distance from the front), so light follows the rip. All invented; no numbers except
FIG tags.

| Beat | t | Label (on the paper card) | Picture |
|---|---|---|---|
| 1 | 0.0 | The old chart of a port | Drift over the engraved chart; a felt-pen dashed line scribbles where the first tear will go. |
| 2 | 3.0 | Tear along the harbour | The first strip rips left to right and curls away; blue glow shows in the gap. |
| 3 | 6.0 | Under the paper: cables | Camera pushes into the gap; glowing routes draw along the sea bed; a second strip tears. |
| 4 | 9.0 | Every quay is wired | The third strip peels; most of the under-map is open; node boxes light in order. |
| 5 | 12.0 | What the old chart hides | Wide: a ragged island of paper chart left in the middle of the glowing map; cut-out letters slap down on it: "STILL THERE". |

**Camera.** 20–30° off top-down, low enough that the curling strips and the gap between layers show parallax.
**Sound.** Paper room tone; a long ripping noise per tear (filtered noise burst with a falling pitch, from the tear
table), a low electrical hum that grows as more of the under-map shows, ticks for nodes, slaps for cut-outs.
**Wow.** Beat 2: the first strip tearing and curling up with light under it. **Watch out for.** A tear that reads as
a wipe (it needs the white ragged edge, the curl, the shadow and the lifted strip); the curl mesh z-fighting or
showing triangles; the dark under-map too dim (lines at least 4 px with glow); the caption card torn through (keep it
above everything); file size from engraving plus glow. **Differs from.** collage-atlas (184), slate-network (177),
fogged-glass and UV-reveal (wipes of light, not torn paper), kintsugi, origami.

## 187 · cutout-compare — "Cut it out, slide it over"

**The twist.** Scissors. A landmass is cut out of the engraved sheet along a dashed line, lifted as a thick paper
piece with a shadow, and slid across the map to lie on top of another landmass, changing size on the way, to show how
a flat world map stretches the far north. The hole it leaves shows the dark desk.

**Look.** The 184 engraved world, drawn in the MERCATOR projection from `world-outline.js` (clip at 80° N and 60° S),
so Greenland looks huge. Accent: teal green (`#2f8f7f`–`#3c9c8a`) only: the cut-out piece is washed teal over its
hatching, and so are its label strips. A pair of scissors drawn in code (two black-and-white engraved blades, paper
cut-out style with a shadow) travels along the cut line, blades opening and closing.

**Facts (only these).** On this kind of map Greenland looks about as big as Africa. In truth Africa has about
**14 times** the area of Greenland (about 30.4 and 2.2 million square kilometres; you may print "14×" and the two
place names, nothing else). The map stretches land more the further it is from the equator.

**Mechanic and planner.** `compare-plan.js`: Mercator forward and inverse; the Greenland outline as its own polygon
(taken from the world outline by a lat/lon box, largest ring kept; report its vertex count); the cut = reveal of the
dashed outline by arc length with the scissors at the tip; lift = eased height; slide = the piece's centre moves from
about 72° N to about 5° N over Africa along an eased path, and at every instant the piece is redrawn by re-projecting
its true shape at the new centre latitude (rotate the polygon on the sphere, then project), so it shrinks smoothly and
correctly rather than by a made-up scale. Check and report the area ratio of the piece at start and end on the sheet
(should be near 10:1 or more) and that the resting piece is far smaller than Africa. A row of small Greenland copies
(cut-out pieces) then tiles into Africa to make the count concrete: place exactly 14 pieces, landing one at a time;
they may overlap the coast slightly; say so in STYLE.md.

| Beat | t | Label (on the paper card) | Picture |
|---|---|---|---|
| 1 | 0.0 | On this map they look equal | Wide on the Mercator sheet; scribbled circles go round Greenland and Africa; strips GREENLAND, AFRICA. |
| 2 | 3.0 | Cut Greenland out | Scissors snip round Greenland along the dashed line; the piece turns teal. |
| 3 | 6.0 | Slide it to the equator | The piece lifts (hole and desk show), slides south and shrinks as it goes. |
| 4 | 9.0 | It was never that big | It settles inside Africa, small; camera pushes in; a scribbled arrow and "?" beside the hole up north. |
| 5 | 12.0 | Africa: fourteen Greenlands | Thirteen more teal copies land one by one across Africa; cut-out "14×" slaps down. |

**Camera.** 12–20° tilt, wide, follows the piece south, push in, settle wide enough to see hole and Africa together.
**Sound.** Paper room tone; scissor snips in time with the blades (from the cut table), a paper slide for the move
with a falling pitch as it shrinks, a tap per landed copy (14 in total, rising), slaps for the cut-outs.
**Wow.** Beat 3: the cut-out shrinking as it slides south, with the hole left behind. **Watch out for.** A piece that
looks like a flat overlay (it needs thickness, a shadow, and the dark hole); a shrink that looks like a zoom (keep the
camera steady while it shrinks); Greenland unrecognisable from a coarse outline; 14 copies turning Africa into a teal
blob (keep gaps and shadows; hatching visible); caption card over Greenland. **Differs from.** collage-atlas (184),
map-projection (170: read its STYLE.md and do not repeat its mechanic), region-lift (180: lifts in place, invented),
tessellation-morph.
