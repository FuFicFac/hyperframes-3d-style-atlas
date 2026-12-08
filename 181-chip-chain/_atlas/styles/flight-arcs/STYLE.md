# Flight Arcs (`flight-arcs`)

**Look.** A large matte desk globe that fills the frame in bright, warm studio light: pale blue-grey ocean (a touch
deeper toward the poles), a paler shelf along every coast, warm cream land raised a hair above the sea (displacement +
bump from a blurred land mask, so the coast has a lit bevel) with a soft shadow on the water around it, a thin 15°
graticule and small brass pole caps. Cities are brass studs that pop up with their first route and send out a coral
pulse ring. Routes are great circles drawn as glowing orange-coral tubes that lift off the surface, highest at
mid-route; a soft halo shell gives the glow on the bright globe without bloom, a brighter glint rides with each plane,
and every tube casts a soft shadow on the globe below (the depth cue that it really lifts off). A tiny white plane
rides the leading end of each arc and keeps flying the finished route back and forth. A dashed ink line shows the
"straight on a flat map" path (the rhumb line) beside the story routes. Neutral tone mapping, light bloom (only the
plane glints reach it), faint vignette, no grain. Overlay: one caption plate top-centre (ink navy, coral edge, a little
globe-and-arc icon) whose labels roll like a counter wheel at each beat.

The map uses stylised coastlines, not for navigation: `world-outline.js` is a hand-typed table of about 990 lat/lon points (40 land
polygons + the Black and Caspian seas). That is more than the run's 250–450 guide; the extra points sit where the
camera goes close (North Atlantic, Arctic, Europe) and keep the coasts recognisable in close-ups.

Motion type: exact geometry for the routes, art-directed timing. Each route is the exact great circle between two real
cities (slerp of unit vectors) and the flat-map line is the exact rhumb line (straight in Mercator); the lift
h = k · θ · sin(πu) (k = 0.10 globe radii per radian) is a display choice, applied radially, so a lifted arc stays in
its great circle's plane: seen from any point in that plane it is a perfectly straight line, which is what the polar
shot uses. Growth, plane speeds (ease in-out), network start times, the camera keys and the light rig are
art-directed. Nothing is simulated.

## Files
| file | what |
|---|---|
| `spec.js` | STYLE_SPEC: palette, materials, globe/arc/halo/plane/stud/ring/flat-line/caption knobs, light rig, sound. |
| `style.js` | `createStyle(stage)`: the props below. |
| `arcs-plan.js` | THREE-free planner (`style.plan` / `style.motion`), imported by the page AND by `scene.config.js` (sound, camera, framing gate). |
| `world-outline.js` | THREE-free coastline table: `LAND` / `WATER` (`{ name, pts: [[lon, lat], ...] }`), `LAND_POLYS`, `WATER_POLYS`, `POINT_COUNT`. Styles 170 and 175 copy it (never import across styles). Export shape is frozen. |

## Planner (`arcs-plan.js`)
| call | what |
|---|---|
| `CITIES`, `CITY` | 27 real cities (lat/lon); network uses all of them. |
| `toVec(lat, lon, r)` / `toLatLon(v)` | THREE.SphereGeometry's frame (lon −180 at −X, lon 0 at +X, north +Y), so an equirectangular canvas wraps with the same lat/lon as the arcs. |
| `makeRoute(a, b, { start, dur, k, r0, gap })`, `arcPoint(rt, u)`, `arcSamples` | lifted great circle. |
| `growAt(rt, t)`, `planeAt(rt, t)` | closed-form arc growth (ease in-out) and plane state; flights alternate a→b, b→a with a landed `gap`. |
| `rhumbLatLon(a, b)` | the flat-map line (constant heading), short way in longitude. |
| `orbitKey({ lat, lon, tilt, heading, dist, pitch })`, `cameraTrack(keys)` | orbit camera; key PARAMETERS are interpolated (lon unwrapped, so a lon change is a turn about the axis). `pitch` turns the view without moving the camera. |
| `project(cam, p)`, `facing(cam, p)` | Node-side projector for the framing gate and sound pan. |
| `network(o)` | seeded rule: candidate pairs by great-circle angle (integer tenths of a degree, [18°, 100°] in the demo), pass 1 gives every city a route (one of its 4 nearest), pass 2 fills to `count` with a per-city cap; starts ranked by when the route's midpoint faces the camera, spread evenly over the bloom window with a small seeded jitter (staggered, and the bloom follows the turning globe). |
| `createPlan(o)` | hero + network routes, `appear` (stud pop times), pulse `events`, `pulseAge(city, t)`, `cameraAt`, `hash` (FNV-1a of route ids + ms timings). The demo records `RUN_HASH` and throws on a mismatch in Node or the page. |

