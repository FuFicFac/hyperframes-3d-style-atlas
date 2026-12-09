# Hourglass (`hourglass`)

Time you can pour. A turned-walnut hourglass (two beaded discs, three turned spindles) with clear glass bulbs and warm
golden sand stands on a pale oak shelf against a sunlit cream-sage plaster wall; a low warm sun from the front left
throws the frame's shadow onto the wall. The sand is real geometry, rebuilt from the planner every frame: the top
bulb's sand is a lathe whose profile carries a flat level and a funnel-shaped pit over the neck, the bottom bulb's
sand is a lathe cone at the angle of repose, a short plug of sand sits in the neck, and the stream is a thin solid
thread plus up to 340 instanced icosahedron grains. The sand shader adds object-space packed-grain shading (Worley
cells: a bead with a dark gap and its own tint per grain), faded out where a grain is under ~2 px so wide shots do
not shimmer. Glass is the kit's fresnel shell, kept thin (alpha 0.035 face / 0.24 rim) so the sand stays crisp.

Demo: `155-hourglass` — "Time you can pour" (15 s, 5 beats: Flip it: time starts now / A thin stream, steady pace /
A pit above, a hill below / The hill slips as it grows / The last grain: time is up). Wow: the slow-motion macro on
the neck (3.6–5.0 s), individual grains readable in the stream with the packed grains of the funnel above.

Motion type: analytical (closed forms + small precomputed tables), art-directed where noted. Mass flow is constant in a
planned sim clock (tau = integral of a rate curve: 1 = real time, 0.3 in the macro, ~9 in the time-lapse), so the
drained fraction is f = tau / T and top loss = bottom gain at every frame (checked: top + bottom = V0 at five times,
sand in flight ignored). The top level + pit and the bottom cone come from that volume by bisection on exact slice
integrals of the glass profile (tabulated over f). Grains fall ballistically in sim time from seeded offsets and
vanish where they meet the cone. Art-directed: the pit's shape and growth (depth and radius are knobs, not granular
physics), the flip (eased turn + lift + damped settle; the packed sand rides along as the mirror image of a finished
cone, then morphs to the neck end in 0.3 s), the thinning of the last grains, the avalanches (seeded times and
directions; a steep-fronted tongue, a scar, a darker track and 26 tumbling beads — no granular simulation), and the
rolling grains after the run. Grains are ~2x real sand size so they read at 1080p.

## Signature mechanic (`pour.js`, Node-safe; `style.plan` / `style.motion`)

- `GLASS` (bulb Hb 0.112 m from the neck, widest 0.072 m, neck bore 3.2 mm, 2.2 mm wall, discs r 0.1 m, posts),
  `rOuter(s)` / `rInner(s)` (cosine-ramped funnel then a superellipse shoulder, mirrored about the neck), `HALF`,
  `glassProfile(n)`, `volUpper(L, D, rc)`, `volLower(sa)`.
- `createPlan(cfg)` → `{ tau, rateAt, fAt, upperAt, apexS, flipAt, slumpAt, upperProfile, lowerProfile, grainsAt,
  streamAt, slidesAt, rollersAt, volumes, events }`. cfg: `fill`, `flip`, `slump`, `rate` keys, `tEnd`, `stream`
  (n grains / sim s, v0, spread, lateral speed, thinning), `pit` (depth, grow, frac, radius), `avalanches`, `rollers`.
- `events`: lift, turn, land, slump, hiss (one per 0.75 s of stream, carrying the rate), slide, roll, last + extras →
  SCORE via `kit/schedule.scoreFromEvents`. Event times are planned constants or smoothstep arithmetic on the rate keys.
- `fingerprint(plan)` is recorded in the demo and checked in Node and in the page (a mismatch throws in both).

## Props (`style.props`)

| prop | what |
|---|---|
| `room()` | plaster wall (soft wash texture), additive sun patch, oak shelf |
| `hourglass(plan)` | discs, spindles, fresnel glass, sand lathes (top + bottom), neck plug, thread, instanced grains; `userData.update(t)` → `{ angle, lift, f }` |
| `caption()` | overlay plate (bottom-left, fixed), two-line labels rolling up between beats, small hourglass icon; `userData.show({ a, b, u })` |

## Sound palette

Pad bed (110 Hz, low-pass 800 Hz), click as it lifts, whoosh for the turn, wood thud + clack on landing, a rustle for
the slump, an overlapping sand hiss (rustle, density .95) every 0.75 s of stream, brighter and louder with the rate,
seeded grain ticks in the slow-motion macro, a low rustle per avalanche, small tick runs for the rolling grains, a
tick and a soft chime when the top runs dry, soft whooshes on camera moves. Measured, not listened to.

## Tuning knobs (spec.js)

`glass` (alphaFace, alphaRim, fresnelPower, rim, envIntensity), `sandLook` (cell = grain size of the shading,
speckle, grainFade, pitShade, streak, slideGrains, grainR, thread, seg), `room` (shelf, sun patch), lights (the sun's
height decides whether the pit gets a shadow side: below the top disc's shadow line), `caption`, `sound`.
Geometry is in `pour.js GLASS`; timing (fill, rate keys, pit, avalanches) is in the demo's plan config.

## Good for / avoid for

- Good for: time, deadlines, countdowns, rates and flows, "a little at a time adds up", conservation (what leaves here
  arrives there), granular material, cosy desk / study / library still lifes, time-lapse explainers.
- Avoid for: precise granular physics claims, liquids (the sand is not a fluid), dark or moody scenes (the look relies
  on sunlight), very wide compositions (the subject is taller than wide).

## Known limitations

- The pit can only be read from a moderate elevation (~24°) with the level well below the top disc: wide discs hide
  the top surface from higher angles. The demo uses fill 0.42 for that reason; with a fuller glass the pit is hidden.
- Taller than wide: the hero fills ~55 % of the frame width; the flip shots ~30 %. The caption takes the lower left.
- Glass is a shell with no refraction: the sand and the back spindle are seen undistorted through it. The back
  spindle sits behind the neck by design (dark backdrop for the stream).
- The slump after the flip is a 0.3 s profile morph, not a granular collapse. Avalanches are small and read best in
  motion; in a still they show as a tongue of beads with a darker track.
- Grains land on the cone apex and vanish (no splash, no bouncing); the cone apex itself is smooth.
- Never watched in motion by the author; audio measured, not heard.
