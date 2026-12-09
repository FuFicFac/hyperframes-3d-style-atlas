# Style plans 191–200: ten art styles not used before (written 2026-12-09, run 12)

The owner asked on 2026-12-09 to "keep going to 200" using art styles the atlas has not used yet. Ten new looks, each a
named art movement or craft technique. One agent builds one style, four at a time, on the M1 MacBook Pro, straight onto
Panther. Builders: Opus 5.5, extra-high.

Already in the atlas (do not rebuild): ukiyo-e, cubism, impasto, op-art, mosaic, constructivist-poster, art-deco,
pointillism, linocut, risograph, cyanotype, ink-wash, stained-glass, kintsugi, marquetry, guilloche, paper-marbling,
papercut-lightbox, string-art, multiplane-cel, inkblot, embossed-letterpress, origami, felt-stitch, loom-weave.

## Run 12 rules

- Paths, write rules, no wrapper, captions, planner and done list: "Run 8 rules" in `STYLE-PLANS-166-175.md` (skip its
  map-only bullets). Topic, no hands or brands, fill the frame, signature reads at 640 px, reveals hidden before their
  beat: "Run 7 rules" in `STYLE-PLANS-150-165.md` (its paths and wrapper are superseded).
- **Topic = the art technique itself, shown being made**, as storyboarded: beat times, labels word for word. Every
  label here is 26 characters or fewer (if one is not, shorten it by a word and say so).
- **Original artwork only.** Work in the manner of the movement; never copy or closely imitate a specific existing
  artwork, poster, comic panel, character or logo, and never name a living or dead artist anywhere (code, labels,
  STYLE.md). Subjects are generic: a plant, a bird, a bowl, a sunrise, plain geometry, a letter.
- **Still a 3D object.** Every piece is a physical thing on a table, wall or easel with thickness, a lit edge and a
  shadow, under a moving camera that shows parallax. Tools (a brush, a spray can, a scraper, a wax pen) move on their
  own; no hands. A flat full-screen graphic is a failure.
- **Caption:** bold, cap height ≥ 3 % of frame height, on a contrasting plate, ONE fixed region, never in the top-left
  140 × 110 px, exactly one visible at every instant from 0 to 15 s. Its typeface should suit the style.
- Fine regular texture (dots, hatching, weave) stays still relative to its surface and at least 4 px apart at 1080p.
- Numbers on screen must be true of the scene or carry a visible "SAMPLE" tag.

| # | id | Demo title | Signature mechanic | Motion type |
|---|---|---|---|---|
| 191 | art-nouveau | The line that grows | whiplash vines grow as raised gilded lines round a poster panel and bloom | Exact plan (curve growth) |
| 192 | bauhaus | Circle, square, triangle | three primary solids slide, stack and balance into one composition | Exact plan |
| 193 | de-stijl | Only lines and three colours | black bars slide in to divide a white slab; a few cells fill red, blue, yellow | Exact plan (seeded split) |
| 194 | batik | Wax first, then dye | hot wax lines are drawn on cloth, dye floods round them, wax lifts to leave white | Precomputed dye spread |
| 195 | fresco | Paint before it dries | a wall is plastered one day-patch at a time; pigment sinks in while it is wet | Exact plan |
| 196 | pop-halftone | Dots make the picture | layered sheets of coloured dots slide into register to form a bold comic-style panel | Exact plan |
| 197 | stencil-spray | Cut, spray, lift | stencil sheets are sprayed in layers on a brick wall and lifted to show the image | Precomputed spray deposit |
| 198 | scratchboard | Scratch light out of black | a blade scratches white lines out of a black-coated board until a bird appears | Exact plan (stroke table) |
| 199 | illuminated-initial | Gold on the first letter | a vellum page: an initial is inked, vines curl out, gold leaf is laid and burnished | Exact plan |
| 200 | cloisonne | Wire, enamel, fire | brass wires fence cells on a disc, enamel fills them, firing makes them glassy: "200" | Exact plan |

Beat starts are 0.0 / 3.0 / 6.0 / 9.0 / 12.0.

---

