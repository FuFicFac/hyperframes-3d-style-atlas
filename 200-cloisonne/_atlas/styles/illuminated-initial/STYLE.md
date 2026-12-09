# Illuminated initial (`illuminated-initial`)

**Look.** One large page of cream vellum (0.40 x 0.54 m, 1.2 mm thick, gently cockled with lifted corners) on a dark
oak desk, with a shell of shell-gold and a quill lying beyond its top edge as still props. The page is ruled in pale
red-brown (staggered horizontal rules plus double vertical bounding rules) and fills with rows of dark pen strokes
(minims with lozenge heads and feet, ascenders, descenders, hairline joins; the first row in vermilion) that are
rhythmic but deliberately not readable. At the top left of the text block a big original Lombardic-style "A" sits in a
square panel with a double inked rule: the letter is raised gesso (pale pink bole) covered in gold leaf that starts
crinkled and matte and is burnished to a mirror; the ground floods ultramarine blue, the counters and border band
vermilion; white filigree (an offset line round the letter, an inner rule, spiral curls, dot trefoils, a dotted border)
is drawn over the paint; green vines with ivy leaves (green, blue, vermilion) and berry trios curl into the top and left
margins. A warm window key rakes from the upper left so the gold bed and its leaves throw shadows toward the camera; a
procedural scriptorium environment (window, high skylight, warm side strip, dim ceiling) is what the gold reflects.
Neutral tone mapping, light bloom on gold glints only. Caption: Palatino bold, cream on an ultramarine plate with a
thin gold rule and two vermilion lozenges, bottom centre. All artwork is original, made in the manner of the craft.

