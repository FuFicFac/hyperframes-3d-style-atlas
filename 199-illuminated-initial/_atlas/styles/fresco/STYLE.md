# Fresco

A section of rough dressed-stone wall with a coarse grey-brown plaster coat that ends in a crumbly edge over the
stones, lit by a warm raking light from the left. A red-brown underdrawing sketches itself onto the rough coat. A
plasterer's trowel sweeps one smooth day-patch of fresh plaster over part of the sketch: it is visibly darker and
glossier while wet, a few millimetres proud of the rough coat, with a rounded edge that catches the light. A broad flat
brush lays earth pigments into the wet patch (soft blue sky, ochre sun, green-earth hills): wet, the colour is deep and
dark and bleeds a little sideways into the plaster. Then the patch dries into the wall, edges first and the centre
last, blotchy: pale, matte and chalky. The next patches follow as a time-lapse, each cut along an outline of the
picture, until the whole generic landscape (sky, sun, two cypresses, an arcade with a tower, a tree, hills, an ochre
field with a path) sits in the wall with its seams faintly visible under a lower, raking light.

Motion type: Exact plan (art-directed timings). Every frame is a closed form of t over a precomputed plan: the sketch
reveals by arc length, the trowel and brush follow planned serpentine paths at constant speed inside each patch's
windows, and per texel the plaster, the paint and the dry time are baked arrival times. Drying is an art-directed
smoothstep from the patch edge inward (blotchy), not a simulation of evaporation or lime carbonation; the pigment
"sink" is a colour/gloss transition, not a chemical model. The planner asserts that every brush stroke ends while its
patch is still wet. No claim of historical accuracy beyond the principle shown: plaster a day's patch, paint it wet,
it dries into the wall, seams follow outlines.

## Good for / avoid for

- Good for: "do it while you can" / timing and deadlines, process explainers, patience and craft, building something
  in stages ("one day at a time"), before/after reveals, heritage and art-history openers, calm warm titles.
- Avoid for: fine detail, text or numbers in the picture (shapes are region tests; the smallest readable feature is a
  few cm on a 2 m wall), photographic subjects, dark moods (the read depends on a pale, raking-lit wall), anything
  needing the picture to change once painted (dry patches are final).

## Props (style.props)