## 191 · art-nouveau — "The line that grows"

**Look.** A tall poster-like panel leaning on a wall: cream ground, sage green, dusty rose, old gold, peacock teal.
Everything is drawn with long S-curved "whiplash" lines that swell and taper; outlines are raised gilded ridges with a
soft specular edge; fills are flat matte enamel-like colour inside them. An arched frame at the top, a ring halo
behind a central lily, symmetric borders. Soft warm light raking across so the raised lines cast hairline shadows.

**Mechanic and planner.** `vine-plan.js`: seeded vines as chains of cubic curves with curvature that reverses (S
shapes), mirrored left/right; each vine has an arc-length growth schedule, a width profile, buds at fixed arc
positions and leaf/flower templates that unfurl (scale and rotate about their stalk) when the tip passes. Fills fade
in per closed cell after its outline closes. All growth is a pure function of t.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | One line leaves the corner | Two gilded lines start at the bottom corners and curve upward. |
| 2 | 3.0 | It never runs straight | Close on a tip: the line whips back on itself in an S; a leaf unfurls. |
| 3 | 6.0 | Leaves fill the curves | Flat colour floods the cells between lines; more leaves and buds open. |
| 4 | 9.0 | A flower at the centre | The lily opens petal by petal inside the ring halo. |
| 5 | 12.0 | The line that grows | Wide: the whole symmetric panel, gold lines catching the light as the camera drifts. |

**Camera.** Slight low angle, slow rise, one push to a growing tip, final wide with the panel filling the frame
height and most of the width (frame the wall with a soft patterned dado if width is spare). **Sound.** Harp-like
plucks rising with each vine, a soft chime per bloom, a warm chord at the end. **Wow.** Beat 4: the lily opening
inside the halo. **Watch out for.** Lines too thin at 640 px; symmetric growth looking mechanical (offset the timing
left/right slightly); a tall panel leaving the sides empty. **Differs from.** art-deco (straight, stepped,
metallic), differential-growth, stained-glass, guilloche.

## 192 · bauhaus — "Circle, square, triangle"

**Look.** A pale warm-grey studio table and wall. Three big solid primitives in matte primary colours: a red cube, a
blue sphere (and a flat blue disc), a yellow triangular prism, plus black bars and a white quarter-ring. Clean
geometric sans caption in lower case with one thick black rule. Hard, clear daylight, crisp shadows, no texture
beyond a slight paint sheen.

**Mechanic and planner.** `form-plan.js`: an exact keyframe table of positions and rotations: the solids slide in,
turn to show that a disc, square and triangle are the sphere, cube and prism seen flat-on (the camera goes orthographic-
like for a moment), then stack into a balanced asymmetric composition held by a black diagonal bar. Shadows on the
wall form a second, flat composition. Closed-form eases only.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | Three shapes, three colours | The cube, sphere and prism slide onto the table from three sides. |
| 2 | 3.0 | Flat on: square, circle | Camera swings front-on; the solids read as flat shapes; their wall shadows match. |
| 3 | 6.0 | Turn them: they are solid | A quarter orbit; the shapes reveal their depth; black bars slide in. |
| 4 | 9.0 | Balance without symmetry | They stack: prism on cube, sphere held off-centre by a diagonal bar; the ring settles. |
| 5 | 12.0 | Circle, square, triangle | Hero: the composition and its shadow-composition on the wall, side by side. |

**Camera.** Front-on, quarter orbit, three-quarter hero; subject fills the frame. **Sound.** Clean woodblock and
bell tones, one pitch per shape, a three-note chord when stacked. **Wow.** Beat 2: solid objects snapping into flat
poster shapes. **Watch out for.** Looking like a default 3D demo scene (composition and typography carry it: be
deliberate); empty frame around three small objects (make them large). **Differs from.** constructivist-poster
(diagonal propaganda poster), toy-brick, isometric-pastel, impossible-geometry.

## 193 · de-stijl — "Only lines and three colours"

**Look.** A thick white lacquered square slab standing on a small easel in a pale gallery. Black bars are separate
raised strips (3–4 mm proud) that slide in along the surface; coloured cells are slightly recessed lacquer panels in
pure red, blue and yellow, most cells left white, one pale grey. Gloss highlights slide across as the camera moves.

