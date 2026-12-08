# Frost Crystals (`frost-crystals`)

Ice draws itself. One big window pane in a honey-wood frame and sill on a pale wall, seen from inside at blue dawn.
Through the glass: an out-of-focus winter garden (snow, a blue tree line, two soft conifers, a pale sky) painted in the
pane's own shader on a plane 6 m behind, so it has true parallax as the camera moves. White feathered ice grows on
the glass from seed points: six straight arms at 60°, side arms sprouting at ±60°, short twigs on those, until
several ferns race and meet and cover the pane. Each arm has a lit spine (shading from a baked ridge channel), a milky
film hugs it, seeded facets twinkle, and a nucleation glint marks the first speck. Mist breathes in the corners of
the bare pane. At the end a gold-pink sun rises behind the trees, the frost glows gold, thins at its edges and clears
from the middle outward, leaving a frosted border.

Demo: `135-frost-crystals` — "Ice draws itself" (15 s, 5 beats: A cold night, a bare pane / Ice starts at one speck /
Arms branch at one angle / Frost ferns fill the pane / Morning sun melts it away). Wow: beat 4, the pull-back from the
single fern to the whole pane while thirteen more ferns race in and meet.

Motion type: precomputed growth, art-directed. `dendrite.js` runs a seeded fixed-step (1/120 s) growth once at load:
straight arms at fixed 60° steps with per-fern speed keys, branch points at a spacing that widens with distance, side
arms capped at a fraction of their branch point's distance (a fern-leaf envelope), sprouting gated by per-generation
start times and a base-to-tip wave, and an occupancy grid (1 mm cells) that stops any tip running into other ice.
It is not a physical model: no vapour diffusion, latent heat or surface tension; the 60° geometry follows hexagonal
ice, but speeds, spacing and the leaf envelope are chosen by hand. Real window frost grows over minutes to hours and
is usually more curved and irregular; the melt is a timed elliptical threshold front, not a heat simulation.

## Signature mechanic (`dendrite.js`, Node-safe; `style.plan` / `style.motion`)

- `PANE` (1.8 × 1.04 m), `MAX_GEN` (3; the demo uses 2).
- `createPlan(cfg)` → `{ segs (typed arrays: ax, ay, bx, by, ta, tb, w, gen, fern), n, events, ferns, bins, stats }`.
  cfg: `{ seed, dt, tEnd, cell, segLen, ferns: [{ x, y, t0, rot, hero?, nucleus?: { t0, r }, speed: [[t, v]...],
  branch: [g1Start, g2Start, g3Start], wave, lag, spacing: [s0, grow], genSpacing, width[gen], side[gen],
  genSpeed[gen], armMul?: [lo, hi], segMul?, minSide? }] }`.
- `events`: nucleus, seed (per fern), first branch per fern and generation; `bins`: integer counts of segment births
  and of meets per 0.1 s (the crackle / click density in the score).
- `bakeField(plan, region, W, H, { film })` → Float32 RGBA: arrival time T, signed edge distance D (mm, union of
  capsules = max), ridge h (max), generation. The style uploads it as half floats and filters it by hand (texelFetch).
- `meltAt(x, y, M)` (the shader uses the same formula plus a little noise), `fingerprint(plan)` (recorded in the demo,
  checked in Node and the page), `coverage(plan, t)` (the demo gates on ≥ 97 % by 11.8 s).

## Props (`style.props`)

| prop | what |
|---|---|
| `room()` | pale wall, honey-wood frame (wood texture), dark inner bead, deep sill |
| `pane(plan, { hero })` | the window glass: garden with parallax + sun, corner mist, frost from two baked fields (2048² detail square around the hero seed + 2048 × 1184 over the pane), film, spine shading, twinkling facets, nucleation glint, gold glow, melt; `userData.update(t)` → `{ sun }` |
| `caption()` | overlay plate (bottom-left, fixed), two-line labels rolling up between beats, a small fern-flake mark; `userData.show({ a, b, u })` |

## Sound palette

A cold airy pad (110 Hz, open fifths); a glassy `sparkle` at nucleation; `chime`s when the hero's arms set off and when
side arms and twigs first sprout; a fine `tick` crackle whose level follows the number of ice segments born per
0.1 s; soft `click`s where ferns meet (count per bin); `whoosh`es on the camera moves and a `riser` into the reveal; a
warm major pad and a low chime as the sun rises; `bubble` drips while it melts. All from the plan / beats.

## Tuning knobs (spec.js)

`pane.heroTex / heroSize / globalTex` (bake resolution), `film / filmLevel`, `front` (growth-front softness),
`iceLevel`, `spine`, `sparkle { cell, density, level, rate }`, `mist`, `glint`, `melt { cx, cy, squash, t0, speed,
edge }`, `sun { t0, t1, ramp, x, y0, y1, r, glow }`, `goldGlow`; palette (sky, trees, snow, ice, sun, frame);
`caption`; `sound`. Growth knobs live in each fern config (speed keys, spacing, widths, side fractions, branch starts).

## Good for / avoid for

Good for: crystal growth, branching and self-similarity, "simple rule, complex pattern", races and competition for
space, frozen/thawed transitions, winter and morning moods, a window as a frame for a reveal.
Avoid for: anything needing real physical accuracy of frost (curved, irregular fern shapes, rates), dark scenes,
subjects that must be seen clearly through the glass (the garden is deliberately out of focus).

## Known limitations

- The ferns are stylised hexagonal stars with leaf-shaped arms; real window frost is more curved and irregular. In the
  wide the pattern reads as a lace of six-armed stars rather than long plumes.
- Detail beyond the 0.42 m hero square comes from the 0.88 mm/texel global field: fine twigs are about one pixel wide
  in the wide and soften in mid shots; there is a soft blend band at the hero square's edge.
- The melt is a timed elliptical front with noise; the cleared middle shows only the blurred garden.
- Plan + both bakes take about 0.4 s in Node (the page also converts to half floats); textures use about 50 MB of GPU memory.
