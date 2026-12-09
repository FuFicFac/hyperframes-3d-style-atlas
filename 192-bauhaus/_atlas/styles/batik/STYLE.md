# Batik (`batik`)

**Look.** Wax-resist dyeing, made on camera. A length of cream cotton with a visible plain weave is stretched on a low
wooden frame (legs, battens with brass tacks along the near and far edges, round rails at the ends) on a pale wood table.
At each end the cloth drapes over its rail into a white enamel trough with an indigo rim. A copper wax pen (small cup of
molten wax, curved spout, bamboo handle) moves on its own and lays glossy honey-amber wax that stands up from the cloth as
rounded beads and domed dots. Indigo rises in the left trough and wicks across the cloth from the left edge, stopping dead
at every wax line; leaf interiors fill late, through the gap at each stalk. The pen comes back and floods every leaf with a
second, thinner wax; brown rises in the right trough and wicks in from the right, turning the open blue nearly black. A
steel bar with a glowing orange underside sweeps from the near edge to the far edge and the wax melts flat behind it,
leaving cream lines and dots, blue leaves and a near-black ground, with fine dark crackle veins where dye crept through
cracks in the wax. The finished cloth ripples once under a near top-down camera. Neutral tone mapping; caption on an
indigo plate with an amber edge and a row of small resist dots.

The motif is original and generated in code: a seeded diamond lattice of dotted diagonals, one stylised leaf (open at the
stalk, midrib, three vein pairs, curled stalk) in every full diamond, alternate rows pointing opposite ways, a dot rosette in
every half diamond at an edge. It does not copy any traditional named batik pattern.

Demo: `194-batik` — "Wax first, then dye" (15 s, 5 beats: Hot wax draws the pattern / Dye floods the cloth / Wax again,
dye again / Lift the wax away / Wax first, then dye).

Motion type: precomputed dye spread with art-directed timing. The indigo and brown arrival times are a Dijkstra
shortest-wicking-time field (8-neighbour grid, 2 mm cells) from one edge, blocked by the wax laid before that bath, with
wicking speed varied per weft band, per warp band and by soft blotches; arrival distance is mapped to time by a hand-picked
mildly slowing curve. It is a picture of resist, not a fluid or capillary simulation. Pen strokes are an exact arc-length
schedule (the first leaf at drawing speed, the rest in an art-directed time-lapse sweep); the second wax, troughs, melt
bar and ripple are eased closed-form curves. Crackle is a warped seeded Voronoi edge set, not a fracture model. No claim
of historical or chemical accuracy beyond the principle shown: wax resists dye; each bath only colours what is open.

## Signature mechanic (`wax-plan.js`, Node-safe; `style.plan` / `style.motion`)

- `buildMotif(cloth, motif)` → leaves (strokes in cloth metres), lattice edge runs of dots, node dots, rosettes.
- `createWaxPlan(cfg)` → `{ motif, hero, strokes, dots, fills, segs, events(), penAt(t), troughLevel(side, t), climb,
  meltY(t), barAt(t), ripple(t), bakeWax(), bakeDye(wax), bakeCrackle(wax), fingerprint(), stats }`.
  - Every stroke has a reveal window `[t0, t1]`; every dot a time `t`. The hero leaf is drawn stroke by stroke with hops;
    everything else is revealed as the pen passes along a Catmull-Rom serpentine (columns right → left) through the item
    anchors, so the sweep ends near the left edge where the indigo enters.
  - Second wax: the pen glides down each leaf's midrib (near row right → left, middle row left → right, far row right →
    left); wax-2 laid time = glide progress + a sideways spread delay.
  - `bakeWax` (1 mm texels): per texel wax-1 height (bead profile `(1 − (d/r)²)^0.38`), wax-1 laid time, wax-2 height
    (plateau with soft edge and a little noise so it glints), wax-2 laid time. Laid times are padded 2.5 mm past the bead
    so linear filtering never pulls in "never".
  - `bakeDye` (2 mm cells): two Dijkstra runs (indigo from x = 0 blocked by wax-1; brown from x = W blocked by wax-1 ∪
    wax-2), no corner squeezing, then chamfer sweeps give cells under wax the time of the nearest wet cell (crack timing).
    Checks: unreached open cells (0 in the demo).
  - `bakeCrackle` (1 mm): warped jittered-grid Voronoi, ~62 % of edges kept, only inside wax.
  - All bakes together take ~0.5 s at page load. `fingerprint()` hashes the stroke/dot/fill table; the scene records it
    and throws in Node or Chrome on a mismatch (WAX_RECORD=1 to re-record).
