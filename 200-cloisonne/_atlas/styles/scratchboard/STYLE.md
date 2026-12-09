# Scratchboard (`scratchboard`)

A hardboard panel coated with white clay under a skin of matte black ink lies on a warm wooden drawing table, lit by a
low desk lamp from the back-left (a soft sheen on the ink, a long tool shadow). A small steel scratch knife (spear-point
blade, chrome collet, pale turned handle) moves on its own; wherever its point passes, the black is removed in a groove
that shows bright white clay. The grooves are cut INTO the board: the lamp-side wall falls into shade and throws a thin
shadow band onto the floor, the far wall catches the light, and a burnished black lip glints along the edge. Tiny curls
of coating (black outside, grey dust inside) are thrown to the groove edge as the point passes. The picture (an original
owl on a branch with two leafy sprigs) is built only from white lines: contours, then short feather strokes, then
cross-hatching and rays that make the lamp side brighter, eye stipple, and last highlights on the bark. Look: black and
warm white, lamp-lit, engraved.

Demo: `198-scratchboard` — "Scratch light out of black" (15 s, 5 beats: A board painted black / Every scratch is white /
Strokes make feathers / More lines, more light / Scratch light out of black). The storyboard's beat-3 label "Short
strokes make feathers" is 27 characters; the run rule (26 max) dropped one word.

Motion type: Exact plan (stroke table), art-directed. Every stroke has a fixed polyline, half width and [t0, t1]; it is
revealed at constant speed along its arc length with the blade point exactly at the tip, and the blade hops between
strokes on an eased low arc. Speeds, speed ramps, the drawing and the order are designed for clarity, not measured from
a real artist. Tone is set by line density only (cross-hatch pitch per region, see below). Curls are a closed-form puff
per stroke (eased arc to a seeded rest point, rest, shrink). The groove relief is a shading model (profile normals + a
computed shadow band from the lamp direction), not displaced geometry. Nothing is simulated and nothing steps per frame.

## Good for / avoid for

- Good for: "light out of darkness" ideas, reveals that build line by line, how tone is made from line density, craft
  explainers, engraved/etched titles and emblems, night subjects (owls, moths, stars), anything that should feel
  hand-made and precise at once.
- Avoid for: colour (one black, one white), soft gradients (tone comes only from line spacing), fine hairline detail in
  wide shots (lines are kept >= 2.2 mm on a 0.2 m picture so they hold 3 px at 640 px wide), bright cheerful looks (the
  board is black by definition; the lamp-lit table only shows in low shots).

## Props (`style.props`)

| prop | what it is |
|---|---|
| `scratchDesk(plan)` | everything below wired to one plan; `update(t)` sets the groove time uniform, the blade pose and lean, and every curl |
| `table()` | 3 m warm wood plane (`woodTexture`, spec.wood) |
| `board()` | 0.61 x 0.46 m: hardboard box, white clay layer (stops 0.15 mm under the ink: no z-fight), inked top (uniform roughness, faint tone mottle, env sheen) |
| `grooves(plan, U)` | ONE merged ribbon geometry for all strokes (per vertex: arc length, signed across offset, tangent, stroke t0/dur/len/hw), drawn twice: the black lip pass, then the white floor/wall pass (round tip, profile normals, lamp-side shadow band, tool streaks, analytic AA via fwidth) |
| `blade()` | scratch knife, point at the origin; `userData.setHeading(w)` blends the lean between `headingL` and `headingR` |
| `flakes(plan)` | one InstancedMesh of tiny curled flakes (front ink black, back grey dust) |
| `lamp(pos, target)` | desk-lamp head (shade, warm inside, bulb, arm). In the scene, not in frame in the demo |
| `caption()` | overlay plate (bottom-left, exact colours, cream with an engraved double rule, Baskerville bold); `show(prev, text, u)` rolls the old line up and out while the new one rolls in |

## Planner (`scratch-plan.js`, Node-safe; `style.plan`)

`makeDesign(o)` (knot curves; Catmull-Rom only; circles from literal 30-degree knots; no trig where a decision depends on
it) and `createScratchPlan(cfg)` -> `strokes` (kind contour | feather | cross | ray | dot | catch | bark | vein), `toolAt(t)`,
`smoothTip(t)`, `flakes` / `flakeAt(k, t)`, `events()`, `density`, `counts`, `fingerprint()`.

- Contours (35): silhouette, crown + ear tufts, facial disc halves, eye rings, beak arms, wing lines, toes, tail, branch
  edges and end caps, sprig stems and leaf sides.
