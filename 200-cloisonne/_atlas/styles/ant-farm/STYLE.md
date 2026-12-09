# Ant Farm (`ant-farm`)

**Look.** A thin upright habitat on a bright birch desk against a pale sage wall: two fresnel-glass panes in a pale
maple frame on a plinth, filled with sand in three soft bands — pale gold, ochre, rust — with slightly ragged pour lines.
Seen nearly front-on with a small yaw, so the frame's inner rebates, the glass edge glints, one soft reflection streak
and the gap between the panes show. Tunnels are hollows carved into the sand face behind the front pane: dark-edged at
the upper lip (a sun self-shadow), with lit, half-pipe back walls and flat-floored oval chambers. Dug grains pile into a
low crater mound on the surface whose cross-section keeps the colour of the band each grain came from (strata, deep
rust on top). Tiny simple ants — three dark glossy ellipsoids, six two-segment legs and two antennae as thin rods —
show their backs to the glass in the tunnels and roll onto their legs (seen from the side) on the surface; they carry a
pellet of the band they dug, or a pale seed. Neutral tone mapping, warm daylight key from the upper left, light bloom.
Demo: `188-ant-farm/` — "Dig once, follow forever".

Motion type: precomputed dig plan (discrete-event, seeded), art-directed pacing. `dig-plan.js` lays a seeded tunnel
tree on cells (one cell = one tunnel step = one grain load) and runs a greedy discrete-event schedule once at load: 26
ants walk only the already-dug graph at constant speed, each free ant claims the best frontier cell (priority + earliest
start, short waits only), digs it, turns, carries that grain to a drop spot on the mound and is free again. Hand-set
parts: the shaft's pace (one cell per 0.34 s in beat 2), the branch release at 6.0 s, branch priorities, the forager
switch times and the time the first seed may land (9.06 s; an early forager waits at the food). It is not an ant
behaviour model: no pheromone diffusion, no stochastic route choice, no physics of sand. The "road" is the Dijkstra
shortest path on the dug graph (here the graph is a tree, so it is the unique entrance-to-store path) computed once the
food is found and the store is dug; traffic per edge is counted from the ants' planned legs (0.25 s bins). The mound is
exact bookkeeping: one raised-cosine bump per delivered grain whose area = the cell's area × tunnel depth / slab gap
(asserted: integrated mound area = delivered grain area to 0.5 % at 7 sampled times; one grain per dug cell).

**Signature mechanic.** Tunnels dug grain by grain in cross-section, a mound that is exactly the sum of what was
carried, and traffic that converges on one road. Every frame is a lookup into the plan at t: the sand face reads a baked
field texture (opening time per texel + signed distance to the final wall + position along the road), so a cell opens
forward from its parent over its dig time; a chamber opens as one round blob growing from its entrance.

**Good for:** emergent work from simple local rules, "dig once, follow forever" / path reinforcement, logistics and
supply lines, stores filling, colonies and teams, conservation (what is removed goes somewhere), layered ground,
cross-sections of anything that gets excavated.
**Avoid for:** close-ups of single ants (they are simple shapes; keep them ≥ 14 px but well short of characters),
fast cutting (the dig needs seconds to read), dark moods, more than ~80 cells or ~30 ants (the discrete-event plan stays
fast, but the habitat gets crowded), any claim of real ant biology.

## Files
| file | what |
|---|---|
| `spec.js` | palette, world, materials, lights, habitat, room, `farm` (sand bands, network waypoints, pacing, colony, pile, grain/mound, field texture), `sandLook`, `glassLook`, `ant`, caption, sound |
| `dig-plan.js` | **planner (Node-safe)**: `sandModel`, `buildNetwork`, `createPlan` (discrete-event dig + seed schedule; `antAt`, `topAt`, `moundAt`, `seedAt`, `trafficAt`, `deliveredArea`, `events`), `shortestPath` (Dijkstra), `fieldBake`, `moundLayers`, `fingerprint`, `verify` |
| `style.js` | `createStyle(stage)` → props below; `style.plan` = the planner |