**Mechanic and planner.** `grid-plan.js`: a seeded recursive split of the square into 9–12 rectangles with unequal
sizes (reject splits with near-equal or sliver cells); bars ordered longest first, each sliding in from an edge at
even speed and stopping at the bar it meets (some stop short of the slab edge, by design); exactly three coloured
cells plus one grey, chosen so no two coloured cells touch (assert). Fills rise from below like lacquer levelling.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | A white square | The slab on its easel; the first long black bar slides across. |
| 2 | 3.0 | Black lines divide it | More bars slide in, each stopping where it meets another. |
| 3 | 6.0 | Never two the same size | Top-down glide over the uneven cells; thin measuring ticks flash on two of them. |
| 4 | 9.0 | Red, blue, yellow: no more | Three cells fill one after another; one more turns pale grey. |
| 5 | 12.0 | Only lines and three colours | Three-quarter hero; a highlight sweeps the gloss; the slab fills the frame. |

**Camera.** Oblique, top-down glide, three-quarter hero. **Sound.** A clean sliding tone per bar (pitch by length),
a soft click when it stops, three clear notes for the colours. **Wow.** Beat 4: colour rising into three cells of
a bare grid. **Watch out for.** Reads as a flat 2D graphic (raise the bars, recess the fills, show the slab edge and
gloss); copying any known painting's layout (use the seeded split; say so in STYLE.md). **Differs from.** op-art,
mosaic, tessellation-morph, slide-puzzle, bauhaus (192).

## 194 · batik — "Wax first, then dye"

**Look.** A length of cream cotton stretched on a low wooden frame, seen obliquely, with visible weave. A small
copper wax pen with a spout glides above it, laying glossy honey-coloured wax lines that sit slightly raised. Dye is
deep indigo, then a second bath of warm brown. Where wax was, the cloth stays pale, with fine crackle veins where dye
has crept through cracks in the wax. A bold repeating motif of a stylised leaf and dots in a diamond lattice.

**Mechanic and planner.** `wax-plan.js`: the motif as seeded stroke polylines with a pen schedule (arc-length
reveal, pen position from the same table); a resist mask rasterised once; dye spread as a precomputed arrival-time
field flooding from one edge and wicking faster along the weave, blocked by the mask; crackle as a seeded Voronoi
edge set inside waxed areas. Second wax pass covers some indigo areas before the brown bath. Wax removal is a wipe
that swaps glossy raised wax for flat pale cloth.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | Hot wax draws the pattern | The pen glides; shiny wax lines and dots appear on the cream cloth. |
| 2 | 3.0 | Dye floods the cloth | Indigo wicks across from one edge and stops at every wax line. |
| 3 | 6.0 | Wax again, dye again | More wax over some blue areas; a brown bath turns the open blue nearly black. |
| 4 | 9.0 | Lift the wax away | The wax melts off in a sweep; cream and blue shapes with fine crackle show under it. |
| 5 | 12.0 | Wax first, then dye | Wide: the finished three-tone cloth fills the frame; it ripples once. |

**Camera.** Oblique, following the pen, a low pass along the dye front, final near top-down wide. **Sound.** Soft
room tone, a faint hiss with the pen, a watery swell per bath, a low sizzle for the melt, gamelan-like metal notes
(generic pentatonic bells). **Wow.** Beat 2: dye racing through the weave and stopping dead at the wax.
**Watch out for.** Weave texture shimmer and file size; dye that looks like a wipe (uneven wicking front); wax
invisible on cream (gloss and height). **Differs from.** chromatography, paper-marbling, cyanotype, linocut,
loom-weave.

## 195 · fresco — "Paint before it dries"

**Look.** A section of rough stone wall. Onto it go layers: coarse grey-brown plaster, then a smooth pale wet patch
the shape of one day's work, visibly darker and glossier while wet. On the wet patch a simple scene is painted in
earth pigments: terracotta, ochre, green earth, a soft blue sky, a few arches and hills and a tree (generic). Dried
patches are lighter and chalky; faint seams show where patches meet. A trowel and a broad brush move on their own.

