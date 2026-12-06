# Sky Lanterns (`sky-lanterns`, style 141)

**Look.** Dusk by a still lake: a deep blue sky falling through violet and pink to an orange horizon behind low violet
hills, a wooden jetty, and plain cream paper sky lanterns (a paper bag on a wire ring with cross wires, a small fuel
cell and a flame). The paper glows from inside, bright near the flame and warmer orange higher up; the lake is a dark,
gently rippled tint over a mirror world, so every lantern and the sky are reflected. Dark-by-design (the brief allows it
for 141): the sky stays mid-bright and the lanterns glow and fill the frame. Plain lanterns: no script, symbols or motifs.

Motion type: art-directed. Nothing is simulated. The flame catches on a planned stutter table and flickers as a sum of
sines; inflate and warmth are polynomial curves; lift-off is the first time a planned buoyancy, inflate x (b0 + b1 x
warmth), passes a fixed weight (found by bisection, so it is exact and identical in Node and Chrome) — the numbers are
chosen for timing, not derived from air density or lantern mass. The ascent is constant acceleration up to a terminal
climb rate; the drift is the exact time integral of an analytic wind w(y) = w0 + w1 y along one direction, plus a small
seeded sway. Crowd climb rates (1.6–5.4 m/s) are faster than real lanterns so the sky fills in three seconds. The
warm-air streaks are closed-form curl paths (plume up the axis, out under the dome, down the walls), not a flow solve.

**Good for.** Buoyancy / "warm air rises" explainers, release-and-scale reveals (one becomes hundreds), festivals,
wishes, calm wonder beats, anything that wants a warm crowd of lights over reflective water at dusk.
**Avoid for.** Daylight; exact physics (no real buoyancy, drag or combustion model); decorated or branded lanterns
(the style is deliberately plain); close-ups of the flame (it is a small additive teardrop).

## Files
- `spec.js` — STYLE_SPEC: palette, lights, post, sky / lake / hills / jetty / stand, the lantern's shading knobs (glow,
  falloff, transmission, seams, wrinkle depth, cutaway direction and size, warm-air streaks), crowd glow and halos,
  arrows, caption, sound levels.
- `lift.js` — **the planner** (Node-safe, seeded, no THREE): `LANTERN` (geometry numbers), `profile(n)` (the taut bag's
  lathe profile), `rise` / `riseInt` / `drift` (closed-form ascent and wind drift), `createPlan(cfg)` → `flameAt`,
  `inflateAt`, `warmAt`, `buoyAt`, `liftT`, `tugAt`, `heroAt`, `cutAt`, `arrowsAt`, `crowd` (seeded launch sites, times,
  climb rates, sizes; optional `avoid` band), `crowdAt` (`show` = reveal swell, `lit` = launch glow), `events` (sound cues); `fingerprint(plan)` for the Node/page check.
- `style.js` — props (below). Shaders: mirror-symmetric dusk sky with a sunset glow, stars, water tint with ripples,
  paper (dusk light outside, the flame's light through it, inside face lit directly, discard-cut window with a lit
  edge), flame, halos, warm-air points, instanced crowd paper and billboard halos.

## Props
| prop | what |
|---|---|
| `sky()` | dome (abs(y) gradient so the lake shows the same sky) + faint stars |
| `lakeWorld()` | water plane (semi-transparent rippled tint), flat land outside the lake ellipse, jagged hills + their mirror; `update(t)` |
| `jetty()` | instanced planks with colour jitter, stringers, posts, the lantern's three-leg wire stand |
| `lantern(plan)` | hero lantern: CPU-deformed lathe bag (slack pleats → taut dome from `inflateAt`), wire ring, cross wires, fuel cell, flame, flame + bag halos, warm-air points, point light; `update(t, camera)` |
| `crowd(plan)` | `plan.crowd.length` instanced lanterns + additive billboard halos and a mirror copy sharing the instance matrices; `update(t)` |
| `arrows()` | outlined billboard arrows: two warm ones rising inside, two cool ones sinking each side; `update(t, level, ringPos, height, camera)` |
| `caption()` | overlay plate (exact colours), lantern icon, two-line labels rolling between beats (lava-lamp pattern) |
| `mirrorOf(obj)` | y-flipped clone about the water (shares geometry/materials, drops lights) — the demo copies the hero's transforms onto its mirror every frame |

## Signature motion
Flame catches → slack bag fills and warms (cutaway shows warm air curling up inside) → arrows: warm up inside, cool
down outside, the lantern tugs → lift-off when buoyancy passes the weight, rise and drift out over the water → hundreds
of lanterns rise from the shores and the lake on the same wind, all mirrored.

## Sound palette
Warm pad bed (root 110 Hz, brightness 760 Hz); ignition click + short whoosh; seeded flame-crackle ticks; low rumble
while it burns; paper rustles as the bag fills; soft whoosh as the cutaway opens; a blip for the arrows; paper folds at
each tug; riser into lift-off + whoosh out; a plucked fifth when the crowd starts; soft whooshes for nearby launches;
chime for the reveal. Every cue time comes from `plan.events`.

## Tuning knobs
`lantern.glow / glowCold / falloff / transmit` (how hot the paper looks), `lantern.cutDir / cutHalf` (cutaway placement:
face it toward the camera's bearing), `lantern.wrinkle` + `LANTERN.slackH` (how collapsed the slack bag is),
`lantern.air` (streak count, trail, size, level), `crowd.glow / halo / haloSize / mirrorLevel`, `lake.alpha / ripple`
(how strong the reflections are), `sky.sunAz / sunGlow`, the plan's `buoy`, `ascent`, `wind`, `crowd.groups`.

## Known limitations (seen in the demo stills)
- The slack bag reads as a lumpy paper cushion rather than a crumpled lantern; the top puckers.
- Under neutral tone mapping the lit paper goes peach-white rather than deep gold; bloom softens its edges.
- The warm-air streaks are chains of soft dots, not continuous ribbons.
- Crowd lanterns are hidden until a staggered reveal (`crowd.reveal`, 12.0–12.85 s in the demo, rippling out from the near
  shore) and then swell in over 0.9 s (scale + glow); some swell in already aloft, and mid-swell ones look dim brown for a moment.
- Reflections are a plain y-mirror under a tint: no blur or ripple distortion of the reflected lanterns.
- The crowd climbs faster than real lanterns (art-directed), and the hero's tugs are small (1–3 cm hops).
