# Style plans 150–165: storyboards and run rules (written 2026-12-05, run 7)

Sixteen new styles. The owner asked on 2026-12-05 (right after run 6) for "the next 16", built from the Mac mini and
deposited on Panther beside 01–149. One agent builds one style. Orchestrator: Claude (Builder session on the mini).

A builder needs: `prior/BUILDER-BRIEF.md`, "Rules for every builder" in `prior/STYLE-BRIEFS-91-100.md`, "Rules for this
run" in `prior/STYLE-PLANS-113-124.md`, "Run 6 rules" in `prior/STYLE-PLANS-125-149.md`, then **"Run 7 rules" below
(they win where they differ)** and its own section.

## Run 7 rules (these override the older docs)

- **Paths.** `SK` = `~/Library/CloudStorage/Dropbox/D Second Brain/Skills/3d-style-atlas` (unchanged).
  `PILOT` = `/Volumes/New Home/Builder/3d-style-atlas-150-165` — NOT Panther, NOT the 125-149 folder. Build your demo at
  `PILOT/NN-<id>/`. The orchestrator copies finished demos to Panther. Never write to `/Volumes/Panther`.
- **Every command that starts Node/HyperFrames/Chrome goes through the wrapper:**
  `RUN="/Volumes/New Home/Builder/3d-style-atlas-150-165/_orchestration/run.sh"` then
  `"$RUN" node "$SK/scripts/build.mjs" "$PROJ" --skip-render`, `"$RUN" node "$SK/scripts/check-frames.mjs" ...`,
  `"$RUN" npx hyperframes snapshot ...`. It sets the cache directory that makes Chrome work here and takes a lock so only
  ONE job runs at a time on this 16 GB machine. A call may wait several minutes for the lock: use long timeouts
  (10 min) or background runs. Never call build/check/render/snapshot without it. If it exits 75 (disk low), stop and report.
- **No local servers.** No `hyperframes preview`, no dev server, no Browser pane. Stills only, through the wrapper.
- **The boot disk is nearly full.** Write nothing under `~` (except your style folder in `SK/styles/<id>/`) and nothing
  in `/tmp`. Temp files go inside your own project folder and are removed when done.
- **Topic = the phenomenon or craft itself**, built as storyboarded: beat times, labels word for word, title, look,
  mechanic. Every label is 26 characters or fewer (checked by script). Change one only if it cannot be made readable; say so.
- **Captions:** cap height at least 3 % of frame height, bold, on a contrasting plate, in ONE fixed region for the whole
  demo, never in the top-left 140 × 110 px (the reels put a number badge there), exactly one label visible at every
  instant 0–15 s (cross-fade), each fully readable for 1.5 s or more, never covered by the subject.
- **A label never runs ahead of its picture:** the thing the label names is on screen when the label appears.
  **A reveal is never visible before its beat** (hide it, do not just dim it).
- **The signature quality must read in a 640 px still** (relief, a shadow line, a sparkle, a thin groove): light and frame for it.
- **No hands, no people, no characters, no brands.** Tools and probes move on their own.
- **Fill the frame; bright by default.** Dark-by-design shots (151 beats 4–5 at dusk, 163 inside the dark box, 165 the
  crystal hollow) are allowed only because the subject glows: it must fill the frame and stay readable in a still.
- **Planner first, Node-safe, seeded; nothing steps in `renderAt(t)`.** Precompute under ~3 s at load. Where picture
  (Chrome) and sound (Node) depend on the same decision, derive it from integer/table data or compare fingerprints.
- **Done** = the "Done means" list in the older rules, measured on the last run, plus `Motion type:` line in `STYLE.md`.
- **Report** in the brief's format, under 250 words, name the weakest still honestly, and quote BOTH audio levels
  (sfx.wav and the rendered MP4, max and mean).

