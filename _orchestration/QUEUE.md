# Overnight run queue (started 2026-11-17, orchestrated by Claude)

Goal: keep adding styles from 71 upward until the usage limit. Rolling pool of ~6 builder subagents, one style each.
Each builder follows `BUILDER-BRIEF.md` in this folder. Status below is updated by the orchestrator as builders report.
A style is only "done" when its builder reported a passing build AND the orchestrator looked at its stills.

| # | id | signature mechanic | status |
|---|---|---|---|
| 71 | galton-board | seeded ball plan builds a bell curve | DONE — passed checks, stills reviewed by orchestrator |
| 72 | typewriter | typing plan: one strike per letter, carriage, bell | DONE — passed checks, stills reviewed by orchestrator |
| 73 | music-box | one tune list -> cylinder pins, comb plucks, notes | DONE — passed checks, stills reviewed by orchestrator |
| 74 | layer-print | sliced toolpath plan, part grows layer by layer | DONE — passed checks, stills reviewed by orchestrator |
| 75 | paper-marbling | closed-form marbling deformations, print lifted off | DONE — passed checks, stills reviewed by orchestrator |
| 76 | bullet-time | world clock freezes/reverses while camera orbits | DONE — passed checks, stills reviewed by orchestrator |
| 77 | nesting-dolls | nested shells open in turn (layers, recursion) | DONE — passed checks, stills reviewed by orchestrator |
| 78 | mousetrap-chain | branching chain-reaction plan (exponential growth) | DONE — passed checks, stills reviewed by orchestrator |
| 79 | wind-walker | planar leg linkage walks (closed-form linkage solve) | DONE — passed checks, stills reviewed by orchestrator |
| 80 | infinity-mirror | recursive reflections tunnel (self-reference) | DONE — passed checks, stills reviewed by orchestrator |
| 81 | inkblot | symmetric blot folds/unfolds and morphs (ambiguity) | DONE — passed checks, stills reviewed by orchestrator |
| 82 | ship-in-bottle | built flat, slid through the neck, raised by a thread | DONE — passed checks, stills reviewed by orchestrator |
| 83 | slit-scan | time displacement: each column shows a different time | DONE — passed checks, stills reviewed by orchestrator |
| 84 | cloud-chamber | invisible particles leave condensation trails | DONE — passed checks, stills reviewed by orchestrator |
| 85 | tiny-planet | a whole world grows on a small rotating globe | DONE — passed checks, stills reviewed by orchestrator (8.2 MB, CRF 22, audio mean −19.4 / max −1.1 dB) |
| 86 | fireworks | ballistic shells burst into planned shapes | DONE — passed checks, stills reviewed by orchestrator (8.6 MB, CRF 22, audio mean −19.3 / max −3.0 dB; caption small, dim beat changes) |
| 87 | cross-section | a slicing plane sweeps an object, showing the inside | DONE — passed checks, stills reviewed by orchestrator (5.0 MB, CRF 22, audio mean −23.4 / max −5.1 dB; ~0.2 s label gaps, sparse wiring) |
| 88 | lichtenberg | branching discharge burns a tree into wood | DONE — passed checks, stills reviewed by orchestrator (5.4 MB, CRF 22, audio mean −20.9 / max −1.1 dB; opening shot leaves the board mostly empty until ~4 s) |
| 89 | uv-reveal | hidden marks appear under a moving UV torch | DONE — passed checks, stills reviewed by orchestrator (6.2 MB, CRF 22, audio mean −22.5 / max −1.3 dB; torch floats with no hand) |
| 90 | marionette | strings and control bar drive a puppet | DONE — passed checks, stills reviewed by orchestrator (5.2 MB, CRF 22, audio mean −25.5 / max −1.2 dB; puppet ~half frame height in the final wide, knee strings cross the face) |
| 91 | flip-dot | mechanical flip-disc display forms pictures | DONE — passed checks, stills reviewed by orchestrator (10.4 MB, CRF 22, audio mean −24.1 / max −2.6 dB; started on Fable, finished on Opus 5.5; small caption, static last 4.7 s) |
| 92 | laser-mirrors | a beam is routed mirror to mirror through haze | DONE — passed checks, stills reviewed by orchestrator (3.3 MB, CRF 22, audio mean −21.9 / max −1.2 dB; started on Fable, finished on Opus 5.5; small caption, splitter reads as a white glow) |
| 93 | tessellation-morph | interlocking tiles morph from one creature to another | DONE — passed checks, stills reviewed by orchestrator (9.1 MB, CRF 22, audio mean −20.3 / max −3.6 dB; started on Fable, finished on Opus 5.5; chunky bird, ~0.25 s blank caption at label changes) |
| 94 | fogged-glass | a finger draws in condensation, drops run | DONE — passed checks, stills reviewed by orchestrator (4.0 MB, CRF 22, audio mean −24.3 / max −1.2 dB; started on Fable, finished on Opus 5.5; ~0.2 s label cross-fade gaps) |
| 95 | dollhouse-cutaway | cutaway building, rooms light up in turn | DONE — passed checks, stills reviewed by orchestrator (3.5 MB, CRF 22, audio mean −23.4 / max −2.6 dB; started on Fable, finished on Opus 5.5; courier small against the whole house) |
| 96 | pendulum-wave | pendulums drift in and out of phase | DONE — passed checks, stills reviewed by orchestrator (9.7 MB, CRF 22, audio mean −25.9 / max −1.6 dB; started on Fable, finished on Opus 5.5; the positional-encoding link is thin, the return is a tightening not a snap) |
| 97 | string-art | straight threads on nails make curves | DONE — passed checks, stills reviewed by orchestrator after one fix round (7.3 MB, CRF 22, audio mean −22.9 / max −1.0 dB; Opus 5.5; early beats still sparse, strong wood grain, final wide leaves the upper left empty) |
| 98 | loom-weave | warp and weft weave a pattern | DONE — passed checks (lint re-run by orchestrator: 0/0), stills reviewed by orchestrator (10.8 MB, CRF 22, audio mean −20.6 / max −5.9 dB; Opus 5.5; small caption, the card shows the robot before the cloth does) |
| 99 | pottery-wheel | spinning clay raised and shaped by a profile | DONE — passed checks, stills reviewed by orchestrator (4.8 MB, CRF 22, audio mean −20.9 / max −5.3 dB; Opus 5.5; small caption, tool reads like a spoon, no hands) |
| 100 | endless-zoom | one continuous zoom through nested scales that lands back where it began (replaces kaleidoscope: too close to inkblot / infinity-mirror) | DONE — passed checks, stills reviewed by orchestrator after one polish round (7.6 MB, CRF 22, audio mean −20.6 / max −2.1 dB; Opus 5.5; caption text jumps at the loop seam, a mid-swap still shows two half-clipped labels) |

