# Bauhaus (`bauhaus`)

Circle, square, triangle as real solids. A pale warm-grey studio table (a deep slab, top at y = 0) stands against a
pale wall. On it: big primitives in matte primary paint, slightly bevelled so a lit edge reads. There is a red cube, a
blue sphere sitting on a flat blue disc, and a yellow equilateral triangular prism. Two black square bars and a white
quarter-ring complete the set. A hard, almost frontal key light sits about 8° left of the camera axis and about 9° below
the table plane, like a low studio lamp. It throws crisp shadows up and to the right onto the wall, so the wall carries
a second, flat copy of the composition: a dark square, circle and triangle. The table itself casts no shadow (see Known
limitations), so the lower wall stays bright and the solids' bases stay clean. A soft top light from the upper right
models the top and side faces and leaves soft contact shadows on the table. Neutral tone mapping keeps the primaries as designed; a slight clear-coat sheen is the only surface
texture. Captions are lower case in a geometric sans (Futura Bold, system stack) on an off-white plate under one thick
black rule, with three small forms (red square, yellow triangle, blue circle) at the left.

Demo: `192-bauhaus`, "Circle, square, triangle" (15 s, 5 beats; labels are shown in lower case, as the storyboard's
look asks):
1. 0.0 Three shapes, three hues. The storyboard label "Three shapes, three colours" is 27 characters, over the
   26-character limit; the orchestrator's review chose this 24-character wording (the only change). The cube slides in
   from the left, the sphere from the back and the prism from the right.
2. 3.0 Flat on: square, circle. The solids turn to face front. The camera swings front-on and dolly-zooms from a 22° to
   a 4° field of view, backing off to about 28 m to keep the frame height. The solids flatten into a poster: square,
   circle, triangle, with their matching shadows above them on the wall.
3. 6.0 Turn them: they are solid. The reverse zoom and an orbit of about 40° show their depth; two black bars slide in,
   one behind the row and one in front of it, and the camera closes in on the row.
4. 9.0 Balance without symmetry. The cube slides toward the sphere and the prism is lifted, carried and set on it. The
   front bar stands up into a post and slides back beside where the ring will be. The quarter-ring drops and rocks to
   rest. The long bar rises behind, then slides forward: its underside rests on the sphere, its top on the prism's
   slope, its foot in the ring's bowl.
5. 12.0 Circle, square, triangle. The hero, low and close: the solids fill the frame (cube and prism left, the sphere
   held under the diagonal, the ring and the post right) and their shadow composition rises behind them on the wall,
   with a slow push.

Wow: beat 2 (flat from 4.3 to 5.25 s). The camera's field of view collapses while it backs away, and the solids read
as a flat poster with their flat shadow twins.

Motion type: exact plan, art-directed timing. One keyframe table gives every piece's position and Euler rotation, with
closed-form eases. The prism's lift-carry-place path is three overlapped eased phases. The final stack is solved, not
placed by eye. The long bar keeps a fixed 24° lean and its underside is tangent to the sphere. Its top ends exactly where
that underside meets the prism's sloped face (asserted to fall on the face), and its foot rests on the quarter-ring's
inner arc, 25° left of the bowl's bottom: the ring is placed to suit, and the foot's upper corner is asserted to sit in
the hollow. The ring rocks
as a closed-form damped cosine, faded to exactly zero before the bar's foot lands in it. Its centre moves by `-r·phi`,
which is the kinematics of rolling without slipping; the amplitude, decay and period are art-directed, not simulated. The camera is a closed-form function of t: shots are
fitted with `kit/framing.fitShot`, then interpolated in azimuth, elevation, target, frame height and log tan(fov/2).
That interpolation is what makes the dolly zoom keep the frame height. Nothing is simulated or stepped.

## Planner (`form-plan.js`, Node-safe; `style.plan` / `style.motion`)

- `solveComposition(spec.form)`: the solved stack: the cube; the sphere a clear gap to its right; the prism on the cube,
  shifted left; the bar's lean, length, top contact and foot; the ring placed under the foot; the post just right of the
  ring. It throws if the bar would miss the prism's face, cut the cube's corner or cut the ring, or if pieces crowd.
- `createPlan({ spec, T, shots })` returns `{ G, L, poseAt(id, t), visibleAt(id, t), camAt(t), worldPoints,
  shadowPoints, events, shots, fingerprint }`.
  - `T` is the timing table: entrances, turns, the flat moment, bar slides, stack steps, carry lift, the ring drop and
    rocking constants, the chord and hero cues.
  - Sampled asserts: the carried prism clears the sphere; the bar rises in a lane behind the solids and only after the
    stack is in place; the post moves in a lane in front of them; the rocking ring never reaches the post or the disc
    and is still before the bar arrives.
  - `shots`: `{ t, az, el, fov, subject, fill, window, align, e, push, pivotZ }`. `pivotZ` slides the target along the
    view axis (same picture) so the later orbit turns about the row, not about the wall.