| # | id | Demo title | Signature mechanic | Motion type |
|---|---|---|---|---|
| 150 | sundial | Time, told by a shadow | the sun's computed path sweeps a gnomon shadow over hour lines | Exact sun geometry |
| 151 | lighthouse-lens | One flame, twenty miles | stepped glass rings bend a lamp's spread light into one beam | Analytical rays |
| 152 | newtons-cradle | In one side, out the other | momentum passes through a row of steel balls | Exact closed form |
| 153 | canal-lock | A staircase for boats | gates and sluices trade water levels to lift a boat | Exact level plan |
| 154 | rubber-stamp | Ink, press, repeat | a carved stamp inks and prints a repeating pattern | Exact plan |
| 155 | hourglass | Time you can pour | sand drains at a steady rate into a growing cone | Analytical |
| 156 | zipper | Two rows, one slider | a slider wedges offset teeth together one by one | Exact |
| 157 | pin-tumbler | The right key lines it up | a key's cuts lift pin stacks to the shear line | Exact plan |
| 158 | tree-rings | One ring for every year | a trunk section grows ring by ring; width follows the year | Precomputed growth |
| 159 | honeycomb | Six sides, no gaps | round wax cells pull into hexagons and fill with honey | Art-directed over an exact lattice |
| 160 | vinyl-groove | Sound, cut into a spiral | a stylus rides a wiggling groove that is the waveform | Exact |
| 161 | gyroscope | Spin keeps it standing | a spinning wheel leans without falling and circles instead | Analytical precession |
| 162 | punch-card | Holes that give orders | holes in a card pick which lifters rise, row by row | Exact plan |
| 163 | pinhole-camera | A tiny hole, a whole view | rays through one hole paint an upside-down image | Exact rays |
| 164 | archimedes-screw | Turn it and water climbs | a turning helix carries pockets of water uphill | Exact |
| 165 | geode | Plain outside, stars inside | a dull stone splits to show a crystal-lined hollow | Art-directed |

Default beat starts are 0.0 / 3.0 / 6.0 / 9.0 / 12.0 unless a section says otherwise.

---

## 150 · sundial — "Time, told by a shadow"
**Look.** A pale stone garden dial with a bronze gnomon, engraved hour lines and numerals, on a plinth in a sunny walled garden. Clean hard shadows. The dial face fills the frame.
**Mechanic (`sunpath.js`).** For a fixed latitude and date, the sun's altitude and azimuth as a closed form of hour angle; the shadow tip of the gnomon on the dial plane follows from that. Hour lines are precomputed from the same formula so the shadow lands on them exactly. The one key light moves with the planner's sun; shadow maps do the rest. The demo day runs morning to evening in 15 s with eased holds.
| Beat | Label | What happens |
|---|---|---|
| 1 | Morning: a long shadow | Low warm sun; a long shadow lies across the west side of the dial, already creeping. |
| 2 | The sun climbs, it shrinks | Wider shot showing the sun's arc direction; the shadow shortens and swings. |
| 3 | The edge marks the hour | Macro on the shadow edge crossing an engraved hour line and numeral. |
| 4 | Noon: shortest of the day | Top-down: the shadow is short and dead on the noon line. |
| 5 | A clock that never ticks | Hero three-quarter of the whole dial in late gold light, shadow long to the east. |
**Wow.** Beat 3: the knife-sharp shadow edge sliding exactly onto an hour line.
**Watch out.** Shadow acne and soft edges ruin it: tight shadow frustum, high map size, bias tuned. Engraving must read in a still (dark fill in the grooves). Do not let trees throw moving shadows on the face.
**Differs from:** clockwork (gears), star-chart (night sky), pendulum-wave.