Reserve ideas: hourglass, jigsaw-puzzle, wooden-labyrinth, chess-board, switchboard, card-catalog, radar-scope,
chart-recorder, wind-tunnel, darkroom, sky-lanterns, mirror-ball, tree-rings, honeycomb, spectrogram-terrain, endless-zoom,
snow-globe, orrery, crystal-growth, block-tower, nixie-tubes, soap-bubbles.

After the run: `node scripts/build-index.mjs` and `node scripts/build-gallery.mjs` (skill folder), review stills, update
SKILL.md's style count and good-for table.

## Run closed 2026-11-18

14 styles added (71–84). Index (`references/style-index.json`, `STYLES.md`), `gallery.html` and `contact-sheet.jpg` rebuilt for 84 styles;
`SKILL.md` updated. Committed and pushed to GitHub as aa66aac (demos 71-84, refreshed `skill/` snapshot, gallery). The combined videos in
`_ALL VIDEOS` and the public site still stop at 70. Rows 85–100 and the reserve list are unbuilt ideas for a future run.

## Run 3 started 2026-11-22 (styles 85–100)

Same method: rolling pool of ~6 builders. #100 changed from kaleidoscope to endless-zoom (stronger closer; kaleidoscope's mirror symmetry overlaps inkblot and infinity-mirror).

From 91 on, builders run on Opus 5.5 (high effort) to save the owner's Fable usage. Builder instructions and per-style briefs: `STYLE-BRIEFS-91-100.md` (self-contained; any model can run a builder from it).

## Run 3 closed 2026-11-23 — the atlas is at 100

16 styles added (85–100), all DONE above. Index (`references/style-index.json`, `STYLES.md`), `gallery.html` and `contact-sheet.jpg`
rebuilt for 100 styles; `SKILL.md` updated (count, four good-for rows, weaker-demos paragraph, Limits heading). `gallery.html` keeps the
one line of links another agent added under the subtitle. Committed and pushed to GitHub as 233f334 (demos 85-100, refreshed `skill/` snapshot, gallery, briefs). `_ALL VIDEOS/`, the
numbered reels and the website still stop at 84. Kit promotion candidates reported by builders are listed in each style's STYLE.md.

## Run 4 started 2026-11-23 (styles 101–112) — orchestrated from the session in /Volumes/Panther/New horizons

Owner approved the storyboards (`STORYBOARDS-101-112.md`) and asked for all twelve. Briefs: `STYLE-BRIEFS-101-112.md`. Builders on Opus 5.5.
Nothing here is indexed, committed or published yet.

