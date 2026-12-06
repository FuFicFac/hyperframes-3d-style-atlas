# Bioluminescence (`bioluminescence`, style 132)

**Look.** A calm cove at night under a low moon: deep-blue starry sky, a moon with its glittering glade on dark rippled
water, pale warm sand curving round the bay with soft wind ripples, dark low-poly rock headlands and a far ridge.
Wherever the water is stirred it lights up electric blue-green and then fades: the swash front of a wave, the rings of a
skipped pebble, the trails of a fish school, the V of a boat's bow, a long wave breaking along the whole shore. A macro
world under the surface shows the plankton themselves: thousands of drifting specks that each flash once as a swirl
passes. Dark by design, but the glow is the subject and fills the frame; moonlight keeps sand, rocks and water readable.

Motion type: analytical decay, art-directed paths. Glow at a point is a sum over disturbance samples of a kernel times
exp(-age / tau) (additive blending does the sum), so every frame is closed-form in t. The disturber paths (wave tables,
pebble contacts, Catmull-Rom fish paths with seeded offsets, a constant-turn boat arc, a 3D swirl curve) are
art-directed, not simulated: no fluid, no wave physics, no flocking. Wave crests and swash are an analytic run-up
envelope (fast rise, cosine ebb), not a shallow-water model. Plankton flash at the swirl's closest approach (computed
once per speck); real dinoflagellates respond to shear stress, which this only imitates.

**Good for.** Night and wonder beats, "invisible until disturbed" stories, cause-and-effect demos (touch -> response
-> fade), trails and wakes as data (paths that write in light), calm openers and closers.
**Avoid for.** Daylight scenes; anything needing real hydrodynamics; small or busy frames where the glow can't dominate.

## Files
- `spec.js` — STYLE_SPEC: palette, lights (moon key is art-directed: high and behind camera so the sand reads), post,
  shore / sand / water / sky / moon / rocks / ridge knobs, glow colour and levels, macro world, caption, sound bed.
- `glow.js` — **the planner** (Node-safe, seeded): `shoreZ`, `sandY`, `waveEnv`, `waveArrive`, `riseU`,
  `waveUniforms`, `planWaves` (break-line stamps + swash/crest sparkles), `planSkip` (pebble pose + ring/core stamps,
  ring-riding sparkles, droplets), `makePath`, `planSchool` (fish poses + trail stamps), `planBoat` (V-wake + stern
  stamps), `planPlankton` (specks in the view volume, half near the swirl, each with closest point / time / tangent),
  `fingerprint`. The demo's `scene.config.js` imports it for every cue.
- `style.js` — props (below) and shaders: sky + moon glow, stars, moon disc, water (crest displacement, ripples, glade,
  shallow tint, crest/surf glow), swash sheet (wet film, foam front, glowing front, drying wet mark), glow stamps,
  sparkles, plankton specks (rotate about the swirl tangent + flash), deep backdrop, light shafts.

## Props
| prop | what |
|---|---|
| `cove({ waves })` | sky, stars, moon, ridge, sand heightfield (built in (x, d) so it always meets the water), water, swash, rocks |
| `glowStamps(list)` | one instanced draw: blob (kind 0) or expanding ring (kind 1); growth + drift with age |
| `sparkles(list)` | one Points draw: fast-rise / exp-decay flashes, optional drift and ballistic droplets |
| `pebble()`, `school(n)`, `boat({ len, beam })` | the disturbers; `set(pose)` from the planner each frame |
| `micro({ specks })` | macro underwater world (backdrop, shafts, specks) at `micro.origin` |
| `caption()` | overlay chip with a vertical roll between labels (exactly one label at all times) |
| `helpers.setTime(t, fov)` | shared uniforms: time and the point-size scale |

## Signature motion
Disturb -> bloom -> fade: every glow is born at a planned time and decays by exp(-age/tau). Splash rings expand with
sparkles riding them; fish trails are long curves that fade from the tail; a bow writes a spreading V; a long wave
breaks left to right along the whole shore and the light ebbs.

## Sound palette
Calm `pad` bed (98 Hz), `whoosh` + `rustle` surf hiss per wave, `bubble` plop + small `chime` per pebble contact,
low `rumble` under water with shimmers as the swirl passes, hull `whoosh`/`rustle`, a big wave `rumble` + `rustle` +
`chime` at the break. All cue times come from the plan tables in scene.config.js.

## Tuning knobs
`glow.level` (overall; overlapping stamps add up fast: keep per-stamp strength low where samples overlap, about
0.1-0.35 for 30 samples/s), `glow.sparkle`, stamp `r0`/`grow`/`tau` per disturber, wave `glow`/`tau`/`reach`/`sweep`/
`breakDist`, `water.ripple` (glade glitter; more = more bitrate), `water.gladeSharp/Broad`, `micro.flash`/`theta`,
`sand.ripple`, the cyan fill light cap in scene.js.

## Known limitations
- Glow is additive: dense overlapping stamps saturate to white-cyan (beat 4 needed per-stamp strength 0.13 and a wider
  school). Stamps are flat quads at a fixed height; they don't follow crest displacement.
- The moon key light is not where the moon is (art-directed for readable sand). The moon disc sits just above the final
  shot's frame; only its halo shows.
- The boat V reads but is weaker than the school trails where they cross.
- Waves: at most 3 in the uniform table. Caption fonts are system stacks (OS-rasterised).
- GLSL traps hit while building: `pow(negative, 2.0)` and reversed-edge `smoothstep` are undefined on Metal, and
  `step(0, age) * exp(-age/tau)` is 0 x Inf = NaN for a far-future t0. Use squares, `1 - smoothstep(lo, hi, x)`, and
  `exp(-max(age, 0) / tau)`.
