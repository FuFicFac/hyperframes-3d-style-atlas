// scene.js — 127-soap-film: "Colour from thickness". The plan (wand lift + tilt, thickness field, black front, pop,
// droplets, drips, ripples, inset), beats, camera keys and SCORE live in scene.config.js; the velvet, tray, liquid,
// wand, film, droplets, caption and inset come from the style. Every frame is a pure function of t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/soap-film/style.js";
import { DURATION, CAMERA, SCORE, DUCK, PLAN, labelAt } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 34, near: 0.05, far: 40 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const soap = style.props.soapFilm(PLAN);
const caption = style.props.caption();

function renderAt(t) {
  soap.update(t);
  caption.userData.show(labelAt(t)); // exactly one label (rolling between beats)
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
