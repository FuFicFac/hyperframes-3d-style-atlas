# Lighthouse Lens (`lighthouse-lens`)

One flame, twenty miles. A brass-framed four-panel Fresnel flash lens round a small glowing mantle, inside a glazed
iron lantern room (green-painted bars, red floor, copper roof) on top of a red-and-white tower on rocks in the sea.
Each panel is a flat-backed bullseye lens whose front is cut into a central bullseye and seven prism rings; the glass
is a custom revolved mesh built from the planner's profile (a hard edge at every facet and riser), shaded with the
kit's fresnel glass, with an ink circle at each riser top and a glint circle at its foot so the steps read in a small
still. Light is drawn as glowing screen-space ribbons (exact pixel width, solid orange core plus additive halo,
fading along their length, drawn on by a light front). Day outside for the inside shots (bright blue sky and sea
through the glazing); dusk with haze for the outside shots, where each panel's beam is an additive haze cone whose
brightness is the length of the view ray inside the cone and whose spread is the planner's flame/focal-length angle.

Demo: `151-lighthouse-lens` — "One flame, twenty miles" (15 s, 5 beats: One lamp, light everywhere / Rings of glass,
like steps / Each ring levels the light / It all leaves as one beam / Seen from miles out at sea). Wow: beat 3, the
cutaway — the fan of rays crossing the section snaps level ring by ring from the bullseye outward (6.8–8.1 s).

Motion type: analytical rays inside an art-directed time plan. The facet angles are the closed form
tan(phi) = n sin(beta) / (n cos(beta) - 1), sin(beta) = sin(theta) / n (n = 1.52, f = 0.6 m), marched into the
profile T(r) with the entry height of each ray solved by fixed-point iteration; the drawn rays are then traced exactly
through that profile (flat back, inside, facet, exit) and leave within 0.042 deg of level (measured, gated at 0.1 deg).
The 3D bundles are the same section rays turned about each panel axis (the panel is rotationally symmetric). The beam
spread is atan(flame half-size / f) = 1.91 deg. What is NOT physical: the snap itself (each exit ray is interpolated
from the unbent straight-through direction to its traced direction, as a teaching device), the lens lowering, the
turntable's rising rate, the panel glow (a uniform inner glow, not a refracted image of the mantle), the haze model
(chord x 1/sin, exponential fall-off; no shadows or multiple scattering), and the flare (it fires when a beam's
azimuth passes the camera's bearing, ignoring the camera sitting 20 m below the beam). There are no catadioptric
(reflecting) prism rings above and below the panels, so steep rays end on the brass frame.

## Signature mechanic (`rings.js`, Node-safe; `style.plan` / `style.motion`)

- `LENS` (n, f, R, bullseye radius, ring count, Tb, panel size, flame, panels), `PROFILE` (rings with marched
  [r, T] samples), `traceSection(theta)` → entry, exit, inside and exit angles, `sectionRays({ seed, perRing, spill })`
  (one seeded ray through the middle of each ring on both sides + spill rays that miss the disc), `fanRays` (bare-lamp
  directions), `ray3D(tr, A, psi, far)`, `beamHalfAngle()`.
- `createPlan(cfg)` → `lampAt` (ignition stutter from an integer table), `dropAt` (lens lowering + settle),
  `fanAt`, `front3At`, `sectionAt`, `sectionFrontAt`, `snapAt(ring, t)`, `ringFlashAt`, `duskAt`, `rotAt` (turntable
  with a rising rate, phase solved so a beam crosses a given bearing at a given time), `panelAngle(k, t)`, `events`.
- `fingerprint(plan)` (recorded in the demo, recomputed in the page), `maxExitError(plan)` (build gate).

## Props (`style.props`)

| prop | what |
|---|---|
| `skyDome()` | gradient sky sphere, day ↔ dusk (`uniforms.uDusk`) |
| `sea()` | sea plane: analytic ripples from t, fresnel sky tint, horizon haze, day ↔ dusk |
| `tower()` | banded tower, rocks, gallery + railing, octagonal lantern (parapet, glazing bars, faint glass, copper roof, ball) |
| `lens()` | turntable column, burner + mantle + glow + lamp light; four revolved panels with brass frames, ink/glint ring circles, half-panels + per-ring section faces + section outline for the cutaway; crown and base in z-halves; suspension rod; four haze beam cones. `userData.update({ lamp, drop, rot, section, flash[], glow, beam, lampLight, dusk })` |
| `rays(opts)` | glowing ribbon mesh (instanced segments); `setPolys([{ pts, k, s0 }])`, `set({ front, level, fade })` |
| `flare()` | camera-facing glow disc + streak; `userData.set(level)` |
| `caption()` | overlay plate (bottom-left, fixed), two-line labels rolling up between beats |

`helpers.setDusk(d, { sky, sea })` sets lights, environment, fog, bloom and the sky/sea uniforms for day (0) or dusk (1)
and returns the lamp-light level.

## Sound palette

Pad bed (110 Hz, 900 Hz low-pass), ignition click + gas whoosh + quiet 60 Hz hum, flicker ticks, a sparkle as the
fan shoots out, servo whir while the lens lowers, thud + clack as it seats, soft chime as the bundles leave, whoosh
into the cutaway, one marimba note per ring as its ray levels (a rising scale), a chime when the last ring is level,
a dusk whoosh and sea rumble, a long whoosh as the beam sweeps, riser into the flare and a bright chime on it.
Measured, not listened to.

## Tuning knobs (spec.js)

`lensLook` (glow, backGlow, ink/glint widths and levels, sectionAlpha, flash), `glassLook` (env, specular, alpha),
`lampLook` (mantle core, glow, dusk glow size), `rays` (width, fades, levels, coreAlpha, halo), `beam` (density,
decay, length, softness), `flare`, `daylight` (light levels, haze, bloom per time of day), `tower` (sizes, bands),
`caption`. Lens geometry and optics live in `rings.js` `LENS`.

## Good for / avoid for

- Good for: optics and refraction explainers (lenses, collimation, focusing), "many small parts doing one job",
  signals and range, maritime and coastal stories, dusk hero shots with sweeping beams.
- Avoid for: true imaging or caustics (no refraction of the scene through the glass), close-ups of the mantle
  (it is a small glowing cylinder), daylight beams (the haze beams only exist at dusk).

## Known limitations

- The glass is a fresnel shell: it does not refract what is behind it, so the lens looks like clear stepped glass,
  not a magnifier. The panel glow is uniform, not a refracted image of the flame.
- Seen nearly end-on (beat 4), the haze cone fades into the distance with a rounded tip.
- The inside shots need a wide lens (46–56 deg) because the lantern room is only 3.2 m across.
- The cutaway removes the camera-side panel and half of two panels and the crown; the brass frame is shown only as
  section rectangles there.
- Never watched in motion by the author; audio measured, not heard.
