# Holo Foil (`holo-foil`)

Tilt for treasure. Collectible cards on a bright white desk under one narrow key light from the left. The cards are
silver holographic foil printed with transparent inks, inside embossed silver frames, with original abstract art only
(a comet, faceted stars, a crystal emblem). Seen straight on, the foil is plain mid-grey; tilt a card away from the
light and a rainbow band slides across it, region by region: horizontal stripes on the field, star facets and crystal
shards whose grooves turn, comet-head sectors, and on the rare card a chirped field that holds a whole rainbow at once.
Card backs are navy with a printed silver lattice; a face-down deck and a row of face-down cards fill the desk.

Demo: `139-holo-foil` — "Tilt for treasure" (15 s, 5 beats: A plain card? Tilt it / Tiny grooves split light / Each
angle, a new colour / Patterns hide in the foil / The rare one: full rainbow). Wow: beat 5, the rare full-art card
flips last (12.35–12.77 s), lifts and rocks so diagonal rainbow bands sweep across it (12.8–15 s).

Motion type: analytical colour, art-directed motion. The colour is the reflection-grating equation evaluated per pixel
(order 1 and 2, groove spacing 500 nm, a Gaussian of width 0.24 across the groove direction standing in for the light's
size and imperfect grooves) — a real relation, but a simplified one: no diffraction efficiency, no polarisation, no
interference within the foil, one directional key light. The card poses, flips and camera are hand-authored eased key
tables (inOutSine / inOutCubic), not physics. The macro cutaway is a schematic: its spectrum fan uses an illustrative
groove spacing (900 nm) so the fan opens between the incoming and the mirror beam; the card shading uses 500 nm.

## Signature mechanic (`foil.js`, Node-safe; `style.plan` / `style.motion`)

- `OPTICS` (d, sigma, orders, key light direction), `spectral(nm)`, `diffract(u, w, O, d)` — the same formulas are in
  the foil shader (GLSL). u = (L+V)·g, w = (L+V)·b in the card's plane; colour = spectral(d|u|/m)·exp(−(w/σ)²).
- `makeDesigns(seed)` → the pattern table for each card: background field (stripe angle), polygons with their own
  grating angle (`star` facets, `crystal` shards, `comet` head sectors + tail), foil "full" or a holo "window",
  `chirp` (groove spacing varying along a direction: the rare card's full rainbow). `gratingAt(design, x, y)` reads it.
- `createPlan(cfg)` → `heroPose(t)`, `fanPose(i, t)` (flip 0..1 with a sine lift; the rare card's rock keys), `macro(t)`
  (grow, beam, fan, fade), `events` (tilts, bands, dive, grooves, beam, fan, flips, landings, reveal, waves).
- `cardFrame(pose)`, `shadeAt`, `cardReport(design, pose, cam, { kind })` — the optics in Node; the demo gates the
  storyboard on it (plain at 0 s, band at 1.2 s, field dark but facets lit in beat 4, rare ≥ 50 % in colour).
- `fingerprint(plan, designs)` is recorded in the demo and checked in Node and the page.

## Props (`style.props`)

| prop | what |
|---|---|
| `desk(o)` | white paper desk plane (even paper texture), receives shadows |
| `card(design, { ppm })` | rounded card slab: foil-shader front, printed back, card-stock edge; `userData.setPose({ p, yaw, a, b, flip })`, `userData.inner` |
| `deck(o)` | a face-down stack + two loose cards |
| `macroCutaway()` | sawtooth groove block (iridescent metal) on a card-stock slab + incoming / mirror / spectrum beams; `userData.update(state, Lc)` |
| `caption()` | overlay plate (bottom-left, fixed) with a holo stripe, two-line labels rolling up between beats |

## Sound palette

Bright pad bed (196 Hz, maj9, low-pass 1500 Hz), soft whooshes on each tilt, a sparkle as each band crosses, whoosh in
and out for the macro dive, rising ticks as the grooves rise, a riser for the beam and a blip run for the spectrum fan,
sparkle twinkles in the pattern beat, a whoosh + riser into the fan, a paper flick and a tick for every flip and
landing (panned across the row), a chime at the rare reveal and sparkles on its wave. Measured, not listened to.

## Tuning knobs

`foil.js OPTICS` (d, sigma, orders, light), `spec.foil` (silver, envTop/envHorizon — what flat foil mirrors, so how grey
it reads; diffGain; glint power/level — keep narrow; ink lighting; frameTint), `CARD.emboss`, design `tint.alpha`
(transparent ink over the foil), `chirp`, `spec.macro` (block size, beams, schematicD), `spec.caption`.

## Good for / avoid for

- Good for: diffraction / interference / "why does it shimmer" explainers, collectibles, reveals and rarity, anything
  where a viewing angle changes what you see (security holograms, structural colour, CDs), premium product shimmer.
- Avoid for: dark or moody looks (the foil needs a bright set and one clear key light), fine text on the foil, scenes
  where the camera orbits widely (the colour depends on the eye: big camera moves recolour everything).

## Known limitations

- The foil front does not receive shadows (custom ShaderMaterial); overlapping cards do not shade each other's faces.
- The camera is near top-down; at grazing views the flat-card frame (tangents from the model matrix; no
  `computeTangents` needed because the cards are flat) still holds, but the grey "plain" state only exists near head-on.
- Portrait cards in 16:9: the hero shot fills the height; a deck and the face-down row fill the sides.
- Pattern facets light one or two at a time (σ = 0.24): beat 4 reads as sparkle, not as whole stars glowing.
- The macro fan's spacing is schematic (see Motion type). Card art is abstract; no text is printed on the cards.
- Never watched in motion by the author; audio measured, not heard.
