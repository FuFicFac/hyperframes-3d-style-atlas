# Snow Globe (`snow-globe`, 125)

**Look.** A water-filled glass dome on a turned, clear-coated walnut base with a brass ring, on a light oak desk in
front of a big, softly out-of-focus window (blue winter sky, snowy hills, a row of distant pines). Inside: a snowy mound
with a red-and-white striped lighthouse (warm lamp room), five small gable-roofed houses in bright flat colours with
glowing windows, and low-poly pines with snow tips. The glass is an opaque shader shell that samples a same-frame
pre-render of the scene without the glass: the interior is magnified like a water lens at the centre and pulled in at
the rim, with fresnel, a soft window highlight and a hot spot. Neutral tone mapping, bright and saturated; the only
bloom is the lighthouse lens when it turns toward the viewer. The caption is a navy two-line plate with a snowflake icon
at the right middle of the frame; the globe is framed left of it in every shot.

Motion type: analytical (closed-form flake paths planned backwards from a seeded resting spot and settle time:
an exponentially decaying swirl plus a linear terminal fall plus a decaying up-draft bump; no simulation, no collision
between flakes, not a fluid model). The shake, the white-out haze, the tip angle, cap growth and the lens rotation are
art-directed curves.

## Good for / avoid for
- Good for: "stir it up, then let it settle" stories (noise that clears, a mess that resolves, waiting it out), seasonal
  or cosy explainers, before/after reveals through a white-out, anything about many small things each finding its place.
- Avoid for: dark or moody pieces, anything needing a big readable object inside (the world is toy scale), physically
  exact sedimentation claims, long holds on a static camera with thousands of flakes (bitrate).

## Planner — `flurry.js` (Node-safe, no THREE)
`createFlurry(opts)` → plan: `flakeAt(i, t)`, `alphaAt(i, t)` (settled flakes melt into the cap), `path(i, τ)`, `tipAt(t)`,
`milkAt(t)`, `capAt(surface, t)`, `lampAngle(t)`, `hero` (flakes chosen for the macro beat; optional `hero.accept`),
`events` (lift, tips, white-out, clear, every Nth landing in order, drifters landing before the shake, lens glints),
`landTimes`, `airborneAt(t)`. Each flake: resting surface (ground / one of the roofs / one of the pines, by area share)
and point, settle time `T = min + span·u^skew`, cloud start radius/height, spin ω, up-draft w, flutter. Surfaces, times
and events come from the integer RNG only, so `fingerprint(plan)` agrees in Node and Chrome. Also exports `GLOBE`,
`VILLAGE`, `groundY`, `shellR`, `houseFrame`, `roofPoint`, `pineBase`.

## Props (style.js)
| prop | what |
|---|---|
| `room()` | oak desk plane + painted, blurred window wall (CPU canvas, once) + soft contact shadow under the globe |
| `globe(plan)` | `{ group, update(t, { heroOn, heroGrow }) }`: tipping base + interior (ground, lighthouse, houses, pines, ONE Points draw call for all flakes + dotted hero trails, blizzard haze sphere) + glass shell |
| `caption()` | overlay plate, label split into two balanced lines, vertical roll between labels (`show({ a, b, u })`) |
| `base`, `lighthouse`, `house(hs)`, `pine(p)`, `snowGround` | the pieces, usable alone |
| `style.render(t)` | ALWAYS use instead of `stage.render`: glass pre-pass (glass hidden, interior shown) then the frame (interior hidden) |

## Signature motion
1. A few flakes still drift down at the start (the tail of the previous shake: same closed form, shifted in time).
2. The globe tips hard twice about the base edge it leans on; every flake lifts into the cloud; the water lags the glass.
3. White-out: a blizzard-textured haze sphere fills the dome completely, then clears and the village returns through it.
4. Each flake swirls (decaying spin) and falls to exactly its planned spot; hero flakes draw dotted blue trails in the macro.
5. Settled flakes fade into snow caps on the roofs (thickness ∝ settled fraction^1.6) and pine tips; the lens glints.

## Sound palette
Warm pad bed (G, maj9, 1.5 kHz); `paper` rustle + `whoosh` for the lift; a `thud` + `whoosh` per tip; `riser` + sparkle
`chime` into the white-out; `whoosh` out as it clears; soft `pluck`s on a pentatonic for every 60th flake landing (roof
landings a little louder); a `chime` per lens glint; a last pluck for the very last flake.

## Knobs
`spec.glass` (mag, rimPull, highlight box, spot), `spec.flakes` (brightness, hero trail colour/alpha/size, focus `dim`),
`spec.flakes.milk` (blizzard colours), `spec.village.houseCap/pineCap`, `spec.lamp` (glint, power), `spec.room.window`;
planner opts `n`, `settle` (min/span/skew/tMax), `swirl` (omega, tau, up), `cloud`, `drift`, `milk`, `share`, `size`, `hero`.

## Known limitations
- Flakes are camera-facing point sprites (a soft six-armed star); settled flakes are faded out rather than lying flat.
- The water-lens refraction is a screen-space approximation (magnify about the projected centre + rim pull), not a ray
  trace; the background seen through the rim is not mirrored as real glass would show it.
- No flake-flake or flake-object collision: paths are clamped inside the glass and above the ground only.
- The white-out haze is a textured sphere, not volumetric; its flecks are procedural and separate from the planned flakes.
- Lighthouse glint sound times are computed from the planned camera bearing; the picture uses the real camera, so they
  agree only while the camera follows its keys (always, in the demo).
- Interior lighting comes from the room lights straight through the glass (no caustics).
