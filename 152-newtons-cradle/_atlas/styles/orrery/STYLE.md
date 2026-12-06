# Orrery (`orrery`)

A brass desk orrery in a daylight study. A walnut drum stands on a green leather blotter on a walnut desk, against a
pale blue-grey wall. Two brass plates on turned pillars hold the gear train in the open between them: a crank pinion,
an idler, a layshaft, and one tooth-counted gear pair per planet. Above the top plate (an ivory printed dial with ink
orbit rings, a pale-blue calendar band, gold stars and sun rays) concentric brass tubes carry four arms; each arm ends
in an upright rod with a painted planet, and Earth's arm carries a moon. The sun is a warm glass lamp on the centre
post. Brass reflects a procedural study (window softbox, warm walls, ceiling card) baked once with the kit studio.
**Signature mechanic: tooth counts set each planet's year.** Every gear angle is the crank angle times an exact
tooth-count ratio, and the meshing phase of every pair is solved from the same numbers, so the drawn teeth interlock
at any t. Demo: `/Volumes/New Home/Builder/3d-style-atlas-125-149/133-orrery/` ("Clockwork solar system").

Motion type: exact ratios (integer tooth counts) on an art-directed crank profile. The crank runs a smooth trapezoid
(sine ramps, constant speed between), so every planet's angle is exactly start + 2π·(A/B)·year(t). The ratios are
approximations of the real ones (58/14 = 4.143 for Mercury's 4.152, 45/27 = 1.667 for Venus's 1.626, 25/47 = 0.532 for
Mars's 0.532); the moon is geared 4 per year (real ~12.4) so it reads; orbit radii and planet sizes are not to scale.
The start angles are chosen so every arm reaches bearing 0 when the year completes — the line-up is designed, not
a real alignment.

**Good for:** ratios and gearing (one input, many rates), "how the parts share out one motion", cycles and periods,
laps and conjunctions, schedules where fast things lap slow ones, scale models of systems, cause-and-effect inside a
mechanism, "small drives large = slow, large drives small = fast".
**Avoid for:** generic gear trains or escapements (use clockwork), sky charts or constellations (star-chart),
tiny-world fly-throughs (tiny-planet), music cylinders (music-box), anything needing true astronomical accuracy.

## Planner — `gears.js` (pure, Node-safe; `style.plan`, also imported by scene.config.js)
| export | what it gives |
|---|---|
| `ORRERY` | geometry + tooth counts: plates, pillars, sun, crank, crank train 10 → 72 → 40, planet pairs A:B (each sums to 72) |
| `gearOutline(z, m)` · `pitchR` · `tipR` · `rootR` · `spokeWindows(rIn, rOut, n, web)` | involute outline (tooth 0 on +X) and spoke windows |
| `layout(O)` | arbor positions from tooth counts (centre distance m·(z1+z2)/2, idler by circle intersection) + clearance asserts |
| `progress(t, t0, t1, ru, rd)` | 0..1 smooth trapezoid (closed form) |
| `mesh(θ1, z1, z2, β)` | driven gear angle that keeps the pair in mesh (β = direction driver → driven) |
| `createPlan({ t0, t1, ramp, alignDeg })` | `year(t)`, `crank(t)`, `gearAngle(id, t)`, `arm(i, t)`, `moon(t)`, `planetPos`, `moonPos`, `events` (ticks per pinion tooth, inner-outer laps, start/stop/align) |
| `fingerprint(plan)` · `meshCheck(plan, times)` | Node/page agreement hash · worst meshing phase error (demo: 1.4e-14 tooth) |

## Props (`style.props`)
| factory | what it makes |
|---|---|
| `room()` | walnut desk, green leather blotter with tooled gold line, blue-grey plaster wall |
| `orrery(plan)` | the whole machine; `userData.update(t, { focus: [gearIds], focusLevel, trail })` poses gears, crank, arms, moon, trails and the pair highlight |
| `inset(scene)` | a brass-ringed porthole (overlay) showing a planet through its own camera into a half-float target, tone-mapped in its shader; `userData.update(level, planetWorld, r)` |
| `caption()` | fixed two-line plate bottom-left (dark walnut, brass edge, two gear glyphs); labels roll between beats |
Helpers: `style.helpers.studio` (the baked study env).

## Sound palette (kit voices, all from the planner)
tick per crank-pinion tooth = `tick` (every tenth tick lower) + soft `click` · lap (inner overtakes outer) = `marimba`
two-note, pitch per inner planet · pair highlight = `clack` + `blip` · camera moves = `whoosh` · crank stop = `clack` +
`thud` · alignment = `chime` + `marimba` C-major arpeggio · caption change = `tick` · bed = `pad` A2 (0,7,12,16,19)
`brightness: 700` Hz, gain .42.

## Tuning knobs (`spec`)
`studio.panels` (what brass reflects), `envIntensity`, `materials.brass*` roughness, `dial.*` (paper, band colours,
line width), `sun.emit` / `sun.light` (keep the point light low: it puts a hot spot on the plate), `chamberLight`
(keeps the under-plate shot bright; art-directed), `highlight` (focus glow + dim), `trails` (width, seconds, ink
colours), `inset` (size/position/target resolution), `caption`, `sound`. Geometry and tooth counts: `gears.ORRERY`.

## Known limitations
- The crank train needs an idler (10 → 72 → 40) to reach the layshaft from a crank outside Mars's orbit; the idler only
  flips direction. Crank and planets therefore turn opposite ways (crank clockwise, planets counter-clockwise).
- The moon's carrier gearing is described in the planner (fixed 36, pinion 12) but not drawn.
- Gears are flat extrusions without bevels; teeth step slightly at grazing angles. Spoke windows only on gears with
  root radius above 5 cm.
- The chamber has a hidden warm point light so the under-plate shot is bright; a real orrery would be darker there.
- Tooth sides catch strong glints (bright studio + bloom threshold 3); they read as sparkle under the plate.
- The inset applies its own neutral tone map, so its colours are close to, not identical with, the main frame.
- Trails sit on the dial, 0.15–0.27 m below the planets they follow, so in steep views they appear offset from the
  balls; they are the planet's bearing over the last 2.4 s, not a path in space.
- Text is OS-rasterised (Avenir Next / Helvetica Neue).
