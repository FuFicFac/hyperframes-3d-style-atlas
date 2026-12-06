// styles/wind-tunnel/style.js — "Wind Tunnel" (style contract, kit-api §3).
//
// A test section is a Group: floor slab (+ ceiling on the top one), slate back panel, glass with a faint sheen,
// front rails, a smoke rake, the smoke ribbons (one BufferGeometry; CPU-built ribbons from the plan's polylines, a
// shader turns each point's travel time into dashes that move at the local speed), the wake haze (a shader plane
// that draws curls round the plan's vortices and a shear layer along the separated lines), the model (one morphing
// grid mesh: superellipsoid brick -> ball -> source-sink teardrop) on a steel sting, and a drag gauge.
// Nothing animates by itself: tunnel.userData.update(t, mPerPx) reads the plan (flow.js) for t.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { clamp, ease } from "../../kit/time.js";
import * as flow from "./flow.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const MAXV = 16;

const SMOKE_VS = /* glsl */ `
attribute float aT; attribute float aA; attribute float aSide;
varying float vT; varying float vA; varying float vSide;
void main() { vT = aT; vA = aA; vSide = aSide; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SMOKE_FS = /* glsl */ `
uniform float uTime, uFreq, uDuty, uBase, uLevel; uniform vec3 uColor;
varying float vT; varying float vA; varying float vSide;
void main() {
  float ph = fract(uTime * uFreq - vT * uFreq);
  float dash = smoothstep(0.0, 0.12, ph) * (1.0 - smoothstep(uDuty, uDuty + 0.12, ph));
  float edge = 1.0 - smoothstep(0.45, 1.0, abs(vSide));
  float a = vA * edge * (uBase + (1.0 - uBase) * dash);
  gl_FragColor = vec4(uColor * uLevel * (0.8 + 0.2 * dash), a);
}`;

const PLANE_VS = /* glsl */ `
varying vec2 vP;
void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const WAKE_FS = /* glsl */ `
#define MAXV ${MAXV}
uniform vec4 uV[MAXV]; uniform int uN; uniform float uW, uYc, uLevel, uEnd; uniform vec4 uP; uniform vec3 uColor;
varying vec2 vP;
void main() {
  if (uW < 0.001) discard;
  vec2 p = vP;
  float d = 0.0;
  for (int k = 0; k < MAXV; k++) {
    if (k >= uN) break;
    vec4 v = uV[k];
    vec2 q = p - v.xy;
    float r = length(q) / max(v.z, 1e-3);
    float ang = atan(q.y, q.x + 1e-6);
    float arms = 0.5 + 0.5 * sin(2.0 * ang + sign(v.w) * 7.0 * r);
    d += min(abs(v.w), 2.5) * 0.4 * exp(-r * r * 0.7) * (0.35 + 0.65 * arms);
  }
  float dx = max(p.x - uP.x, 0.0);
  float hw = uP.z + uP.w * min(dx, 3.2);
  float ay = abs(p.y - uYc);
  float band = exp(-pow((ay - hw) / 0.055, 2.0)) * smoothstep(0.0, 0.35, dx);
  float core = (1.0 - smoothstep(hw * 0.45, hw, ay)) * smoothstep(uP.y, uP.y + 0.6, p.x);
  float a = uW * clamp(0.5 * d + 0.3 * band + 0.12 * core, 0.0, 0.85);
  a *= 1.0 - smoothstep(uEnd - 1.0, uEnd, p.x);
  gl_FragColor = vec4(uColor * uLevel, a);
}`;
const GLASS_FS = /* glsl */ `
uniform float uSheen; varying vec2 vP;
void main() {
  float s = vP.x * 0.55 + vP.y;
  float b = exp(-pow(fract(s * 0.32 + 0.1) - 0.5, 2.0) * 90.0) + 0.5 * exp(-pow(fract(s * 0.32 + 0.37) - 0.5, 2.0) * 300.0);
  gl_FragColor = vec4(vec3(1.0), uSheen * b);
}`;

