# Peg Lights (`peg-lights`)

One peg at a time. A black hex pegboard set into a bright teal plastic lightbox stands on a pale birch craft table
against a peach wall, a white tray of loose translucent pegs in front of it. Empty holes show a faint warm-white glow
from the lightbox (a dark bullseye with a bright centre). Pegs hop out of the tray, stop in front of their hole, push
through and light up in their own colour with a short flash, throwing a soft halo onto the black plastic. A curve
of orange, then rows of blue, then a fast fill while the camera pulls back: the dots were a sailboat on the sea at
sunset all along. The room lights go down and only the glowing picture is left. Bright toy palette (white, yellow,
orange, red, pink, violet, blue, navy, cyan), neutral tone mapping, modest bloom.

Demo: `131-peg-lights` — "One peg at a time" (15 s, 5 beats: A dark board full of holes / One peg, one dot of light /
Row by row, a shape grows / Step back: it's a picture / Lights off: only the glow). Wow: the pull-back in beat 4
(9.0–11.8 s) while ~1,390 pegs fill in around the camera.

Motion type: exact plan. Nothing is simulated. `pegs.js` gives every peg a colour (from an original pixel picture
drawn with a few shapes), an insertion time and a closed-form pose: a sine-eased hop from the tray (slow pegs) or an
outCubic drop from in front of the board with a small seeded slant (the rest), an outCubic push into the hole, a lit
ramp and an exponential flash. The fill rate accelerates by construction (rank r seats at t0 + T·sqrt(r)). The
lights-off is one eased ramp on the room lights, environment and background, with the peg emission and halos raised.
No claim about any real toy's dimensions; the pitch (12.5 mm) and peg shape are invented.

## Signature mechanic (`pegs.js`, Node-safe; `style.plan` / `style.motion`)

- `BOARD` (48 × 31 hex grid, odd rows offset half a pitch, pitch 12.5 mm), `ROW_H`, `FIELD`, `cellXY(i, j)`,
  `layout(spec.box)` → plate size + board centre height (shared by the style and the demo's camera code).
- `PICTURE` + `pictureColor(i, j)`: sky bands with a hex dither, seeded stars, two cloud streaks, a setting sun (white
  core, yellow disc, orange rim), a broken sun path on alternating blue/navy sea rows with cyan glints, a red hull, an
  orange mast, a white mainsail and a yellow jib. Only `+ * / sqrt` and comparisons, so Node and Chrome agree.
  `asciiPicture()` prints it in Node.
- `createPlan(cfg)` → `{ cells, rim, rowCells, rest, events, counts, pegAt(c, t), litAt, seatedCount, focus }`.
  Order: the sun's rim by pseudo-angle (dx/d, exact) — the first `slow.length` hop from the tray one at a time —
  then `rows.n` sea rows under the sun (row by row, left to right), then everything else as a jittered wave out from
  the first peg.
- `events`: lift, fly, push, light (slow pegs), tick (rim + rows), patter (fill, binned at 1/20 s) + extras →
  SCORE via `kit/schedule.scoreFromEvents`. `fingerprint(plan)` is recorded in the demo and checked in Node and the page.

## Props (`style.props`)

| prop | what |
|---|---|
| `room()` | peach wall, birch table (wood texture), white tray with 70 instanced loose pegs; `userData.setLevel(k)` dims lights, environment and background |
| `pegBoard(plan)` | teal frame + back box + plinth, the board plate (one shader: holes, chamfer ring, backlight, satin sheen, halos from a cols × rows DataTexture through a compact 5 × 5 kernel), one InstancedMesh of pegs with a custom shader; `userData.update(t, dark)` |
| `caption()` | overlay plate (bottom-left, fixed), one-line labels rolling up between beats; `userData.show({ a, b, u })` |
| `pegGeometry(segs)` | lathe peg: shaft, flange, domed head; axis +z, z = 0 at the board face |

## Sound palette

Pad bed (147 Hz, maj9, low-pass 900 Hz). Tick + soft whoosh as a peg leaves the tray, short whooshes for each slow
flight, click + clack on each push, a marimba note as each slow peg lights (rising pentatonic), ticks with every fourth
peg a soft marimba for the rim and rows, a binned tick patter that thickens with the fill, a low whoosh and a riser
under the pull-back, a switch clack + thud when the lights go off, a chime as the glow takes over. Measured, not listened to.

## Tuning knobs (spec.js)

`pegColors`; `board.hole`, `rim`, `surface`, `sheen`, `back`/`backDark` (empty-hole light), `halo`/`haloDark`, `haloR`
(must stay < 2 pitches: the shader reads a 5 × 5 neighbourhood); `peg.head`, `headH`, `shaft`, `emit`/`emitDark` (keep
≤ ~1.6), `flash`, `flashT`, `ambient`; `dark` (t0, t1, room level, bloom); `box` (margin, border, depth, base);
`room.tray`; `caption`. In the demo: the `slow` seat times, `rim`, `rows`, `fill` windows and flight times.

## Good for / avoid for

- Good for: anything built from many small parts (pixels, data points, votes, tokens, training examples), "zoom out to
  see the pattern" reveals, progress that accelerates, image formation / resolution, crafts and toys, cosy night moods.
- Avoid for: smooth gradients or fine detail (the grid is 48 × 31), photographic content, bright daylight endings (the
  look peaks in the dark), anything that needs readable text made of pegs (too coarse).

## Known limitations

- The board is upright and the hero is head-on; the satin sheen is a fake window term, not a real reflection.
- Halo is a compact kernel per hole (no light leaking further than two pitches); bloom adds the rest. The fully lit
  board in the dark is a little hazy (bloom + halos); the white sun core reads as one bright blob.
- Pegs are axis-aligned in flight (no tumble), and a peg never collides with a neighbour in flight (not checked; the
  fill comes from in front, which hides it).
- 1,488 instance matrices + a 48 × 31 texture are rewritten every frame (cheap at this size; not meant for 10k+ pegs).
- Never watched in motion by the author; audio measured, not heard.
