# Slide Puzzle (`slide-puzzle`)

One gap moves everything. A chunky walnut tray (rounded outer corners, bevelled rim 6 mm above the tiles) sits on a
pale birch desk and holds a 4 × 4 grid: fifteen square beech tiles with rounded edges and one empty cell that shows the
tray's dark green felt floor. One bold picture is painted across the tiles: a sunrise over two hills in four flat
colours (pale sky blue, orange-red sun and rays, light green back hill, deep green front hill), drawn once into a
2048 px canvas atlas. Each tile samples its own window of the atlas from its object-space position, so the paint stays
on the tile while it slides, wraps a little over the rounded top edge, and leaves the sides as bare beech grain. Each
tile also has its number engraved in its top-left corner: pale wood showing through the paint, with a dark wall on the
shadow side. The light is warm daylight: one soft-shadowed key from the upper left and a hemisphere fill. Neutral tone
mapping; the light levels are kept low enough that the paint colours stay below the tone curve's compression knee.
Soft shadows fall in the 6 mm gaps between tiles. Captions sit on a navy overlay plate with an amber edge and a tiny
3 × 3 puzzle icon.

Demo: `190-slide-puzzle`, "One gap moves everything" (15 s, 5 beats):
1. Fifteen tiles, one gap
2. Only a neighbour can move
3. The gap does the walking (the storyboard has "So the gap does the walking", which is 27 characters; the leading "So"
   is dropped to meet the 26-character limit)
4. Rows slide two at a time
5. One gap moves everything

Wow: beat 5. The last tile slides alone from 11.5 s, clicks home at exactly 12.0 s, and the sunrise is whole with the
gap bottom-right. A light band then sweeps diagonally across the picture (12.35–13.75 s) as the camera settles into a
three-quarter hero.

Motion type: exact solved move list, art-directed easing and staging. The puzzle logic is exact. The planner scrambles
the solved board with 34 seeded legal gap moves (8 kept in rows 2–3, 8 in rows 1–3, 18 anywhere). It then solves the
result with a three-stage IDA* search using an admissible Manhattan-distance heuristic: tiles 1–4 home; then tiles 5–8
with the gap kept out of row 0; then the rest with the gap kept in rows 2–3. The 28 moves (13 + 9 + 6) end solved, and
every move slides a tile into the adjacent gap; both are asserted. Each stage is optimal for its own sub-goal; the
whole solve is not a shortest solution. Each slide is a closed-form ease
`(1 − cos(0.72πu)) / (1 − cos(0.72π))`: it starts from rest and still has speed at the stop, which is the "click". The
leading-edge lift (3.2° for single moves, 1.2° in pushes, about the trailing bottom edge) and all timings are
art-directed. A push is a straight run of two or three same-direction gap moves played overlapped. The tiles share one
displacement curve, so they keep their spacing and never touch. Friction, contact and real hand speeds are not modelled.

## Signature mechanic (`puzzle-plan.js`, Node-safe; `style.plan` / `style.motion`)

- Board: cell = row × 4 + col; row 0 = the top of the picture (far side of the tray); `SOLVED` = 1..15 then the gap.
- `scrambleWalk(seed, phases)`: legal gap moves from solved; no immediate undo; `minRow` per phase.
- `idaStar(board, { tiles, minRow })` and `solveStaged(board)`: the three-stage search. The fixed neighbour order
  (up, down, left, right) makes the result identical in Node and Chrome.
- `createPlan(cfg)` returns `{ start, states, moves, groups, M, stages, lockState, lockTimes, solvedAt, trailCells,
  tileAt, gapAt, stateAt, outlineLevel, trailAt, glintAt, sweepAt, events }`.
  - `cfg.timing.singles`: one move per slot, with an optional `outline`: `"neighbours"` outlines every tile next to the
    gap, then only the mover; `"mover"` outlines only the mover. Slots can also set `trail`.
  - `cfg.timing.runs`: straight runs merge into pushes, at accelerating start times.
  - `cfg.timing.last`: the final move, alone, ending at `t1`.
- `tileAt(tile, t)` returns the fractional cell, the lift (0..1) and the move direction. `gapAt(t)` is the continuous
  gap position, which moves opposite the tile or push. `lockTimes`: the moment each of rows 0 and 1 is complete for
  good (the staged search guarantees they stay locked).
- `events`: slide, click (with column, group size and push index), outline, lock, solved and sweep. These become the
  SCORE through `kit/schedule.scoreFromEvents`.
- `fingerprint(plan)` is recorded in the demo and checked in both Node and the page.

## Props (`style.props`)

| prop | what |
|---|---|
| `room()` | birch desk (woodTexture) + contact shadow under the tray |
| `tray()` | walnut rim: an extruded rounded square with a square pocket (bevel offset inward, so the pocket walls stay at nominal size) + felt floor (noise texture) |
| `tiles(plan)` | 15 RoundedBox tiles. Each has its own clone of the tile material: atlas window, amber outline band with dark edges, row-lock glint, diagonal light sweep, all in one `onBeforeCompile` patch with a shared program key. `userData.update(t)` sets every pose from `plan.tileAt` |
| `trail(plan)` | instanced dots (white rim, dark core) along the gap's path for the `trail` moves, revealed by `plan.trailAt(t).s`; the start dot is larger |
| `caption()` | overlay plate (bottom centre, fixed); one-line labels roll up between beats |
| `pictureCanvas()` | the 2048 px picture atlas with engraved numbers |

## Sound palette

A warm, low pad bed stands in for room tone. Each move gets a low, grainy rustle for the wooden slide (pitch by column),
then a clack plus a short woody marimba tock at the stop, also pitched by column. A push gets a heavier slide and a
louder clack. A faint tick sounds when amber outlines appear. A rising marimba figure runs across the pushes of beat 4.
A soft chime marks each row lock. When the puzzle is solved, a small major chord plays (marimba arpeggio + plucked
triad), followed by a quiet swell and sparkle under the light sweep. Measured, not listened to.

## Tuning knobs (spec.js)

- `puzzle`: pitch, tile size and gap, thickness, edge radius, tray clearance, border and rim height, lift angles.
- `picture`: sun position and radius, ray count and width, hill control points, number cap and inset.
- `outline`: band position and width, dark edge, glow.
- `glint` and `sweep`: level, width, direction.
- `trail`: dot spacing, size, opacity, start-dot scale.
- `palette`, `lights` (keep them low: the tone curve flattens bright paint), `caption`, `sound`.

In the demo: seed and scramble phases, slot times, run window and acceleration, trail window, shots.

## Good for / avoid for

- Good for: "one constraint drives everything" ideas, search and planning (states, moves, heuristics), sorting or
  rearranging until a picture emerges, step-by-step problem solving, toy and craft product shots.
- Avoid for: large boards (the per-tile material and the 2048 atlas are sized for 4 × 4), photo pictures (the atlas
  is meant for bold flat shapes), dark moods, anything needing a real brand or a real puzzle's artwork.

## Known limitations

- The near-top-down shot of beat 3 cannot fit a square tray into 16:9 at full width. It shows rows 0–2; the bottom row
  sits under the caption and the frame edge.
- Trail dots float just above the tile tops, so the dot in the empty cell hangs about 3 cm above the felt. They read
  correctly top-down but would look odd from a low angle.
- Tiles never touch, so the "click" is in the sound and the ease, not in any contact.
- The paint is a texture: no brush texture, no chipping.
- The glint and sweep are emissive adds in the tile shader, not real lights.
- Never watched in motion by the author; audio measured, not heard.