| prop | what it is |
|---|---|
| `frescoWall(plan)` | everything below wired to one plan; `update(t)` sets every uniform, tool pose, brush-tip colour and the raking light |
| `stoneWall()` | 8 m dressed-stone wall: one displaced plane baked from a seeded course layout (chamfered stones, recessed mortar, pits), a box for thickness, a floor |
| `plaster(plan)` | ONE 720 x 440 displaced plane over the painted area; a patched MeshStandardMaterial reads four baked tables (trowel / paint / sketch arrival + sketch coverage; dry time, seam distance, neighbour's trowel time; pigment colour + brush streak; coat taper) and sets height, colour, roughness and normal from t; matching depth material for self-shadowing |
| `trowel()` | rounded steel blade, aluminium bar and post, turned wooden grip; origin at the blade centre on the wall side |
| `brush()` | broad flat brush: pigment-coloured tip, bristles, tin ferrule, long red-lacquer handle; origin at the bristle tip |
| `caption()` | overlay plate (bottom-left, exact colours, serif); `show(prev, text, u)` rolls the old line up and out as the new one rolls in |

## Planner (`patch-plan.js`, Node-safe; `style.plan`)

`createPatchPlan(cfg)` → `{ patches, lines, trowelAt(t), brushAt(t), wetAt(k, t, dn), events(), bake(nx, ny, colours),
fingerprint() }`. The artwork is region tests in "picture units" (`regionAt`), using polynomial `sinP`/`cosP` and
squared distances only, so Node (SCORE) and Chrome (picture) build bit-identical plans; the demo records
`fingerprint()` and throws in either if they differ (`FRESCO_RECORD=1` prints a new value). Five day-patches: upper
left, upper right, middle left (arcade), middle right (tree), the field; their seams follow outlines with a seeded
wobble, and near a seam the LATER patch takes the sliver (cut along the outline of what comes next). Per patch: a
horizontal serpentine trowel path (rows), per-region serpentine brush strokes at each region's own angle (split at
gaps; tiny slivers painted with the patch's main frame), timed by constant speed inside the patch's plaster/paint
windows, hops capped at 30 % of a window. Tool jobs run in time order, enter from their own side and leave sideways.
`bake` adds: trowel arrival per texel; a two-pass chamfer seam distance that also carries the neighbour patch's
trowel time (so an edge ramps down to the rough coat while the neighbour is bare and keeps a faint groove once it is
laid); paint arrival = the texel's stroke + sideways bleed + ragged front; dry time = patch start + span x normalised
inner distance (+ blotch); hand-wobbled outlines; painterly value modelling per region; a small tone shift per patch.

## Signature motion (demo 195-fresco)

1. 0–3 s: close oblique along the wall; the red sketch draws itself (three lines at a time), then a pull back.
2. 3–6 s: the trowel enters from the left and lays the first patch (upper left) in seven rows; the sketch disappears
   under the dark wet layer; the patch edge follows the tower and roof outline.
3. 6–9 s: round to the right of the patch; the brush paints sky, sun and far hills into it; the wet colour is deep and
   glossy, bleeds sideways, the raised edges glisten. The trowel starts the next patch beside it.
4. 9–12 s (wow): square-on: the first patch pales from its edges inward to chalky, matte colour while the neighbour is
   painted dark and glossy beside it and the arcade still shows rough coat and sketch; then a time-lapse lays and
   paints the tree, field and arcade patches as the camera pulls back.
5. 12–15 s: the wide; the arcade patch is painted last and dries; the key light swings lower and the fill dims, so the
   seams and patch edges show in raking light.

## Sound palette

`pad` bed (110 Hz, 0-7-12-16) + a slow higher `pad` "choir" (220 Hz, 0-4-7-12) + low `rumble` room tone; one soft
`penScratch` per sketch line; per trowel row a wet `squish` slap + a low dense `rustle` scrape; one light `rustle`
swish per brush stroke; `whoosh` in/out for tools; a soft `chime` as each patch starts to dry (fuller for the first);
a short `marimba` chord when the last patch has dried. Every cue comes from `plan.events()`.

## Tuning knobs (spec.js)

- `pigments`: dry colour per region (sky is a top→horizon gradient). `palette.plasterWet/Dry`, `arriccio`, `sinopia`.
- `plaster`: heights (coat, patch layer, sand, seam groove `seamK`, ramp `seamW`), front softness, roughness wet/dry,
  `wetSat`/`wetDark` (how deep wet pigment looks), `chalk`, `freshTau`/`freshDark` (a stroke just laid sinks in),
  `edgeGloss`, `wetRipple`, plane segments and bake size.
- `wall`, `stone`: wall size, course heights, stone lengths, joint, chamfer height, tones.
- `trowel`, `brush`: dimensions, blade tilt, brush lean. `rake`: the last-beat light swing and fill dim.
- Planner (`PLAN_DEFAULTS`, per scene `PLAN_CFG`): patch windows (`plaster`, `paint`, `dry` [start, span]), `startDir`,
  `trowelFrom`/`brushFrom` (enter side), row heights, brush spacing per region and per patch, stroke angles,
  `frameOf` (regions painted with another region's strokes), bleed speed, wobble, `hand`, `patchTone`, wetness curve.

## Known limitations (hit while building)

- Patches 2–5 are a time-lapse: the brush runs at ~5–7 m/s and the trowel at ~3–4 m/s on a 2 m wall; at 30 fps the
  tools jump 10–20 cm per frame. Only the first patch is worked at a readable pace (~2 m/s).
- Shapes are flat region fills with hand wobble and simple value modelling; it reads as a naive fresco, not a
  modelled one. Region edges are 1.6 mm texels: a close-up shows slight raster on the sun and arches.
- Wet glossy patches reflect the room environment as a bright soft hotspot in square-on views.
- The trowel blade reads as a plain grey slab when seen from the handle side, and the tools hover a few cm off the
  wall while travelling between patches.
- The dressed stones read neat and brick-like rather than rough rubble.
- Bake at page load: the plan tables take ~1.0 s and planning ~0.1 s (measured in Node); the stone bake (1800 x 700) comes on top (not timed).
- Fonts: the caption uses the system serif stack (Optima / Palatino / Georgia).