## 151 · lighthouse-lens — "One flame, twenty miles"
**Look.** A brass-framed Fresnel lens of stepped glass rings round a small lamp, in a glazed lantern room. Day outside for beats 1–3, dusk for 4–5 with haze over the sea.
**Mechanic (`rings.js`).** A 2D profile of the lens: for each ring, the prism angle that sends a ray from the focal point out horizontal (closed form). A fan of seeded rays from the lamp is refracted per ring: with the lens lowered away they spread; with it in place they leave parallel. Rays drawn as glowing lines/thin quads in a light haze; the beam outside is a cone mesh whose spread comes from the same numbers. Glass: fresnel shell, no real refraction.
| Beat | Label | What happens |
|---|---|---|
| 1 | One lamp, light everywhere | Bare lamp lit; rays fan out in every direction and fade quickly. The lens hangs above, rising into place. |
| 2 | Rings of glass, like steps | The lens settles round the lamp; slow orbit shows the stepped rings and bullseye. |
| 3 | Each ring levels the light | Cutaway side view: rays hit ring after ring and all leave parallel. |
| 4 | It all leaves as one beam | Dusk. Outside the lantern: a single tight beam cuts the haze. |
| 5 | Seen from miles out at sea | Hero wide from the water: the tower, the beam sweeping past camera with a flare. |
**Wow.** Beat 3: the messy fan snapping into ruler-straight parallel rays.
**Watch out.** Beat 5 must not be a small tower in a dark frame: tower tall in frame, beam spanning the width, sky still blue-violet. Keep ray count modest (file size).
**Differs from:** glass-light, caustics, laser-mirrors (flat mirrors), infinity-mirror.

## 152 · newtons-cradle — "In one side, out the other"
**Look.** Five mirror-steel balls on fine twin threads from a walnut-and-brass frame, on a bright desk by a window. Environment reflections carry the look.
**Mechanic (`swing.js`).** Each ball is a pendulum with small-angle closed form; at every impact the planner swaps who is moving (n in, n out) at exact, precomputed times, with a slight per-cycle damping table. Impact times are an integer-indexed list shared by picture and sound (click on each).
| Beat | Label | What happens |
|---|---|---|
| 1 | Five steel balls at rest | Close on the still row; one end ball is already being drawn back by its thread. |
| 2 | Lift one and let it go | It swings in, clicks; the far ball flies out. Two full exchanges. |
| 3 | The push runs down the row | Slow-motion macro of one impact: a highlight pulse travels through the three still balls. |
| 4 | Two in, so two fly out | Two balls drawn back and released; two leave the other side. |
| 5 | Click, click, until still | Hero wide: steady exchange, swings shrinking slightly, sun glints. |
**Wow.** Beat 3: the middle three not moving at all while the pulse passes through.
**Watch out.** Steel balls need a real environment to reflect or they go grey: build a bright room envmap. Threads thin but visible. Balls must touch exactly at rest (no gaps, no overlap).
**Differs from:** pendulum-wave (no collisions), marble-run, pinball-table.

## 153 · canal-lock — "A staircase for boats"
**Look.** Miniature canal in a green hillside, tilt-shift feel: brick chamber, black-and-white timber gates with balance beams, a red narrowboat. Sunny.
**Mechanic (`levels.js`).** A step table: boat position, each gate angle, sluice open/closed, chamber level. Chamber level between steps eases as a draining/filling tank (rate proportional to head, closed form). Water is a flat animated surface per pound; sluice jets and gate leaks are particle sheets driven by head.
| Beat | Label | What happens |
|---|---|---|
| 1 | A boat meets a hill | The boat arrives at the low pound; ahead the upper water is clearly higher. |
| 2 | In, and the gates shut | Boat enters the chamber; lower gates swing closed behind it. |
| 3 | Water in, the boat rises | Sluices open: jets churn, the level and the boat rise against the wall markings. |
| 4 | Level: the top gate opens | Water inside matches the upper pound; upper gates swing open easily. |
| 5 | One step up, no engine | Hero wide of the whole lock: boat leaving on the upper level. |
**Wow.** Beat 3: the boat visibly rising past the brick courses.
**Watch out.** The height difference must be obvious in beats 1 and 5 (side-on or three-quarter, not top-down). Water must not look like glass: ripples and foam at jets.
**Differs from:** tiny-diorama, model-railway, conveyor-factory.

