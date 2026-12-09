---
name: 3d-style-atlas
description: Make short (15–60 s) 3D animated explainers, title cards and channel graphics in a named visual style — Three.js scenes written in code, rendered to MP4 through HyperFrames with synthesized sound and optional voiceover sync. 200 styles (low-poly, paper pop-up, neon sign, soft clay, blueprint, split-flap board, voxel, marble run, studio product, liquid chrome, stained glass, subway map, circuit board, clockwork, weather map, domino run, conveyor factory, mixing console, city lights, ink wash, pin art, anamorphic, zoetrope, cymatics, ferrofluid, point cloud, thermal camera, murmuration, impossible geometry, light painting, microscope slide, ukiyo-e woodblock, cubism, kintsugi, impasto, op art, multiplane cel, mosaic, constructivist poster, flipbook, art deco, tiny planet, fireworks, UV reveal, tessellation morph, fogged glass, endless zoom, ripple interference, photoelastic stress, percolation, chromatography, tensegrity, snap-through, magnetic memory, vortex rings, reaction-diffusion, differential growth, granular sorting, schlieren, Fourier epicycles, barrier-grid animation, caustics, guilloché, risograph, linocut, pointillism, cyanotype, strange attractor, glassblowing, paper-cut light box, CT scan, snow globe, lava lamp, soap film, aurora, model railway, claw machine, peg lights, bioluminescence, orrery, topo stack, frost crystals, sandcastle, pneumatic tubes, ticker tape, holo foil, iron filings, sky lanterns, plasma globe, oscilloscope, gummy, marquetry, coin relief, wind tunnel, kaleidoscope, radar sweep, sundial, lighthouse lens, Newton's cradle, canal lock, rubber stamp, hourglass, zipper, pin-tumbler lock, tree rings, honeycomb, vinyl groove, gyroscope, punch card, pinhole camera, Archimedes screw, geode, flight arcs, treasure map, trail profile, folding map, map projection, isochrone, nautical chart, strip map, sat-nav, day-night map, relief atlas, slate network, flow line, contested hatch, region lift, chip chain, choropleth ring, marked record, collage atlas, the Why AI Matters house style, and more). Use when asked for a "3D explainer", "3D animation", "style atlas", "animate how X works", "make a clip in the <style> style", a Why AI Matters ident / lower third / chapter card / key stat, or to add a new 3D style. NOT for editing footage (use claude-cuts-video), 2D HTML motion graphics (use hyperframes), or Remotion projects (use remotion).
---

# 3D Style Atlas

A library of 3D looks plus a shared kit. You write one scene (what happens, when, in which style); the kit and the style supply
the materials, lighting, camera, props, labels and sound. Everything is built in code — no model, image or audio files — and every
frame is a pure function of time, so renders are frame-accurate and repeatable.

All of it was written in-house. Do not copy from third-party prompt packs or templates.

## Where things are

`SK` = this folder: `<D Second Brain>/Skills/3d-style-atlas`. On the M1 MacBook Pro that is
`~/Library/CloudStorage/Dropbox/D Second Brain/Skills/3d-style-atlas`; on any other machine use that machine's
own D Second Brain path (if you reached this file through a symlink in `~/.claude/skills`, `~/.codex/skills` etc., resolve it
first). The scripts find the kit and the pilot folder relative to themselves, so only `SK` changes. Needs Node and
`npx hyperframes` (headless Chrome) on the machine doing the render.

| Path | What it is |
|---|---|
| `references/STYLES.md`, `references/style-index.json` | Every style: id, description, good-for, demo, props. **Start here to pick a style.** |
| `styles/<id>/STYLE.md` | One style's card: look, good for / avoid for, prop factories, sound palette, knobs, limits. |
| `styles/<id>/spec.js`, `style.js` | The style: plain-data spec + `createStyle(stage)`. Some have a fourth Node-safe planner module. |
| `kit/` | Shared code: stage, camera rig, lights, textures, text, overlay labels, motion, sound synthesis, post, and more. |
| `scripts/` | `new-scene`, `build`, `check-frames`, `export-blender`, `render-sfx`, `sync-kit`, `build-index`, `build-gallery`, `serve`. |
| `references/kit-api.md` | Kit API, the style contract, the scene contract, exact build commands. |
| `references/style-authoring.md` | How to write a new style, the done-checklist, lessons learned, determinism traps. |
| `references/blender-translation.md` | How a scene's exported data maps to Blender (unexecuted — see Limits). |
| Demos | `/Volumes/Panther/3D Style Atlas/NN-<id>/` (external Panther drive; moved 2026-11-15 from `D Second Brain/Builder/HyperFrames/3d-style-atlas-pilot/`, which other docs here still name; if Panther is not mounted, clone the GitHub repo) — one working 15 s project per style, with `gallery.html`. |

## Making a clip

1. **Pick the style.** Read `references/STYLES.md` (all 200, with good-for / avoid-for). Match on "good for", not on taste alone.
   Rough map (one style can sit in several rows; read its `STYLE.md` before writing anything):

   | Good for | Styles |
   |---|---|
   | Mechanisms, "what's inside", how parts drive each other | exploded-view, blueprint-build, marble-run (queues, overflow), clockwork, toy-brick (assembly, stacks) |
   | Step-by-step processes and pipelines | low-poly, tiny-diorama, isometric-pastel, conveyor-factory (throughput, sorting), felt-stitch, soft-clay, cardboard-stop-motion |
   | Cause and effect, chains, root causes | domino-run, evidence-board, circuit-board (signal A → B), clockwork |
   | Routes, networks, branches, things spreading | subway-map, circuit-board, weather-map (fronts, waves), tiny-diorama, wireframe-hologram |
   | Software, AI and data flows | floating-screens, wireframe-hologram, crt-retro (terminals), glass-light (many ↔ one), liquid-chrome |
   | Numbers, amounts, scale, proportions | bead-abacus (one countable number), city-lights (totals, comparisons), lab-glassware (recipes, thresholds), inflatable (single numbers), split-flap-board (status, rankings), voxel |
   | Trade-offs, balance, tuning | hanging-mobile, mixing-console (settings, levels), card-table (options, pick one, odds) |
   | Planning, goals, checklists | sticky-notes (cluster → decide), pinball-table (targets, progress), chalkboard (worked examples) |
   | History, stories, news | paper-pop-up, spotlight-stage, film-projector, newspaper-press, shadow-puppets, crt-retro |
   | Big ideas, overviews, "parts of a whole" | stained-glass, star-chart, terrarium (closed loops), origami (same thing, new shape) |
   | Calm, reflective, minimal | zen-sand, ink-wash, origami, terrarium |
   | Titles, claims, lists, reveals | neon-sign, embossed-letterpress, split-flap-board, liquid-chrome, inflatable, pin-art (this becomes that) |
   | Product and hardware reveals | studio-product, exploded-view, toy-brick |
   | Science and physical phenomena, hidden patterns made visible | cymatics (sound → shape), ferrofluid (fields, forces), thermal-camera (where the heat/cost is), microscope-slide (growth, division), point-cloud (scanning, sensing), murmuration (many simple agents → one shape) |
   | Illusions, point of view, "it depends how you look" | anamorphic (clutter → message from one angle), impossible-geometry (loops, paradoxes), op-art (flat reads as depth), cubism (many views at once), zoetrope (stills → motion) |
   | Art and craft looks, build-up and making-of, repair | ukiyo-e (layer by layer), impasto (stroke by stroke), mosaic (piece by piece), kintsugi (break → mend, stronger after), multiplane-cel (layers and depth), flipbook (frames → life), light-painting (drawn in the air) |
   | Art movements and craft techniques shown being made | art-nouveau (a line that grows and blooms), bauhaus (basic shapes, flat vs solid, balance), de-stijl (divide a space; a few things get colour), batik (protect first, then flood; masks and resists), fresco (work in patches before it sets), pop-halftone (layers of dots add up to a picture), stencil-spray (layer by layer through a mask), scratchboard (remove to reveal), illuminated-initial (gilding; making the first thing special), cloisonne (cells, fill, fire; a medallion or milestone number) |
   | Bold period design: posters, manifestos, grand reveals | constructivist-poster (forceful claims), art-deco (symmetric rise, premieres) |
   | Chance, compounding and runaway growth | galton-board (randomness adds up to a bell curve), mousetrap-chain (one becomes two becomes all), paper-marbling (simple passes compound) |
   | Made step by step, token by token, layer by layer | typewriter (one letter / one token at a time), layer-print (3D printer, built in layers), music-box (the pins are the program) |
   | Layers inside layers, recursion, bottlenecks | nesting-dolls (a smaller one inside; distillation), infinity-mirror (a copy of a copy; AI learning from AI), ship-in-bottle (fold, fit, unfold) |
   | Time, hidden activity and interpretation | bullet-time (freeze the world, keep the camera moving), slit-scan (every column a different moment), cloud-chamber (invisible traffic made visible), inkblot (same data, different story), wind-walker (rigid linkage that walks) |
   | Hidden things revealed, looking inside | uv-reveal (invisible marks, watermarks), cross-section (slice the black box open), dollhouse-cutaway (one request, room by room), fogged-glass (what fades from view; context window), endless-zoom (what is inside what, all the way down and back) |
   | Search, routing and control | lichtenberg (many paths tried, one connects), laser-mirrors (re-route with one small turn; tool use), marionette (who pulls which string) |
   | Sampling, noise and smooth change | fireworks (temperature: exact → loose → scatter), flip-dot (a picture settles out of noise; diffusion), tessellation-morph (one idea slides into another; latent space), pendulum-wave (many rhythms, one pattern per moment) |
   | Simple parts add up, shaped step by step | string-art (straight lines make curves), loom-weave (holes are a program), pottery-wheel (same clay, reshaped; fine-tuning), tiny-planet (a world grows from what it reads) |
   | Thresholds, tipping points, hysteresis & irreversible change | percolation (one more link connects top to bottom), snap-through (nothing, nothing, then flips — no way back), magnetic-memory (hysteresis, path dependence, partial overwrite) |
   | Hidden forces, stress & decomposition | photoelastic-stress (where load concentrates & how sharing relieves it), schlieren (invisible airflow & heat made visible), chromatography (what is it made of; separating mixed components), tensegrity (distributed load, interdependence, remove one cord) |
   | Waves, fluids & emergence from local rules | ripple-interference (coordination vs conflict, phase cancelling), vortex-rings (momentum, leapfrogging, mutual interaction), reaction-diffusion (local rules → spots/stripes maze), differential-growth (growth vs fixed boundary, buckling & packing), granular-sorting (small repeated pushes add up; Brazil-nut effect) |
   | Printmaking & image-making crafts (how a picture gets made) | risograph (three inks overprint; off-register → snap), linocut (carve, ink, press: the mirror), cyanotype (exposure dose builds the print), pointillism (pure dots mix in the eye), barrier-grid (one print holds six frames), papercut-lightbox (white layers gain depth from backlight) |
   | Simple rules, rich results (maths you can watch) | fourier-epicycles (spinning circles add up to a drawing), guilloche (two dials weave endless rosettes), strange-attractor (a hair's difference, then they part for good) |
   | Light, heat & seeing inside | caustics (lumpy glass focuses light into a picture at one height), glassblowing (glowing gather → clear glass as it cools), ct-scan (thin slices rebuild the hidden object; dial away materials) |
   | Maps, travel & journeys (routes, distance, travel time, how maps lie) | flight-arcs (routes on a globe; the short way is curved), treasure-map (a trail drawn step by step, landmarks pop up), trail-profile (a climb turned into its elevation chart), folding-map (unfold, mark, highlight, refold), map-projection (globe → flat map; what stretches), isochrone (how far you can get; bottlenecks), nautical-chart (the indirect route that works), strip-map (one road read as a list), sat-nav (plan, miss, recompute), day-night-map (time zones, chasing the sun) |
   | News-explainer map graphics (geopolitics, borders, supply chains, evidence) | relief-atlas (a border splits a land; whose side is this), slate-network (dependence; one choke point), flow-line (upstream decides; dams and choke points), contested-hatch (disputed, claimed by both), region-lift (focus on one country), chip-chain (who does which step, where), choropleth-ring (spread and a running count; SAMPLE data), marked-record (what the document says; the key line highlighted), collage-atlas (engraved antique map with cut-out lettering; a voyage or a historical story), collage-globe (the same engraved collage on a turning paper globe; lines and zones round the world), paper-tear (tear the old map away to show what is underneath; then and now, hidden systems), cutout-compare (cut a place out and slide it over another; true size, how big is it really) |
   | Channel packaging (Why AI Matters) | wam-house (ident, lower third, chapter card, key stat, quote, end card) |

   Some demos are weaker than others — see "Known weaker demos" below before choosing one for an important clip.
2. **Storyboard first.** Write 3–6 beats: `{ id, t, dur }`, one short label each (≤ ~26 characters), and what moves. Show the user the
   beat list and get a yes before building. For anything longer than 20 s, render one still per beat first (`check-frames`) and show those.
3. **Scaffold.** Put the project inside the folder of whatever it belongs to (an episode folder, or `Builder/HyperFrames/` for standalone
   work) — never in a temp directory.
   ```bash
   SK="$HOME/Library/CloudStorage/Dropbox/D Second Brain/Skills/3d-style-atlas"
   node "$SK/scripts/new-scene.mjs" <project-dir> --style <id> --duration 15
   ```
4. **Write the scene.** Copy the structure of that style's demo project (`scene.config.js` = duration, BEATS, camera keys, SCORE;
   `scene.js` = build props from the style's factories, then `renderAt(t)`). Follow the scene contract in `kit-api.md` §4.
5. **Build and look.**
   ```bash
   node "$SK/scripts/build.mjs" <project-dir> --skip-render          # fast loop: sync, sound, spec, lint, check
   node "$SK/scripts/check-frames.mjs" <project-dir> --times 1,4,8,12,14.5
   ```
   Open every still. The first render is never right: fix the biggest problem, repeat. Then render:
   ```bash
   node "$SK/scripts/build.mjs" <project-dir> --checks 1,4,8,12,14.5   # writes renders/<name>.mp4
   node "$SK/scripts/check-frames.mjs" <project-dir> --times 1,4,8,12,14.5 --deep
   ```
6. **Report honestly.** Say what you looked at, the MP4 size, the audio levels, and what still looks weak. Audio levels are measured,
   not heard — say so.

## Rules that are not negotiable

- **Pure function of time.** `renderAt(t)` sets everything from `t`. No `requestAnimationFrame`, clocks, `Math.random`, or values
  carried between frames. Seeded RNG only (`rng(seed)`). Read §5 of `style-authoring.md` (determinism traps) before writing a scene.
- **Sound comes from the same plan as the picture.** Derive SCORE times from BEATS (or a style's planner module); never hand-type
  a time twice. The pad voice's `brightness` is a cutoff in Hz.
- **Labels:** large, inside the safe area (nothing important in the outer 5 %), on screen ≥ 1.5 s, one at a time. For exact-colour
  UI text use the overlay (`pinToScreen`).
- **Don't edit `kit/` from a style or scene.** Work around locally and note a "kit promotion candidate".
- **Numbers and claims on screen are the user's.** Never invent statistics; mark placeholders visibly ("SAMPLE DATA").
- **Don't install or download anything** without asking. Note: naming a web font in a composition makes the HyperFrames compiler
  fetch it into `~/.cache/hyperframes/fonts` on its own — check what a style's font stack names before building.
- Keep intermediate frames and caches out of Dropbox; source, final MP4, WAV, spec JSON and a few check stills stay in the project.

## Voiceover

The kit has the pieces — `beatsFromSrt(text)`, `beatsFromWords(words)`, `duckFromBeats(beats)` in `kit/time.js`, and a ducking
music bus in `renderScore`. Narration and timestamps come from the HyperFrames CLI (`npx hyperframes tts`, `npx hyperframes
transcribe`). **No demo has exercised this path end to end yet**: the first time you use it, verify sync by looking at frames
at the cue times, and report it as newly tested.

## Why AI Matters house style

`styles/wam-house/` is the channel's own look: ident, lower third, chapter card, key stat, quote card, end card, and a four-note
sonic logo, each taking copy as parameters. Read its `STYLE.md` for the design rules (the green "rule" bar draws on first; green
≤ ~10 % of the frame; red at most once). The lower third currently renders on its own background — it cannot be laid over footage
until a transparent overlay render is added.

## Adding a style

Follow `references/style-authoring.md`: three files (plus an optional planner module), one 15 s demo, the done-checklist, and
`check-frames --deep` last. Check `style-index.json` first so the new look isn't a near-duplicate — a style earns its place with a
signature mechanic (a hinge fold, a flap flip, a marble schedule), not a new palette. Afterwards run `scripts/build-index.mjs`
and `scripts/build-gallery.mjs`.

## Blender

`node "$SK/scripts/export-blender.mjs" <project-dir>` writes `export/`: a per-frame bake of camera/objects/lights, geometry as
`.glb`, textures as PNGs, reference frames and a manifest. `references/blender-translation.md` explains the mapping and
`references/blender/build_scene_skeleton.py` is the starting script.

## Known weaker demos

Every demo passes its checks, but these read worse than the rest (review notes, 2026-11-13). Their `STYLE.md` files describe the look
and the knobs (lighting, camera, palette) but do not all flag these problems yet — read the card before reusing the demo as a template:
clockwork (dim, cluttered) · pin-art (too dark, low contrast) · bead-abacus (abacus small in frame, the percent beat is confusing) ·
pinball-table (narrow table in a dark frame) · stained-glass (small window in a dark room) · cardboard-stop-motion (dark and orange) ·
evidence-board (small items on empty cork; weak first beat) · subway-map (sparse glide shots). For the older styles there is no
separate list — their `STYLE.md` "limits" sections carry the known weak spots (e.g. crt-retro inverse-video glyphs, newspaper-press's
develop beat on light scenes).

Styles 51–70 (added 2026-11-14/15, frames reviewed, never watched in motion): murmuration (thin flock; 13.6 MB, over the 12 MB
target) · point-cloud (coarse dots; 12.3 MB) · thermal-camera (dark, low-contrast opening and closing wides) · light-painting and
impossible-geometry (subject small in a mostly dark frame) · microscope-slide (eyepiece circle left of centre) · ukiyo-e (the plain
block back fills the screen during each pass) · impasto (first ~4 s mostly blank canvas) · multiplane-cel (paintings small inside
the rig) · art-deco (tower small in the final wide). Strongest of the twenty: cymatics, microscope-slide, kintsugi, impasto, mosaic.

Styles 71–84 (added 2026-11-17/18 in one overnight run, stills reviewed, never watched in motion, audio never heard): galton-board
(whole-board shot fills about half the width; quiet audio) · music-box (gold on gold, plucked-tooth tint faint) · mousetrap-chain (balls
are specks in the wide eruption; CRF 24) · wind-walker (leg tangle hard to read in wides, creature small in the final shot; CRF 24;
audio mean −19 dB) · infinity-mirror (the bias beat is dark; ~0.3 s near-black around 12.5 s) · cloud-chamber (the "empty" opening
already shows trails; small corner captions) · ship-in-bottle (ship small in the bottle, no label around 7.5–8 s) · nesting-dolls
(opening doll small) · slit-scan (641 slice renders per frame — may exceed weaker GPUs). Strongest of the fourteen: paper-marbling,
inkblot, slit-scan, typewriter, layer-print, bullet-time.

Styles 85–100 (added 2026-11-22/23, stills reviewed, never watched in motion, audio never heard; 85–90 built by Fable builders, 91–96
started on Fable and finished on Opus 5.5, 97–100 built on Opus 5.5): string-art (first two beats sparse, heavy wood grain, upper left of
the final wide empty) · pendulum-wave (the link to word order is thin; the return is a tightening, not a snap) · marionette (puppet about
half the frame height in the final wide; knee strings cross the face) · fireworks (small caption, dim beat changes at ~3.4 s and ~6.7 s) ·
flip-dot (small caption, camera static for the last 4.7 s; 10.4 MB) · loom-weave (the card shows the robot before the cloth does; 10.8 MB) ·
dollhouse-cutaway (courier small against the whole house) · pottery-wheel (tool reads like a spoon, no hands) · laser-mirrors (splitter is a
white glow) · lichtenberg (board mostly empty until ~4 s) · uv-reveal (torch floats with no hand) · endless-zoom (caption text jumps at the
loop seam) · tiny-planet and fireworks audio mean about −19.4 dB, slightly louder than the −20 target. Small captions are common in this
batch (fireworks, flip-dot, laser-mirrors, loom-weave, pottery-wheel). Strongest of the sixteen: uv-reveal, fogged-glass, lichtenberg,
tessellation-morph, endless-zoom, tiny-planet.

Styles 101–112 (added 2026-11-23, analytical and CPU-simulated planners; audio measured, not listened to; check each `STYLE.md` for full
motion-type notes): ripple-interference (no wall reflections, approximate caustics) · photoelastic-stress (unloaded dark field is a navy
band; isotropic notch rings) · percolation (16 × 8 grid of 264 pipes after a revision, deciding valve ringed in magenta; valve hardware still busy, amber branches stay dry) · chromatography (fresnel-only glass
without refraction; invisible hand lifts strip; soft airbrushed bands) · tensegrity (tall subject leaves left third to props/caption; overdamped slump) ·
snap-through (symmetric von Mises arch; invisible hand carries weights) · magnetic-memory (dense grid, ~10 MB at CRF 23; the opposite-pole second pass cuts a pale lane through the track
and also wipes the speckle along it) · vortex-rings (additive smoke brightens on overlap; mallet hits hidden back skin) · reaction-diffusion (~1.8 s load-time
Gray–Scott sim; linear blend between 0.25 s stored states) · differential-growth (~2.3 s load-time sim; brief crinkle at glass before waves
organise) · granular-sorting (2D Monte Carlo void-filling, ~0.6 s load-time sim; loose packing) · schlieren (round mirror leaves left third
navy wall; laminar base saturates).

Styles 113–124 (added 2026-11-24, art-and-craft looks built by Opus 5.5 builders from `STYLE-PLANS-113-124.md`; stills reviewed, never
watched in motion, audio never heard; each `STYLE.md` has a `Motion type:` line): fourier-epicycles (thin outline on a plain beige page;
tiny outer arms only read in the close-up) · barrier-grid (the bird is slivers in any single still, reads best in motion; dark mass in the
top-left corner in beat 1) · caustics (cumulative-sum mapping, not real optics — the glass could not exist; caption covers part of the slab
in the final wide) · guilloche (11.6 MB even at CRF 26; beat-1 groove reads like a raised wire; small caption) · risograph (10.7 MB at
CRF 25; blank paper for the first half second; busy sea) · linocut (time-lapse carving jumps; the finished print hangs unsupported; small
caption) · pointillism (10.0 MB at CRF 24; first second mostly bare canvas) · cyanotype (colour response hand-tuned, no chemistry; drab
bronze middle beats) · strange-attractor (final butterfly about half the frame width; small caption text) · glassblowing (hot glass flat
orange in stills; step order staged for the read, not faithful; caption clipped mid-roll ~0.3 s per beat change) · papercut-lightbox
(muddy brown backlit beats before the sunset colour) · ct-scan (later slices flash past in the hero view; slightly jagged gear teeth; not
X-ray physics). Strongest of the twelve: guilloche, linocut, risograph, strange-attractor, caustics, cyanotype.

Styles 125–149 (added 2026-12-05, phenomena, toys and craft looks built by Opus 5.5 builders from `STYLE-PLANS-125-149.md` on the Mac
mini; stills reviewed, never watched in motion, audio never heard; each `STYLE.md` has a `Motion type:` line): snow-globe (globe about
half the frame width in the shake shot) · lava-lamp (final wide uses a quarter of the width; flat wax shading) · soap-film (plain grey
film in beat 1; colour is real thin-film optics, flow is art-directed) · aurora (soft corona with a dark centre; reds more vivid than
real) · model-railway (unequal blocks; the labelled signal is red again in the final wide) · claw-machine (claw shadow is a planned
disc) · peg-lights (small caption; hazy lights-off hero) · bioluminescence (sparse plankton macro; beat 5 opens dark) · orrery (moon
orbits 4× a year, not ~12) · topo-stack (plain box for a laser head) · frost-crystals (lace of six-armed stars, not curved plumes) ·
sandcastle (towers flatten into discs mid-slump) · pneumatic-tubes (plain walls; diverter tubes overlap) · ticker-tape (captions scroll
in like tape; heap loops interpenetrate) · holo-foil (beat 4 is sparkle on a few facets) · iron-filings (10.9 MB at CRF 26, locked
camera; MP4 audio about 5 dB under its sfx.wav, cause not found; the like-pole wall is art-directed) · sky-lanterns (one fix round;
slack lantern reads as a cushion) · plasma-globe (globe about 60 % of the width; thin bundled arc) · oscilloscope (ratio changes are
blends, so in-between shapes tangle) · gummy (jelly shaded opaque; moderate backlight glow) · marquetry (mid-move frames mostly bench) ·
coin-relief (one fix round; relief now lit by a grazing light) · wind-tunnel (potential-flow lines with an art-directed wake, not CFD;
small caption) · kaleidoscope (chips read as flat candy shapes; mirrors reflect only the studio) · radar-sweep (soft pulse arcs; plain
grey console). Strongest of the twenty-five: oscilloscope, wind-tunnel, plasma-globe, model-railway, soap-film, aurora, topo-stack.

Styles 150–165 (added 2026-12-05, mechanisms and everyday physics built by Opus 5.5 builders from `STYLE-PLANS-150-165.md` on the Mac
mini; stills reviewed, never watched in motion, audio never heard; each `STYLE.md` has a `Motion type:` line): sundial (garden in the
sun-arc shot is simple shapes) · lighthouse-lens (glass is a non-refracting shell; dark bars in the dusk shot) · newtons-cradle (balls
small in the wides; the pulse is art-directed) · canal-lock (level difference modest in wides) · rubber-stamp (prints appear whole at
contact) · hourglass (glass faint; last shot shows only the lower bulb) · zipper (tooth hop is staged) · pin-tumbler (plug is a half
cylinder) · tree-rings (opening reads as a small disc) · honeycomb (backlight glow subtle) · vinyl-groove (record reads grey; 11.9 MB)
· gyroscope (spin does not read edge-on in stills) · punch-card (needle-to-hook link is art-directed; one fix round on the hero) ·
pinhole-camera (image slightly soft at the normal hole) · archimedes-screw (glass trough wall is an addition) · geode (macro crystals
read blobby end-on; cut face casts no shadow).

Styles 166–175 (added 2026-12-08, maps and journeys built by Opus 5.5 builders from `STYLE-PLANS-166-175.md`; stills reviewed, never
watched in motion, audio never heard; no map files: all geography is drawn in code, and 166, 170 and 175 share one hand-typed,
stylised `world-outline.js` that is not for navigation): flight-arcs (final wide is a busy tangle of arcs; coarse coastlines) ·
treasure-map (plain yellow parchment; soft final wide; smaller caption) · trail-profile (blurry banded rock face; thin trail in the
opening) · folding-map (pale open map, faint creases; the refold lift is staged) · map-projection (reads as a flat graphic once
unrolled; southern discs behind the caption) · isochrone (white-on-grey opening before the colour arrives) · nautical-chart (wide
shots mostly empty paper with a small ship) · strip-map (land outside the strip is cut away, not bent; ribbon low in the final
frame) · sat-nav (one-block gap in the rerouted line) · day-night-map (head-on wides read only mildly 3D; speeds staged).
Strongest of the ten: strip-map, day-night-map, trail-profile, isochrone, map-projection, sat-nav.

Styles 176–184 (added 2026-12-08, news-explainer map graphics built by Opus 5.5 builders from `STYLE-PLANS-176-183.md`; the
techniques were studied from four Vox explainer videos and one reference clip the owner sent, see `VOX-STYLE-NOTES.md`; the looks
are original: invented places, own colours, system fonts, no brand marks; stills reviewed, never watched in motion, audio never
heard): relief-atlas (border jagged on one crest; caption clips briefly at each change) · slate-network (near-empty dark first
second; cratered-looking ground) · flow-line (soft blurry ground; plain brown) · contested-hatch (the valley is a round blob;
claims creep in from the rim) · region-lift (dimmed map goes flat grey; names turn sideways in the orbit) · chip-chain (muddy
land; chips small in the final wide) · choropleth-ring (near-static camera; plainest of the nine; SAMPLE numbers) ·
marked-record (ghost country almost invisible; invented document, SAMPLE year) · collage-atlas (the only one on the real world
outline: coasts simplified, the Philippines are two blobs; 10.6 MB at CRF 24; on-screen facts limited to the 1519–1522 voyage).
Strongest of the nine: relief-atlas, collage-atlas, slate-network, region-lift.

Styles 185–187 (added 2026-12-08, three twists on collage-atlas built by Opus 5.5 builders from `STYLE-PLANS-185-187.md`; stills
reviewed, never watched in motion, audio never heard): collage-globe (the final wide shows four of the five bands, the Antarctic
one is under the globe; earlier pin flags end up edge-on; dark desk around the globe; 10.8 MB at CRF 25) · paper-tear (final shot
is mostly dark map with one paper band; the third strip peels partly under the caption card; invented port) · cutout-compare
(the fourteen copies spill past Africa's coarse coastline; the closing "14×" cut-out is small; Mercator sheet cut at 84° N).
Strongest of the three: paper-tear.

Styles 188–190 (added 2026-12-08, regular styles built by Opus 5.5 builders from `STYLE-PLANS-188-190.md`; stills reviewed, never
watched in motion, audio never heard): ant-farm (tunnels through banded sand between glass; good for branching, digging in,
trails and "everyone ends up on the same route"; ants are small in the wides and bunch up at the fork; the network is modest:
one shaft, two galleries, three chambers) · nixie-tubes (glowing stacked wire digits; good for counters, countdowns and single
numbers; a digit at the back of the stack is partly hidden by the wires in front, a one-frame ghost on each switch, dark by
design) · slide-puzzle (fifteen tiles and one gap; good for constraints, ordering, "one free slot moves everything"; the near
top-down shot crops the bottom row). Strongest of the three: nixie-tubes.

Styles 191–200 (added 2026-12-09, art movements and craft techniques built by Opus 5.5 builders from `STYLE-PLANS-191-200.md`;
original artwork, no artist named and no existing work copied; stills reviewed, never watched in motion, audio never heard):
art-nouveau (first 3 s mostly bare cream panel) · bauhaus (one fix round for framing; the table casts no shadow, a lighting
cheat noted in its card; the hero's wall shadow reads as a house shape) · de-stijl (square slab covers about 60 % of a 16:9
frame; bottom strip under the caption) · batik (final cloth dark by design; small caption; CRF 26) · fresco (plain opening;
tools jump during the time-lapse patches; CRF 25) · pop-halftone (dense dots cost MP4 quality in wides, worst 27.4 dB; CRF 25)
· stencil-spray (final piece takes two-thirds of the width; stacked cards crowd the bottom) · scratchboard (lines are bold, not
fine; first 3 s mostly black) · illuminated-initial (burnished gold washes toward white in one low shot; text is unreadable
pen strokes by design; CRF 24) · cloisonne (cobalt turns magenta behind the heat band; shows "200", the style count; CRF 24).
Strongest of the ten: pop-halftone, batik, illuminated-initial, cloisonne.

## Limits (true as of 2026-11-13, kit pass 7; styles 51–70 added 2026-11-15, 71–84 added 2026-11-18, 85–100 and 101–112 added 2026-11-23, 113–124 added 2026-11-24, 125–149 and 150–165 added 2026-12-05, 166–175, 176–184, 185–187 and 188–190 added 2026-12-08, 191–200 added 2026-12-09 on the same kit)

- The Blender side has never been run — Blender isn't installed on the machine this was built on. The export and the conversion
  maths were checked; the bpy script was not executed.
- Nobody has listened to any of the audio, including the pass-7 `pluck` and `marimba` voices. Levels (and pitch/partials for the new
  voices) were measured only.
- The voiceover sync path (`beatsFromSrt` / `beatsFromWords` / ducking with real narration) is still untested end to end.
- Text uses macOS system fonts in most styles: pixel-identical on this Mac, slightly different elsewhere.
- The wam-house lower third renders on its own background; it cannot be overlaid on footage yet (no transparent render).
- Vertex-level motion (water, cloth, page curl, liquid chrome, fold meshes) is not captured by the Blender bake.
- `check-frames --deep` proves determinism within one page load and scans every HDR pixel for NaN/Inf; it cannot see NaN born inside a
  post pass except through the black-block warning. 29-newspaper-press used to change a few pixels between page loads
  (pass 6); after its willReadFrequently fix it gave identical hashes in all three pass-7 runs (`pass7.md`). Three runs is not proof —
  keep comparing it with the ±1 tolerance. Pass 7 changed ~40 demos' pixels slightly (CPU-rasterised kit canvases); every MP4 still
  matches its code (worst PSNR 27.7 dB, pin-art, unchanged; biggest drop inflatable 37.5 → 31.2 dB), but the MP4s were rendered with the
  old canvases and were not re-rendered.
- Each style's `STYLE.md` lists its own known weak spots; read them before promising a result.
