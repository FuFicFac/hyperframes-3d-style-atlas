# Paper tear (`paper-tear`)

**Look.** Two maps of the same invented harbour town, one on top of the other. On top, an engraved antique paper chart
in the collage-atlas manner (warm off-white grained paper with mottling and foxing, black ink only: a firm coastline,
six waterline echoes, ruled sea, diagonal land hatching, a dashed graticule, a graduated border, wide-tracked serif
names, italic water names, a compass rose, hatched town blocks and hill hachures). Beneath it, lying 0.5 units lower, a
charcoal slab map of the same place: sea `#262626`, land a shade lighter, the same coastline as a faint grey outline,
glowing sky-blue right-angle cable and pipe routes (bright pale core + gaussian halo, 4.6 px), small dark node blocks
whose top outlines glow, and small heavy condensed caps labels. The chart is TORN away in strips: each torn edge is a
band of bright white fibre with carved irregular teeth and hair-fine fuzz; the freed strip bends round a moving fold,
lies back over itself rising away with its pale underside up (the print shows through, mirrored), then lifts off and
slides out of frame; torn edges and curls throw real shadows onto the dark map; the lines wake just behind the tear
front so the light follows the rip. One accent only, the sky-blue glow (also the FIG tag and two cut-out squares). The
collage kit of the family stays on top: a torn caption card whose serif line types on, cut-out "ransom note" letter
squares with real shadows, a felt-pen dashed line. The town (PORT ELMARA), its quays and every label are invented.
Original work in the manner of news-explainer map graphics: no wordmark, no series name, no title card.

Motion type: precomputed tear paths with art-directed timing. `tear-plan.js` builds the invented coast (seeded midpoint
displacement), bakes ONE coast distance field shared by the chart and the under-map, draws three seeded tear lines
(wander + random-walk zig-zag + fine wobble) and gives each strip a fold schedule u(t) (a monotone cubic through keys:
a slow creep, a quick start, then even speed). The peel is a closed-form cylinder bend in the vertex shader (radius R,
bend angle theta, then a straight tail), the lift-off an accelerating translation after the strip is torn through
(tDone, rounded to 0.01 s). Every under-map vertex carries a switch-on time = max(wake, draw): wake = when the fold has
passed that x by R (+0.06 s), draw = start + arc length / speed for drawn routes; node boxes light at planned times.
Nothing is simulated: no paper physics, no gravity; the tear speed and curl are stylised.

## Files
| file | what |
|---|---|
| `spec.js` | STYLE_SPEC: palette, light rig (key from the NE so curls shadow into the gap), the engraving (`sheet`), the tear (`tear`: R, theta, fibre band, teeth, aged edge), `pen`, `slab`, `glow` looks, `node`, `underLabel`, `square`, fonts, caption, sound levels. |
| `style.js` | `createStyle(stage)`: the props below. |
| `tear-plan.js` | THREE-free planner (`style.plan` / `style.motion`), imported by the page AND by `scene.config.js` (camera, gates, SCORE). |

## Planner (`tear-plan.js`)
| call | what |
|---|---|
| `makeSheet({ W, H, h0 })` | sheet units (x east 0..W, y north 0..H), world mapping, paper height above the slab. |
| `makeCoast({ seed, quays })` | invented port: mainland with a walled harbour front, straight quays, a hooked mole, an offshore island and islet, a river and a lake (land and water rings). `landAt`. |
| `bakeCoastField(coast, rect)` | scanline land mask + Felzenszwalb EDT + exact segment distance near the coast; signed distance + hatch angle. 1800 x 1240 cells in ~0.35 s. |
| `tearLine(o)` / `sampleLines` | a jagged tear y = f(x) and its smoothed twin (the pen follows the smooth one); sampled to a half-float texture (y - y0). |
| `stripPlan(defs, { W, R })` | per strip: `fold(t)`, `tDone`, `liftAt(t)`, `expose(x)`, `frontX(t)`, `ripStart`. Throws if a strip never tears through. |
| `makeWake(o)` | `wake(x, y)`: the band from the tear lines -> its strip's `expose(x)` + delay; the island band never wakes; outside the sheet a late wave. |
| `routesPlan(defs, wake)` | orthogonal routes densified to 0.5 units with per-vertex switch-on times. |
| `squaresPlan`, `monotoneCurve`, `solveTime`, `fingerprint` | cut-out squares table (accent paper by index); schedules; Node/page agreement hash. |

