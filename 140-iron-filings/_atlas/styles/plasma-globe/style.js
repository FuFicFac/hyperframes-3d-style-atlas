// styles/plasma-globe/style.js — "Plasma Globe" (style contract, kit-api §3).
//
// The glass sphere's fragment shader IS the inside of the globe: for each pixel it follows the view ray through the
// sphere and adds, per streamer, a glow from the ray's closest distance to that streamer's polyline (analytic
// segment-to-segment distance, the minimum over the streamer's segments, so joints never double up): a thin
// blue-white core and a violet-to-pink halo, plus forks, a pink spot where each streamer meets the glass, the core
// electrode (ray-sphere) and the stem (ray-cylinder) that hide what is behind them, and a faint thin-gas haze. On top
// the glass adds a Fresnel reflection of a dim room with a softbox and a strip light, a cool rim, and the white-hot
// spot under a touching probe. arcs.js plans every point; globe.userData.update(t) uploads them as uniforms.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { GLSL_SAFE } from "../../kit/materials.js";
import { clamp, ease } from "../../kit/time.js";
import * as arcs from "./arcs.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const { NS, NP, NF, GLOBE } = arcs;

// ------------------------------------------------------------------------------------------------ GLSL
const GLOBE_VS = /* glsl */ `
varying vec3 vW; varying vec3 vN;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const globeFS = () => /* glsl */ `
#define NS ${NS}
#define NP ${NP}
#define NF ${NF}
varying vec3 vW; varying vec3 vN;
uniform vec3 uOrigin;
uniform vec4 uPts[${NS * NP}];
uniform vec4 uFork[${NS * NF}];
uniform vec4 uInfo[NS];          // intensity, tip glow, rope engagement, fork level
uniform vec4 uCon[2];            // contact dir xyz, strength
uniform float uCore, uHazeL;
uniform vec3 uCoreW, uHalo, uPink, uTip, uHaze, uElec, uRim, uBg, uSoft, uStrip;
uniform vec4 uW;                 // width, halo, coreLevel, haloLevel
uniform vec4 uT;                 // tipLevel, tipSize, forkLevel, contact
uniform vec4 uE;                 // electrode, electrodeGlow, haze, rimLevel
uniform vec4 uSoftR, uStripR;    // az, el, half-w, half-h
uniform vec2 uSL;                // softbox level, strip level
${GLSL_SAFE}
const float R = ${GLOBE.R.toFixed(4)};
const float RI = ${arcs.Ri.toFixed(4)};
const float RC = ${GLOBE.core.toFixed(4)};
const float RS = ${GLOBE.stem.toFixed(4)};

