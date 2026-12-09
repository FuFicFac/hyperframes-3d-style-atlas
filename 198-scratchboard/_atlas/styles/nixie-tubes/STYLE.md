# Nixie Tubes (`nixie-tubes`)

Ten digits, one glows. Six glass display tubes stand in a row, each seated in a polished brass collar on a dark walnut
base, on a dim workshop bench in front of a dark warm wall. Inside every tube a coarse hexagonal anode mesh wraps the
front and back of a stack of ten thin wire numerals 0–9 set one behind another (17 mm apart at the 10x "toy scale" the
style uses: a tube is 22 cm across), held between two mica spacers on side rods above a dark stem with its pins.
Unlit numerals read as faint grey wires; the lit cathode is an HDR orange wire (`#ff7a2a` core, a hotter centre) with
a soft halo card at its own depth, a faint violet haze near the base, an orange sheen on the glass and a glow pool on
the walnut. Dark by design: the subject glows and fills the frame, and the glass, brass, mesh and unlit wires are lit
by a soft warm key, a cool rim and a baked dim-workshop environment (softbox and strip reflections on the glass).

Demo: `189-nixie-tubes` — "Ten digits, one glows" (15 s, 5 beats: Six glass tubes warming up / Ten wire digits,
stacked / Only one glows at a time / The count carries left / One hundred and ninety). The count stops on **000190**:
the number of styles in this atlas. Wow: beat 2, 3.0–6.0 s — a three-quarter close-up of the units tube shows the ten
stacked wire numerals, with 0 lit in the middle of the stack, then 1 (front), 2 (middle), 3 (back) in turn.
Beat 1's label is the storyboard's words without its comma ("Six glass tubes, warming up" is 27 characters; the
limit is 26).

Motion type: exact plan for the count and the digit table (an integer counter whose step times are planned; every
tube shows one decimal digit of the count; 0 → 190 with the final count at 11.983 s, so the 12.0 s frame is the first
to show 000190 — asserted in the planner and in the demo). Art-directed for everything about the glow: the ~15 ms
strike and ~60 ms die-off of a cathode, the strike stutter, the camera-shutter average while the units roll, the halo,
haze, glass sheen, wood pool and the beat-5 breath are illustrations, not gas-discharge physics. The stack order
(front to back 1 6 9 4 2 0 7 5 8 3) was chosen so 1, 2, 3 step front, middle, back; real tube types use their own
orders. Numeral shapes, spacing and the 10x scale are chosen for legibility, not copied from a real tube.

## Signature mechanic (`tube-plan.js`, Node-safe; `style.plan` / `style.motion`)

- `TUBE` geometry (pitch 0.235, glass R 0.11, dome, pip, numeral 0.22 tall from y 0.135, depth step `dz` 0.017,
  wire radius 2.6 mm, mesh, mica, collar, base, stem), `STACK` (front → back), `depthOf(d)`, `tubeX(i)`.
- `GLYPHS` / `glyphPolylines(d)`: the ten numerals as single-stroke wire centre-lines (lines + elliptical arcs,
  filleted), built in code.
- `buildCountTimes(cfg)`: when the count becomes k. Slow steps on half-frames (beat 2: 1, 2, 3), medium steps of
  whole frames shrinking geometrically but never under 3 frames (beat 3: no flicker aliasing at 30 fps), then a fast
  phase whose rate is the polynomial rate0 + (rate1 − rate0)s + A·s(1 − s) (A solved so it lands exactly; peak ≈ 98
  counts/s, so the tens tube still changes no faster than every 3 frames), then explicit landing steps of 3, 4, 5, 6
  frames onto 190. Only + − × / in the fast phase, so Node (sound) and Chrome (picture) compute identical times.
- `createPlan(cfg)` → `{ count(t), digits(t), tube(i, t), changes, events, ... }`. `tube(i, t)` returns the ten
  cathode levels: the current digit rises with τ 6 ms, each of the last six switched-off digits dies with τ 22 ms
  (≈ 60 ms to dark); before its strike a tube is dark, the strike plays a seeded frame-quantised stutter; when a
  tube's local change interval is under 1/12 s the levels are averaged over the frame interval (8 taps, a 360°
  shutter) so a rolling digit reads as a blur instead of strobing every k-th numeral; the summed glow is capped.
