# Contested Hatch (`contested-hatch`)

**Look.** News-explainer map graphics built as a physical relief-paper map under an oblique camera (about 30 deg off
top-down). A pale paper-grey sheet with soft drafting-paper blotches and a faint graticule; an invented land sits a
couple of centimetres proud of it as crisp embossed relief, raked by a low light from the upper left with real cast
shadows (two mountain ranges with north-south ridges, rolling hills, a meandering river). Two invented countries take
one dusty hue each for the whole piece, laid into the albedo so the relief shades through: sage `#689868` for VESKA in
the west, terracotta `#c2704c` for ORLAN in the east. The valley between them is an organic, star-shaped region that
stays untinted cream until the story reaches it. Tag plates in each country's colour (white heavy condensed caps, a
black sentence-case descriptor on a cream strip, soft floating shadow) line up on the left margin. The disputed fill is
two-colour 45-degree stripes in MAP space, so they lie on the relief and do not swim with the camera. Two long plates
at the stripe angle float above the valley and cast real shadows on it. One accent, amber `#e88a1c`, is used once: the
leading edge of the stripe wipe. Neutral tone mapping, a faint vignette, no bloom, no grain. Type: "Avenir Next
Condensed" / "DIN Condensed" / "Arial Narrow" heavy caps for names and the caption, a regular sans for descriptors.
Every place and name is invented; no real geography, no wordmark, no title card.

Motion type: exact plan. `claim-plan.js` computes everything once at load (seeded, Node-safe) and every frame reads it
for t: the relief and region masks are closed-form functions of (x, z); the two floods are precomputed multi-source
Dijkstra arrival fields on a 2 cm grid (cost = step x (1 + height term + seeded noise), so each front spills along the
low floor and wraps round the two knolls), swept by a front value f(t) (outSine); the stripe field is
`floor((x + z) / P) mod 2`; the wipe is a straight line along (x - z)/sqrt2 moving at outSine speed; plates, tag plates,
outline draw and camera keys are eased closed forms. Art-directed, not simulated: the "flood" is a distance field, not
fluid flow.

## Planner (`claim-plan.js`; `style.plan` / `style.motion`; THREE-free, Node-safe, imports kit/noise.js + kit/time.js)
| call | what |
|---|---|
| `heightAt(x, z)` | relief (m above the paper): two Gaussian ranges with anisotropic ridged noise (ridges run N-S), rolling hills, the valley floor eased in by the valley's signed distance (+ low rim, two knolls), fine paper texture, river channel, coast step. |
| `valleyOutline()`, `insideValley`, `valleySD` | star-shaped valley: ellipse (wider east) with pointed N/S tips, radius perturbed by periodic seeded noise; exact inside test from 1 mm crossing rows; signed distance from a bucketed segment index. |
| `borderX(z)`, `borderLines()`, `coastZ`, `coastLine`, `riverLine` | west/east border (leaves each tip with seeded wiggle), north coast, river (Catmull-Rom through the valley and out to the sea). |
| `buildFloods()` | the two arrival fields (green from every VESKA cell, orange from every ORLAN cell), normalised 0..1, bilinear lookups `arrG` / `arrE`. |
| `stripePeriod()`, `wipeRange()`, `wipeAt(t)` | band width so about 9 bands cross the valley; q range; the wipe front and its amber "live" weight. |
| `TIMES`, `frontG/E(t)`, `countryLevel`, `outlineAt`, `legendAt(k, t)`, `plateAt(k, t)` | every time in the demo. |
| `platePlacement()` | the two angled plates (centre, axis, height above the highest ground under them); throws if a corner leaves the valley. |
| `SHOTS`, `cameraKeys()` | the camera (wide, push, drift, slight pull back) as kit rig keys. |
| `planEvents()` | sound events from the same plan (plate slides, pencil draw, floods, one zipper tick per 5 cm of wipe travel, plates, settle). |
| `fingerprint()` | FNV hash of outline, flood grids and plate placement; the demo records it and checks Node == page. |

Demo numbers (from the run): flood grids 134 x 120 at 2 cm; mesh 551 x 388 vertices (1.6 cm); plan + mesh build well
under a second; hash 225dd18c recorded in `scene.config.js`.