## 154 · rubber-stamp — "Ink, press, repeat"
**Look.** Wooden-handled stamp with a carved leaf motif, a felt ink pad in a tin, heavy cream paper on a bright craft desk. Two ink colours.
**Mechanic (`imprint.js`).** A plan of N presses: position, rotation, colour, ink load. Each impression is the motif mask times a seeded coverage noise scaled by ink load (first press after inking dense, later ones patchy). Paper texture is drawn by accumulating impressions as a function of t (each has a press time; visible iff t ≥ press time), so it is a pure function of t.
| Beat | Label | What happens |
|---|---|---|
| 1 | A picture carved in rubber | Macro on the stamp face tilting to show the raised, mirrored motif. |
| 2 | Press it into the ink | The stamp drops onto the pad, rocks, lifts with a glossy wet face. |
| 3 | Stamp: a perfect copy | First press on paper; lift reveals a crisp print. |
| 4 | Again, again, a pattern | Quick run of presses along a row, each a little paler; then re-ink, second colour offset. |
| 5 | One block, endless prints | Hero top-down three-quarter: the full two-colour repeat pattern, stamp resting beside it. |
**Wow.** Beat 3: the lift that reveals the first print.
**Watch out.** The stamp moves on its own (no hand). Prints must show real patchiness, not a flat decal. Do not reveal later prints early.
**Differs from:** linocut (roller and one big block), risograph, embossed-letterpress, typewriter.

## 155 · hourglass — "Time you can pour"
**Look.** Turned-wood frame, clear glass bulbs, warm golden sand, on a sunlit shelf. The glass fills the frame height.
**Mechanic (`pour.js`).** Constant mass-flow through the neck. Upper bulb: volume remaining → surface height and a growing funnel dip (closed form by bisection on a volume table). Lower bulb: cone at the angle of repose with height from volume received. A thin stream of instanced grains with ballistic paths; surface avalanches on the lower cone as seeded periodic slides. The 15 s demo spans one whole run, with a time-lapse ramp in beat 4.
| Beat | Label | What happens |
|---|---|---|
| 1 | Flip it: time starts now | The glass rotates end over end and lands; sand begins to fall. |
| 2 | A thin stream, steady pace | Macro on the neck: single grains in a steady thread. |
| 3 | A pit above, a hill below | Both bulbs in view: funnel dip forming on top, cone growing underneath. |
| 4 | The hill slips as it grows | Time-lapse: cone climbs, small avalanches run down its sides. |
| 5 | The last grain: time is up | Hero: top bulb empties, final grains land, stream stops. |
**Wow.** Beat 2: individual grains readable in the stream.
**Watch out.** Volume must be conserved by eye (top loss = bottom gain). Glass highlights without hiding the sand. Something must still move in the last second.
**Differs from:** zen-sand (raked), granular-sorting, sandcastle, galton-board.

## 156 · zipper — "Two rows, one slider"
**Look.** Giant macro: chunky brass teeth on indigo woven tape, a brass slider with a pull tab, on a bright cutting table. Shallow depth of field.
**Mechanic (`teeth.js`).** Teeth indexed by integer along two tapes offset by half a pitch. Slider position s(t) from a plan (close, pause, close, open a little, close). Tooth i is engaged iff its index is behind the slider; within the slider's Y-channel each tooth's pose is interpolated along the converging path. Tape halves spread ahead of the slider as a closed-form curve. Click per tooth from the same integer crossing.
| Beat | Label | What happens |
|---|---|---|
| 1 | Two rows of tiny teeth | Open zipper: two tapes apart, slider at the bottom starting to move. |
| 2 | Each side sits a half step | Macro: the two rows side by side, clearly staggered. |
| 3 | A slider wedges them shut | Slider travels up; teeth enter the Y and interlock behind it, one by one. |
| 4 | Hook over hook, they lock | Cutaway slider (ghosted top): see each tooth's bump seat in the next one's hollow. |
| 5 | Pull back and it lets go | Slider reverses a short way and the teeth peel apart, then closes to the top: hero. |
**Wow.** Beat 4: the ghosted slider showing the wedge at work.
**Watch out.** Tooth shape must really interlock (bump and hollow), not just alternate. Tape weave must read. Keep tooth count in view modest so each is large.
**Differs from:** loom-weave, felt-stitch, clockwork.

