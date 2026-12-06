# Wind Tunnel (`wind-tunnel`)

Shape decides the drag. A white wind-tunnel test section on a white plinth, a slate-blue back panel and a glass side
with a faint sheen. Thin white smoke lines stream from a rake on the left and bend round a glossy signal-orange model
on a steel sting; bright dashes ride each line at the local air speed (slow at the nose, quick over the shoulders).
Behind bluff shapes the inner lines peel off at the shoulders and curl into a churning, hazy wake of shed vortices;
behind the teardrop the lines close up again. A half-round drag gauge with a green-to-red band and no numbers sits on
the frame. Sections stack (shared slabs) for side-by-side comparison.

Demo: `147-wind-tunnel` — "Shape decides the drag" (15 s, 5 beats: Smoke shows how air moves / A flat face: churning
wake / A ball: better, not clean / A teardrop: air closes up / Smooth flow, less drag). Wow: 9.2–10.3 s, the wake
collapses as the teardrop's tail grows and the needle drops.

Motion type: analytical streamlines + art-directed wake. NOT CFD. The smoke lines are streamlines of closed-form 2D
potential flow in the smoke plane: a cylinder (uniform flow + doublet) radially warped onto a superellipse for the
brick and ball, and a genuine source-sink (Rankine-type) body for the teardrop, whose outline IS the psi = 0 contour of
the same function (model and lines agree). Lines are solved per column by bisection; dashes use the travel time
integral ds/|u|. Potential flow has no wake, so the wake is art-directed: inner lines are held at shoulder height
(separation) and curled by a rotation warp round alternating vortices at planned positions (birth every 0.5 s,
convected at 0.62 U); the haze is a shader drawn from the same vortex list. Drag values are planned per shape
(brick 0.93, ball 0.52, teardrop 0.10) plus a flutter at the shedding period. The flow is 2D in the smoke plane even
though the models are 3D; the brick's flow is a warped cylinder, not a real bluff-body solution.

## Signature mechanic (`flow.js`, Node-safe; `style.plan` / `style.motion`)

- Constants: `TUNNEL` (section geometry, rake/end x), `LINES` (22 lines, 46 mm apart), `FLOW` (U, cylinder a, dash
  spacing, 300 columns), `BRICK`, `BALL`, `TEAR` (source/sink design), `WAKE` (period, speed, per-shape wake shape).
- `XG` (column grid, dense near the body and through the wake), `Y0`, `TEAR_SRC`, `TEAR_NOSE/TAIL`, `TEAR_PROFILE`,
  `TEAR_LINES` (teardrop streamlines traced once at load), `bodyPoint(s, phi, k1, k2)` (morphing model surface).
- `createPlan({ tunnels })` → `{ stateAt, linesAt, vorticesAt, dragAt, wakeParams, events }`. A tunnel is either
  `fixed: { k1, k2 }` or timed: `riseFrom`, `rise`, `wakeOn`, `morph1` (brick→ball), `morph2` (ball→teardrop), `wakeOff`.
- `events` (rise, lock, churn, morph, settle, flap per top-side vortex, closed + extras) → SCORE via
  `kit/schedule.scoreFromEvents`. `fingerprint(plan)` is recorded in the demo and checked in Node and the page.

## Props (`style.props`)

| prop | what |
|---|---|
| `tunnel(plan, id, { y, floor })` | slabs, back panel, glass, rails/posts, smoke rake, smoke ribbons, wake haze, morphing model, sting, gauge; `userData.update(t, smokeWidth, dashBase)` |
| `plinth()` | white base under the stack (the caption sits over it) |
| `gauge()` | half-round drag gauge, `userData.set(0..1)` |
| `caption()` | overlay plate bottom-left (fixed), one line, rolls up between beats; `userData.show({ a, b, u })` |

## Sound palette

Pad bed (110 Hz, 700 Hz low-pass), 60 Hz fan hum + switch click + a slow whoosh spin-up, servo while the model rises,
clack as it locks, low rumble while the wake churns, a soft tick per shed vortex, whirs during the morphs, a chime as
the teardrop's wake closes, whoosh + chime into the stacked wide. Measured, not listened to.

## Tuning knobs

`smoke.widthPx / level / base / duty / wakeLevel`, `gauge` (x, base, r), `caption`, `WAKE` (period, speed, hs, spread,
sigma, gamma per shape), `TEAR` (scale, source strength, sink spread → fineness), `BRICK` (half sizes, exponent),
`LINES.gap`, `FLOW.dash`.

## Good for / avoid for

- Good for: drag / streamlining / aerodynamics explainers, "shape matters" comparisons, before/after A/B stacks,
  flow round any obstacle, calm technical-lab moods.
- Avoid for: quantitative aerodynamics (no real drag coefficients, no Reynolds number, no 3D flow), heat or density
  imaging (that is `schlieren`), lift on wings (no circulation is modelled).

## Known limitations

- Streamlines are 2D potential flow in one plane; the 3D models only match that plane's outline.
- The brick's flow is a warped cylinder: lines hug its faces but the front pile-up is milder than a real flat plate.
- Mid-morph (ball → teardrop) lines and model are blended separately, so lines can graze the body for a few frames.
- In the stacked wide the lines are ~11 px apart and drawn at 4.5 px; vortex curls far downstream are sampled on the
  column grid and look slightly angular. The main gauge's foot sits just above the caption plate in the wide.
- Never watched in motion by the author; audio measured, not heard.
