# Punch Card (`punch-card`)

Holes that give orders. A card reader on a bright honey-maple workshop bench: cream punched cards (real holes, a
printed border and column ticks, dark lacing cords between cards) laced into a chain that runs on brass rails over a
glowing light table (the holes shine), across a brass reader plate and down through a slot in the bench. Above the
reader, eight spring needles in a brass bar and, higher, eight colour-coded lifting hooks (coloured bodies, steel
wires curled over a brass griffe) in a brass-and-maple frame. In front, a narrow strip on the bench: eight coloured
warp threads, a reed at the fell and a front roller; each card beats one woven row in. Column colour is the key:
needle knob and bead, the swatch on the needle bar, the hook body, the link and the strip column all share one of
eight colours. Neutral tone mapping, room environment, warm key with crisp shadows, light bloom (only the light table
and the glowing links pass the threshold).

Demo: `162-punch-card` — "Holes that give orders" (15 s, 5 beats: A card full of holes / A pin drops through a hole /
Hole: lift. No hole: stay / Next card, a new command / Row by row, a pattern). Wow: beat 3 (6.0–9.0 s), a coloured
pulse climbs from each needle that went through a hole to its own hook, then the griffe lifts exactly those hooks
while the hooks of needles stopped by card tip off it.

Motion type: exact plan (integer bit table + eased plan times); the link pulses and hook glow are art-directed. The
chain advance is a sum of eased card steps; every card is a rigid chord between two exact arclength points on a
line–quarter-arc–line path. All needles fall together (inQuad) and a needle over solid card stops at the card's
surface, closed form; hook i rises with the griffe iff bit i = 1, otherwise its needle tips it off the griffe (a
tilt). One row slides into the cloth per card. Not modelled: a real Jacquard's horizontal needles, card cylinder and
lingoes; card flex; the weaving itself (the strip is a painted cloth revealed row by row, not a shed/weft simulation).

## Signature mechanic (`cards.js`, Node-safe; `style.plan` / `style.motion`)

- `CARD` geometry (8 columns at pitch 1.2, card 12 × 1.85, chain pitch 2, path, needle/hook/cloth numbers, `lead` blank
  leader cards), `MOTIF` (9 rows × 8, a diamond in a dotted border), `cardBits(k)`, `colX(i)`.
- `pathPoint(s)`, `cardPose(a)`, `S_STATION`, `cardArc(plan, k, t)`.
- `createPlan({ cycles, extraEvents })` → `{ advAt, cycleAt, dropAt, liftAt, needleDrop, hookLift, griffeLift,
  wovenAt, pulseAt, events }`. A cycle is `{ step, drop, pulse, lift, lower, rise, slow }`; `drop: null` = a leader card
  fed through unread; `lower: null` holds the last hook set up. Events: `step`, `seat`, `through` / `stop` (one per
  needle, the stop time solved in closed form), `pulse`, `lift` (one per lifted hook), `beat`, `lower` → SCORE via
  `kit/schedule.scoreFromEvents`.
- `cardBitAt(plan, col, t)`, `fingerprint(plan)` (recorded in the demo and checked in Node and the page).

## Props (`style.props`)

| prop | what |
|---|---|
| `set()` | bench (wood texture, slot + cavity), light table, side rails + posts, maple reader block, brass plate with 8 holes, nose roller, needle bar with colour swatches, uprights, top beam, reed, front roller, 8 coloured warp threads |
| `chain(plan)` | cards `kMin..kMax` (one extruded geometry each with its real holes; shared paper+print face texture), instanced lacing cords; `userData.update(t)` |
| `head(plan)` | 8 needles (rod, tip, bead, knob) with scaled helix springs, 8 hooks (capsule body, wire, curl, lip) with tilt, griffe, glowing links + pulse beads; column materials glow while lifted; `userData.update(t)` |
| `cloth(plan)` | the woven strip: one plane with a painted weave canvas (+ bump) whose length and texture repeat follow `wovenAt(t)` so rows slide out from under the reed; `userData.update(t)` |
| `caption()` | overlay plate (bottom centre, fixed), one-line labels rolling up between beats, a tiny punched-card accent; `userData.show({ a, b, u })` |

## Sound palette

Warm pad bed (110 Hz, 900 Hz low-pass); per card step a low clack + short whir and a seating clack; per needle a bright
tick through a hole or a dull click on card (louder on the slow card); per lifted hook a marimba note pitched by column
(C-major pentatonic-ish scale, so every card plays its own chord); soft blips as the slow pulses climb; a soft thud as
each row is beaten in; three camera whooshes; a chime when the motif is complete. Measured, not listened to.

## Tuning knobs (spec.js)

`palette.cols` (the eight column colours), `materials`, `benchTex` / `mapleTex` / `cardTex` / `cardPrint`, `lightTable`,
`link` (radius, glow), `hookGlow`, `weave` (cell px, ribs, colours, bump), `post.bloom`, `caption`, `sound`; in cards.js
`CARD` (pitch, card size, needle/hook travel, cloth cell, `lead`), `MOTIF`; in the demo the cycle list and camera shots.

## Good for / avoid for

- Good for: "instructions as data", programs/stored commands, binary/bitmaps, selection and gating, early computing and
  textile history, "one input row → one output row" explainers, music-box-like sequencing with a colour key.
- Avoid for: long programs seen whole (one geometry per card; ~30 cards here), anything needing a real loom's shed and
  shuttle, dark moody looks (the cards and the light table want a bright room).

## Known limitations

- Cards are rigid chords: at the quarter turn they cut slightly inside the curve (the nose roller is small for that).
- Unselected hooks tip by a fixed small angle; the griffe never truly touches them (no contact model).
- The cloth is painted, not woven: each row appears as a texture row sliding out from under the reed.
- The link from needle to hook is a glowing art-directed rod; in a real Jacquard the needle pushes the hook sideways.
- Wood grain + a moving camera cost bitrate; holds are locked (drift 0).
- Never watched in motion by the author; audio measured, not heard.
