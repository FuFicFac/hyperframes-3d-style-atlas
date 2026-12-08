# Tree Rings (`tree-rings`, #158)

**Look.** A freshly sawn trunk slice on a bright pale-maple workbench. Cream sapwood, warm amber heartwood, crisp dark
latewood lines with a soft groove shading, a dark pith, a thin cinnamon inner-bark band, furrowed dark bark with a
rounded bevel at the top edge, faint bandsaw striations and a few wedge-shaped radial drying checks. The rings are
eccentric and gently wobbly (four low harmonics plus a per-ring wobble), never perfect circles. Brass map pins (one
carrying a paper flag with the ring count) cast soft analytic shadows on the face; a strip of glass rain gauges with
blue water sits on the bench beside the slice.

Motion type: precomputed growth, art-directed. Ring widths come from a seeded, hand-shaped table (wet run, dry run,
fire year); ring boundaries are an exact closed-form function of the table, evaluated identically in the planner (Node)
and per pixel / per vertex in GLSL. The pace of growth (years vs demo time) is a monotone cubic through hand-set keys.
The fire-wound closure (a linear narrowing of the dead arc per year with a callus lip) is a stylised model, not a
biological simulation; no claim of dendrochronological accuracy.

## Good for / avoid for
- Good for: time and accumulation, "every year leaves a record", history read from evidence, cause and effect written
  into a material (climate, disturbance, recovery), counting and age, growth that only goes outward.
- Avoid for: fast action, anything that must shrink or reverse, many separate objects, night scenes.

## Files
- `spec.js` — palette, materials (bench wood, brass, steel, water, rack, flag), face shading knobs, pins, rain gauges,
  caption plaque, sound gains.
- `style.js` — `createStyle(stage)`; custom GLSL: the sawn face (`FACE_FS`) and the bark wall (`WALL_VS/FS`), both
  calling the shared `evalRings()`.
- `dendro.js` — the planner (pure, Node-safe): `N`, `SLICE`, `WIDTHS`, `C` (cumulative radii), `WOB`, `FIRE`, `PIN`,
  `RUN/WET/DRY`, `ringRadii(theta)` (the shader's loop, 1:1), `closure(k, theta)`, `lip(k, theta)`, `outerAt`, `barkAt`,
  `envelope(Y)` (framing radius), `createGrowth({ keys, duration })` → `{ yearsAt, ringTimes, fireT, closeT, events }`,
  `counterPin(Y)`, `decadePin(k)`, `fingerprint(plan)`.

## Props
| prop | what | time hook |
|---|---|---|
| `slice()` | sawn face (CircleGeometry + discard beyond the current bark edge), vertex-displaced bark wall (open cylinder, 720 segments), contact shadow | `userData.update({ years, glow, char, t, pins })` |
| `bench()` | 3.2 m plane, pale maple boards, receives shadows | — |
| `pin({ flag })` | steel shaft + brass head; with `flag` a leaning paper flag whose number is redrawn only when the count changes (CPU canvas + `uploadTexture`) | `userData.set({ x, y, z, scale, count })` |
| `rainGauges(years)` | wooden rack + fresnel-glass tubes; blue water height ∝ that year's ring width | `userData.set({ x, z, rise, fills })` |
| `caption()` | fixed walnut plaque (top centre) on the overlay, rolling swap | `userData.show({ a, b, u })` |

## Signature motion
- `years(t)` only increases; ring k is drawn only when k ≤ years(t). The growing ring is cut at its fraction, so its
  latewood (dark band) appears last, exactly as a season ends.
- Every ring boundary: `R0_k(θ) = C_k (1 + wob θ) + J_k sin(2θ + φ_k)`, clamped `R_k ≥ R_{k−1}` so rings never cross.
- The fire (year F): the cambium dies on an arc; for k > F the dead arc narrows by `halfWidth / closeYears` per year;
  inside it a ring cannot grow (`R_k = R_F + (R0_k + lip − R_F) · c_k`), so later rings dive onto the scar's edges,
  curl round it and close over it (the demo's wow, t ≈ 9–11 s). Bark vanishes from the wound the instant the fire lands;
  the wound wall glows with ember veins, then stays charcoal.
- Camera: follows the slice outward while it is small (dense linear keys from one function of years(t)), then one move
  per beat with still holds.

## Sound palette
Warm pad bed (G2, open fifths); one marimba knock per completed ring (pentatonic, from the plan's ring times) — wet
years low and long with a bubble as each gauge fills, dry years short and high with a tick; a rumble + paper crackle +
short whoosh at the fire year; a soft chime when the wound closes; clacks for the decade pins; chime + marimba chord at
ring 40. Whooshes on the three camera moves.

## Tuning knobs
`WIDTHS` rules and seed (dendro.js), `WOB`, `FIRE` (year, theta, halfWidth, edge, closeYears, lip), `SLICE` (H, pith,
bark), `face.lateStart/lateEnd/lineDark/sapRings/sawMarks/cracks/charIn/emberLevel`, `pins`, `vials`, the years keys in
the scene.

## Limitations (met in the demo)
- The face and wall shaders do not receive the shadow map: only the pins' shadows on the face are drawn (analytic). The
  slice's own shadow on the bench is a contact blob, not a true shadow (the wall is vertex-displaced).
- Ring boundaries are evaluated with a 40-step loop per pixel; more rings cost linearly (fine at 40).
- At the beat-1 macro the young rings are 100+ px wide, so the latewood ramp reads soft rather than crisp; crispness
  is tuned for the wide shots.
- The open wound is a notch in the wall; once closed the rings bridge the char line, with no enclosed cavity modelled.
- The beat-3 macro still shows a band of empty bench above the rain gauges (a circular edge in a 16:9 frame).
- The bark wall furrows are low-frequency noise; close up they read soft rather than deeply fissured.
