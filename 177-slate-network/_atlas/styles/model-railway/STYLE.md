# Model Railway (`model-railway`)

A hobby model-railway layout on a plywood baseboard under bright room light. Green flock terrain (a height field with
vertex-colour mottling) rises into a tunnel hill over the left curve and low hills along the back; low-poly trees, a few
toy houses, a pond, a platform with a shelter and a passing loop sit on it; a painted sky backscene closes the back edge.
The ballasted oval is cut into four signalled blocks. Two box-and-cylinder trains in primary red and blue (clear-coated
plastic, gold boiler bands, white roofs) run an exact timetable. The block ballast is the information layer: it fills with
four block colours, then lights in the colour of the train that holds the block. Neutral tone mapping, a soft key with PCF
shadows, light bloom on the signal lamps only. Demo: `3d-style-atlas-125-149/129-model-railway/` ("One train per block").

Motion type: exact timetable. Train speeds are piecewise linear in t (keys), positions closed-form quadratics; every
crossing time (block entry/exit, rail joints) is a quadratic root; occupancy, signal aspects, the blue train's solved stop
and restart, and every sound cue come from those times. Camera, block-reveal and signal-pop timing are art-directed.
The block signalling is a simplified two-aspect model (red while the block is occupied); it is not a model of any real
railway's rules, overlaps or approach control.

**Good for:** rules and protocols that keep things apart (mutual exclusion, locks, one-at-a-time access, rate limits,
queues, traffic control), scheduling and timetables, "why did it stop?" explanations, anything a toy world makes friendly.

**Avoid for:** dark or serious topics; anything that needs more than two or three moving actors (the timetable solver and
block lengths get tight fast); exact real-world railway signalling.

## Files
| File | What it is |
|---|---|
| `spec.js` | palette, board/track/tunnel/terrain/signal/train dimensions, block colours, tint levels, caption, sound levels |
| `timetable.js` | the planner (Node-safe): `trackGeom`, `motion`, `createTimetable`, `fingerprint` |
| `style.js` | `createStyle`: `board`, `layout(plan, { portals })`, `caption`, `signal`, `portal`, `house`; helpers `trackDistance`, `heightField`, `passingLoopPoints` |

## Planner (`timetable.js`)
- Track: two straights + two semicircles, arc length s (front straight, right curve, back straight, left curve).
- `createTimetable(P)`: red train from speed keys; `J1` = red head at `P.snap` (the signal that snaps red in front of the
  blue train); other joints from offsets. The blue train's speed keys run to a braking point; its stop point is `J1 − gap`
  at `stopAt`, its restart is the red tail clearing `J2` plus `react`; its start position is solved backwards from the stop.
- Throws (unless `noThrow`) if two trains ever share a block or a train enters a block another train holds.
- Returns `J`, `occ` (per block, per train `[t0, t1]`), `changes` (signal aspect changes), `events` (reveal, toRed,
  toGreen, occupy/release, clacks, spool, brake, stop, depart), `redLevel(k, t)`, `occLevel(k, ti, t)`, `sinceChange(k, t)`.
- `fingerprint(plan)`: the demo records it (`PLAN_HASH`) and checks it in Node and in the page.

## Props
| Prop | Notes |
|---|---|
| `layout(plan, { portals: { back, front } })` | everything that reads the plan; call `layout.userData.update(t)` |
| board / terrain | height field: gaussian hills + low fbm, faded at the edge and front strip, cut along both tracks, whole over the tunnel |
| block ballast | four swept meshes (`aU` = 0..1 along the block); shader injection mixes `uTint` with `uFill` sweep + `uGlow` emission |
| signals | post, head canted toward the front of the layout, two lamps, additive halos, an expanding ring on every change |
| portals | stone face with an arch (extrude + hole), a near-black plate behind the arch and a stone filler block; the hill's cliff is pushed behind it |
| trains | loco (boiler cylinder, smokebox, chimney, dome, cab) + coach (box, window band, curved roof); poses from two bogie points |
| `caption()` | overlay enamel sign with a signal icon; label changes flip like a split-flap (one label drawn at any instant) |

## Sound palette
Warm pad bed; `clack` per vehicle per rail joint (red lower, blue higher, panned by x); a blip chord per block as it fills;
a heavy clack + falling blip when J1 snaps red; clicks for other aspect changes; a `whir` spool-up, `servo` brake squeal and
`thud` stop for the blue train; a click + chime on the green. All times from the planner's events.

## Tuning knobs
`track.R/straight` (loop size), `train.width/wheelR`, `signal.post/headH/emit/halo`, `tint.freeMix/occGlow/revealGlow`,
`terrain.hills`, `terrain.front0/front1` (flat foreground strip), `trees.count`, `palette.blocks`. In the demo:
`snap`, `blocks.j0/j2/j3`, blue `pre` keys, `brake`, `stopAt`, `gap`, `react`, `depart`.

## Limitations (met while building)
- With two trains on a four-block loop, "close following" forces unequal blocks (2.05 / 2.66 / 12.6 / 5.7 here) and only
  ~0.3 s margins at three block entries; the planner checks legality but the numbers were found by a small search.
- The green aspect at J1 lasts ~1.5 s before the blue train re-occupies the block, so the final hero shows that signal red
  again (correct behaviour, but the only green in the hero is J3).
- The tunnel is faked: a height field over the curve plus a dark plate behind each arch; the train vanishes at that plate.
- Wheels spin by arc length but there is no rod motion, smoke or steam.
- Signal heads are canted toward the front of the board so lamps read from front cameras; not prototypical.
