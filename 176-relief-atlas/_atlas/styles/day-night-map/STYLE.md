# Day-Night Map

A big equirectangular world map as a thick slab on a wall: navy lacquer edges, a raised cream margin with degree ticks,
and a print whose land is raised a couple of centimetres with soft mountain relief, so the coasts catch a highlight on
the upper left and a shadow on the lower right. The map carries its own light. The day side is a bright pastel map
(sky-blue ocean, a different pastel per continent; Greenland mint and Antarctica lilac, never white). The night side is
deep blue with the land still readable in a lighter blue, and small warm bead "bulbs" glow at about seventy real cities.
Between them runs a soft orange-to-pink dusk band whose curved shape is the exact solar terminator: narrow at the
equator, wide at high latitudes, a short golden edge on the day side and a long pink-violet afterglow on the night side.
A small white airliner model with a navy fin flies just above the print and casts a short shadow on it, leaving a
dotted track. Stylised coastlines, not for navigation: `world-outline.js` is the hand-typed table shared with
flight-arcs (166) and map-projection (170), copied unchanged.

Motion type: Exact sun geometry, staged speeds. Every fragment of the print computes the sine of the sun's elevation,
sin(lat)·sin(dec) + cos(lat)·cos(dec)·cos(lon − sunLon), with the declination fixed at +12°. Day, night and the dusk
tint are smooth steps of that value, so the edge is the true curved terminator for that sun. City lights switch on as
their own sun elevation drops below −3.6° (and off again at dawn). The plane flies the true great circle London →
Vancouver (it peaks at 68.5° N over Greenland and Baffin Island). Its position is solved from a table so that the sun
stands 1.5° below the horizon on the ground beneath it (in the band's warm core), with cubic-Hermite blends for the
take-off roll and the landing. The SPEEDS are staged, not real: the sub-solar point moves west at 3°/s, then 12.5°/s,
then 21.2°/s while the plane flies, then a crawl after landing (piecewise-linear rate, integrated in closed form). A real
jet at these latitudes can roughly keep pace with sunset, but not at this rate, and a real flight would not climb or
land this quickly. The camera shots and eases are art-directed. Nothing is simulated.

## Good for / avoid for

- Good for: day and night, time zones, sunrise and sunset, "why is it dark there now", the seasons' effect on day
  length (change `decl`), chasing or fleeing the sun on long flights, the midnight sun, live "world at night" maps,
  and any journey that should be read against the clock.
- Avoid for: accurate geography or navigation (about 990 hand-typed points), projections other than equirectangular,
  close-ups of small countries (the print is 4096 × 2048, so coasts soften below about 60° of frame width), and stories
  without a world map.

## Props (style.props)

| prop | what it is |
|---|---|
| `slab()` | the slab body (RoundedBox, navy lacquer), a raised bevelled cream margin (ExtrudeGeometry ring) printed with a double rule and 15°/30° ticks, and the wall behind it. Margin and body cast shadows |
| `print(plan)` | one 720 × 360 quad grid (0.5° per quad) displaced by a height map baked once in canvas (land plateau + hand-typed range lines clipped to land, blurred, read back on the CPU; heights taper to zero within 3° of the edges). Normals by central differences, built once. One patched MeshStandardMaterial: day print + night print + land/coast mask, mixed per fragment by the exact sun elevation; the dusk band is an asymmetric gaussian around it (warm on the day side, pink below), plus a little emission. `update(t)` only sets the sub-solar longitude uniform. Exposes `heightAt(lon, lat)` / `surfaceZ` |
| `cityLights(plan, print)` | about 70 raised beads (one InstancedMesh, unlit, HDR instance colours so bloom catches them) plus soft additive halos. Level = `plan.cityLevel(city, t)` (a smooth step of its own sun elevation) with a seeded twinkle; off beads shrink to tiny pale dots |
| `trail(plan, print)` | the flown track: flat dots every 3.2 cm along the great circle, shown up to 16 cm behind the plane |
| `markers(plan, print)` | orange rings at the departure and arrival cities, popped in (outBack) at given times |
| `plane(plan, print)` | white airliner from primitives (lathe fuselage, swept extruded wings and tailplane, navy fin, two engines), posed from `plan.planeAt(t)`: heading along the route, nose-up pitch from the climb rate, sits level on the highest ground under its footprint. Scaled up to 1.4× in wide shots (camera-distance driven) so it still reads at 640 px |
| `lightRig()` | re-aims the key light and sizes its shadow frustum to the camera's target and view width every frame |
| `caption(labels)` | bottom-left overlay plate (navy, orange tab, cream bold 50 px text = 36 px cap height). Width measured from the widest label; labels roll like a counter wheel in 0.16 s, clipped to the plate |

Planner `sun-plan.js` (Node-safe, `style.plan`): `createPlan(over)` → `sunLon(t)`, `sunRate(t)`, `elevAt(lat, lon, t)`,
`cities` (with `on` / `off` crossing times), `cityLevel(c, t)`, `routeAt(f)`, `headingAt(f)`, `lockF(sunLon)`,
`planeF(t)`, `planeAt(t)`, `planeElev(t)`, `times` (band reaches London, roll, lift, join, leave, touchdown, stop),
`cameraAt(t)`, `groundHit(cam, ndcX, ndcY, z)`, `project(cam, p)`, `fingerprint()`. Also `sinElev`, `hourAngle`,
`CITIES`. The demo records `fingerprint()` in Node and throws in Node or Chrome if they differ (`DNM_RECORD=1` to
re-record). `scene.config.js` replays the camera every frame and gates the build on: the slab covers every frame corner
and edge midpoint; the print itself covers at least 80 % of the frame; the plane stays in frame and clear of the caption
from its beat on; London (beat 3) and Vancouver (beat 5) are on screen; the plane's sun elevation stays within ±3° of
the horizon from roll to stop; and Vancouver is still within 3° of sunset at the end.

## Signature motion

1. The whole map; the curved night shadow covers the right side (and a sliver at the far left, before dawn). The
   edge creeps west, city lights twinkle.
2. The edge sweeps west across the Middle East, Africa and Europe; each city bead switches on as the band passes.
3. The plane pops in at London as the band arrives; the camera pushes in and the plane rolls, lifts and climbs.
4. Tracking shot: the camera follows the plane west over Iceland, Greenland and Baffin Island; the band travels with
   it, the night chases it from behind, the dotted track trails into the dark (the wow).
5. The plane descends into Vancouver still in the orange band, an orange ring marks it, and the camera pulls back to
   the whole map: night now covers the Atlantic side, the route arcs over the top, the band sits on the west coast.

## Sound palette

Five warm `pad`s in D (146.8 Hz, 0-7-12-16), one per beat, cross-faded; each one's low-pass is set by how much of the
visible map is in daylight at that beat (650 Hz all night … 1700 Hz all day). A soft `whoosh` as the sweep starts. A
`tick` for every city light that switches on while it is on screen (34, panned by its screen position, from the plan's
crossing times). A `pop` when the plane appears, a `servo` spool-up from the roll, a `whoosh` at lift-off, a quiet steady
`whir` while it cruises, a `pop` for the arrival ring, a falling `servo` on the descent, a soft `thud` and a `chime` at
touchdown. Measured, not listened to.

## Tuning knobs

- `spec.band`: `day` / `night` (sun-elevation sines where the print is pure day / pure night), `center`, `width`
  (night side) and `widthDay`, `strength`, `pinkAt` / `warmAt`, `glow`, `coastKeep`. Palette `dusk*` colours.
- `spec.print`: grid, texture sizes, coast widths, graticule, `relief` (land, mountains, blur). `spec.mountains`: the
  range lines. `spec.palette.lands`: colour per continent group; `night*` colours.
- `spec.cities` (bead size, on/off brightness, halo, twinkle), `spec.trail`, `spec.marker`, `spec.plane` (size, ground
  and cruise heights, pitch gain, wide-shot scale), `spec.margin`, `spec.slab`, `spec.shadow`, `spec.caption`.
- Planner `PLAN_DEFAULTS`: `decl`, `sun.lon0` and the staged `sun.rate` keys, `band.plane` (the sun elevation the plane
  holds), `city.mid` / `width`, `route.from` / `to` (any two cities in `CITIES`; the take-off / landing blends throw if
  they cannot be made monotone, so retune `flight.landA` / `landDur` with the rates), `flight` timing, `camera.keys`.

## Known limitations (hit while building)

- The speeds are staged: the sun's rate is chosen so the plane can hold the band and land on time, and it changes
  through the demo (STYLE text and the motion line say so).
- With the declination at +12° the far north is in permanent day and the far south in permanent night, so the band
  swells into a wide glow near the bottom of the map in the wide shots. That is the true shape, but it reads as a lot of
  pink at the bottom.
- The plane flies 9 cm above the print, so with the oblique tracking camera it appears shifted toward the day side of
  its ground point (parallax). The plane therefore holds −1.5° (not 0°) on the ground, which puts its picture in the
  band's warm core.
- Green and mint land passing into the warm band could not be made perfectly "orange-pink"; the day-side half of the
  band is kept narrow (`widthDay`) so the yellowish mix stays a thin edge.
- In the wide shots the far left and right ~8° of longitude and the bottom of Antarctica are cropped (the slab is made
  16:9 with a margin, and the frame must stay filled with a slightly oblique camera).
- During the final pull-back (about 13.5–14 s) the slab's left margin passes through the frame edge.
- Fonts: the caption uses the system stack (Helvetica Neue). There is no other text.