**Mechanic and planner.** `patch-plan.js`: the wall divided into four or five irregular day-patches (seeded, edges
following the picture's outlines); per patch: plaster spread sweep (trowel path), a wetness curve that decays over
the beat, brush strokes as a stroke table revealed by arc length that are only allowed while wetness is above a
threshold (assert), and a pigment "sink" where stroke colour shifts from glossy and dark to matte and pale as it
dries. The underdrawing in red-brown line appears on the rough coat first.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | A rough wall, a red sketch | The stone wall with coarse plaster; a red-brown line drawing sketches itself on. |
| 2 | 3.0 | Wet plaster, one patch | The trowel sweeps a smooth dark wet patch over one part of the sketch. |
| 3 | 6.0 | Paint while it is wet | Brush strokes lay sky and hills onto the wet patch; edges glisten. |
| 4 | 9.0 | It dries into the wall | The patch pales and turns matte; the next patches are plastered and painted faster. |
| 5 | 12.0 | Paint before it dries | Wide: the whole scene, chalky and luminous, seams faintly visible; raking light. |

**Camera.** Close oblique along the wall for relief, pull back in steps, final wide filling the frame.
**Sound.** Stone room tone, a wet trowel scrape, soft brush swishes from the stroke table, a low choir-like pad
(synth, generic). **Wow.** Beat 4: the glossy dark patch paling into chalky colour. **Watch out for.** The
wet/dry difference too subtle at 640 px (exaggerate value and gloss); mud-brown frame (keep the sky blue and
plaster pale); copying a known fresco (generic landscape only). **Differs from.** impasto, mosaic, ink-wash,
chalkboard.

## 196 · pop-halftone — "Dots make the picture"

**Look.** A bright print-shop light table. Four translucent acetate sheets, each printed with one colour of dots:
yellow, magenta-red, cyan-blue, and a black sheet of bold outlines. Dots are big and round (8–14 px), on tilted
grids. The picture is an original comic-style panel of a generic object: a ringing rotary telephone with a starburst
and the hand-lettered word "RING!" (no characters, no faces). Thick black outlines, flat primaries, a thick white
panel border.

**Mechanic and planner.** `dot-plan.js`: the artwork as vector shapes; each colour sheet = a dot grid at its own
angle with dot radius from that channel's tone (two or three flat tone levels per colour, as a table, so dots do not
shimmer); sheets start fanned and offset in height above the table and slide and lower into register one by one;
overlap colours appear where dots overlap (red + yellow reads orange by proximity). A final push-in then pull-back
shows dots merging into flat colour with distance.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | One sheet of yellow dots | The yellow dot sheet lies on the light table; others hover fanned above. |
| 2 | 3.0 | Add red, then blue | The red sheet slides in and drops; then blue; shapes begin to read. |
| 3 | 6.0 | Black lines lock it in | The outline sheet lands; the telephone and starburst snap into focus. |
| 4 | 9.0 | Up close: only dots | Push right in: separate coloured dots, sheet edges and shadows between layers. |
| 5 | 12.0 | Dots make the picture | Pull back: dots fuse into a bold panel filling the frame. |

**Camera.** Oblique over the table so the stacked sheets show gaps and shadows, push in, pull back.
**Sound.** Bright, playful: a paper-slide whoosh per sheet, a pop per landing, a cartoon bell ring pattern for the
phone, brassy final stab. **Wow.** Beat 3: the black sheet landing and the picture snapping together.
**Watch out for.** Dot moiré and MP4 bloat (large dots, still relative to sheets; test mid-move stills); imitating
any known comic or pop painting (original object, no people); sheets looking like one flat layer.
**Differs from.** pointillism (hand-placed paint dabs), risograph (misregistered ink layers of a poster),
barrier-grid, peg-lights.

## 197 · stencil-spray — "Cut, spray, lift"

