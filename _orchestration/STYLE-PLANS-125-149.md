# Style plans 125–149: storyboards and run rules (written 2026-12-05, run 6)

Twenty-five new styles. The owner asked on 2026-12-05 for them to be built from the Mac mini and deposited on Panther
beside 01–124. One agent builds one style. Orchestrator: Claude (Builder session on the mini).

A builder needs: `prior/BUILDER-BRIEF.md`, "Rules for every builder" in `prior/STYLE-BRIEFS-91-100.md`, "Rules for this
run" in `prior/STYLE-PLANS-113-124.md`, then **"Run 6 rules" below (they win where they differ)** and its own section.

## Run 6 rules (these override the older docs)

- **Paths.** `SK` = `~/Library/CloudStorage/Dropbox/D Second Brain/Skills/3d-style-atlas` (unchanged).
  `PILOT` = `/Volumes/New Home/Builder/3d-style-atlas-125-149` — NOT Panther. Build your demo at `PILOT/NN-<id>/`.
  The orchestrator copies finished demos to Panther. Never write to `/Volumes/Panther`.
- **Every command that starts Node/HyperFrames/Chrome goes through the wrapper:**
  `RUN="/Volumes/New Home/Builder/3d-style-atlas-125-149/_orchestration/run.sh"` then
  `"$RUN" node "$SK/scripts/build.mjs" "$PROJ" --skip-render`, `"$RUN" node "$SK/scripts/check-frames.mjs" ...`,
  `"$RUN" npx hyperframes snapshot ...`. It sets the cache directory that makes Chrome work here and takes a lock so only
  ONE job runs at a time on this 16 GB machine. A call may wait several minutes for the lock: use long timeouts
  (10 min) or background runs. Never call build/check/render/snapshot without it. If it exits 75 (disk low), stop and report.
- **The boot disk is nearly full.** Write nothing under `~` (except your style folder in `SK/styles/<id>/`) and nothing
  in `/tmp`. Temp files go inside your own project folder and are removed when done.
- **Topic = the phenomenon or craft itself**, built as storyboarded: beat times, labels word for word, title, look,
  mechanic. Every label is 26 characters or fewer (checked by script). Change one only if it cannot be made readable; say so.
- **Captions:** cap height at least 3 % of frame height, bold, on a contrasting plate, in ONE fixed region for the whole
  demo, never in the top-left 140 × 110 px (the reels put a number badge there), exactly one label visible at every
  instant 0–15 s (cross-fade), each fully readable for 1.5 s or more, never covered by the subject.
- **No hands, no people, no characters, no brands.** Tools and probes move on their own.
- **Fill the frame; bright by default.** Dark-by-design styles (127, 128, 131 beat 5, 132, 141, 142, 143 screen, 149 scope)
  are allowed only because the subject glows: it must fill the frame and stay readable in a still.
- **Planner first, Node-safe, seeded; nothing steps in `renderAt(t)`.** Precompute under ~3 s at load. Where picture
  (Chrome) and sound (Node) depend on the same decision, derive it from integer/table data or compare fingerprints.
- **Done** = the "Done means" list in the older rules, measured on the last run, plus `Motion type:` line in `STYLE.md`.
- **Report** in the brief's format, under 250 words, and name the weakest still honestly.

| # | id | Demo title | Signature mechanic | Motion type |
|---|---|---|---|---|
| 125 | snow-globe | Shake, then wait | a shake whites out a tiny world; flakes settle one by one | Analytical |
| 126 | lava-lamp | Heat makes it rise | warm wax swells, pinches off, rises, cools, sinks | Art-directed cycle |
| 127 | soap-film | Colour from thickness | a draining film's thickness sets its interference colour | Analytical |
| 128 | aurora | Sky on fire, quietly | particles steered by a field light curtains in the sky | Art-directed |
| 129 | model-railway | One train per block | block signals hold one train while another clears | Exact timetable |
| 130 | claw-machine | So close | a claw plan: line up, drop, close, lift, carry, release | Art-directed |
| 131 | peg-lights | One peg at a time | glowing pegs pushed into a board resolve into a picture | Exact plan |
| 132 | bioluminescence | Light only when touched | water glows where it is disturbed, then fades | Analytical decay |
| 133 | orrery | Clockwork solar system | tooth counts set each planet's year | Exact ratios |
| 134 | topo-stack | A hill, sliced flat | contour lines cut from sheets and stacked into terrain | Exact contours |
| 135 | frost-crystals | Ice draws itself | branching ice grows across a pane from seed points | Precomputed growth |
| 136 | sandcastle | Just add water | damp sand holds a moulded shape; the tide takes it back | Art-directed |
| 137 | pneumatic-tubes | Messages by air | capsules routed through a tube network by a diverter | Exact routing |
| 138 | ticker-tape | News by the inch | a type wheel stamps a running tape that piles up | Exact plan |
| 139 | holo-foil | Tilt for treasure | grating directions in foil turn tilt into colour | Analytical |
| 140 | iron-filings | See the invisible field | filings turn to the field of magnets under the paper | Exact field |
| 141 | sky-lanterns | Warm air wants up | heated air fills a paper lantern until it lifts | Art-directed |
| 142 | plasma-globe | Lightning you can touch | wandering streamers merge into one arc at a touch | Art-directed |
| 143 | oscilloscope | Two waves, one shape | two signals at right angles draw a figure | Exact |
| 144 | gummy | Squish and spring back | translucent jelly shapes wobble and light up from behind | Art-directed springs |
| 145 | marquetry | Painting with wood | veneer pieces sawn and inlaid; oil brings the picture up | Art-directed |
| 146 | coin-relief | Struck in one blow | two dies strike a blank into a coin in one hit | Art-directed |
| 147 | wind-tunnel | Shape decides the drag | smoke lines bend round shapes; wakes shrink | Analytical + art-directed wake |
| 148 | kaleidoscope | Three mirrors, a few beads | one real wedge of chips mirrored into a full pattern | Exact symmetry |
| 149 | radar-sweep | Echoes on a clock face | a rotating beam repaints fading blips | Exact plan |

