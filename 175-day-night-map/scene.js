// scene.js — 175-day-night-map: "Chasing the sun". The plan (sun-plan.js: sun, cities, route, plane, camera), beats
// and SCORE live in scene.config.js; the slab, print, city lights, trail, markers, plane, light rig and caption come
// from the style. Every frame is a pure function of t: the print's shader gets the sub-solar longitude at t, each city
// bead its level from its own sun elevation at t, the plane its closed-form pose, the camera its keyed shot.
import { createStage } from "./_atlas/kit/core.js";
import { createStyle } from "./_atlas/styles/day-night-map/style.js";
import { DURATION, SCORE, DUCK, PLAN, LABELS, MARKERS, cameraAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.05, far: 60 });
const style = createStyle(stage);
const P = style.props;

P.slab();
const print = P.print(PLAN);
const cityLights = P.cityLights(PLAN, print);
const trail = P.trail(PLAN, print);
const markers = P.markers(PLAN, print);
const plane = P.plane(PLAN, print);
const lightRig = P.lightRig();
const caption = P.caption(LABELS);

function renderAt(t) {
  print.update(t);
  cityLights.update(t);
  trail.update(t);
  markers.update(t, MARKERS.from, MARKERS.to);
  const cam = cameraAt(t);
  plane.update(t, cam);
  caption.show(t);
  const c = stage.camera;
  c.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
  c.up.set(0, 1, 0);
  c.lookAt(cam.target[0], cam.target[1], cam.target[2]);
  if (c.fov !== cam.fov) { c.fov = cam.fov; c.updateProjectionMatrix(); }
  c.updateMatrixWorld(true);
  lightRig.update(cam);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
