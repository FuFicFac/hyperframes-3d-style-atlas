// styles/model-railway/style.js — "Model Railway": one train per block. The look lives in spec.js; the track plan, the
// exact timetable, block occupancy, signal aspects and all event times live in timetable.js (THREE-free, shared with
// SCORE). This file turns a plan into pictures:
//   - board(): a plywood baseboard (laminated edge) carrying a flock terrain height field (hills, a tunnel hill over the
//     left curve, cuttings where the track runs), a painted sky backscene along the back edge.
//   - layout(plan, o): the ballasted main loop as FOUR block meshes (each fills with its block colour along its length,
//     then lights in the colour of the train that holds it), sleepers, rails, a passing loop + platform inside the front
//     straight, two stone tunnel portals (dark sleeve + plug inside), a signal at every joint (two lamps, halos, a snap
//     ring on every change), trees, houses, a pond and two box-and-cylinder trains whose poses come from the timetable.
//   - caption() (overlay enamel sign, a vertical roll between labels).
// Props never animate themselves: the scene calls layout.userData.update(t).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { applyStyleSpec } from "../../kit/spec.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { woodTexture, speckleTexture, canvasTexture, blobTexture } from "../../kit/textures.js";
import { clamp, ease, rng, smoothstep } from "../../kit/time.js";
import { fbm2 } from "../../kit/noise.js";
import * as timetable from "./timetable.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const PI = Math.PI;
const col = (h) => new THREE.Color(h);

// ------------------------------------------------------------------------------------------------ pure layout maths
/** distance from (x, z) to the main loop's centre line (stadium: straights along x at z = ±R, semicircles at x = ±S/2) */
export function trackDistance(K, x, z) {
  const H = K.straight / 2;
  if (Math.abs(x) <= H) return Math.abs(Math.abs(z) - K.R);
  return Math.abs(Math.hypot(Math.abs(x) - H, z) - K.R);
}
/** passing-loop centre line (open polyline, inside the front straight) */
export function passingLoopPoints(spec, step = 0.05) {
  const K = spec.track, PL = spec.passingLoop;
  const z0 = K.R, z1 = K.R + PL.offset, half = PL.flat / 2;
  const pts = [];
  for (let x = PL.x0; x <= PL.x1 + 1e-9; x += step) {
    const ax = Math.abs(x);
    const u = ax <= half ? 1 : 1 - (ax - half) / (Math.abs(PL.x1) - half);
    const e = u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
    pts.push([x, z0 + (z1 - z0) * e]);
  }
  return pts;
}
/** angle u (0..π) of a point around the left curve's centre, measured from the back straight's end */
const leftAngle = (K, x, z) => Math.atan2(-(x + K.straight / 2), -z);

/** heightField(spec, tunnel) -> h(x, z): hills (gaussians) + low noise, faded at the board edge, cut flat along the
 *  track and the passing loop, except over the tunnel section of the left curve (uB..uF) where the hill stays whole */
export function heightField(spec, tunnel) {
  const T = spec.terrain, K = spec.track, B = spec.board, H = K.straight / 2;
  const loop = passingLoopPoints(spec, 0.1);
  const loopDist = (x, z) => {
    if (x < spec.passingLoop.x0 - 1.2 || x > spec.passingLoop.x1 + 1.2 || Math.abs(z - K.R) > 1.8) return 9;
    let d = 9;
    for (const [px, pz] of loop) { const dd = (x - px) * (x - px) + (z - pz) * (z - pz); if (dd < d) d = dd; }
    return Math.sqrt(d);
  };
  const PO = spec.pond;
  const f = (x, z) => {
    let h = 0;
    for (const g of T.hills) { const a = (x - g.x) / g.sx, b = (z - g.z) / g.sz; h += g.h * Math.exp(-(a * a + b * b) / 2); }
    h += T.noise.amp * (fbm2(x * T.noise.scale + 40, z * T.noise.scale + 40, { seed: T.noise.seed, octaves: 3 }) - 0.5) * 2;
    h = Math.max(0, h);
    const de = Math.min(B.w / 2 - Math.abs(x), B.d / 2 - Math.abs(z));
    h *= smoothstep(0.0, T.edge, de);
    h *= 1 - smoothstep(T.front0, T.front1, z);                                  // flat foreground strip along the front edge
    const pd = Math.hypot((x - PO.x) / PO.rx, (z - PO.z) / PO.rz);
    h *= smoothstep(1.05, 1.9, pd);                                               // flat basin for the pond
    let c = smoothstep(T.cut0, T.cut1, trackDistance(K, x, z));
    c = Math.min(c, smoothstep(T.cut0, T.cut1, loopDist(x, z)));
    let tun = 0;
    if (x < -H) { const u = leftAngle(K, x, z); if (u >= tunnel.uB && u <= tunnel.uF) { c = 1; tun = 1; } }
    return { h: h * c, c, tun };
  };
  const hf = (x, z) => f(x, z).h;
  hf.full = f;
  return hf;
}