## 157 · pin-tumbler — "The right key lines it up"
**Look.** A polished brass lock cut in half lengthwise, displayed on a pale workshop bench: plug, five spring-loaded pin stacks (driver pins steel, key pins colour-coded), a nickel key.
**Mechanic (`bitting.js`).** Lock code = five integers; key bitting = five integers. As the key slides in (position from plan), each key pin rides the key's profile height at its station (piecewise-linear profile from the bitting). Shear-line alignment per pin is an integer comparison; the plug turns only if all match. Wrong key first, then the right one. Springs compress to match.
| Beat | Label | What happens |
|---|---|---|
| 1 | Five pins block the turn | Cutaway at rest: driver pins straddle the shear line; plug tries to turn and stops. |
| 2 | A key lifts every pin | A key slides in; pins ride up and down over its cuts. |
| 3 | Wrong key: the gaps miss | Fully in: pin gaps sit above and below the line (marked red); plug jams. |
| 4 | Right key: one clean line | The right key enters; all five gaps land exactly on the shear line, which glows. |
| 5 | Now the plug can turn | The plug rotates with the key pins, the bolt throws: hero. |
**Wow.** Beat 4: five gaps clicking into a single straight line.
**Watch out.** The shear line must be legible (thin bright line plus gap contrast). Do not show the right key before beat 4. Springs must not clip pins.
**Differs from:** cross-section (generic), exploded-view, clockwork, mousetrap-chain.

## 158 · tree-rings — "One ring for every year"
**Look.** A freshly sawn trunk slice on a bright workbench: pale sapwood, darker heartwood, bark rim, fine radial cracks. The slice fills the frame.
**Mechanic (`dendro.js`).** A seeded table of yearly widths (wet/dry years, one fire scar year). Ring radius = cumulative sum, with angular wobble from low-frequency noise so rings are not perfect circles. The fragment shader draws ring k only if k ≤ years(t); early/late wood shading within each ring. Counting marker is an integer index.
| Beat | Label | What happens |
|---|---|---|
| 1 | It starts as a thin stem | Macro on the pith at the centre; the first rings grow outward. |
| 2 | Each year adds one ring | Rings add steadily; a small year counter pin moves outward with them. |
| 3 | Wet years wide, dry thin | Macro on a run of wide then narrow rings; a small rain gauge strip beside matches. |
| 4 | A dark scar marks a fire | A blackened arc appears in one ring; later rings curl round and close over it. |
| 5 | Count them: that's its age | Hero: the full slice with bark, a brass pin row marking every tenth ring. |
**Wow.** Beat 4: growth wrapping over the fire scar.
**Watch out.** Rings must be crisp at 640 px: fewer, bolder rings (about 40) rather than hundreds. Growth is outward only. Not a flat disc: bark thickness, saw marks, a slight bevel.
**Differs from:** topo-stack, differential-growth, marquetry, frost-crystals.

## 159 · honeycomb — "Six sides, no gaps"
**Look.** Macro on a frame of pale new wax glowing gold with strong backlight; amber honey with bright speculars; white wax caps.
**Mechanic (`comb.js`).** Hex lattice (axial integer coords) with a build order spiralling out from a seed cell. Each cell has build, reshape, fill and cap times. Cell wall shape blends circle → hexagon by a parameter (superellipse/SDF blend) as neighbours arrive. Fill level rises with a curved meniscus; cap grows inward from the rim. Instanced cells; SSS-like fake with backlight term.
| Beat | Label | What happens |
|---|---|---|
| 1 | Soft wax, one round cell | A single round cup of wax rises from the sheet; a second begins beside it. |
| 2 | Round cells leave gaps | Several round cells packed together: the triangular gaps between them highlighted. |
| 3 | Pressed together: hexagons | Walls pull straight; circles become hexagons and the gaps vanish across the patch. |
| 4 | Same wax, the most room | Pull back as the lattice spreads; cells fill with honey in a wave. |
| 5 | Filled, then sealed in wax | Hero: backlit full comb, caps closing over cells one after another. |
**Wow.** Beat 3: the circle-to-hexagon snap rippling through the patch.
**Watch out.** No bees. Honey must read as liquid (meniscus, specular, depth colour), not orange paint. Avoid moiré on the wide shot.
**Differs from:** tessellation-morph, mosaic, percolation, gummy.

