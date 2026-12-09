// styles/oscilloscope/style.js — "Oscilloscope" (style contract, kit-api §3).
//
// One beam, no raster: the round screen is a disc whose fragment shader re-draws the afterglow from the plan's state
// at t (xy.js) — the last Δ radians of the Lissajous curve as `samples` segments, each pixel taking the brightest
// faded gaussian of its distance to them, plus a head glow. The two strip windows draw the source waves with the same
// curve function. Knobs are knurled lathe-free cylinders (vertex-displaced ridges) with an indicator line; the panel
// lettering and knob scales are one CPU canvas baked once. Nothing animates itself: scope.userData.update(t) reads
// the plan and sets uniforms and knob angles.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { woodTexture, canvasTexture } from "../../kit/textures.js";
import { GLSL_SAFE } from "../../kit/materials.js";
import { clamp, ease } from "../../kit/time.js";
import * as xy from "./xy.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

// ------------------------------------------------------------------------------------------------ GLSL
const CURVE = /* glsl */ `
uniform float uA0, uB0, uA1, uB1, uPh0, uPh1, uM, uAx, uAy, uTheta, uDelta, uFloor, uAmp, uDepth;
vec2 curve(float u) {
  float x0 = sin(uA0 * u + uPh0), y0 = sin(uB0 * u);
  float x1 = sin(uA1 * u + uPh1), y1 = sin(uB1 * u);
  return vec2(uAx * mix(x0, x1, uM), uAy * mix(y0, y1, uM));
}
// depth cue: 1 on the near side of the cylinder the figure is wound on, 1 - uDepth on the far side
float nearK(float u) { float z = mix(cos(uA0 * u + uPh0), cos(uA1 * u + uPh1), uM); return 1.0 - uDepth * (0.5 - 0.5 * z); }`;

const VS = /* glsl */ `
varying vec2 vP; varying vec3 vW; varying vec3 vN;
uniform float uScale; uniform vec2 uAspect;
void main() {
  vP = position.xy / uScale * uAspect;
  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const screenFS = (N) => /* glsl */ `
