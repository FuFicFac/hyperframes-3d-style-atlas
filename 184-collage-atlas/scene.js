// scene.js — 184-collage-atlas: "Five ships, one came home". The plan (voyage-plan.js: route, lead ship, ship-count
// table, cut-out squares, scribbles, typing plans), the beats, the camera keys and the SCORE live in scene.config.js; the
// sheet, the pieces and the caption card come from the style. Every frame is a pure function of t: the route and the
// ships read LEAD(t) and the fleet table, the pieces their own land/drop times, the card its typing plan.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/collage-atlas/style.js";
import * as C from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 28, near: 2, far: 900 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, C.CAMERA, { drift: style.camera.drift });
const P = style.props;

P.desk();
const sheet = P.sheet({ regions: C.REGIONS });
P.engraving(C.NAMES, C.ROSE);
const route = P.route(C.ROUTE);
const pen = P.pen(C.STROKES);
const fleet = P.fleet(5);
const strips = P.strips(C.STRIPS);
const squares = P.squares(C.SQUARES);
const caption = P.caption(C.CAPTIONS);

function renderAt(t) {
  const [spain, phil] = C.fillAt(t);
  sheet.setFill(spain, phil);
  route.update(C.LEAD(t));
  pen.update(t);
  fleet.update(t, C.shipStates(t), C.shipSize(t));
  strips.update(t, C.stripGrow);
  squares.update(t);
  caption.show(t);
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: C.DURATION, score: C.SCORE, duck: C.DUCK });
