# Marquetry (`marquetry`)

Painting with wood. A pale birch craftsman's bench in soft daylight with dark green cutting mats under the work.
Veneer leaves come in five tones: holly-pale, honey, padauk red, walnut brown and ebony. Their grain is drawn in each
material's own fragment shader, through one shared `onBeforeCompile` patch on MeshPhysicalMaterial. The patch has a
grain angle, ring frequency, slow warp, long streaks, AA-faded pores and an optional "rippled" figure (wavy grain lines
for water). It works in the piece's own coordinates, so a piece keeps its grain while it is sawn out, lifted and
dropped. Raw wood is shown dry: chalky, flat and matt. Oil is a sweep line in the same shader. Behind the line the
colour deepens and saturates and a clearcoat appears. A narrow wet band rides just behind the front, and a "window"
light behind the panel puts a sheen on the glossy wood. Captions sit on an ebony overlay plate with a honey edge and
four veneer-chip inlays.

Demo: `145-marquetry`, "Painting with wood" (15 s, 5 beats):
1. Thin sheets of many woods
2. Saw each shape by its line
3. Grain is the brushstroke
4. Piece by piece, they lock
5. One coat of oil: it glows

Wow: the oil front wiping left to right at 12.1–14.3 s.

Motion type: art-directed. Nothing is simulated. The fan swing is staggered outBack. The saw travels the outline at an
eased arc-length rate with a 9 Hz sine stroke. The lift, the grain turn and the per-piece drop arcs (outCubic across,
inQuad fall, damped tap) are closed forms. The oil front is an eased line with a wavy edge, and the pad zigzags across
it. "Oil deepens colour and adds gloss" is a colour transform (gamma, saturation, warm tint) plus roughness and
clearcoat, not an optical model of oil in wood fibres. Species colours are chosen by eye, not measured.

## Signature mechanic (`veneer.js`, Node-safe; `style.plan` / `style.motion`)

- `PIECES`: the picture as a table of nine polygons in panel coordinates. Each piece has an id, species, grain angle,
  figure, layer (0 ground; 1 sun and trunk; 2 canopy) and order. The pieces are sky, two hills (B in front of A),
  river, two banks, sun, trunk and canopy. `PANEL` = 1.6 x 0.76 m picture, 85 mm walnut border.
- `createPlan(cfg)` returns `fanAt`, `sawAt`, `liftAt`, `grainAt`, `dropAt` and `oilAt`, plus `events`. Every event
  time comes from cfg tables (no thresholds on trig).
- `fingerprint(plan)` is recorded in the demo and checked in both Node and the page.
- SCORE = `kit/schedule.scoreFromEvents(events, voices)`.

## Props (`style.props`)

| prop | what |
|---|---|
| `bench()` | big birch plank top (kit `woodTexture`) |
| `veneerFan(plan, at)` | five ragged-ended leaves on a brass rivet; `update(t)` |
| `cutStation(plan, at)` | cutting mat; full and holed leaves; pencil and kerf ribbons (drawRange reveal); sawdust instances; fret saw (blade, brass clamp, C-frame, handle); the lifted piece; `update(t)` |
| `swatches(plan, at)` | two pale squares on a mat (sky grain vs turning wavy "water" grain) and pencil marks; `update(t)` |
| `panel(plan)` | ply substrate, walnut border, holly stringing, paper with the pencil pattern, nine pieces, cloth oil pad; `update(t)` drives the drops and the oil uniforms |
| `caption()` | overlay plate (bottom right, fixed); one-line labels roll between beats |

`helpers`: `woodMaterial(species, { grain, seed, figure, oil })`, `slabGeometry(pts, thick, holes)`, `ribbonGeometry(pts, w, y)`.

## Sound palette

- Pad bed (110 Hz, low-pass 800 Hz).
- A paper slide per leaf, plus a rivet tick.
- A pen-scratch rasp per saw stroke (9 per second), and a pop + small chime as the hill lifts out.
- A whir + sparkle as the grain turns, and pencil scratches.
- A marimba note (pentatonic, rising) + clack as each piece lands.
- A rustle per pad pass, and a chime when the oil is done.
- Camera whooshes.

Measured, not listened to.

## Tuning knobs (spec.js)

- `species.*`: dark/mid/light, ring freq, warp, contrast.
- `wood.dry`: grey, lift, scale, rough.
- `wood.oil`: gamma, sat, tint, scale, rough, coat.
- `wood.wet`: width, rough, front softness.
- `wood.figure` (wave freq/amplitude) and `wood.pores`.
- The `window` light (sheen strength), `saw.*`, `pad.*`, `mat.h`, `caption.*`.

## Good for / avoid for

- Good for: craft and making-of explainers, "assembled from parts" stories, before/after finishing reveals,
  "material choice is the brushstroke" ideas, inlay and woodwork.
- Avoid for: photoreal wood close-ups (the grain is stylised sine rings with noise; there are no real rays or
  figure), curved or 3D marquetry, anything needing glue or substrate detail.

## Known limitations

- Pieces are separate flat slabs laid flush. The sun, trunk and canopy sit 0.7–1.4 mm proud of the pieces below them
  instead of being let into recesses.
- The grain is the same model for every species. The ebony trunk is small and reads as plain dark brown.
- The oiled padauk turns a strong orange-red. The window glint makes a soft white hotspot on the right half of the
  picture during and after the wipe.
- Camera moves between stations pass over a band of plain bench (about a third of the frame mid-move).
- The pad is a rounded box with a painted fold line; it reads as a cloth pad only loosely.
- Never watched in motion by the author; audio measured, not heard.