- Feathers (157): breast scallops (circular arcs, rows top to bottom, alternating direction), wing quills (silhouette
  offset inward), cheek ruff, ear-tuft quills, tail feathers. Every hatch line keeps a clear centre-line distance of
  hw(contour) + hw(hatch) + 1 mm from every contour (a distance grid over the contour polylines).
- Tone by density (lit side = LEFT, toward the lamp): cross-hatch at -50 degrees, pitch 4.2 mm on the left wing
  (coverage 0.52), 6.3 mm on the left breast (0.35), 12.6 mm on the centre breast (0.17), none on the right; disc rays
  every 15 degrees on the left disc, every 30 degrees on the right.
- Eye stipple: 11 dots on a ring per eye (seeded jitter, literal 360/11 rotation) + a catchlight toward the lamp.
- Highlights: two bark rows along the branch and four leaf veins.
- The demo records `fingerprint()` and throws in Node or Chrome if they differ (`SCRATCH_RECORD=1` to re-record).

## Signature motion (demo)

1. Low over the board corner with the lit table beyond: the blade touches down at 0.3 s and one long white line (the
   owl's left side) opens at hand speed.
2. Close behind the blade (the follow target lags it, so the fresh groove trails across the frame): toes, tail, the
   right side; groove walls, shadow band and curls read. Then the speed ramps and the camera swings back to show the
   whole outline (seen sideways first: a reveal as it turns).
3. Feather scallops race across the breast row by row (the blade zigzags; up to ~3 strokes a frame at peak), then wing
   quills, ruff, tufts, tail. The wow lands at ~7.6 s.
4. From the lamp side: cross-hatching brightens the left wing and breast; rays brighten the facial discs; the eyes are
   stippled dot by dot.
5. The blade adds bark highlights and lifts away while the camera rises to a near top-down wide: the white owl glows
   out of the black board, which fills the frame (bloom eases up a little).

## Sound palette

Quiet room: a low dark `pad` (98 Hz, 420 Hz cutoff) + faint `rumble`. One `penScratch` per stroke, duration from the
stroke table (slow contours get a second, lower layer; fast hatching gets short bright scratches whose gain follows
stroke length); a soft `tick` per stipple dot (lower for catchlights); `whoosh` on approach and lift-off; a low warm
`marimba` (98 Hz, 0-7-12) with a short `pad` swell as the finished owl opens up. Every cue comes from `plan.events()`.

## Tuning knobs (spec.js / planner)

- `board`: size, layer thicknesses, `inkMottle`, `mottleFreq`, `inkEnv` (sheen at grazing angles).
- `groove`: clay / wall tones, `depth`, `floor`, `normalGain`, `rim` + `rimLift` + `rimRough` (the glinting lip),
  `shadowGain` + `shadowK` (lamp-side shadow band), `streak`, `lift`.
- `blade`: blade / collet / handle sizes, `elevation`, `headingL` / `headingR` / `headingBlend`, handle `wood`.
- `flake`: curl radius, width, turns, `under` colour. Planner `flake`: per-length density, life, fade, push, size.
- Lights: keep the lamp LOW (about 40 degrees) and to one side: the groove shadow band is depth / tan(elevation).
- Planner `LINE_DEFAULTS`: half widths per kind, `gap`, scallop size/pitch/row, quill offsets, cross-hatch regions and
  pitches, ray steps, dot ring; `PLAN_DEFAULTS`: windows, speed ramps (`from`, `to`, `over`, `hold`), gap fractions.
- `DESIGN_DEFAULTS`: the artwork (knot lists, eye, branch, sprigs). Keep tight corners out of single strokes (split them).

## Known limitations (hit while building)

- Beats 2 (end) and 3 are time-lapses: at peak ~3 strokes finish inside one frame and the blade jumps a few mm per frame.
- The relief is shading on a flat ribbon: no parallax inside a groove at grazing angles; where two grooves cross, the
  later groove's walls draw over the earlier floor.
- The blade floats (no hand). Its lean blends left/right with the smoothed tip x so it stays off the face in beat 4, but
  during the breast zigzag and the tail feathers it still crosses the owl's body for a moment.
- Curls shrink away about 1.7 s after they land and all are gone by 12.4 s (a real board keeps its dust until brushed).
- Line widths are set by the 640 px rule (>= 2.2 mm on a 0.2 m owl): bolder than typical fine scratchboard work.
- The lamp head is not in frame in the demo; the lamp reads through its warm light pool, the ink sheen and shadows.
- The final wide is dark by design (black board); the subject glows and fills the frame, the lit table only shows in
  beats 1-2.
- Ribbons limit their inner offset on tight bends; a sharp corner inside one stroke would still fold the ribbon, so the
  design splits corners into separate strokes (the beak is two arms).