**Look.** A sunlit painted brick wall with worn mortar lines. Three card stencil sheets with cut-out shapes and
taped corners; a spray can (plain, no label) floats and tilts on its own, with a visible soft cone of mist. Paint
goes on as a soft-edged build-up with slight overspray halo and a couple of drips. The image is an original
three-layer stencil of a paper plane trailing a dotted loop (generic), in white, then teal, then black.

**Mechanic and planner.** `spray-plan.js`: per layer, a stencil mask and a can path (polyline with speed); paint
deposit = precomputed accumulation of a Gaussian footprint along the path, clipped by the mask on the wall and
landing also on the stencil card itself (so the card shows the full fuzzy pass); drips start where deposit exceeds
a threshold and run down at a fixed speed. Stencil lift = the card hinges away from its top tape and exits. All
fields precomputed at load (under 3 s); frame = lookup by t.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | A card with holes cut out | The first stencil swings up against the bricks; the can rises and shakes. |
| 2 | 3.0 | Spray across the gaps | White mist passes over the card; paint builds on card and wall alike. |
| 3 | 6.0 | Lift: a sharp white shape | The card hinges away: a crisp white plane silhouette on the brick. |
| 4 | 9.0 | Second card, second colour | Teal then black layers, sprayed and lifted faster; a drip runs. |
| 5 | 12.0 | Cut, spray, lift | Wide: the finished three-colour piece on the wall, cards stacked below, sun raking. |

**Camera.** Three-quarter on the wall, close during the spray, pull back for the hero. **Sound.** Street room
tone, ball-rattle shake, a hiss per pass (from the path table), a card flap, a low beat. **Wow.** Beat 3: the
fuzzy sprayed card lifting to leave a crisp shape. **Watch out for.** Mist as a flat sprite (soft cone with
depth); brick texture bloat; the wall too dark; imitating any known street artist's imagery (paper plane only).
**Differs from.** rubber-stamp, risograph, linocut, uv-reveal, light-painting.

## 198 · scratchboard — "Scratch light out of black"

**Look.** A board coated in matte black ink over white clay, lying on a drawing table under a warm lamp. A small
steel scraper blade moves on its own; where it passes, the black is removed in a fine groove showing bright white,
with tiny curls of black dust at the groove's edge. The picture is an original owl on a branch built entirely from
white lines: long contour strokes, short feather hatching, stippled eyes. The grooves are real relief: lamp light
catches their edges.

**Mechanic and planner.** `scratch-plan.js`: a stroke table (seeded from a few hand-placed contour curves plus
procedural feather hatching that follows the form): {polyline, width, start, duration}; ordered contours first,
then hatching by region, then highlights; reveal by arc length with the blade at the tip; dust particles are a
closed-form puff per stroke. At beat 4 a cross-hatch pass makes the lit side brighter (tone by line density: state
the density per region in the plan).

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | A board painted black | The black board under the lamp; the blade touches down and one white line opens. |
| 2 | 3.0 | Every scratch is white | Contour lines trace an outline; close view of the groove and dust. |
| 3 | 6.0 | Short strokes make feathers | Rows of feather hatching spread over the body, quicker. |
| 4 | 9.0 | More lines, more light | Cross-hatching brightens one side; the eyes are stippled in. |
| 5 | 12.0 | Scratch light out of black | Wide: the white owl glowing out of the black board, which fills the frame. |

**Camera.** Low oblique for groove relief, follow the blade, rise to near top-down wide. **Sound.** Quiet room;
a dry scratch per stroke (length sets duration, from the table), soft ticks for stipple, a low warm final note.
**Wow.** Beat 3: feather hatching racing across the body. **Watch out for.** A black frame for the first 4 s
(start the first strokes at once and bring the lamp-lit table edge into frame); hairline strokes vanishing at
640 px (minimum 3 px); line shimmer. **Differs from.** linocut (carved block then printed), chalkboard,
light-painting, cyanotype.

## 199 · illuminated-initial — "Gold on the first letter"

**Look.** One page of cream vellum with slight cockle, lying on a dark oak desk beside a shell of gold and a
quill (props, still). The page has pale ruled lines and rows of dark "text" drawn as rhythmic pen strokes (not
readable words). At top left of the text block sits a large initial letter "A" in a square panel: deep blue and
vermilion fields, white dot-and-line filigree, green vines curling out into the margin with small leaves and
berries. Gold leaf is real metal: raised, mirror-bright, with moving highlights.

