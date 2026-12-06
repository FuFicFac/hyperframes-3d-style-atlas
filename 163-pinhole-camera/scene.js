// scene.js — 163-pinhole-camera: "A tiny hole, a whole view". The optics plan (rays.js), beats, camera keys and SCORE
// live in scene.config.js; the room, diorama, box, rays and overlays come from the style. Every frame is a pure
// function of t: renderAt asks the plan for the state at t, renders the pinhole's view into the screen's target, then
// renders the frame.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/pinhole-camera/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 35, near: 0.005, far: 40 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const P = style.props;
stage.scene.add(P.room());
const dio = P.diorama();
stage.scene.add(dio);
const box = P.obscura();
stage.scene.add(box);
const pal = style.palette;
const rays = P.rayLines(PLAN.rays, { mastTop: pal.rayMast, keel: pal.rayKeel, sun: pal.raySun });
stage.scene.add(rays);
const loupe = P.loupe();
const caption = P.caption();

function renderAt(t) {
  const st = PLAN.stateAt(t);
  dio.userData.boat.userData.update(st.boat);
  box.userData.update(st);
  rays.userData.update(st);
  // the image: the scene seen from the pinhole (the box itself and the rays are not part of the view)
  if (st.image > 0) style.helpers.pinholePass(box, [box, rays]);
  loupe.userData.show(st);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