| # | id | signature mechanic | status |
|---|---|---|---|
| 101 | ripple-interference | two wave sources reinforce or cancel as timing slides | DONE — passed checks, stills reviewed by orchestrator (9.3 MB, CRF 22, audio mean −24.8 / max −6.0 dB; calm lines are soft rather than crisp, corks small in the wides, label gap at exactly 12.0 s, far water washes pale in low shots) |
| 102 | photoelastic-stress | stress shows as rainbow bands; support redistributes it | DONE — passed checks, stills reviewed by orchestrator (2.8 MB, CRF 22, audio mean −20.9 / max −1.1 dB; opening is a plain dark band by design, notch bands are simple rings, final pattern calmer but not even, approximate stress field) |
| 103 | percolation | one link joins top to bottom in a seeded grid | DONE — revised and re-reviewed (8.7 MB, CRF 22, audio mean −23.0 / max −1.9 dB; grid cut to 16 × 8 = 264 pipes, deciding valve ringed in magenta from beat 4 on, check still inside beat 4; valve hardware still busy, ~13 % plain enamel each side, new blue front only moderately distinct from settled blue) |
| 104 | chromatography | one black dot separates into its hidden colours | DONE — revised and re-reviewed (3.1 MB, CRF 22, audio mean −22.7 / max −5.1 dB; the three finished strips now carry three different inks, deeper tiles for contrast; soft airbrushed bands, the red reads salmon) |
| 105 | tensegrity | struts held only by cords; cut one and all shift | DONE — passed checks, stills reviewed by orchestrator (6.1 MB, CRF 22, audio mean −26.1 / max −1.6 dB; tower off-centre with empty left third in wides, cord glow under load is an art-directed pulse, slump has no inertia, top cord cut instead of a ring cord) |
| 106 | snap-through | load builds, then the arch flips and will not flip back | DONE — passed checks, stills reviewed by orchestrator (3.0 MB, CRF 22, audio mean −26.0 / max −1.6 dB; clean rather than gritty rig, empty wall above in wides, symmetric strip shape) |
| 107 | magnetic-memory | a passing magnet leaves a lasting track in latching tiles | DONE — revised and re-reviewed (10.0 MB, CRF 23, audio mean −24.7 / max −3.9 dB; second pass is the opposite pole and cuts a pale lane across both arms of the track, larger magnet, no handle in the final wide; the lane also wipes the speckle along it, right-hand cut fainter) |
| 108 | vortex-rings | one smoke ring threads another (leapfrog) | DONE — passed checks, stills reviewed by orchestrator (5.5 MB, CRF 22, audio mean −20.8 / max −1.1 dB; label still fading in at 8.0 s, drum large in beats 3–4, smoke glows rather than blocks light, ring sizes drift back after the pass so beat 5 shows the swapped order) |
| 109 | reaction-diffusion | seeds grow into spots, then stripes (stepped in the planner) | DONE — passed checks, stills reviewed by orchestrator (4.4 MB, CRF 22, audio mean −24.8 / max −1.9 dB; CPU Gray–Scott in the planner with states every 0.25 s and blending between them, feed/kill and time-lapse art-directed, muddy colour seams where territories meet, label dips at beat swaps, browser load time not measured) |
| 110 | differential-growth | a growing ribbon buckles into folds inside a hoop | DONE — passed checks, stills reviewed by orchestrator (5.0 MB, CRF 22, audio mean −22.6 / max −3.3 dB; hoop is round so early frames are ~40 % table, small empty patch at the centre at the end, brief crinkle at the glass near 6.3 s, planner uses exactly-rounded arithmetic only and checks a frame hash in Node and in the page) |
| 111 | granular-sorting | shaking brings the large beads to the top | DONE — passed checks, stills reviewed by orchestrator (9.6 MB, CRF 22, audio mean −23.3 / max −2.7 dB; a tap-and-settle Monte Carlo simulation replaced the force-based one, rest states simulated and hops drawn, Node/Chrome mismatch from Math.pow found and fixed with a recorded run hash, loose packing, caption dims at beat changes, flat cell rather than a round jar) |
| 112 | schlieren | a knife edge makes moving air visible | DONE — passed checks, stills reviewed by orchestrator (2.1 MB, CRF 22, audio mean −23.0 / max −12.9 dB (quiet peaks); dark set with the left third empty navy wall, plume reads as soft smoke near the flame, heavy blade stand in beat 2, label dim at 12.0 s, art-directed flow) |

All twelve built and reviewed 2026-11-23. Not yet done: build-index, build-gallery, SKILL.md count, skill snapshot, git, reels, site. Waiting for the owner's yes.

Index and gallery rebuilt 2026-11-23 on the owner's yes: `references/style-index.json` and `STYLES.md` (113 entries = 112 styles + neutral),
`gallery.html` (112 styles, 0 without MP4; the hand-added links line under the subtitle was put back) and `contact-sheet.jpg` (6 × 19).
The keyword-guessed category is wrong for two new styles: photoelastic-stress ("pixel / voxel") and magnetic-memory ("reference / neutral").
Still not done: SKILL.md (count 100 → 112, good-for rows, weaker-demos paragraph), rsync of the skill into `skill/`, git, reels, site.

## Run 4 closed 2026-11-23 — the atlas is at 112

12 styles added (101–112), all DONE above; 103, 104 and 107 were sent back once on the owner's instruction to fix the weak ones.
Index (`references/style-index.json`, `STYLES.md`), `gallery.html` (links line kept) and `contact-sheet.jpg` rebuilt for 112 styles.
`scripts/build-index.mjs` got one category rule so photoelastic-stress and magnetic-memory file under "material / abstract".
`SKILL.md` (count, three good-for rows, a 101–112 paragraph) was updated by another session; this run only corrected the notes for
103, 104 and 107 after their revisions. Skill copied into `skill/`. Not watched in motion; audio measured, not heard.
`_ALL VIDEOS/`, the numbered reels and the website still stop at 84. Other uncommitted changes in this repository (Site/, README.md,
.gitignore, the model-comparison render folders) belong to other sessions and were left alone.

