# Cloisonné (`cloisonne`)

**Look.** A round copper disc (2 m across at toy scale, so a brass wire reads at 1080p) lies on a pale maple
jeweller's bench beside five porcelain dishes of enamel paste, a coil of brass wire and a small spatula. Thin brass
wires stand on edge on the copper like tiny fences, bent into a medallion: a border band of 24 cells, a ring of 12
petals and 12 dots, and the numerals in the middle. Enamel goes in as grainy matte paste in pastel jewel tones
(cobalt, turquoise, emerald, ruby, ivory). Firing turns it into deep, glossy glass that has sunk a little and curls up
at the wires, so the reflections bend near every wall. Polishing levels it flush with the wire tops and the brass lines
gleam. The glass is lit from within (lighter in the middle of a cell, deeper at its walls) and keeps a faint mottle of
the paste grain. Neutral tone mapping keeps the jewel colours as designed. A studio environment supplies the
reflections, with a wide back strip, a big ceiling softbox, side strips and a narrow "gleam" strip. Polished brass gets
its own brighter reflection room. Captions sit on an overlay cartouche in exact colours: a cobalt plate, a brass double
border and ruby-and-ivory lozenge end pieces, with Optima bold in ivory.

**Signature mechanic:** wire, enamel, fire. Wires drop one by one and stand on edge. Each walled cell fills with paste
from a seed point outward. An orange heat band sweeps across, and behind it the paste fuses into glass. A polishing
stone levels the surface and brings the brass back from fire-scale to gold.

Demo: `200-cloisonne`, "Wire, enamel, fire" (15 s, 5 beats). Beat 4 drops "the" from the storyboard's "Polish until the
wire shows", which is 27 characters:
1. Brass wire, bent on edge
2. Each cell gets one colour
3. Fire turns paste to glass
4. Polish until wire shows
5. Two hundred styles

Wow: beat 3 (6.0–8.4 s). The heat band crosses the disc. Glossy, deep, rippling glass sits on one side and matte
pastel paste on the other. The numerals are on screen the whole time.

The number 200 is true of the scene: this is the atlas's 200th style. It is the count of styles in the atlas, not
sample data.

Motion type: exact plan. Every wire drop, cell fill, front position, stone pose and glint is a closed-form function of t
read from `cell-plan.js` tables. Nothing is simulated. The paste "spread" is a geodesic distance order inside each cell,
not fluid flow. "Firing" is a moving front that swaps paste shading for glass shading, lowers the level by 16 % and adds a
meniscus at the walls. There is no thermal model, and a real piece is fired whole in a kiln for minutes. The firing
front also blackens the copper rim and the brass with fire-scale. The top-up fill and the refire after stoning that
real enamellists do are left out. The polished surface stays glossy here, while a stoned surface would be matte until
refired. Colours are chosen by eye.

## Planner: `cell-plan.js` (THREE-free, Node-safe; `style.plan` / `style.motion`)

| export | what |
|---|---|
| `DISC` | geometry: disc radius and thickness, ring radii (outer 0.935, band 0.85, inner 0.655), wire 18 mm × 50 mm, raster N = 1024, petal and dot sizes, numeral box, paste level 0.8, glass sink 0.84 |
| `COLOURS` | cobalt, turquoise, emerald, ruby, ivory |
| `design()` | wires as polylines in disc coordinates (x right, y "up" = world −z): 3 rings, 12 petals by rotation, 24 radial dividers, 12 dots, and the numerals 2-0-0 (the "2" is `strokeOutline` of a filleted single-stroke centre-line with its offset loops cut out; each "0" is two ellipses). Plus one seed point per planned cell (67 including the copper rim) |
| `rasterise(design)` | stamps every wire (capsule test, + − × ÷ only) on an N × N grid. One 8-connected BFS per seed labels each cell. The paste arrival is a geodesic distance from the seed that stays inside the cell (5-7-11 chamfer, iterated to convergence), so paste spreads in round fronts. An unseeded pocket bigger than 40 texels throws; smaller ones become solder. Adjacency is read across the wires. Distance to the nearest wire uses a 5-7 chamfer plus two 5-tap box passes (integer sums). Wire texels take the nearest cell's id. Returns `{ id, arrival, dist, wireMask, texels, centroid, adjacency }` |
| `createPlan(cfg)` | asserts that no two cells sharing a wire have the same colour (137 adjacencies) and that every cell has a colour, a fill window and at least 60 texels. Returns `wire(i, t)` (drop with a little bounce and tilt), `spread(c, t)`, `fire(t)` (front x, level), `stone(t)` (pose and polish front), `glint(i, t)`, and `events` |
| `fingerprint(plan)` | hash of the wire times, cell table, adjacency, a raster sample and the events. The demo records it and checks it in Node and in the page |

