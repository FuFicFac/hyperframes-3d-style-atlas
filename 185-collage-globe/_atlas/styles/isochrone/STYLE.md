# Isochrone (`isochrone`)

**Look.** A clean white architectural town model on a plinth, seen from a raised angle in bright light: white kerbed
lots, pale grey low blocks with real cast shadows (a low sun from the south-west), roads as sunken mid-grey channels
between the lots (one wide diagonal fast road), a glossy blue river cut through the land with a single white bridge,
and white sphere "model trees" along both promenades. Travel time from a dropped navy map pin floods outward along
the roads as coloured liquid light in five bands of equal travel time (yellow, orange, coral, magenta, violet), with a
bright leading edge; behind the front the colour spills off the road into the lots and laps the foot of the walls.
The river holds it back until it squeezes over the bridge and fans out late on the far bank. Finale: every building
fills from its base to its roof with the band of its nearest road point, band by band. Neutral tone mapping, light
bloom, faint vignette, no grain. Overlay: one caption plate (navy, yellow edge, a five-band arc icon) bottom centre
with a counter-wheel roll between labels. Fictional town: no real place, no names, no numbers on screen.

Motion type: precomputed shortest paths (exact on its own graph). `reach-plan.js` runs Dijkstra from the pin over a
seeded road graph with INTEGER edge times (length in mm / speed class), so Node (sound) and Chrome (picture) agree to
the bit; the front is linearly interpolated along every edge. Art-directed on top: the speed classes (fast road 3.2x,
walking spill 0.45x), the playback clock tau(t) (piecewise linear; two knots pinned to planned events, "the front
reaches the bridge" and "the front leaves the bridge"), the finale fill, the pin drop (outBounce) and every camera
move. It is a model of travel time, not traffic data.

## Planner (`reach-plan.js`; `style.plan` / `style.motion`; THREE-free, Node-safe, imports only kit/time.js)
| call | what |
|---|---|
| `createReach(spec.plan)` | Irregular street grid on both banks (seeded jitter + tilt; the bank streets follow the river), a straight diagonal fast road (nodes within `snap` move onto it, streets it crosses are split), a few seeded street removals that keep both banks connected, ONE bridge edge across the water. Integer edge times, Dijkstra from the pin (ties by node index). Lots = grid cells inset by half road widths, cut by the fast road band, clipped to the base; buildings = each lot split along its long axis into 1-3 pieces, inset. Each building's band = the band of its nearest road point. Events (fast entry/end, first bank contact, bridge W/E, latest road point = end of band 5), junction list, tau(t) / tOf(tau), FNV `hash` of arrivals + edges + building bands. |
| `fieldGrid(plan, { ppm, spill })` | PICTURE: arrival time in bands at every texel of the base (96 px/m): on a road the interpolated front; off it the nearest road on the SAME bank (bridge counts for both) plus walking time; 99 = never. Baked once into a half-float texture. |
| `tickEvents(plan, { merge, until })` | SOUND: junction crossings in video time (merged within 70 ms). |
| `catmullRom`, `makeRiver`, `insetPoly`, `clipHalf`, `polyArea` | river centreline from a hand-typed table (+ - * / only), convex polygon helpers. |

Demo numbers (sample data from the run): 118 nodes, 202 edges, 89 lots, 135 buildings, 40 trees; plan + field build
~0.25 s in Node; hash 337dec04 recorded in `scene.config.js` and checked in Node and in the page.

## Props (`style.props`)
| prop | what |
|---|---|
| `town(plan)` | table, plinth (river-bed blue top, navy foot band), water (glossy physical), land (two bank polygons; top = road surface, river walls, outer walls), lots, buildings, bridge (deck, parapets, piers), instanced trees. Land top + bridge deck, bank walls, lots and buildings use ONE patched MeshStandardMaterial family (`fieldMaterial(base, mode)`) reading the shared arrival texture and `uTau`: mode 0 road (band colour + emissive + front glow), 1 bank wall, 2 lot (spill), 3 building (colour laps the wall foot; finale fill height per band via `uRise[5]`, band per vertex). `update(t, tau, rise[5])`. |
| `pin(plan)` | lathe teardrop pin (glossy navy, white dot), outBounce drop with a small squash, five pulse rings (drawn without depth test; the pin draws after them). `update(t)`. |
| `caption()` | overlay plate + two clipped text layers; `show(labels, t, { roll, lead })` (strange-attractor's roll: old label rolls out while the new one rolls in, never overprinting). |
| helpers | `prismGeometry(polys, y0, y1, { top, sides, attrs, wallFilter })` (any simple polygon, flat normals, per-polygon attributes), `fieldMaterial`, `pwl`. |

## Signature motion
- A pin drops onto a junction and pulses; a yellow front runs out along every street from it.
- The fast road's front races ahead (3.2x): the coloured shape grows a long arm.
- The river stops it: the whole west bank lines up in colour, one stream pours over the bridge, the far bank fans
  out late in magenta and violet.
- Finale: buildings fill base -> roof, one band after another (0.3 s apart), as a top-down-ish hero settles.
- Demo camera: every key is fitted (`fitKey`) so the frame's corners never see past the model base, and
  `scene.config.js` replays the rig: (1) coverage at every frame, (2) `framingReport` keeps the pin / spread / arm /
  bridge / east regions inside the window above the caption plate and clear of the badge corner. Both throw on failure.

## Sound palette (all from the plan)
- Soft `pad` bed (110 Hz, fifths + tenth); pin: `whoosh` + `thud` at the first bounce contact + two `tick`s; `blip`
  per pulse ring; a `bubble` when the flood starts.
- Filling shimmer: a quiet `chime` every 0.16 s whose pitch follows tau (0.55 -> 1.5 x 880 Hz).
- A `tick` each time the front crosses a junction (from the integer arrival table; panned by x).
- The river: a held `pad` note (330 Hz + octave) from the first touch of the bank until the colour is over the bridge,
  a `whoosh` across the bridge, a `bubble` as it comes off it.
- Five-note rising `marimba` run (pentatonic from 392 Hz), one note per band fill; a closing `chime`.
- Measured, never listened to (see the demo's RUN.txt).

## Tuning knobs
- `spec.plan`: `rows`, `west.cols`, `east.cols`, `jitter`, `river` (pts, halfWidth), `bankOff`, `road` widths, `speed`
  (street, fast, bridge, walk), `fast` (from, to, snap), `bridgeRow`, `pin`, `remove`, `build`, `trees`, `time.knots`.
  Changing the layout changes the hash: re-record `RUN_HASH` (run with `ISO_RECORD=1`).
- `spec.liquid`: road/lot/body mixes and emissive, `frontGlow`, `frontWidth`, `frontWhite`, `lapHeight`, `rise`.
- `spec.heights`, `spec.field` (`ppm`, `spill`), `spec.pin`, `spec.caption`, `spec.sound`.

## Good for / avoid for
- Good for: reach and accessibility, "how far in N minutes", catchment areas, network effects of one fast link or one
  bottleneck, shortest paths / Dijkstra explained, flood-fill or contagion along a network, any "equal cost" contour.
- Avoid for: real cities or real travel times (the town is invented; the speeds are design numbers), dark looks,
  dense street detail at wide angles (the roads are already near the encoder's limit), routes for one trip (use a
  route-line style).

## Known limitations
- The model base is 16 x 9 m and the frame must stay inside it: oblique wide shots are limited to ~7-9 m camera
  distance; only the high (72 deg) hero shows ~90 % of the town's width.
- The front is linear along each edge; band boundaries on the road are smooth blends, on the buildings hard per
  building. Lots spill by straight-line walking distance to the nearest road on the same bank (no walls considered).
- Pastel finale: lit roofs under neutral tone mapping read lighter than the road colour of the same band.
- Pulse rings ignore depth (they read as a UI pulse over the buildings, by design).
- The bridge deck shows its colour between the parapets; its white fascia is thin at wide angles.
