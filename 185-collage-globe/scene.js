// scene.js — 185-collage-globe: "Five lines round the world". The plan (globe-plan.js: spin, bands, flags, squares,
// strokes) with the beats, camera keys and SCORE lives in scene.config.js; the desk, the paper globe, the stand and the
// collage pieces come from the style. Every frame is a pure function of t: the ball reads GLOBE.spinAt(t), the bands
// their reveal, the flags and squares their land times, the pen its stroke times, the card its typing plan.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/collage-globe/style.js";
import * as C from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 28, near: 0.5, far: 120 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, C.CAMERA, { drift: style.camera.drift });
const P = style.props;

P.desk();
const globe = P.globe();
P.stand(globe);
P.sheet({ centre: C.SHEET.centre, yaw: C.SHEET.yaw });
const bands = P.bands(C.BANDS);
bands.attach(globe.spin);
const flags = P.flags(C.FLAGS);
flags.attach(globe.spin);
const pen = P.pen(C.STROKES);
pen.attach(globe.spin);
const squares = P.squares(C.SQUARES, C.DESK_FRAME);
const caption = P.caption(C.CAPTIONS);

function renderAt(t) {
  globe.update(t, C.GLOBE.spinAt(t));
  bands.update(t, C.bandDim);
  flags.update(t);
  pen.update(t);
  squares.update(t);
  caption.show(t);
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: C.DURATION, score: C.SCORE, duck: C.DUCK });
