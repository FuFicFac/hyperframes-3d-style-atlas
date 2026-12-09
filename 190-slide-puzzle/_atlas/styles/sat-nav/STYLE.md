# Sat-Nav

A bright, sunny 3D toy city seen like a navigation map come to life: pale low blocks (1–3 storeys) with soft pastel
roof caps and ribbon windows, light grey streets, raised pavement slabs, green park squares with round low-poly trees,
and an aqua river with stone embankments, tree-lined promenades and three bridges. A thick glowing blue route ribbon
(white rim, light centre stripe, soft blue halo) lies on the streets; a white arrowhead puck with blue sides and a
ground glow drives it; big extruded white "turn left" arrows with blue sides hover over the mouth of each turn; a coral
flag on a white pole marks the goal on a ringed pad. When the puck misses a turn, the arrow flashes amber, the part of
the route not taken greys, the puck's glow turns amber, the grey line retracts to a dashed ghost and a new blue route
snaps out from the puck to the flag with a bright head while a recompute ring spreads from the puck. Original look: no
interface chrome from any navigation app (no panels, no speed or distance readouts, no brand shapes).

Motion type: Precomputed shortest paths with art-directed timing. Route A and route B are exact Dijkstra shortest
paths on a seeded street graph with integer weights (riverside roads weighted 0.9 per metre, which breaks the grid's
equal-length ties toward the river); route B is computed from the first node after the miss with the U-turn back to
the missed junction forbidden. The miss itself is planned, not simulated. The puck's arc length is a cubic Hermite
through hand-timed station keys (start, first corner, missed junction, first node after the miss, stop), so its speeds
are staged (up to ~37 m/s on a toy-scale city), not a vehicle model. Ribbons draw, grey, retract and snap by eased
closed forms of t. The city is invented (seeded); there are no place names, distances or times on screen.

## Good for / avoid for

- Good for: "plans change" stories, recalculation and recovery, routing and shortest paths, wayfinding, onboarding
  journeys with a wrong turn, before/after comparisons of two paths, logistics and delivery explainers, anything where
  a line on a map is the hero.
- Avoid for: real places (the city is fictional; for real coastlines use flight-arcs / map-projection / day-night-map),
  network-wide flooding (use isochrone), schematic transit diagrams (subway-map), night looks (city-lights), dense
  labelling (fine lettering bloats the MP4).

## Props (style.props)

| prop | what it is |
|---|---|
| `satNav(plan)` | everything below wired to one plan; `update(t)` sets every pose and uniform. Adds itself to the scene |
| `city(plan)` | street planes either side of the river, pavement + park slabs (instanced), ~690 instanced buildings (walls with shader ribbon windows by storey, pastel roof caps with a 0.25 m overhang), ~290 instanced low-poly trees, water plane (soft noise map), promenade/embankment boxes cut around the bridges, bridge decks with railings and piers |
| `ribbon(route)` | one strip mesh along a filleted route (attributes: arc length, side); shader draws a capsule-capped core up to `head`, a white rim, a light centre stripe, a halo, a grey state past `greyFrom`, a dashed ghost where the solid line has retracted (`solid`), and a bright `pulse` near the head. `userData.set({ head, solid, greyFrom, grey, ghost, pulse })` |
| `puck()` | extruded arrowhead (white top, blue sides), blue ground glow that turns amber off-route, and an expanding recompute ring. `userData.set(x, z, hx, hz, off, ringU)` |
| `chevron(turn)` | extruded bent "turn" arrow (white face, blue sides) that hovers facing the approaching puck; `place(x, z, hx, hz)`, `set({ scale, amber, visible }, bob)` (amber tints face and sides) |
| `flag()` | pole, gold ball, waving coral cloth (vertex shader from t), white ring + coral pad on the road, expanding pulse ring |
| `caption()` | overlay plate (bottom-left, exact colours, navy plate, blue accent bar); `show(prev, text, u)` rolls the old line up and out as the new one rolls in, starting AT the beat |

Planner `route-plan.js` (Node-safe, seeded; `style.plan`): `createRoutePlan(cfg)` -> grid (`X`, `Z`, `nodeXZ`,
`edges`, `blocked`), `A` / `B` / `drive` (filleted polylines with `arcTable` lookup), `sDivA` (where A leaves the driven
path), `station`, `turnsA`, city layout (`blocks`, `buildings`, `trees`, `parkLinks`, `water`, `riverZ`, `bridges`,
`bounds`), and closed forms of t: `puck(t)`, `ribbonA(t)`, `ribbonB(t)`, `offRoute(t)`, `reroute(t)`,
`chevronState(c, t)`, `flag(t)`, plus `events()` for the SCORE, `checks` (route shapes, turn sequence "LLR",
monotone puck) and `fingerprint()` (node lists, closed streets, puck keys, costs, building count). The demo records the
fingerprint and throws in Node or Chrome if they differ (`SATNAV_RECORD=1` to re-record).

