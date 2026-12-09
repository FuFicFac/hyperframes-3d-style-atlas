// scene.js — 187-cutout-compare: "Cut it out, slide it over". The plan (compare-plan.js: the Greenland piece, the cut
// table, the slide on the sphere, the 14 slots, squares, scribbles, typing plans), the beats, the camera keys and the
// SCORE live in scene.config.js; the sheet, the pieces and the caption card come from the style. Every frame is a pure
// function of t: the scissors read the cut table, the piece reads the slide plan (re-projected from its true shape),
// the copies and squares their land times, the card its typing plan.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/cutout-compare/style.js";
import * as C from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 28, near: 2, far: 1200 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, C.CAMERA, { drift: style.camera.drift });
const P = style.props;

P.desk();
const sheet = P.sheet({ piece: C.PIECE, outline: C.OUTLINE });
P.engraving(C.NAMES, C.ROSE);
const cutLine = P.cutLine(C.CUT);
const piece = P.piece(C.PIECE);
const copies = P.copies(C.COPIES.items);
const scissors = P.scissors();
const pen = P.pen(C.STROKES);
const strips = P.strips(C.STRIPS);
const squares = P.squares(C.SQUARES);
const caption = P.caption(C.CAPTIONS);

function renderAt(t) {
  const pc = C.pieceAt(t);
  sheet.setHole(pc.visible);
  piece.set(pc);
  cutLine.update(C.CUT.progress(t), t >= C.CUT.t0 && t < 6.0);
  scissors.set(C.scissorsAt(t));
  copies.update(t);
  pen.update(t);
  strips.update(t, C.stripGrow);
  squares.update(t);
  caption.show(t);
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: C.DURATION, score: C.SCORE, duck: C.DUCK });
