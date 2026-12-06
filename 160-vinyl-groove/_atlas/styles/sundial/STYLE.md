# Sundial (`sundial`, #150)

**Look.** A pale limestone horizontal garden dial (1 m across) with a thick bronze gnomon on a turned stone plinth, in a
bright walled garden: lawn, pale gravel circle, box-hedge ring, honey-stone wall with a flower border, round topiary
trees, a gradient sky with the sun disc in it. The face is engraved: hour lines (split noon line for the thick gnomon),
half-hour ticks, twin chapter rings, radial Roman numerals and a "TEMPUS FUGIT" motto, all dark-filled with a small
sun-lit bevel. One key light IS the computed sun; the gnomon's shadow on the face is knife-sharp at any zoom.

Motion type: exact sun geometry (closed-form sun vector for latitude 40 N, declination +15 deg; hour lines from
tan(theta) = sin(lat) tan(H), checked at load against the projected style shadow to 1e-9; the gnomon's shadow on the face
is an exact per-pixel ray test against the plate). The pace of the day (solar hour vs demo time) is art-directed: a
monotone cubic through hand-set keys. Sun colour/strength by altitude is a stylised ramp, not an atmosphere model.

## Good for / avoid for
- Good for: time, cycles, "the answer is in the geometry", shadows and light direction, slow inevitability, anything
  where an edge landing exactly on a mark is the payoff.
- Avoid for: night or indoor topics; fast action; anything needing many objects on screen.

## Files
- `spec.js` — palette, materials, sun ramp, face engraving knobs, garden sizes, caption plaque, sound.
- `style.js` — `createStyle(stage)`; props below. Custom GLSL: dial face, sky dome.
- `sunpath.js` — the planner (pure, Node-safe): `SITE`, `DIAL` geometry, `sun(hour)`, `hourLine(hour)`, `noonLines()`,
  `shadowOf(p, hour)`, `styleShadowDir(hour)`, `createDay({ keys, duration })` → `{ hourAt, sunAt, crossings, events }`,
  `sunPathPoints()`, `fingerprint(plan)`.

## Props
| prop | what | time hook |
|---|---|---|
| `sundial()` | step, lathe plinth, stone plate whose top is the face shader, bronze gnomon (ExtrudeGeometry with a round hole) | `userData.update(plan, t)` → points the sun light, sets colour/intensity/hemisphere, feeds the face shader; returns `{ dir, alt, warm, hour }` |
| `garden()` | lawn, gravel, edging, hedge torus, open-cylinder wall + coping, instanced flowers/bushes, topiary spheres, sky dome (sun disc + dashed day arc) | `userData.update(sunState, arc)` |
| `caption()` | fixed bronze plaque on the overlay (top centre), one line, rolling swap | `userData.show({ a, b, u })` |

## Signature motion
- The shadow creeps, swings and eases into near-holds; it lands on each engraved line exactly at that hour
  (`plan.crossings` gives the times; the demo's wow is 10:00 at t = 7.3 s).
- The face shader: ray from each pixel toward 5 sun-disc samples (radius `sun.sampleRadiusDeg`), clipped against the
  plate as a convex prism (|x| ≤ W/2, z ≥ backZ, 0 ≤ y ≤ (rootZ − z) tan lat); light passes if the in-plate segment lies
  inside the hole's circle; `sun.edgeSoft` metres of overlap = anti-aliasing. Everything else uses a 4096 shadow map
  (extent 1.15 m) from the same light.
- The day's arc on the sky: directions at the sun's declination (a small circle around the pole), dashed every 10 min.

## Sound palette
Warm pad bed (A2 root, open fifths); one marimba note per hour crossing on a rising scale (computed crossing times);
marimba + chime when the edge lands on X and at noon; quick marimba run for the afternoon sweep; soft whooshes on camera
moves. No ticks ("a clock that never ticks").

## Tuning knobs
`SITE.lat/decl`, `DIAL` (radius, gnomon root/back, thickness `W`, hole), `sun.intensity/hemi/warmAlt`,
`face.lineW/ringW/numeralCap/grooveDepth/bevelTexels/envAmb`, `sun.sampleRadiusDeg/edgeSoft`, the day keys in the scene.

## Limitations (met in the demo)
- The face does not receive the shadow map (its shadow is analytic): only the gnomon shadows it. Anything else placed on
  the face would cast no shadow there.
- The gnomon foot strip casts no shadow on the face. Grooves do not self-shadow; the bevel is a normal tilt only.
- With the dial filling the frame, the gnomon is tall: hero shots crop the near (south) part of the face.
- The sun at 20–30° altitude and a large dial do not fit one frame: the wide "sun" shot is low and the dial sits in the
  lower quarter. Garden props are simple (spheres, icosahedra), fine as background only.
- Bronze reads brown-orange rather than polished; the room environment drives its reflections.