## 160 · vinyl-groove — "Sound, cut into a spiral"
**Look.** Gloss black record with a plain colour label on a turntable, bright studio. Macro shots of the groove as a V-shaped valley catching rainbow sheen; diamond stylus on a cantilever.
**Mechanic (`groove.js`).** A short seeded waveform (sum of a few sines with an envelope) defines lateral groove offset along the spiral arc length. The stylus position is the groove position at the arc length under the needle at time t (exact). A small scope strip on the plinth draws the same samples as the stylus passes them. Groove geometry in the macro is a displaced strip; on the wide it is an anisotropic shader with ring bands where the music is loud.
| Beat | Label | What happens |
|---|---|---|
| 1 | One groove, edge to middle | Wide on the spinning record; the arm lowers. |
| 2 | Up close, the groove bends | Dive to macro: a valley that snakes left and right. |
| 3 | The bends are the sound | The groove's centre line lifts out as a glowing trace: it is a waveform. |
| 4 | A needle rides every bend | Stylus in the groove, twitching side to side; the scope strip draws the same wave live. |
| 5 | Loud is wide, quiet thin | Hero: record surface with visible loud and quiet bands, stylus tracking, strip pulsing. |
**Wow.** Beat 3: the groove peeling up into a waveform.
**Watch out.** Black vinyl on a dark frame dies: bright surroundings, strong sheen. Groove relief must read in a still (exaggerate amplitude). Unbranded label.
**Differs from:** oscilloscope, music-box, mixing-console, cymatics.

## 161 · gyroscope — "Spin keeps it standing"
**Look.** Brass toy gyroscope (wheel in a cage ring) on a small pedestal tower, on a pale tabletop with a soft backdrop; a second stage where one axle end rests on a stand.
**Mechanic (`precess.js`).** Spin angle from a decaying spin rate (closed form). Precession rate = torque / angular momentum, so it rises as spin decays; tilt (nutation) eased and small until spin falls below a threshold near the end. All angles are integrals with closed forms over the piecewise plan. Arrows (spin axis, gravity, drift) are overlays tied to the same numbers.
| Beat | Label | What happens |
|---|---|---|
| 1 | Not spinning, it falls | The still gyro is set on its point, tips and clatters over. A pull-cord whips the wheel up to speed. |
| 2 | Spun up, it stands on tip | Wheel a blur; it balances upright on the pedestal point. |
| 3 | Lean it: it does not drop | Tilted well over, it holds the angle instead of falling. |
| 4 | It circles slowly instead | Top-three-quarter: the axle sweeps a slow circle; arrows show weight down, drift sideways. |
| 5 | Slower spin, wider wobble | Hero: spin fading, circling faster and wobbling wider, about to give in. |
**Wow.** Beat 3: leaning far over and simply staying there.
**Watch out.** Spin must read as fast (motion-blurred spokes or a blurred disc swap) without strobing at 30 fps. Arrows are thin and never cover the caption.
**Differs from:** hanging-mobile, tensegrity, orrery, zoetrope.

## 162 · punch-card — "Holes that give orders"
**Look.** Cream card stock laced into a chain, feeding over a brass-and-wood reader with a row of spring needles; above it a small rack of coloured lifting hooks and threads on a bright workshop bench.
**Mechanic (`cards.js`).** A seeded bit matrix (rows × 8). Card advance is stepped by the plan; for the row under the needles, needle i drops iff bit = 1, and hook i lifts iff its needle dropped (integer logic, shared with sound). Each row adds one line to a growing woven strip (texture drawn from rows ≤ current), which resolves into a simple motif.
| Beat | Label | What happens |
|---|---|---|
| 1 | A card full of holes | Close on a card passing camera, light through the holes; the chain is moving. |
| 2 | A pin drops through a hole | Macro on the needle row: some drop through holes, others stay up on card. |
| 3 | Hole: lift. No hole: stay | Tilt up: the matching hooks rise, the rest hold still. |
| 4 | Next card, a new command | Cards step through in rhythm; a different hook set lifts each time. |
| 5 | Row by row, a pattern | Hero: reader, card chain and the woven strip below showing the finished motif. |
**Wow.** Beat 3: the one-to-one link between holes and lifted hooks.
**Watch out.** Not a full loom: keep it to card, needles, hooks and a narrow strip. The hole-to-hook mapping must be traceable by eye (colour-match columns).
**Differs from:** loom-weave, music-box, split-flap-board, flip-dot.

