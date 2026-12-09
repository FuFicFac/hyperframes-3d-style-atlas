# Relief Atlas (`relief-atlas`, style 176)

**Look.** News-explainer map graphics as a physical object: a pale paper-grey atlas sheet with soft mottled
drafting-paper blotches and a faint curved (conic) graticule, and one invented island standing 2.6 cm proud of it as
crisp shaded relief: cream land, a jagged mountain spine and low southern hills (ridged multifractal noise in each
range's own frame), smooth lowlands, a thin printed slate-blue river in a carved valley, a thin dark coast edge, a
hairline cast shadow from a low sun at the upper left. The hillshade is real light on boosted normals (the normals see
the relief 2.4x steeper than the geometry), so it stays crisp at 640 px. A near-black border (6 px) on a pale casing,
led by a small dark pen nib, draws coast to coast and lands on white beads. Each side then takes ONE tint laid under the light (terracotta north,
slate navy south), so the relief still shows through; two-scale white heavy condensed caps float a few centimetres above
the relief with soft baked shadows. The beat caption is the same heavy condensed caps on a flat charcoal plate with a
sand step-numeral chip, bottom-left over open paper. Neutral tone mapping, light vignette, no bloom, no grain.

Motion type: exact plan over seeded terrain. The island, relief and river are seeded fields; the border is a
least-cost path (Dijkstra, 16 directions, 2.5 cm grid, computed once at load) whose step cost falls on the spine's crest
line and the river's valley floor and rises with side slope and near the coast; Chaikin + Gaussian smoothing, both ends
extended to the exact coast. Every motion (sun swing, pen at even 3D speed, bead pops, tint cross-fades, label fades and
rises, the north stepping back, the amber pulse) and the camera are closed-form functions of t with hand-set
(art-directed) timings in `TIMES` / `SHOTS`. Nothing is simulated.

**Invented land, stylised.** No real place, border, river or name; `ARVENTA` and `OSTRIL` are invented. Relief is
exaggerated as on any raised-relief model (up to ~0.3 m on a 6.6 m island). No numbers on screen except step numerals.

**Demo.** `176-relief-atlas`, "One line, two sides", 15 s, beats 0 / 3 / 6 / 9 / 12:
1. An island, drawn in relief — the low sun swings from the west to the north-west while the camera drifts in.
2. A border draws across it — (wow) the camera drops into a low pass that follows the pen; the line climbs from the
   west coast onto the jagged crest, rides it, drops at a col into the river valley and runs to the east coast; a
   white bead pops at each coast.
3. North takes one colour — the north cross-fades to terracotta; ARVENTA fades up with a small rise.
4. South takes another — the south cross-fades to slate navy, OSTRIL arrives; the north steps back toward a quieter tone.
5. One line, two sides — the camera lifts to the whole island, the north returns to full, the border pulses once in amber.

**Good for.** Territory, sovereignty, "which side is this land on", frontiers that follow watersheds and rivers,
partition and secession explainers, any "a line divides a place" story on invented or generic land.
**Avoid for.** Real borders or coastlines (everything is procedural and invented), flat or tiny places (the look
depends on relief), more than three regions (one tint each, colour is rationed), dark pieces.

## Files
| file | what |
|---|---|
| `spec.js` | palette, lights (low sun with shadow + hemisphere), map shader knobs (mottling, coast edge, graticule, river, tint lift, label shadow), border/bead/label sizes, caption, sound levels |
| `atlas-plan.js` | **planner (Node-safe)**: `GRID`, `ISLAND`, `RELIEF`, `BORDER`, local integer-hash value + Perlin noise, `coastField`, `reliefAt`, `heightAt`, `buildGrid()` (heights, coast field, boosted normals, relief tone, river distance signed by a scanline fill), `buildBorder()`, `sideField()` (scanline side + band distance), `fingerprint`, `LABELS` + `labelBox`/`labelY`, `TIMES` + `drawP`, `headIndex`, `borderPoint`, `beadW/E`, `tintN/S`, `dimN`, `labelState`, `pulseAt`, `sunDir`, `SHOTS` + `makeCamera()` → `camAt(t)`, `planEvents()`, `atlas()` (memo), `coastSamples()` |
| `style.js` | `createStyle(stage)`; props below; `sun(t)` swings the light, `aim(t)` sets the camera from `camAt(t)` |

## Props (`style.props`)
| prop | what | per-frame |
|---|---|---|
| `map()` | relief grid (609 x 385 vertices, attributes: coast field, border side, relief tone, river) + outer paper sheet, one MeshStandardMaterial with an injected colour block (paper, land, tints, river, graticule, label shadows, coast edge) | `update(t)`: tint amounts, north dim, label-shadow levels |
| `border()` | pale casing + near-black core (screen-space lines) on 1100 draped stations, and a small dark pen nib riding the head while it draws | `update(t)`: pen progress (3D length), nib position/scale, amber pulse colour/width |
| `beads()` | white sphere on a charcoal ring at each coast end | `update(t)`: pop scale |
| `labels()` | ARVENTA / OSTRIL canvas planes lying flat above the relief | `update(t)`: fade + rise |
| `caption()` | overlay plate, one line, roll + fade change, step numeral chip | `show(labelAt(t))` |

## Sound palette
Soft pad bed (98 Hz, 820 Hz cut-off); a pencil scratch (`penScratch`) for the whole draw; a tick + small pop for each
bead (panned west/east); a low pad swell per tint (C2 for the north, A1 for the south); a soft blip per label; one
chime for the amber pulse; three quiet camera whooshes (down into the pass, up, the final lift). Every cue comes from
`planEvents()` / `TIMES`.

## Tuning knobs
`ISLAND.ctrl` / `noise` / `islets` (outline), `RELIEF.spine` / `hills` (`amp`, `width`, `spurAlong`/`spurAcross` = spur
spacing, `foot`), `RELIEF.river`, `RELIEF.normalBoost` (hillshade crispness), `BORDER.cost` (`ridge`/`valley` bonuses,
`slope`, `coast` penalty, `reach`), `LABELS`, `TIMES.*`, `SHOTS.*`, `spec.map.*` (`tintLift` sets how the lit tint
lands against the swatch), `spec.border.*`. Re-record `PLAN_HASH` in the demo's scene.config.js after any planner change
that moves the border (the page throws if Node and Chrome disagree).

## Known limitations (seen, not hypothetical)
- Colour rationing: from beat 3 the tints cover much of the frame (the storyboard asks for whole-side tints), so the
  run-9 "saturated colour under a tenth of the frame until the final beat" guideline is not met in beats 3–4.
- The border on the rugged crest is jagged in the west half (it follows real noise crests); the pen runs at even 3D
  speed, so it spends longer on the crest than in the valley.
- Lit tints drift from their swatches: `#c2704c` used as the albedo rendered clearly more orange, so the north albedo is
  a calibrated `#c47c62` (measured flat lit areas ~ (182–197, 106–117, 74–85) against the swatch (194, 112, 76)); the
  navy albedo is lifted x1.28 (measured ~ (54, 79, 101) against (63, 82, 102)); shaded flanks are much darker.
- Caption change is a 0.26 s roll + fade inside the fixed plate: for that moment the old label is a fading strip at the
  top edge.
- Label shadows are baked once at a fixed offset for the final sun direction; they do not move with the opening sun swing
  (labels only appear after it ends).
- Relief detail makes the MP4 heavier than flat map styles (see the demo's CRF).