Default beat starts are 0.0 / 3.0 / 6.0 / 9.0 / 12.0 unless a section says otherwise.

---

## 125 · snow-globe — "Shake, then wait"
**Look.** Bright desk by a window. Glass dome on a turned walnut base; inside, a tiny snowy village with a lighthouse and pines.
**Mechanic (`flurry.js`).** A few thousand seeded flakes (instanced). After the shake time each flake follows a closed form: a swirl that decays exponentially plus a terminal fall, with a computed settle time and landing spot; settled flakes raise a snow-cap height on roofs and ground. Glass: fresnel shell, pre-rendered refraction (see `glass-light`).
| Beat | Label | What happens |
|---|---|---|
| 1 | A tiny world under glass | Close on the dome, village clear, a few flakes still drifting down. |
| 2 | One shake stirs it all | The globe tips hard twice; the inside whites out completely. |
| 3 | Each flake drifts alone | Macro inside the swirl: individual flakes on their own curved paths. |
| 4 | Slowly, the storm settles | The village reappears through thinning snow; caps build on the roofs. |
| 5 | Stillness, until next time | Hero wide of the dome, lighthouse lamp glinting, last flakes landing. |
**Wow.** Beat 2: total white-out, then the village returning through it.
**Watch out.** Flakes + moving camera bloat the file: lock the camera in beats 3–4. Dome must fill the frame height.
**Differs from:** terrarium, ship-in-bottle, tiny-diorama.

## 126 · lava-lamp — "Heat makes it rise"
**Look.** A tall tapered glass vessel on a brushed metal base, glowing amber-magenta, on a warm sideboard at dusk. The lamp fills the frame.
**Mechanic (`blobs.js`).** Ray-marched SDF smooth-union blobs (see `liquid-chrome`, `kit/sdf.js`) clipped to the vessel. Each blob's height is a closed-form cycle (rise warm, sink cool) with seeded period and phase; splits are two centres diverging, merges the reverse. Brightness follows height (hotter near the bulb).
| Beat | Label | What happens |
|---|---|---|
| 1 | Cold wax sits and waits | Lamp off-ish: one dull slab at the bottom; the bulb clicks on. |
| 2 | A bulb warms it below | The slab brightens from beneath and starts to dome upward. |
| 3 | Warm wax swells and rises | A neck stretches, pinches off; the first blob floats up through frame. |
| 4 | Up top it cools and sinks | Blobs slow at the cap, dim, and sink past rising ones; two merge. |
| 5 | Round and round, for hours | Hero: full lamp in steady circulation, glow on the wall behind. |
**Wow.** Beat 3: the pinch-off.
**Watch out.** Keep the march cheap (≤ 64 steps). Emissive hue washes out under ACES: cap near 1.5 and let bloom carry it.
**Differs from:** liquid-chrome (mirror metal), ferrofluid, glassblowing.

## 127 · soap-film — "Colour from thickness"
**Look.** A wire loop lifted from a tray of soapy water, against black velvet with bright rim lights on the wire. The film fills the frame.
**Mechanic (`film.js`).** Thickness field h(x, y, t): closed-form drainage (thinner at the top, exponential in time) plus seeded swirl noise advected analytically. Colour = thin-film interference from a precomputed RGB-versus-thickness table. Below a threshold the film is black; that zone spreads down. The pop is a closed-form retracting rim with a ring of droplets.
| Beat | Label | What happens |
|---|---|---|
| 1 | Dip a wire in soapy water | The loop rises out of the tray carrying a clear, shimmering film. |
| 2 | The film is thinner on top | Side cutaway inset: the film drawn as a wedge, draining downward. |
| 3 | Thickness sets the colour | Head-on: horizontal colour bands appear, top to bottom. |
| 4 | Bands slide as it drains | Bands crawl downward and swirl; a slow push in. |
| 5 | Too thin: black, then pop | A black zone grows from the top; the film bursts into droplets. |
**Wow.** Beat 5: the burst.
**Watch out.** Fine bands alias: keep them ≥ 6 px, anti-alias in the shader. Say in STYLE.md it is not a fluid simulation.
**Differs from:** photoelastic-stress (colour from stress), paper-marbling, chromatography.

## 128 · aurora — "Sky on fire, quietly"
**Look.** Snowy tundra with a small cabin and a frozen lake, deep blue night. Curtains of green with violet-red tops. Snow is bright enough to read.
**Mechanic (`curtain.js`).** Diagram half: a globe with field lines; a particle stream is steered along them to a ring near the pole. Sky half: ribbon meshes along a seeded curve, folds travelling as a sum of sines, a vertical-ray shader, colour by height. All from t.
| Beat | Label | What happens |
|---|---|---|
| 1 | A quiet night up north | Wide tundra, cabin window lit, a faint glow on the horizon. |
| 2 | The sun throws particles | Cut to the diagram: a stream of particles flows toward a small Earth. |
| 3 | Earth's field steers them | Field lines light up; the stream bends and funnels to a polar ring. |
| 4 | Air glows where they land | Back on the tundra: the curtains ignite overhead; snow and lake turn green. |
| 5 | Green low, red up high | Camera tilts up into a full-sky corona, rays converging overhead. |
**Wow.** Beat 4: the sky igniting, with the reflection in the lake.
**Watch out.** Diagram beats must be bright and fill the frame. No dark, empty first three seconds.
**Differs from:** city-lights, star-chart, light-painting.

## 129 · model-railway — "One train per block"
**Look.** A model layout on a plywood baseboard under bright hobby-room light: green flock hills, tiny trees, a tunnel, a passing loop. Two box-and-cylinder trains in bright primary colours.
**Mechanic (`timetable.js`).** Track = closed spline cut into four blocks. Two trains with piecewise closed-form positions s(t). Signal colour is derived from block occupancy; sound from the same events.
| Beat | Label | What happens |
|---|---|---|
| 1 | A small world on a table | Low tracking shot beside the red train coming out of the tunnel. |
| 2 | The track is cut in blocks | From above: the loop tints into four coloured blocks, signals at each joint. |
| 3 | One train per block, ever | The block under each train lights as occupied; the tint follows them. |
| 4 | Red holds the second train | The fast blue train closes on the slow one; the signal snaps red; it stops short. |
| 5 | Green: the block is clear | The slow train clears; green; the blue train pulls away. Wide hero of the layout. |
**Wow.** Beat 4: the near miss.
**Watch out.** Trains must be large in frame (exaggerate scale ×1.5). Check `tiny-diorama` and `subway-map` so it does not repeat them.
**Differs from:** tiny-diorama, subway-map, conveyor-factory, marble-run.