export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const P = spec.palette, SM = spec.smoke, TU = flow.TUNNEL;
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };

  const box = (w, h, d, mat, x, y, z, name) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; if (name) m.name = name;
    return m;
  };

  // ---------------------------------------------------------------- the plinth under the stack
  function plinth() {
    const g = new THREE.Group(); g.name = "plinth";
    const L = TU.x1 - TU.x0, cx = (TU.x0 + TU.x1) / 2;
    const top = -TU.half - TU.slab;
    g.add(box(L, 2.0, 1.0, materials.frame, cx, top - 1.0, 0.02, "plinthBody"));
    g.add(box(L, 0.05, 1.02, materials.frameEdge, cx, top - 0.06, 0.02, "plinthBand"));
    return g;
  }

  // ---------------------------------------------------------------- the gauge (half-round, no numbers)
  function gauge() {
    const G = spec.gauge, g = new THREE.Group(); g.name = "gauge";
    const face = new THREE.Mesh(new THREE.CircleGeometry(G.r, 64, 0, Math.PI), new THREE.MeshStandardMaterial({ color: P.gaugeFace, roughness: 0.6 }));
    face.position.z = 0.012; g.add(face);
    const rim = new THREE.Mesh(new THREE.RingGeometry(G.r, G.r + 0.025, 64, 1, 0, Math.PI), materials.gaugeRim);
    rim.position.z = 0.014; g.add(rim);
    const foot = box(2 * G.r + 0.05, 0.035, 0.03, materials.gaugeRim, 0, -0.0175, 0.0);
    g.add(foot);
    // colour band: green (low drag, left) -> yellow -> red (right)
    const band = new THREE.RingGeometry(G.r * 0.72, G.r * 0.9, 64, 1, 0, Math.PI);
    const pos = band.attributes.position, col = [];
    const cG = lin(P.good), cM = lin(P.mid), cB = lin(P.bad), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const a = Math.atan2(pos.getY(i), pos.getX(i)), d = 1 - a / Math.PI;
      if (d < 0.5) c.copy(cG).lerp(cM, d / 0.5); else c.copy(cM).lerp(cB, (d - 0.5) / 0.5);
      col.push(c.r, c.g, c.b);
    }
    band.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    const bandM = new THREE.Mesh(band, new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.6 }));
    bandM.position.z = 0.016; g.add(bandM);
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI, tick = box(0.006, 0.03, 0.004, materials.gaugeRim, Math.cos(a) * G.r * 0.62, Math.sin(a) * G.r * 0.62, 0.018);
      tick.rotation.z = a - Math.PI / 2; tick.castShadow = false; g.add(tick);
    }
    const needle = new THREE.Group();
    const nm = new THREE.Mesh(new THREE.BoxGeometry(0.014, G.r * 0.86, 0.008), new THREE.MeshStandardMaterial({ color: P.needle, roughness: 0.4 }));
    nm.position.y = G.r * 0.43; needle.add(nm);
    needle.position.z = 0.026; g.add(needle);
    const hub = new THREE.Mesh(new THREE.CircleGeometry(0.026, 32), new THREE.MeshStandardMaterial({ color: P.bad, roughness: 0.4 }));
    hub.position.z = 0.032; g.add(hub);
    g.position.set(G.x, G.base, G.z);
    g.userData.set = (d) => { needle.rotation.z = lerpA(G.sweep[0], G.sweep[1], clamp(d)) - Math.PI / 2; };
    return g;
  }
  const lerpA = (a, b, u) => a + (b - a) * u;

  // ---------------------------------------------------------------- the model: one morphing grid
  const NS = 72, NPh = 64;
  function model() {
    const geo = new THREE.BufferGeometry();
    const nv = (NS + 1) * (NPh + 1);
    const posA = new THREE.Float32BufferAttribute(new Float32Array(nv * 3), 3);
    geo.setAttribute("position", posA);
    const idx = [];
    for (let i = 0; i < NS; i++) for (let j = 0; j < NPh; j++) {
      const a = i * (NPh + 1) + j, b = a + NPh + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, materials.model);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = "model";
    const tmp = [0, 0, 0];
    let key = null;
    mesh.userData.shape = (k1, k2) => {
      const k = `${k1}|${k2}`;
      if (k === key) return;
      key = k;
      const arr = posA.array;
      for (let i = 0; i <= NS; i++) for (let j = 0; j <= NPh; j++) {
        const s = i / NS, ph = (j / NPh) * Math.PI * 2;
        flow.bodyPoint(s, ph, k1, k2, tmp);
        const o = (i * (NPh + 1) + j) * 3;
        arr[o] = tmp[0]; arr[o + 1] = tmp[1]; arr[o + 2] = tmp[2];
      }
      posA.needsUpdate = true;
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
    };
    return mesh;
  }

  // ---------------------------------------------------------------- smoke ribbons
  function smoke() {
    const NL = flow.Y0.length, N = flow.XG.length, nv = NL * N * 2;
    const geo = new THREE.BufferGeometry();
    const pos = new THREE.Float32BufferAttribute(new Float32Array(nv * 3), 3);
    const aT = new THREE.Float32BufferAttribute(new Float32Array(nv), 1);
    const aA = new THREE.Float32BufferAttribute(new Float32Array(nv), 1);
    const side = new Float32Array(nv);
    for (let v = 0; v < nv; v++) side[v] = v % 2 === 0 ? -1 : 1;
    geo.setAttribute("position", pos); geo.setAttribute("aT", aT); geo.setAttribute("aA", aA);
    geo.setAttribute("aSide", new THREE.Float32BufferAttribute(side, 1));
    const idx = [];
    for (let l = 0; l < NL; l++) for (let j = 0; j < N - 1; j++) {
      const a = (l * N + j) * 2;
      idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
    geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uFreq: { value: flow.FLOW.U / flow.FLOW.dash }, uDuty: { value: SM.duty }, uBase: { value: SM.base },
        uLevel: { value: SM.level }, uColor: { value: lin(SM.color) },
      },
      vertexShader: SMOKE_VS, fragmentShader: SMOKE_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    mat.name = "smoke";
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.name = "smokeLines";
    mesh.userData.set = (res, t, w) => {
      const P3 = pos.array, T1 = aT.array, A1 = aA.array, hw = w / 2;
      const per = flow.FLOW.dash / flow.FLOW.U;
      res.lines.forEach((L, l) => {
        const off = ((l * 0.6180339887) % 1) * per; // per-line dash phase: no vertical bands across the lines
        for (let j = 0; j < N; j++) {
          const jp = Math.max(0, j - 1), jn = Math.min(N - 1, j + 1);
          let tx = L.X[jn] - L.X[jp], ty = L.Y[jn] - L.Y[jp];
          const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
          const nx = -ty * hw, ny = tx * hw;
          const v = (l * N + j) * 2;
          P3[v * 3] = L.X[j] - nx; P3[v * 3 + 1] = L.Y[j] - ny; P3[v * 3 + 2] = 0;
          P3[v * 3 + 3] = L.X[j] + nx; P3[v * 3 + 4] = L.Y[j] + ny; P3[v * 3 + 5] = 0.0005;
          T1[v] = T1[v + 1] = L.T[j] + off;
          A1[v] = A1[v + 1] = L.A[j];
        }
      });
      pos.needsUpdate = true; aT.needsUpdate = true; aA.needsUpdate = true;
      mat.uniforms.uTime.value = t;
    };
    return mesh;
  }

  // ---------------------------------------------------------------- wake haze
  function wakeHaze() {
    const x0 = -0.3, x1 = TU.endX;
    const geo = new THREE.PlaneGeometry(x1 - x0, 2 * TU.half);
    geo.translate((x0 + x1) / 2, 0, 0);
    const U = {
      uV: { value: Array.from({ length: MAXV }, () => new THREE.Vector4()) }, uN: { value: 0 }, uW: { value: 0 }, uYc: { value: 0 },
      uLevel: { value: SM.wakeLevel }, uEnd: { value: TU.endX }, uP: { value: new THREE.Vector4() }, uColor: { value: lin(SM.color) },
    };
    const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: PLANE_VS, fragmentShader: WAKE_FS, transparent: true, depthWrite: false });
    mat.name = "wakeHaze";
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.z = -0.01; mesh.renderOrder = 2; mesh.name = "wakeHaze";
    mesh.userData.set = (res) => {
      const st = res.state, Pw = res.P, vs = res.vort;
      // nearest-to-body vortices first (the strongest picture); at most MAXV
      const list = vs.slice().sort((a, b) => a.x - b.x).slice(0, MAXV);
      for (let k = 0; k < MAXV; k++) {
        const v = list[k];
        if (v) U.uV.value[k].set(v.x, v.y, v.sigma, v.gamma); else U.uV.value[k].set(0, 0, 1, 0);
      }
      U.uN.value = list.length; U.uW.value = st.wake; U.uYc.value = st.yc;
      U.uP.value.set(Pw.xs, Pw.rear, Pw.hs, Pw.spread);
      mesh.visible = st.wake > 0.001;
    };
    return mesh;
  }

  // ---------------------------------------------------------------- one test section
  /** tunnel(plan, id, { ceiling }) -> Group; userData.update(t, smokeWidth) */
  function tunnel(plan, id, o = {}) {
    const g = new THREE.Group(); g.name = `tunnel-${id}`;
    const L = TU.x1 - TU.x0, cx = (TU.x0 + TU.x1) / 2, D = TU.glass - TU.back + 0.1, cz = (TU.glass + TU.back) / 2;
    if (o.floor !== false) g.add(box(L, TU.slab, D, materials.frame, cx, -TU.half - TU.slab / 2, cz, "floor"));
    g.add(box(L, TU.slab, D, materials.frame, cx, TU.half + TU.slab / 2, cz, "ceiling"));
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(L, 2 * TU.half + 0.02), materials.panel);
    panel.position.set(cx, 0, TU.back); panel.receiveShadow = true; panel.name = "backPanel";
    g.add(panel);
    // front rails + posts
    g.add(box(L, 0.05, 0.06, materials.rail, cx, -TU.half + 0.005, TU.glass + 0.03, "railLow"));
    g.add(box(L, 0.05, 0.06, materials.rail, cx, TU.half - 0.005, TU.glass + 0.03, "railHigh"));
    for (const px of [-2.55, 3.1, 6.9]) g.add(box(0.07, 2 * TU.half, 0.07, materials.rail, px, 0, TU.glass + 0.035, "post"));
    // glass
    const glassMat = new THREE.ShaderMaterial({ uniforms: { uSheen: { value: spec.glass.sheen } }, vertexShader: PLANE_VS, fragmentShader: GLASS_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    glassMat.name = "glass";
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(L, 2 * TU.half), glassMat);
    glass.position.set(cx, 0, TU.glass); glass.renderOrder = 5; g.add(glass);
    // smoke rake
    g.add(box(0.05, 2 * TU.half - 0.04, 0.05, materials.frameEdge, TU.rakeX - 0.1, 0, 0, "rake"));
    for (const y0 of flow.Y0) {
      const nz = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.1, 10), materials.sting);
      nz.rotation.z = Math.PI / 2; nz.position.set(TU.rakeX - 0.05, y0, 0); g.add(nz);
    }
    const lines = smoke(); g.add(lines);
    const haze = wakeHaze(); g.add(haze);
    const body = model(); g.add(body);
    const sting = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1, 20), materials.sting);
    sting.castShadow = true; sting.name = "sting"; g.add(sting);
    const gg = gauge(); g.add(gg);
    g.position.y = o.y ?? 0;
    g.userData = {
      lines, haze, body, sting, gauge: gg,
      update(t, smokeW, dashBase = SM.base) {
        lines.material.uniforms.uBase.value = dashBase;
        const res = plan.linesAt(id, t);
        const st = res.state;
        lines.userData.set(res, t, smokeW);
        haze.userData.set(res);
        body.userData.shape(st.k1, st.k2);
        body.position.y = st.yc;
        body.visible = st.yc > -0.98;
        const foot = -TU.half - TU.slab + 0.01, len = st.yc - foot;   // the sting stops inside this section's floor
        sting.visible = len > 0.01;
        sting.scale.y = Math.max(len, 0.01);
        sting.position.set(0.0, (st.yc + foot) / 2, 0);
        gg.userData.set(plan.dragAt(id, t, st));
        return st;
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: fixed plate, one line
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const sizeFor = (s) => {
      mx.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const w = mx.measureText(s).width, avail = Q.w - 80;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(10,16,28,0.3)"; x.beginPath(); x.roundRect(ox + 4, oy + 8, pw, ph, 18); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 18); x.fill();
      // accent: three little smoke lines bending round a dot
      x.strokeStyle = "#ffffff"; x.lineWidth = 3.5; x.lineCap = "round";
      for (const dy of [-14, 0, 14]) { x.beginPath(); x.moveTo(ox + 16, oy + ph / 2 + dy); x.quadraticCurveTo(ox + 32, oy + ph / 2 + dy * 1.6, ox + 46, oy + ph / 2 + dy); x.stroke(); }
      x.fillStyle = Q.edge; x.beginPath(); x.arc(ox + 31, oy + ph / 2, 6, 0, Math.PI * 2); x.fill();
      const tx = ox + 62;
      x.save(); x.beginPath(); x.rect(tx - 4, oy + 4, pw - (tx - ox) - 8, ph - 8); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const roll = ph * 0.95;
      const line = (s, size, dy) => { x.font = `${Q.weight} ${size}px ${Q.font}`; x.fillText(s, tx, oy + ph / 2 + size * 0.04 + dy); };
      if (st.e < 1) line(st.a, st.sa, -st.e * roll);
      if (st.b) line(st.b, st.sb, (1 - st.e) * roll);
      x.restore();
      x.fillStyle = Q.edge; x.fillRect(ox, oy + ph - 6, pw, 6);
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.x, Q.y);
    mesh.userData.show = (Lb) => {
      const u = Math.round(clamp(Lb.u) * 1000) / 1000;
      const b = u > 0 && Lb.b ? Lb.b : null;
      const e = b ? Math.round(ease.inOutExpo(u) * 1000) / 1000 : 0;
      mesh.userData.set({ a: Lb.a, b, e, sa: sizeFor(Lb.a), sb: b ? sizeFor(b) : 0 });
      mesh.userData.opacity(1);
    };
    return mesh;
  }

  const props = { tunnel, plinth, gauge, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: flow, motion: flow,
  };
}
