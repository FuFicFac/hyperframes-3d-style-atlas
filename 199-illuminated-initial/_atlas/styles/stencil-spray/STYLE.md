# Stencil Spray (`stencil-spray`)

**Look.** A sunlit street wall: ~1200 rounded bricks in running bond over a recessed mortar plane, all painted coral, with a
few worn chips at the joints, standing on a concrete pavement. The sun rakes in low from the left, so every brick, card
edge and the floating can throw long shadows to the right. Slate-grey card stencils (4 mm thick, lighter cut edge,
masking tape across the corners) carry real cut-out holes. A plain spray can (body in its paint colour, metal dome and
rim, actuator, nozzle; no label) floats, shakes and sprays: a soft plume of mist with depth and a stream of droplets runs
from the nozzle to the card. Paint builds as a soft airbrush gradient with fine droplet speckle at the fringe; on the
card it lands everywhere (a fuzzy cloud), on the wall only through the holes, so lifting the card leaves a crisp shape
that runs over bricks and into the mortar. The image is an original three-layer stencil: a paper plane (white base, teal
far wing, black keel with a drip and a black shadow line) trailing a looping dotted line (teal). Neutral tone mapping;
caption on a cream plate with a teal edge in a condensed bold face.

Demo: `197-stencil-spray` — "Cut, spray, lift" (15 s, 5 beats: A card with holes cut out / Spray across the gaps /
Lift: a sharp white shape / Second card, second colour / Cut, spray, lift). Wow: beat 3, 6.0–7.4 s — the white card
hinges away from its top tape, glides aside and turns its fuzzy sprayed face (with the plane-shaped hole) to the camera
next to the crisp white plane it left on the bricks.

Motion type: exact closed-form deposit along a planned path, art-directed choreography. Paint deposit is the exact time
integral of a Gaussian footprint dragged at constant speed along each straight segment of the can path
(`D = P · exp(−d²/2σ²) · [Φ(s/σ) − Φ((s − L(t))/σ)]`, plus a wide faint halo term); the shader evaluates it live for the
layer being sprayed and reads a texture baked once at load (the same formula at t = ∞) for finished layers, so a frame is a
lookup by t. This replaces the storyboard's "precomputed accumulation" grid with the exact integral it would approximate.
Coverage is a picture model (`1 − exp(−k·D)` blended with a speckle threshold), not a measured paint behaviour. Drips start
when the deposit at a fixed anchor first exceeds a threshold (bisection on the closed form) and run down at a fixed speed
to a maximum length. Card moves (bounce swing about the bottom edge, hinge about the top tape, Bezier glides, quaternion
slerps, a leaning stack resolved once from card heights) and can paths (Hermite keys, nozzle-anchored, velocity lean,
sinusoidal shake) are art-directed; no physics, no fluid, no overspray beyond the card edges.

## Signature mechanic (`spray-plan.js`, Node-safe; `style.plan` / `style.motion`)

- `DESIGN` — the original artwork as plain shapes in image coordinates (metres, origin `IMG` on the wall face): the plane
  polygon, an inset far-wing triangle, a keel triangle, a shadow-line capsule and the dotted loop (a prolate cycloid on a
  rising slant, dots placed by arc length, growing toward the plane, skipped where they would touch the plane or each
  other at the loop crossing). Each layer has a card rectangle and a hole list. `sdShape` / `sdLayer` give signed distances.
- `createSprayPlan(cfg)` → `{ layers, cards, cans, drips, depositAt(k, u, v, t), pathAt, cardAt, tapeAt, canAt,
  layerModes(t), bakeFinal(nx, ny), bakeSDF(nx, ny), events(), fingerprint(), quat }`.
  - Strokes per layer (`STROKES`): spray-on polylines and spray-off moves (turnaround arcs, swoops); the whole path is
    timed into the layer's spray window by length (moves faster), giving constant-speed segments `{ax, ay, bx, by, t0, t1, P}`.
  - `depositAt` = the closed form above (Abramowitz–Stegun erf; the GLSL uses the same polynomial).
  - Card pose = pivot (back-top edge centre) + quaternion: entry (`swingUp` about the bottom edge with an outBounce, or
    `slideIn` hinged open), flat, hinge about the top tape, optional `present` glide (to a world point, yawed to the
    camera), exit along a Bezier (`exitVia: "down"` drops first) into a leaning stack where each card's top rests on the
    card already in front of the wall.
  - Can pose: Hermite keys before and after the path; on the path the nozzle sits `NOZZLE_H` (0.3 m) off the card face;
    the can hangs from its nozzle, leans with its velocity, shakes in its shake window.
  - Events: card slap, fly, tape, lift, stack landing, can in/out/park, one rattle per half shake cycle, one hiss per stroke.
  - `fingerprint()` hashes segments, dots, events and stack poses; the scene records it and throws in Node or Chrome on a
    mismatch (`SPRAY_RECORD=1` to re-record).
