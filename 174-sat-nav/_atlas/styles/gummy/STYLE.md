# Gummy (`gummy`)

Squish and spring back. Translucent-looking jelly sweets in bright fruit colours (strawberry red, orange, lemon, lime,
blue, grape) in four simple original shapes (rounded five-point stars, fat rings, domes, two-tone worms; no bears, no
brands) on polished white marble with soft grey veins, in soft daylight. They are made in a mint silicone mould (a
frame with shaped through-holes). The sweets are opaque meshes with one custom jelly shader: a deep, more saturated
core where the jelly is thick, lighter saturated rims where it is thin, key light that scatters out of the far/lower
side, white-marble bounce underneath, a back-light transmission lobe weighted by an approximate thickness, and a key
highlight + window-softbox reflection that go from sharp (wet syrup) to broad (set sheen). Under each sweet a decal
shader draws a coloured soft shadow with a bright caustic, and a coloured spill on the marble when the sweet is back-lit.

Demo: `144-gummy` — "Squish and spring back" (15 s, 5 beats: Warm syrup fills the mould / Cool it and it sets / Pop
them out: they wobble / Light shines right through / Stretch, squash, spring). Wow: beat 4, the backlight sweep
(9.3–11.55 s; still at 10.4 s).

Motion type: art-directed springs. Squash and stretch is closed form, not simulated: every impact (a pocket finishing
filling, a landing, a poke, a neighbour's poke) adds A x (spring(tau) - spring(tau - w)) to a sweet's squash, using the
kit's damped-spring step (`kit/time.js spring`, the one `kit/choreo.js` uses), with per-shape stiffness/damping; the
x/z scale is 1/sqrt(y-scale) (volume kept) and a second, softer spring drives a shear of the top. Each response is
faded to exactly zero by 2.6 s after its impact, so nothing drifts. Pouring, the setting front, the demould drop
(constant toy gravity of 3 m/s², not 9.8), the backlight sweep and the poke order are hand-timed tables. "Wet to set"
is a roughness/highlight change, not a cooling model. The back-light glow is a shading trick (gaussian of the sweet's x
distance to the light x a view lobe x thinness), not light transport.

## Signature mechanic (`wobble.js`, Node-safe; `style.plan` / `style.motion`)

- `sweets()` — 12 sweets, 3 rows x 4 columns, 0.12 m apart; kind and colour cycle so neighbours differ. `HEIGHT`,
  `SPRING` (per kind), `MOULD`, `RING` (2.6 s settle).
- `createPlan(cfg)` → `fillAt, streamAt` (pour, snake order), `frontAt, setAt, hazeAt, puffsAt` (cold breath),
  `mouldAt, dropAt` (lift with the sweets stuck, release one by one, flip away), `backX, backLevel, keyLevel, litAt`
  (backlight + lights-down), `wobbleAt(i, t) → { sy, shx, shz }`, `stickAt(t) → { tip, touching }` (the stick tip rides
  the squashed surface during contact), `events` (pour, plip, breath, set, lift, land, flip, lighton, lit, stickIn, poke).
- `fingerprint(plan)` is recorded in the demo and checked in Node and the page.

## Props (`style.props`)

| prop | what |
|---|---|
| `set()` | procedural marble slab (fbm-warped double veins) + pale backsplash |
| `mould(plan)` | extruded mint silicone frame with shaped through-holes; `userData.update(t)` (lift, flip, hide) |
| `sweets(plan)` | 12 jelly meshes (matrix = translate · shear · yaw · scale), syrup streams, coloured shadow/caustic/spill decals; `userData.update(t, { backPos })` |
| `frost(plan)` | 30 soft ice-blue breath puffs (camera-facing) riding the setting front |
| `backlight(plan)` | warm glow orb + faint wall glow + a weak point light; `userData.update(t, camera)` → light position |
| `stick(plan)` | wooden lolly stick (stadium extrusion, birch wood texture) following `stickAt` |
| `caption()` | overlay pill plate, bottom centre, one line rolling up between beats; `userData.show({ a, b, u })` |
| `helpers.setLighting(t, plan)` | key/sky/fill/environment dim + bloom threshold/strength for the backlight beat |

Geometry exports: `STAR`, `RINGG`, `DOME`, `WORM`, `wormPath()`, `footprint(kind, margin)` (also cuts the mould holes).

## Sound palette

Warm major pad bed (196 Hz, low-pass 1.5 kHz); per pocket a gloopy `squish` + `bubble` as the stream hits and a small
`bubble` plip as it fills; a long whoosh in/out for the cold breath with a faint `sparkle` per column as it sets; a
suction `squish` as the mould lifts; per landing a `squish` + a pentatonic `marimba` "boing"; a whoosh as the mould
flips away; a click + `riser` as the backlight comes on and a rising `chime` per column as it passes; a whoosh as the
stick comes in, then per poke a wooden `click` + `squish` + `marimba`. All from `plan.events`. Measured, not listened to.

## Tuning knobs (spec.js)

`jelly.core / rim / inner / bounce` (body), `jelly.sigma / backGlow / backPow` (back-light), `jelly.wetSpec / setSpec /
window` (shine), `jelly.sheen`, `jelly.frost`, `shadow` (opacity, offset, caustic, litSpill), `backlight` (orb, point,
wallGlow, bloomThreshold, bloomStrength), `marble` (veins), `caption`, palette `sweets`. Planner: `SPRING`, impact
strengths in `createPlan` (`poke.A`, landing A), `back.dim`, `back.width`, timing tables.

## Good for / avoid for

- Good for: candy / food / toy explainers, anything soft and bouncy (elasticity, damping, resonance, "wave of
  wobbles"), translucency and colour-of-light demos, playful product shots of small objects, satisfying-loop content.
- Avoid for: true glass or liquids (the jelly is opaque; no refraction of what is behind), dark moody scenes, large
  crowds of objects (one draw + one decal per sweet), anything needing physically correct soft-body motion.

## Known limitations

- Opaque shading, not real transmission: you cannot see the marble veins through a sweet. Back-lit sweets brighten
  and partly desaturate under the neutral tone mapper (red goes pinkish at the peak).
- The beat-4 light is a soft orb + a lights-down; the glow reads clearly on thin parts (worms, rims) but the thick
  domes light more weakly. The backlight sweep is the wow but it is a moderate one, not a dramatic silhouette.
- The mould holes go right through (sweets set on the marble inside them); a real mould has a floor. The mould flips
  away about its middle, not with the sweets falling out of it upside down.
- The stick passes over neighbouring sweets between pokes on a fixed hover arc; it never collides because the arc
  clears the tallest top (checked against `topAt`), not because of a contact solve.
- Squash up to ~50 % on the hardest pokes is deliberately cartoony.
- Never watched in motion by the author; audio measured, not heard.
