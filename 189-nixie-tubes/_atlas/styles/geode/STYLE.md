# Geode (`geode`, #165)

**Look.** A dull, knobbly grey-brown nodule (fbm-displaced sphere, vertex-colour mottle, fine object-space bump) on a
bright pale birch geology bench, with a red-gripped cold chisel, a folding loupe and a few rock chips. It splits along
a seam: each cut face shows a brown weathered rind, milky blue-grey chalcedony, concentric agate bands (white, blue-grey,
lavender) that follow the hollow's outline, a bright quartz lip, and a hollow lined with violet amethyst points (milky
bases, deep violet tips). Outside: matte and plain. Inside: dark-by-design, but every crystal is lit by a small moving
light, flat facets flash white and four-point star sprites flick on and off.

Motion type: art-directed. The shell, cavity and crystal placement are seeded procedural shapes (no mineralogical
model); the crack spread, the two-stage opening (pull apart, swing 90 degrees about each half's centre, tilt back), the
chisel taps and the drips are hand-timed closed-form curves in the planner. The glints are an analytic specular term,
pow(max(0, reflect(-L, n) . V), sharp), evaluated per facet and per star from a light on a closed-form path, so they
are an exact function of light, camera and t. No claim of geological accuracy (the "grew by drips" beat is a
simplified illustration of mineral-laden water depositing crystals).

## Good for / avoid for
- Good for: hidden value, "don't judge by the surface", reveals and unboxings, before/after splits, anything that is
  plain outside and rich inside; natural history and geology explainers; sparkle as a payoff.
- Avoid for: many objects, flat infographics, fast action, anything that must close again (the halves only open).

## Files
- `spec.js` — palette, materials (bench wood, shell vertex colours, steel, grip, loupe, chips, drip), face/crystal/star/
  light/crack knobs, caption plaque, sound.
- `style.js` — `createStyle(stage)`; custom GLSL: crack overlay (`CRACK_FS`), cut face with agate bands (`FACE_FS`),
  hollow wall (`DOME_FS`), instanced amethyst points (`XTAL_VS/FS`, flat facets from derivatives), star glint sprites
  (`STAR_VS/FS`), planned dust (`DUST_VS/FS`).
- `facets.js` — the planner (pure, Node-safe): `R`, `shellBump/shellR(d)`, `cavR(beta)` (the hollow and the face's hollow
  edge are one curve), `crystalsFor(side)` (300 big + 560 druzy points per half, never through the cut plane, each with
  a seeded star facet), tables `CHISEL`, `CRACK`, `OPEN`, `DRIPS`, `SPARKS`, functions `turnAt`, `chiselAt`, `crackAt`,
  `crackX`, `halfPose`, `poseApply`, `glowAt`, `lightAt`, `dustPlan`, `fingerprint`.

## Props
| prop | what | time hook |
|---|---|---|
| `stone()` | two halves: displaced shell (casts shadows), crack overlay, cut face, hollow wall, crystals, star points, violet spill light; two contact shadows | `userData.update({ t, seat, turn, poses, crack, glow, light, lightI })` |
| `bench()` | 3 m plane, pale birch boards | — |
| `chisel()` | wedge tip, hex shaft, red guard, mushroomed head | `userData.set({ tip, axis, edge, visible })` |
| `loupe()` | folding loupe: black body, chrome ring, glass lens, open cover | — |
| `chips(list)` | flat-shaded rock chips `[x, z, size, ry]` | — |
| `dust(plan)` | planned dust particles (closed-form drift + fade) | `userData.update(t)` |
| `drips(n)` | water beads (world positions from the scene) | `userData.set([{ on, p, sx, sy }])` |
| `caption()` | fixed slate plaque (bottom centre) on the overlay, rolling swap | `userData.show({ a, b, u })` |

## Signature motion
- The stone turns its seam to the chisel and stops; the chisel settles, taps twice, strikes once on the beat.
- The crack is a zig-zag line in the seam that spreads both ways from the chisel point; dust puffs along its front;
  in the last 0.3 s a thin violet thread glows inside it.
- The halves pull apart, swing open like a book to face the camera and tilt back; violet light rises inside.
- A small light sweeps on a closed-form path: facets flash and star sprites flick on and off (visible in stills).

## Sound palette
Low pad bed; a grinding rumble as the stone turns; clacks for the chisel taps; impact + clack + rumble for the strike;
a paper crackle for the running crack; a riser into the opening; thud + whoosh + chime as it opens; soft high chimes on
the light passes; marimba plinks + bubbles as the drips land; chime + marimba chord on the hero. Whooshes on the moves.

## Tuning knobs
`SHELL` (bump amplitudes/frequencies), `CAV` (hollow harmonics), `BAND.w`, `RIND.w`, `CRYSTALS` counts, crystal length
and thickness rules, `CRACK` (amp, width, timing), `OPEN` (sep, swing, tilt), `lightAt`, spec `crystal.sharp/glint`,
`stars.size/level/sharp`, `face.bands`, `light.glint/spill`.

## Limitations (met in the demo)
- The cut is a plane; the crack line wobbles on the shell but the halves part along a flat face.
- Crystals pointing at the camera read as hexagonal blobs in the macro; they read as points only in profile.
- The drips in beat 4 are small bright beads; they read in motion more than in a still.
- The cut face does not cast shadows: with it as a shadow caster a cyan bloom artefact appeared under the opening
  halves at t = 6.6 (cause not isolated); the shells cast the shadows instead.
- The custom shaders (face, hollow, crystals) do not receive the shadow map; the hollow is lit by its own light only.
- The hero is a near-front view: the rough shells behind the faces show only as a brown rim.
