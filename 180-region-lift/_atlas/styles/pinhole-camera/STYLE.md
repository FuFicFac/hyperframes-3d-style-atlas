# Pinhole camera (`pinhole-camera`, #163)

**Look.** A matte black camera-obscura box (0.5 × 0.3 m screen, 0.32 m deep) with a brass pinhole plate stands on a warm
wooden table, facing a bright toy seaside: a blue sea strip with wave bands, a red sailboat with a white jib, two green
hills and a curved sky backdrop with a yellow sun and two clouds. One side wall lifts straight up (cutaway). Inside it is
dark; the back wall is a white, slightly translucent screen on which the seaside glows upside down and reversed. Thick
coloured rays (red from the mast top, cyan from the hull, yellow from the sun) run straight from the scene through the
hole to the screen, solid where seen and dashed where a wall or the screen hides them. Black caption plaque with a
brass edge, bottom centre.

Motion type: exact rays (every ray is scene point → pinhole → screen by similar triangles, S = H + (H − P) f / (P.z − H.z);
the image is the diorama rendered from the pinhole through the screen's exact frustum, checked against `project()` to
1e-9 at load, sampled rotated 180°, with the exact cos⁴ fall-off). The blur kernel is the geometric blur disc
d (D + f) / D using ONE reference distance D = 0.95 m for the whole image (not per-pixel depth); brightness scales exactly
with hole area, (d / 2 mm)². Diffraction is ignored. Art-directed: the hole size, image fade, cutaway wall and boat drift
are hand-keyed plans; the image is shown only from beat 3 (a real box would show it all the time); the hole glows from
outside (the lit screen seen through it) from the start; the screen's light from the room is ignored.

## Good for / avoid for
- Good for: optics and "how a camera works", inversion / mirroring, cause → effect along straight lines, trade-offs
  (sharp vs bright), anything where one small opening shapes everything behind it.
- Avoid for: topics needing text on the projected image (it reads upside down); night scenes (the box is the dark part).

## Files
- `spec.js` — palette, materials, lights, image knobs (`image.*`), hole glow, ray widths/dash, loupe, caption, sound.
- `style.js` — `createStyle(stage)`; props below; GLSL for the screen (disc blur + 180° sample + cos⁴) and the sky backdrop.
- `rays.js` — the planner (pure, Node-safe): `BOX`, `HOLE`, `D0`, `DREF`, `project(P)`, `screenUV`, `blurDiameter(d, D)`,
  `gainFor(d)`, `checkFrustum()`, `SCENE` (diorama layout), `boatPose(t)`, `boatPoints(pose)`,
  `createPlan({ hole, image, wall, rays, loupe })` → `{ stateAt(t), ray(r, t), events }`, `fingerprint(plan)`.

## Props
| prop | what | time hook |
|---|---|---|
| `room()` | oak table top + warm back wall | — |
| `diorama()` | sea + wave bands, two half-ellipsoid hills, sky arc (gradient shader), sun disc, clouds, boat | `userData.boat.userData.update(pose)` |
| `boat()` | extruded red hull, deck, mast, red mainsail, white jib, flag (group > yaw > roll) | `userData.update(pose)` |
| `obscura()` | floor/top/walls, lifting cutaway wall, brass plate + glowing hole + halo, screen (ShaderMaterial), half-float target, the pinhole camera | `userData.update(state)` |
| `rayLines(entries, colors)` | per ray: glow line + core line (hidden stretches dashed) + landing dot | `userData.update(state)` |
| `caption()` | fixed overlay plaque, rolling one-line swap | `userData.show({ a, b, u })` |
| `loupe()` | overlay brass gauge with the hole drawn to scale (21 px per mm) | `userData.show(state)` |
| `helpers.pinholePass(box, hide)` | renders the scene from the pinhole into the screen's target (box and rays hidden) | call before `stage.render` |

## Signature motion
- The image appearing in the dark on the back wall, upside down and reversed; the boat drifts one way outside and its
  image drifts the other way.
- The hole widens (2 → 6 mm: 9× brighter, blur disc 8 mm) then narrows (0.8 mm: 0.16×, sharp).
- Rays draw on from the named points, cross at the hole and land exactly on the matching image point.

## Sound palette
Warm pad (G2 root, open voicing); one pluck per ray as it starts (pitched by source), a click as it lands; clack +
whoosh when the wall lifts, a soft thud when it drops back; riser into a chime as the image appears (the wow); servo
glides as the hole opens and closes; soft whooshes on camera moves. Every cue comes from the plan's events.

## Tuning knobs
`BOX` (W, H, f), `D0`, `DREF`, `SCENE` layout and boat drift, `image.exposure/taps/back/outside/paper`, `hole.glow/halo`,
`rays.width/glowWidth/dash`, the plan keys in the scene (hole diameters, image fade, wall, ray timings).

## Limitations (met in the demo)
- One reference distance for the blur: near and far parts of the scene blur equally.
- The pinhole render hides the box itself and the rays; the main camera inside the box is "virtual" (it would block
  the light in reality).
- The screen's back face shows the same image (translucent screen) over a faint paper level; the room's light on the
  screen and inside the open box is not modelled, so the image stays saturated when the wall is lifted.
- With a 5:3 screen and the camera just behind the hole, the inside views need a 68–78° lens; the side walls show at
  the frame edges. The hero is a three-quarter from behind-left: the box fills about a third of the width; the left
  quarter of the frame is room wall and table.
- 48-tap disc blur per screen pixel: fine at 1080p, the main cost of the inside shots.