## Props (`style.props`)
| prop | returns | per-frame hook |
|---|---|---|
| `room()` | sage plaster wall with a soft window patch, birch desk | — |
| `habitat(plan)` | maple frame + plinth, two fresnel panes, edge glints, reflection streak, sand FRONT face (alpha where a hollow is open), sand BACK wall (hollow shading, road glow), top strip (surface + mound, rewritten from the plan) | `userData.update(t, { camX, road, roadFront })` |
| `colony(plan)` | instanced ant bodies (3 ellipsoids each), 16 leg/antenna rods per ant, carried grain pellets, seeds (pile → mandibles → store) | `userData.update(t)` |
| `caption()` | overlay plate (top centre, dark walnut, amber rim, three-band swatch), one line, quick roll between labels | `userData.show(labelAt(t))` |

## How the sand is drawn (two layers, no displacement)
- FRONT face at the glass: bands (ragged soft boundaries), low-frequency mottle, packed-grain Worley texture faded below
  ~2.5 px per grain (no shimmer, low bitrate), mound region coloured from a static layer map; alpha = 1 − open, so the
  edge of every hollow is anti-aliased from the field's signed distance.
- BACK wall one tunnel depth (4.5 mm) behind: the same sand, × 0.84, with a half-pipe normal from the field, AO, a dark
  rim, a 3-tap self-shadow toward the sun, and outside the opening a darker "side wall" tone that parallax reveals.
- Ants and stored seeds live between the layers; the camera yaw gives real parallax.
- An earlier single displaced plane gave staircase walls (grid-aligned slopes) — that is why it is two layers now.

## Sound palette (all from the plan's events)
Soft room tone (low pad + rumble), a dry `tick` per dug cell (pitch falls with depth), a sand `rustle` + tick per grain
dropped on the mound, a soft wooden `click` per seed put down in the store, a rising six-note `marimba` figure as the
road starts to glow (12.05–13.4 s) ending on a gentle chord, faint whooshes on the camera moves.

## Knobs
`farm.network` (waypoints, spacing, radius, chamber ellipses, priorities), `farm.pace` (entrance, shaft pace, release),
`farm.colony` (n, speeds, dig/turn/drop times, maxWait, queue, dump spread, digCutoff, foragers, seedStart/Spread,
firstSeedAt), `farm.pile`, `farm.grain` (bump width and early narrowing), `farm.sand.tunnelDepth` with
`habitat.gap` (sets the grain area ratio), `sandLook` (mottle, grain texture, back wall, AO, rim, shadow, side wall,
mound tone, glow), `glassLook.streak`, `caption`, `sound`.

## Limits (met in the demo)
- The dig plan is sensitive: small changes in any timing knob reshuffle the whole schedule (it is greedy and seeded).
  Retune with a Node script that prints per-branch dig times, first seed time, seeds by 12/15 s and mound height.
- Throughput is the binding constraint: one cell per trip, sequential frontiers. In the demo the east gallery is only
  6 of its 21 planned cells and the deep and west chambers 3 of 4 cells (they read as smaller rooms).
- 26 ants crowd the forks at the beat-3 release and the store in beat 5; waiting ants queue a body length apart and
  diggers stand 60 % into their cell, but passing ants still overlap for a few frames (no collision avoidance).
- The food is "found" at ~7.3 s by a forager on the surface (beat 3), so that the first seed can reach the store just
  after beat 4 starts (9.07 s); no seed lands before 9.0 s and no road glows before 12.0 s.
- Labels 2 and 5 of the storyboard ("One shaft goes straight down", 28 characters; "Every ant takes the same road",
  29) are longer than the 26-character guideline; kept word for word and fitted on one line of the plate.
- In the beat-2 shot the first mound is small (~6 mm) because it is honest: five or six grains by then.
- Ants are dorsal-in-the-glass in tunnels and rolled to a side view on the surface: a stylisation, not anatomy.
