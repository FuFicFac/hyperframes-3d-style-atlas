# Chip Chain (`chip-chain`)

**Look.** News-explainer map graphics built as a physical model. A charcoal slab map of invented coasts: warm graphite
land standing 24 cm proud of a navy-charcoal sea (on a ~26 m map), a lit coast wall all round every landmass, a baked
hillshade lit from the north-west, lighter shallow water hugging each coast, hairline coasts and darker hairline
borders. Over four coastal regions, thin-outlined rectangles hover 0.9 m above the land, tinted about 17 % in that
region's one hue (sky, terracotta, sage, coral), each with its invented name in small heavy condensed caps at the top
centre and a soft real shadow on the map below-right. Inside them, round cream chips with a hue rim pop in with a small
overshoot: a big step numeral in the hue, a white line pictogram (pencil, gear, box, flask, tick) on a dark badge
overlapping the rim, a small white caps caption beneath (DESIGN, PARTS, BUILD, TEST, SHIP). A thin white rule draws
through the chips at an even speed, leaves the box and runs a right-angle route over the sea, ending in a solid
arrowhead at the next box. The region under a lit box gets a hue outline and a faint hue glow. Boxes the story has
left dim to 32 % and stay. Finale: an amber light runs the whole chain once at an even speed (bloom glow), each box
re-lights as it passes, and the chain glows as one path. Neutral tone mapping, light bloom, faint vignette, no grain.
Overlay: one cream caption plate, bottom centre, heavy condensed charcoal caps with a tab in the current region's hue
(amber in the finale) and a counter-wheel roll between labels. No real places, no numbers except step numerals, no
wordmark, no title card.

Motion type: exact plan (table-driven). `chain-plan.js` lays out the invented coasts (seeded midpoint displacement),
the regions (each land split along seeded borders between two coast points), the boxes, chips and rule pieces; every
state is a closed form of t from a hand-typed timing table: box fade (outCubic), chip pop (outBack overshoot), rule
progress (piecewise linear in arc length = even speed within each move, with one hold before each sea crossing), box
strength (dim to 32 %, re-light in the finale) and the finale sweep (even speed along the whole chain). Camera keys,
easing and pacing are art-directed. Nothing is simulated.

## Planner (`chain-plan.js`; `style.plan` / `style.motion`; THREE-free, Node-safe, imports only kit/time.js + kit/noise.js)
| call | what |
|---|---|
| `createChain(spec.plan)` | Lands from coarse hand-typed outlines refined by seeded midpoint displacement (amplitude decays per level, capped in metres; self-crossing check throws); five seeded islands; regions by `splitPoly` (a seeded border polyline between the coast vertices nearest two given points; each part named by a probe point). Boxes (one per region; width from chip count), chips on the box's chip line, rule pieces: in-box (`path`: entry edge -> chips -> exit edge) and routes (`route`: box edge -> `viaX` -> other box edge, orthogonal). Time knots per piece (`[t, fraction]` or `[t, {m}]`), owner box per piece. Returns `boxOn`, `boxStrength`, `chipPop`, `pieceS`, `headAt` (moving arrow tip, for camera gates), `sweepS`, `relight[]`, the whole chain as one polyline, and an FNV `hash` of the integer-rounded plan. No sin/cos/exp/pow: bit-identical in Node and Chrome. |
| `bakeField(plan, { ppm })` | PICTURE only: scanline-rasterised land mask, two-pass chamfer distance each way, fbm relief with a smooth crest term, Lambert hillshade from the north-west whose deviation fades out near the coast (no false shore cliff), shelf fade off every coast, large-scale sea tone. 960 x 576 at 24 px/m in ~0.55 s. |
| `pointAt`, `trimPath`, `pathLength`, `polyArea`, `pointInPoly`, `selfCrosses` | small geometry helpers. |

