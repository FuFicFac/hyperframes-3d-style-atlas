# Zipper (`zipper`)

Two rows, one slider. A giant macro of a metal zipper lying on a bright pale-sage cutting mat (white grid, darker
major lines). Chunky polished brass teeth, each an extruded outline with a BUMP on its +x face and a HOLLOW on its -x
face (row B is the mirror image, so engaged teeth nest bump-in-hollow along the chain), clamped on the beaded edges of
two indigo plain-weave tapes (canvas weave + bump, ribbon meshes rewritten from t). A brass slider with a flared top
plate that hugs the converging jaws, side walls, a silver centre wedge, a lug and a hinged pull tab; a brass bottom
stop and two top stops. Warm key light with crisp shadows (4096 map), room environment for the metal, neutral tone
mapping, light bloom, shallow depth of field following the rig target. In the cutaway the slider shell (plate, walls,
lug, tab) fades to a pale ghost with light edge lines while the wedge stays solid.

Demo: `156-zipper` — "Two rows, one slider" (15 s, 5 beats: Two rows of tiny teeth / Each side sits a half step /
A slider wedges them shut / Hook over hook, they lock / Pull back and it lets go). Wow: beat 4 (9.0–12.0 s), the
ghosted slider: the wedge and the converging channel at work while teeth hop and seat one by one behind it.

Motion type: exact plan with closed-form tooth poses; the seat (hop + tilt) and all timing are art-directed. The
slider's throat position s(t) comes from eased keys. Every tooth pose is a closed form of d = x - s: row line
off(d) = M (1 - exp(-(d / lambda)^2)) ahead of the throat (0 behind it), yaw from its slope, and a compact-bump hop
and head-up tilt in the last stretch of the channel. Engaged iff d < ENGAGE: each crossing is integer-indexed and its
time is solved by bisection inside its monotone key segment (Node) for the clicks. Not modelled: tape stretch or
buckling (tapes bend in plane), tooth-to-tooth contact forces, the real nib/pocket geometry of a metal zipper (here
the bump/hollow is in the plane of the tape, and teeth pass over each other by the art-directed hop).

## Signature mechanic (`teeth.js`, Node-safe; `style.plan` / `style.motion`)

- `ZIP` geometry (N = 18 teeth per row, pitch 1, row B offset half a pitch; tooth outline numbers; tape; spread M 1.8,
  lambda 3.17; seat hop; ENGAGE; slider outline, wedge, lug, tab; stops).
- `off(d)`, `offSlope(d)`, `toothX(row, i)`, `toothPose(row, i, s)` → `{ x, z, y, yaw, tilt, d, engaged }`,
  `rowLine(row, x, s)`, `sliderHalf(d)`.
- `createPlan({ keys, tab, ghost, guides, extraEvents })` → `{ sAt, tabAt, ghostAt, guidesAt, events, teeth,
  engagedCount }`. Events: `run` (per moving key segment), `seat` / `peel` (one per tooth crossing, with row, index,
  speed), `flip` (pull tab crosses vertical), plus extras → SCORE via `kit/schedule.scoreFromEvents`.
- `fingerprint(plan)`: recorded in the demo and checked in Node and the page.

## Props (`style.props`)

| prop | what |
|---|---|
| `mat()` | pale sage cutting mat with a grid at tooth-pitch scale (painted once) |
| `zipper(plan)` | 2 woven tapes, 2 × N instanced teeth (per-instance seat glint), half-step guide dashes, bottom + top stops, slider (plate, walls, wedge, lug, hinged tab, ghost edges); `userData.update(t)` |
| `caption()` | overlay plate (bottom centre, fixed), one-line labels rolling up between beats, tiny zipper accent; `userData.show({ a, b, u })` |

`style.dof` = kit depthOfField (relative aperture, focus on the rig target).

## Sound palette

Warm pad bed (98 Hz, 850 Hz low-pass), a whir per slider run (rising closing, falling opening), one click per tooth
seated (row-panned, level follows slider speed), heavier clack + a pentatonic marimba note per tooth in the slow
cutaway, low ticks as teeth peel, a short whoosh + tick when the tab flips, whoosh + soft chime as the shell ghosts, a
thud + chime at the top stops. Measured, not listened to.

## Tuning knobs (spec.js)

`palette`, `materials` (brass roughness, slider, wedge), `weave` (threads, scale, colours, bump), `matTex`, `glint`,
`guides`, `ghost` (opacity, edge), `dof`, `post.bloom`, `caption`, `sound`; in teeth.js `ZIP.spread` (how wide the
open Y is), `ZIP.seat` (hop/tilt), tooth outline numbers; in the demo: slider keys, tab keys, ghost/guide windows.

## Good for / avoid for

- Good for: "two halves join", interlocking/handshake metaphors, sequential locking, merges, sewing/fashion/craft
  pieces, any "one tool closes a seam" explainer, warm macro product looks.
- Avoid for: coil (nylon) zippers or real nib/pocket close-ups, long zippers seen whole (each tooth is an instance
  but the tape ribbon cost and moiré grow with length), dark scenes (the brass needs a bright room).

## Known limitations

- Teeth stay at their rest x as the row line curves (no tape shortening); tapes bend in plane, never buckle.
- The hop that lets a bump pass its neighbour is art-directed; inside the channel teeth can graze each other briefly.
- The weave is a 5-threads-per-unit canvas pattern: at grazing angles in wide shots it can shimmer slightly.
- The pull tab is a rigid hinged plate (no droop); the slider has no bottom plate (never seen from below).
- The ghost shell is a transparent material: transparent sorting is per object, fine for this one shell.
- Never watched in motion by the author; audio measured, not heard.
