// scene.js — 128-aurora: "Sky on fire, quietly". The plan (curtains, particles, cues, camera, sound) lives in
// scene.config.js; the tundra, curtains, diagram and caption come from the style. Every frame is a pure function of t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { clamp, smoothstep } from "./_atlas/kit/time.js";
import { createStyle } from "./_atlas/styles/aurora/style.js";
import { DURATION, CAMERA, SCORE, DUCK, CUES, CURTAINS, PARTICLES, RING_L, STAR, labelAt, inDiagram } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 60, near: 0.5, far: 6000 });
const style = createStyle(stage);
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const P = style.props;

const tundra = P.tundra();
stage.scene.add(tundra);
const sky = P.curtains(CURTAINS);
tundra.add(sky);
const skyMirror = P.curtains(CURTAINS);   // the ice's reflection (own meshes; uniforms set each frame)
skyMirror.scale.y = -1;
tundra.add(skyMirror);
const star = P.shootingStar(STAR);
tundra.add(star);
const diagram = P.diagram({ particles: PARTICLES, ringL: RING_L });
stage.scene.add(diagram);
const caption = P.caption();
const L = style.lights;

function renderAt(t) {
  rig.update(t);
  const dia = inDiagram(t);
  tundra.visible = !dia;
  diagram.visible = dia;
  // lights: moon + sky + aurora glow on the tundra; sunlight + fill in the diagram
  const glow = smoothstep(CUES.ignite.t0, CUES.ignite.t0 + CUES.ignite.dur, t);
  L.sky.intensity = dia ? 0 : 1.15 - 0.25 * glow;
  L.moon.intensity = dia ? 0 : 1.9 - 0.6 * glow;
  L.glow.intensity = dia ? 0 : 1.0 * glow;
  L.sunlight.intensity = dia ? 3.4 : 0;
  L.fill.intensity = dia ? 1.0 : 0;
  // tundra
  sky.userData.update(t, 1);
  skyMirror.userData.update(t, 0.75);
  tundra.userData.update(t, { glow, faint: 0.3 });
  star.userData.update(t);
  // diagram
  const fp = clamp((t - CUES.field.t0) / CUES.field.dur);
  diagram.userData.update(t, { field: fp * fp * (3 - 2 * fp), ring: smoothstep(CUES.ring.t0, CUES.ring.t0 + CUES.ring.dur, t), stream: 1, deflected: 1 - 0.6 * fp, fovNow: stage.camera.fov });
  caption.userData.show(labelAt(t));
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
