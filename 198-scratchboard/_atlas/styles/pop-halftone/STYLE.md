# Pop Halftone (`pop-halftone`)

Dots make the picture. A bright print-shop light table (white opal glass glowing in a white frame, a steel register-pin
bar with two pins along the back) on a pale bench. Four clear acetate films, each printed with one ink: big round
yellow dots, red dots and blue dots, each on its own tilted screen (0°, 15°, 75°; 3.4 mm pitch, so about 10 px in the
final wide and 40–50 px in the close-up), and a black film of bold outlines. Stacked on the pins, the films multiply the
light that comes up through them, so the inks overprint like transparent inks: red on yellow reads deep orange-red,
blue on yellow green, and small red dots inside solid yellow read orange by proximity. Together they make an original
comic-style panel: a ringing rotary telephone (handset jumping off its cradle, coiled cord, vibration arcs) inside a
two-tone starburst, a hand-lettered "RING!" with a red block shadow, a light-blue dot sky, and a black frame line with
a clear margin round it (the "white border" is the bare film over the glowing glass). Each film carries the same four
registration marks and two punched holes; each is hand-trimmed a little differently, so the cut edges step in a
close-up. No tone mapping (every lit value is kept at or under 1, so the inks read as designed), a faint vignette, no
bloom, no grain. Captions sit in a comic narration box (pale yellow plate, black border, hard offset shadow,
Chalkboard SE bold, a small three-ink dot rosette as its icon), bottom centre on the overlay; labels roll between
beats so exactly one is always readable.

Demo: `196-pop-halftone`, "Dots make the picture" (15 s, 5 beats, labels word for word from the storyboard):
1. One sheet of yellow dots (0.0) — the yellow film drops onto the pins; red, blue and black wait fanned above and
   behind the table; the camera pushes in until the yellow dots are big.
2. Add red, then blue (3.0) — the red film slides in and drops (lands 3.95 s), then the blue (5.45 s); the shapes
   start to read.
3. Black lines lock it in (6.0) — the black film swings in high and far out of register (from 5.6 s), drops and lands
   at 6.92 s; the lines close onto the colour shapes, a small camera kick and the phone bell rings. **Wow** (still
   at 7.2 s).
4. Up close: only dots (9.0) — push in (8.3–9.9 s) past the phone to the right edge of the panel: separate red, yellow and blue dots, the black
   frame line and its shadow, a registration mark split into four colours by parallax, the stepped film edges.
5. Dots make the picture (12.0) — pull back across the phone (11.3–13.2 s); the dots fuse into a bold panel that fills the frame;
   a last bell ring and a brassy stab.

Motion type: exact plan. Nothing is simulated. `dot-plan.js` holds the art as vector shapes and a region tone table;
every film pose is a closed-form function of t (hover with a sine bob, an inOutCubic slide to 4.5 cm above register
with a sine lift and flutter, a quadratic fall onto the pins, one half-sine hop of 1.6 mm), and the camera kick is a
decaying sine. The halftone is a geometric model (circular dots on rotated square screens, radius from a four-level
table, overprint = product of per-film transmittances in linear light), not a spectral ink model or a measured screen.
The film shadows are analytic (one key-light direction, penumbra = distance x a fixed angular light size). Gaps
between registered films (1.3 mm) and the film trims are art-directed, not measured. Not checked against a real
light table or a real comic printing process.

**Good for:** how layered printing / colour separation works, "simple parts add up to a picture", registration and
alignment, overprint and colour mixing, pop / comic / zine looks, before-and-after reveals where one layer makes the
picture readable. **Avoid for:** photographic subjects (the art is flat regions with four tone levels), small text in
the art (the dot screen breaks thin strokes; put fine text on the black film), long holds on huge dot fields under a
moving camera (bitrate), dark moods.

## Planner (`dot-plan.js`; THREE-free, DOM-free, Node-safe; `style.plan` / `style.motion`)

| export | what |
|---|---|
| `PANEL`, `LEVELS`, `TONE_MAX`, `REGIONS`, `FILMS` | panel size in mm (600 x 360, X right, Y down); the four dot radii (fraction of pitch) every film may use; region -> level index per film (yellow, red, blue) |
| `buildArt({ seed })` | the artwork as items `{ shape, fill: region, fillW?, ink: { mode: outline / solid / stroke, w } }`: seeded 15-point starburst + a scaled inner copy, phone body / shade / highlight / prongs / base, dial with ten finger holes, cap and finger stop, the lifted handset, a prolate-cycloid coiled cord, vibration arcs and emanata, and "RING!" built from the kit stroke font with fat round strokes (seeded per-letter tilt, size and bounce) and a seven-step block shadow |
| `paintTones(ctx, art, k)` / `paintInk(ctx, art, k)` | draw the art into any canvas-like 2D context: the tone canvas (r, g, b = yellow, red, blue dot radius) and the black ink mask (composite ops cut the letter and block-shadow outlines) |
| `sdfFromMask(alpha, w, h, range)` | exact squared EDT (lower envelope of parabolas, both signs) -> 8-bit signed distance field, refined by the anti-aliased edge coverage (1800 x 1080 in ~120 ms) |
| `meanCoverage(r)` | closed-form ink coverage of a dot radius on a square screen (overlaps clipped) |
| `createPlan(cfg)` | `{ films, poseAt(i, t), shakeAt(t), events, fingerprint() }`; asserts each film's slide < drop < land order and that films land in order. Events: `slide`, `land`, `ring` strikes (18/s, two bells alternating), `push`, `pull`, `stab` -> SCORE via `kit/schedule.scoreFromEvents`. `fingerprint()` is recorded in the demo and checked in Node and the page |