- One shader on the cloth (patched `MeshStandardMaterial`): vertex = flat stretch / drapes over the rails / ripple + wax
  bead displacement; fragment = plain weave (analytic, fades by `fwidth` before it can alias), subtractive dye
  `cloth · exp(−(absIndigo·c1 + absBrown·c2))` with a pale leading fringe, tide line and wet darkening, resist masks from
  the wax bake, crackle veins dyed by whatever bath reached them, translucent wax (`under · tint + scatter`, thinner for
  wax-2) with its own normals from the height gradient and a small contact shade, molten band and heat glow at the bar.

## Good for / avoid for

- Good for: resist and masking ideas (what you protect stays), layering in order (each pass only changes what is still
  open), "the order of steps matters", craft explainers, reveals where the result is hidden until a final lift, textile and
  pattern stories, flood / spread / pathfinding visuals that must respect walls.
- Avoid for: small text (wax lines are ~7 mm on a 1.44 m cloth), many colours (each bath darkens everything open), pale
  airy finales (the classic three-tone ends on a near-black ground: final frame mean luma ~86/255), fast cuts (the dye
  front needs ~2.5 s to read).

## Props (`style.props`)

| prop | what it is |
|---|---|
| `workshop(plan)` | everything below wired to one plan; `update(t)` sets every uniform and pose. Returns `{ group, cloth, pen, bar, troughs, uniforms, stats, update }` |
| `room()` | wood table plane (`woodTexture`) + plaster wall |
| `frame()` | four legs, near/far battens, round end rails, instanced brass tacks |
| `trough(side)` | enamel trough with indigo rim and a dye surface; `userData.setLevel(0..1)` |
| `cloth(plan, uniforms)` | the dense grid mesh with the batik shader |
| `pen()` | copper wax pen, spout tip at the origin |
| `heatBar()` | steel bar, glowing underside, dark wood knobs |
| `caption()` | overlay caption, `userData.show(prev, text, u)` rolls the old line up and out |

## Sound palette

Soft pad bed (98 Hz, warm), pen hiss (`penScratch` + `rustle`) per hero stroke and through the time-lapse, whooshes as the
pen leaves and returns, a watery swell per bath (`whoosh` in, low `rumble`, three `bubble`s) as each trough fills, a low
`rustle` while each front wicks, a soft `squish` per second-wax leaf, a low sizzle for the melt (`rustle` + 58 Hz `buzz`),
a cloth flutter for the ripple, and gamelan-like metal bells (`chime`, pentatonic steps 0/2/5/7/9/12) at each beat with a
four-note chord at the finale. Every cue time comes from the plan's events.

## Tuning knobs (spec.js)

`cloth` (size, drape, weave pitch ≥ 4 px in the final wide, fade), `motif` (lattice a × b, leaf size/shape, gap, line and
dot radii, rosette, hero leaf, seed), `waxLook` (tint/scatter, heights, bead profile, gloss, contact shade), `dyeLook`
(absorbances, fringe, ramp, tide, wet look, crackle strength), `dyeField` (weft/warp band speed variation, blotches, entry
jitter), `crackle` (cell, warp, width, keep), `pen`, `bar`, `frame`, `trough`, `caption`, `sound`. Timing windows live in the
scene's `PLAN_CFG.times`.

## Known limitations

- The second wax and the time-lapse sweep are fast (8 leaves in ~1.4 s; the rest of the pattern in ~1 s): it reads as a
  time-lapse, not real pen speed.
- Wax over indigo is drawn as a translucent amber filter, so the waxed leaves read khaki-grey with glints rather than a
  rich amber.
- The ripple under the near top-down camera reads mainly as a passing sheen band (the cloth was given a slight sheen,
  dry roughness 0.66, so it catches the light).
- The drapes face away from the beat-2 camera; the dye is seen rising in the trough and entering at the rail.
- Crackle is evenly spread; real crackle clusters where the cloth was folded.
- Never watched in motion; audio measured, not heard.

## Files

- `spec.js` — palette, materials, lights, cloth/motif/wax/dye/crackle/pen/bar/frame/trough/caption/sound knobs.
- `wax-plan.js` — the planner and bakes (Node-safe; imports only `kit/time.js` and `kit/noise.js`).
- `style.js` — `createStyle(stage)`: props above; `style.plan` / `style.motion` = the planner module.
