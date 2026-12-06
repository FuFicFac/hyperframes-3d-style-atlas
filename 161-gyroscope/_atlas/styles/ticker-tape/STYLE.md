# Ticker Tape

**Look.** A brass ticker machine under a glass bell on a polished mahogany plinth, standing on a dark green leather desk
(gold-tooled border) against a cream wall in daylight. Inside the bell: a brass type wheel whose rim carries 29 mirrored,
inked 5x7 type faces, a steel platen under the tape, two copper coils with a steel armature, a gear on the axle and a
small inking roller. A cream paper tape runs from a reel on the right, under the wheel, out through brass-framed slots in
the glass, along a brass reading bar, over a roller and down into a black wire basket heaped with earlier tape, some of
it spilling over the rim across the desk. Violet stamped lettering on the paper. A cloth wire on the desk carries glowing
amber pulses into the plinth. Neutral tone mapping, bright; bloom only on the pulses.

Motion type: exact plan (constant tape speed, one letter per pitch, stamp times and integer wheel steps from the text) with
an art-directed closed-form heap and drape; the wire pulses are a stylised picture of the signal, not a physical model.

**Good for:** news / feed / message-stream explainers, "how text travels" stories, telegraph and early-communications
history, anything where words arrive one at a time and accumulate (logs, transcripts, streams).
**Avoid for:** prices, tickers with numbers that could read as financial advice, long paragraphs (one 5x7 line only),
non-Latin text (the 5x7 font is uppercase A-Z plus a few marks).

## Planner: `tape.js` (Node-safe, no THREE)

- `GEOM` — all fixed geometry (tape height and width, pitch, wheel, bell, reel, bar, roller, basket, wire points).
- `createPlan({ speed, live, filler, duration, loopLen })` — paper coordinate `F(t) = F0 + v t`; letter k at
  `m_k = (k + 1/2) pitch`, stamped at `tau_k = (m_k - F0) / v`; `wheelSteps(t)` (cumulative integer glyph steps, eased
  spin that stops before each stamp), `platen(t)`, `armature(t)`, `pulses(t)` (one per non-space letter, arriving
  `WIRE_T` s before its stamp), `events()` (stamp + spin cues for SCORE), `Mtop(t)` (newest heap point).
- `buildHeap()` — the heap as a table by paper coordinate: a stretch on the desk, over the front rim, then integrated
  loops (`dphi/da = 1/r`) shrinking toward the top (a mound), tilted ribbons. Landed tape never moves; the heap grows at
  its newest end (`drawRange` up to `Mtop(t)`, last vertex moved onto the exact landing point each frame).
- `drapeFrame(plan, s, t)` / `drapeLanding(plan, t)` — reel -> head -> bar -> quarter turn over the roller -> a cubic
  Hermite fall that arrives along the heap's tangent.
- `fingerprint(plan)` (integer/table data; Node and page compare it), `liveString(plan, t0, t1)`.

## Props (`style.props`)

| prop | what | time hook |
|---|---|---|
| `room()` | leather desk with gold double rule, cream wall | — |
| `machine(plan)` | plinth, brass plate, upright, axle, gear, type wheel (atlas rim texture + bump), guide rails, platen, coils, armature, binding posts, fresnel glass bell, slot frames | `update(t)`: wheel angle from `wheelSteps`, platen lift, armature kick |
| `reel(plan)` | paper roll with ring-textured sides on a brass stand | `update(t)`: turns by `F(t)/r` |
| `readingBar(plan)` | brass bar with lips, two posts, roller with a mark | `update(t)`: roller turns |
| `basket()` | wire basket (instanced rods, rings, cross wires) | — |
| `signalWire(plan)` | cloth wire tube with up to 12 emissive pulses (uniform array) | `update(t)` |
| `tapeRun(plan)` | drape ribbon + heap ribbon, one paper material each | `update(t)` |
| `caption()` | overlay plate: a cream tape strip with torn ends; labels slide right-to-left like a crawl | `show({ a, b, u })` |
| `glyphAtlas()`, `paperMaterial(plan, mode)` | the 5x7 atlas (8 x 4 cells, 72 x 88 px) and the paper shader | — |

**Paper shader:** per pixel, paper coordinate `m` (`F - s` on the drape, `u` on the heap) -> character index
`k = floor(m / pitch)` -> glyph from a `DataTexture` (one byte per character) -> atlas sample with `textureGrad` on the
continuous coordinate (no seams at cell edges) -> inked only if `m_k <= F(t)` and on the front face. All derivatives are
taken before any selection (style-authoring §5).

## Sound palette

`clack` per stamped letter (pitch from the glyph), soft `tick` when the wheel spins, faint `blip` as each pulse leaves the
far end of the wire (beat 1), low `hum` motor bed, warm `pad`, `whoosh` on camera moves, `chime` + `paper` rustle at the
heap reveal. All from `plan.events()`.

## Knobs (`spec.js`)

`tape.inkSpread / inkMottle` (stroke fill), `tape.env` (environment on the matte paper — above ~0.5 the ink washes out),
`tape.edgeShade`, `wire.pulseLevel`, palette `ink / paper / brass / desk`, `caption.*`, `sound.*`. Geometry in `tape.js GEOM`.

## Limitations (hit while building)

- Bright paper plus bloom washes dark ink to grey: keep bloom `threshold` >= 3.5 with this light rig; the ink coverage is
  sharpened (`smoothstep`) because the atlas peaks near 0.85 after filtering and 15 % of bright paper turns violet grey.
- The 5x7 lettering reads as dot-matrix stamped type, not a serif type face. Type wheel faces are small at wide shots.
- The heap ribbons intersect each other (a tangle, not a simulation); ribbons are zero-thickness paper.
- The fall from roller to heap has a fixed credited length; its letters stretch slightly as the landing point moves.
- The glass bell is a fresnel shell without refraction; in the macro shot its near side adds a pale haze.
- The wheel turns forward only, by whole glyph steps; spin speed is art-directed (up to ~1 turn in 0.13 s).
