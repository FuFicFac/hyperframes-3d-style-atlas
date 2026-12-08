# Pin Tumbler (`pin-tumbler`)

The right key lines it up. A polished brass pin-tumbler lock cut in half lengthwise stands on a walnut plinth on a
pale maple workshop bench. The cut faces are machined flat: pale satin brass on the housing, a deeper gold on the plug,
so the shear line between them reads, and a thin bright line is drawn on it with a ring round each pin. Five chambers
hold steel driver pins, colour-anodised key pins (blue, green, amber, violet, teal) and steel coil springs. Keys are a
dark gunmetal blade with a red-orange bow (wrong) and a bright nickel blade with a teal bow (right). A brass cam on the
back of the plug and a steel bolt in a cut-away case show the lock working. The brass reflects a small procedural
workshop (window, walls, a dark tool rack) baked once into a PMREM.

Demo: `157-pin-tumbler` — "The right key lines it up" (15 s, 5 beats: Five pins block the turn / A key lifts every
pin / Wrong key: the gaps miss / Right key: one clean line / Now the plug can turn). Wow: beat 4, 10.55–10.9 s — the
right key seats, all five gaps sit exactly on the shear line, and the line lights green ring by ring, left to right.

Motion type: exact plan for the pins (integer code vs integer bitting; each key pin rides the key's exact
piecewise-linear cut profile with a cone-tip contact, along a planned eased key track), art-directed for everything
else. The gap height is Rp + (c − b)·q, so it is on the shear line exactly when the integers match; the plug may turn
only if all five match (asserted in the planner, the same integer test in Node and Chrome). Not modelled: friction,
binding order, pin chamfers meeting cut slopes off-axis (the contact is the cone tip only), key and pin tolerances,
real cut angles and spacing standards (pitch, depth step and slopes are chosen for legibility, not copied from a
standard). The failed "attempts" (a 7–8° twist and back) are staged; driver pins are not modelled as blocking
geometry, they flash amber at the stop instead. The 90° turn is an eased angle; the bolt throw is art-directed from the
turn angle (the cam linkage is not modelled). Driver pins stay at the shear line after the turn (in a real lock the
removed half of the plug holds them).

## Signature mechanic (`bitting.js`, Node-safe; `style.plan` / `style.motion`)

- `LOCK` geometry (plug radius 0.2 = shear line, 5 stations from x 0.2 at pitch 0.15, chamber, tower, flange, keyway,
  key heights, depth step q 0.015, pin lengths L0 0.17 + c·q, driver 0.13, rest stop −0.08, springs, cam, bolt).
- `keyProfile(bitting)` → `{ verts, f(u), peaks }`: tip ramp, a flat per cut at H = Hmax − b·q, peaks between cuts.
- `contact(profile, u)`: exact max of f(u + d) − cone(d) over the tip footprint (candidates: d = 0, ±rT, vertices).
- `createPlan(cfg)` → `{ keyAt, pinsAt, plugAngle, boltAt, flashAt, markersAt, glowAt, events }`. cfg: `code`,
  `keys` ([{ id, bitting, show, segs }]), `attempts`, `turn` (only for an all-matching key), `bolt`, `markers`, `glow`.
- `events`: slide, tick (each time a pin tip crosses a peak; bisection on the closed-form key track), seat, blocked,
  miss, align, ring, turn, turnStop, bolt, boltStop → SCORE via `kit/schedule.scoreFromEvents`.
- `fingerprint(plan)` is recorded in the demo and checked in Node and the page.

## Props (`style.props`)

| prop | what |
|---|---|
| `room()` | maple bench (woodTexture), warm wall (painted once), walnut plinth |
| `lock(plan)` | housing + plug from x-extruded cross-sections per span (bore, tower, square chambers, keyway; no CSG), flange, cam + lever, cut bolt case + bracket, steel bolt, lathed key pins / drivers, coil springs rewritten from their length, shear line + rings, red miss markers, the plan's keys; `userData.update(t)` |
| `key(bitting, material, bowColour)` | blade = the bitting profile extruded, neck, bevelled plastic bow with a ring hole |
| `caption()` | overlay plate (bottom centre, fixed), one-line labels rolling up between beats; five tiny pin stacks as the accent |

Cut-face shading: `onBeforeCompile` on the brass/plug materials tints faces whose object-space normal is +z (the cut)
and darkens recessed cut faces (chamber backs, keyway) — so the plug's cut face stays "cut" as the plug turns.

## Sound palette

Low warm pad bed, a metal scrape while a key slides in, ticks as each pin crosses a peak between cuts (pitch by pin),
a clack + click when a key seats, a low clack + thud at each blocked twist, a low two-note blip as the red markers
appear, a whoosh + scrape as the wrong key is pulled, a click and five rising marimba notes as the rings light plus a
soft chime, a servo hum for the turn, a clack at its stop, a whoosh and a thud for the bolt. Measured, not listened to.

## Tuning knobs (spec.js)

`cut` (cut-face colours, roughness, recess darkening), `line` (thickness, ring, rest level, glow level), `marker`,
`flash`, `env` (what the brass reflects), materials (brass, plug, key metals, pin anodising), `post.bloom`, `caption`;
in `bitting.js` `LOCK` (pitch, depth step, pin lengths, chamber sizes); in the demo: code, wrong bitting, key tracks,
attempt times, glow time, turn time, shots.

## Good for / avoid for

- Good for: matching / authentication metaphors (key vs lock, hash match, "all conditions must line up"), threshold
  and alignment explanations, mechanical cutaways, product-style brass/steel close-ups.
- Avoid for: lock-picking or security-bypass tutorials, anything needing a real keyway warding or a real key standard,
  dark scenes (the brass needs a bright room).

## Known limitations

- Chambers are square in section (round pins in square slots); only visible as a flat back wall behind each pin.
- The plug is a half cylinder: after the 90° turn its lower front quarter stands in front of the cut plane.
- Keys are flat extrusions (no milled grooves or warding); the flat faces reflect the environment evenly.
- The bolt linkage is not modelled; the driver pins are held at the shear line by nothing visible after the turn.
- Never watched in motion by the author; audio measured, not heard.
