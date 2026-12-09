# Gyroscope (`gyroscope`)

Spin keeps it standing. A polished brass toy gyroscope (holed flywheel inside a two-ring cage, steel tip, brass knob,
red pull cord wound on the axle) balanced in the cup of a teal-enamel pedestal tower with a brass-rimmed tray, on a pale
round ash tabletop inside a cream cylinder backdrop. The brass reflects a small procedural room (window panes, overhead
softbox, dark cabinet, warm walls) baked ONCE into a PMREM. The flywheel web is a transparent disc whose shader cuts six
holes and smears them over an angular window that grows with spin (14-tap box blur): a fast wheel reads as a bright
translucent disc, a slowing one shows its holes again. Three dark engraved marks on the rim streak into comet arcs at
speed. Thin depth-test-off arrows (violet spin axis, orange weight, green curved drift) and a blue trail of the knob are
tied to the same numbers as the motion.

Demo: `161-gyroscope` — "Spin keeps it standing" (15 s, 5 beats: Not spinning, it falls / Spun up, it stands on tip /
Lean it: it does not drop / It circles slowly instead / Slower spin, wider wobble). Wow: beat 3 (6.0–9.0 s) — leaning
about 64° over and simply staying there while the camera arcs with it.

Motion type: analytical precession (closed-form integrals over a piecewise plan) with art-directed staging. Spin decays
exponentially, omega = omega0 e^(-k t) (k = 0.2 /s, compressed: a real toy runs for minutes); precession uses the
fast-top law Omega = m g l / (I omega), so Omega = Omega0 e^(k t) and phi = (Omega0/k)(e^(k t) - 1) exactly. Omega0
(0.28 rad/s) is art-directed: with the documented toy numbers (m 0.14 kg, l 0.062 m, I 1.76e-4 kg m²) it implies about
16 500 rpm at full spin, faster than most pull-string toys. The fall is a linearised inverted pendulum
(theta0 cosh(wf t), wf = sqrt(m g l / I_tip) = 9.7 /s) up to a contact angle solved from the geometry (83°, cage ring on
the tray); the two bounces, the toy righting itself, the cord pull and the lean are staged (no hands: things move on
their own). Nutation is art-directed: a wobble with phase c·psi (frequency proportional to spin), tiny until 12 s, then
growing; the lean angle droops slowly. The wheel's visible hole rotation is a slow stand-in (1.3 % of the true angle) so
30 fps never strobes; only the smear amount follows the true spin.

## Signature mechanic (`precess.js`, Node-safe; `style.plan` / `style.motion`)

- `GYRO` geometry (cage R 0.05, centre 0.062 above the tip, wheel R 0.040, six holes, cord helix, tower with tray at
  0.156 m and pin 0.045 m), `PIVOT`, `contactAngle()`, `axleDir(theta, phi)`.
- `createPlan(cfg)` → `{ stateAt, cordAt, displayAt, arrowsAt, trailAt, trailOn, events, omegaAt, psiAt, OmegaAt, phiPrec,
  tOfPhi, thetaBase, nutAmp, times }`. cfg: `set`, `fall` (theta0, start, bounces), `right`, `pull` (omega0, k, cord exit
  azimuth), `prec` (Omega0, phi1), `tilt` (sleep, lean, droop, end), `nut` (c, small, big, threshold time), `display`,
  `arrows`, `trail`, `quarter`, `rattle`.
- `events` (all closed forms): set, tip, clatter (each contact), right, seat, pull, spin, lean, settle, arrows, quarter
  (every quarter turn of precession, inverted in closed form — they come faster), rattle (nutation peaks above a size).
- `gyroPoints(state)` feeds `fitShot` and the `framingReport` gate; `fingerprint(plan)` is recorded in the demo and
  checked in Node and the page.

## Props (`style.props`)

| prop | what |
|---|---|
| `room()` | pale round ash table (woodTexture), cream gradient cylinder backdrop |
| `tower()` | teal lathe foot + turned column with brass bands, teal tray with brass rim, steel pin, brass cup |
| `gyro(plan)` | cage rings, bosses, steel tip, spinning axle/hub/rim (streak shader)/web (hole smear shader), knob, cord helix (drawRange unwinds) + live free cord, arrows, knob trail; `userData.update(t)` |
| `caption()` | overlay plate (bottom centre, fixed) with a tiny gyroscope icon; labels roll between beats |

## Sound palette

Warm pad bed (98 Hz, 850 Hz low-pass); tick on set-down; whoosh as it tips; clack + click + marimba ping at each
contact of the fall (heavier first); whir rising 180→900 Hz + paper zip + whoosh for the cord; a quiet spin whine
gliding down with the true spin; soft whoosh into the lean and a two-note marimba as it holds; a blip as the arrows
appear; a marimba note at every quarter turn of precession (accelerating); small rattling clicks at nutation peaks at
the end; chime into the hero. Measured, not listened to.

## Tuning knobs

spec: `look.rimMarks` (count, width, smear, ink), `look.blurSheen`, `look.web.taps`, `arrows` (colours, shaft/head
sizes, trail), `env` (window, softbox, cabinet — what the brass shows), `materials.brass` roughness, `post.bloom`,
`caption`. Demo cfg: `pull.omega0`, `pull.k`, `prec.Omega0`, `tilt.lean`, `nut`, `display.wSharp/wBlur`.

## Good for / avoid for

- Good for: angular momentum, stability from motion, feedback and balance metaphors, "keep spinning or fall", slow
  build-up to collapse, precise brass/teal product looks on a bright table.
- Avoid for: exact rigid-body dynamics (no full Euler-equation integration, nutation is drawn, not solved), dark or
  moody scenes (brass needs the bright room), anything that needs the gyro to really leave the pedestal.

## Known limitations

- Fast-top approximation only; the lean, the righting, the cord pull and the bounce heights are staged.
- Spin decay and precession scale are compressed for a 15 s demo (stated above).
- Arrows draw on top of everything (depthTest off) so they stay readable; the trail is a plain tube.
- Reflections come from a baked env map: the brass does not reflect the table or the tower.
- Never watched in motion by the author; audio measured, not heard.