## 163 · pinhole-camera — "A tiny hole, a whole view"
**Look.** A matte black box with one wall cut away, standing on a table before a bright, simple scene (a red sailboat, a yellow sun disc, green hill: bold shapes). Inside the box it is dark; the back wall is a white screen.
**Mechanic (`rays.js`).** Scene points → straight lines through the pinhole → screen points (exact, similar triangles). The projected image is a render-target of the scene flipped both ways, blurred by a kernel sized from hole diameter (geometric blur), and dimmed by hole area. Hole diameter and screen distance follow a plan. A handful of coloured rays are drawn from named scene points.
| Beat | Label | What happens |
|---|---|---|
| 1 | A dark box, one tiny hole | Orbit the box in front of the scene; a small bright dot of a hole. |
| 2 | Light only goes straight | Cutaway side view: rays from boat top and bottom cross at the hole. |
| 3 | So the image lands flipped | Inside view: the scene glows on the back wall, upside down and mirrored. |
| 4 | Small hole: sharp but dim | The hole widens (bright, blurry) then narrows (dim, sharp), side by side with the hole size. |
| 5 | A camera with no lens | Hero: cutaway three-quarter with rays, scene outside and its flipped image inside. |
**Wow.** Beat 3: the upside-down picture appearing in the dark.
**Watch out.** The projected image must be large and bright in frame despite the dark box. Blur change in beat 4 must be obvious. Do not show the image before beat 3.
**Differs from:** film-projector, shadow-puppets, anamorphic, laser-mirrors.

## 164 · archimedes-screw — "Turn it and water climbs"
**Look.** A wooden helix in an open half-trough (so the inside is visible), sloping from a low pond up to a stone channel feeding a small terraced field. Sunny, miniature feel.
**Mechanic (`helix.js`).** Screw angle θ(t) from a plan (start, steady, faster). Water pockets sit in the low point of each helix turn: pocket k has axial position = pitch × (k + θ/2π), so they advance one pitch per turn (exact). Pocket volume fixed by slope and pitch; each discharges at the top at an integer-turn time (shared with sound), raising the channel level by a step.
| Beat | Label | What happens |
|---|---|---|
| 1 | Water low, the field high | Establishing: pond low, dry field high, the screw between them starting to turn. |
| 2 | A spiral inside a trough | Close on the helix turning in its open trough; the lower end dips into the pond. |
| 3 | Each turn scoops a pocket | Macro at the bottom: a turn cuts off a pocket of water and carries it. |
| 4 | Pockets ride up the spiral | Side view: a line of pockets climbing, each staying at the bottom of its turn. |
| 5 | It spills out at the top | Hero: water pours into the channel and runs into the field furrows. |
**Wow.** Beat 4: water going uphill while each pocket sits level.
**Watch out.** Water pockets must look like water (flat tops, level regardless of slope). No handle-turning hand: a small crank turns alone.
**Differs from:** conveyor-factory, marble-run, pneumatic-tubes, vortex-rings.

## 165 · geode — "Plain outside, stars inside"
**Look.** A rough grey-brown stone on a bright geology bench with a chisel and loupe. Inside: a banded agate rim and a hollow lined with violet crystals that sparkle. Macro shots inside are dark-by-design but full of glints.
**Mechanic (`facets.js`).** Seeded crystal placement on the cavity wall (instanced hexagonal points, sizes from a table, pointing inward). Split follows a planned crack path; halves separate on a plan. Sparkle: each crystal has seeded facet normals; glint = sharp power of (view·reflect) so glints flick on and off as the light or camera moves (pure function of t). Banding is a radial shader.
| Beat | Label | What happens |
|---|---|---|
| 1 | Outside: a dull grey stone | Slow turn of the unremarkable rock; a chisel sets itself on the seam and taps. |
| 2 | One tap, and a crack runs | A crack races round the stone; dust puffs. |
| 3 | It opens: a crystal hollow | The halves part; violet light spills out. |
| 4 | Each point grew by drips | Macro inside the hollow: crystal points, a moving light making glints run across them. |
| 5 | Dull outside, stars within | Hero: both halves open to camera, sparkling, rough shells behind. |
**Wow.** Beat 3: the opening.
**Watch out.** No violet visible before beat 3 (not through the crack either, beyond a hairline glow in the last 0.3 s). Glints must be visible in stills, not only in motion. Halves fill the frame width in beat 5.
**Differs from:** frost-crystals, kintsugi, stained-glass, glassblowing.