## 130 · claw-machine — "So close"
**Look.** Inside a bright candy-coloured arcade cabinet seen through the front glass: a pile of pastel capsules and simple soft shapes (spheres, cubes, stars; no characters), chasing marquee bulbs.
**Mechanic (`grab.js`).** A plan of phases: traverse X, traverse Y, drop, close, lift, swing (damped pendulum, closed form), carry, release. The capsule's grip state is planned, not simulated.
| Beat | Label | What happens |
|---|---|---|
| 1 | Line it up left to right | The gantry slides across; the claw's shadow crosses the prizes. |
| 2 | Then front to back | The gantry moves in depth; top-down inset shows the cross-hair. |
| 3 | Drop, close, and hope | The claw falls, prongs close round a gold capsule. |
| 4 | It holds... it holds... | Lifting: the capsule slips to one prong and swings; it stays on. |
| 5 | Down the chute: a win! | Release over the chute; the capsule pops open with a burst of stars. |
**Wow.** Beat 4: the slip and the swing.
**Watch out.** Glass reflections must not hide the prizes. Keep the claw large; push in for beats 3–4.
**Differs from:** conveyor-factory, pinball-table, mousetrap-chain.

## 131 · peg-lights — "One peg at a time"
**Look.** A black pegboard on a lightbox, translucent coloured pegs glowing where pushed in. Bright craft table around it until beat 5.
**Mechanic (`pegs.js`).** A hex grid. An original simple picture (a sailboat at sunset) as a table of peg colours, with an insertion order and time per peg. Each peg flies in, pushes through and lights. Instanced.
| Beat | Label | What happens |
|---|---|---|
| 1 | A dark board full of holes | Close on the board: empty holes, faint light behind. First peg approaches. |
| 2 | One peg, one dot of light | Macro: pegs push in one at a time, each lighting with a click. |
| 3 | Row by row, a shape grows | Faster: a curve of orange, then blue rows; still abstract this close. |
| 4 | Step back: it's a picture | Fast fill while the camera pulls back: the dots become a sailboat. |
| 5 | Lights off: only the glow | Room lights go down; the picture glows alone and fills the frame. |
**Wow.** Beat 4: the pull-back.
**Watch out.** Pegs ≥ 6 px in the wide. Beat-2 macro must not give the picture away.
**Differs from:** flip-dot (mechanical, one colour), pin-art, pointillism, mosaic, voxel.

## 132 · bioluminescence — "Light only when touched"
**Look.** A calm bay at night under a moon: dark water, pale sand, rock silhouettes. Electric blue-green light wherever the water is stirred.
**Mechanic (`glow.js`).** Disturbers follow precomputed paths (a breaking wave line, a school of fish, a boat hull). Glow at a point = sum over path samples of a kernel × exp(−age/τ): draw as age-faded ribbons and sparkle instances. Everything from t.
| Beat | Label | What happens |
|---|---|---|
| 1 | A dark, calm bay at night | Moonlit wide; a small wave runs up the sand with a first faint blue edge. |
| 2 | Stir the water: it glows | A skipped pebble: each splash blooms into a ring of blue light. |
| 3 | Tiny plankton flash blue | Macro under the surface: thousands of specks, each flashing once as a swirl passes. |
| 4 | Every wake writes in light | From above: a fish school draws long glowing curves; a hull cuts a bright V. |
| 5 | Then the sea goes dark | A long wave breaks blue along the whole shore, then the light ebbs. |
**Wow.** Beat 4: the school writing in light.
**Watch out.** Moonlight must keep shapes readable in every still. Thousands of sparkles bloat the MP4: lock the camera.
**Differs from:** light-painting, uv-reveal, ripple-interference.

## 133 · orrery — "Clockwork solar system"
**Look.** Brass, walnut and a warm glass lamp for the sun, on a desk in a daylight study. Four planets and a moon on arms.
**Mechanic (`gears.js`).** A gear train with integer tooth counts gives exact ratios; each planet's angle = crank angle × ratio. Gear meshing drawn from the same numbers.
| Beat | Label | What happens |
|---|---|---|
| 1 | Turn one small crank | Close on the crank turning; the planets start to move. |
| 2 | Gears share out the motion | The camera dives under the top plate: the train of gears meshing. |
| 3 | Tooth counts set each year | Two gear pairs highlighted in turn, small driving large, with their planets inset. |
| 4 | Inner worlds lap the outer | Back on top: the inner planet laps the others; trails drawn on the plate. |
| 5 | A year passes on the desk | Hero wide: the planets come into one line as the crank stops. |
**Wow.** Beat 2: under the plate.
**Watch out.** Read `clockwork/STYLE.md` first and keep this about orbital ratios, not a generic gear train. Brass needs an environment to reflect.
**Differs from:** clockwork, star-chart, tiny-planet, music-box.

## 134 · topo-stack — "A hill, sliced flat"
**Look.** Laser-cut plywood layers with burnt edges under raking light on a white workbench; one blue acrylic layer for a lake.
**Mechanic (`contours.js`).** `kit/heightfield.js` hill → contour polygons at N levels at load → one extruded sheet per level. A beam traces each outline; sheets lift and stack in order.
| Beat | Label | What happens |
|---|---|---|
| 1 | A real hill is all curves | A smooth translucent hill turning slowly on the bench. |
| 2 | Lines join equal heights | Level planes sweep up through it, leaving contour lines; it flattens to a map. |
| 3 | Cut one sheet per line | A laser dot traces a contour on plywood; the piece lifts out, edge smoking. |
| 4 | Stack them in order | Sheets drop one on another, fast; the flat map becomes a mountain. |
| 5 | Close lines mean steep | Low sweep past the cliff side, tight steps; then the gentle side. |
**Wow.** Beat 4: the stack.
**Watch out.** At least 10 layers so it reads as terrain; final model fills the frame.
**Differs from:** layer-print, cross-section, ct-scan, papercut-lightbox, weather-map.