- `shadowOnWall(p, L)` projects any point along the key direction onto the wall. The demo uses it to frame the shadow
  composition.
- `frameCheck(plan, regions, opts)` replays the closed-form camera every frame (the kit's `framingReport` replays rig
  keys only). Each piece and each shadow must stay in frame, off the caption and off the badge corner. The demo's
  build throws if a region fails.
- `fingerprint()` is recorded in the demo (`PLAN_HASH`) and checked in both Node (sound) and the page (picture).

## Props (`style.props`)

| prop | what |
|---|---|
| `studio()` | wall plane (receives shadows) + table slab (rounded box, casts and receives) |
| `solids(plan)` | cube, sphere + disc group, prism, long bar (origin at its foot edge, so a z rotation pivots it), post (origin at its right end, stands up with z = -90°), quarter-ring (origin at the arc centre). `userData.update(t)` sets visibility and pose from the plan |
| `caption()` | overlay plate, fixed bottom-left. Lower case, one thick black rule, three small forms. Labels roll up between beats |
| `prismGeometry(a, L, bevel)` / `ringGeometry(ro, ri, d, bevel)` | the bevelled extrusions |
| `helpers.applyCamera(cam)` | sets `stage.camera` from a `plan.camAt(t)` sample |

## Sound palette

- A low, warm pad bed (C, G, C, E).
- Each shape has one pitch: cube G4, sphere C5, prism E5. When a shape lands it gets a dry woodblock tock (marimba
  voice, short decay, an octave up) plus a bell (kit chime) at its pitch.
- Soft ticks sound as the solids turn front-on. A quiet three-bell triad marks the flat moment.
- Low paper slides and clacks accompany the black bars, and a clack as the post stands up. A whoosh plays under the
  prism's carry, and a tock plus bell as each piece settles into the stack.
- The rocking ring gives quieter knocks. The three-note bell chord (plus a marimba triad) sounds when the stack is
  complete, and a plucked C-major spread opens the hero.
- Every cue comes from `plan.events`. Measured, not listened to.

## Tuning knobs (spec.js)

- `form`: sizes (cube, sphere, disc, prism, bars, post, ring), the bar's lean, the ring's foot angle, the sphere's gap,
  the prism's shift, the bar lanes, row positions, table and wall.
- `lights.key`: the direction sets the shadow offset on the wall (in metres, `depth · L.xy / L.z`) and the size of the
  sweep on the cube and prism shadows. Keep it within about 10° of the view axis.
- `lights.top`: the brightness of the tops and table.
- `caption`: position, size, rule, font, lower case. `sound`: bed, pitches, hit gains and the `hits` master factor.
- In the demo: the `TIMES` table and the `SHOTS` list.

## Good for / avoid for

- Good for: "same thing, two views" ideas (projection, dimensionality, models and their shadows); design and typography
  explainers; composition and balance; primary-colour title cards; anything about simple parts combining into a whole.
- Avoid for: organic or soft subjects, dark moods, dense data, photoreal products, scenes that need warm top-down
  daylight (the key here sits below the table plane).

## Differs from

- `constructivist-poster`: flat cards on a poster board, diagonal force and slogans. Here they are free solids on a
  table under a moving camera, with a projection reveal.
- `toy-brick`: glossy studded parts snapping on a grid. Here there is no grid and no studs: big matte primitives
  balanced by geometry.
- `isometric-pastel`: an unlit three-tone isometric camera that never rotates. Here there is real light and shadow,
  and the camera's own projection changes (dolly zoom).
- `impossible-geometry`: an orthographic illusion from one magic view. Here nothing is hidden: the flat view is just
  the honest front view of solids.

## Known limitations

- The key sits below the table plane (so the wall shadows climb ABOVE the solids in the front-on view), so the table
  top gets no key light. The table is set not to cast shadows: physically its shadow would paint a grey band across the
  lower wall and darken the solids' bases (the first version did). This is a deliberate cheat, like flagging the lamp
  off the table.
- In beat 3 the front bar lying on the table throws a short shadow up the fronts of the solids until it stands up.
- The wall shadows are real shadow-map shadows of the solids. With the key about 8° off the axis, the cube's and
  prism's shadows carry a small sweep: a chamfered corner on the square and a nick at the triangle's apex. In the hero's
  oblique view the cube-plus-prism shadow reads as a house shape more than as a separate square and triangle.
- The post and the sphere are sculpture logic, not statics: a free-standing 8.5 cm post and a ball pinned under a
  leaning bar would need fixings in real life.
- In the flat moment the sphere still shows a frontal-light gradient, so it reads as a ball more than as a flat disc;
  the square and triangle flatten best.
- The "orthographic" moment is a 4° perspective camera from about 28 m, not a true orthographic projection: a thin side
  face still shows on the off-centre cube and prism.
- The camera is driven directly from the plan (`plan.camAt`), not through the kit rig, so the kit's `framingReport` does
  not apply; `frameCheck` replaces it.
- Never watched in motion by the author; audio measured, not heard.
