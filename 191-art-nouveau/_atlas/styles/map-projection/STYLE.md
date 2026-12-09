# Map Projection

A paper-skinned school globe floats in front of a bright warm-grey studio wall. It has a pale blue ocean, pastel
continents with slightly raised coasts, ice-pale Greenland and Antarctica, and a 15° graticule. A regular grid of equal,
bold orange sticker discs sits on it, each casting a small shadow. A dashed red meridian marks the cut. Self-moving
steel scissors with navy rings snip down it from pole to pole. The dashes are used up as the blades pass, and a dark slit
opens behind them while its edges lift. The skin then swells into a drum, opens round the back and unrolls toward the
camera into a gently curled satin sheet. That sheet stretches from equirectangular toward Mercator: the discs near the
poles balloon into big circles and blush red, and the equator's stay small and orange. A small pale "ghost" globe with a
white rim pops in front of the map and casts its shadow on it. Greenland is outlined in violet on both. Stylised
coastlines, not for navigation: `world-outline.js` is the hand-typed table shared with flight-arcs, copied unchanged.

Motion type: Exact morph. The skin is one 360 × 180 quad mesh indexed by (lon, lat). Its position is a closed-form
blend, recomputed from t every frame, that runs sphere → cylinder (every latitude ring grows to the equator's radius) →
plane (each ring keeps its arc length while its curvature falls to a small residual) → Mercator. In the Mercator step
the latitude ordinate is blended toward ln tan(π/4 + φ/2), with its slope sec φ clamped at ±75° and continued linearly
beyond that, so the poles stay on the sheet. Normals are analytic. The disc highlight and the stretch tone use the exact
vertical stretch of each disc row (the Jacobian of the sheet against the globe: 1 → 2 at 60°). The globe's turn, the
scissors' path and snip cycle, the slit's lift, the eases and the camera are art-directed. The shapes and the scale
factors are exact. Nothing is simulated.

## Good for / avoid for

- Good for: map projections and distortion (Mercator, "why Greenland looks huge"), "you can't flatten a sphere"
  explainers, unwrapping and UV-mapping ideas, any reveal where a round thing becomes a flat thing, and comparing
  sizes on a map with sizes on a globe.
- Avoid for: accurate geography (the coastlines are stylised, roughly 990 points), projections that are not cylindrical
  (conic or azimuthal would need new shape terms), dark or moody looks (the paper, satin sheen and sticker discs want
  bright light), and fine type on the map (the texture is 4096 × 2048, and text would smear under the stretch).

## Props (style.props)

| prop | what it is |
|---|---|
| `backdrop()` | 40 × 26 studio wall, vertical warm-grey gradient, receives shadows |
| `sheet(plan)` | the paper skin: one mesh, its positions and normals written each frame by `plan.writeGrid` (memoised on the shape's inputs only), inside a `globeTurn` group rotated by the plan's facing longitude. One patched MeshStandardMaterial (double sided, satin, bump) does the print (ocean, pastel land, graticule, sticker discs with soft shadows), the disc blush by row stretch, the dashed cut line shown only below the blade, the Greenland outline and fill, and the plain paper back (dark while the globe is closed, so the slit reads as an opening) |
| `scissors(plan, parent)` | two extruded steel blades, navy handle rings and shanks, brass pivot. Posed on the cut meridian by `plan.scissorsAt(t)`, rolled toward the camera, opening and closing once per snip |
| `ghostGlobe(sheet)` | small sphere with the same print, lightened, with a white Fresnel rim and a thicker Greenland outline (its own mask). Pops in with outBack and turns slowly |
| `caption(labels)` | bottom-left overlay plate (navy, orange tab, cream bold text, 50 px font = 36 px cap height). The width is measured from the widest label. Labels flip in 0.14 s, clipped to the plate, so they never overprint |
| `lightRig()` | moves the key from a front-left globe key to a raking upper-left key over the unroll, so the relief and the stickers read on the flat sheet |

Planner `projection-plan.js` (Node-safe, `style.plan`): `createPlan(cfg)` → `shapeAt(t)`, `surface(S, lon, lat)`,
`writeGrid`, `toWorld`, `stretchAt(S, lat)` (h, v, area), `rowHeat`, `scissorsAt(t)`, `snipTimes`, `bladeLat`,
`passTime`, `facingLon`, `fingerprint()`. Also `makeDiscs`, `destination` (true circles), `mercClamped`/`mercSlope`.
The demo records `fingerprint()` in Node and throws in Node or Chrome if they differ (`MP_RECORD=1` to re-record).
`scene.config.js` replays the camera every frame before rendering and gates the build on these checks: the globe is
large; the cut point stays in frame, on the visible side and clear of the caption; the flat sheet covers all frame
corners and edge midpoints; the northern balloons fit under the top edge; and Greenland stays in frame, clear of the
caption and the ghost globe.

## Signature motion

1. The globe spins (outCubic from −4° to 122° facing longitude), so the equal discs pass by, the same size everywhere.
2. Scissors drop to the north pole and snip down the dashed meridian at constant speed, ten snips in 2.1 s. Behind
   them the dashes are used up, the slit opens a hair and its edges lift. Then the scissors drop away below.
3. The globe turns the slit to the back while the skin swells into a drum. The back opens, and the sheet unrolls
   toward the camera, which centres and pulls back with it.
4. The latitude scale blends to Mercator: the polar balloons double in height and blush red, while the equator's
   stay small and orange (the wow).
5. The camera lifts north. The ghost globe pops in, and Greenland is outlined on both: on the map it is about as tall
   as Africa, on the globe it is small.

## Sound palette

A `pad` bed in D (146.8 Hz, 0-7-12-16), and an airy `whoosh` on the spin. A `whoosh` as the scissors arrive, then one
`clack` plus a short `paper` for each snip, at the plan's `snipTimes`. A `whooshOut` as they leave. The long `paper`
unroll is layered with `rustle` and a low `whoosh`, and a `paper` fold lands as the sheet flattens. A `servo` glides
from 110 to 220 Hz over the stretch, tied to the 60° row's exact vertical stretch (1× → 2× = one octave), under a soft
`riser`, and ends on a `pluck`. Beat 5 has a `pop` for the ghost globe, a `marimba` chord (0-4-7-12) and a brighter
`pad`. Measured, not listened to.

## Tuning knobs

- `spec.sheet`: mesh grid, texture sizes, `bumpScale`, `backShade`, coast and graticule widths, dash, outline widths
  (map and ghost), `hotGain`, sheen (`envIntensity`, material roughness).
- `spec.discs`: radius (6.5°), rim, sticker height, painted shadow. `spec.palette.lands`: colour per continent group.
- `spec.scissors`: blade size, `tilt`, `hover`, `roll` (turns the blades' flat face toward the camera), `scale`.
- `spec.keyMove`: the key's globe and sheet positions and intensities. `spec.ghost`: radius, position, facing, lighten,
  rim. `spec.caption`: plate geometry and `roll`.
- Planner `PLAN_DEFAULTS`: `cutLon`, `phiClamp`, `kEnd` (residual curl; more curl needs a closer camera to keep the
  sheet filling the frame), spin and turn, cut (snips, opening angle, gap, lift, edge width), open, unroll, stretch,
  ghost and outline times. Disc rows and spacing are set through `makeDiscs` (rows 0 and ±30 every 30°; rows ±60 every
  60°, about 29° of great circle).

## Known limitations (hit while building)

- The flat map cannot show both full polar rows and fill the 16:9 width. The southern balloons sit at the frame
  bottom, half behind the caption, in beat 4. The final hero frames north (all of Greenland), so the southern quarter of
  Africa is cropped below the frame.
- From 6.5 to 7.3 s the skin is a drum about two thirds of the frame wide. A sphere has to pass through a cylinder to
  unroll this way, and the camera dollies in to keep that moment large.
- With the slope clamp at ±75°, the poles beyond it are stretched linearly (×3.86), so Greenland's northern half and
  the Greenland outline's horizontal strokes are much thicker than on a true clipped Mercator.
- During the cut, the inside of the globe through the slit is a flat dark paper tone (a shade uniform, not real
  occlusion).
- The painted sticker shadows point one way (down-right) in texture space. On the turning globe they do not follow
  the light.
- The CPU rewrites 65 k vertices with analytic normals about 12 ms per frame during the morph, and skips the rewrite
  when the shape is unchanged.
- Fonts: the caption uses the system stack (Helvetica Neue). There is no other text.
