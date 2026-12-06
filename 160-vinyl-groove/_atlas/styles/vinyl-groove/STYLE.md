# Vinyl Groove (`vinyl-groove`, #160)

**Look.** A gloss-black record with a plain tangerine label (no text, no maker) spins on a mint lacquer turntable in a
bright cream studio. The groove is real geometry: one V-section valley spiralling from the edge to the middle, cut
~400x oversize (pitch 5 cm on a 3 m record) and swinging left and right with a seeded waveform, so the relief reads in a
640 px still. The vinyl is one custom shader: gloss reflection of a soft procedural studio, key light on the groove
walls (one wall lit, one dark: the V reads), an anisotropic highlight streak across the grooves with a diffraction
rainbow whose hue runs along the snake, and a pale scatter that grows with loudness so loud passages show as lighter
rings. A chrome tonearm with a yellow cartridge lowers a diamond stylus that rides the exact groove; a graphite scope
strip on the plinth draws the same samples in glowing cyan.

**Good for:** how analogue recording works, "a signal you can see", sound/waveform explainers, macro "zoom into a
surface" reveals, anything about spirals, tracks, archives, playback. **Avoid for:** dark/moody music pieces (the set
is bright by design), real record brands or sleeves, accurate audio engineering claims (pitch, amplitude and speed are
exaggerated by orders of magnitude).

Motion type: Exact — the groove centre line, the record angle (closed-form constant speeds joined by smoothstep ramps)
and the stylus tip (the centre line at the angle under the needle, found by a 6-step fixed-point solve of the arm circle
per t) are closed forms of t; the arm's swing/lower cue, the shimmer and the lift-into-a-waveform are art-directed eased
keys. Not physically scaled: groove pitch, swing and wavelength are ~400x real, and the record turns slowly under the macro lens.

## Files
| file | what |
|---|---|
| `spec.js` | palette, materials, lights, the vinyl shader knobs, arm, scope strip, lifted trace, caption, sound |
| `style.js` | `createStyle`: the vinyl ShaderMaterial, the groove geometry builder, props |
| `groove.js` | **planner** (Node-safe, seeded): waveform, loudness bands, spiral, record angle, arm/needle solve, sound events, fingerprint |

## Props
| prop | returns | hooks |
|---|---|---|
| `deck()` | floor, rounded mint plinth, brushed platter with strobe dots | `userData.platter`, `userData.dots` (rotate with the record) |
| `record()` | groove strip (one mesh, ~33k rows x 8 verts), lead-in and run-out rings, edge, label, spindle | `userData.update({ angle, shimmer:{phi,on}, glow:{phi0,phi1,level}, arm:{a,b,tip} })` |
| `tonearm()` | base, post, arm rest, swinging arm (gimbal, tube, counterweight, headshell, cartridge), world-placed cantilever + diamond | `userData.update(groove.needleAt(t))` → returns the arm's shadow segment for the vinyl shader |
| `scopeStrip()` | foot + leaning graphite panel, gridded screen, glowing trace tube, head dot | `userData.update(values[N], level, live)` |
| `liftTrace()` | glowing cyan tube (points set per frame) | `userData.set(points)`, `userData.level(k)` |
| `caption()` | overlay plate (fixed region x 172..1072, y 44..148 px), roll-over between labels | `userData.show(labelAt(t))` |

## Signature motion
- The record turns by `discAngle(t)`; the groove mesh is static in the disc frame, so the whole spiral is exact at any t.
- After the drop, the stylus tip IS `groove.rCentre(phi)` at the needle's angle; the arm follows only the mean spiral and
  the cantilever bends by exactly the lateral swing (it twitches side to side under the macro lens).
- The wow: a stretch of the centre line glows in its groove, lifts out, turns upright and straightens into a waveform
  (lateral swing rotated 90 deg about the groove direction, amplitude x3).
- The scope strip shows `waveAtS(s)` over the last 0.62 m of groove the needle has passed, newest at the head; it shrinks
  as the needle moves from a loud band into a quiet one.

## Sound palette
Warm pad bed (A, bright 900 Hz); `whir` arm swing; `thud`+`click` needle drop; seeded `tick` crackle from the drop on;
a `pluck` each time the needle passes a beat-pulse peak in the groove, gain following loudness (so the music gets
quieter as the needle reaches the quiet band); `whoosh` camera moves, `chime` glow, `riser` lift, `sparkle` as the
waveform settles. Every cue comes from `groove.planEvents` / the scene's CUE table.

## Tuning knobs
- `groove.G`: `pitch`, `W`/`D` (groove half-width/depth), `Amax` (keep `2*Amax + 2*W < pitch`), `lambda`, `Lp`, `bands`
  (loud/quiet rings by turn), `omega` (record speed keys), `arm` (pivot, design needle angle, cue times), `contactK`.
- `spec.vinyl`: `wallLight` (V contrast), `streak`, `rainbow` (`scale` + hue swing), `loud.scatter` (band visibility),
  `shimmer`, `glow`, `armShadow`.
- `spec.scope`: `window` (metres of groove shown), `amp`, `center`, `tilt`. `spec.trace`: `lift`, `exag`, `tube`.

## Known limitations
- Never watched in motion; audio measured, not heard.
- The groove walls are a radial cross-section (not perpendicular to the swinging groove), so the V is ~15 % narrower
  where the swing is steepest. Wall highlights break into short dashes on loud grooves in the wides (glitter); it reads as
  sheen but adds bitrate.
- The vinyl shader does not receive real shadows: the arm/cartridge shadow is a projected capsule + disc.
- The needle's lateral offset snaps in over one frame at the drop (the arm hovers on the mean spiral until contact).
- The stylus twitch is ~20 px at the beat-4 framing: readable in motion, subtle in a still (the scope strip carries it).
- One record speed profile; the beat-1 shimmer is one turn long and travels ~15 turns in 2.5 s (a streak, not a dot).