## 135 · frost-crystals — "Ice draws itself"
**Look.** A window pane at blue dawn with a soft winter garden behind; white feathered ice with sparkle; gold-pink sunrise at the end.
**Mechanic (`dendrite.js`).** At load, a seeded branching growth with 60° side arms from a few seed points: a list of segments with birth times and widths. The pane shader draws segments older than t as ice with a normal-map sparkle; melt is a threshold sweeping back.
| Beat | Label | What happens |
|---|---|---|
| 1 | A cold night, a bare pane | The clear pane, breath of mist at the corners. |
| 2 | Ice starts at one speck | Macro: one seed; six arms push out. |
| 3 | Arms branch at one angle | Side arms sprout at the same angle again and again; a fern forms. |
| 4 | Frost ferns fill the pane | Pull back: several ferns race and meet, covering the glass. |
| 5 | Morning sun melts it away | The sun rises behind; the frost glows gold, then clears from the middle. |
**Wow.** Beat 4: the race to fill the pane.
**Watch out.** Growth must be identical in Node and Chrome (integer/table decisions). Keep it bright: no dark window.
**Differs from:** fogged-glass (a drawn line in mist), lichtenberg, differential-growth, reaction-diffusion.

## 136 · sandcastle — "Just add water"
**Look.** A bright beach at noon: pale dry sand, darker damp sand, turquoise water, a red bucket and a spade that move on their own.
**Mechanic (`mould.js`).** Dry sand = a closed-form cone at the angle of repose. Damp sand = bucket-moulded forms that keep their shape. The tide is a planned sheet of water; the castle's heights blend to a smooth mound as it passes.
| Beat | Label | What happens |
|---|---|---|
| 1 | Dry sand just slides away | A bucket of dry sand is tipped out: it slumps into a low cone. |
| 2 | Add water: grains hold on | Water pours; the sand darkens. Macro inset: grains bridged by water. |
| 3 | Pack, flip, tap, lift | The bucket packs, flips, taps and lifts: a crisp tower. |
| 4 | Towers, walls and a moat | Quick build: four towers, walls, a moat, a flag. |
| 5 | The tide takes it all back | A wave runs in; the castle slumps; smooth wet sand and a foam line. |
**Wow.** Beat 3: the lift. Beat 5: the wave.
**Watch out.** Sparkling sand is a file-size trap: static texture, locked camera. Castle fills the frame in beat 4.
**Differs from:** zen-sand, soft-clay, granular-sorting, pottery-wheel.

## 137 · pneumatic-tubes — "Messages by air"
**Look.** A cutaway of a cream 1930s-style office wall: brass fittings, glass tubes, teal capsules with felt ends. Bright.
**Mechanic (`network.js`).** A tube graph with three stations and a diverter. Each capsule has a planned route (`pathmath.octilinearRoute`) and a speed profile. Arrival times drive the bell.
| Beat | Label | What happens |
|---|---|---|
| 1 | Pop a note in a capsule | A rolled note drops into a capsule; the lid twists shut; into the inlet. |
| 2 | Air pressure does the rest | A side cutaway: air pushes the capsule up the first tube. |
| 3 | A switch picks the branch | At the diverter a flap swings; the capsule takes the left branch as another crosses. |
| 4 | Three floors in seconds | The camera rides beside the capsule through bends and floors. |
| 5 | Thunk. Message delivered | It drops into a brass catch tray; a bell; the note unrolls. |
**Wow.** Beat 4: the ride.
**Watch out.** The tube and capsule are the hero, not the rooms. Capsule large in every shot.
**Differs from:** marble-run, subway-map, conveyor-factory, dollhouse-cutaway.

## 138 · ticker-tape — "News by the inch"
**Look.** A brass ticker machine under a glass dome on a dark green desk in daylight; a ribbon of cream paper tape curling into a wire basket.
**Mechanic (`tape.js`).** Text → glyph columns (`kit/bitmapfont.js`) stamped by a type wheel onto tape moving at constant speed; one click per character. Tape path: a spline out of the machine into closed-form curls. Tape text is original words, no prices or numbers (e.g. IDEAS TRAVEL BY WIRE).
| Beat | Label | What happens |
|---|---|---|
| 1 | A wire brings the signal | A pulse runs down a wire into the machine; a coil twitches. |
| 2 | A wheel stamps each letter | Macro under the dome: the type wheel spins, stops, stamps; letters appear. |
| 3 | The tape never stops | The tape feeds out through a slot in the dome, steady. |
| 4 | Read it as it runs by | Head-on macro: the printed words stream across the whole frame. |
| 5 | A day of news, in a heap | Pull back: metres of tape coiled in the basket and over its rim. |
**Wow.** Beat 4 into 5: readable text, then the heap.
**Watch out.** Tape text ≥ 4 % frame height in beat 4. Use a glyph atlas (see `split-flap-board`).
**Differs from:** typewriter, split-flap-board, newspaper-press, flip-dot.

## 139 · holo-foil — "Tilt for treasure"
**Look.** Collectible cards on a white desk under a strong key light. Original abstract art only (a comet and crystal emblem); embossed silver frames.
**Mechanic (`foil.js`).** A grating shader: colour is a spectral function of the view and light directions against a per-region grating direction (stars, stripes, shards from a pattern table). The card's tilt follows a plan.
| Beat | Label | What happens |
|---|---|---|
| 1 | A plain card? Tilt it | A flat grey-looking card; it tilts and a band of colour crosses it. |
| 2 | Tiny grooves split light | Macro inset: parallel grooves, white light fanning into a spectrum. |
| 3 | Each angle, a new colour | Slow rock left to right: the whole card runs through the spectrum. |
| 4 | Patterns hide in the foil | A different tilt: stars and shards appear where the grooves turn. |
| 5 | The rare one: full rainbow | A fan of cards flips over one by one; the last is full-art foil, wave of colour. |
**Wow.** Beat 5.
**Watch out.** Glare washes it out: keep the key light narrow. Needs `computeTangents`. Card large and near head-on.
**Differs from:** photoelastic-stress, guilloche, glass-light, card-table.