## Props (`style.props`)
| prop | what |
|---|---|
| `map()` | ONE displaced grid (the whole sheet) with per-vertex region data (`aReg` = valley SD, border SD, green arrival, orange arrival; `aCoast`). A patched MeshStandardMaterial does tints, dimming, both flood fronts (with a lighter band just behind each front), map-space stripes, the diagonal wipe and its amber edge, and the graticule, all with analytic AA and no per-pixel branches. `update(t)`. |
| `lines()` | screen-space lines draped on the relief: border hairlines, coast, river, and the bold valley outline that draws on (`setProgress`). Level 1 on purpose (see limitations). `update(t)`. |
| `plates()` | two thin boards (canvas-textured top, darker sides) rotated 45 deg, floating above the valley with real shadows; they slide out of a clipping "slot" at their start end (`clippingPlanes` + `clipShadows`, so the shadow slides too). `update(t)`. |
| `legend()` | two overlay tag plates (exact colours): slide in from the left frame edge, descriptor fades in after, dim toward their own grey, the claimant's plate returns to full strength. `update(t)`. |
| `caption()` | overlay caption plate bottom-left (charcoal, white heavy condensed caps, cap height 46 px = 4.3 %, a small striped tile as the mark); the old label rolls out as the new one rolls in over 0.12 s from the beat start. |
| `backdrop()` | paper plane beyond the sheet (never in frame; a safety net). |

## Signature motion
- Tag plates slide in from the left frame edge (fast ease-out), descriptors fade in just after.
- The camera pushes to the valley while its outline draws on at an even speed; both countries dim to pale tints.
- Green floods the valley from the west border as an irregular moving front; then terracotta floods back from the east
  over it. Each front leaves its border at full speed and slows as it fills.
- A diagonal wipe perpendicular to the stripes, led by a thin amber edge, resolves the valley into two-colour stripes
  draped over the relief; two long plates slide in along the stripe angle and float above it.

## Sound palette (all from the plan)
- `pad` bed (98 Hz, fifths, tenth and twelfth, warm 820 Hz cutoff).
- `whoosh` + `tick` per tag plate and per angled plate; `penScratch` while the outline draws, a `tick` as it closes.
- A rising `whir` per flood (220 -> 330 Hz green, 147 -> 220 Hz orange) over a quiet `rustle`.
- The wipe: a `rustle` plus a zipper run of 46 `tick`s, one per 5 cm of wipe travel (alternating pitch, panned L -> R).
- A two-note `marimba` (392 Hz, fifth) when the second plate lands.
- Measured, never listened to (see the demo's RUN.txt).

## Tuning knobs
- `VALLEY` (centre, radii, tips, wiggle), `BORDER`, `MAP.coast`, `RELIEF` (ranges, ridged stretch, hills, valley floor,
  knolls, river), `FLOOD` (kh height weight, kn noise weight), `STRIPES.bands`, `PLATES` / `PLATE`, `TIMES`, `SHOTS`.
  Changing the land changes the hash: re-record `PLAN_HASH` in the demo (set it to "RECORD", read `PLAN_HASH_NOW`).
- `spec.map` (mottle, graticule, shadeTint, frontLight, amber edge width), `spec.lines`, `spec.legend`, `spec.caption`,
  `spec.plate`, `spec.sound`, palette hues.

## Good for / avoid for
- Good for: disputed or shared territory, overlapping claims or jurisdictions, "both at once" status, two sides moving
  into one space, any before/after where a region changes hands; explainers in the news-map register.
- Avoid for: real borders or real disputes (everything here is invented; do not pair a real country with a colour),
  many actors (the stripe reads for two), dark looks, tiny regions (stripes need ~8-10 bands across to read).

## Known limitations
- Colour rationing is bent by the storyboard: beat 1 tints both countries (about 85 % of the frame) and the floods
  fill about a quarter of the frame in beats 3-4. The countries dim to 34 % from beat 2 on, so only the valley is
  saturated after the opening.
- The sheet's edge and the table are never in frame (the map fills every shot), so "object" reads through the relief,
  cast shadows, floating plates and the camera move rather than through a visible slab edge.
- Lines use normal blending at level 1: a translucent level makes the overlapping round caps at segment joints read as
  dots (seen in the first pass). Dim a line by colour, not by level.
- The coast line is draped 1.5 cm landward so it sits on the land's top edge; the coast step itself is only 3 cm wide
  on a 1.6 cm grid.
- The angled plates' text runs at about 40 deg on screen; readable at 640 px, but a steeper stripe angle would not be.
- The flood is a weighted distance field, not hydrology; the "orange over green" beat is a second front painted over
  the first.