## Props (`style.props`)

| prop | what |
|---|---|
| `lightTable()` | glowing glass (MeshStandard + emission, film shadows injected), white rounded frame ring (extruded, bevelled), dark gasket, register pin bar + two domed pins, pale bench; all lit surfaces get the films' analytic shadows |
| `films(plan, art)` | four film planes with one `ShaderMaterial` each, CUSTOM MULTIPLY blending (`dst x src`), plus a thin cut-edge box per film; `userData.update(t)` poses them from `plan.poseAt` and refreshes the world->film matrices the shadow code reads |
| `artTextures(art)` | the tone canvas (NearestFilter, no mipmaps: tones are read at dot-cell centres) and the black SDF DataTexture (LinearFilter), built once and uploaded at build |
| `withFilmShadow(material)` | injects the film-shadow product into any lit material's diffuse light |
| `caption()` | comic narration box on the overlay; `userData.show({ a, b, u })` rolls the old label up and out while the new one rolls in |

## How the film shader works (copy this for other layered-screen looks)

Per pixel of film i: rotate the film coordinate into the film's screen (angle), find the cell, and evaluate the own
dot plus the two axial neighbours toward the pixel (dots up to 0.63 pitch overlap into near-solid colour with tiny
star holes). Each dot reads the tone at its CELL CENTRE (so every dot is a whole circle), quantises it to the level table and
is drawn as an anti-aliased circle (`fwidth`, computed once, outside any branch). Below ~4 px per cell the coverage
fades to the mean tone at the pixel itself (no aliasing, smooth region edges far away). The black film reads the SDF.
Registration marks and punched holes are analytic. Output = acetate tint x mix(1, ink transmittance, coverage), drawn
with `CustomBlending` (`ZeroFactor`, `SrcColorFactor`): order-independent, so the four films never need sorting. A
post stack is required so this multiply happens in the linear half-float target (the canvas buffer is sRGB-encoded).
Shadows: for each lit point the key-light ray is intersected with every film plane (inverse world matrix per film),
the same coverage function is evaluated there with the blur widened by distance x light size, and the product of the
four transmittances multiplies the direct (and 60 % of the ambient) diffuse light.

## Sound palette (all from `plan.events`)

A bright pad bed (G major add 9, 1.5 kHz low-pass); per film a crisp acetate `paper` slide plus a soft `whoosh`; on
landing a `pop`, a pin `clack` and one rising `marimba` note (G4, B4, D5, G5); the black film adds a `thud` and a
`sparkle`; a cartoon bell ring = rapid alternating `chime` strikes (two pitches, 18 per second) with soft clapper ticks,
two bursts after the black film lands and a short one as beat 5 starts; whooshes for the push-in and pull-back;
a brassy final stab = four held saw-like `servo` tones (G3 B3 D4 G4) + `thud` + `chime`. Measured, not listened to.

## Tuning knobs (spec.js)

`palette.ink*` (display colour of 100 % ink over white, converted to linear transmittance), `palette.acetate`;
`dots.pitch`, `dots.angles`, `dots.fadePx`; `sheet.trims` (per-film size and offset), `sheet.gap`, `sheet.base`,
`sheet.edgeBand`, `sheet.edgeDark`, `sheet.regMark`, `sheet.holes`; `table.glow` / `table.room` (how much of the glass
brightness is reflected room light, i.e. how dark the film shadows can get), `table.pins`; `shadow.lightSize`;
`art` resolutions; `caption`; `sound`. In dot-plan.js: `LEVELS`, `REGIONS` (the tone table) and the art shapes. In the
demo: hover poses, slide / drop / land times, hop, bob, kick, ring bursts, shots.

## Known limitations

- The films are rigid planes: no curl or bend while they fly.
- The "white border" is the bare margin of the film over the glass, not printed white.
- The shadows assume one directional key light; the hemisphere light is blocked by the same product (60 %), a rough
  stand-in for ambient occlusion under the stack.
- Registered films sit 1.3 mm apart, so in oblique views the black lines sit a hair off the colour shapes and the
  registration marks split into four colours (parallax, by design); in the close-up this reads as "layers".
- The dot screen is dense detail under a moving camera: the demo needed CRF 25 (9.9 MB) and its MP4 matches the code at
  27–33 dB PSNR (lower than flat styles; the encoder softens the 10 px dots slightly). Dot edges are kept ~1 px soft
  (`dots.aa`) and the pitch was raised from 3.0 to 3.4 mm for this reason (3.0 mm gave 16.8 MB at CRF 24).
- Dot cells along region edges are whole dots, so colour edges are stair-stepped at the dot scale; the black outlines
  cover them, but the colour films alone (beats 1–2) show ragged dotted edges, as real halftone separations do.
- Hovering films do not cast shadows on each other (films are transmissive; only lit opaque surfaces receive them).
- Never watched in motion by the author; audio measured, not heard.