## 140 · iron-filings — "See the invisible field"
**Look.** White paper on a pale wood table, top-down with a slight tilt; dark filings; red-and-blue bar magnets visible in a cutaway under the sheet.
**Mechanic (`field.js`).** Closed-form field of one or two dipoles. About ten thousand instanced short rods: angle = field direction at the rod, alignment eased in when a magnet arrives, a small planned drift toward the poles, a deterministic tap jitter. Field lines also traced at load for a faint overlay in beat 3.
| Beat | Label | What happens |
|---|---|---|
| 1 | Scattered iron, no pattern | Filings sprinkle onto the paper at random angles. |
| 2 | Slide a magnet underneath | The sheet goes semi-clear for a moment: a bar magnet slides under. Tap, tap. |
| 3 | Every grain turns in line | The scatter snaps into loops from pole to pole; faint lines overlay. |
| 4 | Opposite poles: bridges | A second magnet arrives, opposite pole facing: lines bridge the gap. |
| 5 | Like poles: a wall between | It flips: the lines push apart and leave a clear wall between them. |
**Wow.** Beat 3: the snap into loops.
**Watch out.** Dense detail: lock the camera; rods ≥ 5 px long. Custom instanced shader must apply `instanceMatrix`.
**Differs from:** ferrofluid (liquid spikes), magnetic-memory, cymatics.

## 141 · sky-lanterns — "Warm air wants up"
**Look.** Dusk by a still lake, deep blue to orange horizon. Plain cream paper lanterns with a wire ring and a small flame; warm glow.
**Mechanic (`lift.js`).** One hero lantern: the flame lights, an inflate parameter fills the paper, the interior warms in colour, lift-off when a planned buoyancy passes the weight. Then several hundred instanced lanterns with seeded launch times, closed-form ascent and drift in an analytic wind field, mirrored in the lake.
| Beat | Label | What happens |
|---|---|---|
| 1 | Paper, a frame, a flame | The hero lantern, slack, on a jetty; the flame catches. |
| 2 | The flame heats the air | Cutaway: warm air curls up inside; the paper fills out. |
| 3 | Warm air is lighter air | Small arrows: warm air up inside, cool air down outside. The lantern tugs. |
| 4 | So the lantern lifts off | It rises past the camera, glowing, and drifts out over the water. |
| 5 | Hundreds rise on the wind | Tilt up and back: the sky and the lake fill with lanterns. |
**Wow.** Beat 5.
**Watch out.** Hero lantern fills the frame in beats 1–3. Plain lanterns: no script, symbols or motifs.
**Differs from:** fireworks, city-lights, inflatable, murmuration.

## 142 · plasma-globe — "Lightning you can touch"
**Look.** A clear glass sphere on a black base on a desk, violet-pink streamers with blue-white cores; rim light on the glass; the globe fills the frame.
**Mechanic (`arcs.js`).** Streamers = seeded curves from the core to the glass, endpoints wandering by smooth closed-form noise of t. A metal-tipped probe (no hand) follows a plan; while it touches, streamer weights ease toward one thick arc ending at the contact point.
| Beat | Label | What happens |
|---|---|---|
| 1 | A glass ball of thin gas | The globe, dark inside; glass highlights; a faint glow at the core. |
| 2 | High voltage at the core | The core electrode lights; first streamers reach out. |
| 3 | Streamers wander the glass | A dozen streamers drift and fork across the inside of the sphere. |
| 4 | Touch: they all find you | The probe touches: every streamer swings into one fat arc that follows it. |
| 5 | The easiest path wins | Two probes: the arc splits, then jumps to the nearer one. Probe leaves; streamers spread. |
**Wow.** Beat 4.
**Watch out.** Additive glow + bloom can blank the frame: keep cores thin. Glass must read as a sphere (reflections, rim).
**Differs from:** lichtenberg, cloud-chamber, neon-sign, laser-mirrors.

## 143 · oscilloscope — "Two waves, one shape"
**Look.** A vintage bench instrument: cream case, round green phosphor screen with graticule, knurled knobs that visibly turn, on a bright workbench. The round screen fills most of the frame.
**Mechanic (`xy.js`).** XY mode: beam = (sin(a·u + φ), sin(b·u)). Afterglow drawn in closed form by evaluating the curve over the last τ seconds with fading. Knob angles set a:b and φ from a plan. Two small strip traces show the source waves.
| Beat | Label | What happens |
|---|---|---|
| 1 | A dot rides one wave | One strip wave; the dot on the screen moves straight up and down. |
| 2 | Add a second, sideways | A second strip wave; the dot now also moves side to side: a slanted line. |
| 3 | Same pitch: a circle | The phase knob turns: the line opens into an ellipse, then a circle. |
| 4 | Double one: a figure 8 | The frequency knob clicks: the circle folds into a figure of eight. |
| 5 | Ratios draw the knots | The knob steps through ratios: knots of three and four lobes, slowly turning. |
**Wow.** Beat 5: the knots turning as if solid.
**Watch out.** This is NOT `crt-retro` (no raster, scan lines or pixels) and not `fourier-epicycles`: the hero is one beam with afterglow and real knobs. Beam ≥ 4 px wide.
**Differs from:** crt-retro, fourier-epicycles, string-art, pendulum-wave, guilloche.

