# Topo Stack (`topo-stack`, style 134)

**Look.** A laser-cut terrain model on a bright white workbench under a low raking sun: birch-ply sheets (pale cream face,
long soft grain) with charred laser edges (a dark burnt rim on each top, three visible plies in every cut face), one
translucent blue acrylic layer for a lake, pencil contour lines on the base sheet. Before the cut there is a smooth frosted
hill and a glass level plane that leaves glowing laser-orange contour lines. Neutral tone mapping, light bloom only on the
laser dot, a dark caption plate with an orange edge and a tiny contour-ring mark.

Motion type: exact contours (marching squares on a kit height field, computed once at load; every sheet, line and the
laser path are the same loops) with art-directed staging (spin, sweep, flatten, trace, lift, drop timings are hand-set
numbers in `contours.js` TIMES).

**Demo.** `3d-style-atlas-125-149/134-topo-stack`, "A hill, sliced flat", 15 s, beats 0 / 3 / 6 / 9 / 12:
1. A real hill is all curves — the frosted hill turns to rest on the bench.
2. Lines join equal heights — a glass level plane rises at constant speed; each contour line appears as it passes; the hill flattens to a map.
3. Cut one sheet per line — a ply blank rises under the map; a laser dot traces the outer contour leaving a char line and smoke; the piece lifts out smoking, the offcut sinks away, the piece settles as the base.
4. Stack them in order — 13 sheets drop in order, one every 0.19 s (wow), the blue acrylic lake drops into the hole in sheet 3.
5. Close lines mean steep — low arc past the cliff side (tight steps), round to the gentle side for the hero wide.

**Good for.** Elevation / terrain / data-surface explainers, "slice it into layers" ideas (contours, isolines, histograms
of a surface, CT-like slicing of a smooth shape), maker / craft pieces, anything where a smooth thing becomes discrete steps.
**Avoid for.** Surfaces with overhangs or caves (a height field only), very small subjects (sheet edges need ~6 px on
screen), dark moody pieces (the look depends on a bright bench and raking shadows).

## Files
| file | what |
|---|---|
| `spec.js` | palette, lights (low sun from the south-east, hemisphere, fill), materials, sheet/line/laser/smoke/caption knobs, sound levels |
| `contours.js` | **planner (Node-safe)**: MODEL (terrain spec, N = 14 sheets, T = 0.062 m, grid 0.024 m, lake), `region(f)` marching squares → `{ tris, segs, loops, cells }`, `buildSheets()`, TIMES, `dropOffset`, `lineTime`, `sweepY`, `spinAngle`, `smokePlan`, `planEvents()`, `fingerprint()` |
| `style.js` | `createStyle(stage)`; props below |

## Props (`style.props`)
| prop | what | per-frame |
|---|---|---|
| `bench()` | white workbench top (noise texture) | — |
| `hill()` | frosted resin hill (displaced grid of the same field) + one screenLines contour per level | `update(t)`: spin, line reveal, flatten, colour to pencil |
| `levelPlane()` | glass plane with bright edge bars | `update(t)`: rises with `sweepY` |
| `stack()` | blank (base piece + offcut, clean/charred variants), pencil map, laser char line, sheets 1..13, acrylic lake | `update(t)`: blank rise, trace progress, lift / sink / settle, drops |
| `laser(path)` | head (box + nozzle + LED), additive beam, dot + halo sprites, smoke points (230 seeded puffs) | `update(t, pieceY)` |
| `caption()` | overlay plate, one line, rolling cross-change | `show(labelAt(t))` |

`sheetGeometry(region, { thick, charRim, uvShift, walls, topY })` (inside createStyle) turns any planner region into a sheet:
fan-triangulated convex cell polygons on top (vertex colour = burnt rim from an estimated distance to the boundary, so no
per-cell teeth), boundary segments extruded into three-ply walls.

## Sound palette
Pad bed (110 Hz, 900 Hz cut-off); a rising blip per contour line; whoosh-out + paper as the hill flattens; thud for the
blank; servo for the laser head; buzz + pen-scratch crackle for the burn; whoosh + paper for the lift; a wooden clack +
thud per sheet landing (pitch rises with the sheet); click + sparkle for the acrylic; chime when the stack completes;
whooshes for the two camera moves. Every cue comes from `planEvents()` (TIMES + integer sheet indices only).

## Tuning knobs
`MODEL.N`, `MODEL.T` (layer count / thickness), `MODEL.terrain` (any kit heightField spec; check the lake hole with
`region(...).loops.length`), `MODEL.rim`, `MODEL.grid.step` (finer = smoother lines, more triangles), `spec.sheet.charRim`,
`grain` / `figure`, `spec.lines.*` widths and colours, `TIMES.drop.step` (stack pace), sun position (shadow direction).

## Known limitations (seen, not hypothetical)
- The laser head is a plain box (no gantry: a gantry bar crossed the whole frame in the top-down cut shot and was removed).
- The base piece is the outer contour, so only one cut is shown; sheets 1..13 are not individually cut.
- Smoke reads as soft grey puffs on the light ply, not as thin wisps.
- The frosted hill in beat 1 is a single transparent mesh: where it folds over itself near the basin you see faint
  back-surface ghosts.
- The peak sheet is a smooth disc; the hill's summit above level 13.5 is lost (by design of the contour levels).
- Plan fingerprint is compared Node vs page (`PLAN_HASH`); the sound never depends on geometry.