- Bakes at page load (~0.7 s on the M1 Pro in Node): final deposit 360 × 190 (6 mm) and hole SDF 860 × 460 (2.5 mm), both
  RGBA half float over the card bounds.

## Good for / avoid for

- Good for: layering and masking ideas (what the mask covers stays untouched), "negative makes the positive", registration
  and order of passes, street-art / poster / signage looks, reveal-by-lifting moments, anything where a soft process
  produces a crisp result.
- Avoid for: fine detail or small text in the stencil (holes under ~1.5 cm read as dots; stencils need bridges, closed
  counters would fall out), many layers (each needs its own card, can and ~1 s), dark or night scenes (the raking sun is
  the look), very long holds on the speckled fringe under a moving camera (bitrate).

## Props (`style.props`)

| prop | what it is |
|---|---|
| `stencilWall(plan)` | everything below wired to one plan; `update(t)` sets every uniform and pose. Returns `{ group, cards, cans, mist, uniforms, update }` |
| `wall(uniforms)` | instanced rounded bricks (running bond, per-brick jitter and tone) + recessed mortar plane, one paint shader |
| `pavement()` | concrete slab with seeded noise and joints (DataTexture, mipmapped) |
| `card(uniforms, k, plan)` | slate card with real holes (`cardGeometry`), front = paint shader (own layer, unmasked), back, cut edge, four tapes; returns the pivot group |
| `can(k)` | spray can, origin at the bottom centre, nozzle on −Z |
| `mist()` | ray-marched plume cone (closed, BackSide, 14 steps of a Gaussian density with drifting swirls) + droplet Points |
| `caption()` | overlay caption, `userData.show(prev, text, u)` rolls the old line up and out as the new one rolls in |

Paint shader (`PAINT_GLSL`, shared by bricks, mortar and card fronts): `deposits(p)` (live closed form for the layer in
mode 1, baked texture for mode 2, zero before), `coverage(D, n)` (smooth share + speckle threshold, no speckle at zero
deposit), `drips(p, layer, surface)`; the wall multiplies each layer by its hole mask (SDF anti-aliased with `fwidth`,
computed unconditionally) and stacks white → teal → black; paint is satin (lower roughness) over the matte wall.

## Sound palette

Street room tone (low `pad` 98 Hz + sub `rumble` + a faint distant `murmur`), a soft low beat (`thud` at 96 BPM), card
slaps (`paper` with fold + high `thud`), tape strips (short dense `paper`), ball rattle while the can shakes (`clack` +
`click` per half cycle, from the plan), a hiss per spray stroke (`penScratch` at speed 6 + a bright `whoosh`, timed and
sized from the path table), card flaps on each lift (`paper` + `whoosh` out), whooshes as cards and cans fly, a `clack`
when a can parks, and a `marimba` chord when the white shape is revealed and again on the hero. Measured (not heard):
sfx.wav mean about −21 dB, peak about −2 dBFS.

## Tuning knobs (`spec.js`)

`palette` (wall, paints, card), `wall` (brick size/joint/radius/jitter, tone, mortar depth, wear thresholds), `paint`
(`kc` coverage gain, `speckScale`, `speckSoft`, `smooth` share, roughness), `card`, `tapeShape`, `can`, `mist`
(`coneRadius` in sigmas, `level`, `density`, `width`, `light` per layer, droplet count/size/rate, turbulence),
`pavementLook`, `caption`, `sound`. Per demo (`scene.config.js` → `PLAN_CFG`): spray windows, σ, halo and pass strength
`P` per layer; card entry/lift/present/exit windows and stack leans; can keys and shake; drip anchors, thresholds, speeds.

## Known limitations

- A top-hinged lift shows the BACK of the card to any viewer below the card plane; to show the fuzzy face next to the crisp
  shape the white card glides aside and turns to the camera ("present"), which is choreography, not how a person lifts.
- During its lift the card's long raking shadow crosses the plane's nose for ~0.5 s; the teal card drops past the piece
  edge-on for ~0.4 s in beat 4 (busy but brief).
- In the hero the stack shows only the upper part of the cards (the teal dots and white fuzz read; the black card's cloud
  sits below frame) so the piece can stay large; the piece fills about two-thirds of the frame width.
- White mist over already-white paint is low contrast; the plume reads best against the slate card.
- Paint sits on the surface colour only (no thickness); drips are a picture (fixed speed, no pooling physics).
- No overspray outside the card edges (the cards are cut ≥ 3σ larger than the path).
- Card drips on the white card are small (white on a white cloud); the wall drip on the black keel is the visible one.
- Text uses `DIN Condensed` from the system font stack (falls back to Avenir Next Condensed / Arial Narrow / Impact).
