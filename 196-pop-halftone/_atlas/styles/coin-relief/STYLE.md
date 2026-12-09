# Coin Relief (`coin-relief`)

Struck in one blow. A bright steel-and-brass mint press in a pale mint workshop under a raking key light from the
left: a mint-painted pedestal with a steel bed, a dark-steel collar, brass feeder rails, brass yoke and trunnions holding
a polished steel upper die, two steel posts. The coin is a gold-brass proof strike: mirror field, frosted relief
(roughness follows the baked height). Original designs: a lighthouse throwing five rays over three rows of waves with
ONE IDEA lettered round the top of the rim and a beaded border (obverse); a laurel wreath with berries and a bow round
an eight-point compass star (reverse); a reeded edge. Each face is drawn as four white-on-black layers, baked once with
`kit/relief.bakeHeightLayers`, and combined on the CPU into one RGBA DataTexture (R height, G roughness) that stock
`MeshPhysicalMaterial` reads as displacement + bump + roughness. The upper die carries the same map sunk (negative
scales), so it reads mirrored when it turns to camera. A steel bin with a brass rim holds a heap of identical coins
(instanced, bump + roughness only) fed by a chute.

Demo: `146-coin-relief` — "Struck in one blow" (15 s, 5 beats: A plain disc of metal / Two dies, cut in reverse / One
blow marks both sides / Metal flows into the die / Thousands, all identical). Wow: the strike at 7.25 s (slow stroke,
flash, the die lifts on the relief).

Motion type: art-directed. Nothing is simulated: no metal flow, contact mechanics or rigid-body physics. The relief and
the rim flow (blank at 96 % radius and 108 % thickness becomes the full coin) switch at the instant of contact, hidden
under the die and the flash; the eject is a closed-form ballistic arc in slow-motion gravity (2.2 m/s²) with two eased
flips; the pour is per-coin ballistic arcs (9.8 m/s²) from a chute lip to seeded rest spots on a gaussian heap height
field, with a slerp into the rest pose. Heap coins interpenetrate slightly. Real presses strike in milliseconds.

## Signature mechanic (`strike.js`, Node-safe; `style.plan` / `style.motion`)

- `COIN`, `PRESS`, `BIN`, `HEAP`, `CHUTE` geometry; `heapY(x, z)`; `TIMES` (slide, drop, tilt, stroke, impact,
  dwell, lift, raise, kick, land).
- `createStrikePlan(cfg)` → `{ dieAt, flashAt, shakeAt, lowerDieAt, heroAt, heapCoins, pourCoins, pourAt, events }`.
- `events` → SCORE via `kit/schedule.scoreFromEvents`; `fingerprint(plan)` is recorded in the demo and checked in Node
  and in the page.

## Props (`style.props`)

| prop | what |
|---|---|
| `room()` | floor + back wall |
| `press()` | pedestal/bed with collar hole, collar, lower die, rails, posts, moving head (ram, crosshead, yoke, trunnions, die with displaced intaglio face); `userData.set({ drop, tilt, spin, lift })` |
| `heroCoin()` | blank (satin) / struck coin (displaced faces, reeded band, edge caps); `userData.set({ pos, rot, struck })` |
| `bin()` | steel bin, brass rim, gold mound under the coins |
| `chute()` | inclined trough to the pour lip |
| `coinField(plan, chute)` | instanced heap (static) + instanced pour; `userData.update(t)` |
| `flash()` | camera-facing additive glow + point light + bloom bump; `userData.set(level, camera)` |
| `caption()` | overlay plate, bottom centre, one line rolling up between beats; `userData.show({ a, b, u })` |

Helpers: `bakeFace(layers, opts)`, `discGeometry(r, n, { up, vFlip })` (squircle-mapped grid disc), `OBVERSE`, `REVERSE`.

## Sound palette

Low warm pad bed; servo glide + paper scrape as the blank slides, clack as it seats; servo + clack for each die turn;
riser + low servo over the stroke ending on the blow; impact + clack + rumble at the strike; chime sparkle on the gleam;
servo + click for the raise; clack + whoosh at the eject; a marimba "clink" for the hero landing and for every poured coin
that lands after 11.85 s (pitch seeded per coin). Measured, not listened to.

## Tuning knobs (spec.js)

`coin.relief` (in strike.js `COIN.relief`), `coin.bumpBoost`, `roughField` / `roughRelief` (proof contrast),
`coin.grid` (displaced mesh), `coin.bake` (px, shoulder, pillow), `reeds` / `reedDepth`, `die` finish, `flash` (glow,
light, bloom, size), key light angle, `caption`. Layer amps and pillows live in `OBVERSE` / `REVERSE` in style.js.

## Good for / avoid for

- Good for: minting, stamping, embossing, "one master makes many copies" (printing, moulds, templates, model weights),
  manufacturing explainers, reveals of a design on a medal or seal.
- Avoid for: real currency (never), anything needing true contact/flow physics, dark moody scenes (the look is bright).

## Known limitations

- The relief appears at the contact frame rather than flowing progressively (hidden by die + flash, but not shown).
- 8-bit height map: very shallow slopes can step slightly in extreme macro.
- The strike flash peaks for about one frame (7.267 s) and is a faint haze by 7.3 s.
- Relief legibility comes from a grazing `rake` light, partial metalness (0.72) on the struck faces and a baked patina/cavity tone map (darker field, darker at the foot of each form); a pure-metal finish reads tone-on-tone.
- Heap coins interpenetrate; pour coin edges catch bright specular sparkles; instanced coins use bump only (no
  displaced silhouettes) and a plain edge.
- Faint light ticks under the reeds at the bottom edge in the beat-4 end shot (11.3–11.6 s).
- Never watched in motion by the author; audio measured, not heard.
