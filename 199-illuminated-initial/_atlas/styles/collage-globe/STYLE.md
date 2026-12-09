# Collage globe (`collage-globe`)

**Look.** The engraved paper world of collage-atlas, no longer a flat sheet: a desk globe glued from paper. Twelve printed
gores (lens-shaped strips, pole to pole, seams along meridians at 15° + 30°k) and two round polar caps cover a plaster
ball that turns on a turned walnut stand with a brass meridian half-arc and pole pins, on a dark walnut desk with a warm
pool of light. The axis leans 23.4° to the right and away from the camera. Black ink only on warm off-white paper: a firm
coastline, five waterline echoes, ruled seas (parallels of latitude) that fade to bare paper in open ocean, diagonal land
hatching printed straight on each FLAT gore (so it breaks at every seam, as on a real globe), a dashed 30° graticule,
faint seams (a hairline and a slight dip), a slightly different paper tint and mottle per piece, a few edges lifting a
hair. A soft terminator from an upper-left key makes it read as a ball. Beside the globe lies the printed sheet of the
same twelve gores with dashed cut lines (the identical flat print, sinusoidal per gore). One accent, vermilion
(`#d8492f`): masking-tape bands laid round circles of latitude (the head lifts and has a torn end while it is laid),
pin flags (vermilion paper with typewriter caps on steel pins with red glass heads), the FIG tag and a few cut-out
squares. From the 184 kit: the torn caption card whose serif line types on, cut-out "ransom note" squares that slap
down (here on the gore sheet), felt-pen strokes (here drawn on the ball). Stylised coastlines, not for navigation
(`world-outline.js` is flight-arcs' hand-typed outline, copied unchanged). Original work in the manner of
news-explainer map graphics: no wordmark, no series name, no place names on the engraving.

Motion type: exact plan. `globe-plan.js` gives the spin as a closed form (theta0 + v1 t + (v0 - v1) tau (1 - e^(-t/tau)):
24 → 11 °/s, about 194° over the clip, never stopping) and replays the exact THREE group chain (lean about Y, tilt about Z,
spin about local Y) in Node. The camera is computed from shot curves (azimuth against the spin, elevation, ball size and
screen position) sampled every 0.1 s and replayed by the framing gates. Each band is laid by longitude at an even speed
(360° in its duration), eastward from the far side; its start is chosen so the head crosses the point facing the camera
exactly at mid-draw. Each flag lands at a planned time on the left of the ball, its pin in the picture plane, the paper
facing the camera; it hangs toward the middle of the ball unless that would dip into the paper (then away), with the
smallest pin tilt toward the camera that clears the surface (checked numerically). Nothing is simulated; the latitudes
(0°, ±23.4°, ±66.6°) are the only facts and are exact on the ball.

## Planner (`globe-plan.js`; `style.plan` / `style.motion`; THREE-free, Node-safe, imports kit/time.js, kit/noise.js, ./world-outline.js)
| call | what |
|---|---|
| `lonLatToVec`, `vecToLonLat`, `tangents` | the ball's local frame: lon 0 faces +Z, east counter-clockwise from the north pole, north +Y. |
| `goreOf(lon)`, `seamDist(lon, lat)` | which gore a longitude is on (12 gores, seams at 15 + 30k), metric distance to its seam. |
| `makeGlobe({ centre, R, tilt, tiltAz, spin })` | `spinAt(t)`, `toWorld(p, t)`, `dirToLocal(d, t)`, `facing(camPos, t)` — the same rotations the scene's groups apply. |
| `bandPlan(circles, globe, camPosAt, { past })` | per circle: `lonStart`, `mid` (head crosses the front), `close`, `land` (head `past`° beyond the front), `reveal(t)` 0..360, `head(t)`. |
| `flagPlan(bands, globe, camAt, o)` | per flag: entry point on the band (`view`° from the line of sight on the left, or `minDl`), pin axis, flag axes, `hang`, `tilt`, `clearance`. |
| `squaresPlan(groups, o)` | cut-out squares table {ch, face, paper ("black"/"white"/"accent"), angle, x, y, size, land, rot3, spin}. |
| `sphereStrokes(defs)` | felt-pen polylines on the ball (lon/lat in, smoothed, wobbled; unit vectors + arc length out). |
| `smoothOutline(o)` | corner-cut + wobbled outline the engraving draws (adapted from collage-atlas). |
| `bakeSphereField(o)` | 1800 × 900 equirectangular grid (0.2°, padded 12° in lon): signed METRIC distance to the coast (east-west steps count cos lat; exact point-segment distance within 1.6° of the coast, separable EDT with a per-row x scale elsewhere) + hatch angle. ~0.35 s in Node. |
| `monotoneCurve`, `landAt`, `fingerprint` | Fritsch-Carlson curve (camera keys), point-in-land, plan hash (Node and page must agree: `RUN_HASH`). |

## Props (`style.props`)
| prop | what |
|---|---|
| `desk()` | 80 × 80 walnut plane, a radial pool of light round the stand fading to dark. |
| `globe()` | lean > tilt > spin groups; plaster core; one mesh of eleven gores + two caps; the "last gore" as its own mesh whose free edge peels up and presses flat (`spec.globe.peel`). ONE patched MeshStandardMaterial prints the engraving from the baked field: every line width is an engraver's px at the true print scale (least singular value of the screen Jacobian), foreshortened across the line, and every line family fades to its mean tone below `print.lod` px periods (no moiré at the limb). `update(t, spinDeg)`. |
| `stand(globe)` | lathe-turned walnut base and stem, brass collar, brass meridian half-arc (extruded, in the tilt frame), pole pins and nuts, a brass block where the arc meets the stem. |
| `sheet({ centre, yaw })` | the printed gore sheet on the desk: the same print shader with a flat-gore prelude (12 gores side by side, dashed cut lines), curled margins. Call after `globe()`. |
| `bands(list)` | vermilion tape rings (720 × 4 quads, slight crown) at r = 1.0042; reveal by longitude per fragment, torn head, head lifts while laid; `uDim` softens finished bands. `attach(spin)`, `update(t, dimOf)`. |
| `flags(list)` | steel pin + red glass head + curled vermilion paper flag (front: typewriter caps; back: plain). The pin is pushed in from the camera side; a small damped wobble on landing. `attach(spin)`, `update(t)`. |
| `pen(strokes)` | felt-pen ribbons on the ball (width in degrees with a pixel floor), drawn stroke by stroke. |
| `squares(rows, { origin, yaw })` | cut-out squares on the desk / sheet (yaw = the camera's right, so the phrase reads across the frame); fall, slap, bounce; real shadow-map shadows. |
| `caption(plans)` | overlay torn card (exact pixels, -1.1° tilt), vermilion FIG tag, one serif line typed per plan; one line at a time. |

## Signature motion
- The paper ball turns all the time (brisk at first, then slow), the camera orbits slowly the other way, 22–25° above
  the desk (the leaning axis puts the ball's equator 6–12° below the line of sight); it rises a little for the Arctic
  circle and dips to ~12° for the Antarctic circle, then pulls back to the globe, stand and sheet.
- A tape band is laid round the ball: the torn red head comes round the left limb, sweeps across the engraving and goes
  on round the back; two can run at once.
- A pin flag is pushed in on the left of the ball facing the camera, then turns away with the ball.
- In beat 1 the last gore's free edge is lifted and presses flat.

## Sound palette (all from the plan tables)
- Low `pad` bed (root 98 Hz, 620 Hz cutoff) + soft `paper` room tone at each beat.
- `servo` creaks (60–80 Hz, gritty) with the brisk spin at the start and with the camera moves.
- A `paper` fold press when the lifted gore edge goes flat.
- Typewriter `click` per typed character and a `clack` per new FIG (same typing plans as the card).
- Per band: a `whir` glide over the draw (five rising base pitches 196–330 Hz) with a little `paper` noise, and a
  `marimba` note when the head crosses the front.
- Per flag: `tick` + light `thud` on landing, a tiny `whoosh` as it is pushed in. Per square: `paper` slap + `thud`.
- `penScratch` per felt-pen stroke; a `whoosh` for the pull-back and a soft `chime` under the closing phrase.
  Measured, never listened to (see the demo's RUN.txt).

## Tuning knobs
- `spec.globe`: `tilt`, `tiltAz`, `gores`, `seam0`, `capLat`, `lift`, `peel` (gore, edge, from, height, slide, lat, flat), `seg`.
- `spec.print`: `field`, `smooth`, `coast`, `echo`, `rules` (incl. `fade`: bare paper beyond this distance from the coast),
  `hatch`, `grat`, `lod`, `seam`, `grain` (incl. `goreTint`), `angles` (hatch direction per landmass).
- `spec.sheet` (gap between printed gores, margin, curl), `spec.band` (r, halfWidth, lift, liftDeg, tear, dim),
  `spec.pin`, `spec.flag` (w, h, gap, curl, fly, flyDur), `spec.pen`, `spec.square`, `spec.caption`, `spec.sound`.
- Demo data in `scene.config.js`: `SPIN`, camera curves `AZ`/`EL`/`FILL`/`SX`/`SY`, `CIRCLES` (start, dur), flag options
  (`view`, `views`, `lean`, `leans`, `minDl`, `clear`), `SHEET`, `DESK_PX`, squares groups, arrow. Changing them changes the
  hash: re-record `RUN_HASH` (`GLOBE_RECORD=1`). The build fails if the ball's diameter drops under 70 % of the frame
  height, if it runs under the caption card, or if a landed flag / a band's head leaves the safe area or meets the card.

## Good for / avoid for
- Good for: latitude and longitude, climate zones, seasons and the tilted axis, "where on Earth", time zones on a turning
  ball, routes round the world shown on a sphere, anything that wants the hand-made archival collage look but needs the
  real round Earth.
- Avoid for: precise geography (simplified outline, ~990 points), small regions, dense data, many labels at once (each
  flag needs room on the left of the ball), stories that need the far side of the world visible at once (use a flat sheet).

## Known limitations
- The outline is coarse: at close range coasts are smooth blobs; small islands are missing.
- Flags are physical: once landed they turn with the ball, so earlier flags end up edge-on at the right edge or round the
  back by the final wide (their backs show as plain red cards).
- The Antarctic circle is seen only as a low arc near the bottom limb even at the dip (the camera stays above the desk);
  its flag carries most of that moment. In the final wide only four bands show (the Antarctic one is round the bottom).
- Line widths are kept in engraver's pixels, so the print does not scale like a real texture when the camera moves in;
  the mean-tone fade below 3–5 px periods turns limb hatching into flat grey.
- The gore sheet is seen at a grazing angle, so most of its hatching resolves to grey tone.
- Shadow-map shadows (4096², pcf) from one key light; pieces on the sheet and flags on the ball shadow correctly, the
  meridian arc is mostly hidden behind the ball because the axis leans away.
