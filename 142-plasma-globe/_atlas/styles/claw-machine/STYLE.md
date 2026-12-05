# Claw Machine (`claw-machine`)

So close. The inside of a bright candy-coloured arcade prize cabinet seen through its front glass: a hot-pink
clear-coated frame studded with chasing marquee bulbs, lilac-and-white striped back wall with a row of white dots,
mint side walls with polka dots, a glowing ceiling, a chrome gantry (side rails, bridge, pink carriage), a deep pile of
pastel prizes (two-tone capsules, matte balls, rounded cubes, puffy five-point stars; no characters), a big chrome
three-prong claw with a pink-capped hub on a thin cable, a clear acrylic chute in the front-left corner with a yellow
landing tray, and one gold-and-cream capsule with a hinged lid and a prize star inside. Neutral tone mapping, bright
hemisphere + front-top key, bloom only on the bulbs.

Demo: `130-claw-machine` — "So close" (15 s, 5 beats: Line it up left to right / Then front to back / Drop, close, and
hope / It holds... it holds... / Down the chute: a win!).

Motion type: art-directed, closed form. Every move is a planned phase with an easing curve, nothing is simulated or
stepped. The claw's sway is the move's smootherstep acceleration times a gain plus an exponentially damped sine settle
(a stand-in for a cable pendulum, not a solved one). The slip is a planned grip state (held -> slipping -> hanging):
the capsule eases from the hub centre to prong 0's tip, then swings as the analytic damped pendulum
theta(t) = theta0 e^(-zeta t)(cos wd t + zeta/wd sin wd t) about the tip, with art-directed w = 6.6 rad/s (slower than
a real 9 cm pendulum so the swing reads) plus a carry kick of the same acceleration form. The fall into the chute is a
fixed planned duration with an inQuad drop (not solved from g), one hop, then the lid opens on outBack. The burst stars
are ballistic arcs p0 + v t - g t^2 / 2 with an art-directed g. The claw's soft shadow on the pile is a planned
in-shader darkening, not a real shadow (the real shadow map is on but mostly hidden by the bumpy pile).

## Signature mechanic (`grab.js`, Node-safe; `style.plan` / `style.motion`)

- Constants: `CAB` (interior x -1..1, z -0.5..0.5, y 0..1.25, glass z 0.52), `CHUTE` (front-left bin, tray height,
  centre), `CLAW` (carriage height, hub, prong polyline, open / closed / weak / release angles), `CAPSULE`, `PRIZE` sizes.
- `makePile({ seed, gold })`: three seeded jittered layers on a mound, the chute (+ margin) kept clear, nothing above
  the gold capsule's lower third within reach of the prongs, so the gold sits proud. 283 items in the demo.
- `createPlan(cfg)` -> pure queries of t: `gantryAt` (carriage x, bridge z), `swayAt` (claw sway angles, incl. the
  hanging capsule's reaction), `cableAt`, `prongAt`, `thetaAt` (pendulum), `hubWorld`, `capsuleAt` (pose, lid,
  state: pile / held / slip / hang / fall / landed / open), `prizeAt`, `burstAt`, `insetAt`, `shadowAt`.
  Helpers `swayRotate` (Rz·Rx, the same as Three's Euler order "ZXY"), `prongTip`.
- `events`: start, moveX, stop, moveZ, stop, aim, open, drop, touch, close, grip, lift, slip, catch, creak x4 (the
  free pendulum's turning points k·pi/wd, before the carry), carry, release, fall, land, pop, win. SCORE =
  `kit/schedule.scoreFromEvents`. Every event time is table data from `cfg.times` (the creak times are a closed form
  rounded to ms). `fingerprint(plan)` hashes events, pile and sampled poses; the demo records it and checks it in Node
  and in the page.

## Props (`style.props`)

| prop | what |
|---|---|
| `cabinet()` | walls (canvas stripes / dots), deck, glowing ceiling, gantry rails, acrylic chute + tray with starburst, front frame, header/foot, 1 InstancedMesh of marquee bulbs (`update(t)`: 3-in-4 chase, colours set from t), faint glass streaks in the corners |
| `pile(plan)` | 5 InstancedMeshes (capsule tops coloured, capsule bottoms white, balls, rounded cubes, puffy stars), per-instance pastel colours; materials carry the claw-shadow shader patch |
| `claw(plan)` | bridge, carriage, pivot (sway), cable (scaled), hub, three tube prongs on pivots; `update(t)` also drives the shadow uniform |
| `goldCapsule(plan)` | cream bottom, gold lid on a hinge (double-sided), pink band, prize star, 44-star burst InstancedMesh |
| `clawMachine(plan)` | all of the above with one `update(t)` |
| `caption()` | overlay plate, bottom-right, one line, old label rolls up while the new one rolls in |
| `inset(plan)` | overlay top-down map (prizes, chute, gold, cross-hair on the claw); no text; fades in for beat 2 |

## Sound palette

Bright pad bed (G, add9), `servo` whirs for every traverse / drop / lift / carry, `clack` for prongs open / grip /
catch / release, `paper` rustle when the prongs touch the pile and when the capsule slips, low `tick` creaks at the
swing's turning points, `whoosh` for drop and fall, `thud` in the chute, `pop` + `chime` sparkle + a `blip` arpeggio for
the win. Measured, not listened to.

## Tuning knobs (spec)

`palette.prizes`, `cabinet` (stripes, dots, bulb step / chase speed / low-high level, glass alpha), `clawShadow` (size,
colour, opacity, offset back from the claw, fade heights), `caption`, `inset`, `burst` colours, `sound`. Motion knobs
live in the demo's `createPlan` call: `times`, `swing` (theta0, w, zeta, claw gain, reaction, carry kick, creaks),
`burst` (count, speed, spread, up, g, life).

## Good for / avoid for

Good for: "so close" / near-miss stories, chance and skill, a precise plan executed step by step, aim-then-commit
explainers, playful product reveals (the prize). Avoid for: anything that needs a character or hand on the joystick
(none here), dark or serious topics, scenes that need the whole cabinet exterior (the look is the interior).

## Limitations (hit while building)

- The real shadow map barely shows: a front-top key hides shadows behind the prizes and the bumpy pile buries flat
  decals, so the claw's shadow is an in-shader disc on the pile materials (only while the claw travels high).
- The pendulum only swings in the hub's x-y plane (the camera's plane); depth moves sway the claw, not the capsule.
- Prongs pass through neighbouring prizes when the claw drops (no collision); the capsule tilts onto its side when it
  hooks the tip, which is art-directed, not a contact solution.
- Never watched in motion; audio measured, not heard.
