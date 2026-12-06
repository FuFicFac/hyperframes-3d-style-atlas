// scene.config.js — 160-vinyl-groove: "Sound, cut into a spiral" (style "vinyl-groove").
// Plain data + the style's pure planner (groove.js). No THREE, no window: imported by scene.js (browser) and by
// render-sfx / export-spec (Node). The SAME plan gives picture and sound: the arm swing, the needle drop, the crackle,
// and a plucked note each time the needle passes a beat-pulse peak in the groove (louder where the groove is loud).
import { STYLE_SPEC as S } from "./_atlas/styles/vinyl-groove/spec.js";
import * as GR from "./_atlas/styles/vinyl-groove/groove.js";
import { scoreFromEvents } from "./_atlas/kit/schedule.js";

export const ID = "160-vinyl-groove";
export const STYLE = "vinyl-groove";
export const DURATION = 15; // keep equal to data-duration in index.html
export const FPS = 30;

// ---------------------------------------------------------------- beats (storyboard 160: times + labels verbatim)
export const BEATS = [
  { id: "spiral", t: 0, dur: 3, label: "One groove, edge to middle" },
  { id: "close", t: 3, dur: 3, label: "Up close, the groove bends" },
  { id: "sound", t: 6, dur: 3, label: "The bends are the sound" },
  { id: "needle", t: 9, dur: 3, label: "A needle rides every bend" },
  { id: "loud", t: 12, dur: 3, label: "Loud is wide, quiet thin" },
];
for (const b of BEATS) if (b.label.length > 26) throw new Error(`160: label too long: ${b.label}`);
// exactly one label at all times: at a beat change the old label rolls up out of the fixed plate while the new one
// rolls in from below (a quick expo crossing), fully in by b.t + LAG.
const ROLL = S.caption.roll, LAG = 0.05;
export const labelAt = (t) => {
  let i = 0;
  while (i + 1 < BEATS.length && t >= BEATS[i + 1].t - ROLL + LAG) i++;
  const b = BEATS[i];
  if (i > 0 && t < b.t + LAG) {
    const u = (t - (b.t - ROLL + LAG)) / ROLL;
    return { a: BEATS[i - 1].label, b: b.label, u: Math.min(1, Math.max(0, u)) };
  }
  return { a: b.label, b: null, u: 0 };
};

// ---------------------------------------------------------------- the story's timing (all from the plan)
export const CUE = {
  shimmer: [0.25, 2.75],         // a warm light runs the spiral from the edge to the middle
  glowIn: [6.0, 6.3],            // the centre line lights up in the groove
  lift: [6.3, 7.05],             // ... rises out of it
  turn: [6.6, 7.5],             // ... turns upright and straightens: a waveform
  traceOut: [9.4, 9.9],         // fades as the camera finds the stylus
};

// ---------------------------------------------------------------- camera
const fov = S.camera.fov;
const r5 = (v) => Math.round(v * 1e5) / 1e5;
/** a key looking at `target` from distance d, azimuth az (0 = from +z, toward +x positive), elevation el */
const orbit = (target, d, az, el, extra = {}) => ({
  pos: [target[0] + d * Math.sin(az) * Math.cos(el), target[1] + d * Math.sin(el), target[2] + d * Math.cos(az) * Math.cos(el)].map(r5),
  target: target.map(r5), fov, ...extra,
});
const N3 = GR.needleAt(3.0);
const psiN = N3.psi;                         // needle's world angle
const at = (a, r, y = GR.G.y0) => [r * Math.cos(a), y, -r * Math.sin(a)];
const rN = GR.rMean(GR.phiNeedle(6));
const outward = (a) => Math.atan2(Math.cos(a), -Math.sin(a)); // azimuth (from +z toward +x) of the radial direction at world angle a
const aMac = psiN - 0.36;                    // macro spot: a little downstream of the needle (clear of the cartridge)
// the stretch of groove that lifts out: the one under the macro lens as the lift begins (world angle aMac at CUE.lift[0])
export const TRACE = { phiC: aMac + GR.discAngle(CUE.lift[0]), half: 0.115, aLay: aMac }; // upright layout centred under the lens
const S1 = orbit([0.12, 0.0, 0.62], 3.75, 0.3, 0.95);
const S1b = orbit([0.15, 0.0, 0.72], 3.45, 0.26, 0.92);
const S2 = orbit(at(aMac, rN), 0.29, outward(aMac) + 0.12, 0.86);
const S2b = orbit(at(aMac + 0.01, rN), 0.27, outward(aMac) + 0.1, 0.82);
const S3 = orbit(at(aMac, rN, GR.G.y0 + 0.055), 0.42, outward(aMac) + 0.06, 0.5);
const S4 = orbit([0.38, 0.16, 1.52], 1.0, 0.35, 0.47);
// bridge out of the macro: pull back and pan so the floating waveform AND the stylus share the frame at 9.0
const tipW = [N3.tip[0], GR.G.y0, N3.tip[2]];
const macW = at(aMac, rN, GR.G.y0 + 0.04);
const midW = [(tipW[0] + macW[0]) / 2, GR.G.y0 + 0.03, (tipW[2] + macW[2]) / 2];
const S3w = orbit(midW, 0.95, outward(psiN - 0.18) + 0.05, 0.55);
const S5 = orbit([0.05, 0.0, 1.05], 2.8, 0.12, 0.84);
export const SHOTS = { S1, S1b, S2, S2b, S3, S3w, S4, S5 };