---

## Orchestrator log

2026-12-05. Run 6 (125-149) plus all uncommitted work from earlier sessions committed as c2b1773 and pushed to origin/main
(remote head verified). Left out: 26 reels/masters over 100 MB in `_ALL VIDEOS` and the 4K four-way comparison video.
Panther throws occasional SMB read errors (seen on 72-typewriter/_atlas/.../STYLE.md, 84-cloud-chamber/_atlas/.../bricks.js,
133-orrery/_atlas/vendor/.../UnrealBloomPass.js): a different file each time, so probably the share, not the files.

- 150 sundial: DONE. 3/3, 9.0 MB. Beat 2 garden is simple shapes; caption top centre.
- 151 lighthouse-lens: DONE. 3/3, 6.4 MB. Ray fan levelling reads; beat 4 has dark bars on the left third.
- 152 newtons-cradle: DONE. 3/3, 4.8 MB. Pulse shot lands; balls smallish in the wides.
- 153 canal-lock: DONE. 3/3, 6.7 MB. Level difference modest in wides; rise against brick reads. Caption top right.
- 154 rubber-stamp: DONE. 3/3, 4.0 MB. Reveal and patchiness read.
- 155 hourglass: DONE. 3/3, 4.1 MB. Glass faint; last shot shows only the lower bulb.
- 156 zipper: DONE. 3/3, 9.6 MB. Ghosted slider is the best still of the run so far.
- 157 pin-tumbler: DONE. 3/3, 4.9 MB. Wrong/right key comparison reads at a glance.
- 158 tree-rings: DONE. 3/3, 8.7 MB. Scar closing lands; opening looks like a small disc, not a stem.
- 159 honeycomb: DONE. 3/3, 5.6 MB. Opening single cup is plain; backlight glow subtle.
- 160 vinyl-groove: DONE. 3/3, 11.9 MB (near the limit). Waveform lift reads; caption top-left but clear of the badge box; record reads grey more than gloss black.
- 161 gyroscope: DONE. 3/3, 6.7 MB. Lean-and-hold and precession path read; opening smallish.
- 162 punch-card: DONE after one fix round (hero wide was a small subject on empty floor; now strip fills the right half). 3/3, 8.3 MB.
- 163 pinhole-camera: DONE. 3/3, 3.3 MB. Beat 3 caption trails the picture by a fraction of a second.
- 164 archimedes-screw: DONE. 3/3, 7.4 MB. Glass-walled trough (builder's addition) makes the level pockets read.
- 165 geode: DONE. 3/3, 9.1 MB at CRF 25. Opening lands, no violet before 5.7 s; macro crystals read blobby end-on.

## Run 7 closed 2026-12-05: the atlas is at 165

16 styles added (150–165), all DONE above; 162 was sent back once (hero wide). Same method as run 6: four Opus 5.5 builders at a
time, renders serialised through `run.sh`, demos built on New Home, reviewed from contact sheets, copied to Panther and verified
byte for byte. Index (166 entries with `neutral`, no older style changed category), `STYLES.md`, `gallery.html` (links line kept),
`contact-sheet.jpg` and `SKILL.md` rebuilt for 165; `build-index.mjs` has id rules for 150–165; `skill/` snapshot refreshed.
`_ALL VIDEOS/` has 16 flat copies, `Breakout 150-165` (240.02 s) and `Master Video 01-165` (2480.02 s plain, 2480.74 s numbered).
Not watched in motion; audio measured, not heard. Run 7 is NOT committed or pushed (run 6 went out as c2b1773).