Committed and pushed to GitHub as aa9cc66 (demos 101-112, refreshed `skill/` snapshot, index, gallery, briefs and storyboards).

## After the run, 2026-11-23 (same session)

- 108 vortex-rings and 109 reaction-diffusion now carry the same Node-versus-Chrome run fingerprint check as 110 and 111. 108's table
  really did differ between the two (Math.log) and was fixed; 109 already matched. All four planner-simulated styles are verified.
- Label changeovers at beat boundaries (101, 108, 109, 112) checked in frames from the MP4s: short cross-fades, no missing label.
- `_orchestration/build-reels-101-112.sh` run: `_ALL VIDEOS/` now has flat copies of 101–112, "Breakout 101-112" (plain and numbered,
  3:00) and "Master Video 01-112" (plain and numbered, 28:05). Like the 85–100 files they are not in git (the masters exceed GitHub's
  file limit). The numbered badge slightly overlaps top-left captions on a few styles (112 for one).
- A 112-style version of the website exists only as a local preview in `/Volumes/Panther/New horizons/site-preview` (homepage hero,
  film dialog, chapter links, media for 85–112). `Site/` and the live site were not touched and still show 84.

## Run 5 started 2026-11-23 (styles 113–124)

Twelve art-and-craft styles, planned in `STYLE-PLANS-113-124.md` (storyboards, engineering notes, run rules). Builders: Opus 5.5 at extra-high effort, four at a time. No separate storyboard approval (owner asked to plan and build).

| # | id | signature mechanic | status |
|---|---|---|---|
| 113 | fourier-epicycles | a chain of spinning circles whose tip draws a picture | DONE — passed checks, stills reviewed by orchestrator (3.9 MB, CRF 22, audio mean −23.6 / max −1.4 dB; thin outline on a plain beige page, tiny outer arms only read in the close-up) |
| 114 | barrier-grid | a striped sheet slides over a scrambled print and the picture moves | DONE — passed checks, stills reviewed by orchestrator after one fix round (3.5 MB, CRF 22, audio mean −21.1 / max −1.2 dB; bird is slivers in a still and reads best in motion; dark mass in the top-left corner during beat 1) |
| 115 | caustics | light through a lumpy glass slab gathers into a picture at one height | DONE — passed checks, stills reviewed by orchestrator after one fix round (5.4 MB, CRF 22, audio mean −22.2 / max −1.1 dB; caption covers part of the slab in the final wide, final picture about half frame width, glass could not exist physically) |
| 116 | guilloche | a lathe engraves phase-shifted wavy rings that weave rosettes | DONE — passed checks, stills reviewed by orchestrator (11.6 MB at CRF 26, audio mean −24.3 / max −2.5 dB; caption on the small side, beat-1 groove reads like a raised wire, file at the size limit) |
| 117 | risograph | three ink layers print off-register, then snap into register | DONE — passed checks, stills reviewed by orchestrator (10.7 MB at CRF 25, audio mean −22.5 / max −2.4 dB; blank paper for the first half second, beat-5 label arrives a little late, busy sea) |
| 118 | linocut | carve, ink the raised part, press, peel: a mirrored print | DONE — passed checks, stills reviewed by orchestrator (6.6 MB, CRF 22, audio mean −21.0 / max −1.2 dB; caption on the small side, time-lapse carving jumps, finished print hangs unsupported) |
| 119 | pointillism | pure-colour dots that mix only in the eye | DONE — passed checks, stills reviewed by orchestrator (10.0 MB at CRF 24, audio mean −23.1 / max −2.8 dB; first second is mostly bare canvas, the tree reads blue-and-yellow rather than green until the squint) |
| 120 | cyanotype | exposure dose builds a print around objects; rinse turns it blue | DONE — passed checks, stills reviewed by orchestrator after a caption fix (4.4 MB, CRF 22, audio mean −23.1 / max −2.4 dB; two-line caption covers the tip of the fern stem, beats 3–4 are drab bronze by nature) |
| 121 | strange-attractor | two almost identical starts stay together, then part for good | DONE — passed checks, stills reviewed by orchestrator (7.7 MB, CRF 22, audio mean −21.7 / max −3.2 dB; Node/Chrome fingerprints match; final butterfly about half the frame width, caption text small inside its plate) |
| 122 | glassblowing | a glowing gather inflated, shaped and cooled to clear glass | DONE — passed checks, stills reviewed by orchestrator (4.3 MB, CRF 22, audio mean −20.9 / max −1.1 dB; hot glass is flat orange in stills, caption is clipped mid-roll for ~0.3 s at each beat change, step order staged not faithful) |
| 123 | papercut-lightbox | white paper layers that gain depth only when lit from behind | DONE — passed checks, stills reviewed by orchestrator (4.9 MB, CRF 22, audio mean −22.6 / max −1.1 dB; backlit beats 3–4 are muddy brown before the sunset colour arrives, foreground layers glow lighter at the top than expected) |
| 124 | ct-scan | thin slices of a sealed box stack into the hidden object | DONE — passed checks, stills reviewed by orchestrator after one fix round (4.5 MB, CRF 22, audio mean −23.6 / max −2.6 dB; later slices flash past in the hero view, gear teeth slightly jagged in the final close-up) |

