# Radar Sweep (`radar-sweep`)

Echoes on a clock face. A bright, toy-like sunny coast: a grassy headland with low round bushes and a pale-sand shore
runs out into a turquoise sea; on it a small white station with a red roof and band carries a white parabolic dish
(red rim, feed on three struts) that turns on a mast. Three extruded toy boats (white hulls, orange / red / yellow
cabins) cut soft white wakes and a small white plane with red tips crosses, its shadow on the water. Pulses leave the
dish as bright pale-cyan arcs along the beam; where an arc meets a boat a fainter amber ring grows back from the boat to
the dish. Seen straight down, one turn of the beam repaints the whole coast, bearing by bearing, into a round green
radar scope with range rings and bearing ticks, set in a light-grey console with keys and a speaker grille: the boats
and the plane become glowing blips at the same places, the headland becomes land clutter, and fading dots trail each
course.

Demo: `149-radar-sweep` — "Echoes on a clock face" (15 s, 5 beats: A dish spins, pinging / Echoes come back late /
Later means farther away / Each sweep repaints them / Fading dots show the path). Wow: beat 4, the sea becoming the
scope under the sweep line.

Motion type: exact plan, art-directed physics. The antenna bearing is exactly φ0 + ω·t; targets move on exact straight
courses; every echo time comes from solving |p(t)| = c·(t − t_e) (bisection) and returns after the same delay, so the
farther boat really answers later in proportion to its range; every blip is painted exactly when the beam crosses that
target's bearing (grid scan + bisection at load) and fades as exp(−age/τ). Not physical: the pulse is drawn as a slow
visible arc (30 m/s, a 22° half-width wedge) instead of an invisible light-speed burst; pulses leave only every half turn
(one is skipped so beat 3 shows one pulse's two echoes); the "hit" test is a hard sector; echo rings are full circles
from the boat; the scope takes over the frame by a wipe that follows the sweep (an illustration of "each sweep
repaints"), and only paints after it switches on. No antenna pattern, clutter model, noise or ranging electronics.

## Signature mechanic (`echo.js`, Node-safe; `style.plan` / `style.motion`)

- `createPlan(cfg)` → `{ dish(t), dishAngle(t), pos(i, t), pulses, echoes, paints, near, pulsesAt(t), echoesAt(t),
  dishFlash(t), blipsAt(t, max), events }`. cfg: `period`, `facing { t, bearing }`, `c`, `range`, `sector`,
  `pulses { t0, t1, step, skip }`, `tau`, `scopeOn`, `targets [{ id, kind, at, bearing, range, heading, speed, alt }]`
  (a target is given by where it is at time `at`, so courses are easy to aim at the beam).
- `near` lists every pulse/target meeting with its angle off the beam, so a scene can assert that no hit decision sits
  near the sector edge (the demo requires ≥ 1.5° margin) — Node (sound) and Chrome (picture) then cannot disagree.
- `landField(L)` → `{ inside(x, z), height(x, z) }`: a seeded peninsula + mainland; the terrain mesh, the sea's
  shallows/surf and the scope's land clutter all read it (the latter two through one baked mask texture).
- `fingerprint(plan)` recorded in the demo and checked in Node and in the page.

## Props (`style.props`)

| prop | what |
|---|---|
| `land()` | terrain mesh (vertex colours: grass, rock on steep faces, sand at the waterline) + instanced low-poly bushes |
| `sea(plan)` | one shader: gentle waves, shallows + surf from the mask, boat wakes (centre foam + broken Kelvin V), plane shadow, faint beam wedge, pulse arcs, echo rings; `userData.update(t, { beamLevel })` |
| `station(plan)` | white house, red band + roof, steel mast, turning yoke + parabolic dish (lathe), struts, feed that flashes on ping / echo; `userData.update(t)` |
| `boat(color)` / `plane()` | extruded toy hull with deck, coloured sheer stripe + cabin; small plane (capsule fuselage, wings, red tips, fin) |
| `traffic(plan)` | places the boats (with bob) and the plane from the plan |
| `scope(plan, { center, panel })` | big horizontal plane, depth test off: console, bezel, phosphor disc (rings, ticks, cross, sweep + afterglow, land clutter, blips); alpha = the repaint wipe |
| `caption()` | overlay plate, lower right, two lines, rolls up between beats; `userData.show({ a, b, u })` |

## Sound palette

Pad bed (98 Hz, 650 Hz low-pass), a low rumble for the surf and a faint servo while the coast is on screen, one high
blip per pulse, one lower blip per echo home (the far one a little quieter), a whoosh + soft chime as the scope takes
over, and one marimba note per blip the scope paints (higher for the plane). Every cue comes from the plan's event
table. Measured, not listened to.

## Tuning knobs (spec.js)

`land` (peninsula shape, coast, plateau), `ring` (arc width / glow / levels, sector edge softness), `wake`, `boat`,
`station` (dish size, tilt), `scope` (`sweepTau`, `landTau`, `landLevel`, `blipSigma`, `blipLevel`, `sweepLevel`,
`wipeSoft`, rings, tick spacing), `caption`, `sound`. Plan knobs live in the demo's scene.config.js (period, c, range,
sector, pulse schedule, τ, courses).

## Good for / avoid for

- Good for: radar and sonar, echoes and time-of-flight, "delay tells distance", tracking and trails, maps that turn into
  instruments, anything where a sweep reveals or refreshes a layout.
- Avoid for: oscilloscope or knob-twiddling stories (oscilloscope), CRT text (crt-retro), weather fields (weather-map),
  wave interference (ripple-interference), precise claims about real radar ranges or rotation rates.

## Known limitations

- Pulse arcs are slow and visible by design; in the low beat-1 shot they read as bright soft crescents more than rings.
- The repaint wipe makes the console appear wedge by wedge outside the disc too; the station square shows at the scope
  centre until the wipe passes it.
- The scope disc is drawn flat on a plane with depth test off; the camera must stay top-down (or nearly) once it is up.
- Blips of the two slow boats overlap into short streaks for the oldest dots.
- Never watched in motion by the author; audio measured, not heard.