## 144 · gummy — "Squish and spring back"
**Look.** Translucent jelly sweets in bright fruit colours on white marble: simple original shapes (stars, rings, domes, worms; no bears, no brands). Soft daylight plus a backlight.
**Mechanic (`wobble.js`).** Squash and stretch from a closed-form damped spring (`kit/choreo.js`) per sweet, triggered by planned events (demould, drop, poke by a wooden stick). Material: fresnel + back-light transmission from an approximate thickness, a soft inner glow.
| Beat | Label | What happens |
|---|---|---|
| 1 | Warm syrup fills the mould | Coloured syrup pours into a tray of shaped hollows. |
| 2 | Cool it and it sets | Frost breath crosses the tray; the surfaces go from wet shine to soft sheen. |
| 3 | Pop them out: they wobble | The mould flips and lifts; sweets land and jiggle. |
| 4 | Light shines right through | A backlight sweeps across: each sweet lights up like coloured glass. |
| 5 | Stretch, squash, spring | A stick pokes and drops them in a row: a wave of wobbles. |
**Wow.** Beat 4: the backlight sweep.
**Watch out.** Sweets large in frame (×1.5 scale). Wobble must settle exactly (closed form), no drift.
**Differs from:** soft-clay, inflatable, liquid-chrome, glass-light, toy-brick.

## 145 · marquetry — "Painting with wood"
**Look.** A craftsman's bench in daylight. Veneers in five tones (kit wood textures, different grain directions). An original landscape picture: sun, two hills, a tree, a river.
**Mechanic (`veneer.js`).** The picture as a table of polygons, each with a species, grain angle, cut order and drop time. A fret-saw blade traces each outline; the piece lifts and drops into its recess. Oil is a sweep line that raises saturation and contrast behind it.
| Beat | Label | What happens |
|---|---|---|
| 1 | Thin sheets of many woods | Veneer sheets fan out: pale, honey, red, brown, near black. |
| 2 | Saw each shape by its line | A fine blade follows a drawn line; a hill-shaped piece lifts out. |
| 3 | Grain is the brushstroke | Two pieces side by side, grain turned: one reads as sky, one as water. |
| 4 | Piece by piece, they lock | Pieces drop into the panel in quick order; the picture appears, still dull. |
| 5 | One coat of oil: it glows | A cloth pad wipes across: behind it the wood turns deep and rich. |
**Wow.** Beat 5: the oil line.
**Watch out.** Strong grain can swamp the picture: keep tone contrast between neighbours. Panel fills the frame from beat 4.
**Differs from:** mosaic, stained-glass, kintsugi, linocut, tessellation-morph.

## 146 · coin-relief — "Struck in one blow"
**Look.** A bright mint press in steel and brass, raking key light so relief reads. An original design: a lighthouse with rays on one side, a wreath on the other; rim lettering ONE IDEA.
**Mechanic (`strike.js`).** Relief height maps baked once (`relief.bakeHeightLayers`, see `embossed-letterpress`). The strike plan drives the die position, the blank's relief height (0 → 1 at impact), a rim-flow term and the eject, spin and fall of the coin.
| Beat | Label | What happens |
|---|---|---|
| 1 | A plain disc of metal | A blank slides into the collar under the press. |
| 2 | Two dies, cut in reverse | The upper die turns to camera: the design sunk into it, mirrored. |
| 3 | One blow marks both sides | Slow motion: the die comes down; flash; it lifts on gleaming relief. |
| 4 | Metal flows into the die | Macro across the face: the lighthouse standing up from the field; the reeded edge. |
| 5 | Thousands, all identical | The coin ejects, spins and lands in a stream of identical coins pouring into a bin. |
**Wow.** Beat 3: the strike.
**Watch out.** Metal needs an environment; keep emissive detail out of glare. No real currency, no numbers.
**Differs from:** embossed-letterpress, newspaper-press, conveyor-factory, guilloche.

## 147 · wind-tunnel — "Shape decides the drag"
**Look.** A white test section with a dark back panel and a glass side; thin white smoke lines; a model on a sting; a drag needle with no numbers.
**Mechanic (`flow.js`).** Streamlines from closed-form potential flow (cylinder; a source–sink body for the teardrop), traced at load from seeded start heights; smoke dashes travel along them at local speed. Wakes are art-directed: alternating shed vortices at planned positions behind the bluff shapes. State this plainly in STYLE.md (not CFD).
| Beat | Label | What happens |
|---|---|---|
| 1 | Smoke shows how air moves | Empty section: straight smoke lines stream across. |
| 2 | A flat face: churning wake | A brick rises in: lines pile up in front; a wide, rolling wake; needle high. |
| 3 | A ball: better, not clean | It becomes a sphere: lines hug the front; a narrower flapping wake. |
| 4 | A teardrop: air closes up | It stretches into a teardrop: the lines rejoin behind; needle drops. |
| 5 | Smooth flow, less drag | All three stacked for comparison, wakes side by side. |
**Wow.** Beat 4: the wake collapsing as the tail grows.
**Watch out.** Lines ≥ 4 px, model large. Not `schlieren` (no heat shimmer or density imaging).
**Differs from:** schlieren, vortex-rings, ripple-interference, weather-map.

## 148 · kaleidoscope — "Three mirrors, a few beads"
**Look.** Jewel-coloured glass chips; a brass tube with a leather wrap on a white table; a clean cutaway.
**Mechanic (`mirror.js`).** The object cell: a few glass chips in a triangular chamber, positions closed-form in the tube's rotation angle (seeded phases, rest poses per beat), rendered to a target. A shader folds screen coordinates into the fundamental triangle by repeated reflection (exact symmetry) and samples it.
| Beat | Label | What happens |
|---|---|---|
| 1 | A window of pure pattern | Full frame: a symmetric rosette of colour, slowly breathing. |
| 2 | Turn it: all new again | The pattern tumbles and settles into a different rosette, twice. |
| 3 | Inside: just three mirrors | Pull out through the eyepiece: the tube; a cutaway shows three long mirrors. |
| 4 | And a few bits of glass | The end cell opens: a handful of loose chips, nothing else. |
| 5 | One wedge is real | Back in the pattern: one wedge stays bright, the copies dim to their own mid-tone. |
**Wow.** Beat 5: seeing that one wedge is the whole thing.
**Watch out.** An earlier run dropped this idea as too close to `inkblot` / `infinity-mirror`: the cutaway and the real-wedge reveal are what make it its own. Anti-alias the mirror seams.
**Differs from:** inkblot, infinity-mirror, tessellation-morph, stained-glass.

