# Treasure Map

A thick, torn, slightly curled parchment lies on a dark plank table under a warm, low lantern-side light from the
west-south-west. On it, a sepia-ink island with a hand-hatched shore, ripple lines, hills drawn in profile, little tree
marks, a compass rose and a double border, all over tea-stain mottling and a darkened, burnt edge. A stripped quill
moves on its own and a fat red-brown dashed trail inks itself behind it, each dash swelling slightly as the ink blooms
and staying glossy for a moment before it dries. Landmarks start as flat ink drawings on the map (cut-out cards in the
island's own paper colour) and hinge up into standing paper cut-outs with real shadows as the trail reaches them. A
blue ink creek floods its pressed channel from the hills to the sea, and the X is struck in two tapered brush strokes
before a red wax blot drops and splats on it. Bright and warm: the parchment fills the frame in every shot.

Motion type: Exact plan with art-directed timing. Dashes are placed exactly by arc length along a spline and ink in
exactly when the pen head s(t) passes them; s(t) is a monotone cubic Hermite through hand-timed keys (stop at the creek,
hop it, pass the rock and palms on their beats). Cards hinge up with a closed-form outBack (one overshoot past
upright); the creek front, the X strokes and the wax splat are eased closed forms. Nothing is simulated (no ink flow,
paper or wax physics), and no claim of cartographic or historical accuracy: the island is invented (seeded), with
no place names.

## Good for / avoid for

- Good for: journeys and step-by-step routes ("first this, then that"), checklists that unlock in order, onboarding
  paths, "how we got here" timelines, adventure/quest framing, anything with landmarks along a way and a destination.
- Avoid for: real geography (the island is fictional; for real coastlines use flight-arcs / map-projection), dense data
  or many labels (fine lettering is avoided: it bloats the MP4), night or dark looks (the ink needs pale parchment).

## Props (style.props)

| prop | what it is |
|---|---|
| `treasureMap(plan)` | everything below wired to one plan; `update(t, { camDist })` sets every pose and uniform. Adds itself to the scene |
| `table()` | 4.6 x 3.4 m dark plank plane (`woodTexture`, spec.wood) |
| parchment (inside `treasureMap`) | one mesh from the plan's height grid (568 x 376 cells: curled edges, two fold ridges, undulation, the island embossed 3.6 mm, hills raised, the creek pressed in) with the torn alpha edge, a thin edge wall (2.2 mm thickness), the static ink canvas (4557 x 3021 px) and a patched MeshStandardMaterial that draws the trail, creek flood and X from baked fields, with wet-ink roughness and a plain underside |
| `landmark(lm)` | an extruded cut-out card (kit `cardMesh`, 1.2 mm) printed with per-pixel SDF ink art (wash, hatching, analytic outline) + path details, on a hinge at its base; `userData.setAngle(a)`: pi/2 flat, 0 standing |
| `quill()` | stripped quill: steel nib, slim ivory barrel, feather only near the top (alpha canvas); leaning by `spec.quill.lean`, vane turned toward `face` |
| `waxBlot()` | lathe dome with a wobbly rim and two drips, glossy red clearcoat |
| `caption()` | overlay plate (bottom-left, exact colours); `show(prev, text, u)` rolls the old line up and out as the new one rolls in, starting AT the beat |

Planner `trail-plan.js` (Node-safe, seeded; `style.plan`): `createTrailPlan(cfg)` -> `paper` (torn `outline`,
`heights` grid, `heightAt`, `insidePaper`), `island` (`coast`, `insideIsland`), `trail` (arc-length table, dash
period/duty, `kMax`, creek gap `kG0..kG1`, `sCW`/`sCE`), `creek` (`hw(s)`, `flood(t)`), `dashes` (each with its ink
times), `head(t)`, `passTime(s)`, `pen(t)`, `landmarks` (+ `standAngle`), `xmark` (`strokes`, `strokeP`), `blot(t)`,
GPU fields `trailField` / `creekField` / `passTable`, `events()`, `fingerprint()`, `checks`. Also `CARD_ART`,
`cardSdf`, `cardOutline` (marching squares + RDP), `palmFronds`. The demo records `fingerprint()` and throws in Node or
Chrome if they differ (`TREASURE_RECORD=1` to re-record after changing timings).

How the trail is drawn: each texel of a 1152 x 768 half-float field stores the nearest trail arc length s, the distance
d, and the dash phase as (cos, sin) — phase 0 at dash centres, +-pi mid-gap — so the fragment shader recovers the dash
index and the along-dash coordinate exactly at any zoom and draws a capsule cut at the pen head, swelling with the
ink-bloom age read from the pass-time table. Distances are unsigned so the band edge never crosses zero (a signed field
drew a faint false line along one side). Dashes widen up to 1.3x with camera distance so they stay readable in the wide.

## Signature motion (the demo, 15 s)

1. 0 s "Start at the old oak": close on the west shore; the flat oak drawing hinges up (0.15 s), the quill comes down
   and the first dashes ink in.
2. 3 s "Twenty paces to the creek": exactly 20 dashes reach the west bank; the pen stops, blue ink floods the channel
   from the hills to the sea (4.3-5.55 s), the pen hops the creek.
3. 6 s "Round the skull rock": the trail curls round the south and east of the rock, which rises as the pen passes.
4. 9 s "Through the palm grove": five palm cut-outs stand up one after another as the pen passes each (the wow).
5. 12 s "X marks the spot": two brush strokes, a red wax blot drops and splats, the quill lifts away and the camera
   rises to the whole island, which fills the frame.

## Sound palette

`pad` bed (98 Hz, warm); per dash a short `penScratch` + `tick` (the quill); per stand-up a soft `paper` lift and a
wooden knock (`marimba` at a low pitch + `clack`; the five palms climb a pentatonic step); the creek is a high `rustle`
hiss + 14 seeded `bubble`s; the hop is a light `whoosh`; the X is two `thud` drum hits with a brush `rustle`; the wax
blot gets a soft `thud`, a `chime` and a `marimba` chord; the camera lift a slow `whoosh`. Every cue comes from
`plan.events()`.

## Tuning knobs (spec.js)

- `paperArt`: canvas px per metre, mottling, burn band, sea bands, land alpha, coast echo lines, shore hatching
  (spacing, length range), line widths, border, tree / wave counts.
- `ink`: dash half-width, `widen` (camera-distance thickening), `bloom` (s), wet roughness and drying time, X width.
- `cards`: art px per metre, outline width, hatch spacing/width. `quill`: length, barrel radii, lean, vane span.
- `wax`, `caption` (plate, font, roll), `sound` gains. Lights: the `key` must stay low and from the side so cards and
  the embossed coast cast/catch light; the hemisphere `fill` keeps the parchment bright.
- Planner (`PLAN_DEFAULTS`, overridable per scene): sheet size and curl, island terms and emboss, hills, trail control
  points, dash period/duty, paces to the creek, creek path and widths, landmarks, X, compass, all timings.

## Known limitations (hit while building)

- Flat cards lying with their tops to the north look half-upright when seen far away at a grazing angle (the palms in
  beats 2-3); the reveal still reads up close because standing cards are taller and cast shadows.
- The quill's thin barrel crosses the rising rock and the next palm for a moment; its feather sits near the top of
  the frame.
- Dashes thicken slightly (to 1.3x) during the final pull-back: art-directed, not physical.
- The final wide fills the frame by framing a larger sheet than the island needs; the torn, curled edge is only
  glimpsed at the top-left corner of the frame, so the "paper object" read relies on the standing cards, shadows, fold
  ridges and emboss.
- The palm drawing is one card art reused five times (alternate ones mirrored).
- The card art and the 4.5k ink canvas are drawn at page load (~1 s with the planner); a new island needs a new seed
  sweep so the trail, cards and compass stay clear of the coast (`plan.checks`, strict by default).
- Fonts: the caption uses the system stack (Avenir Next / Helvetica Neue); the compass N is Georgia.
