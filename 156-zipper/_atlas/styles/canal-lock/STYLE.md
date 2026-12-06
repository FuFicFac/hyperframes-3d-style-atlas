# Canal Lock (`canal-lock`)

A staircase for boats. A sunny tilt-shift miniature canal lock in a green hillside: a brick chamber (world-scaled
running-bond bricks, light mortar, bump relief) with sandstone coping that follows the hill, black timber mitre gates
with white balance beams tipped in black, a paddle gear on each upper leaf, a red narrowboat with a black hull, cream
strake and lining, brass portholes, chimney and roof pots. Teal-green water (MeshPhysical with injected ripples,
foam and churn, reflecting a procedural blue-sky PMREM) is drawn as three planes, each clipped in the shader to the
closed mitre lines, so a pound can never show through a gate. Paddle jets are free-fall ribbon shaders; leaks at the
closed mitres always run downhill. A brick lock cottage, low-poly trees and hedgerows, a towpath and a far hill
finish the set; neutral tone mapping, light tilt-shift aimed at the boat.

Demo: `153-canal-lock` — "A staircase for boats" (15 s, 5 beats: A boat meets a hill / In, and the gates shut /
Water in, the boat rises / Level: the top gate opens / One step up, no engine). Wow: beat 3, the boat rising past
the brick courses and the gauge board while the jets arc and then drown into a boil (6.0–9.0 s).

Motion type: exact level plan, art-directed staging. The chamber level is a closed form of Torricelli's orifice
law, d√h/dt = −(k/2)·a(t), with the paddle opening a(t) piecewise linear (exact trapezoid integral); k is chosen so
the level meets the upper pound exactly at `fillEnd`. Note: the storyboard said "rate proportional to head"; I used
rate ∝ √head (a free orifice), which finishes in finite time instead of creeping up forever. Paddle jets follow true
free-fall parabolas with exit speed √(2g·head over the hole) until the surface drowns the hole; leak strength ∝
√(head across the gate). Everything else is art-directed: boat x on a monotone cubic through keyed positions, eased
gate swings, a small surge/bob/roll scaled by the flow, foam and ripple shading. Toy scale (1.2 m rise, 4 m boat,
6.8 m chamber), real locks take minutes, the demo fills in under 3 s.

## Signature mechanic (`levels.js`, Node-safe; `style.plan` / `style.motion`)

- `LOCK` geometry (channel half-width 0.8, gate lines x = ±3.4, levels 0 / 1.2, banks 0.35 / 1.55, mitre 0.27,
  paddle holes at y 0.75, brick course 0.12), `bankTop(x)` (the hill), `gateLineX(gx, z)`.
- `createPlan(cfg)` → `{ boat(t), boatX, level, head, flow, paddleAt, lowerGate, upperGate, jets(t), leaks(t),
  levels(t), courses, events, STEPS, fillStart, fillEnd }`. cfg: boat keys, gate keys (closedness 0..1 with ease),
  paddle keys, fillEnd.
- `courses`: the times the rising surface passes each brick course (bisection on the closed form) — one marimba note
  each in the SCORE. `STEPS`: the step table (boat x, gates, paddle, chamber level at each key moment).
- `fingerprint(plan)` is recorded in the demo and checked in Node and the page.

## Props (`style.props`)

| prop | what |
|---|---|
| `canalLock(plan)` | the whole set (walls, coping, terrain, furniture, gates, water, jets, boat, cottage, trees, hedges); `userData.update(t)` → boat pose |
| `gatePair(gx, bottom, { paddles })` | two mitre leaves on hinge pivots with beams, handrails, optional paddle gear; `userData.set(closed, paddle)` |
| `water()` | lower / chamber / upper planes, mitre-clipped; `userData.update(t, plan)` |
| `jets()` | two paddle jets + two mitre leaks (free-fall ribbons); `userData.update(t, plan)` |
| `narrowboat()` | the boat; `userData.set(pose)` |
| `cottage(at)`, `trees()` | scenery |
| `caption()` | overlay plate (top-right, fixed), one line, cross-fading; `userData.show({ a, b, u })` |

## Sound palette

Pastoral pad bed (G, low-pass 1300 Hz), low water rumble bed, whoosh as the boat glides in and out, servo creak for
each gate swing, thud + clack as the lower mitres meet, an 8-tick paddle ratchet, four rumbles whose gain follows
the flow, seeded bubbles while it churns, one rising marimba note per brick course drowned, a chime at level, a
soft thud as the upper gates open, a rising marimba arpeggio into the hero. Measured, not listened to.

## Tuning knobs (spec.js)

`bricks` (length, mortar, bump), `water` (colour, deep, roughness, envLevel, ripple amp, churn amp/radius),
`jets` (colour, level, widths), `gauge` (x, width), `terrain` (hill height/extent, bumps), `trees.count`,
`caption`, `sound` gains, palette. Geometry lives in `levels.LOCK`.

## Good for / avoid for

- Good for: levels and equalisation, "one step at a time" stories, staged processes with gates (pipelines, queues,
  airlocks, handshakes), engineering heritage, calm pastoral explainers.
- Avoid for: night or storm moods, fast action, anything needing real fluid dynamics (no wakes, no splashes on the
  boat), top-down maps (the step only reads side-on or three-quarter).

## Known limitations

- The near chamber wall hides the low water from most viewpoints; the wow shot looks down at ~45°, so the near
  coping fills the bottom third of that frame.
- Water is opaque (no refraction, nothing visible below the surface); the boat makes no wake.
- Foam is a soft shader blob, not spray; the jets are flat ribbons that read best from the side.
- Fast swoop (0.45 s) into the wow shot at 5.95 s.
- Never watched in motion by the author; audio measured, not heard.
