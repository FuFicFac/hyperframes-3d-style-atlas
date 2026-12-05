# Aurora (`aurora`, style 128)

**Look.** A moonlit snowy tundra at night: deep blue sky with stars, a small red cabin with lit windows and chimney smoke,
low-poly spruces with snow on every tier, a far snowy ridge and a frozen lake of black glossy ice that mirrors everything.
Curtains of green light with violet-red tops ignite and ripple across the sky; the snow and the ice rim turn green under
them; looking straight up, the rays converge into a corona. A second, bright "diagram" world explains it: a huge glowing
sun throws a stream of gold particles at a small Earth; dipole field lines draw on and steer the particles (now green)
down to glowing crowns round both poles. Dark by design on the tundra, but the subject glows and fills the frame; the
snow stays readable.

Motion type: art-directed. The curtains are not simulated: their folds are a sum of four travelling sines along arc
length, the rays a sum of three sines, ignition a scripted sweep. The field lines are exact dipole lines
(r = L R sin^2 theta) and the particles' last leg follows them exactly, but the path that gets them there (a straight
stream, then a blended swirl round Earth onto a field line) is art-directed, not a particle-in-field integration.
Green-low / red-high follows the real emission-by-altitude idea qualitatively; heights and colours are not to scale.

**Good for.** Night skies, wonder/awe beats, "how nature works" explainers (sun -> field -> sky), calm openers, any
"invisible process made visible" story; reflections in still water.
**Avoid for.** Daylight scenes; anything needing exact physics (no magnetosphere model, no real particle energies);
small screens where the fine rays mush (keep curtains large in frame).

## Files
- `spec.js` — STYLE_SPEC (palette, lights, post, sky/terrain/lake/cabin/spruce/ridge knobs, curtain colours/levels,
  diagram numbers, caption).
- `curtain.js` — **the planner** (Node-safe, seeded): `planCurtains` (arc-length-resampled Catmull-Rom sky curves,
  altitude/height per sample, four folds, ignition window), `igniteAt`, `spiralCtrl`, `fieldLines`, `dipolePoint`,
  `footColatitude`, `planParticles` (one precomputed polyline per particle), `positionAt` (pure lookup at t),
  `fingerprint`. The demo's `scene.config.js` imports it for camera keys and cue times.
- `style.js` — props (below). Shaders: sky (mirror-symmetric gradient + horizon glow), stars, curtain (vertex folds,
  fragment rays + colour by height + ignition sweep), lake (ice + opaque snow rim over the terrain's hole), particles,
  sun (animated granulation), halo/atmosphere (fresnel), polar crown.

## Props
| prop | what |
|---|---|
| `tundra()` | sky dome + stars, terrain with a lake hole, frozen lake, cabin (+ warm point light), smoke, spruces, ridge, and their mirror copies under the ice; `update(t, { glow, faint })` |
| `curtains(planCurtains(list))` | one ribbon mesh per curtain (ShaderMaterial, additive); `update(t, gain)`. Call twice and set `scale.y = -1` for the reflection |
| `diagram({ particles, ringL })` | backdrop + stars, sun + halo, Earth + atmosphere, field lines (`screenLines`, draw-on), particles (Points, 4 trail samples), polar crowns; `update(t, { field, ring, stream, deflected, fovNow })` |
| `shootingStar({ t0, dur, from, to, tail })` | a streak across the sky (screenLines) |
| `caption()` | overlay chip, vertical roll between labels (ct-scan pattern), aurora-ray icon; exactly one label at all times |
| `mirrorOf(obj)` | y-flipped clone sharing geometry/materials (lights dropped); three flips the winding for det < 0 |
| `sky`, `terrain`, `lake`, `cabin`, `smoke`, `spruces`, `ridge`, `heightAt` | the parts |

## Signature motion
Curtains ripple (folds travel along them) and their rays drift; ignition sweeps along each curtain within ~1 s; the ice
mirrors every curtain; a tilt straight up turns the vertical rays into a converging corona. Diagram: particles stream
off the sun, part round Earth, then (once the field draws on) slide down the field lines to the poles, and the crowns light.

## Sound palette
Cold `pad` bed (110 Hz, fifths), `whoosh` for the shooting star and the cuts, `rumble` + soft `rustle` for the sun and
stream, `riser`s into the field and into the ignition, `chime`/sparkle for the field, the polar rings and the corona, a
bright `pad` swell when the sky ignites. All cue times come from `CUES` in the demo's scene.config.js.

## Tuning knobs
`curtain.level` (overall brightness; 0.85 keeps colour, above ~1.2 the overlaps wash to white-green), `curtain.red`/
`violet` and the `top * 0.6` weight in the shader (how much red), `curtain.edge` (lower-border sharpness), raysFreq
(keep >= ~6 px on screen), per-curtain `lambda`/`speed`/`fold`/`lean` in the plan list, `sky.glowLevel`, lake
`iceAlpha` (how strong the reflection is), `post.bloom`. Diagram: `L`, `fieldAzimuths`, `fieldPhase` (avoid lines
edge-on through Earth), particle `funnelFrom`/`funnelFrac`/`phiSpread`.

## Known limitations
- The reflection is a mirrored copy of the world under a translucent ice plane, not a true mirror pass: only objects
  added to the mirror group reflect (cabin, spruces, ridge, curtains; sky and stars are symmetric by construction).
  The terrain hole is a jagged grid cut hidden under the lake's opaque snow rim; the rim colour is unlit and tinted by
  hand to match the lit snow.
- Overlapping additive curtains saturate quickly; the overhead corona curtain is held back until 11.4 s so beat 4
  reads as separate curtains.
- Particles are Points (size in world units via the fov); they do not occlude each other.
- Fonts in the caption are system stacks (OS-rasterised).
