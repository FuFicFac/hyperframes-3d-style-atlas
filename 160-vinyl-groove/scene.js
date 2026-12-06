// scene.js — 160-vinyl-groove: "Sound, cut into a spiral". The plan (groove.js via scene.config.js) says where the
// record has turned, where the needle is and what the groove holds at every t; this file only reads it.
// Every frame is a pure function of t.
import { createStage } from "./_atlas/kit/core.js";
import { createCameraRig } from "./_atlas/kit/camera.js";
import { clamp, ease } from "./_atlas/kit/time.js";
import { createStyle } from "./_atlas/styles/vinyl-groove/style.js";
import * as GR from "./_atlas/styles/vinyl-groove/groove.js";
import { DURATION, CAMERA, SCORE, DUCK, labelAt, CUE, TRACE } from "./scene.config.js";

const stage = createStage({ canvas: "#stage", fov: 30, near: 0.006, far: 40 });
const style = createStyle(stage);
const S = style.spec;
const rig = createCameraRig(stage.camera, CAMERA, { drift: style.camera.drift });
const deck = style.props.deck();
stage.scene.add(deck);
const record = style.props.record();
stage.scene.add(record);
const arm = style.props.tonearm();
stage.scene.add(arm);
const scope = style.props.scopeStrip();
stage.scene.add(scope);
const trace = style.props.liftTrace();
stage.scene.add(trace);
const caption = style.props.caption();

const G = GR.G;
const win = (t, a, b, e = "inOutSine") => ease[e](clamp((t - a) / (b - a)));

// scope strip samples
const NS = S.scope.samples, vals = new Float64Array(NS);
const S_CONTACT = GR.sNeedle(GR.T_CONTACT);
// lifted trace: fixed arc-length samples
const NT = S.trace.samples;
const PHI_T = Array.from({ length: NT }, (_, i) => TRACE.phiC - TRACE.half + (2 * TRACE.half * i) / (NT - 1));
const S_T = PHI_T.map(GR.arcS);
const W_T = PHI_T.map(GR.waveAt);
const sC = GR.arcS(TRACE.phiC);
const tPts = Array.from({ length: NT }, () => [0, 0, 0]);
// the trace's upright layout: centred under the macro lens
const layA = TRACE.aLay;
const layC = [GR.rMean(TRACE.phiC) * Math.cos(layA), G.y0 + S.trace.lift, -GR.rMean(TRACE.phiC) * Math.sin(layA)];
const layT = [-Math.sin(layA), 0, -Math.cos(layA)]; // direction of increasing phi at layA (world)

function renderAt(t) {
  const N = GR.needleAt(t);
  const angle = GR.discAngle(t);
  // beat 1: a warm light runs the spiral from the edge to the middle
  const sh = win(t, CUE.shimmer[0], CUE.shimmer[1], "inOutSine");
  const shOn = clamp((t - CUE.shimmer[0]) / 0.2) * (1 - clamp((t - CUE.shimmer[1] + 0.1) / 0.3));
  // beat 3: the centre line glows in the groove, then lifts out
  const glowIn = clamp((t - CUE.glowIn[0]) / (CUE.glowIn[1] - CUE.glowIn[0]));
  const u1 = win(t, CUE.lift[0], CUE.lift[1], "inOutCubic");
  const u2 = win(t, CUE.turn[0], CUE.turn[1], "inOutCubic");
  const out = 1 - clamp((t - CUE.traceOut[0]) / (CUE.traceOut[1] - CUE.traceOut[0]));
  const grooveGlow = glowIn * (1 - u1) ;
  const armShadow = arm.userData.update(N);
  record.userData.update({
    angle,
    shimmer: shOn > 0 ? { phi: -0.5 + sh * (GR.PHI_END + 1.0), on: shOn } : null,
    glow: grooveGlow > 0 ? { phi0: PHI_T[0], phi1: PHI_T[NT - 1], level: grooveGlow } : null,
    arm: armShadow,
  });
  deck.userData.platter.rotation.y = -angle;
  deck.userData.dots.rotation.y = -angle;

  // the lifted trace
  const tl = glowIn * out;
  trace.userData.level(tl);
  if (tl > 0) {
    const ang = u2 * Math.PI / 2, ca = Math.cos(ang), sa = Math.sin(ang);
    const exag = 1 + (S.trace.exag - 1) * u2;
    for (let i = 0; i < NT; i++) {
      const a = PHI_T[i] - angle, rm = GR.rMean(PHI_T[i]);
      const er = [Math.cos(a), 0, -Math.sin(a)];
      const base = [rm * er[0], G.y0 - G.D * 0.7, rm * er[2]];
      const x = S_T[i] - sC;
      const straight = [layC[0] + layT[0] * x, layC[1], layC[2] + layT[2] * x];
      const lift = S.trace.lift * u1;
      const m = G.Amax * W_T[i] * exag;
      const bx = base[0] + (straight[0] - base[0]) * u2, bz = base[2] + (straight[2] - base[2]) * u2;
      const by = base[1] + lift + (straight[1] - (base[1] + S.trace.lift)) * u2;
      // lateral swing turns from "across the groove" (radial) to "up"
      const ex = er[0] * ca, ez = er[2] * ca;
      tPts[i][0] = bx + ex * m; tPts[i][1] = by + sa * m; tPts[i][2] = bz + ez * m;
    }
    trace.userData.set(tPts);
  }

  // the scope strip draws what the needle has passed (newest at the head)
  const live = N.playing;
  for (let i = 0; i < NS; i++) {
    const s = N.s - S.scope.window * (1 - i / (NS - 1));
    vals[i] = live && s >= S_CONTACT ? GR.waveAtS(s) : 0;
  }
  scope.userData.update(vals, live ? 0.55 + 0.6 * N.env : 0.35, live);

  caption.userData.show(labelAt(t));
  rig.update(t);
  stage.render(t);
}

stage.mount(renderAt, { duration: DURATION, score: SCORE, duck: DUCK });
