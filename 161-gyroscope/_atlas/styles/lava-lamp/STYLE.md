# Lava Lamp (`lava-lamp`)

Heat makes it rise. A tall tapered rocket-shaped glass vessel on a brushed champagne-metal cone stands on a walnut
sideboard against a dusky periwinkle wall with soft broad wallpaper bands. Inside: glowing magenta liquid and amber
wax. The wax is ray-marched inside the glass's own fragment shader (one refraction at the outer surface, then <= 64
steps): a smooth union of a pool height field with gaussian domes, thinning neck capsules and stretched ellipsoid
blobs, clipped to the vessel's inner profile. The wax is lit from below by the bulb, glows hottest near the bottom
(yellow) and cools toward the cap (deep orange), with a bright translucent core, a liquid-coloured rim and a wet
window glint. The glass adds a Fresnel reflection of the room plus a window softbox stripe. The lamp throws an additive
magenta-amber glow on the wall and a warm pool on the board; a pink point light inside lights the set.

Demo: `126-lava-lamp` — "Heat makes it rise" (15 s, 5 beats: Cold wax sits and waits / A bulb warms it below / Warm
wax swells and rises / Up top it cools and sinks / Round and round, for hours). Wow: the pinch-off at 7.3 s.

Motion type: art-directed cycle. Nothing is simulated — no heat transfer, buoyancy or fluid dynamics. Every blob,
dome and neck follows a hand-authored closed-form plan (`blobs.js`): eased dome growth, a neck radius that falls to
zero at a chosen pinch time, a damped-cosine wobble on the freed blob and the recoiling dome, monotone-cubic height
keys for rise / hover / sink, seeded small lateral drift, and merges done by converging two centres and moving the
volume into one (r = cbrt(r1³ + r2³)). "Hotter near the bulb" is a colour/brightness ramp on height, not a temperature
field. Real lamps take tens of minutes per cycle; the demo compresses one into 15 s.

## Signature mechanic (`blobs.js`, Node-safe; `style.plan` / `style.motion`)

- `LAMP` geometry (glass H 1.0 m, foot radius 0.16, widest 0.262 at 0.27 m, top 0.128, 7 mm wall; base 0.42 m; cap
  0.165 m), `glassR(y)` (same formula in GLSL), `latheProfile(n)`.
- `createPlan(cfg)` → `{ bulbAt, warmAt, poolAt, blobsAt, necksAt, domesAt, blobAt, blobY, events }`. cfg: the switch
  (`click.t` + a per-frame flicker table), the warm-up ramp, and a list of blobs `{ x, z, r, t0 (dome), tn (neck),
  tp (pinch), hD, yp, path [[t, y]...], mergeInto?, merge, lat?, drift }`.
- `events`: click, hum, flick, warm, swell, pinch (hero flag), top, merge, sink + extras → SCORE via
  `kit/schedule.scoreFromEvents`.
- `fingerprint(plan)` (event times + sampled centres) is recorded in the demo and checked in Node and the page;
  `minGap(plan, a, b, t0, t1)` proves a sinking blob passes a rising one without fusing (demo gate).

## Props (`style.props`)

| prop | what |
|---|---|
| `room()` | wallpaper wall, walnut sideboard, additive wall glow + board glow; `userData.setGlow(level)` |
| `lavaLamp(plan)` | base, gasket, bulb ring, ray-marched glass, cap, point light; `userData.update(t)` → `{ bulb, warm }` |
| `caption()` | overlay plate (left column, fixed), two-line labels rolling up between beats; `userData.show({ a, b, u })` |

## Sound palette

Pad bed (98 Hz, warm low-pass 650 Hz), switch click + clack, flicker ticks, 60 Hz bulb hum, low rumble while it
warms, bubble at each dome swell, `squish` + bubble at each pinch (chime on the hero pinch), low squish at the merge,
whoosh out as the merged blob starts to sink, whoosh + soft chime into the hero wide. Measured, not listened to.

## Tuning knobs (spec.js)

`lamp.steps` (march budget), `lamp.k` (fillet reach), `liquidSigma`, `waxSigma`, `liquidLevel`, `liquidFall`,
`waxEmit` (keep <= ~1.5, bloom carries the rest), `waxAmbient`, `coolTop`, `ior`, `window` (softbox in the glass),
`room.glow`, `caption` (position, size, roll), palette (`liquid`, `waxHot/Warm/Cool/Cold`).

## Good for / avoid for

- Good for: convection, heat and buoyancy explainers, cycles and loops, "slow and hypnotic" moods, retro decor,
  anything about splitting / merging / pinching (cell division, droplets, clustering), calm ambient loops.
- Avoid for: precise physics claims, crowded scenes (the subject is tall and narrow: 16:9 wides leave wall around it),
  dark rooms (the look relies on a lit set).

## Known limitations

- Tall subject in 16:9: the hero wide fills the frame height but only ~25 % of its width; the wall glow and the caption
  column take the rest. Close-ups fill much more.
- Single refraction, no back-wall refraction of the room through the liquid (the liquid is treated as glowing and
  opaque-ish); no caustics on the board.
- Blobs pushed against the wall are clipped by the vessel profile (flattened crescents near the cap in the hero).
- Smooth union means any two prims closer than `k` fuse; passing blobs must be planned apart (`minGap`).
- Never watched in motion by the author; audio measured, not heard.