#define N ${N}
varying vec2 vP; varying vec3 vW; varying vec3 vN;
${CURVE}
uniform float uCore, uHalo, uHaloLevel, uLevel, uHead, uGrat, uMajor, uMinor, uPower;
uniform vec3 uBg, uGratCol, uTrace, uTraceHot;
${GLSL_SAFE}
float lineAA(float d, float w) { float fw = max(fwidth(d), 1e-5); return 1.0 - smoothstep(w - fw, w + fw, abs(d)); }
float segD(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-9), 0.0, 1.0); return length(pa - ba * h); }
void main() {
  vec2 p = vP;
  float r = length(p);
  // phosphor ground: faint glow toward the centre, darker toward the rim
  vec3 col = uBg * (0.75 + 0.45 * (1.0 - smoothstep(0.0, 1.0, r)));
  // graticule: 10 x 10 major grid inside 0.9 of the radius, minor ticks on the centre cross
  float g = 0.0;
  vec2 gm = (fract(p / uMajor + 0.5) - 0.5) * uMajor;
  float inside = 1.0 - smoothstep(0.86, 0.9, max(abs(p.x), abs(p.y)));
  g = max(lineAA(gm.x, 0.0032), lineAA(gm.y, 0.0032)) * inside * 0.75;
  vec2 gn = (fract(p / uMinor + 0.5) - 0.5) * uMinor;
  float tx = lineAA(gn.x, 0.003) * (1.0 - step(0.022, abs(p.y)));
  float ty = lineAA(gn.y, 0.003) * (1.0 - step(0.022, abs(p.x)));
  g = max(g, max(tx, ty) * inside);
  float cross = max(lineAA(p.x, 0.0042), lineAA(p.y, 0.0042)) * inside;
  g = max(g, cross * 0.9);
  col += uGratCol * g * uGrat;
  // the beam: afterglow = the last uDelta radians of the curve, faded by age
  float I = 0.0, Hh = 0.0;
  float cA = -0.5 / (uCore * uCore), hA = -0.5 / (uHalo * uHalo);
  vec2 prev = uAmp * curve(uTheta - uDelta);
  for (int i = 1; i <= N; i++) {
    float s = float(i) / float(N);
    vec2 cur = uAmp * curve(uTheta - uDelta * (1.0 - s));
    float d = segD(p, prev, cur);
    float age = 1.0 - s;
    float w = (uFloor + (1.0 - uFloor) * exp(-3.2 * age)) * (1.0 - smoothstep(0.78, 1.0, age)) * nearK(uTheta - uDelta * (1.0 - s + 0.5 / float(N)));
    I = max(I, w * exp(d * d * cA));
    Hh = max(Hh, w * exp(d * d * hA));
    prev = cur;
  }
  vec2 hp = uAmp * curve(uTheta);
  float dh = length(p - hp);
  float head = exp(dh * dh * cA * 0.45) * uHead + exp(dh * dh * hA * 0.5) * 0.25;
  vec3 beam = uTrace * (Hh * uHaloLevel + I) + uTraceHot * (I * I * 0.55 + head);
  col += beam * uLevel * uPower;
  // curved glass: a soft window reflection top-left and a darker rim
  vec2 q = (p - vec2(-0.42, 0.5)) * vec2(1.0, 1.7);
  col += vec3(0.75, 0.85, 0.8) * 0.06 * exp(-dot(q, q) * 6.0);
  col *= 0.55 + 0.45 * (1.0 - smoothstep(0.8, 1.0, r));
  gl_FragColor = vec4(col, 1.0);
}`;

const STRIP_FS = /* glsl */ `
varying vec2 vP; varying vec3 vW; varying vec3 vN;
${CURVE}
uniform float uCore, uLevel, uChannel, uSpan, uHalfW, uPower;
uniform vec3 uBg, uGratCol, uTrace, uTraceHot;
float lineAA(float d, float w) { float fw = max(fwidth(d), 1e-5); return 1.0 - smoothstep(w - fw, w + fw, abs(d)); }
float comp(float u) { vec2 c = curve(u); return mix(c.y, c.x, uChannel); }
void main() {
  // vP: x in [-uHalfW, uHalfW] (metres scaled to strip half-height 1), y in [-1, 1]
  vec2 p = vP;
  float xs = (p.x + uHalfW) / (2.0 * uHalfW);              // 0 = oldest, 1 = now
  float u = uTheta - uSpan * (1.0 - xs);
  float k = uSpan / (2.0 * uHalfW);                          // du per unit x
  float e = 0.004;
  float v = comp(u) * 0.72;
  float dv = (comp(u + e) - comp(u - e)) * 0.72 / (2.0 * e) * k;
  float d = abs(p.y - v) / sqrt(1.0 + dv * dv);
  vec3 col = uBg * (0.9 + 0.2 * (1.0 - abs(p.y)));
  vec2 gm = vec2(fract(p.x / 0.5 + 0.5) - 0.5, fract(p.y / 0.5 + 0.5) - 0.5) * 0.5;
  float g = max(lineAA(gm.x, 0.012), lineAA(gm.y, 0.012)) * 0.6;
  col += uGratCol * g * 0.55;
  float fade = 0.35 + 0.65 * smoothstep(0.0, 1.0, xs);
  float I = exp(-0.5 * d * d / (uCore * uCore)) * fade;
  float H = exp(-0.5 * d * d / (9.0 * uCore * uCore)) * fade * 0.3;
  vec2 hp = vec2(uHalfW, comp(uTheta) * 0.72);
  float dh = length(p - hp);
  float head = exp(-0.5 * dh * dh / (4.0 * uCore * uCore));
  col += (uTrace * (I + H) + uTraceHot * (I * I * 0.4 + head)) * uLevel * uPower;
  col *= 0.7 + 0.3 * (1.0 - smoothstep(0.75, 1.0, abs(p.y)));
  gl_FragColor = vec4(col, 1.0);
}`;

// ------------------------------------------------------------------------------------------------ createStyle
/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, SC = spec.scope, BM = spec.beam;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const C = SC.case;
  const faceY = C.feet + C.h / 2;

  // ---------------------------------------------------------------- the room: maple bench + sage wall
  function room() {
    const g = new THREE.Group(); g.name = "room";
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), materials.wall);
    wall.position.set(0, 1.2, -0.75); wall.receiveShadow = true; wall.name = "wall";
    g.add(wall);
    const wood = woodTexture({ size: 512, boards: 4, seed: 143, grainFreq: 10, contrast: 0.4, dark: "#b98d5b", mid: "#d8b27e", light: "#ecd0a0", seam: "#9c7448" });
    wood.repeat?.set?.(1.6, 0.8);
    const top = materials.maple.clone(); top.map = wood; top.name = "mapleTop";
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.05, 1.4), [materials.mapleEdge, materials.mapleEdge, top, materials.mapleEdge, materials.mapleEdge, materials.mapleEdge]);
    bench.position.set(0, -0.025, -0.05); bench.receiveShadow = true; bench.name = "bench";
    g.add(bench);
    return g;
  }

  // ---------------------------------------------------------------- panel artwork (baked once, CPU canvas)
  function panelTexture() {
    const PN = SC.panel, ppm = 3200;
    const W = Math.round(PN.w * ppm), H = Math.round(PN.h * ppm);
    const cv = newCanvas(W, H), x = canvas2d(cv);
    const X = (m) => (m + PN.w / 2) * ppm, Y = (m) => (PN.h / 2 - m) * ppm;
    x.fillStyle = P.panel; x.fillRect(0, 0, W, H);
    // a faint brushed grain
    for (let i = 0; i < H; i += 3) { x.fillStyle = `rgba(120,110,90,${0.015 + 0.015 * ((i * 7919) % 13) / 13})`; x.fillRect(0, i, W, 1); }
    x.strokeStyle = "rgba(80,70,55,0.35)"; x.lineWidth = 6; x.strokeRect(3, 3, W - 6, H - 6);
    x.fillStyle = P.ink; x.strokeStyle = P.ink;
    // knob scales + names
    const K = SC.knobs;
    K.xs.forEach((kx, i) => {
      const cx = X(kx), cy = Y(K.y), R0 = (K.skirt + 0.003) * ppm, R1 = (K.skirt + 0.008) * ppm;
      for (let j = 0; j <= 10; j++) {
        const a = (-135 + 27 * j) * (Math.PI / 180) - Math.PI / 2;
        const r1 = j % 5 === 0 ? R1 + 0.003 * ppm : R1;
        x.lineWidth = j % 5 === 0 ? 9 : 6;
        x.beginPath(); x.moveTo(cx + R0 * Math.cos(a), cy + R0 * Math.sin(a)); x.lineTo(cx + r1 * Math.cos(a), cy + r1 * Math.sin(a)); x.stroke();
      }
      x.font = `800 ${Math.round(0.0125 * ppm)}px ${FONTS.sans}`; x.textAlign = "center"; x.textBaseline = "middle";
      x.fillText(SC.labels[i], cx, Y(K.y - K.skirt - 0.02));
    });
    // channel letters beside the strips
    x.font = `800 ${Math.round(0.02 * ppm)}px ${FONTS.sans}`; x.textAlign = "center"; x.textBaseline = "middle";
    const S = SC.strips, lx = S.x + S.w / 2 + S.frame + 0.016;
    x.fillText("Y", X(lx), Y(S.ys[0])); x.fillText("X", X(lx), Y(S.ys[1]));
    // pilot lamp + switch captions (small)
    x.font = `700 ${Math.round(0.009 * ppm)}px ${FONTS.sans}`;
    x.textAlign = "right"; x.fillText("POWER", X(SC.switch.x - 0.016), Y(SC.switch.y));
    x.textAlign = "left"; x.fillText("ON", X(SC.lamp.x + 0.016), Y(SC.lamp.y));
    // screen surround: a recessed dark ring is geometry; here a thin printed ring
    x.lineWidth = 8; x.strokeStyle = "rgba(47,58,53,0.5)";
    x.beginPath(); x.arc(X(SC.screen.x), Y(SC.screen.y), (SC.screen.r + SC.screen.bezel + 0.006) * ppm, 0, Math.PI * 2); x.stroke();
    return canvasTexture(cv, { srgb: true, anisotropy: 8 });
  }

  // ---------------------------------------------------------------- a knurled knob (axis +z), userData.set(angle)
  function knob(K, mats) {
    const g = new THREE.Group(); g.name = "knob";
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(K.skirt, K.skirt + 0.002, 0.004, 96), mats.alu);
    skirt.rotation.x = Math.PI / 2; skirt.position.z = 0.002; skirt.castShadow = true;
    const geo = new THREE.CylinderGeometry(K.r, K.r * 1.02, K.h, K.ridges * 4, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), pz = pos.getZ(i), r = Math.hypot(px, pz);
      if (r < 1e-6) continue;
      const a = Math.atan2(pz, px);
      const f = 1 + K.knurl * (0.5 + 0.5 * Math.cos(a * K.ridges)) - K.knurl;
      pos.setX(i, px * f); pos.setZ(i, pz * f);
    }
    geo.computeVertexNormals();
    const body = new THREE.Mesh(geo, mats.bakelite);
    body.rotation.x = Math.PI / 2; body.position.z = 0.004 + K.h / 2; body.castShadow = true;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(K.r * 0.86, K.r * 0.9, 0.004, 64), mats.bakelite);
    cap.rotation.x = Math.PI / 2; cap.position.z = 0.004 + K.h + 0.002;
    const lineM = new THREE.Mesh(new THREE.BoxGeometry(0.0048, K.r * 0.8, 0.002), mats.tick);
    lineM.position.set(0, K.r * 0.46, 0.004 + K.h + 0.0045);
    const skirtLine = new THREE.Mesh(new THREE.BoxGeometry(0.003, K.skirt - K.r, 0.0012), mats.tick);
    skirtLine.position.set(0, K.r + (K.skirt - K.r) / 2, 0.0045);
    const rot = new THREE.Group();
    rot.add(skirt, body, cap, lineM, skirtLine);
    g.add(rot);
    g.userData.set = (a) => { rot.rotation.z = a; };
    return g;
  }

  // ---------------------------------------------------------------- the oscilloscope
  function oscilloscope(plan) {
    const g = new THREE.Group(); g.name = "oscilloscope";
    // case
    const box = new THREE.Mesh(new RoundedBoxGeometry(C.w, C.h, C.d, 5, C.radius), materials.case);
    box.position.set(0, faceY, -C.d / 2); box.castShadow = true; box.receiveShadow = true; box.name = "case";
    g.add(box);
    // side vents (dark slots on both sides)
    for (const sx of [-1, 1]) for (let i = 0; i < 7; i++) {
      const v = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.012, 0.16), materials.caseDark);
      v.position.set(sx * (C.w / 2 + 0.0005), faceY + 0.1 - i * 0.028, -C.d / 2 - 0.04);
      g.add(v);
    }
    // carry handle on top
    const hG = new THREE.TorusGeometry(0.13, 0.009, 12, 48, Math.PI);
    const handle = new THREE.Mesh(hG, materials.caseDark);
    handle.rotation.y = 0; handle.position.set(0, C.feet + C.h, -C.d / 2); handle.scale.set(1.6, 0.32, 1);
    handle.castShadow = true; g.add(handle);
    // feet
    for (const fx of [-1, 1]) for (const fz of [-1, 1]) {
      const f = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, C.feet, 24), materials.rubber);
      f.position.set(fx * (C.w / 2 - 0.05), C.feet / 2, -C.d / 2 + fz * (C.d / 2 - 0.05)); f.castShadow = true;
      g.add(f);
    }
    // front panel
    const PN = SC.panel;
    const panelMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: panelTexture(), roughness: 0.55, metalness: 0.05, clearcoat: 0.2, clearcoatRoughness: 0.4 });
    panelMat.name = "panel";
    const panel = new THREE.Mesh(new THREE.BoxGeometry(PN.w, PN.h, 0.006), [materials.caseDark, materials.caseDark, materials.caseDark, materials.caseDark, panelMat, materials.caseDark]);
    panel.position.set(0, faceY, -0.003 + 0.0035); panel.receiveShadow = true; panel.name = "panel";
    g.add(panel);
    const face = new THREE.Group(); face.position.set(0, faceY, 0.0065); g.add(face);

    // screen bezel (a rounded ring) + recess
    const SS = SC.screen;
    const ringProfile = [];
    for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI; ringProfile.push(new THREE.Vector2(SS.r + SS.bezel / 2 - Math.cos(a) * SS.bezel / 2, Math.sin(a) * 0.012)); }
    const bezel = new THREE.Mesh(new THREE.LatheGeometry(ringProfile, 128), materials.bezel);
    bezel.rotation.x = Math.PI / 2; bezel.position.set(SS.x, SS.y, 0); bezel.castShadow = true; bezel.name = "bezel";
    face.add(bezel);
    const recess = new THREE.Mesh(new THREE.CylinderGeometry(SS.r + 0.001, SS.r + 0.001, 0.012, 128, 1, true), materials.bezel);
    recess.rotation.x = Math.PI / 2; recess.position.set(SS.x, SS.y, -0.004); face.add(recess);

    const N = BM.samples;
    const common = () => ({
      uA0: { value: 1 }, uB0: { value: 1 }, uA1: { value: 1 }, uB1: { value: 1 }, uPh0: { value: 0 }, uPh1: { value: 0 }, uM: { value: 1 },
      uAx: { value: 0 }, uAy: { value: 1 }, uTheta: { value: 0 }, uDelta: { value: 1 }, uFloor: { value: 0 }, uAmp: { value: BM.amp }, uDepth: { value: 0 },
      uCore: { value: BM.core }, uLevel: { value: BM.level }, uPower: { value: 1 },
      uBg: { value: lin(P.phosphorBg) }, uGratCol: { value: lin(P.grat) }, uTrace: { value: lin(P.trace) }, uTraceHot: { value: lin(P.traceHot) },
      uScale: { value: 1 }, uAspect: { value: new THREE.Vector2(1, 1) },
    });
    const SU = {
      ...common(),
      uHalo: { value: BM.halo }, uHaloLevel: { value: BM.haloLevel }, uHead: { value: BM.head },
      uGrat: { value: BM.gratLevel }, uMajor: { value: BM.gratMajor }, uMinor: { value: BM.gratMinor },
    };
    SU.uScale.value = SS.r;
    const screenMat = new THREE.ShaderMaterial({ uniforms: SU, vertexShader: VS, fragmentShader: screenFS(N) });
    screenMat.name = "phosphorScreen";
    const screen = new THREE.Mesh(new THREE.CircleGeometry(SS.r, 128), screenMat);
    screen.position.set(SS.x, SS.y, -0.002); screen.name = "screen";
    face.add(screen);
    // glass dome glint (very faint, additive)
    // strips
    const ST = SC.strips;
    const strips = ST.ys.map((sy, ch) => {
      const fr = new THREE.Mesh(new RoundedBoxGeometry(ST.w + 2 * ST.frame, ST.h + 2 * ST.frame, 0.008, 3, 0.004), materials.bezel);
      fr.position.set(ST.x, sy, 0.0); fr.castShadow = true; face.add(fr);
      const U = { ...common(), uChannel: { value: ch }, uSpan: { value: Math.PI * 2 * BM.stripSpan }, uHalfW: { value: ST.w / ST.h } };
      U.uScale.value = ST.h / 2; U.uCore.value = 0.06; U.uLevel.value = BM.level * 0.7;
      const m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: STRIP_FS });
      m.name = ch === 0 ? "stripY" : "stripX";
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(ST.w, ST.h), m);
      mesh.position.set(ST.x, sy, 0.0042); mesh.name = m.name;
      face.add(mesh);
      return U;
    });
    // knobs
    const K = SC.knobs;
    const knobs = K.xs.map((kx) => { const k = knob(K, materials); k.position.set(kx, K.y, 0); face.add(k); return k; });
    // pilot lamp + toggle
    const lampMat = new THREE.MeshBasicMaterial({ color: lin(P.lamp, 2.2) }); lampMat.name = "pilotLamp";
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(SC.lamp.r, 32, 16), lampMat);
    lamp.scale.set(1, 1, 0.6); lamp.position.set(SC.lamp.x, SC.lamp.y, 0.002); face.add(lamp);
    const lampRing = new THREE.Mesh(new THREE.TorusGeometry(SC.lamp.r + 0.002, 0.0025, 10, 40), materials.alu);
    lampRing.position.set(SC.lamp.x, SC.lamp.y, 0.002); face.add(lampRing);
    const swBase = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 32), materials.alu);
    swBase.rotation.x = Math.PI / 2; swBase.position.set(SC.switch.x, SC.switch.y, 0.003); face.add(swBase);
    const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.003, 0.022, 16), materials.alu);
    lever.position.set(SC.switch.x, SC.switch.y + 0.008, 0.012); lever.rotation.x = -0.6; face.add(lever);

    g.userData = {
      screen, knobs, faceY,
      /** update(t): beam + strip uniforms and knob angles from the plan */
      update(t) {
        const st = plan.state(t);
        const set = (U) => {
          U.uA0.value = st.a0; U.uB0.value = st.b0; U.uA1.value = st.a1; U.uB1.value = st.b1;
          U.uPh0.value = st.ph0; U.uPh1.value = st.ph1; U.uM.value = st.m;
          U.uAx.value = st.ax; U.uAy.value = st.ay; U.uTheta.value = st.theta; U.uDelta.value = st.delta; U.uFloor.value = st.floor;
          U.uDepth.value = st.depth;
        };
        set(SU); strips.forEach(set);
        const kn = plan.knobs(t);
        knobs[0].userData.set(kn.gain); knobs[1].userData.set(kn.phase); knobs[2].userData.set(kn.freq);
        return st;
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: fixed plate, one line, rolls up
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const avail = Q.w - 96;
    const sizeFor = (s) => {
      mx.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const w = mx.measureText(s).width;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(10,30,20,0.35)"; x.beginPath(); x.roundRect(ox + 5, oy + 9, pw, ph, 24); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 24); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 5; x.beginPath(); x.roundRect(ox + 2.5, oy + 2.5, pw - 5, ph - 5, 22); x.stroke();
      // accent: a tiny Lissajous loop on the left
      x.strokeStyle = Q.dot; x.lineWidth = 4; x.beginPath();
      for (let i = 0; i <= 64; i++) { const u = (i / 64) * Math.PI * 2; const px = ox + 40 + 17 * Math.cos(u), py = oy + ph / 2 + 17 * Math.sin(2 * u); i ? x.lineTo(px, py) : x.moveTo(px, py); }
      x.stroke();
      const tx = ox + 76;
      x.save(); x.beginPath(); x.rect(tx - 6, oy + 8, pw - (tx - ox) - 10, ph - 16); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const roll = ph * 0.9;
      const line = (s, size, dy) => { x.font = `${Q.weight} ${size}px ${Q.font}`; x.fillText(s, tx, oy + ph / 2 + size * 0.04 + dy); };
      if (st.e < 1) line(st.a, st.sa, -st.e * roll);
      if (st.b) line(st.b, st.sb, (1 - st.e) * roll);
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.x, Q.y);
    mesh.userData.sizeFor = sizeFor;
    mesh.userData.show = (Lb) => {
      const u = Math.round(clamp(Lb.u) * 1000) / 1000;
      const b = u > 0 && Lb.b ? Lb.b : null;
      const e = b ? Math.round(ease.inOutExpo(u) * 1000) / 1000 : 0;
      mesh.userData.set({ a: Lb.a, b, e, sa: sizeFor(Lb.a), sb: b ? sizeFor(b) : 0 });
      mesh.userData.opacity(1);
    };
    return mesh;
  }

  const props = { room, oscilloscope, caption, knob };
  const factories = {};
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories, sfx: spec.sfx,
    plan: xy, motion: xy, faceY,
  };
}