## 149 · radar-sweep — "Echoes on a clock face"
**Look.** A bright coast: a rotating dish on a headland, three simple boats and a plane. Then a round green scope with range rings in a grey console.
**Mechanic (`echo.js`).** Targets move on planned paths. Antenna angle = ω·t. Each blip was last painted at the most recent time the beam crossed its bearing (closed form) and fades as exp(−age/τ). Range comes from the echo delay, shown as a pulse ring out and back.
| Beat | Label | What happens |
|---|---|---|
| 1 | A dish spins, pinging | The dish turns on the headland; a pulse ring leaves it across the sea. |
| 2 | Echoes come back late | The ring meets a boat; a fainter ring returns to the dish. |
| 3 | Later means farther away | Two boats, two echoes; the camera rises to look straight down. |
| 4 | Each sweep repaints them | The top-down sea cross-fades into the scope: the same layout as glowing blips. |
| 5 | Fading dots show the path | Several sweeps: each target leaves a fading trail along its course. |
**Wow.** Beat 4: the sea becoming the scope.
**Watch out.** Scope fills the frame in beats 4–5; blips ≥ 10 px. Not `crt-retro` and not 143: no knobs-and-beam story.
**Differs from:** crt-retro, oscilloscope, weather-map, star-chart, ripple-interference.

---

## Orchestrator log

(filled in as builders report)

- 126 lava-lamp: DONE, passed checks, stills reviewed by orchestrator, copied to Panther (2.8 MB, CRF 22, audio mean -22.9 / max -2.0 dB; final wide uses about a quarter of the frame width, wax shading flat).
- 127 soap-film: DONE, passed checks, stills reviewed by orchestrator, copied to Panther (5.0 MB, CRF 22, audio mean -24.9 / max -1.1 dB; beat 1 film is plain grey, tray ripples busy, bare loop at the very end).
- 125 snow-globe: DONE, passed checks, stills reviewed by orchestrator, copied to Panther (8.2 MB, CRF 22, audio mean -24.3 / max -1.1 dB; globe about half the frame width in the shake shot, macro beat busy, dome edge passes under the caption at 12.15 s).
- 128 aurora: DONE, passed checks, stills reviewed by orchestrator, copied to Panther (10.3 MB, CRF 22, audio mean -21.0 / max -2.3 dB; corona soft with a dark centre, reds more vivid than real, beat-4 label about 0.4 s ahead of the sky lighting).
- 131 peg-lights: DONE, passed checks, stills reviewed by orchestrator, copied to Panther (7.7 MB, CRF 22, audio mean -24.8 / max -2.2 dB; caption on the small side, lights-off hero hazy, beats 2-3 dark, first peg small).
- 132 bioluminescence: DONE, passed checks, stills reviewed by orchestrator, copied to Panther (8.5 MB, CRF 22, audio mean -21.0 / max -2.8 dB; plankton macro beat is sparse specks, beat 5 opens dark before the wave lights the shore, boat V weaker than fish trails).
- 130 claw-machine: DONE, passed checks, stills reviewed by orchestrator, copied to Panther (6.5 MB, CRF 22, audio mean -24.2 / max -1.1 dB; claw shadow is a planned disc and faint, claw + capsule fill the middle third in beat 4, prongs pass through neighbouring prizes; builder briefly ran its own preview server outside the wrapper, stopped).
- 129 model-railway: DONE, passed checks, stills reviewed by orchestrator, copied to Panther (10.0 MB, CRF 22, audio mean -24.0 / max -1.5 dB; in the final wide the signal the label refers to is red again, blocks unequal, a stone filler block shows by the tunnel).
- 134 topo-stack: DONE, passed checks, stills reviewed by orchestrator, copied to Panther (6.7 MB, CRF 22, audio mean -26.1 / max -1.4 dB; laser head is a plain dark box, smoke is soft grey puffs, caption covers the front-left corner in wides).
- 133 orrery: DONE, passed checks, stills reviewed by orchestrator, copied to Panther (7.5 MB, CRF 22, audio mean -22.9 / max -2.3 dB; moon orbits 4x a year not ~12, beat-3 second pair is large-drives-small, a glare band on the plate underside around 7.5 s, Mars clipped at the right edge at 9.15 s).
- 135 frost-crystals: DONE, passed checks, stills reviewed by orchestrator, copied to Panther (6.3 MB, CRF 22, audio mean -21.2 / max -2.7 dB; wide shot reads as a lace of six-armed stars rather than curved plumes, twigs about 1 px, melted middle turns muddy pink).
- 136 sandcastle: DONE, passed checks, stills reviewed by orchestrator, copied to Panther (3.8 MB, CRF 22, audio mean -21.0 / max -2.4 dB; mid-slump towers flatten into discs, final mound flat and brown at about 56 % of frame width, bucket crosses above the castle on its way out).
- 137 pneumatic-tubes: DONE, passed checks, stills reviewed by orchestrator, copied to Panther (4.1 MB, CRF 22, audio mean -21.7 / max -1.1 dB; final shot is a medium of the arrival desk with the capsule about a quarter of frame width, plain walls leave empty space, diverter tubes overlap instead of a real Y).
- 138 ticker-tape: DONE, passed checks, stills reviewed by orchestrator, copied to Panther (7.1 MB, CRF 22, audio mean -24.3 / max -1.1 dB; captions scroll in like tape so the next label slides in just before each beat, type-wheel face is a plain brass disc, heap loops pass through each other, wall fills the top fifth of the final wide).
- 139 holo-foil: DONE, passed checks, stills reviewed by orchestrator, copied to Panther (6.3 MB, CRF 22, audio mean -26.4 / max -1.1 dB; beat 4 reads as sparkle on a few facets rather than whole glowing stars, beat-5 label about 0.6 s ahead of the rare card, macro groove spacing illustrative).
- 140 iron-filings: DONE, passed checks (builder ran --deep OK on 15 stills; orchestrator re-rendered the same code once to test audio, so RUN.txt now shows 5 stills without the deep line), stills reviewed, copied to Panther (10.9 MB at CRF 26, camera locked, 8,600 rods; MP4 audio measures mean -25.4 / max -6.2 dB against sfx.wav -20.5 / -1.5, reproducible on re-render, cause not found: in range but about 5 dB quieter than the source; like-pole wall and bridge density are art-directed; N/S letters faint).
- 142 plasma-globe: DONE, passed checks, stills reviewed by orchestrator, copied to Panther (3.1 MB, CRF 22, audio mean -25.2 / max -1.8 dB; globe about 60 % of frame width, bundled arc thinner than ideal, streamers lean to the upper half).
- 143 oscilloscope: DONE, passed checks, stills reviewed by orchestrator, copied to Panther (7.8 MB, CRF 22, audio mean -24.4 / max -2.5 dB; circle label appears over an ellipse for about 0.6 s, ratio changes are blends so in-between shapes tangle, strip windows bloom on fast waves).
- 141 sky-lanterns: passed checks but SENT BACK once: crowd visible from about 11 s, before its beat; builder asked to hold the crowd until 12.0 s and keep the hero large in beat 4.
- 141 sky-lanterns: DONE after one fix round (crowd now hidden until 12.0 s, hero alone in beat 4), passed checks, stills reviewed by orchestrator, copied to Panther (5.5 MB, CRF 22, audio mean -25.4 / max -2.8 dB; slack lantern in beat 1 reads as a lumpy cushion, paper peach-white not gold, some crowd lanterns appear already airborne).
- 144 gummy: DONE, passed checks, stills reviewed by orchestrator, copied to Panther (5.1 MB, CRF 22, audio mean -21.8 / max -1.9 dB; backlight glow in beat 4 is moderate and the jelly is shaded opaque, mould holes go right through).

