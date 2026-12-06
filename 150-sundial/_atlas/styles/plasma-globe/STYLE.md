# Plasma Globe (`plasma-globe`)

Lightning you can touch. A clear glass sphere on a flared glossy black base stands on a dark desk in a dim
violet-magenta room. Inside, violet-pink streamers with thin blue-white cores branch from a glowing core electrode to
the glass, each ending in a soft pink spot; forks come and go. Everything inside the sphere is drawn by the glass's own
fragment shader: per pixel, the ray's closest distance to each streamer polyline (analytic segment-to-segment distance,
minimum over the streamer, so joints never double up) gives a core + halo glow; the core electrode (ray-sphere) and
stem (ray-cylinder) hide what is behind them; a faint thin-gas haze builds with path length. The glass reads as a
sphere through a Fresnel reflection of a dim room with a softbox and a strip light, a cool rim, and a white-hot spot
under a touching probe. The globe lights the wall and desk with additive glows and a violet point light. Probes are a
chrome ball and shaft on a black insulated handle with a brass band; no hand.

Demo: `142-plasma-globe` — "Lightning you can touch" (15 s, 5 beats: A glass ball of thin gas / High voltage at the
core / Streamers wander the glass / Touch: they all find you / The easiest path wins). Wow: beat 4, from 9.15 s — the
probe touches and every streamer swings (staggered) into one braided arc that follows the probe as it slides.

Motion type: art-directed. Nothing is simulated — no field solve, no gas discharge physics. Streamer ends wander by
smooth sums of sines of t around seeded base directions; the paths wiggle by sums of sines of arc length and t; a
touch eases each end onto the contact point on table times (staggered) and tightens the wiggle into a twisted rope.
"The easiest path wins" is staged: with two probes touching, half the streamers go to each by index; when one probe
lifts off, its half jumps to the other. Real arcs pick the lowest-impedance path; this plan only shows the idea.

## Signature mechanic (`arcs.js`, Node-safe; `style.plan` / `style.motion`)

- `GLOBE` geometry (glass R 0.2 m, 4 mm wall, core 26 mm, stem 6.5 mm, centre 0.352 m above the desk; base 0.17 m),
  `NS` = 12 streamers × `NP` = 9 points, forks of `NF` = 4 points from point `FORK_AT`.
- `createPlan(cfg)` → `{ coreAt, hazeAt, probesAt, streamersAt, events, S }`. cfg: core switch time + a 1/30 s flicker
  table, haze levels, birth time per streamer, fork timing, wander/wiggle amplitudes, probes `{ id, axis, keys
  [[t, az, el]], enter, lift, exit }`, engagement ramp/stagger. `streamersAt(t)` returns flat Float32Arrays ready for
  the shader uniforms, plus contact strengths and probe poses.
- Split rule: `wA = gA (1 − gB·split)`, `wB = gB (1 − gA (1 − split))`, split = i mod 2; engagements `g` come from table
  times only, so no threshold on a computed value decides anything.
- `fingerprint(plan)` (event table + coarsely rounded samples) is recorded in the demo and checked in Node and the page.

## Props (`style.props`)

| prop | what |
|---|---|
| `room()` | dark violet wall, glossy desk, additive wall and desk glows; `userData.setGlow(level)` |
| `plasmaGlobe(plan)` | base + collar + foot ring, the shader glass sphere, violet point light, one probe per plan probe; `userData.update(t)` → `{ core, haze, contact, lit }` |
| `caption()` | overlay plate (bottom left, fixed), two-line labels rolling up between beats; `userData.show({ a, b, u })` |

## Sound palette

Low pad bed (55 Hz, 520 Hz low-pass), switch click + buzz burst when the core lights, a 120 Hz flickering plasma buzz
from then on, a tick + short buzz per streamer birth, fork ticks, a whoosh as each probe approaches, a clack + 240 Hz
zap at each touch (a chime on the hero touch), a sustained 180 Hz arc buzz while probe A holds the arc, a pop + zap at
the jump, a whoosh out and a soft sparkle chime as the streamers spread. Measured, not listened to.

## Tuning knobs (spec.js)

`globe.width` / `halo` (streamer core and halo widths, m), `coreLevel`, `haloLevel`, `tipLevel` / `tipSize`,
`forkLevel`, `electrode`, `electrodeGlow`, `haze`, `contact`, `softbox` / `strip` (reflections), `rimLevel`,
`post.bloom` (threshold 0.62: only the glows bloom), `room.glow` / `pool`, `caption`. In arcs.js cfg: `wander.amp`,
`wander.lean` (upward bias), `wiggle.amp` / `tight`, `engage` timings; rope radius and bundle dimming in `streamersAt`.

## Good for / avoid for

- Good for: electricity, "the path of least resistance", attraction/convergence (many options collapse onto one
  choice), networks finding a node, attention focusing, dark glowing hero shots, sci-fi/lab moods.
- Avoid for: precise physics claims (the arcs are art-directed), bright daylight scenes, many-object scenes (one
  hero sphere), anything needing what is behind the globe to show through (the interior is opaque dark gas).

## Known limitations

- A sphere in 16:9: even cropped top and bottom, the globe spans ~60 % of the frame width; the room glow fills the rest.
- The glass is not refractive: no view of the room through the sphere, no back-face reflections; the interior is a
  dark haze.
- Overlap of all 12 strands in the bundled arc is handled by dimming each strand; a much brighter arc blooms into a
  white smear (tested: halo/width growth with engagement washed it out).
- Streamer occlusion is only by the core and stem; streamers never occlude each other (additive glow).
- Never watched in motion by the author; audio measured, not heard.
