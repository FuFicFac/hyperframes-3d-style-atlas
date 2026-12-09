# Style plans 188–190: three regular styles (written 2026-12-08, run 11)

The owner asked on 2026-12-08 to go "back to the original thing": three more regular atlas styles, to reach an even 190.
One agent builds one style, all three at once, on the M1 MacBook Pro, straight onto Panther. Builders: Opus 5.5, extra-high.

## Run 11 rules

- Paths, write rules, no wrapper, captions, planner and done list: "Run 8 rules" in `STYLE-PLANS-166-175.md`. Ignore
  that file's map-specific bullets (Geography, "must be a 3D map object"): these three are not maps.
- Topic, labels, no hands or brands, fill the frame, signature reads at 640 px, reveals hidden before their beat:
  "Run 7 rules" in `STYLE-PLANS-150-165.md` (its paths and wrapper are superseded: build on Panther, call node directly).
- **Topic = the object or craft itself**, built as storyboarded: beat times, labels word for word. Every label is
  26 characters or fewer. Caption: bold, cap height ≥ 3 % of frame height, on a contrasting plate, ONE fixed region,
  never in the top-left 140 × 110 px, exactly one visible at every instant from 0 to 15 s.
- **No brands.** Do not use any toy, puzzle or product trade name anywhere.
- Numbers on screen must be true of the scene (assert them in the planner) or carry a visible "SAMPLE" tag.

| # | id | Demo title | Signature mechanic | Motion type |
|---|---|---|---|---|
| 188 | ant-farm | Dig once, follow forever | tunnels are dug grain by grain through sand between two glass panes, and a trail forms | Precomputed dig plan |
| 189 | nixie-tubes | Ten digits, one glows | glass tubes each hold ten stacked wire numerals; one cathode glows orange at a time | Exact plan |
| 190 | slide-puzzle | One gap moves everything | fifteen wooden tiles and one gap in a tray; every move is a slide into the gap | Exact solved move list |

Beat starts are 0.0 / 3.0 / 6.0 / 9.0 / 12.0.

---

## 188 · ant-farm — "Dig once, follow forever"

**Look.** A thin upright habitat: two glass panes in a pale wooden frame on a bright desk, filled with sand in three
soft colour bands (pale gold, ochre, rust) so depth reads. Seen nearly front-on with a slight angle so the glass
thickness, reflections and the gap between the panes show. Tunnels are dark-edged hollows with lit back walls; loose
grains pile into little mounds on the surface. The diggers are tiny simple ants (three dark ellipsoids, six legs as
thin lines), never close enough to be characters. Bright, warm, daylight.

**Mechanic and planner.** `dig-plan.js`: a seeded tunnel network on a 2D lattice inside the slab: one entrance shaft,
branching galleries, three chambers (one a food store with pale seed dots). Each tunnel cell has a dig time; ants walk
the already-dug graph to the frontier, remove one cell, and carry a grain back up to the surface mound (mound height =
grains carried: assert conservation). After a food source is "found" near the surface at beat 4, the shortest path
from entrance to store is computed and the ants' routes converge on it: traffic per edge rises on that path and falls
elsewhere (a table, not a simulation in `renderAt`). The sand is one mesh or texture with the tunnels carved by a mask
from dig times, so every frame is a pure function of t.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | Sand between two panes | Slow drift across the full habitat; one ant already breaks the surface. |
| 2 | 3.0 | One shaft goes straight down | The entrance shaft deepens cell by cell; grains rise to a mound on top. |
| 3 | 6.0 | Then it branches | Galleries fork left and right; three chambers open; camera pushes in on a fork. |
| 4 | 9.0 | A store room fills up | Seed dots collect in one chamber; ants pass each other in the tunnel. |
| 5 | 12.0 | Every ant takes the same road | Wide: the shortest path glows faintly warm with traffic; side tunnels sit empty. |

**Camera.** Near front-on, 8–15° yaw drift for parallax through the glass, one push-in, final wide filling the frame
with the habitat. **Sound.** Soft room tone; tiny dry ticks per dug cell (from the dig table), a grain patter for
mounds, a gentle rising marimba figure as the path forms. **Wow.** Beat 3: the tunnels forking through the banded
sand in cross-section. **Watch out for.** Ants too small to see (at least 14 px long at 1080p in wides) or too
creepy in close-up (keep them simple); sand grain noise shimmering and bloating the MP4 (soft, low-frequency);
glass invisible (edge highlights and one soft reflection streak). **Differs from.** terrarium, cross-section,
percolation, differential-growth, sandcastle, dollhouse-cutaway.

## 189 · nixie-tubes — "Ten digits, one glows"