## Props (`style.props`)
| prop | what |
|---|---|
| `globe()` | 384×192 sphere; 4096×2048 CPU canvas map (ocean gradient, blurred shelf, blurred coast shadow, land + rim, inland seas, graticule) drawn with every polygon at −W/0/+W so blurs wrap over the date line; 2048×1024 blurred land mask as displacement + bump; brass pole caps. |
| `arcs(plan)` | ONE merged tube mesh for every route (parallel-transport sweep; attributes `aU`, `aRoute`, `aCenter`). Uniform arrays `uGrow[N]`, `uPlane[N]`, `uDim[N]`: discard past the tip, tip tapers to a point, plane glint, focus dimming toward the tube's own muted tone. Patched depth material casts the same shape. A BackSide halo shell of the same geometry (inflated ×2.5, alpha by facing) is the glow. `update(t, dimOf)`. |
| `planes(plan)` | ONE InstancedMesh of a merged low-poly plane (fuselage, swept wings, tail); pose from `planeAt` with the radial as up. |
| `studs(plan)` | InstancedMesh of lathe-turned brass studs (outBack pop at `appear`) + one coral pulse ring per city (`pulseAge`). |
| `flatLine(a, b)` | kit `screenLines` (dashed, depth-tested, normal blending) along the rhumb line, `setProgress` / `setLevel`. |
| `lightRig()` | re-aims key (shadow-casting), rim and hemisphere fill from the camera each frame: the globe reads as turning under a fixed lamp whichever way the camera orbits. |
| `caption()` | top-centre overlay plate, two clipped text layers; `show(labels, t)` rolls old out / new in over `caption.roll` s starting at each beat. |

## Signature motion
- An arc grows from its origin stud, a plane at its tip, a whoosh rising with it; a chime and a pulse ring at landing.
- Seen from inside a route's plane the lifted great circle is a straight line: the demo rises over the North Pole into
  the plane of the New York–Beijing route (above its northernmost point, 83.9° N 158.9° W) and the "curved" route
  becomes a ruler-straight line, while the dashed flat-map route swings far south across the Pacific.
- The network blooms as the globe turns: routes start when their midpoint swings toward the camera.

## Sound palette (all from the plan)
- A warm `pad` bed (110 Hz, fifths + tenth); a `pop` per opening stud.
- One `whoosh` (dir in) per route, lasting the arc's growth, pitch from its length (longer = lower), panned by where
  the route sits on screen; a `chime` per first landing (pentatonic pitches; network chimes quiet).
- At the bloom a `pad` swell (maj9) and a long low whoosh.
- Measured, never listened to: sfx.wav mean about −21 dB, max about −1.2 dBFS.

## Tuning knobs
- `spec.globe`: texture sizes, `landHeight`, `bumpScale`, blurs/alphas for shelf and coast shadow, `grid`, `poleCap`, `envIntensity`.
- `spec.arc`: `k` (lift per radian), `r0`, `radius`, `heroRadius`, `radial`, `perRad`, `taper`, `glowWidth`, `glowGain`;
  `spec.arcHalo`: `inflate`, `color`, `alpha`, `power`.
- `spec.plane` (`length`, `lift`, `fade`), `spec.stud`, `spec.ring`, `spec.flatLine`, `spec.shadowLevel`, `spec.lightRig`.
- Demo (`scene.config.js`): `CAMERA_KEYS`, hero routes (start, dur, gap), `net` (seed, count, minDeg/maxDeg, maxPerCity,
  window, lastStart, jitter, durBase, durPerPi), `cityAppear`, `pulse`.

## Good for / avoid for
- Good for: air routes and travel networks, "the shortest path on a sphere", great circles vs map lines, global
  connections, hubs and spokes, anything that links places on the real Earth.
- Avoid for: navigation or anything needing accurate coastlines, small regions (the outline is coarse below ~5°),
  numbers on the map, night looks (built for a bright studio).

## Known limitations
- Coastlines are coarse and hand-typed (no lakes except the Black and Caspian seas, few islands); Antarctica is rough.
- The map texture has a seam at lon ±180 (polygons meet there; blurs are wrapped so it does not show at demo distances).
- With 48 routes the hero wide is busy; long routes (> 100°) loop high and cross in front of the camera, so the demo caps
  the network at 100°.
- Changing the camera keys in the bloom window changes the network start order: re-record `RUN_HASH`.
- The NY–Beijing great circle passes 6° from the pole, not over it (the pole cap sits just beside the line).
