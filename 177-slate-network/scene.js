// scene.js — 177-slate-network: "Everything routes through one". The plan (network-plan.js: coasts, countries,
// nodes, orthogonal routes, the choke check, the cut wave), beats, camera keys and SCORE live in scene.config.js; the
// slab, the glowing network, the outlines, labels, plate and caption come from the style. Every frame is a pure
// function of t: line heads are (t - t0) x speed, the cut wave radius is (t - wave) x speed, everything else is a
// closed-form envelope of t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { createStyle } from "./_atlas/styles/slate-network/style.js";
import {
  DURATION, CAMERA, SCORE, DUCK, PLAN, LABELS, DRAW,
  outlineDraw, labelWipe, dimAt, outlineDimAt, labelDimAt, boxIn, isleLevel, plateLevel, platePop,
} from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.5, far: 120 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const P = style.props;

P.slab(PLAN);
const net = P.network(PLAN);
const outl = P.outlines(PLAN);
const labels = outl.names.map((nm) => P.countryLabel(PLAN, nm));
const plate = P.islePlate();
const caption = P.caption();

function renderAt(t) {
  const dim = dimAt(t);
  const isle = isleLevel(t);
  net.update(t, {
    dim,
    boxIn: (n) => boxIn(n, t),
    isle: Math.min(1, Math.max(0, (t - DRAW.isle.tint[0]) / (DRAW.isle.tint[1] - DRAW.isle.tint[0]))),
    isleOut: t < DRAW.cut.at ? 0 : Math.max(0, 1 - isle),
  });
  const isleDraw = Math.min(1, Math.max(0, (t - DRAW.isle.draw[0]) / (DRAW.isle.draw[1] - DRAW.isle.draw[0])));
  outl.update({ draw: outlineDraw(t), level: outlineDimAt(t), isleDraw, isleLevel: isle });
  const w = labelWipe(t);
  const ld = labelDimAt(t);
  labels.forEach((lb, k) => lb.update(w[k][0], w[k][1], ld));
  plate.update(platePop(t), plateLevel(t));
  caption.show(LABELS, t);
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