**Look.** Six glass display tubes in a row on a dark walnut base with brass collars, on a dim workshop bench. Inside
each tube: a fine hexagonal wire mesh in front and ten thin wire numerals 0–9 stacked one behind another, a few
millimetres apart, so unlit digits are visible as faint grey wires. The lit numeral glows orange-red (`#ff7a2a` core,
soft halo) with a faint violet haze near the base, and reflects in the glass and on the wood. Dark by design: allowed
because the subject glows; the tubes fill the frame and the glass, base and unlit wires are still clearly lit by a
soft key.

**Mechanic and planner.** `tube-plan.js`: numerals as wire polylines (built in code, one stroke set per digit, at ten
depths); a digit table per tube over time. Switching is not a fade: the old cathode's glow dies in about 60 ms while
the new one strikes, and because the numerals sit at different depths the lit shape visibly jumps forward or back.
The count shown is a plain counter: it runs 000000 upward at a rising rate and lands on **000190** exactly at 12.0 s
(the planner asserts the final value; it is the number of styles in this atlas, and STYLE.md says so). A side view in
beat 2 shows the stack. Glow intensity, halo and reflections are functions of the digit table.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | Six glass tubes, warming up | Push along the row as the tubes strike one by one, each showing 0. |
| 2 | 3.0 | Ten wire digits, stacked | Three-quarter close-up of one tube: the ten numerals in depth; 1, 2, 3 light in turn, front to back. |
| 3 | 6.0 | Only one glows at a time | Front on: the last tube counts quickly; the glow hops between depths. |
| 4 | 9.0 | The count carries left | Wide on all six: tens and hundreds tick over as the units roll. |
| 5 | 12.0 | One hundred and ninety | The count stops on 000190; the camera settles; halos breathe once. |

**Camera.** Low and close, slow dolly along the row, one orbit to three-quarter view, final front wide with all six
tubes across the full width. **Sound.** Faint mains hum, a small glassy tick per digit change (pitch by tube, from the
digit table), a soft strike per tube in beat 1, a warm chord at the stop. **Wow.** Beat 2: seeing the ten stacked
wire numerals with one lit in the middle of the stack. **Watch out for.** A black frame with small orange digits
(tubes at least 60 % of frame height; lift the ambient light); glow blowing out to a blob (wire shape must stay
readable); mesh moiré (coarse mesh, kept still); fast digit flicker in beat 3 aliasing with 30 fps (change no faster
than every 3 frames). **Differs from.** neon-sign, split-flap-board, flip-dot, plasma-globe, oscilloscope, crt-retro.

## 190 · slide-puzzle — "One gap moves everything"

**Look.** A chunky wooden tray on a bright desk holding a 4 × 4 grid: fifteen square beech tiles with rounded edges
and one empty space showing the tray's dark felt floor. Each tile carries a piece of one picture painted across all of
them: a simple bold sunrise over hills in four flat colours (drawn in code), plus a small engraved number in its
corner. Warm daylight, soft shadows in the gaps between tiles, visible wood grain. Tiles slide with a tiny lift of
the leading edge and stop with a click against their neighbour.

**Mechanic and planner.** `puzzle-plan.js`: start from the solved board, apply a seeded scramble of legal moves, then
solve it with a real search (IDA* with Manhattan distance, or simply play the scramble backwards with redundant
moves removed) to get an exact move list of 24–32 moves that ends solved; assert the final board is solved and every
move slides a tile into the gap. Move start times are an eased schedule: slow single moves in beats 2–3, runs of two
or three tiles pushed together in a row in beat 4 (a row push is several legal moves played overlapped), all finished
by 12.0 s. Tile position is a closed-form ease between cells from the move table. A thin amber outline marks the tile
about to move in beats 2–3.

| Beat | t | Label | Picture |
|---|---|---|---|
| 1 | 0.0 | Fifteen tiles, one gap | Drift over the scrambled tray; the picture is in pieces; one tile slides at once. |
| 2 | 3.0 | Only a neighbour can move | Push in on the gap: its neighbours outline in amber, one slides in, the gap moves. |
| 3 | 6.0 | So the gap does the walking | Top-down: a faint dotted trail shows the gap's path as tiles shuffle round it. |
| 4 | 9.0 | Rows slide two at a time | Faster: pairs and triples push together; the top rows of the picture lock in. |
| 5 | 12.0 | One gap moves everything | The last tile clicks home; the sunrise is whole; the gap sits bottom-right; a soft light sweep. |

**Camera.** Oblique 35–45° wide, push to the gap, near top-down for beat 3, final three-quarter hero with the tray
filling the frame. **Sound.** Room tone; a wooden slide and click per move (pitch by column, from the move table), a
rising pattern in beat 4, a small major chord when solved. **Wow.** Beat 5: the last slide completing the picture.
**Watch out for.** The picture unreadable when scrambled AND when solved (bold shapes, strong colour); the tray small
in frame; tiles interpenetrating during row pushes; a solve that finishes before 12 s or after it. **Differs from.**
tessellation-morph, mosaic, toy-brick, marquetry, split-flap-board, flip-dot.