## Props (`style.props`)

| prop | what |
|---|---|
| `room()` | maple bench (kit `woodTexture`, colours pre-compensated for the painter's linear conversion) + a plaster wall |
| `medallion(plan)` | copper lathe body (heat + fire-scale shader). The enamel is ONE 512 × 512 displaced grid whose vertex and fragment shaders read the cell raster (id texture, nearest; arrival and wire distance, linear) and a uniform table of per-cell fill fronts. Normals come from finite differences of the same height function, with no derivatives. One mesh per wire with a hard-edged flat-topped profile, each in a pivot at its centroid. `userData.update(t)` sets everything from the plan, including dimming the room light while the disc glows |
| `stone()` | grey alundum polishing bar (child of the medallion; the plan moves it) |
| `props()` | five porcelain paste dishes with paste mounds, a brass wire coil, a steel spatula |
| `caption()` | overlay cartouche; `userData.show({ a, b, u })` rolls the old label up and the new one in, never before its beat |

## Good for / avoid for
- Good for: craft and process, "many walled cells make one picture", jewellery and decorative-arts subjects,
  milestones and anniversaries (a number in enamel), badges, emblems, medals, before-and-after (matte to glossy)
  reveals, a warm, bright, premium closer.
- Avoid for: data or many numbers (one short numeral or a simple emblem at most), photographic subjects, designs
  with hairline detail (a cell under ~2 cm wide fills badly), dark moody pieces, anything that must keep changing
  after it is fired.

## Sound palette (all from the plan's events)
A warm low pad bed. Each wire landing gets a metallic tick, pitched by its length, and the rings land with a clack and a
faint chime. Each cell gets a soft granular pour (paper rustle plus a tiny bubble). The kiln is a rumble with a riser and
a long whoosh under the heat pass. Glass pings follow as each big cell cools. Every stone stroke is a gritty rub, and the
stone lands with a thud. Each numeral glint gets a sparkle, and the finish is a bright sustained chord (pad, bell chime
and a marimba arpeggio).

## Tuning knobs
- `DISC` (cell-plan): ring radii, wire width and height, petal count and width, dot size, numeral box, paste level, sink.
- `createPlan(cfg)`: `wires` (start, step, drop, lift), `fill` per cell kind (start, step, duration), `fire` (t0, t1,
  x0, x1, ahead, tail, glass band), `polish` (window, z range, rub rate and amplitude, enter and leave), `glint`.
- `spec.enamel`: paste mix toward white, grain (frequency, colour jitter, bump, speckle), glass roughness, clearcoat,
  depth (`depth`), mottle, meniscus heights, copper roughness and metalness.
- `spec.heat`: blackbody ramp, strength per material, room dim, oxide and brass-scale colours.
- `spec.polish`: polished wire roughness, flash strength and length, glint, brass env intensity.
- `spec.studio`: reflection panels (the `gleam` strip is what slides across the "200" in the hero orbit).

## Known limitations
- The cells are a raster (1024², 2 mm texels) and the enamel grid is 512² (3.9 mm). A level step between cells hides
  under the 18 mm wire, so wires must stay at least ~12 mm wide. A narrower wire shows the step.
- Paste grain is value noise at ~5 px in the wides. It is fixed to the surface, but it still costs bitrate while the
  camera moves in beats 2–3.
- The fired glass shows streaky reflections at the walls at grazing angles: the 8-bit wire-distance field limits how
  smooth the meniscus normal can be. It reads as liquid glass, not as faceting, but it is not perfectly smooth.
- The heat band is a stylised front (an emissive band with bloom), not a kiln. It tints the cobalt behind it magenta
  for ~0.3 s.
- Text inside the enamel is limited to a few bold numerals or letters built from stroke outlines; there is no font
  tracing for the wire design.