## Run 5 closed 2026-11-24 — the atlas is at 124

12 styles added (113–124), all DONE above; 114, 115 and 124 were sent back once for a fix round, 120 for a caption-only fix.
Index (`references/style-index.json`, `STYLES.md`), `gallery.html` (links line kept) and `contact-sheet.jpg` rebuilt for 124 styles.
`scripts/build-index.mjs` got three category rules (guilloche, ct-scan + strange-attractor, pointillism). `SKILL.md` updated (count,
three good-for rows, a 113–124 paragraph, Limits heading). Skill copied into `skill/`. Not watched in motion; audio measured, not heard.
Committed and pushed 2026-11-24 as `186df2e` on the owner's yes. `_ALL VIDEOS/` has flat copies, `Breakout 113-124` and `Master Video 01-124` (plain + numbered; built by `build-reels-113-124.sh`); the website still shows 84.
Lessons for the next run are in "Rules for this run" of `STYLE-PLANS-113-124.md`, plus: keep builder temp files inside the project
folder (two builders deleted or overwrote each other's files in a shared scratch folder), and give the caption-size rule in the launch
prompt itself (builders that only read it in the plan still shipped small captions).

## Run 8 started 2026-12-07 (styles 166–175: maps and journeys)

Ten map-and-travel styles, planned in `STYLE-PLANS-166-175.md`; builders launched from `LAUNCH-166-175.md`. Opus 5.5 at extra-high effort, four at a time, built on the MacBook straight onto Panther. No separate storyboard approval (owner asked to build).

| # | id | signature mechanic | status |
|---|---|---|---|
| 166 | flight-arcs | great-circle arcs lift off a globe between cities | DONE — passed checks, stills reviewed by orchestrator (5.6 MB, CRF 22, audio mean −21.1 / max −1.2 dB; strong pole shot; final wide is a busy tangle of 48 arcs, coastlines coarse) |
| 167 | treasure-map | an inked dashed trail draws itself; landmarks rise from the parchment | DONE — passed checks, stills reviewed by orchestrator (8.3 MB, CRF 22, audio mean −22.0 / max −2.7 dB; pop-up landmarks read well; parchment is a plain yellow field, final wide soft with small landmarks, quill crosses the cut-outs, caption smaller than in 166–169) |
| 168 | trail-profile | a curtain under a mountain trail unrolls into its elevation profile | DONE — passed checks, stills reviewed by orchestrator (4.3 MB, CRF 22, audio mean −22.6 / max −2.6 dB; strong unroll and final profile; rock face is a blurry banded wall, opening trail is thin, grey background shows at the edges) |
| 169 | folding-map | a paper road map unfolds on rigid creases and refolds route-up | DONE — passed checks, stills reviewed by orchestrator (5.3 MB, CRF 22, audio mean −23.5 / max −2.6 dB; open map is pale and its creases barely show, 3.6 s shows only the back of a narrow strip, refold lift is staged) |
| 170 | map-projection | a globe is slit and unrolled flat; equal circles stretch near the poles | DONE — passed checks, stills reviewed by orchestrator after resuming from the usage-limit stop (5.7 MB, CRF 22, audio mean −21.3 / max −1.2 dB; strong ballooning discs and Greenland comparison; once flat the map fills the screen and reads as a 2D graphic, no review still shows the mid-unroll, southern discs sit behind the caption) |
| 171 | isochrone | travel time floods outward along a road network in bands | DONE — passed checks, stills reviewed by orchestrator (6.1 MB, CRF 22, audio mean −21.5 / max −2.5 dB; strong river-and-bridge beat and banded final; opening is white-on-grey, beat 2 colour starts small, fast road runs off frame) |
| 172 | nautical-chart | a ship tacks upwind across a sea chart; dividers step the track | DONE — passed checks, stills reviewed by orchestrator after resuming from the usage-limit stop (6.4 MB, CRF 22, audio mean −23.5 / max −2.6 dB; clear no-go wedge and heeling tacks; wide shots are mostly empty cream paper with a small ship, dividers small and overlap the breakwater, dark table corner top-right at the end) |
| 173 | strip-map | the map bends like rubber until a winding road is straight | DONE — passed checks, stills reviewed by orchestrator after resuming from the usage-limit stop (7.4 MB, CRF 22, audio mean −24.1 / max −2.3 dB; one of the best of the run; map outside the strip is cut away at 3 s rather than bending, final ribbon sits in the lower third with bare desk above, landmark order differs from the storyboard) |
| 174 | sat-nav | a route through a 3D city is recomputed when a turn is missed | DONE — passed checks, stills reviewed by orchestrator (7.8 MB, CRF 22, audio mean −21.6 / max −2.2 dB; strong chase shots and reroute; the missed-turn orange arrow sits in a park, a one-block gap in the new blue route, routes use the middle half of the final wide) |
| 175 | day-night-map | the day-night edge sweeps a world map; a westbound plane stays in dusk | DONE — passed checks, stills reviewed by orchestrator (5.5 MB, CRF 22, audio mean −23.4 / max −2.1 dB; one of the best of the run; wide shots are head-on and read only mildly 3D, caption text thin on its plate, speeds staged) |

**Paused 2026-12-07 ~14:10 PT: 5-hour usage limit reached (resets 17:20 PT).** 166–169 DONE and reviewed. 170 stopped mid-build by the limit (morph works; builder noted scissors too small, flat map reads 2D, white Greenland looks like a hole). 171, 172, 173 were mid-build and may also have been stopped. 174 and 175 not started. To resume: SendMessage each stopped builder to continue (their work is saved in `SK/styles/<id>/` and `NN-<id>/`), or launch a fresh builder from `LAUNCH-166-175.md`, which picks up from the folders. Then review, close out (index, gallery + links line, SKILL.md, `skill/` copy, privacy grep). Nothing in run 8 is committed.

**Resumed 2026-12-08:** builders 170–173 continued from their saved work on the owner's "Continue". 174 and 175 start as slots free.

## Run 8 closed 2026-12-08 — the atlas is at 175

10 map-and-journey styles added (166–175), all DONE above. None needed a fix round. 170–173 were stopped once by the 5-hour usage limit and resumed from their saved work.
Index (`references/style-index.json`, `STYLES.md`), `gallery.html` (links line re-inserted) and `contact-sheet.jpg` rebuilt for 175 styles.
`scripts/build-index.mjs` got one category rule ("maps / journeys", by id). `SKILL.md` updated (count, description list, one good-for row, a 166–175 paragraph, Limits heading). Skill copied into `skill/`. Privacy grep of the new folders, `skill/`, `_orchestration/` and `gallery.html` found nothing.
Not watched in motion; audio measured, not heard. NOT committed or pushed (waiting for the owner's yes). `_ALL VIDEOS/` reels stop at 165.
Next: the owner asked on 2026-12-08 for styles modelled on the map and graphics techniques of Vox's explainer videos; research notes go in `VOX-STYLE-NOTES.md`.

## Run 9 started 2026-12-08 (styles 176–183: news-explainer map graphics)

The owner asked to study the map and graphics techniques in Vox's explainer videos and recreate some of the styles. Study: `VOX-STYLE-NOTES.md` (4 videos, 78 stills, seen directly in the built-in browser; timings are estimates from stills). Plan: `STYLE-PLANS-176-183.md`; launch prompt: `LAUNCH-176-183.md`. Original work: the grammar is borrowed (neutral ground, one hue per actor, dim-don't-remove, heavy condensed caps on plates, lines that draw on), nothing else: no brand marks, no real places, invented geography, system fonts. Opus 5.5 at extra-high effort, four at a time.

| # | id | signature mechanic | status |
|---|---|---|---|
| 176 | relief-atlas | a border draws across shaded-relief paper terrain; each side takes a tint | DONE — passed checks, stills reviewed by orchestrator (7.7 MB, CRF 22, audio mean −24.2 / max −2.4 dB; the strongest of the run so far and the closest to the source look; border jagged on the western crest, caption shows a clipped strip for ~0.26 s at each change, tints fill the frame from beat 3) |
| 177 | slate-network | glowing outlines on charcoal; right-angle links build a web that dies when one node is cut | DONE — passed checks, stills reviewed by orchestrator (4.0 MB, CRF 22, audio mean −21.5 / max −2.2 dB; strong convergence and blackout, two-tier labels read well; first second is a near-empty dark frame, the map looks cratered like a moon rather than land and sea, final frame is dark by design) |
| 178 | flow-line | a glowing river with downstream arrows; each dam bar thins what reaches the sea | DONE — passed checks, stills reviewed by orchestrator (4.5 MB, CRF 22, audio mean −22.3 / max −1.6 dB; river thinning to a thread reads clearly, lakes behind the dams are the builder's addition; ground is soft and blurry in the close shots, country names tilt and run off frame in beat 4, plain brown overall) |
| 179 | contested-hatch | two tints flood one valley and resolve into two-colour diagonal stripes | DONE — passed checks, stills reviewed by orchestrator (5.6 MB, CRF 20, audio mean −23.5 / max −2.9 dB; stripes over relief and angled plates read well; the "valley" is a round blob, the claims creep in from the rim rather than sweeping across, beat 1 is nearly all colour) |
| 180 | region-lift | one region rises as a slab and brightens while the rest dims | DONE — passed checks, stills reviewed by orchestrator after resuming from the usage-limit stop (4.8 MB, CRF 22, audio mean −22.6 / max −2.2 dB; the lift with its strata edge, hole and shadow reads strongly; the dimmed map goes flat grey, neighbour names turn sideways during the orbit, the lifted top is a plain cream face until the rivers draw) |
| 181 | chip-chain | numbered step chips pop into tinted boxes; a rule and arrow hop between regions | DONE — passed checks, stills reviewed by orchestrator after resuming from the usage-limit stop (4.8 MB, CRF 22, audio mean −21.2 / max −1.8 dB; chips, tinted boxes and the amber chain read well; land is a muddy grey-brown, chips are small in the final wide, a box clips the top-left corner for ~0.2 s during two pans) |
| 182 | choropleth-ring | regions fill in waves while a counter ring swaps old figure for new | DONE — passed checks, stills reviewed by orchestrator after resuming from the usage-limit stop (4.4 MB, CRF 22, audio mean −23.7 / max −2.2 dB; count and tiles stay in step and the swap reads; the plainest of the run: one near-static camera angle, a grey continent floating in empty charcoal, ring and its numeral on the small side) |
| 183 | marked-record | a paper record on dark: push in, highlighter wipes the key line, a year types on | DONE — passed checks, stills reviewed by orchestrator after resuming from the usage-limit stop (7.1 MB, CRF 22, audio mean −21.9 / max −2.0 dB; highlighter over the one readable line and the typed year card read well; the ghost country outline is almost invisible, the key sentence wraps oddly mid-line, heavy shadow from the lifted page) |
| 184 | collage-atlas | engraved paper atlas with cut-out lettering, yellow strips and marker scribbles; a voyage loop that loses ships (from a reference clip the owner sent) | DONE — passed checks, stills reviewed by orchestrator after one fix round (10.6 MB at CRF 24, audio mean −22.6 / max −1.9 dB; engraved ink, hatching and waterlines now read, final wide is the best frame of the run; the Philippines are two soft blobs in close-up, coasts are smoothed but simplified, a ghost ship touches the 1521 squares in the final wide, file near the size limit) |

## Run 9 closed 2026-12-08 — the atlas is at 184

9 news-explainer map styles added (176–184), all DONE above. 184 was sent back once (faint engraving, angular coasts). 180–184 were stopped once by the 5-hour usage limit and resumed from their saved work.
Index (`references/style-index.json`, `STYLES.md`), `gallery.html` (links line re-inserted) and `contact-sheet.jpg` rebuilt for 184 styles.
`scripts/build-index.mjs` got one category rule ("news-explainer maps", by id). `SKILL.md` updated (count, description list, one good-for row, a 176–184 paragraph, Limits heading). Skill copied into `skill/`. Privacy grep of the new folders, `skill/`, `_orchestration/` and `gallery.html` found nothing; none of the nine style folders contains the word "Vox".
Not watched in motion; audio measured, not heard. Runs 8 and 9 (166–184) were committed and pushed on 2026-12-08 as b150639.
`VOX-STYLE-NOTES.md` is kept local on the owner's instruction (listed in `.git/info/exclude`, not in the repo). `_ALL VIDEOS/` now has flat copies of 166–184, `Breakout 166-184` (plain, numbered, and a 960×540 phone copy) and `Master Video 01-184` (plain + numbered), built by `build-reels-166-184.sh`.

## Run 10 (2026-12-08): 185–187, three twists on collage-atlas

Plans: `STYLE-PLANS-185-187.md`; launch prompt: `LAUNCH-185-187.md`. Three Opus 5.5 builders at extra-high effort, all at once. No fix rounds.

| # | id | Twist | Status |
|---|---|---|---|
| 185 | collage-globe | engraving wrapped on a turning paper globe; red tape bands and pin flags | DONE — passed checks, stills reviewed by orchestrator (10.8 MB, CRF 25, audio mean −24.1 / max −2.6 dB; bands running round the ball read well; final wide shows four of five bands, flags end edge-on, dark desk) |
| 186 | paper-tear | the paper chart is torn away in curling strips over a glowing charcoal map | DONE — passed checks, stills reviewed by orchestrator (9.5 MB, CRF 24, audio mean −22.1 / max −1.4 dB; tear, curl and cables lighting behind the rip read clearly; final shot mostly dark) |
| 187 | cutout-compare | scissors cut Greenland out of a Mercator sheet; it slides south and shrinks | DONE — passed checks, stills reviewed by orchestrator (9.8 MB, CRF 25, audio mean −23.8 / max −2.7 dB; cut, hole and shrink read; 14 copies spill past the coast, "14×" small) |

Run 10 closed 2026-12-08 — the atlas is at 187. Index, gallery (links line re-inserted), contact sheet, `SKILL.md` and `skill/` updated. Not watched in motion; audio measured, not heard. NOT committed or pushed.

## Run 11 (2026-12-08): 188–190, regular styles

Plans: `STYLE-PLANS-188-190.md`; launch prompt: `LAUNCH-188-190.md`. Three Opus 5.5 builders at extra-high effort, all at once. No fix rounds. 188 was stopped once by the 5-hour usage limit and resumed from its saved work.

| # | id | Signature mechanic | Status |
|---|---|---|---|
| 188 | ant-farm | tunnels dug grain by grain through banded sand between two panes; traffic converges on one road | DONE — passed checks, stills reviewed by orchestrator (6.7 MB, CRF 22, audio mean −21.8 / max −1.9 dB; cross-section fork and store room read well; ants small in wides and bunched at the fork; labels 2 and 5 are 28 and 29 characters) |
| 189 | nixie-tubes | ten stacked wire numerals per glass tube, one cathode glowing; counter lands on 000190 | DONE — passed checks, stills reviewed by orchestrator (9.2 MB, CRF 22, audio mean −21.3 / max −1.9 dB; glass, stack and glow read; back-of-stack digits partly hidden, one-frame ghost per switch) |
| 190 | slide-puzzle | fifteen wooden tiles and one gap; a real 28-move solution completes a sunrise picture | DONE — passed checks, stills reviewed by orchestrator (5.0 MB, CRF 22, audio mean −25.2 / max −1.6 dB; bright, fills the frame; beat-3 top-down crops the bottom row; label 3 shortened to fit 26 characters) |

Run 11 closed 2026-12-08 — the atlas is at 190. Index, gallery (links line re-inserted), contact sheet, `SKILL.md` and `skill/` updated. Not watched in motion; audio measured, not heard. Runs 10 and 11 (185–190) were committed and pushed on 2026-12-09 as 3a92152.

## Run 12 (2026-12-09): 191–200, ten art styles not used before

Plans: `STYLE-PLANS-191-200.md`; launch prompt: `LAUNCH-191-200.md`. Opus 5.5 builders at extra-high effort, four at a time.

| # | id | Signature mechanic | Status |
|---|---|---|---|
| 191 | art-nouveau | gilded whiplash vines grow round a panel; a lily opens | DONE — passed checks, stills reviewed by orchestrator (8.3 MB, CRF 22, −21.5 / −2.0; lily in the halo reads well; bare opening; audio is MP4 mean / max dB) |
| 192 | bauhaus | three primary solids snap flat, then stack and balance | DONE — passed checks, stills reviewed by orchestrator (2.5 MB, CRF 22, −23.0 / −2.7; one fix round (hero framing, label 1 reworded); table casts no shadow; audio is MP4 mean / max dB) |
| 193 | de-stijl | black bars divide a white slab; three cells fill | DONE — passed checks, stills reviewed by orchestrator (2.1 MB, CRF 22, −22.3 / −2.1; lacquer rising into the grid reads; slab ~60 % of frame; audio is MP4 mean / max dB) |
| 194 | batik | wax lines, dye floods and stops, wax lifts | DONE — passed checks, stills reviewed by orchestrator (9.9 MB, CRF 26, −20.7 / −1.9; dye stopping at wax reads clearly; dark final cloth; audio is MP4 mean / max dB) |
| 195 | fresco | day-patches plastered, painted wet, drying pale | DONE — passed checks, stills reviewed by orchestrator (10.0 MB, CRF 25, −22.0 / −1.6; wet/dry change reads; plain opening; audio is MP4 mean / max dB) |
| 196 | pop-halftone | dot sheets slide into register; black sheet locks the panel | DONE — passed checks, stills reviewed by orchestrator (9.9 MB, CRF 25, −24.7 / −2.0; standout; worst PSNR 27.4 dB in wides; audio is MP4 mean / max dB) |
| 197 | stencil-spray | cards sprayed on brick and lifted | DONE — passed checks, stills reviewed by orchestrator (7.0 MB, CRF 22, −21.2 / −2.3; fuzzy card beside crisp shape reads; cards crowd the final wide; audio is MP4 mean / max dB) |
| 198 | scratchboard | a blade scratches a white owl out of black | DONE — passed checks, stills reviewed by orchestrator (8.3 MB, CRF 22, −22.4 / −2.7; bold lines; dark opening; audio is MP4 mean / max dB) |
| 199 | illuminated-initial | gold leaf laid and burnished on a vellum initial | DONE — passed checks, stills reviewed by orchestrator (9.5 MB, CRF 24, −21.2 / −2.1; matte-to-mirror gold reads; gold washes out in one low shot; audio is MP4 mean / max dB) |
| 200 | cloisonne | brass wire cells, enamel paste, firing to glass: "200" | DONE — passed checks, stills reviewed by orchestrator (9.4 MB, CRF 24, −21.4 / −2.8; strong hero; stopped once by the weekly usage limit and resumed; audio is MP4 mean / max dB) |

Run 12 closed 2026-12-09 — the atlas is at 200. Index (one id rule for the ten), gallery (links line re-inserted), contact sheet, `SKILL.md` (count, good-for row, 191–200 paragraph, Limits heading), `style-authoring.md` (one new determinism trap from 191) and `skill/` updated. Not watched in motion; audio measured, not heard. NOT committed or pushed.