How the story is guaranteed: the story anchor (start on the south riverside road, the only nearby bridge two blocks
east, the goal three rows north of the start, a closed park street beside the missed junction) is fixed in
`PLAN_DEFAULTS.grid`; the seed varies block sizes outside the story, buildings, parks and five random closed streets
(never inside the story box). Closing streets can only lengthen other paths, so A and B keep their shapes; `checks`
asserts them and the turn sequence.

## Signature motion (the demo, 15 s)

1. 0 s "The route: a blue line": high three-quarter view; the ribbon draws from a 30 m stub under the puck over the
   bridge to the flag, which pops up and rings when the line arrives (2.0 s); the puck sets off at 1.7 s.
2. 3 s "Turn left at the corner": the first arrow pops over the corner; the camera drops behind the puck; the puck
   turns left under it (4.25 s) and crosses the bridge; the next arrow appears over the left turn after the bridge.
3. 6 s "Missed it": the puck sails straight through (crosses the junction at 6.1 s), the arrow flashes amber three
   times and shrinks away, the turning part of the ribbon greys, the puck's glow turns amber; the camera eases off and
   starts to rise so the puck is seen off the grey line.
4. 9 s "A new route, at once": the grey line retracts back to the junction leaving a dashed ghost; a recompute ring
   spreads from the puck and the new blue route snaps out round the park to the flag with a bright head (the wow).
5. 12 s "Still gets you there": the puck runs the new route, turns left and stops at the flag (14.1 s, ring pulse,
   flag bounce); slow move to the wide hero with the grey ghost and both blue legs, held still from 14.2 s.

## Sound palette

`pad` bed (C3 major-ninth, bright); `whir` drive hum per driving stretch with pitch following the speed (rising on
the approach, falling after the miss, rising again on the new route); a soft `whoosh` + three rising `marimba` notes as
the line draws; `pop` for the flag and a two-note `marimba` ring when the line reaches it; a two-note `marimba` cue at
each arrow; a `tick` at the turn; the miss is a low `marimba` falling semitone + a short `buzz` + `thud`; three quiet
`blip`s on the amber flashes; `whoosh` for the camera lift and the retract; a quick rising six-note `marimba` run +
`whoosh` for the new route; `chime` + `marimba` chord + `pop` at the flag. Every cue comes from `plan.events()`.

## Tuning knobs (spec.js)

- `palette`: walls (4), roofs (6), trees (4), street, pavement, grass, water, route blue / light / rim / halo, grey,
  ghost, amber, flag. `city`: slab height, window bands (storey, band, mix), roof cap, water level, deck, rail.
- `ribbon`: lift above the street, core / halo / rim widths, halo alpha, centre stripe, ghost (core, dash, duty,
  alpha), glow and head pulse. `puck`: size, glow radius, ring and spark sizes. `chevron`: size, depth, hover height,
  bob. `flag`: pole, cloth, ring. `caption`, `sound` gains.
- Planner (`PLAN_DEFAULTS`, overridable per scene): grid size and spacings, story anchor, river and promenade widths,
  bridges, riverside weight, random closed streets, park chance, lots (storey height, setbacks, storey odds, the
  2-storey cap and setback beside the story), trees, fillet radius, stop gap, and every time (`timing`).

## Known limitations (hit while building)

- Buildings beside the story streets are capped at 2 storeys with deeper setbacks, and the high shots look down at
  about 56°: with 3-storey blocks at 48° the new route and the puck were hidden behind buildings in the wide.
- The arrows only read from behind the puck (chase shots); from the high views they would be seen edge-on or from
  the back (mirrored), so they appear and leave inside the chase. The second arrow drops out of the bottom of frame
  for its last ~0.4 s as the camera rises.
- The off-route stretch between the missed junction and the first node after it carries no ribbon: the blue line
  shows a one-block gap there (honest, but it relies on the viewer reading the gap as "off route").
- The wide shots fill the frame with city but the routes occupy roughly the middle half of the width; the edges are
  ordinary blocks.
- Distant blocks fade into a light haze (fog) in the chase shots; the far edge of the grid is reached only in the top
  row of rays for a moment (coverage 0.997 worst).
- Speeds are staged for the 15 s story, not physical; the puck is ~1.5x vehicle size so it reads in the wide.
- Fonts: the caption uses the system stack (Avenir Next / Helvetica Neue).