Motion type: exact plan. Every stage is a precomputed table evaluated at t, nothing is simulated or stepped:
ruling and text rows are linear in time (one even writing pace for the whole film); the letter outline is a
marching-squares contour of the letter's signed distance field drawn by arc length; the gesso swell is an eased
scalar on a fixed SDF profile; each gold-leaf square falls on a closed-form path (power-law descent with decaying
sinusoidal sway, tilt, spin and bend) to a seeded resting pose; its overhang dissolves by a noise threshold; burnishing
is a first-passage time of a contact disc moving at constant speed along zig-zag lanes (texels the disc misses take
the nearest burnished texel's time, about 125 of ~70 000 gold texels); the colour flood is a Dijkstra geodesic
distance per connected field piece with a little value-noise warp; filigree and vines are drawn by arc length and
leaves/berries pop with an outBack ease. The materials (gold, paint, vellum) are art-directed shading, not measured
optics, and the order of work (gold before paint) is the traditional one but no claim of historical accuracy is made.

**Signature mechanic.** Gold on the first letter: inked outline -> raised gesso bed swells -> crooked overlapping
leaf squares flutter down and their overhang crumbles off -> a burnisher zig-zags along every stroke and the leaf
turns from crinkled matte to mirror exactly where it has passed -> colour, white line work and vines follow.

**Good for.** "First things first", order-of-operations stories, craft/process explainers, title cards for chapters
or episodes, anything about care, layering or finishing ("rub it until it shines"), premium/heritage moods.
**Avoid for.** Data, numbers, long readable text (the text rows are decorative pen strokes), fast cutting, dark
or neon moods, more than one big letter per shot, letters other than "A" without designing a new letter table.

## Modules

| file | what |
|---|---|
| `spec.js` | `STYLE_SPEC`: palette, materials, lights, procedural studio (`studio`), env gains, page/gold/paint/vine looks, burnisher, desk, props, caption, sound gains |
| `initial-plan.js` | **pure planner (Node-safe)**: `createInitialPlan(cfg)`, `letterParts`, `sdPoly`, `contours` (marching squares + chaining + clip), `catmull`, `along`, `cockle(x, z, page)` |
| `style.js` | `createStyle(stage)` -> props below; `style.plan` / `style.motion` = the planner module |

`createInitialPlan(cfg)` returns `goldSDF`, `redSDF`, `bedHeight(sdf, swell)`, `ruleLines`, `vLines`, `rows` (+ `rows.v`
pace), `outline()`, `leaves` + `leafAt(i, t)`, `lanes` + `burnisherAt(t)`, `filigree()`, `vines` + `grown(v, t)`,
`bakeLines()` (1024^2: outline and filigree edge distance + arrival time), `bakeFills()` (512^2: gold SDF, earliest leaf
landing, burnish time, flood time; fx: red SDF, leaf seam distance, topmost leaf landing, field id), `events()` (sound),
`fingerprint()` (the demo records it and throws if Node and Chrome disagree). Windows (all times) come from the scene.

## Props (`style.props`)

| prop | what | time hooks |
|---|---|---|
| `scriptorium(plan)` | desk, page (tensor-grid mesh + page shader), page edges, gold leaves, burnisher, vines, ivy leaves, berries, shell, quill; adds itself to the scene | `update(t)` |
| `caption()` | overlay plate; `userData.show(prev, text, u)` rolls the old line up and out | per frame |
| `burnisher()`, `shellOfGold()`, `quill()`, `desk(center)` | the pieces on their own | none |

## Page shader (one material does it all)

The page is a tensor grid (0.4 mm vertices over the initial, 4 mm elsewhere; ~190 k vertices) with the cockle baked
into the vertices. Vertex shader: `y += bedProfile(goldSDF) * swell` (edge ramp 1.2 mm to 0.8 mm + 0.5 mm dome over
7 mm; also in the custom depth material, so the bed casts shadows). Fragment shader, from t only: vellum mottle and
follicles -> ruling (analytic, staggered draw heads) -> text rows (analytic minims from a per-row/per-cell hash,
coverage AA from `fwidth`, row 0 rubricated) -> blue/red paint (flood time with a darker wet edge) -> bole -> gold
(matte crinkle normal from a tileable foil height map, visible leaf seams; after the burnish time: roughness 0.1, no
seams, 3 % residual crinkle; env radiance x `goldEnv`) -> ink outline -> white filigree. The bed normal is re-derived
from the same SDF texture by central differences. No derivative is taken inside a branch.

## Sound palette

Soft D pad (root 146.8 Hz, chord 0/7/10/14, cutoff 620 Hz); a pen scratch per text row and per outline chain; fast
ruling scratch; gesso squish; a paper flutter per leaf start and a soft tap per landing; burnisher rustle + faint high
servo per lane with ticks on hops and a sparkle chime at the first mirror stroke; brushy rustles for the floods; light
ticks for filigree dots; faint pops for vine leaves; a D-dorian marimba figure + chime as the finished letter turns.
Measured on the demo: sfx.wav mean -21.1 dB, max -2.0 dBFS (not listened to).

## Tuning knobs

`spec.gold` (roughMatte, roughMirror, crinkle, crinkleScale, seam, burnSoft), `spec.studio.panels` (window/sky
intensity sets how white the mirror gets: 1.9 window keeps a gold hue at a 29 degree camera; the sky panel at ~55 degrees
is what keeps the gold from reflecting black in high shots), `spec.envIntensity`, `spec.paint`, `spec.page`
(ruleAlpha, ink, mottle), planner cfg: `leaf` (size, margin, tilt, fall, h0, sway), `burnish` (contact, wave, hop),
`bed` (edge, dome, ramp mm), `text` (rows, pace window), `filigree`, `vine`, `windows`.

## Known limitations

- The letter is a hand-built table for "A" only (polygons + burnisher lanes + red counter polygon); another letter
  needs new tables. Leaf squares come from a greedy cover and overhang a lot on thin strokes (it crumbles away).
- Mirror gold is only as good as the environment: with the camera above ~60 degrees and no panel there, it reads
  black; at the low wow angle the window centre still drives the middle of strokes toward cream-white.
- Burnished gold keeps a soft crease along each stroke's medial axis (SDF ridge) and slight wobble from the half-float
  SDF; reads as hand-burnished, not machined.
- The vine leaves and berries are flat painted cards/blobs; only the gold and the page have real relief.
- Text rows are decorative pen strokes at one fixed size; they are not a font and cannot spell words.
- Props (shell, quill) are simple and mostly out of frame; the shell reads as a fan, not a detailed scallop.
- Not watched in motion; audio measured, not heard.

Demo: `PILOT/199-illuminated-initial` — "Gold on the first letter" (15 s): Ruled page, one big letter / Gold leaf goes
on first / Rub it until it shines / Blue, red, white lines / Gold on the first letter.