// ------------------------------------------------------------------------------------------------ geometry helpers
/** sweep an open cross-section profile [[lat, y], ...] along samples [{ x, z, dx, dz, u }] -> BufferGeometry (+aU) */
function sweep(samples, profile, { vScale = 1, closed = false } = {}) {
  const n = samples.length, m = profile.length;
  const pos = [], uv = [], au = [], idx = [];
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const s = samples[i];
    if (i > 0) acc += Math.hypot(s.x - samples[i - 1].x, s.z - samples[i - 1].z);
    const lx = -s.dz, lz = s.dx;                       // outward lateral (left of travel for a CCW loop)
    for (let j = 0; j < m; j++) {
      const [lat, y] = profile[j];
      pos.push(s.x + lx * lat, y, s.z + lz * lat);
      uv.push(j / (m - 1), acc * vScale);
      au.push(s.u ?? 0);
    }
  }
  const rows = closed ? n : n - 1;
  for (let i = 0; i < rows; i++) {
    const i2 = (i + 1) % n;
    for (let j = 0; j < m - 1; j++) {
      const a = i * m + j, b = i * m + j + 1, c = i2 * m + j, d = i2 * m + j + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("aU", new THREE.Float32BufferAttribute(au, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const rectProfile = (cx, w, y0, y1) => [[cx + w / 2, y0], [cx + w / 2, y1], [cx - w / 2, y1], [cx - w / 2, y0]];
function polySamples(pts) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    return { x: p[0], z: p[1], dx: dx / l, dz: dz / l };
  });
}

// ------------------------------------------------------------------------------------------------ the style
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const P = spec.palette, K = spec.track;
  const textStyle = { font: spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const shadowed = (m, cast = true, recv = true) => { m.castShadow = cast; m.receiveShadow = recv; return m; };
  const std = (hex, o = {}) => new THREE.MeshStandardMaterial({ color: col(hex), roughness: 0.6, metalness: 0, ...o });
  const plastic = (hex) => new THREE.MeshPhysicalMaterial({ color: col(hex), roughness: 0.38, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.25 });

  // ---------------------------------------------------------------- board + terrain + backscene
  function board(tunnel) {
    const B = spec.board, T = spec.terrain;
    const g = new THREE.Group(); g.name = "board";
    const ply = woodTexture({ size: 512, boards: B.plyLayers, seed: 17, grainFreq: 9, grainWarp: 1.4, contrast: 0.35, dark: "#b07a45", mid: "#d6a86f", light: "#edc893", seam: "#8b5a31" });
    const plyMat = new THREE.MeshStandardMaterial({ map: ply, roughness: 0.75 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(B.w, B.thick, B.d), [plyMat, plyMat, std(P.flockDark), std("#5a4632"), plyMat, plyMat]);
    box.position.y = -B.thick / 2 - 0.002; box.receiveShadow = true; g.add(box);

    // terrain height field with vertex colours (flock greens, earth along the cuttings, rock on steep faces)
    const h = heightField(spec, tunnel);
    const nx = Math.round(B.w / T.res), nz = Math.round(B.d / T.res);
    const pos = new Float32Array((nx + 1) * (nz + 1) * 3), colr = new Float32Array((nx + 1) * (nz + 1) * 3);
    const cut = new Float32Array((nx + 1) * (nz + 1));
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = -B.w / 2 + (i / nx) * B.w, z = -B.d / 2 + (j / nz) * B.d, k = j * (nx + 1) + i;
      const F = h.full(x, z);
      pos[k * 3] = x; pos[k * 3 + 1] = F.h - 0.004; pos[k * 3 + 2] = z;
      cut[k] = F.tun ? 1 : F.c;
    }
    const idx = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    const nrm = geo.getAttribute("normal");
    const cA = col(P.flockDark), cB = col(P.flock), cC = col(P.flockLight), cE = col(P.earth), cR = col(P.rock), tmp = new THREE.Color();
    for (let k = 0; k < (nx + 1) * (nz + 1); k++) {
      const x = pos[k * 3], y = pos[k * 3 + 1], z = pos[k * 3 + 2];
      const n1 = fbm2(x * 1.7 + 11, z * 1.7 + 3, { seed: 7, octaves: 3 });
      const n2 = fbm2(x * 6.5, z * 6.5, { seed: 9, octaves: 2 });
      tmp.copy(cA).lerp(cB, clamp(n1 * 1.6 - 0.2)).lerp(cC, clamp((n2 - 0.55) * 2.2) * 0.6 + clamp(y / 2) * 0.25);
      const steep = clamp((0.8 - nrm.getY(k)) / 0.3);
      tmp.lerp(cE, steep * 0.28);
      tmp.lerp(cR, steep * steep * 0.15);
      tmp.lerp(cE, (1 - smoothstep(0.0, 0.35, cut[k])) * 0.8);
      colr[k * 3] = tmp.r; colr[k * 3 + 1] = tmp.g; colr[k * 3 + 2] = tmp.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colr, 3));
    const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
    terrain.name = "terrain"; terrain.receiveShadow = true; terrain.castShadow = true;
    g.add(terrain);

    // backscene: a painted sky board along the back edge
    const BS = spec.backscene;
    const BW = B.w + 2 * BS.wing;
    const W = 2048, Hc = Math.round(2048 * BS.h / BW);
    const cv = newCanvas(W, Hc), x = canvas2d(cv);
    const grad = x.createLinearGradient(0, 0, 0, Hc);
    grad.addColorStop(0, "#5aaee9"); grad.addColorStop(0.62, P.sky); grad.addColorStop(1, P.skyLow);
    x.fillStyle = grad; x.fillRect(0, 0, W, Hc);
    const r = rng(BS.seed);
    for (let i = 0; i < BS.clouds; i++) {
      const cx = r.range(0.04, 0.96) * W, cy = r.range(0.12, 0.5) * Hc, s = r.range(0.7, 1.3);
      for (let k = 0; k < 6; k++) {
        const px = cx + r.range(-90, 90) * s, py = cy + r.range(-18, 14) * s, rr = r.range(38, 70) * s;
        const gr = x.createRadialGradient(px, py, 0, px, py, rr);
        gr.addColorStop(0, "rgba(255,255,255,0.95)"); gr.addColorStop(0.6, "rgba(255,255,255,0.6)"); gr.addColorStop(1, "rgba(255,255,255,0)");
        x.fillStyle = gr; x.beginPath(); x.ellipse(px, py, rr * 1.5, rr, 0, 0, PI * 2); x.fill();
      }
    }
    // two bands of distant hills (painted, fixed seeded profile)
    const band = (y0, amp, colr, seed) => {
      const rb = rng(seed); const ph = [rb.range(0, 6), rb.range(0, 6), rb.range(0, 6)];
      x.fillStyle = colr; x.beginPath(); x.moveTo(0, Hc);
      for (let i = 0; i <= 64; i++) {
        const u = i / 64, yy = y0 - amp * (0.55 * Math.sin(u * 7 + ph[0]) + 0.3 * Math.sin(u * 17 + ph[1]) + 0.15 * Math.sin(u * 31 + ph[2]));
        x.lineTo(u * W, yy * Hc);
      }
      x.lineTo(W, Hc); x.closePath(); x.fill();
    };
    band(0.72, 0.08, "#9cc7a6", 3);
    band(0.84, 0.07, "#79b27c", 8);
    const sceneTex = canvasTexture(cv); sceneTex.wrapS = sceneTex.wrapT = THREE.ClampToEdgeWrapping;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(BW, BS.h), new THREE.MeshBasicMaterial({ map: sceneTex }));
    back.position.set(0, BS.h / 2 - 0.02, -B.d / 2 - 0.01); back.name = "backscene";
    g.add(back);
    g.userData.height = h;
    return g;
  }

  // ---------------------------------------------------------------- block ballast (tintable) + track
  const ballastTex = speckleTexture({ size: 256, density: 0.5, base: "#b3ada3", dot: ["#8a857c", "#d2cdc4", "#6f6a62"], radius: [1, 2.2], seed: 13, repeat: [1, 1] });
  ballastTex.wrapS = ballastTex.wrapT = THREE.RepeatWrapping;
  function ballastMaterial(name) {
    const U = { uTint: { value: col("#ffffff") }, uMix: { value: 0 }, uFill: { value: 0 }, uGlow: { value: 0 } };
    const m = new THREE.MeshStandardMaterial({ color: col("#ffffff"), map: ballastTex, roughness: 0.92, metalness: 0 });
    m.name = name;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = "attribute float aU;\nvarying float vU;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n  vU = aU;");
      sh.fragmentShader = "uniform vec3 uTint;\nuniform float uMix;\nuniform float uFill;\nuniform float uGlow;\nvarying float vU;\n" + sh.fragmentShader
        .replace("#include <color_fragment>", "#include <color_fragment>\n  float fillK = 1.0 - smoothstep(uFill - 0.02, uFill, vU);\n  float lumB = dot(diffuseColor.rgb, vec3(0.3333));\n  diffuseColor.rgb = mix(diffuseColor.rgb, uTint * (0.8 + 0.9 * (lumB - 0.4)), clamp(uMix * fillK, 0.0, 1.0));")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  totalEmissiveRadiance += uTint * uGlow * fillK;");
    };
    m.customProgramCacheKey = () => "model-railway-ballast";
    m.userData.U = U;
    return m;
  }

  function loopSamples(s0, s1, track) {
    const n = Math.max(2, Math.ceil((s1 - s0) / K.ds));
    const out = [];
    for (let i = 0; i <= n; i++) { const s = s0 + ((s1 - s0) * i) / n; const p = track.at(s); out.push({ ...p, u: i / n }); }
    return out;
  }

  // ---------------------------------------------------------------- trains (box-and-cylinder)
  function wheelGeo(r, w) { const g = new THREE.CylinderGeometry(r, r, w, 18); g.rotateX(PI / 2); return g; }
  function vehicle(kind, len, C) {
    const g = new THREE.Group();
    const W = spec.train.width, wr = spec.train.wheelR, railTop = K.bedTop + K.sleeperH + K.railH;
    const body = plastic(C.body), trim = plastic(C.trim), wheelM = std(C.wheel, { roughness: 0.45, metalness: 0.3 });
    const add = (geo, mat, x, y, z, cast = true) => { const m = shadowed(new THREE.Mesh(geo, mat), cast, true); m.position.set(x, y, z); g.add(m); return m; };
    const y0 = railTop;                       // wheel tread on the rail top
    const wheels = [];
    const wg = wheelGeo(wr, 0.05);
    const chassisY = y0 + wr + 0.03;
    add(new THREE.BoxGeometry(len * 0.96, 0.07, W * 0.82), materials.chassis, 0, chassisY, 0);
    if (kind === "loco") {
      for (const wx of [-0.3, 0.0, 0.3]) for (const sz of [-1, 1]) wheels.push(add(wg, wheelM, wx * len, y0 + wr, sz * (W * 0.42)));
      // boiler (cylinder along x), smokebox, chimney, dome, cab, roof, buffer beam, lamp
      const bR = 0.165, bL = len * 0.6, bx = len * 0.17;
      const boiler = new THREE.CylinderGeometry(bR, bR, bL, 28); boiler.rotateZ(PI / 2);
      add(boiler, body, bx, chassisY + 0.04 + bR, 0);
      const smoke = new THREE.CylinderGeometry(bR + 0.006, bR + 0.006, 0.09, 28); smoke.rotateZ(PI / 2);
      add(smoke, materials.chassis, bx + bL / 2 + 0.03, chassisY + 0.04 + bR, 0);
      for (const bx2 of [-0.12, 0.1]) { const band = new THREE.CylinderGeometry(bR + 0.008, bR + 0.008, 0.025, 28); band.rotateZ(PI / 2); add(band, materials.gold, bx + bx2, chassisY + 0.04 + bR, 0); }
      add(new THREE.CylinderGeometry(0.048, 0.056, 0.17, 16), materials.chassis, bx + bL / 2 - 0.08, chassisY + 0.04 + 2 * bR + 0.07, 0);
      add(new THREE.SphereGeometry(0.07, 18, 12, 0, PI * 2, 0, PI / 2), materials.gold, bx - 0.02, chassisY + 0.04 + 2 * bR - 0.01, 0);
      const cabL = len * 0.32, cabH = 0.42, cabX = -len / 2 + cabL / 2 + 0.02;
      add(new RoundedBoxGeometry(cabL, cabH, W * 0.96, 2, 0.02), body, cabX, chassisY + 0.035 + cabH / 2, 0);
      add(new RoundedBoxGeometry(cabL + 0.08, 0.045, W * 1.06, 2, 0.015), materials.roof, cabX, chassisY + 0.035 + cabH + 0.02, 0);
      for (const sz of [-1, 1]) add(new THREE.BoxGeometry(cabL * 0.5, 0.13, 0.012), materials.signalHead, cabX + 0.02, chassisY + 0.035 + cabH * 0.68, sz * (W * 0.485));
      add(new THREE.BoxGeometry(cabL * 0.82, 0.04, W * 0.98), trim, cabX, chassisY + 0.035 + cabH * 0.36, 0);
      add(new THREE.BoxGeometry(0.05, 0.1, W * 1.02), trim, len / 2 - 0.02, chassisY + 0.01, 0);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 16).rotateZ(PI / 2), new THREE.MeshStandardMaterial({ color: col("#fff6d8"), emissive: col("#fff1c0"), emissiveIntensity: 2.2 }));
      lamp.position.set(bx + bL / 2 + 0.085, chassisY + 0.04 + bR + 0.02, 0); g.add(lamp);
    } else {
      for (const wx of [-0.3, 0.3]) for (const sz of [-1, 1]) wheels.push(add(wg, wheelM, wx * len, y0 + wr, sz * (W * 0.42)));
      const bh = 0.36, by = chassisY + 0.04 + bh / 2;
      add(new RoundedBoxGeometry(len * 0.97, bh, W, 2, 0.03), body, 0, by, 0);
      // window band (cream / yellow) with dark panes, roof
      for (const sz of [-1, 1]) {
        add(new THREE.BoxGeometry(len * 0.86, 0.12, 0.01), trim, 0, by + 0.05, sz * (W / 2 + 0.004), false);
        for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(len * 0.15, 0.085, 0.01), materials.signalHead, (-0.33 + i * 0.22) * len, by + 0.05, sz * (W / 2 + 0.009), false);
      }
      const roof = new THREE.CylinderGeometry(W * 0.62, W * 0.62, len * 0.99, 24, 1, false, -PI * 0.27, PI * 0.54);
      roof.rotateZ(PI / 2); roof.rotateX(-PI / 2);
      const rm = add(roof, materials.roof, 0, by + bh / 2 - W * 0.62 * Math.cos(PI * 0.27) + 0.005, 0);
      rm.rotation.set(0, 0, 0);
    }
    g.userData.wheels = wheels;
    g.userData.len = len;
    return g;
  }
  function trainProp(tr, C) {
    const g = new THREE.Group(); g.name = `train-${tr.id}`;
    const vs = tr.vehicles.map((v, i) => { const m = vehicle(i === 0 ? "loco" : "coach", v.len, C); g.add(m); return { m, ...v }; });
    g.userData.update = (t, track) => {
      const sH = tr.m.s(t);
      for (const v of vs) {
        const a = track.at(sH - v.off - v.len * 0.18), b = track.at(sH - v.off - v.len * 0.82);
        v.m.position.set((a.x + b.x) / 2, 0, (a.z + b.z) / 2);
        v.m.rotation.y = Math.atan2(-(a.z - b.z), a.x - b.x);
        const ang = -(sH - v.off) / spec.train.wheelR;
        for (const w of v.m.userData.wheels) w.rotation.z = ang;
      }
    };
    return g;
  }

  // ---------------------------------------------------------------- signals
  const haloTex = blobTexture({ size: 128, stops: [[0, 1], [0.25, 0.7], [0.6, 0.18], [1, 0]] });
  const ringTex = (() => {
    const c = newCanvas(128, 128), x = canvas2d(c);
    const gr = x.createRadialGradient(64, 64, 40, 64, 64, 62);
    gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.55, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    const t = canvasTexture(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  })();
  function signal(k, track, s) {
    const S = spec.signal, g = new THREE.Group(); g.name = `signal-${k}`;
    const p = track.at(s), lx = -p.dz, lz = p.dx;
    g.position.set(p.x + lx * S.side, 0, p.z + lz * S.side);
    const inner = new THREE.Group(); g.add(inner);
    const add = (geo, mat, x, y, z, par = inner) => { const m = shadowed(new THREE.Mesh(geo, mat)); m.position.set(x, y, z); par.add(m); return m; };
    add(new THREE.CylinderGeometry(0.11, 0.13, 0.06, 18), materials.stone, 0, 0.03, 0);
    add(new THREE.CylinderGeometry(0.028, 0.034, S.post, 12), materials.signalPost, 0, S.post / 2, 0);
    // head faces the approaching train, turned towards the front of the layout so the lamps read from the front
    const head = new THREE.Group(); head.position.y = S.post + S.headH / 2 - 0.04; inner.add(head);
    const fx = -p.dx, fz = -p.dz + 1.0, fl = Math.hypot(fx, fz);
    head.rotation.y = Math.atan2(fx / fl, fz / fl);
    add(new RoundedBoxGeometry(S.headW, S.headH, S.headD, 3, 0.05), materials.signalHead, 0, 0, 0, head);
    const lampOn = [], lampHalo = [];
    [["red", 0.1], ["green", -0.1]].forEach(([c, y]) => {
      const hex = c === "red" ? P.signalRed : P.signalGreen;
      const m = new THREE.MeshStandardMaterial({ color: col(c === "red" ? "#3a0c08" : "#0a2a12"), emissive: col(hex), emissiveIntensity: 0, roughness: 0.25 });
      const lamp = add(new THREE.SphereGeometry(S.lamp, 20, 14), m, 0, y, S.headD / 2 - 0.01, head);
      lamp.castShadow = false;
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: col(hex), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
      halo.scale.setScalar(S.halo); halo.position.set(0, y, S.headD / 2 + 0.05); head.add(halo);
      lampOn.push(m); lampHalo.push(halo);
    });
    const ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex, color: col(P.signalRed), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
    ring.position.set(0, 0, S.headD / 2 + 0.06); head.add(ring);
    g.userData = { inner, lampOn, lampHalo, ring, head };
    return g;
  }

  // ---------------------------------------------------------------- tunnel portal (stone face with an arch, dark sleeve)
  function portal(track, s, outward) {
    const TU = spec.tunnel, g = new THREE.Group(); g.name = "portal";
    const p = track.at(s);
    g.position.set(p.x, 0, p.z);
    const dx = p.dx * outward, dz = p.dz * outward;               // face normal points out of the hill
    g.rotation.y = Math.atan2(dx, dz);
    const W = 2.0, Hh = TU.portalH, aw = TU.archW / 2, ah = TU.archH;
    const shape = new THREE.Shape();
    shape.moveTo(-W / 2, 0); shape.lineTo(W / 2, 0); shape.lineTo(W / 2 - 0.12, Hh * 0.82); shape.lineTo(TU.portalW / 2, Hh * 0.86);
    shape.lineTo(TU.portalW / 2, Hh); shape.lineTo(-TU.portalW / 2, Hh); shape.lineTo(-TU.portalW / 2, Hh * 0.86); shape.lineTo(-W / 2 + 0.12, Hh * 0.82); shape.lineTo(-W / 2, 0);
    const hole = new THREE.Path();
    hole.moveTo(-aw, 0.0); hole.lineTo(-aw, ah - aw); hole.absarc(0, ah - aw, aw, PI, 0, true); hole.lineTo(aw, 0.0); hole.lineTo(-aw, 0.0);
    shape.holes.push(hole);
    const face = new THREE.ExtrudeGeometry(shape, { depth: TU.depth, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1, curveSegments: 20 });
    face.translate(0, -0.01, -TU.depth);
    const stoneTex = speckleTexture({ size: 128, density: 0.25, base: "#c2b6a1", dot: ["#a69a86", "#d8cdb9"], radius: [2, 5], seed: 3, repeat: [3, 3] });
    const fm = shadowed(new THREE.Mesh(face, new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.9 })));
    g.add(fm);
    add2(new THREE.BoxGeometry(TU.portalW + 0.08, 0.07, TU.depth + 0.07), materials.stone, 0, Hh + 0.02, -TU.depth / 2);
    // keystone
    add2(new THREE.BoxGeometry(0.12, 0.16, 0.03), materials.stone, 0, ah + 0.02, 0.005);
    // the plug: a solid block behind the face. Its front (seen through the arch) is near-black and swallows the train;
    // its other faces are stone, so it also fills the notch between the face and the hill's cliff (pushed TU.plug inside)
    const dark = new THREE.Mesh(new THREE.BoxGeometry(TU.archW + 0.06, ah + 0.05, 0.03), new THREE.MeshBasicMaterial({ color: col("#0b0c0e") }));
    dark.position.set(0, (ah + 0.05) / 2 - 0.01, -TU.depth - 0.017);
    g.add(dark);
    const plug = shadowed(new THREE.Mesh(new THREE.BoxGeometry(1.5, Hh * 0.96, TU.plug - 0.035), materials.stone));
    plug.position.set(0, (Hh * 0.96) / 2 - 0.01, -TU.depth - 0.035 - (TU.plug - 0.035) / 2);
    g.add(plug);
    function add2(geo, mat, x, y, z) { const m = shadowed(new THREE.Mesh(geo, mat)); m.position.set(x, y, z); g.add(m); return m; }
    return g;
  }

  // ---------------------------------------------------------------- scenery: trees, houses, pond, platform
  function scenery(h, avoid) {
    const g = new THREE.Group(); g.name = "scenery";
    const TR = spec.trees, B = spec.board, r = rng(TR.seed);
    const pts = [];
    let tries = 0;
    while (pts.length < TR.count && tries++ < 6000) {
      const x = r.range(-B.w / 2 + 0.3, B.w / 2 - 0.3), z = r.range(-B.d / 2 + 0.3, B.d / 2 - 0.3);
      if (trackDistance(K, x, z) < TR.minTrack) continue;
      if (avoid(x, z)) continue;
      const y = h(x, z);
      if (!r.chance(0.18 + clamp(y / 0.9) * 0.82)) continue;
      if (pts.some((p) => (p[0] - x) ** 2 + (p[1] - z) ** 2 < 0.09)) continue;
      pts.push([x, z, y, r.range(TR.scale[0], TR.scale[1]), r.chance(0.55) ? 1 : 0, r.next()]);
    }
    const conifer = mergeGeometries([new THREE.ConeGeometry(0.2, 0.42, 9).translate(0, 0.36, 0), new THREE.ConeGeometry(0.15, 0.34, 9).translate(0, 0.56, 0)]);
    const broad = new THREE.IcosahedronGeometry(0.22, 1).translate(0, 0.4, 0);
    const trunk = new THREE.CylinderGeometry(0.03, 0.04, 0.24, 7).translate(0, 0.12, 0);
    const greens = ["#2f8a3a", "#3f9e3a", "#57ad3c", "#287a43", "#6dbb45"].map(col);
    const mk = (geo, mat, list) => { const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); im.count = list.length; im.castShadow = true; im.receiveShadow = true; return im; };
    const cl = pts.filter((p) => p[4] === 1), bl = pts.filter((p) => p[4] === 0);
    const cM = mk(conifer, new THREE.MeshStandardMaterial({ color: col("#ffffff"), roughness: 0.85, flatShading: true }), cl);
    const bM = mk(broad, new THREE.MeshStandardMaterial({ color: col("#ffffff"), roughness: 0.85, flatShading: true }), bl);
    const tM = mk(trunk, materials.trunk, pts);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
    pts.forEach((p, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p[5] * PI * 2); sv.setScalar(p[3]); pv.set(p[0], p[2] - 0.01, p[1]);
      m4.compose(pv, q, sv); tM.setMatrixAt(i, m4);
    });
    cl.forEach((p, i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p[5] * PI * 2); sv.setScalar(p[3]); pv.set(p[0], p[2] - 0.01, p[1]); m4.compose(pv, q, sv); cM.setMatrixAt(i, m4); cM.setColorAt(i, greens[Math.floor(p[5] * 5) % 5]); });
    bl.forEach((p, i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p[5] * PI * 2); sv.set(p[3], p[3] * 0.95, p[3]); pv.set(p[0], p[2] - 0.01, p[1]); m4.compose(pv, q, sv); bM.setMatrixAt(i, m4); bM.setColorAt(i, greens[(Math.floor(p[5] * 7) + 2) % 5]); });
    g.add(tM, cM, bM);
    g.userData.trees = pts;
    return g;
  }
  function house(x, z, y, rot, wallHex, roofMat, w = 0.62, d = 0.46, hh = 0.36) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot;
    const wall = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), std(wallHex, { roughness: 0.8 }))); wall.position.y = hh / 2; g.add(wall);
    const tri = new THREE.Shape(); tri.moveTo(-d * 0.58, 0); tri.lineTo(d * 0.58, 0); tri.lineTo(0, d * 0.5); tri.lineTo(-d * 0.58, 0);
    const roofG = new THREE.ExtrudeGeometry(tri, { depth: w * 1.1, bevelEnabled: false });
    roofG.translate(0, 0, -w * 0.55); roofG.rotateY(PI / 2);
    const roof = shadowed(new THREE.Mesh(roofG, roofMat)); roof.position.y = hh; g.add(roof);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.17, 0.01), materials.chassis); door.position.set(w * 0.2, 0.085, d / 2 + 0.005); g.add(door);
    for (const wx of [-0.18, 0.02]) { const win = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.01), std("#7fb6e6", { roughness: 0.2 })); win.position.set(wx * w * 1.6, hh * 0.62, d / 2 + 0.005); g.add(win); }
    const chim = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.18, 0.07), std("#a4523a"))); chim.position.set(-w * 0.28, hh + d * 0.32, 0); g.add(chim);
    return g;
  }

  // ---------------------------------------------------------------- the layout (everything that reads the plan)
  function layout(plan, o = {}) {
    const track = plan.track, L = plan.L;
    const root = new THREE.Group(); root.name = "layout";
    const inset = spec.tunnel.depth + spec.tunnel.plug + 0.02;           // the hill's cliff sits behind the plug
    const tunnel = { uB: (o.portals.back + inset - (2 * K.straight + PI * K.R)) / K.R, uF: (o.portals.front - inset - (2 * K.straight + PI * K.R)) / K.R };
    const bd = board(tunnel); root.add(bd);
    const h = bd.userData.height;

    // ---- main loop: four block ballast meshes (closed loop cut at the joints)
    const prof = [[K.bedBase / 2, -0.004], [K.bedW / 2, K.bedTop], [-K.bedW / 2, K.bedTop], [-K.bedBase / 2, -0.004]];
    const blocks = [];
    for (let k = 0; k < 4; k++) {
      const a = plan.J[k]; let b = plan.J[(k + 1) % 4]; if (b <= a) b += L;
      const geo = sweep(loopSamples(a, b, track), prof, { vScale: 1.6 });
      const mat = ballastMaterial(`ballast-${k}`);
      const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.name = `block-${k}`;
      root.add(m); blocks.push(m);
    }
    // rails + sleepers along the loop
    const railY0 = K.bedTop + K.sleeperH, railY1 = railY0 + K.railH;
    const full = loopSamples(0, L, track).slice(0, -1);
    for (const sgn of [-1, 1]) {
      const rg = sweep(full, rectProfile(sgn * K.gauge / 2, K.railW, railY0, railY1), { closed: true });
      root.add(shadowed(new THREE.Mesh(rg, materials.rail), true, true));
    }
    const nSl = Math.floor(L / K.sleeperStep);
    const slGeo = new THREE.BoxGeometry(K.sleeperD, K.sleeperH, K.sleeperW);
    // passing loop (decorative): ballast, rails, sleepers
    const lp = passingLoopPoints(spec, 0.04);
    let lpLen = 0; for (let i = 1; i < lp.length; i++) lpLen += Math.hypot(lp[i][0] - lp[i - 1][0], lp[i][1] - lp[i - 1][1]);
    const nSl2 = Math.floor(lpLen / K.sleeperStep);
    const sl = new THREE.InstancedMesh(slGeo, materials.sleeper, nSl + nSl2); sl.receiveShadow = true; sl.castShadow = false;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < nSl; i++) {
      const p = track.at((i + 0.5) * (L / nSl));
      q.setFromAxisAngle(up, Math.atan2(-p.dz, p.dx)); pv.set(p.x, K.bedTop + K.sleeperH / 2, p.z);
      m4.compose(pv, q, one); sl.setMatrixAt(i, m4);
    }
    const lps = polySamples(lp);
    const lpBallast = sweep(lps, prof.map(([a, y]) => [a, y - 0.006]), { vScale: 1.6 });
    root.add(shadowed(new THREE.Mesh(lpBallast, new THREE.MeshStandardMaterial({ map: ballastTex, roughness: 0.92, color: col("#d8d4cc") })), false, true));
    for (const sgn of [-1, 1]) root.add(shadowed(new THREE.Mesh(sweep(lps, rectProfile(sgn * K.gauge / 2, K.railW, railY0 - 0.002, railY1 - 0.002)), materials.rail), true, true));
    {
      let acc = 0, next = K.sleeperStep / 2, j = 0;
      for (let i = 1; i < lps.length && j < nSl2; i++) {
        const d = Math.hypot(lps[i].x - lps[i - 1].x, lps[i].z - lps[i - 1].z);
        while (acc + d >= next && j < nSl2) {
          const u = (next - acc) / d, x = lps[i - 1].x + (lps[i].x - lps[i - 1].x) * u, z = lps[i - 1].z + (lps[i].z - lps[i - 1].z) * u;
          q.setFromAxisAngle(up, Math.atan2(-lps[i].dz, lps[i].dx)); pv.set(x, K.bedTop + K.sleeperH / 2 - 0.003, z);
          m4.compose(pv, q, one); sl.setMatrixAt(nSl + j, m4); j++; next += K.sleeperStep;
        }
        acc += d;
      }
      sl.count = nSl + j;
    }
    root.add(sl);
    // platform + shelter between the passing loop and the loop centre
    const plat = shadowed(new THREE.Mesh(new RoundedBoxGeometry(2.5, 0.12, 0.4, 2, 0.02), materials.platform)); plat.position.set(-0.1, 0.06, K.R + spec.passingLoop.offset - 0.47); root.add(plat);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.006, 0.04), std("#fff7d6")); edge.position.set(-0.1, 0.123, K.R + spec.passingLoop.offset - 0.29); root.add(edge);
    const shelter = new THREE.Group(); shelter.position.set(0.45, 0.12, K.R + spec.passingLoop.offset - 0.52);
    for (const sx of [-0.25, 0.25]) { const pst = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 8), materials.signalPost)); pst.position.set(sx, 0.15, 0.08); shelter.add(pst); }
    const back = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.28, 0.03), std("#e2a33b"))); back.position.set(0, 0.14, -0.1); shelter.add(back);
    const sroof = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.03, 0.32), materials.roofRed)); sroof.position.set(0, 0.31, 0); sroof.rotation.x = -0.12; shelter.add(sroof);
    root.add(shelter);

    // ---- joints: white insulated-joint plates + a signal at every joint
    const joints = [], signals = [];
    for (let k = 0; k < 4; k++) {
      const p = track.at(plan.J[k]);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.014, K.bedBase + 0.05), std("#f4f4f0"));
      plate.position.set(p.x, K.bedTop + 0.006, p.z); plate.rotation.y = Math.atan2(-p.dz, p.dx);
      root.add(plate); joints.push(plate);
      const sg = signal(k, track, plan.J[k]); root.add(sg); signals.push(sg);
    }

    // ---- tunnel portals
    root.add(portal(track, o.portals.back, -1));
    root.add(portal(track, o.portals.front, 1));

    // ---- scenery
    const zLoop = K.R + spec.passingLoop.offset;
    const housesAt = [[4.75, -2.55, 0.35], [-0.6, -2.85, -0.2], [2.35, 0.25, 0.1], [5.1, 1.9, -0.4]];
    const avoid = (x, z) => {
      if (Math.abs(x) < 2.6 && z > zLoop - 0.85 && z < K.R + 0.7) return true;                 // passing loop + platform
      if (Math.abs(x) < 3.2 && z > -1.25 && z < 0.95) return true;                              // keep the loop centre low (sightlines)
      if (x > -4.4 && x < 3.4 && z > K.R + 0.35) return true;                                    // beat-1 tracking shot looks across here
      if (housesAt.some(([hx, hz]) => (x - hx) ** 2 + (z - hz) ** 2 < 0.3)) return true;
      if (Math.hypot((x - spec.pond.x) / spec.pond.rx, (z - spec.pond.z) / spec.pond.rz) < 1.5) return true;
      if (Math.abs(z) < 2.3 && x < -2.9 && x > -3.9 && Math.abs(Math.abs(z) - K.R) < 1.1) return true;   // in front of the portals
      for (const k of [0, 1, 2, 3]) { const p = track.at(plan.J[k]); const sx = p.x - p.dz * spec.signal.side, sz = p.z + p.dx * spec.signal.side; if ((x - sx) ** 2 + (z - sz) ** 2 < 0.25) return true; }
      return false;
    };
    root.add(scenery(h, avoid));
    const hm = [materials.roofRed, materials.roofSlate, materials.roofRed, materials.roofSlate];
    const hw = ["#fbf3e3", "#ffe1a8", "#f6d6d0", "#e8f0f7"];
    housesAt.forEach(([x, z, rot], i) => root.add(house(x, z, h(x, z) - 0.02, rot, hw[i], hm[i])));
    const PO = spec.pond; const pond = new THREE.Mesh(new THREE.CircleGeometry(1, 40), materials.water); pond.scale.set(PO.rx, PO.rz, 1); pond.rotation.x = -PI / 2; pond.position.set(PO.x, 0.012, PO.z); pond.receiveShadow = true; root.add(pond);

    // ---- trains
    const trains = plan.trains.map((tr) => { const t = trainProp(tr, spec.train[tr.id]); root.add(t); return t; });

    // ---- per-frame state from the plan
    const TT = spec.tint, cBlock = P.blocks.map(col), cTrain = [col(spec.train.red.body), col(spec.train.blue.body)];
    const cBallast = col(P.ballast), cTmp = new THREE.Color(), cOcc = new THREE.Color();
    const sigPop = (t, k) => { const t0 = plan.reveal[k].t + 0.12; return t < t0 ? 0 : ease.outBack(clamp((t - t0) / 0.38)); };
    root.userData.update = (t) => {
      // trains
      trains.forEach((tg) => tg.userData.update(t, track));
      // block tints
      const mode = smoothstep(plan.mode, plan.mode + 0.45, t);
      for (let k = 0; k < 4; k++) {
        const U = blocks[k].material.userData.U;
        const r0 = plan.reveal[k].t, fill = clamp((t - r0) / 0.42), on = t >= r0 ? 1 : 0;
        // reveal state: block colour, filling along the block
        let mixA = on, glowA = TT.revealGlow * on;
        // occupancy state: faint own tint when free, the holding train's colour when occupied
        const oR = plan.occLevel(k, 0, t), oB = plan.occLevel(k, 1, t), occ = Math.max(oR, oB);
        cOcc.copy(cBlock[k]).lerp(cBallast, 1 - TT.freeMix);
        if (occ > 0) cOcc.lerp(cTrain[oR >= oB ? 0 : 1], occ);
        const mixB = 1, glowB = TT.occGlow * occ + TT.freeGlow;
        cTmp.copy(cBlock[k]).lerp(cOcc, mode);
        U.uTint.value.copy(cTmp);
        U.uMix.value = mixA + (mixB - mixA) * mode;
        U.uGlow.value = glowA + (glowB - glowA) * mode;
        U.uFill.value = mode > 0 ? 1.05 : fill * 1.05;
      }
      // joints + signals
      for (let k = 0; k < 4; k++) {
        const pop = sigPop(t, k);
        joints[k].scale.set(1, Math.max(0.001, pop), Math.max(0.001, pop)); joints[k].visible = pop > 0.001;
        const sg = signals[k];
        sg.visible = pop > 0.001;
        sg.userData.inner.scale.setScalar(Math.max(0.001, pop));
        const red = plan.redLevel(k, t);
        const [mr, mg] = sg.userData.lampOn, [hr, hg] = sg.userData.lampHalo;
        mr.emissiveIntensity = spec.signal.emit * red; mg.emissiveIntensity = spec.signal.emit * (1 - red);
        hr.material.opacity = 0.85 * red; hg.material.opacity = 0.85 * (1 - red);
        const since = plan.sinceChange(k, t), ring = sg.userData.ring;
        const live = t >= plan.reveal[k].t + 0.5 && since < 0.55;
        if (live) {
          const u = since / 0.55;
          ring.visible = true; ring.material.opacity = (1 - u) * 0.95;
          ring.scale.setScalar(0.2 + 0.9 * ease.outCubic(u));
          ring.material.color.set(red > 0.5 ? P.signalRed : P.signalGreen);
          ring.position.y = red > 0.5 ? 0.1 : -0.1;
        } else { ring.visible = false; ring.material.opacity = 0; }
      }
    };
    root.userData.blocks = blocks; root.userData.signals = signals; root.userData.trains = trains;
    return root;
  }

  // ---------------------------------------------------------------- overlay caption: a vertical roll
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.maxW + 40, Hp = Q.h + 28;
    const font = `${Q.weight} ${Math.round(Q.cap / Q.capRatio)}px ${Q.font}`;
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const widths = new Map();
    const widthOf = (s) => { if (!s) return 0; if (!widths.has(s)) { mx.font = font; widths.set(s, Math.ceil(mx.measureText(s).width)); } return widths.get(s); };
    const pad = Math.round(Q.h * 0.26), ic = Math.round(Q.h * 0.3);
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const pw = Math.min(W - 16, pad + ic + pad + st.w + pad), ph = Q.h, ox = 6, oy = 6;
      x.fillStyle = "rgba(20,24,30,0.32)"; x.beginPath(); x.roundRect(ox + 4, oy + 8, pw, ph, 16); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 16); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 4; x.beginPath(); x.roundRect(ox + 7, oy + 7, pw - 14, ph - 14, 10); x.stroke();
      // icon: a two-lamp signal head
      const ix = ox + pad, iy = oy + (ph - ic * 2.1) / 2;
      x.fillStyle = "#0d1016"; x.beginPath(); x.roundRect(ix - 4, iy - 4, ic + 8, ic * 2.1 + 8, 10); x.fill();
      x.fillStyle = P.signalRed; x.beginPath(); x.arc(ix + ic / 2, iy + ic * 0.5, ic * 0.38, 0, PI * 2); x.fill();
      x.fillStyle = P.signalGreen; x.beginPath(); x.arc(ix + ic / 2, iy + ic * 1.6, ic * 0.38, 0, PI * 2); x.fill();
      // text: a split-flap flip — the old label folds shut (u < .5), then the new one unfolds; one label at any instant
      const tx = ox + pad + ic + pad, ty = oy + Math.round(ph / 2) + 3;
      const showB = st.b && st.e >= 0.5, k = st.b ? Math.abs(1 - 2 * st.e) : 1;
      x.save(); x.beginPath(); x.rect(tx - 4, oy + 9, pw - (tx - ox) - 10, ph - 18); x.clip();
      x.translate(0, ty); x.scale(1, Math.max(0.04, k)); x.translate(0, -ty);
      x.font = font; x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      x.fillText(showB ? st.b : st.a, tx, ty);
      x.restore();
      if (st.b && k < 0.98) { x.fillStyle = "rgba(255,255,255,0.35)"; x.fillRect(tx - 4, ty - 2, pw - (tx - ox) - 14, 3); }
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.x, Q.y);
    mesh.userData.show = (Lb) => {
      const u = Math.round(clamp(Lb.u) * 1000) / 1000;
      const b = u > 0 ? Lb.b : "";
      const e = b ? Math.round(ease.inOutSine(u) * 1000) / 1000 : 0;
      const wa = widthOf(Lb.a), wb = b ? widthOf(b) : wa;
      mesh.userData.set({ a: Lb.a, b, e, w: e >= 0.5 ? wb : wa });
      mesh.userData.opacity(1);
    };
    mesh.userData.plateWidth = (s) => pad + ic + pad + widthOf(s) + pad;
    return mesh;
  }

  const props = { board, layout, caption, signal, portal, house };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera,
    props, factories: {}, sfx: spec.sfx, plan: timetable, helpers: { trackDistance, heightField, passingLoopPoints },
  };
}