// closest distance between the ray o + d t (t in [0, tEnd]) and the segment a..b; returns (dist, t on ray, u on seg)
vec3 segDist(vec3 o, vec3 d, float tEnd, vec3 a, vec3 b) {
  vec3 ba = b - a; vec3 w = o - a;
  float B = dot(d, ba), C = max(dot(ba, ba), 1e-10), D = dot(d, w), E = dot(ba, w);
  float u = clamp((E - B * D) / max(C - B * B, 1e-10), 0.0, 1.0);
  float t = clamp(B * u - D, 0.0, tEnd);
  u = clamp((E + B * t) / C, 0.0, 1.0);
  vec3 q = w + d * t - ba * u;
  return vec3(length(q), t, u);
}
vec3 envAt(vec3 r) {
  vec3 col = uBg * (0.6 + 0.6 * smoothstep(-0.4, 0.8, r.y));
  float az = atan(r.x, r.z);
  float da = abs(mod(az - uSoftR.x + 3.14159265, 6.2831853) - 3.14159265);
  float m = (1.0 - smoothstep(uSoftR.z - 0.08, uSoftR.z, da)) * (1.0 - smoothstep(uSoftR.w - 0.08, uSoftR.w, abs(r.y - sin(uSoftR.y))));
  float ds = abs(mod(az - uStripR.x + 3.14159265, 6.2831853) - 3.14159265);
  float m2 = (1.0 - smoothstep(uStripR.z - 0.04, uStripR.z, ds)) * (1.0 - smoothstep(uStripR.w - 0.1, uStripR.w, abs(r.y - sin(uStripR.y))));
  return col + uSoft * uSL.x * m + uStrip * uSL.y * m2;
}
void main() {
  vec3 o = cameraPosition - uOrigin;
  vec3 p0 = vW - uOrigin;
  vec3 rd = normalize(p0 - o);
  vec3 n = safeNorm(p0);
  float ndv = clamp(dot(n, -rd), 0.0, 1.0);
  // the ray inside the glass: from p0 to the far side
  float tExit = max(-2.0 * dot(p0, rd), 0.0);
  float tEnd = tExit;
  // core electrode (ray-sphere)
  float bC = dot(p0, rd); float cC = dot(p0, p0) - RC * RC; float hC = bC * bC - cC;
  float tCore = -1.0;
  if (hC > 0.0) { float tc = -bC - sqrt(hC); if (tc > 0.0) { tCore = tc; tEnd = min(tEnd, tc); } }
  // stem (vertical cylinder below the core)
  float tStem = -1.0;
  { vec2 oo = p0.xz, dd = rd.xz; float a = dot(dd, dd), b = dot(oo, dd), c = dot(oo, oo) - RS * RS; float h = b * b - a * c;
    if (h > 0.0 && a > 1e-8) { float ts = (-b - sqrt(h)) / a; float ys = p0.y + rd.y * ts;
      if (ts > 0.0 && ys < -RC * 0.6 && ys > -R && ts < tEnd) { tStem = ts; tEnd = ts; } } }

  vec3 col = uBg * 0.55;
  // thin gas: a faint glow that builds with path length, a little denser near the core
  float mid = clamp(-dot(p0, rd), 0.0, tEnd);
  float dCen = length(p0 + rd * mid);
  col += uHaze * uHazeL * uE.z * tEnd * 9.0 * (0.55 + 0.9 * exp(-dCen * dCen / 0.006));

  // streamers
  for (int i = 0; i < NS; i++) {
    vec4 inf = uInfo[i];
    if (inf.x <= 0.001) continue;
    float best = 1e9, bt = 0.0, bx = 0.0, bw = 1.0;
    for (int k = 0; k < NP - 1; k++) {
      vec4 A = uPts[i * NP + k], Bp = uPts[i * NP + k + 1];
      vec3 r = segDist(p0, rd, tExit, A.xyz, Bp.xyz);
      float sel = step(r.x, best);
      best = mix(best, r.x, sel); bt = mix(bt, r.y, sel);
      bx = mix(bx, (float(k) + r.z) / float(NP - 1), sel); bw = mix(bw, mix(A.w, Bp.w, r.z), sel);
    }
    float occ = (tCore > 0.0 && bt > tCore) || (tStem > 0.0 && bt > tStem) ? 0.15 : 1.0;
    float w = uW.x * bw * (1.0 + 0.5 * inf.z), h = uW.y * (0.6 + 0.4 * bw);
    float core = exp(-best * best / (w * w));
    float halo = (exp(-best * best / (h * h)) * 0.75 + exp(-best / (h * 2.2)) * 0.05) * (1.0 - 0.35 * inf.z);
    vec3 hc = mix(mix(uHalo, uPink, smoothstep(0.35, 1.0, bx)), uPink, 0.4 * inf.z);
    col += occ * inf.x * (uCoreW * core * uW.z + hc * halo * uW.w);
    // tip: a soft pink spot where it meets the glass
    vec3 tp = uPts[i * NP + NP - 1].xyz;
    float tt = clamp(dot(tp - p0, rd), 0.0, tExit);
    vec3 dq = p0 + rd * tt - tp; float d2 = dot(dq, dq);
    float ts = uT.y;
    col += inf.y * uT.x * uTip * (exp(-d2 / (ts * ts)) + 0.25 * exp(-d2 / (ts * ts * 9.0))) * ((tCore > 0.0 && tt > tCore) ? 0.15 : 1.0);
    // fork
    if (inf.w > 0.002) {
      float fb = 1e9, fx = 0.0;
      for (int k = 0; k < NF - 1; k++) {
        vec4 A = uFork[i * NF + k], Bp = uFork[i * NF + k + 1];
        vec3 r = segDist(p0, rd, tExit, A.xyz, Bp.xyz);
        float sel = step(r.x, fb); fb = mix(fb, r.x, sel); fx = mix(fx, (float(k) + r.z) / float(NF - 1), sel);
      }
      float fw = uW.x * 0.6, fh = uW.y * 0.6;
      col += inf.w * uT.z * (uCoreW * exp(-fb * fb / (fw * fw)) * uW.z * 0.7 + mix(uHalo, uPink, fx) * exp(-fb * fb / (fh * fh)) * uW.w);
      vec3 fp = uFork[i * NF + NF - 1].xyz;
      float ft = clamp(dot(fp - p0, rd), 0.0, tExit);
      vec3 fq = p0 + rd * ft - fp;
      col += inf.w * uT.x * 0.5 * uTip * exp(-dot(fq, fq) / (ts * ts * 0.6));
    }
  }
  // the electrode: a glowing ball (dim glass bead before it switches on) and its violet halo
  {
    float tc = clamp(-dot(p0, rd), 0.0, tExit);
    vec3 q = p0 + rd * tc; float d2 = dot(q, q);
    col += uHalo * uE.y * uCore * (exp(-d2 / 0.0012) + 0.12 * exp(-d2 / 0.005));
    if (tCore > 0.0) {
      vec3 cn = safeNorm(p0 + rd * tCore);
      float f = clamp(dot(cn, -rd), 0.0, 1.0);
      vec3 lit = mix(uHalo * 0.6, uElec, f) * (uE.x * uCore) + uRim * 0.12 * (0.4 + 0.6 * f);
      col = col * 0.25 + lit;
    }
    if (tStem > 0.0 && (tCore < 0.0 || tStem < tCore)) {
      vec3 sp = p0 + rd * tStem;
      float lift = exp((sp.y + RC) * 18.0);
      col = col * 0.35 + vec3(0.025, 0.02, 0.035) + uHalo * 0.6 * uCore * lift;
    }
  }
  // the glass: Fresnel reflection of the room, rim, contact spots
  float fr = 0.04 + 0.96 * safePow(1.0 - ndv, 5.0);
  col = col * (1.0 - fr * 0.6) + envAt(reflect(rd, n)) * fr;
  col += uRim * uE.w * safePow(1.0 - ndv, 3.0);
  for (int j = 0; j < 2; j++) {
    vec4 c = uCon[j];
    if (c.w <= 0.001) continue;
    vec3 cp = safeNorm(c.xyz) * R;
    vec3 dq = p0 - cp; float d2 = dot(dq, dq);
    col += c.w * uT.w * (uCoreW * exp(-d2 / 0.00008) + uPink * 0.45 * exp(-d2 / 0.0011));
  }
  gl_FragColor = vec4(col, 1.0);
}`;

const GLOW_VS = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const GLOW_FS = /* glsl */ `
varying vec2 vUv;
uniform vec3 uA, uB; uniform float uLevel;
void main() {
  vec2 q = (vUv - 0.5) * 2.0;
  float r2 = dot(q, q);
  float g = exp(-r2 * 3.0) * 0.8 + exp(-r2 * 10.0) * 0.4;
  vec3 c = mix(uB, uA, smoothstep(-0.5, 0.6, q.y));
  gl_FragColor = vec4(c * g * uLevel, 1.0);
}`;

// ------------------------------------------------------------------------------------------------ createStyle
/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, GS = spec.globe;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };

  const glowMaterial = (a, b) => {
    const m = new THREE.ShaderMaterial({
      uniforms: { uA: { value: lin(a) }, uB: { value: lin(b) }, uLevel: { value: 0 } },
      vertexShader: GLOW_VS, fragmentShader: GLOW_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    return m;
  };

  // ---------------------------------------------------------------- the room: wall, desk, glows
  function room() {
    const R = spec.room;
    const g = new THREE.Group(); g.name = "room";
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(R.wallW, R.wallH), materials.wall);
    wall.position.set(0, R.wallH / 2 - 0.2, R.wallZ); wall.name = "wall";
    g.add(wall);
    const desk = new THREE.Mesh(new THREE.BoxGeometry(R.deskW, 0.04, R.deskD), materials.desk);
    desk.position.set(0, -0.02, R.wallZ + R.deskD / 2 - 0.05); desk.name = "desk"; desk.receiveShadow = true;
    g.add(desk);
    const wallGlowMat = glowMaterial(P.halo, P.haloPink); wallGlowMat.name = "wallGlow";
    const wallGlow = new THREE.Mesh(new THREE.PlaneGeometry(R.glow.size * 1.5, R.glow.size), wallGlowMat);
    wallGlow.position.set(0, R.glow.y, R.wallZ + 0.003); wallGlow.renderOrder = 2;
    g.add(wallGlow);
    const poolMat = glowMaterial(P.haloPink, P.halo); poolMat.name = "deskGlow";
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(R.pool.size, R.pool.size * 0.8), poolMat);
    pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.0015, 0.02); pool.renderOrder = 2;
    g.add(pool);
    g.userData = {
      wall, desk,
      /** setGlow(level) — 0 dark .. 1 the working globe */
      setGlow(level) {
        wallGlowMat.uniforms.uLevel.value = R.glow.level * level; poolMat.uniforms.uLevel.value = R.pool.level * level;
        wallGlow.visible = level > 0.001; pool.visible = level > 0.001;
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- the globe on its base
  function plasmaGlobe(plan) {
    const B = GLOBE.base;
    const g = new THREE.Group(); g.name = "plasmaGlobe";
    // base: a flared glossy black lathe with a rolled foot and a cup that holds the sphere
    const prof = [[0.0, 0.0], [B.rBottom - 0.006, 0.0], [B.rBottom, 0.006], [B.rBottom, 0.018]];
    for (let i = 1; i <= 24; i++) {
      const u = i / 24, y = 0.018 + (B.h - 0.03) * u;
      prof.push([B.rBottom + (B.rTop - B.rBottom) * (1 - Math.pow(1 - u, 2.2)), y]);
    }
    prof.push([B.rTop + 0.004, B.h - 0.008], [B.rTop + 0.002, B.h], [B.rTop - 0.01, B.h], [0.0, B.h - 0.01]);
    const base = new THREE.Mesh(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 96), materials.base);
    base.name = "base"; base.castShadow = true;
    g.add(base);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(B.rTop + 0.002, 0.004, 12, 96), materials.collar);
    ring.rotation.x = Math.PI / 2; ring.position.y = B.h - 0.004; g.add(ring);
    const foot = new THREE.Mesh(new THREE.TorusGeometry(B.rBottom - 0.002, 0.005, 10, 96), materials.collar);
    foot.rotation.x = Math.PI / 2; foot.position.y = 0.012; g.add(foot);

    // the glass (and everything inside it)
    const v4 = (n) => Array.from({ length: n }, () => new THREE.Vector4());
    const SB = GS.softbox, ST = GS.strip;
    const U = {
      uOrigin: { value: new THREE.Vector3() },
      uPts: { value: v4(NS * NP) }, uFork: { value: v4(NS * NF) }, uInfo: { value: v4(NS) }, uCon: { value: v4(2) },
      uCore: { value: 0 }, uHazeL: { value: 0 },
      uCoreW: { value: lin(P.coreWhite) }, uHalo: { value: lin(P.halo) }, uPink: { value: lin(P.haloPink) }, uTip: { value: lin(P.tip) },
      uHaze: { value: lin(P.haze) }, uElec: { value: lin(P.electrode) }, uRim: { value: lin(P.rim) }, uBg: { value: lin(P.bg) },
      uSoft: { value: lin(SB.color) }, uStrip: { value: lin(ST.color) },
      uW: { value: new THREE.Vector4(GS.width, GS.halo, GS.coreLevel, GS.haloLevel) },
      uT: { value: new THREE.Vector4(GS.tipLevel, GS.tipSize, GS.forkLevel, GS.contact) },
      uE: { value: new THREE.Vector4(GS.electrode, GS.electrodeGlow, GS.haze, GS.rimLevel) },
      uSoftR: { value: new THREE.Vector4(SB.az, SB.el, SB.w, SB.h) }, uStripR: { value: new THREE.Vector4(ST.az, ST.el, ST.w, ST.h) },
      uSL: { value: new THREE.Vector2(SB.level, ST.level) },
    };
    const glassMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: GLOBE_VS, fragmentShader: globeFS() });
    glassMat.name = "plasmaGlass";
    const glass = new THREE.Mesh(new THREE.SphereGeometry(GLOBE.R, 128, 96), glassMat);
    glass.position.y = GLOBE.cy; glass.name = "glass";
    g.add(glass);
    // the globe's light on the set
    const pl = new THREE.PointLight(GS.point.color, 0, 0, 2);
    pl.position.set(0, GLOBE.cy, 0.0); pl.name = "plasmaLight";
    g.add(pl);

    // probes: chrome ball + shaft, black insulated handle with a brass band (no hand)
    const PR = spec.probe;
    const probes = plan.cfg.probes.map((p) => {
      const pg = new THREE.Group(); pg.name = `probe${p.id}`;
      const tipMat = materials.chrome.clone(); tipMat.name = `probeTip${p.id}`;
      tipMat.emissive = new THREE.Color(PR.glow); tipMat.emissiveIntensity = 0;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(GLOBE.tip, 32, 24), tipMat);
      pg.add(ball);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(PR.shaft, PR.shaft, PR.shaftLen, 16), materials.chrome);
      shaft.position.y = GLOBE.tip * 0.6 + PR.shaftLen / 2; pg.add(shaft);
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(PR.handle, PR.shaft * 1.3, 0.025, 24), materials.handle);
      cone.position.y = GLOBE.tip * 0.6 + PR.shaftLen + 0.0125; pg.add(cone);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(PR.handle, PR.handle, PR.handleLen, 24), materials.handle);
      handle.position.y = GLOBE.tip * 0.6 + PR.shaftLen + 0.025 + PR.handleLen / 2; pg.add(handle);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(PR.handle * 1.04, PR.handle * 1.04, 0.012, 24), materials.band);
      band.position.y = GLOBE.tip * 0.6 + PR.shaftLen + 0.06; pg.add(band);
      pg.visible = false;
      g.add(pg);
      return { group: pg, tipMat };
    });
    const up = new THREE.Vector3(0, 1, 0), ax = new THREE.Vector3();

    g.userData = {
      glass, base, light: pl, uniforms: U, probes,
      /** update(t): every uniform and probe pose from the plan at t; returns { core, haze, contact } */
      update(t) {
        g.updateWorldMatrix(true, false);
        U.uOrigin.value.set(g.matrixWorld.elements[12], g.matrixWorld.elements[13] + GLOBE.cy, g.matrixWorld.elements[14]);
        const st = plan.streamersAt(t);
        for (let i = 0; i < NS * NP; i++) U.uPts.value[i].set(st.pts[i * 4], st.pts[i * 4 + 1], st.pts[i * 4 + 2], st.pts[i * 4 + 3]);
        for (let i = 0; i < NS * NF; i++) U.uFork.value[i].set(st.fork[i * 4], st.fork[i * 4 + 1], st.fork[i * 4 + 2], st.fork[i * 4 + 3]);
        for (let i = 0; i < NS; i++) U.uInfo.value[i].set(st.info[i * 4], st.info[i * 4 + 1], st.info[i * 4 + 2], st.info[i * 4 + 3]);
        for (let j = 0; j < 2; j++) {
          const c = st.contacts[j];
          if (c) U.uCon.value[j].set(c.dir[0], c.dir[1], c.dir[2], c.s); else U.uCon.value[j].set(0, 1, 0, 0);
        }
        U.uCore.value = st.core; U.uHazeL.value = st.haze;
        let contact = 0;
        st.probes.forEach((p, j) => {
          const pr = probes[j];
          pr.group.visible = p.visible;
          pr.group.position.set(p.tip[0], p.tip[1] + GLOBE.cy, p.tip[2]);
          ax.set(p.axis[0], p.axis[1], p.axis[2]);
          pr.group.quaternion.setFromUnitVectors(up, ax);
          const s = st.contacts[j]?.s ?? 0;
          pr.tipMat.emissiveIntensity = 1.6 * s;
          contact = Math.max(contact, s);
        });
        const lit = st.core * (0.8 + 0.4 * contact);
        pl.intensity = GS.point.intensity * lit;
        return { core: st.core, haze: st.haze, contact, lit };
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: fixed plate, two-line labels
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current lines, b = next lines, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const avail = Q.w - 84;
    const sizeFor = (lines) => {
      mx.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const w = Math.max(...lines.map((s) => mx.measureText(s).width));
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(0,0,0,0.45)"; x.beginPath(); x.roundRect(ox + 5, oy + 10, pw, ph, 24); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 24); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 5; x.beginPath(); x.roundRect(ox + 2.5, oy + 2.5, pw - 5, ph - 5, 22); x.stroke();
      // accent: a small spark (a jagged bolt) on the left edge
      x.strokeStyle = Q.spark; x.lineWidth = 6; x.lineJoin = "round"; x.lineCap = "round";
      x.beginPath(); x.moveTo(ox + 36, oy + 34); x.lineTo(ox + 24, oy + ph * 0.5); x.lineTo(ox + 40, oy + ph * 0.5); x.lineTo(ox + 28, oy + ph - 34); x.stroke();
      x.fillStyle = Q.spark2; x.beginPath(); x.arc(ox + 28, oy + ph - 34, 5, 0, Math.PI * 2); x.fill();
      const tx = ox + 64;
      x.save(); x.beginPath(); x.rect(tx - 6, oy + 8, pw - (tx - ox) - 10, ph - 16); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const roll = ph * 0.92;
      const block = (lines, size, dy) => {
        x.font = `${Q.weight} ${size}px ${Q.font}`;
        const lh = size * Q.lineGap, h0 = oy + ph / 2 - ((lines.length - 1) * lh) / 2 + size * 0.04;
        lines.forEach((s, i) => x.fillText(s, tx, h0 + i * lh + dy));
      };
      if (st.e < 1) block(st.a, st.sa, -st.e * roll);
      if (st.b) block(st.b, st.sb, (1 - st.e) * roll);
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

  const props = { room, plasmaGlobe, caption };
  const factories = {};
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories, sfx: spec.sfx,
    plan: arcs, motion: arcs,
  };
}