## PAUSED 2026-12-05: owner's usage limit reached

- On Panther, reviewed: 125 to 144 (20 of 25).
- Stopped mid-build with a HANDOFF.md requested from each builder: 145 marquetry, 146 coin-relief, 147 wind-tunnel, 148 kaleidoscope. Check each project folder and SK/styles/<id>/ for HANDOFF.md; partial code may exist without one.
- Not started: 149 radar-sweep.
- To resume: launch one builder per unfinished style with LAUNCH.md (it tells a builder to continue from HANDOFF.md), review with review.sh, copy with deliver.sh.
- Still to do after all 25: copy this _orchestration folder's new files to Panther/_orchestration, run build-index.mjs and build-gallery.mjs (re-insert the links line under the gallery subtitle), refresh the skill/ snapshot, update SKILL.md count, build reels 125-149 (copy build-reels-113-124.sh and change the ranges and master names). No git push or site republish without the owner's yes.

## RESUMED 2026-12-05 after the limit reset

- 145 marquetry: DONE, passed checks, stills reviewed by orchestrator, copied to Panther (2.7 MB, CRF 23, audio mean -23.6 / max -2.0 dB; mid-move frames around 8.7 s are mostly plain bench, soft white hotspot on the oiled right side, oiled padauk strong orange-red).
- 147 wind-tunnel: DONE, passed checks, stills reviewed by orchestrator, copied to Panther (8.8 MB, CRF 22, audio mean -23.2 / max -1.8 dB; caption on the small side, in the final three-way comparison the models are small and the bottom gauge sits under the caption plate, wake is art-directed not CFD).
- 146 coin-relief: passed checks but SENT BACK once: struck relief barely reads on the gold coin and beat 4 showed only the reeded edge.
- 146 coin-relief: DONE after one fix round (grazing light, darker field, macro across the face), passed checks, stills reviewed by orchestrator, copied to Panther (5.4 MB at CRF 24, audio mean -23.3 / max -1.3 dB; faint light ticks under the reeds at 11.3-11.6 s, coins in the heap overlap and sparkle).
- 148 kaleidoscope: DONE, passed checks, stills reviewed by orchestrator, copied to Panther (7.8 MB, CRF 22, audio mean -24.2 / max -1.4 dB; chips read as flat candy shapes more than jewel glass, three mirrors read only fairly well, long mirrors reflect only the studio).
- 149 radar-sweep: DONE, passed checks, stills reviewed by orchestrator, copied to Panther (5.5 MB, CRF 22, audio mean -21.9 / max -2.9 dB; pulse arcs are soft bloomed crescents, plain grey console fills about a third of the frame in beats 4-5).

## Run 6 closed 2026-12-05: the atlas is at 149

25 styles added (125–149), all DONE above; 141 and 146 were sent back once for a fix round. Built on the Mac mini (16 GB M4), four
Opus 5.5 builders at a time, every HyperFrames job serialised through `run.sh`; demos built on New Home, reviewed, then copied to
Panther and verified byte for byte. The run was interrupted once by the usage limit and resumed from the builders' saved state.
Index (`references/style-index.json`, `STYLES.md`, 150 entries with `neutral`), `gallery.html` (links line kept) and
`contact-sheet.jpg` rebuilt for 149 styles. `scripts/build-index.mjs` got six id-based category rules for 125–149 (no older style
changed category). `SKILL.md` updated (count, description list, a 125–149 paragraph, Limits heading). Skill copied into `skill/`.
`_ALL VIDEOS/` has flat copies, `Breakout 125-149` and `Master Video 01-149` (plain + numbered; built by `build-reels-125-149.sh`,
kept beside this file). Not watched in motion; audio measured, not heard. NOT committed or pushed; the website is untouched.

Lessons for the next run:
- On this Mac: `HYPERFRAMES_CACHE_DIR=~/.cache/hyperframes-runs` (New Home is refused as a cache), and use `ffmpeg-full`
  (`/opt/homebrew/opt/ffmpeg-full/bin`) for anything with `drawtext` (gallery contact sheet, numbered reels).
- `check-frames` prints audio levels but does not always write them to RUN.txt; ask builders to quote both sfx.wav and MP4 levels.
  140 iron-filings has an unexplained 5 dB drop from sfx.wav to the MP4.
- Common weak spots this run: labels that run ahead of their picture, a reveal shown before its beat (141), and a signature
  quality that does not read in stills (146). Say "the thing the label names is on screen when the label appears" in the launch prompt.
- Copying the skill folder to Panther over SMB takes more than ten minutes; run it in the background.