## Props (`style.props`)
| prop | what |
|---|---|
| `slab(field, { outside })` | the under-map ground: lit MeshStandard (receives the paper's shadows), land tint and coast outline from the shared field; outside the sheet it stays plain charcoal until its wake wave. |
| `glow(paths, look, o)` | one instanced screen-space ribbon mesh: exact px widths, core + halo, MAX blending, per-vertex switch-on time with a short white flash at the fresh end (light following the rip, drawn routes growing). |
| `nodes(list)` | dark blocks (cast/receive shadows) + two glow layers on their tops: dim grey once exposed, sky blue when lit. |
| `underLabels(list)` | condensed caps printed on the slab, fading in at their time. |
| `paper({ field, lines, samples, bands, strips, print, penHead })` | four band meshes (column grids between tear lines, 0.2-unit columns); vertex shader = closed-form peel + lift-off; fragment shader = the whole engraving + print canvas (names, rose, town, hills) + felt-pen dashed line + torn-edge teeth / white fibre band / lip on every boundary already torn + deckled old sheet edge + underside with mirrored show-through; alpha-to-coverage edges; matching depth material for real shadows. `update(t)`. |
| `squares(rows)` | cut-out letter squares (black / white / sky paper, mixed system faces) that fall and slap down; real shadow-map shadows. |
| `caption(plans)` | overlay torn card (exact pixels) with a sky-blue FIG tag; one serif line typed per plan; always exactly one line. |

## Signature motion
- Beat by beat the paper is torn away: a fold rolls along a jagged line at even speed, the freed strip lies back over
  itself rising away, then lifts off and leaves the frame; what is left keeps a ragged white fibre edge and a shadow.
- The under-map wakes just behind each tear front (a white-hot fresh end, then sky blue); drawn cables grow at an even
  speed; node boxes light in order; the outer map lights in a late wave so the final wide is all glow.
- The camera sits 25 degrees off top-down, follows the rip, pushes into the opening, pulls back to the island.

## Sound palette (all from the plan tables)
- Paper room tone (a low warm `pad` + soft `paper` rustles); the lifting corner crackles in beat 1.
- Each rip: a train of dense `paper` bursts every 45 ms from the strip's rip start to tDone with pitch falling along
  the tear, a falling `whoosh`, a `thud` at the first tug, a `whoosh` as the strip lifts off.
- The electrical hum grows: one low `pad` layer (55 / 82 / 110 Hz) from each strip's rip start + a faint 120 Hz `buzz`.
- A `tick` as each drawn route starts, a `blip` per node box as it lights (quays rising in pitch), `penScratch` for the
  dashed line, `click` per typed character and `clack` per FIG, a `paper` slap + `thud` per square, a soft closing `chime`.
- Measured, never listened to (see the demo's RUN.txt).

## Tuning knobs
- `spec.tear`: `R` (curl radius), `theta` (bend angle: 150 degrees = tail rising at 30 degrees), `drift` (shear of the
  tail toward the camera; 0 reads best, a positive drift cancels the rise on screen), `fibre` (band width units / px
  floor), `teeth`, `aged`, `soft`.
- `spec.sheet` (engraving: echo, rules, hatch, grat, grain, print ppu, showThrough), `spec.pen`, `spec.glow`, `spec.slab`.
- Demo data in `scene.config.js`: tear lines (`LINES`), `BANDS`, strip fold keys and lift vectors (`STRIPS`), routes,
  nodes, labels, `PRINT`, squares, `VIEW_KEYS` / `TARGET_KEYS`. Changing anything that moves a wake or light time
  changes the hash: re-record `RUN_HASH` (`TEAR_RECORD=1`).

## Good for / avoid for
- Good for: "what lies beneath" stories — infrastructure under a city, the old map versus the new, hidden networks,
  before/after, a document hiding a second layer, any reveal that should feel physical and a little destructive.
- Avoid for: real geography (the port is a seeded invention), stories that need the top layer to stay whole, dense
  data on the paper, bright-throughout looks (the opened map is dark by design), tears in arbitrary directions (tear
  lines are graphs y = f(x); strips tear along x, left to right or right to left).

## Known limitations
- Strips are bands between tear lines that run across the whole sheet, so the "island" left at the end is a long torn
  band whose two ends are the sheet's old deckled edges, not a piece torn free on all four sides.
- The curl is a single-radius bend plus a straight tail (no gravity sag, no twisting); a strip torn right to left lays
  its tail over the caption card's corner in beat 4 for about a second.
- Beat 1 shows a teaser on purpose: the first strip's corner is already lifted and a short stub of the main cable glows
  under it (the under-map's only lit pixels before beat 2).
- Fibre teeth and fuzz are shader noise along x (sin-hash); they repeat their character, not their pattern, along an
  edge. Torn edges are anti-aliased with alpha-to-coverage (4x MSAA).
- Lines are screen-space pixels (they do not thicken in the close shots); lines do not cast shadows and are not darkened
  by the paper's shadow (they emit).
- The dark under-map plus engraving under a moving camera: the demo needs CRF 24.