export const CAMERA = [
  { t: 0, ...S1 },
  { t: 2.2, ...S1b, ease: "inOutSine" },
  { t: 4.0, ...S2, ease: "inOutCubic" },
  { t: 5.9, ...S2b, ease: "inOutSine" },
  { t: 6.9, ...S3, ease: "inOutSine" },
  { t: 8.1, ...S3 },
  { t: 9.0, ...S3w, ease: "inOutSine" },
  { t: 10.3, ...S4, ease: "inOutCubic" },
  { t: 11.9, ...S4 },
  { t: 13.4, ...S5, ease: "inOutCubic" },
  { t: DURATION, ...S5 },
];

export const OBJECTS = [];

// ---------------------------------------------------------------- the plan's events -> SCORE
export const EVENTS = GR.planEvents({
  duration: DURATION,
  extra: [
    { t: 2.25, kind: "dive", dur: 1.7 },
    { t: CUE.glowIn[0], kind: "glow" },
    { t: CUE.lift[0], kind: "lift", dur: CUE.turn[1] - CUE.lift[0] },
    { t: CUE.turn[1] - 0.1, kind: "settle" },
    { t: 9.0, kind: "move", dur: 1.2 },
    { t: 11.95, kind: "move", dur: 1.4 },
  ],
});
export const PLAN_HASH = "a34b334a"; // recorded from Node; the page throws on a mismatch
export const PLAN_HASH_NOW = GR.fingerprint(EVENTS);
if (typeof globalThis.window !== "undefined") globalThis.window.__vinylHash = PLAN_HASH_NOW;
if (PLAN_HASH !== "RECORD" && PLAN_HASH_NOW !== PLAN_HASH) {
  throw new Error(`160-vinyl-groove: plan hash ${PLAN_HASH_NOW} != recorded ${PLAN_HASH} (${typeof globalThis.window !== "undefined" ? "browser" : "node"})`);
}

const SND = S.sound;
const SCALE = [0, 3, 5, 7, 10, 12, 15]; // minor pentatonic-ish steps over A
const VOICES = {
  swing: (e) => [{ type: "whir", dur: e.dur, hz: 140, hz2: 190, gain: 0.12 }],
  drop: () => [
    { type: "thud", dur: 0.3, pitch: 1.4, gain: SND.drop.gain * 0.55 },
    { type: "click", dur: 0.03, pitch: 0.7, gain: SND.drop.gain * 0.5 },
  ],
  crackle: (e) => [{ type: "tick", dur: 0.012, pitch: e.p, gain: SND.crackle.gain * e.g }],
  note: (e) => [{ type: "pluck", dur: 1.1, hz: 220 * Math.pow(2, SCALE[e.m % SCALE.length] / 12), decay: 0.9, bright: 0.55, gain: SND.note.gain * (0.25 + 0.75 * e.level) }],
  dive: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.7, q: 1.0, gain: 0.22 }],
  glow: () => [{ type: "chime", dur: 1.2, pitch: 1.2, notes: 3, gain: 0.2 }],
  lift: (e) => [{ type: "riser", dur: e.dur, pitch: 0.9, gain: 0.16 }],
  settle: () => [{ type: "sparkle", dur: 1.4, pitch: 1.1, notes: 5, gain: 0.24 }],
  move: (e) => [{ type: "whoosh", dir: "in", dur: e.dur, pitch: 0.6, q: 0.9, gain: 0.14 }],
};
export const SCORE = [
  { t: 0, type: "pad", dur: DURATION, gain: SND.bed.gain, root: SND.bed.root, chord: SND.bed.chord, brightness: SND.bed.brightness, attack: SND.bed.attack, release: SND.bed.release, seed: 7 },
  ...scoreFromEvents(EVENTS, VOICES, { seedBase: 160 }),
];
export const DUCK = [];
export const NOTES = {
  mechanism: "groove.js: the groove centre line r(phi) = rOut - pitch*phi/2pi + Amax*env*carrier(S(phi)); the disc turns by a closed-form angle; the stylus tip is the centre line at the angle under the needle (arm circle crossing, 6-step fixed point per t).",
  planHash: PLAN_HASH_NOW,
  notes: EVENTS.filter((e) => e.kind === "note").map((e) => `${e.t.toFixed(2)}s@${e.level}`).join(" "),
};