**Mechanic and planner.** `initial-plan.js`: ordered stages as tables: ruling lines draw; the letter outline is
inked by arc length; a raised gesso bed swells under the gold areas; gold leaf squares (seeded, slightly crooked,
overlapping) drop and are burnished from matte crinkled to mirror smooth by a moving burnisher; colour fields flood
in flat; white filigree and vines grow by arc length with leaves popping at fixed positions. The text rows write
themselves at an even pace throughout as background motion.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | A ruled page, one big letter | Ruling lines and the inked outline of the initial draw on. |
| 2 | 3.0 | Gold leaf goes on first | Small gold squares flutter down onto the raised bed inside the letter. |
| 3 | 6.0 | Rub it until it shines | The burnisher passes; crinkled matte gold turns mirror-bright. |
| 4 | 9.0 | Blue, red, then white lines | Colour floods the panel; white filigree and green vines curl into the margin. |
| 5 | 12.0 | Gold on the first letter | Slow orbit: highlights slide over the gold; the page fills the frame. |

**Camera.** Close on the initial (it fills at least half the frame from beat 2), low angle for gold relief, slow
orbit. **Sound.** Quiet scriptorium tone, quill scratches for the text, soft taps for leaf, a rubbing sweep, a
gentle modal bell figure. **Wow.** Beat 3: matte gold turning to mirror under the burnisher.
**Watch out for.** Gold reading as flat yellow (needs environment reflection and relief); the pen-stroke text
shimmering; the initial small on a mostly empty page; real readable text (none). **Differs from.**
embossed-letterpress, kintsugi, typewriter, guilloche, art-nouveau (191).

## 200 · cloisonne — "Wire, enamel, fire"

**Look.** A round copper disc about a hand wide on a jeweller's bench. Thin brass wires stand on edge on it like
tiny fences, bent into the outline of a medallion: a border of petals and, in the middle, the numerals **200**.
Enamel is poured as grainy matte paste in jewel colours (cobalt, turquoise, emerald, ruby, ivory); after firing it
is glassy, deep and translucent, level with the wire tops, with bright specular highlights and the brass lines
gleaming between cells.

**Mechanic and planner.** `cell-plan.js`: the design as closed wire polylines (petal border generated by rotation,
numerals from simple stroke outlines); wires placed in order by arc length with a small drop-in; cells detected from
the wires with a colour table (adjacent cells differ: assert); fill level per cell rises with a grainy paste
texture; firing = a heat glow sweeping the disc that swaps paste for glossy glass (roughness and colour depth
change, level sinks slightly, then a second top-up fill and a polish wipe that makes wire tops shine). The number
200 is the count of styles in the atlas; STYLE.md says so.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | Brass wire, bent on edge | Wires drop onto the copper disc one by one, outlining petals. |
| 2 | 3.0 | Each cell gets one colour | Grainy enamel paste fills cell after cell; the numerals' cells fill ivory. |
| 3 | 6.0 | Fire turns paste to glass | An orange heat glow sweeps across; matte paste becomes glossy and deep. |
| 4 | 9.0 | Polish until the wire shows | A polishing sweep: the surface levels and the brass lines flash. |
| 5 | 12.0 | Two hundred styles | Slow turn of the finished medallion, "200" gleaming, filling the frame. |

**Camera.** Close three-quarter so wire height reads, top-down for the fill, low sweep for the firing glow, slow
orbit hero. **Sound.** Workshop tone, a tiny metallic tick per wire, soft granular pour per cell, a rising roar
for the kiln, a bright sustained bell chord at the end. **Wow.** Beat 3: the glow passing and matte cells turning
to glass. **Watch out for.** Wires too thin at 640 px (at least 4 px in wides); paste and glass looking the same
(grain and roughness against gloss and depth); the disc small in frame. **Differs from.** stained-glass, mosaic,
coin-relief, kintsugi, marquetry.
