# Rubber Stamp (`rubber-stamp`)

Ink, press, repeat. A wooden-handled stamp (turned cherry knob, maple mount block with the motif printed on top as an
index) whose rubber face carries a carved leaf in real relief: a 300 x 300 grid displaced from an analytic signed
distance (curved stem, small side leaf, three berries; deliberately asymmetric so the mirrored face reads as mirrored),
true vertex normals, a colour map that keeps the carved floor darker than the raised tops, and a grazing "rake" light
for the face macro. Two tin ink pads (leaf green and rust felt) and a sheet of heavy cream paper sit on a pale birch
craft desk under warm sun. Ink on the face is a shader mix on the raised parts only (colour, wet amount, gloss). Each
print is a flat decal whose RGBA canvas is baked once at load from the motif mask x seeded coverage noise x ink load:
fresh prints are dense, later ones blotchy, with a pressure gradient and ink pooling on shape edges.

Demo: `154-rubber-stamp` — "Ink, press, repeat" (15 s, 5 beats: A picture carved in rubber / Press it into the ink /
Stamp: a perfect copy / Again, again, a pattern / One block, endless prints). Wow: beat 3, 6.75–7.35 s — the stamp
lifts and backs away, revealing the first crisp print.

Motion type: exact plan, art-directed. The stamp follows a keyed pose plan (face centre + YXZ euler; hover, drop,
dwell/rock, lift) built by `pressKeys`; contact times are table data shared by picture and sound. No physics: no
rubber compression, no felt deformation, no ink transfer simulation. Print coverage is a procedural model (mask x
value-noise fbm thresholded by an ink-load number per press), not measured ink behaviour; a print appears whole at its
contact time (hidden under the stamp) and its wet sheen fades on an exponential.

## Signature mechanic (`imprint.js`, Node-safe; `style.plan` / `style.motion`)

- `STAMP`, `DESK` (paper, pads), `padTop(k)`.
- `motifSD(x, y)` (face units, + = raised / printing), `motifHeight(x, y, bevel)`.
- `printCoverage(press, x, y)` → 0..1 ink: mask (+ a hair of squeeze-out for fresh ink) x smoothstep of
  load + blotch fbm + fine tooth + pressure gradient + edge pooling.
- `pressKeys({ tc, x, z, y, yaw, down, dwell, up, hover, rock, sink, upTo, hop })` → pose keys for one press.
- `createPlan({ keys, inks, presses, moves, extraEvents })` → `{ poseAt(t), inkAt(t), prints, events }`.
  A print is visible iff `t >= tc`. `inkAt` = colour of the last dab, wet = the next press's load, gloss decays.
- `fingerprint(plan)` is recorded in the demo and checked in Node and the page.

## Props (`style.props`)

| prop | what |
|---|---|
| `desk()` | birch desk (woodTexture) + cream paper sheet (paperTexture "even") |
| `pads()` | two rounded tin trays with ink-soaked felt (noise texture, clearcoat sheen) |
| `stamp()` | relief rubber face (ink shader: uWet/uGloss/uInk on the raised mask), rubber sheet, maple block, index print, lathe cherry handle; `userData.update(pose, ink)` |
| `prints(plan)` | one decal per press, canvases baked at load; `userData.update(t)` toggles visibility + wet sheen |
| `caption()` | overlay plate (bottom centre, fixed), one-line labels rolling between beats |

## Sound palette

Warm pad bed (D, 950 Hz low-pass); squish + low thud on each ink dab, small squishes on the rocks, a paper rustle as it
leaves the pad; thud + squish on the first press, paper peel + chime on its reveal; thud + click per later press (gain
follows the ink load), short paper peel per lift; whooshes on long moves; a thud when the stamp is set down, a soft hero
chime. Measured, not listened to.

## Tuning knobs (spec.js)

`palette.rubber/rubberTop` (relief contrast), `inks` (print / wet / felt colours), `face` (grid, mask resolution, wet
roughness, rake level), `print` (canvas px, alpha, dry time), `lights.rake`, `caption`; in imprint.js the motif shapes,
coverage weights; in the demo the press table (positions, yaw, colour, load, contact times) and the pose keys.

## Good for / avoid for

- Good for: repetition and copying ("one template, many outputs"), printing / making explainers, patterns, craft and
  stationery looks, wear-out / depletion stories (the fading run), two-colour offsets.
- Avoid for: exact ink physics, smudges and slips (prints are all-or-nothing at contact), very many prints (one
  canvas + draw call per print, ~0.1 s bake each), motifs that are symmetric (the mirroring then does not read).

## Known limitations

- Prints are baked whole at contact time, hidden under the stamp; no partial transfer while pressing, no smudge.
- Face ink is a flat mix over the raised mask (no coverage noise on the face itself); the colour switches under the pad.
- The pads keep no dent or dry patch where the stamp was; felt does not deform.
- Mid-move stills crop the handle at the top of frame (3.1–3.3 s, 6.0–6.9 s) while the camera travels.
- Never watched in motion by the author; audio measured, not heard.