- `events`: strike (per tube), tick (units changes, with the gap to the previous change), carry (any other tube),
  stop → SCORE via `kit/schedule.scoreFromEvents`.
- Assertions: count(land) = 190, count(land − 1 frame) = 189, strictly increasing times, beat-3 steps ≥ 3 frames,
  last three counts ≥ 3 frames apart. `fingerprint(plan)` (times, changes, count and lit cathode per frame — integer
  data only) is recorded in the demo and checked in Node and the page.

## Props (`style.props`)

| prop | what |
|---|---|
| `room()` | dark wood bench (woodTexture) + dim wall painted once with a warm pool of light |
| `display(plan)` | walnut base (rounded box, wood texture, clearcoat) + six `tube(i)`; `userData.update(t, camera)` reads `plan.tube(i, t)` and sets every cathode, halo, mesh tint, glass sheen, pool and haze; it also orders the transparent layers far tube first from the camera position |
| `tube(i)` | brass collar (lathe), stem + 11 pins, two mica spacers, four side rods, ten swept-wire numerals (own materials), ten halo cards (additive, baked blurred glyph), front + back cylindrical hex anode mesh (analytic AA hex lines in the shader), violet haze sprite, lathed glass envelope as back + front shells (fresnel glass + reflected glow sheen), walnut glow pool |
| `caption()` | overlay plate (bottom centre, fixed), one-line labels rolling up from each beat start; a tiny lit "0" in a glass ring as the accent |

Brass gets its own brighter reflection room (a lamp-lit front wall and a warm floor baked into a second PMREM), so the
collars read as polished brass without washing the glass, which reflects the dim room.

## Sound palette

A low warm pad and a faint 60 Hz mains hum as the bed; per tube in beat 1 a short buzz and a click as it strikes; a
small high tick per units change (softer as the gaps shrink, so the fast roll is a rattle, not a roar); a lower tick
per carry, pitched by tube (hundreds a little louder); soft whooshes for the four camera moves; at the stop a warm
five-note pad chord and a marimba arpeggio. Measured, not listened to.

## Tuning knobs (spec.js)

`glow` (core colour and HDR strength, hot mix, halo level / blur / mix, mesh, wire and glass tints, wire dimming in a
lit tube, pool, violet haze), `glass` (fresnel alphas, rim, env), `hexMesh` (line width, opacities), `env` and
`brassEnv` (what the glass and the brass reflect), `room`, `wood`, `post.bloom`, `caption`, `sound`; in
`tube-plan.js` `TUBE` (pitch, sizes, depth step) and `STACK`; in the demo: strike times, count phases, rise / fall,
shutter thresholds, breath, shots.

## Good for / avoid for

- Good for: counters and tallies, countdowns, readouts of a few digits, "one of many states at a time" metaphors
  (one-hot encoding, selection, multiplexing), retro-tech and instrument close-ups, night or workshop moods.
- Avoid for: letters or words (numerals only), more than ~8 tubes in one shot, bright daylight looks, content where
  the exact rate of a real counter matters, anything needing a specific real tube's stack order or shape.

## Known limitations

- The glow is not a gas discharge: no sheath thickness from current, no cathode poisoning, no blue mercury tint.
- Unlit wires are dimmed in a lit tube as an exposure illustration (the glow sets the eye); front-stack wires still
  partly hide a lit numeral at the back in front views (as in real tubes), so back numerals read a little weaker.
- During the fast roll (beat 4) the units tube shows a shutter-averaged blur of two to four numerals; a single frame
  there is not one digit.
- The 60 ms die-off leaves a faint ghost of the previous numeral in the first frame after each switch.
- The halo is a flat card at the numeral's depth: from far off-axis (> ~70°) it thins out.
- No point lights: the glow does not shade neighbouring tubes; the wood pool and glass sheen stand in for it.
- Never watched in motion by the author; audio measured, not heard.
