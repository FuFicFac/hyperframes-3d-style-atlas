# Soap Film (`soap-film`)

Colour from thickness. Black velvet, a white enamel tray with a dark-blue rim holding milky soapy water (its surface
shows a faint pastel interference sheen and ripple rings), and a polished steel wand — a wide superellipse loop with a
bent handle — rim-lit warm and cool from behind. The wand lifts out of the tray lying flat and tilts upright carrying
a film. The film's colour is computed per pixel from its thickness through a thin-film interference table, lit by
one big soft window: thick film is a clear grey sheen, thinner film shows Newton's colour series (silver-white,
yellow, magenta, blue, then green / magenta / cyan in higher orders), and under ~30 nm it is black. Dark by design;
the film glows and fills the frame.

Demo: `127-soap-film` — "Colour from thickness" (15 s, 5 beats: Dip a wire in soapy water / The film is thinner on
top / Thickness sets the colour / Bands slide as it drains / Too thin: black, then pop).

Motion type: analytical colour, art-directed flow. It is NOT a fluid simulation. The colour IS physics: Airy
reflectance of a single n = 1.33 film in air at normal incidence, integrated 380–780 nm against an analytic fit of
the CIE 1931 colour-matching functions (Wyman, Sloan & Shirley 2013), equal-energy illuminant, white-balanced to a
flat reflector (no angle dependence, no dispersion of n, no absorption). The thickness field is a chosen closed form:
h = Hb(t) · sqrt((depth below top + z0)/(1 + z0)) — the sqrt profile is the shape of a classic free-draining vertical
film, but the exponential decay of Hb(t), the three seeded twirls, the drifting waves, the Plateau-border thickening
at the wire and the black front (spreading from the top, with a transition band through the first-order colours) are
art-directed and do not conserve volume. The pop is a rim retracting at a constant speed (2.4 m/s here; real films
burst at several m/s, so this is slow motion) with a slight lobed wobble; droplets fly on drag-damped closed-form
arcs with reduced gravity (1.5 m/s², slow motion). The wand lift/tilt and camera are eased curves.

## Signature mechanic (`film.js`, Node-safe; `style.plan` / `style.motion`)

- `thinFilmTable({ n, hMax = 9000 nm, size = 2048 })` → linear RGB per thickness (1 = peak Airy reflectance) +
  gamma-encoded bytes for a 2048 × 1 DataTexture; `at(h)` for JS use. ~15 ms at load.
- `createPlan(o)` → `pose(t)` (lift + tilt out of the tray), `Hb(t)`, `twirls(t)`, `waveAmp(t)`, `blackFront(t)`,
  `popR(t)`, `thickness(x, y, t)` (the same field the GLSL evaluates), `drops` + `dropAt(i, t)` (640 droplets, shed
  when the rim reaches them, tinted by the colour where they were), `drips` + `dripAt(j, t)`, `rings` (ripples),
  `insetOn(t)`, `events` (the SCORE source). `fingerprint(plan)` hashes the event times; the demo records it and
  throws in Node or Chrome if they differ.

## Props (`style.props`)

| prop | what |
|---|---|
| `soapFilm(plan)` | everything below for one plan; `update(t)` |
| `velvet()` | unlit black velvet backdrop with soft folds + floor |
| `tray()` / `liquid(plan)` | enamel tray (rounded boxes + rim strip); liquid ShaderMaterial (table sheen at 0.6–2.4 µm, 8 ripple rings) |
| `wand(L)` | steel tube along the superellipse + bent handle |
| `filmMesh(plan)` | the film ShaderMaterial (additive): field → 4-tap fwidth box-filtered table lookup → contrast curve → window light; pop rim |
| `cutLine(plan)` | dashed line on the film showing where the inset cuts (beat 2) |
| `droplets(plan)` / `drips(plan)` | InstancedMesh glint drops (unlit glint shader, per-instance tint) |
| `caption()` | overlay chip, cream plate, Newton-colour icon, vertical roll between labels |
| `inset(plan)` | overlay cutaway: the film's centre column as a wedge (thickness × 0.035 px/nm) in its own colours, drain dots, arrows, wire cross-sections; no text |

## Good for / avoid for

Good for: thin-film optics (soap, oil slicks, anti-reflection coatings, beetle shells), "colour from structure"
explainers, interference, anything that should look like it is made of light on black. Avoid for: bright daylight
sets (it is a black-velvet look), anything needing real fluid flow (no simulation), oblique views where angle-
dependent colour shifts would be expected (the table is normal incidence only).

## Sound palette

Airy pad bed (G, open fifths, 1.6 kHz); a wet squish + slow whoosh for the lift; a soft chime as the film emerges;
bubbles for drips; whooshes for the inset; a sparkle chime when the bands appear; a riser while the black spreads;
pop + small thud + sparkle at the burst; a crackle of ticks while the rim crosses; a patter of bubbles as droplets
land in the tray. All times from `plan.events`. Measured, not listened to.

## Tuning knobs (spec.js)

`film.gain` / `film.pow` / `film.sat` (brightness, contrast curve — keeps thick film clear — and saturation),
`film.window` (soft light across the film), `film.aa` (band anti-aliasing width), `film.rim` (pop rim), `liquid.*`,
`velvet.*`, `post.bloom` (threshold 1.35: only rims and glints bloom). Planner: `drain` (H0, tau, Hinf, z0, edge),
`black` (t0, dur, depth), `pop` (t, x, y, v, wob), `drops` (n, g, drag), `twirl.seed`, `inset`.

## Known limitations

- Normal-incidence colour only; seen from the side the bands would shift — keep the camera within ~20° of face-on.
- The thickness field is art-directed (no volume conservation, no marginal regeneration plumes at the wire).
- Thick film (> ~2 µm) is uniformly grey by design (the table averages out); beat 1 therefore reads as a plain grey
  sheet with faint pastel at the top.
- The black front is drawn black at 8 nm; real "common black" and "Newton black" films (two greys) are not shown.
- The inset wedge is exaggerated (~35 px per µm) and samples the centre column only.
