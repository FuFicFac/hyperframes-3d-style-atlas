# Trail Profile (`trail-profile`, style 168)

**Look.** A bright tabletop terrain model on a walnut plinth: pale green lowlands, sage slopes, grey-brown rock faces
with ridged-noise gullies, white summits, soft contour banding (a thin darker line every 0.1 m of height plus a small
brightness step per band, also running round the model's cream side skirts as strata). Low sun from the front-left
with real shadows, cool pale-grey table and background, neutral tone mapping, light bloom. A bold orange trail
(screen-space line, constant 7 px) with small stone cairns and a map pin. Under the trail hangs a translucent curtain
down to the plinth top, coloured by slope (green gentle, amber steady, red steep) with an orange hem and faint column
seams; it peels off the mountain and lands as an elevation profile on its own walnut stand in front of the model, with
faint elevation lines. Dark caption plate with an orange edge and a tiny green/amber/red profile mark.

Motion type: exact plan over seeded terrain. The land is a seeded height field; the trail is a least-cost path
(Dijkstra on a 4 cm grid, computed once at load); slope classes come from finite differences along the trail. Every
motion (ink, pin run, curtain drop with a halved-rebound bounce, peel on a sine arc, chart landing, red pulse) and the
camera are closed-form functions of t with hand-set (art-directed) timings in `TIMES` / `SHOTS`. Nothing is simulated.

**Fictional land, stylised.** No real place, no names, no numbers on screen. Heights are exaggerated as on any raised
relief model (about 1.2 m of relief on a 5.2 x 3.35 m model), and the chart adds a further x2.4 vertical exaggeration
(its horizontal axis is the trail's horizontal length compressed to 3.25 m, so its relief is about x3 the model's).

**Demo.** `168-trail-profile`, "The climb, laid bare", 15 s, beats 0 / 3 / 6 / 9 / 12:
1. A trail over the ridge — the camera swings over the model; the bold trail inks from the valley floor over a dashed
   guide of the whole route; cairns pop up as it passes.
2. Follow it up the valley — a pin runs the trail; a crane rides a smoothed copy of the trail from the front-left, rising
   and tilting down as the pin climbs the switchbacks to the saddle.
3. Drop a curtain below it — the curtain falls from the trail to the base level, column by column; the ground in front
   of it turns to glass only where the curtain is (an x-ray window), the rest of the model stays solid.
4. Flatten it: the profile — (wow) each column lifts off on an arc and lands at its chart station; the ribbon leaves the
   mountain and straightens into the profile while the camera comes round to face it.
5. Steepest part, in red — the chart fills the frame; its red stretch pulses and the matching switchbacks glow red on
   the model behind.

**Good for.** Elevation / route / gradient explainers (hikes, cycling stages, roads, rail grades, pipelines), "turn a
path on a surface into a 2D chart" ideas, any cross-section of a surface along a curve, comparing difficulty along a route.
**Avoid for.** Real routes that must be accurate (the land and trail are invented), flat terrain (no profile to show),
very long routes (the chart compresses distance), dark moody pieces (the look depends on a bright table and raking sun).

## Files
| file | what |
|---|---|
| `spec.js` | palette, lights (low sun front-left, hemisphere, fill), materials, terrain bands / contour knobs, trail and curtain knobs, caption, sound levels |
| `terrain-plan.js` | **planner (Node-safe)**: `MODEL`, `TERRAIN` (ridge + saddle notch + apron + buttresses + ridged noise, smooth trail corridor), `heightAt`, `buildTrail()` (least-cost path: grade, steepness and turn costs; Chaikin; 481 stations; grade classes and runs; red stretch; cairns), `CHART` + `chartX/H/Y/Z`, `TIMES`, `drawS`, `pinS`, `ghostAt`, `columnAt(TR, i, t)`, `pulseAt`, `SHOTS` + `makeCamera(TR)` → `camAt(t)`, `planEvents(TR)`, `fingerprint(TR)` |
| `style.js` | `createStyle(stage)`; props below; `aim(t)` sets the camera from `camAt(t)` and renders the x-ray mask |

## Props (`style.props`)
| prop | what | per-frame |
|---|---|---|
| `table()` | 60 m plane, faint noise texture | — |
| `model()` | terrain grid (260 x 168) + side skirts in one mesh, depth pre-pass + colour pass (contour shader, x-ray mask), walnut plinth, base-level plane | `update(t)`: x-ray level, draw order |
| `trail()` | dashed guide, bold ink (draw-on), red-stretch overlay (screen-space lines) | `update(t)`: ink progress, guide fade, red pulse |
| `cairns()` | 9 cairns x 3 stones, one InstancedMesh | `update(t)`: pop-in as the ink passes |
| `pin()` | white stem + orange head | `update(t)`: position on the trail, scale in/out |
| `curtain()` | one quad strip (2 vertices per station), custom unlit-ish shader (slope colours, hem, seams, elevation lines, pulse), depth pre-pass + colour; a twin in the mask scene | `update(t)`: every column from `columnAt` |
| `chartRail()` | walnut stand under the chart | `update(t)`: grows in once the chart is flat |
| `caption()` | overlay plate, one line, rolling change | `show(labelAt(t))` |

**The x-ray window.** `aim(t)` renders the curtain alone (white, double-sided) into a quarter-resolution target after
the camera is set; the terrain shader reads it at `gl_FragCoord` and multiplies its alpha by `ghostAt(t)` there. While
the window is open (5.4–12.1 s) the curtain (pre-pass + colour) draws BEFORE the terrain (pre-pass + colour, front
surface only); afterwards the order flips so the translucent chart blends over the solid model.

## Sound palette
Pad bed (110 Hz, 750 Hz cut-off) and a long low whoosh per beat for wind; a soft wooden clack per cairn as the ink
passes it; a boot-step tick every 0.2 m of the pin's run (alternating pan); a cloth swish (whoosh out) and a rustle for
the curtain drop; a whoosh in and a rustle for the peel; a paper fold snap + click when the last column lands; one low
marimba note (98 Hz) for the red stretch; two quiet camera whooshes. Every cue comes from `planEvents()` / `BEATS`.

## Tuning knobs
`TERRAIN` (ridge `front` width sets how cliff-like the range is; `ramp` is the only easy way up; keep the corridor
mask or the noise breaks the switchbacks), `TRAIL.cost` (`g0` target grade, `b` over-grade penalty, `s0`/`cs` cliff
penalty, `turn` = fewer, longer switchback legs), `TRAIL.classes` (green/amber/red thresholds) and `minRun`, `CHART`
(`w`, `E`, `lean`, `lift`), `TIMES.*`, `SHOTS.*`, `spec.terrain.*`, `spec.curtain.*`. Re-record `PLAN_HASH` in the
demo's scene.config.js after any planner change (the page throws if Node and Chrome disagree).

## Known limitations (seen, not hypothetical)
- The rock faces read as a steep, banded wall (a deliberately steep ridge front is what forces switchbacks); the
  contour lines make it look layered. A gentler front made the trail traverse in one diagonal instead of switchbacking.
- The trail's least-cost path is sensitive: small terrain edits move it, so the trail corridor is kept noise-free and
  the goal sits on a small col behind the saddle.
- The chart's horizontal axis is compressed (3.25 m for a 3.87 m trail) and its relief is about x3 the model's: honest
  in shape, not in scale.
- During the peel, columns that are in front of the terrain show the base-level plane, not the terrain, through their
  12 % translucency (the terrain is drawn after the curtain while the window is open). Not visible at normal size.
- The last columns swing high on their arc just before landing (about 11.0–11.7 s): a tall sliver at the right edge.
- In the chase's last second and the opening's top corners a little grey background shows beyond the model.
- Plan fingerprint is compared Node vs page (`PLAN_HASH`); the sound depends only on planner times.
