// scene.js — 186-paper-tear: "What the old chart hides". The plan (tear-plan.js: the invented port and its coast field,
// three tear lines, the strips' fold schedules, wake / draw / light times, cut-out squares, typing plans), the beats,
// the camera keys and the SCORE live in scene.config.js; the slab, the glowing routes, the paper bands and the caption
// card come from the style. Every frame is a pure function of t: the folds, lift-offs and pen head read their curves,
// the glow layers and the slab read one time uniform, the squares their land times, the card its typing plan.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/paper-tear/style.js";
import * as C from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 28, near: 2, far: 900 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, C.CAMERA, { drift: style.camera.drift });
const P = style.props;

P.slab(C.FIELD, { outside: C.OUTSIDE });
P.glow(C.ROUTES, style.spec.glow.line, { name: "routes" });
P.nodes(C.NODES);
const labels = P.underLabels(C.ULABELS);
const paper = P.paper({ field: C.FIELD, lines: C.LINES, samples: C.SAMPLES, bands: C.BANDS, strips: C.STRIPS, print: C.PRINT, penHead: C.PEN });
const squares = P.squares(C.SQUARES);
const caption = P.caption(C.CAPTIONS);

function renderAt(t) {
  style.setTime(t);
  paper.update(t);
  labels.update(t);
  squares.update(t);
  caption.show(t);
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: C.DURATION, score: C.SCORE, duck: C.DUCK });
