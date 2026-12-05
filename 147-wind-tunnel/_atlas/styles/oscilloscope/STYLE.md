# Oscilloscope (`oscilloscope`)

Two waves, one shape. A vintage bench instrument in XY mode: a cream enamel case with a pale warm-grey front panel
stands on a light maple workbench against a bright sage wall. The round green phosphor screen (graticule, centre-cross
ticks, a faint curved-glass reflection, darker rim) takes the left of the face; to its right two small strip windows
show the two source waves (Y on top, X below), three knurled bakelite knobs with aluminium skirts and printed scales
(X GAIN, PHASE, FREQ) turn on their own, and an amber pilot lamp and a toggle sit low on the panel. One beam with
afterglow: the screen's fragment shader re-draws the last part of the Lissajous curve every frame (no raster, no scan
lines, no pixels). The set is bright; only the screen is dark, and the trace glows over it.

Demo: `143-oscilloscope` — "Two waves, one shape" (15 s, 5 beats: A dot rides one wave / Add a second, sideways /
Same pitch: a circle / Double one: a figure 8 / Ratios draw the knots). Wow: beat 5, the 2:3 and 3:4 knots turning
slowly with the far side dimmed, as if they were solid wire.

Motion type: exact for the steady figures, art-directed for the transitions. While a ratio a:b and phase φ are held, the
beam is exactly (Ax·sin(a·u + φ), Ay·sin(b·u)) with u = 2π∫f0 dt (closed form), and the afterglow is that same curve
over the last Δ of u with an exponential fade. Not exact: changing ratio is an eased MIX of the old and new closed
figures (a real generator sweep would pass through non-integer ratios and look like a spinning blur); the trail is
evaluated with the CURRENT parameters (quasi-static, so the whole figure changes at once when a knob moves); the base
frequency is a few hertz so the beam is visible, where a real XY display runs at audio rates; the beat-5 depth shading
(far side of the cylinder the curve is wound on dimmed) is an illustration, not phosphor physics. No electron optics,
no persistence model beyond the fade.

## Signature mechanic (`xy.js`, Node-safe; `style.plan` / `style.motion`)

- `createPlan(cfg)` → `{ state(t), point(state, u), knobs(t), events, stages }`. cfg: `f0` (base frequency keys),
  `trail` (afterglow in cycles), `floor` (how much old trail stays lit), `depth` (far-side dimming), `ax` (X gain turn),
  `phase0` (the stage-0 phase knob turn), `stages` ([{ a, b, t0, t1, phi | drift + at }]).
- `openness(a, b, φ)`, `openPhase(a, b)`: a:b is degenerate (retraces into an open arc) when b·φ ≡ δ (mod π), δ = π/2 when
  a + b is odd else 0; most open halfway between. Knot stages drift through `openPhase` so they turn without going flat;
  the demo gates openness ≥ 0.5 at the moments the knots are on screen.
- `knobs(t)`: X GAIN follows Ax, PHASE follows φ (turn + drift), FREQ steps one detent per stage with a closed-form sprung click.
- `events` (power, gain, phase + 7 detent ticks, one click per ratio stage, one tone per stage) → SCORE via `scoreFromEvents`.
- `fingerprint(plan)` recorded in the demo and checked in Node and in the page.

## Props (`style.props`)

| prop | what |
|---|---|
| `room()` | sage wall + maple bench |
| `oscilloscope(plan)` | case (rounded box, side vents, handle, feet), printed panel (one CPU canvas), bezel + recess, phosphor screen shader, two strip shaders, three knobs, pilot lamp, toggle; `userData.update(t)` |
| `knob(K, materials)` | knurled knob (vertex-displaced ridges) with skirt and indicator; `userData.set(angle)` |
| `caption()` | overlay plate, bottom right, one line, rolls up between beats; `userData.show({ a, b, u })` |

## Sound palette

Pad bed (110 Hz, 700 Hz low-pass), a power blip, a whir as X GAIN turns, a soft servo + seven detent ticks on the phase
turn, clack + click on each FREQ detent (a chime on the first knot), and the two channel tones in the current ratio as a
pad: one 220 Hz tone, then unison, octave (1:2), fifth (2:3), fourth (3:4). Measured, not listened to.

## Tuning knobs (spec.js)

`beam.amp` (0.68 keeps Lissajous corners inside the glass), `beam.core` / `halo` (core ≥ 4 px on screen), `beam.level`
(HDR level; bloom threshold 3.0 keeps the lit cream out of the bloom), `beam.samples` (segments per frame),
`beam.stripSpan`, graticule levels, `scope` layout (screen, strips, knobs), `caption`, `sound`.

## Good for / avoid for

- Good for: signals, frequency and phase, musical intervals and ratios, "two inputs make one output", vintage lab and
  electronics moods, anything drawn by a single moving point.
- Avoid for: raster/terminal looks (use crt-retro), drawing arbitrary pictures (fourier-epicycles), precise claims about
  real instrument behaviour.

## Known limitations

- Ratio changes are mixes, so the brief in-between figures (0.4–0.5 s) are tangled and not physical.
- The strip windows show the mixed signal during a morph, which looks like a wobbly wave for a moment.
- Knots near 3:4 can only turn slowly while staying open; faster drift passes through flat (edge-on) states.
- The pilot lamp and toggle sit under the caption plate in the close shots.
- Never watched in motion by the author; audio measured, not heard.
