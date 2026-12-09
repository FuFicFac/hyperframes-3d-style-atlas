// scene.js — 196-pop-halftone: "Dots make the picture". The art, the film schedule, beats, camera keys and SCORE live
// in scene.config.js; the light table, the four films (multiply-blended dot screens and the black outline film) and
// the caption come from the style. Every frame is a pure function of t: renderAt asks the plan for the state at t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/pop-halftone/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, ART, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.02, far: 12 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
stage.scene.add(style.props.lightTable());
const films = style.props.films(PLAN, ART);
stage.scene.add(films);
const caption = style.props.caption();

function renderAt(t) {
  films.userData.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.camera.position.y += PLAN.shakeAt(t); // the kick when the black film lands (assigned from t, never accumulated)
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
