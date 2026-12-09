# De Stijl (`de-stijl`)

Only lines and three colours. A thick white lacquered square slab (60 cm, 4.5 cm thick, rounded lacquered edge) stands
on a small beech table easel (ledge with a low lip, splayed feet, a mast behind, a clamp block on the top edge) on a
pale ash table in front of a pale gallery wall. Black bars are separate raised lacquer strips, 16 mm wide and 4 mm
proud, that slide in through the slab edge and stop dead against the bar they meet. Three cells become slightly
recessed lacquer pockets (2.4 mm) that fill from the bottom with pure red, blue and yellow; one more fills pale grey;
every other cell stays white. A raking key light from the upper left throws a short shadow to the right of and below
every bar; a procedural gallery environment (a lit opposite wall, a window box, a strip light, ceiling strips) puts
soft gloss on the white and a sheen on the black that slides as the camera moves, and in the last beat a bright strip
sweeps across the gloss. Neutral tone mapping keeps the primaries pure. Captions sit on a black overlay plate in bold
Futura with a tiny white-black-primary grid icon.

The composition is not a copy of any painting: it is a seeded recursive split (`grid-plan.js`), chosen from a contact
sheet of seeds by how it frames, then mirrored top to bottom. No artist is named or imitated.

Demo: `193-de-stijl`, "Only lines and three colours" (15 s, 5 beats):
1. A white square (0.0)
2. Black lines divide it (3.0)
3. Never two the same size (6.0)
4. Red, blue, yellow: no more (9.0)
5. Only lines, three colours (12.0) — the storyboard's "Only lines and three colours" is 28 characters, over the
   26-character limit; "and" is dropped (a comma in its place).

Wow: beat 4. Lacquer rises from the bottom of three cells of the bare black-and-white grid, one after another (red
9.0–9.75 s, blue 9.9–10.5 s, yellow 10.65–11.25 s), each behind a gently wavy front that levels flat; then one cell turns
pale grey (11.4 s).

Motion type: exact plan (seeded split), art-directed timing. The split, the bar order and the touching rules are exact
and asserted; the bar motion is a closed form (a short smooth start, then an even speed, then a dead stop at the bar it
meets); the fill front, its wave and its levelling are art-directed shader animation, not a fluid simulation. Nothing is
simulated or stepped.

## Signature mechanic (`grid-plan.js`, Node-safe; `style.plan` / `style.motion`)

- `splitSquare(seed, o)`: recursive guillotine split of the unit square into `cells` [min, max] rectangles. Each split
  picks a region (weighted to big ones), splits across its longer side, at a fraction that avoids the middle
  (`avoidMid`), and only if the new bar touches the slab edge at one end (it must be able to slide in from there).
  Rejected: sides under `minSide`, aspect over `maxAspect`, any two cell areas within `areaGap` (8 %) of each other
  (so "never two the same size" is true), T joints closer than `minJoint` on any bar.
- `flipSplitY(split)`: the same split mirrored top to bottom (all rules are mirror-invariant).
- `orderBars(bars)`: longest first among the bars whose end-bars are already placed (a topological order).
- `createPlan(cfg)`: metres and times. Visible bar extents stop against the side of the bar they meet; `short.n` bars
  stop short of the slab edge on purpose (asserted: every T joint still lies on its bar). First bar: `timing.first`;
  the rest share one speed with a stagger and never arrive before the bar they stop against. Three coloured cells that
  never touch, not even at a corner, plus one grey (given or chosen; asserted). Queries: `barAt(id, t)`,
  `fillAt(k, t)` (sink, front, wave, gloss), `tickAt(k, t)` (ruler draw-on, one blink, fade), `sweepAt(t)`; `events`
  (slide, stop, tick, fill, sweep) feed the SCORE through `kit/schedule.scoreFromEvents`.
- `slabPose(slab)`: the face frame in the world (lean on the easel), shared by the picture and the framing gate.
- `fingerprint(plan)`: recorded in the demo and checked in Node and the page.

## Props (`style.props`)

| prop | what |
|---|---|
| `room()` | pale ash table top (fine-grained woodTexture), pale gallery wall (gradient), contact shadow under the easel |
| `easel()` | beech ledge with a lip, two splayed feet, mast parallel to the slab, clamp block on the top edge, back leg |
| `slab(plan)` | lacquer body (RoundedBox) whose face is discarded inside active pocket rectangles in BOTH the colour and the shadow-depth pass; bars (RoundedBox, one clip material per entry edge: a world-space plane through that slab edge, so a bar comes out of the edge as if from a slot; DoubleSide so the cut reads solid black); pockets (BackSide boxes = floor + walls, a fill shader: colour below a wavy front, primer above, a light meniscus band, a short gloss pulse as it settles); rulers (kit screenLines: an L of two tick combs from the cell's top-left corner). `userData.update(t)` sets all of it from the plan |
| `caption()` | overlay plate (bottom centre, fixed); one-line labels roll up between beats |
| `light.update(t, o)` | the studio environment: `sweepU`, `sweepLevel`, `yaw`, `rotation` (memoised PMREM re-bake, deterministic) |

## Sound palette

A soft pad bed (C, airy fifths). Each bar gets a clean gliding whir (pitch by length: longer bars lower) for exactly
its slide time and a soft click plus a short woody tock when it stops (tock pitch rising with the order). Each ruler
gets two ticks (draw-on and blink). Red, blue and yellow each get one clear note (marimba + plucked octave below:
C5, E5, G5); grey gets a low muted note. When the composition is complete a small C major chord plays, and a soft
whoosh with a light sparkle runs under the gloss sweep. Measured, not listened to.

## Tuning knobs (spec.js)

- `slab`: side, thickness, edge radius, lean, ledge height. `bar`: width, proud height, embed depth, edge radius.
- `pocket`: depth, lip at the slab edge, meniscus band, wave amplitude and length, settle gloss.
- `ticks`: line width (px), tick spacing, minor/major tick lengths, inset.
- `studio`: environment panels and the sweep strip (arc `from`/`to`, intensity, size). `lights`: keep the key raking
  (about 20–25 degrees to the face) or the 4 mm relief disappears; keep `normalBias` well under the bar height.
- `palette`, `caption`, `sound`. In the demo: seed, flip, short bars, colour cells, ruler cells, all times, shots.

## Good for / avoid for

- Good for: "less is more", constraints and rules, layout and grid systems, design principles, proportion and
  balance, "it adds up to a picture" reveals, art and design history openers.
- Avoid for: curves and organic subjects (everything is orthogonal), many colours, dark moods, text-heavy content, any
  request to reproduce a specific known painting (use the seeded split).

## Known limitations

- A square slab cannot fill a 16:9 frame: shots crop the bottom of the slab (under the caption) and still leave wall
  and table at the sides (the slab face covers about 60–80 % of the frame; the hero about 60 % plus its edges and easel).
- The 4 mm relief reads mostly through the bar shadows and the bar ends; face-on, the slab can look flat for a moment.
- The pocket recess (2.4 mm) is subtle: it shows as a shadowed edge and a lip at the slab edge, not as depth.
- Bars entering from the bottom edge start under the caption plate; their entry is seen a moment late.
- The fill is a shader front (no fluid); the gloss sweep is an environment strip, so it shows only where its mirror
  direction falls on the face (timed for the hero camera).
- Never watched in motion by the author; audio measured, not heard.
