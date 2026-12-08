# Newton's Cradle (`newtons-cradle`)

In one side, out the other. Five mirror-steel balls hang on fine dark twin threads (a V from two brass rails) in a
walnut-and-brass frame on a pale oak desk, against a warm plaster wall with two soft sun patches from a window. The
steel carries the look: it reflects a small procedural room (four-pane window with mullions, a tiny very bright sun
disk for glints, warm walls, a dark bookcase with coloured spines, a strip window behind the camera, a tan floor)
baked ONCE into a PMREM at load. A thin red pull thread winds a ball back onto a brass spool on the frame's end and
whips back when it lets go. In the slow-motion macro a cyan HDR band (shader-injected emission at world x = uPulseX,
plus a small additive halo; bloom does the rest) crosses the three balls that do not move.

Demo: `152-newtons-cradle` — "In one side, out the other" (15 s, 5 beats: Five steel balls at rest / Lift one and let
it go / The push runs down the row / Two in, so two fly out / Click, click, until still). Wow: beat 3, 6.95–8.0 s —
the middle three balls stay exactly still while the pulse runs through them, then the far ball leaves.

Motion type: exact closed form (idealised, small-angle) with an art-directed pulse and staging. Each ball is a
linearised pendulum (L = 0.44 m, g = 9.81, T = 1.331 s); one virtual pendulum per phase drives the n balls on each side
(textbook "n in, n out": the moving group stops dead at each impact, the far group leaves). Impacts are
integer-indexed closed-form times (T/4 + kT/2); a per-impact damping table (0.985 / 0.975) trims each half swing — a
stand-in for losses, not a measured coefficient. Not modelled: finite contact time, the small motion real middle balls
show, large-angle period error (~1.3 % at 26°), thread stretch. Slow motion is a monotone Hermite time warp
(Fritsch–Carlson checked) with a hold while the pulse crosses; the pulse's speed and look are art-directed (a real
one takes microseconds). The pull-thread lifts and the "catch" of the far ball at the top of its swing are staging.

## Signature mechanic (`swing.js`, Node-safe; `style.plan` / `style.motion`)

- `CRADLE` geometry (R 0.06, L 0.44, pivot rails at y 0.61, z ±0.2, posts x ±0.56, spools), `pivotX(i)`,
  `ballCentre(i, th)`, `eyelet(i, th)`. Pivots are exactly 2R apart: the row touches at rest, no gap, no overlap.
- `createPlan(cfg)` → `{ anglesAt, ballsAt, linesAt, pulseAt, phases, events, T }`. cfg: `lift` (first pull-back),
  `phases` ([{ n, tRel, sgn0, A0 | "carry", damp, warp, end }]), `hold` (neighbour drawn up to join the caught ball),
  `lines` (pull threads: on / hook / rel / retract), `pulse` ({ t, dur, fall }).
- `events`: wind, cast, release, impact (n, k, speed, side), slowImpact, pulseNote (one per still ball), depart →
  SCORE via `kit/schedule.scoreFromEvents`. An impact inside the warp must sit on a warp key (asserted).
- `fingerprint(plan)` is recorded in the demo and checked in Node and the page.

## Props (`style.props`)

| prop | what |
|---|---|
| `room()` | pale oak desk (woodTexture), warm plaster back wall with blurred sun-pane patches (painted once) |
| `cradle(plan)` | walnut base + brass inlay, brass posts / rails / finials / feet, spools on end crossbars, 5 steel balls with brass eyelets, 10 suspension threads, pull threads, pulse halo; `userData.update(t)` |
| `caption()` | overlay plate (bottom centre, fixed), one-line labels rolling up between beats; `userData.show({ a, b, u })` |

The environment PMREM is built inside `createStyle` (spec `env`) and set as `scene.environment`.

## Sound palette

Warm pad bed (110 Hz, 900 Hz low-pass), spool whir while a ball is drawn back, short whoosh as a pull thread is cast,
tick + pluck when it lets go, click + clack + a short high marimba ring at every impact (heavier for two balls), riser
+ low thud + slowed clack at the slow-motion impact, three rising marimba notes as the pulse crosses each still ball,
whoosh as the far ball departs and into the hero wide, soft chime. Measured, not listened to.

## Tuning knobs (spec.js)

`env` (window level, sun disk, shelf/books, intensity — what the steel reflects), `materials.steel` roughness,
`pulse` (colour, level, width, halo), `frame` (thread radius, walnut env level), `room.sun` panes, `post.bloom`,
`caption`; in the demo: release times, damping, warp keys, pulse duration.

## Good for / avoid for

- Good for: conservation of momentum/energy, cause-and-effect chains, "what goes in comes out", signal passing
  through a medium, rhythm/tempo pieces, calm desk-object product looks, chrome/steel reflections.
- Avoid for: precise collision physics (contact mechanics, dispersion, chaotic multi-ball behaviour), dark scenes
  (the steel needs a bright room), anything needing the balls to reflect each other (env map only).

## Known limitations

- Reflections come from a baked env map: balls do not reflect each other, the frame or the real desk geometry.
- The idealised model keeps the middle balls perfectly still and has no separation gaps after impacts.
- Pull threads are straight cylinders (no sag); the "catch" of the far ball at the top is staged.
- Close shots crop the twin threads at the top of frame; the V reads fully only in the hero wide.
- Never watched in motion by the author; audio measured, not heard.
