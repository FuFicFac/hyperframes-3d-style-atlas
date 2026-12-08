// scene.js — 166-flight-arcs: "The short way is curved". The plan (arcs-plan.js: cities, routes, network, camera),
// beats and SCORE live in scene.config.js; the globe, arcs, planes, studs, flat-map lines, light rig and caption come
// from the style. Every frame is a pure function of t: each arc shows its growth at t, each plane its closed-form
// position, the camera is read from the keyed track and the lights are re-aimed from it.
import { createStage } from "./_atlas/kit/core.js";
import { createStyle } from "./_atlas/styles/flight-arcs/style.js";
import { DURATION, SCORE, DUCK, PLAN, LABELS, BEATS, cameraAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.02, far: 30 });
const style = createStyle(stage);
const P = style.props;
const B = Object.fromEntries(BEATS.map((b) => [b.id, b]));

P.globe();
const arcs = P.arcs(PLAN);
const planes = P.planes(PLAN);
const studs = P.studs(PLAN);
const flat = [P.flatLine("NYC", "LON"), P.flatLine("NYC", "PEK")];
const rig = P.lightRig();
const caption = P.caption();

// the dashed flat-map lines draw with their hero arcs and step back once the network blooms
const FLAT = [
  { on: PLAN.hero[0].start, dur: 1.2 },
  { on: PLAN.hero[1].start, dur: 1.3 },
];
const smooth = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };

// focus over the pole: the first route (New York-London) steps back to a muted tone while the second one is the story
const quietFirst = (t) => 0.8 * smooth(B.pole.t + 0.3, B.pole.t + 1.0, t) * (1 - smooth(B.every.t + 0.2, B.every.t + 0.8, t));
const dimOf = (i, t) => (i === 0 ? quietFirst(t) : 0);

function renderAt(t) {
  arcs.update(t, dimOf);
  planes.update(t);
  studs.update(t);
  const fadeOut = 1 - smooth(B.every.t + 0.2, B.every.t + 0.9, t);
  flat.forEach((l, i) => {
    const p = t < FLAT[i].on ? 0 : Math.min(1, (t - FLAT[i].on) / FLAT[i].dur);
    l.userData.setProgress(p);
    l.userData.setLevel(fadeOut * (i === 0 ? 1 - 0.75 * quietFirst(t) : 1));
  });
  caption.show(LABELS, t);
  const cam = cameraAt(t);
  const c = stage.camera;
  c.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
  c.up.set(cam.up[0], cam.up[1], cam.up[2]);
  c.lookAt(cam.target[0], cam.target[1], cam.target[2]);
  if (c.fov !== cam.fov) { c.fov = cam.fov; c.updateProjectionMatrix(); }
  c.updateMatrixWorld(true);
  rig.update(cam);
  // over the pole the hero arc's soft shadow would draw a second, curved line beside the straight route: fade it
  if (style.lights.key) style.lights.key.shadow.intensity = (style.spec.shadowLevel ?? 1) * (1 - 0.75 * smooth(B.pole.t + 1.0, B.pole.t + 1.7, t) * (1 - smooth(B.every.t + 0.3, B.every.t + 1.0, t)));
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