## Props (`style.props`)
| prop | what |
|---|---|
| `slab(plan)` | sea (field texture: shelf + tone) and a sea skirt; one extruded top per region (planar UVs on the land texture: graphite x hillshade); boxed regions own a material clone for the hue glow; one coast wall per land (lit slab thickness); screen-space hairlines for coasts (MAX) and borders (normal blend); one hue outline per boxed region, split so a border shared by two boxed regions stays a plain hairline. `update(t)`: outline strokes on with its box, colour and glow follow box strength. |
| `layer(plan)` | per box: tinted fill (MeshBasic, transparent), an invisible shadow caster that grows with the fade (so the shadow arrives with the box), stroked outline (draw-on), flat name label; per chip: open cylinder rim + circle face (canvas: cream, hue rim, numeral), pictogram badge, caption label. Rule pieces = one `screenLines` each (dimmed by COLOUR; level < 1 shows dots at joints); flat triangle arrowheads riding the tip (real shadows); the amber chain line (HDR colour -> bloom). In the finale each white rule hands over to the amber as the sweep passes; arrowheads turn amber. |
| `caption()` | overlay plate + two clipped text layers + hue tab; `show(labels, t, { roll, lead })` rolls old out / new in (never two, never none). |
| helpers | `flatPrism(polys, y0, y1, { top, sides, uv })`, `flatLabel(text, { cap, spacing })` (white glyphs; material colour = colour x strength), `chipTexture`, `badgeTexture`. |

## Signature motion
- A box fades in over its region (outline strokes round, tint rises, name appears, shadow grows) and its chips pop.
- The rule draws through the chips, leaves the box and runs an elbowed route over the sea; the arrowhead rides the tip
  and rests at the next box. Before each sea crossing it pokes out and waits for the beat.
- The box the story leaves dims to a third and stays as context.
- Finale: pull back to the whole map; the amber light runs the chain; boxes re-light in order; the path glows.

## Demo (PILOT/181-chip-chain, "One product, four places")
Beats 0/3/6/9/12: "Step one: design it here" (ELDRIM, chip 1 DESIGN) · "Steps two, three: there" (TASKEN, chips 2
PARTS, 3 BUILD) · "Step four: across the sea" (long elbowed crossing to ORLUNA, chip 4 TEST) · "Step five: back home"
(return crossing to PELMAR next to the first box, chip 5 SHIP) · "One product, four places" (wide; amber sweep 12.1–14.0;
whole chain lit 14.0–15). Camera: oblique 32° off top-down, fov 30, pans that follow the arrow, final wide.
`scene.config.js` replays the rig and throws if a beat's box, the moving arrow tip or the final four boxes leave the
safe frame, enter the caption plate or the badge corner, and it checks the plan hash (Node and page).

## Sound palette (all from the plan's table)
Low pad bed (98 Hz, warm); a click when a box arrives; per chip a pop plus a marimba note on a rising five-note scale
(0, 2, 4, 7, 9); a soft gliding `whir` for every rule move; a `whoosh` for each sea crossing; a tick when an arrowhead
lands; finale riser under the sweep, a blip as each box re-lights, a five-note marimba chord (0, 4, 7, 11, 14) and a
quiet chime when the path is whole.

## Tuning knobs (spec.js)
`plan.lands / isles / boxes / pieces / time` (geography, chain and timing), `plan.coast` / `borderFractal` (roughness),
`plan.field` (hillshade light, relief, shade range, shelf width), `layer.fill` (tint), `layer.*Px` (line widths),
`layer.amberLevel` + `post.bloom` (finale glow), `layer.regionTint`, `shadowIntensity`, palette hues.

## Known limitations
- The hillshade is a baked texture (24 px/m): soft at the closest shots; the land is flat-topped (relief is shading, the
  thickness is the coast wall).
- Box tops are horizontal, not tilted to the camera; they rely on the 58° camera elevation to read.
- Bloom on the amber line adds a warm haze over the sea in the final wide.
- During the two pans that leave a box, a dimmed box passes through the top-left corner for a fraction of a second.
- Chip captions are small in the final wide (they are readable in the close shots).
