// styles/ticker-tape/style.js — "Ticker Tape" (style contract, kit-api §3).
//
// One plan (tape.js) drives everything: the tape is two ribbon meshes (the moving drape: reel -> head -> bar -> roller
// -> fall, and the still heap in the basket) sharing ONE paper material whose fragment shader looks up each character
// in a DataTexture and its glyph in a 5x7 glyph atlas (kit/bitmapfont FONT_5X7, the split-flap atlas pattern), so the
// whole printed tape is one draw call per mesh and nothing is redrawn per frame. A letter is inked when its paper
// coordinate has passed the head (m_k <= F(t)). The type wheel's rotation, the platen, the armature and the wire's
// pulses all read the same plan. The scene calls userData.update(t) on each prop; props never animate themselves.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { canvasTexture, noiseTexture, woodTexture, uploadTexture } from "../../kit/textures.js";
import { fresnelGlass } from "../../kit/materials.js";
import { clamp, ease, hash01 } from "../../kit/time.js";
import * as tape from "./tape.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const lathe = (pts, segs = 96) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), segs);

/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, TS = spec.tape, GEO = tape.GEOM;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const shadow = (o, cast = true, recv = true) => { o.traverse((c) => { if (c.isMesh) { c.castShadow = cast; c.receiveShadow = recv; } }); return o; };

  // ================================================================ glyph atlas (5x7 cells, inked dots joined into strokes)
  function glyphAtlas() {
    const [cw, ch] = TS.cellPx, cols = 8, rows = Math.ceil(tape.NG / cols);
    const c = newCanvas(cols * cw, rows * ch), x = canvas2d(c);
    x.fillStyle = "#000"; x.fillRect(0, 0, c.width, c.height);
    const dpx = cw * (GEO.dot / GEO.pitch);                 // px per 5x7 cell
    const ox0 = (cw - 5 * dpx) / 2, oy0 = (ch - 7 * dpx) / 2;
    tape.GLYPHS.forEach((rowsG, g) => {
      if (!rowsG || g === 0) return;
      const ox = (g % cols) * cw + ox0, oy = Math.floor(g / cols) * ch + oy0;
      for (let r = 0; r < 7; r++) for (let q = 0; q < 5; q++) {
        if (rowsG[r][q] !== "#") continue;
        const a = 1 - TS.inkMottle * hash01(g, r, q, 138) * 0.5;
        const s = dpx * (0.5 + TS.inkSpread);
        x.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
        x.beginPath(); x.roundRect(ox + (q + 0.5) * dpx - s / 2, oy + (r + 0.5) * dpx - s / 2, s, s, s * 0.28); x.fill();
      }
    });
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.NoColorSpace;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.anisotropy = 8;
    return { tex, canvas: c, cols, rows, cw, ch };
  }
  const atlas = glyphAtlas();

  // ================================================================ paper material (shared by the drape and the heap)
  /** paperMaterial(plan, { mode: "drape" | "heap" }) — m = F(t) - s on the drape, m = u on the heap */
  function paperMaterial(plan, mode) {
    const chars = new THREE.DataTexture(new Uint8Array(plan.glyph), plan.N, 1, THREE.RedFormat, THREE.UnsignedByteType);
    chars.minFilter = chars.magFilter = THREE.NearestFilter; chars.generateMipmaps = false; chars.needsUpdate = true;
    const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1, metalness: 0, side: THREE.DoubleSide, envMapIntensity: TS.env });
    m.name = `paper-${mode}`;
    const U = {
      uAtlas: { value: atlas.tex }, uChars: { value: chars },
      uF: { value: plan.F(0) }, uMode: { value: new THREE.Vector2(mode === "drape" ? -1 : 1, mode === "drape" ? plan.F(0) : 0) },
      uPitch: { value: GEO.pitch }, uGV: { value: TS.glyphV }, uW: { value: GEO.W }, uN: { value: plan.N },
      uAtl: { value: new THREE.Vector2(atlas.cols, atlas.rows) },
      uPaper: { value: lin(P.paper) }, uPaperEdge: { value: lin(P.paperEdge) }, uInk: { value: lin(P.ink) },
      uTS: { value: new THREE.Vector4(TS.fibre, TS.edgeShade, plan.v, TS.fresh) },
    };
    m.userData.tape = U;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec2 aTape;\nvarying vec2 vTape;")
        .replace("#include <uv_vertex>", "#include <uv_vertex>\nvTape = aTape;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
varying vec2 vTape;
uniform sampler2D uAtlas; uniform sampler2D uChars;
uniform float uF, uPitch, uGV, uW, uN; uniform vec2 uMode, uAtl;
uniform vec3 uPaper, uPaperEdge, uInk; uniform vec4 uTS;
float tHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
        .replace("#include <map_fragment>", `
  // every pixel runs the same code: derivatives first, selections arithmetic (style-authoring §5)
  float tm = uMode.y + uMode.x * vTape.x;                // paper coordinate (m)
  float tq = tm / uPitch;
  float tk = floor(tq);
  float tfx = tq - tk;
  float tfy = (vTape.y + 0.5 * uGV) / uGV;
  vec2 gx = vec2(dFdx(tq) / uAtl.x, dFdx(tfy) / uAtl.y), gy = vec2(dFdy(tq) / uAtl.x, dFdy(tfy) / uAtl.y);
  float tg = floor(texture2D(uChars, vec2((clamp(tk, 0.0, uN - 1.0) + 0.5) / uN, 0.5)).r * 255.0 + 0.5);
  vec2 tcell = vec2(mod(tg, uAtl.x), floor(tg / uAtl.x));
  vec2 tuv = vec2((tcell.x + clamp(tfx, 0.0, 1.0)) / uAtl.x, 1.0 - (tcell.y + 1.0 - clamp(tfy, 0.0, 1.0)) / uAtl.y);
  float tInk = textureGrad(uAtlas, tuv, gx, gy).r;
  float tPrinted = step((tk + 0.5) * uPitch, uF + 1e-5) * step(0.0, tk) * step(tk, uN - 1.0);
  float tIn = step(0.0, tfy) * step(tfy, 1.0);
  float tFront = gl_FrontFacing ? 1.0 : 0.0;
  float tAge = (uF - (tk + 0.5) * uPitch) / max(uTS.z, 1e-4);   // seconds since this letter was stamped
  float tFresh = 1.0 - smoothstep(0.0, uTS.w, tAge);
  float tA = smoothstep(0.12, 0.62, tInk) * tPrinted * tIn * tFront;   // opaque strokes, soft (filtered) edges
  float tEdge = smoothstep(0.32, 0.5, abs(vTape.y) / uW);
  float tFib = (tHash(floor(vec2(tm * 900.0, vTape.y * 300.0))) - 0.5) * uTS.x;
  vec3 tPaper = mix(uPaper, uPaperEdge, tEdge * uTS.y * 4.0) * (1.0 + tFib) * mix(0.9, 1.0, tFront);
  diffuseColor.rgb *= mix(tPaper, uInk * (1.0 - 0.35 * tFresh), clamp(tA, 0.0, 1.0));`);
    };
    m.customProgramCacheKey = () => `ticker-paper-${mode}`;
    return m;
  }

  /** ribbon(nSamples) -> mesh with a writer: set(i, p, b, u, w) per sample; edges at w = +-W/2 along b */
  function ribbon(n, material, increasingM) {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 2 * 3), nor = new Float32Array(n * 2 * 3), at = new Float32Array(n * 2 * 2);
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aTape", new THREE.BufferAttribute(at, 2).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < n - 1; i++) {
      const a = 2 * i, b = 2 * i + 1, c = 2 * i + 2, d = 2 * i + 3;   // a,c on -W/2; b,d on +W/2
      if (increasingM) idx.push(a, c, d, a, d, b); else idx.push(a, d, c, a, b, d);
    }
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, material);
    mesh.frustumCulled = false;
    return mesh;
  }
  function writeRibbon(g, pts, bins, us, sgn) {
    // pts/bins: arrays of [x,y,z]; us: paper u per sample; sgn: +1 when samples run toward increasing m
    const pos = g.attributes.position.array, nor = g.attributes.normal.array, at = g.attributes.aTape.array, hw = GEO.W / 2;
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p = pts[i], b = bins[i];
      const pa = pts[Math.max(0, i - 1)], pb = pts[Math.min(n - 1, i + 1)];
      const T = tape.v3.nrm(tape.v3.mul(tape.v3.sub(pb, pa), sgn));
      const N = tape.v3.nrm(tape.v3.cross(T, b));
      for (let e = 0; e < 2; e++) {
        const w = e ? hw : -hw, j = 2 * i + e;
        pos[3 * j] = p[0] + b[0] * w; pos[3 * j + 1] = p[1] + b[1] * w; pos[3 * j + 2] = p[2] + b[2] * w;
        nor[3 * j] = N[0]; nor[3 * j + 1] = N[1]; nor[3 * j + 2] = N[2];
        at[2 * j] = us[i]; at[2 * j + 1] = w;
      }
    }
    g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true; g.attributes.aTape.needsUpdate = true;
  }

  /** tapeRun(plan) -> group { drape, heap }; userData.update(t) */
  function tapeRun(plan) {
    const g = new THREE.Group(); g.name = "tape";
    const ds = 0.005;
    const sList = [];
    for (let s = -plan.LUP; s < plan.LD - 1e-9; s += ds) sList.push(s);
    sList.push(plan.LD);
    const drapeMat = paperMaterial(plan, "drape"), heapMat = paperMaterial(plan, "heap");
    const drape = ribbon(sList.length, drapeMat, false); drape.name = "tapeDrape";
    const H = plan.heap;
    const heap = ribbon(H.n, heapMat, true); heap.name = "tapeHeap";
    // the heap is static: write it once from the table
    const hp = [], hb = [], hu = [];
    for (let i = 0; i < H.n; i++) { hp.push([H.pos[3 * i], H.pos[3 * i + 1], H.pos[3 * i + 2]]); hb.push([H.bin[3 * i], H.bin[3 * i + 1], H.bin[3 * i + 2]]); hu.push(i * H.dm); }
    writeRibbon(heap.geometry, hp, hb, hu, 1);
    const heapBase = Float32Array.from(heap.geometry.attributes.position.array);
    const heapUBase = Float32Array.from(heap.geometry.attributes.aTape.array);
    shadow(drape); shadow(heap);
    g.add(drape, heap);
    g.userData = {
      drape, heap,
      update(t) {
        const F = plan.F(t);
        drapeMat.userData.tape.uF.value = F; drapeMat.userData.tape.uMode.value.set(-1, F);
        heapMat.userData.tape.uF.value = F;
        const land = tape.drapeLanding(plan, t);
        const pts = [], bins = [];
        for (const s of sList) { const f = tape.drapeFrame(plan, s, t, land); pts.push(f.p); bins.push(f.b); }
        writeRibbon(drape.geometry, pts, bins, sList, -1);
        // heap: draw up to the newest point; the last sample is moved onto it exactly (restored from the table first)
        const mt = plan.Mtop(t), i1 = Math.min(H.n - 1, Math.floor(mt / H.dm) + 1);
        const pa = heap.geometry.attributes.position.array, ua = heap.geometry.attributes.aTape.array;
        pa.set(heapBase); ua.set(heapUBase);
        const hw = GEO.W / 2;
        for (let e = 0; e < 2; e++) {
          const w = e ? hw : -hw, j = 2 * i1 + e;
          pa[3 * j] = land.p[0] + land.b[0] * w; pa[3 * j + 1] = land.p[1] + land.b[1] * w; pa[3 * j + 2] = land.p[2] + land.b[2] * w;
          ua[2 * j] = mt;
        }
        heap.geometry.attributes.position.needsUpdate = true; heap.geometry.attributes.aTape.needsUpdate = true;
        heap.geometry.setDrawRange(0, i1 * 6);
      },
    };
    return g;
  }

  // ================================================================ the room: leather-topped desk + wall
  function room() {
    const R = spec.room;
    const g = new THREE.Group(); g.name = "room";
    const leather = noiseTexture({ size: 256, scale: 7, octaves: 4, seed: 138, colorA: "#285e43", colorB: "#367a57", contrast: 0.8, repeat: [7, 4.5] });
    const deskMat = materials.desk.clone(); deskMat.map = leather; deskMat.name = "leather";
    const top = new THREE.Mesh(new THREE.BoxGeometry(R.deskW, R.deskT, R.deskD), [materials.deskEdge, materials.deskEdge, deskMat, materials.deskEdge, materials.deskEdge, materials.deskEdge]);
    top.position.set(-0.3, -R.deskT / 2, 0.25); top.receiveShadow = true; top.name = "desk";
    g.add(top);
    // gold tooling: a double rule inset from the leather's edge
    const tool = new THREE.MeshStandardMaterial({ color: P.tooling, roughness: 0.4, metalness: 0.8 }); tool.name = "tooling";
    const bw = R.deskW - 2 * R.border.inset, bd = R.deskD - 2 * R.border.inset;
    for (const k of [0, 1]) {
      const o = k * 0.03, wv = R.border.width;
      for (const [w, d, x, z] of [[bw - 2 * o, wv, 0, -bd / 2 + o], [bw - 2 * o, wv, 0, bd / 2 - o], [wv, bd - 2 * o, -bw / 2 + o, 0], [wv, bd - 2 * o, bw / 2 - o, 0]]) {
        const r = new THREE.Mesh(new THREE.PlaneGeometry(w, d), tool);
        r.rotation.x = -Math.PI / 2; r.position.set(-0.3 + x, 0.0008, 0.25 + z); r.receiveShadow = true;
        g.add(r);
      }
    }
    const wallMat = materials.wall.clone(); wallMat.name = "wall";
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(R.wallW, R.wallH), wallMat);
    wall.position.set(-0.3, R.wallH / 2 - 0.6, R.wallZ); wall.receiveShadow = true; wall.name = "wall";
    g.add(wall);
    return g;
  }

  // ================================================================ the machine: plinth, bell, wheel, coils, platen
  function typeWheelTexture() {
    const NG = tape.NG, cw = 80, chh = 96;
    const c = newCanvas(NG * cw, chh), x = canvas2d(c);
    x.fillStyle = P.brass; x.fillRect(0, 0, c.width, chh);
    const bump = newCanvas(NG * cw, chh), bx = canvas2d(bump);
    bx.fillStyle = "#000"; bx.fillRect(0, 0, bump.width, chh);
    const dpx = 9.2;
    for (let g = 0; g < NG; g++) {
      // a raised type face per slot (darker pad), the glyph mirrored and inked violet-black
      const cx = (g + 0.5) * cw;
      x.fillStyle = "#b88a3c"; x.fillRect(cx - cw * 0.42, 8, cw * 0.84, chh - 16);
      bx.fillStyle = "#666"; bx.fillRect(cx - cw * 0.42, 8, cw * 0.84, chh - 16);
      const rowsG = tape.GLYPHS[g];
      if (!rowsG || g === 0) continue;
      for (let r = 0; r < 7; r++) for (let q = 0; q < 5; q++) {
        if (rowsG[r][q] !== "#") continue;
        const qq = 4 - q;                                     // mirrored: type reads backwards on the wheel
        const px = cx - 2.5 * dpx + qq * dpx, py = chh / 2 - 3.5 * dpx + r * dpx;
        x.fillStyle = "#2b1f45"; x.fillRect(px - 0.6, py - 0.6, dpx + 1.2, dpx + 1.2);
        bx.fillStyle = "#fff"; bx.fillRect(px - 0.6, py - 0.6, dpx + 1.2, dpx + 1.2);
      }
    }
    const map = canvasTexture(c, { anisotropy: 8 }), bm = canvasTexture(bump, { srgb: false });
    return { map, bump: bm };
  }
  function gearGeometry(r, teeth, depth, th) {
    const s = new THREE.Shape();
    for (let i = 0; i < teeth * 4; i++) {
      const a = (i / (teeth * 4)) * Math.PI * 2, rr = (i % 4 < 2) ? r : r - depth;
      if (i === 0) s.moveTo(rr * Math.cos(a), rr * Math.sin(a)); else s.lineTo(rr * Math.cos(a), rr * Math.sin(a));
    }
    s.closePath();
    const hole = new THREE.Path(); hole.absarc(0, 0, r * 0.18, 0, Math.PI * 2, true); s.holes.push(hole);
    for (let k = 0; k < 5; k++) {
      const a0 = (k / 5) * Math.PI * 2 + 0.25, a1 = a0 + Math.PI * 2 / 5 - 0.5, r0 = r * 0.32, r1 = r * 0.72;
      const w = new THREE.Path(); w.moveTo(r0 * Math.cos(a0), r0 * Math.sin(a0)); w.absarc(0, 0, r1, a0, a1, false); w.absarc(0, 0, r0, a1, a0, true);
      s.holes.push(w);
    }
    const geo = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false, curveSegments: 18 });
    geo.translate(0, 0, -th / 2);
    return geo;
  }

  function machine(plan) {
    const g = new THREE.Group(); g.name = "tickerMachine";
    const { YT, wheelR, wheelW, domeR, baseR, baseH } = GEO;
    // plinth: polished mahogany with an ogee foot + brass top plate
    const wood = woodTexture({ size: 512, boards: 1, seed: 138, grainFreq: 22, contrast: 0.45, dark: "#4a1a0e", mid: "#6e2f1c", light: "#8e4426", seam: "#3a140b" });
    const woodMat = materials.mahogany.clone(); woodMat.map = wood; woodMat.name = "plinthWood";
    const prof = [[0, 0], [baseR + 0.01, 0], [baseR + 0.012, 0.012], [baseR, 0.022]];
    for (let i = 1; i <= 14; i++) { const u = i / 14; prof.push([baseR - 0.025 * Math.sin(u * Math.PI * 0.5) - 0.006 * Math.sin(u * Math.PI * 2), 0.022 + u * (baseH - 0.034)]); }
    prof.push([baseR - 0.018, baseH - 0.012], [baseR - 0.01, baseH - 0.006], [baseR - 0.012, baseH], [0, baseH]);
    const plinth = new THREE.Mesh(lathe(prof), woodMat); plinth.name = "plinth"; g.add(plinth);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(domeR + 0.012, domeR + 0.016, 0.012, 96), materials.brass);
    plate.position.y = baseH + 0.006; plate.name = "plate"; g.add(plate);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(domeR + 0.006, 0.007, 12, 96), materials.brass);
    ring.rotation.x = Math.PI / 2; ring.position.y = baseH + 0.016; g.add(ring);
    const y0 = baseH + 0.012;
    // back upright carrying the wheel axle; the axle; a gear on it
    const axleY = YT + wheelR + 0.002;
    const upShape = new THREE.Shape();
    upShape.moveTo(-0.07, 0); upShape.lineTo(0.07, 0); upShape.lineTo(0.05, axleY - y0); upShape.absarc(0, axleY - y0, 0.05, 0, Math.PI, false); upShape.lineTo(-0.07, 0);
    const upright = new THREE.Mesh(new THREE.ExtrudeGeometry(upShape, { depth: 0.012, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2 }), materials.brass);
    upright.position.set(0, y0, -0.085); g.add(upright);
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.11, 24), materials.steel);
    axle.rotation.x = Math.PI / 2; axle.position.set(0, axleY, -0.03); g.add(axle);
    const gear = new THREE.Mesh(gearGeometry(0.075, 36, 0.007, 0.008), materials.brassDark);
    gear.position.set(0, axleY, -0.055); g.add(gear);
    // type wheel: brass disc, rim carries the 29 mirrored type faces
    const wt = typeWheelTexture();
    const rimMat = new THREE.MeshPhysicalMaterial({ color: "#ffffff", map: wt.map, bumpMap: wt.bump, bumpScale: 2.2, roughness: 0.34, metalness: 0.95 });
    rimMat.name = "typeRim";
    const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 128, 1, false);
    const wheel = new THREE.Mesh(wheelGeo, [rimMat, materials.brass, materials.brass]);
    wheel.rotation.x = Math.PI / 2;
    const wheelPivot = new THREE.Group(); wheelPivot.position.set(0, axleY, 0); wheelPivot.add(wheel); g.add(wheelPivot);
    // the wheel face: a raised hub + 6 engraved spokes as thin bars (read the rotation)
    for (const z of [-1, 1]) {
      const face = new THREE.Mesh(new THREE.CylinderGeometry(wheelR - 0.016, wheelR - 0.016, 0.002, 96), materials.brassDark);
      face.rotation.x = Math.PI / 2; face.position.z = z * (wheelW / 2 + 0.0004); wheelPivot.add(face);
      const bead = new THREE.Mesh(new THREE.TorusGeometry(wheelR - 0.006, 0.0035, 10, 128), materials.brass);
      bead.position.z = z * (wheelW / 2); wheelPivot.add(bead);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, wheelW + 0.008, 48), materials.brass);
    hub.rotation.x = Math.PI / 2; wheelPivot.add(hub);
    for (let k = 0; k < 6; k++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.008, wheelR - 0.045, 0.004), materials.brass);
      const a = (k / 6) * Math.PI * 2;
      sp.position.set(Math.sin(a) * (wheelR / 2 + 0.004), -Math.cos(a) * (wheelR / 2 + 0.004), wheelW / 2 + 0.002);
      sp.rotation.z = a; wheelPivot.add(sp);
    }
    const ink = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, wheelW * 0.9, 32), new THREE.MeshStandardMaterial({ color: "#2e2440", roughness: 0.6, metalness: 0 }));
    ink.material.name = "inkRoller";
    ink.rotation.x = Math.PI / 2; ink.position.set(0.112, axleY + 0.04, 0); g.add(ink);   // inking roller kissing the wheel
    const inkArm = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.07, 0.01), materials.brassDark);
    inkArm.position.set(0.112, axleY + 0.005, -0.03); g.add(inkArm);
    // guide rails under the tape (gap at the platen)
    for (const [x0, x1] of [[-domeR + 0.01, -0.022], [0.022, domeR - 0.01]]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.004, GEO.W + 0.016), materials.brass);
      rail.position.set((x0 + x1) / 2, YT - 0.0035, 0); g.add(rail);
      for (const x of [x0 + 0.02, x1 - 0.02]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.006, YT - 0.005 - y0, 16), materials.brassDark);
        post.position.set(x, (YT - 0.005 + y0) / 2, -0.02); g.add(post);
      }
      for (const z of [-1, 1]) {
        const lip = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.008, 0.003), materials.brass);
        lip.position.set((x0 + x1) / 2, YT, z * (GEO.W / 2 + 0.006)); g.add(lip);
      }
    }
    // platen: a steel block under the tape that presses it up against the wheel
    const platen = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.016, GEO.W + 0.004), materials.steel);
    const platenY = YT - 0.0015 - 0.008 - 0.005;
    platen.position.set(0, platenY, 0); g.add(platen);
    const platenStem = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, platenY - y0, 12), materials.steel);
    platenStem.position.set(0, (platenY + y0) / 2 - 0.004, 0); g.add(platenStem);
    // electromagnet: two copper coils on the right with a steel armature that twitches
    const coilTex = newCanvas(8, 128), cx2 = canvas2d(coilTex);
    for (let i = 0; i < 128; i++) { cx2.fillStyle = i % 4 < 2 ? "#d8834a" : "#8c4a22"; cx2.fillRect(0, i, 8, 1); }
    const coilMat = materials.copper.clone(); coilMat.map = canvasTexture(coilTex); coilMat.name = "coil";
    const coils = [];
    for (const x of [0.105, 0.175]) {
      const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.075, 40), coilMat);
      coil.position.set(x, y0 + 0.0375 + 0.006, -0.1); g.add(coil); coils.push(coil);
      const capT = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.006, 40), materials.steel);
      capT.position.set(x, y0 + 0.081 + 0.003, -0.1); g.add(capT);
      const capB = capT.clone(); capB.position.y = y0 + 0.003; g.add(capB);
    }
    const armPivot = new THREE.Group(); armPivot.position.set(0.215, y0 + 0.096, -0.1); g.add(armPivot);
    const armature = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.012, 0.03), materials.steel);
    armature.position.set(-0.075, 0, 0); armPivot.add(armature);
    const armLink = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 0.09), materials.brassDark);
    armLink.position.set(-0.14, -0.002, 0.045); armPivot.add(armLink);
    const spring = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.05, 8), materials.steel);
    spring.position.set(0.2, y0 + 0.07, -0.1); g.add(spring);
    // binding posts where the wire comes in
    for (const k of [0, 1]) {
      const a = 0.66 + k * 0.16;
      const bp = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.024, 20), materials.brass);
      bp.position.set(Math.cos(a) * (baseR - 0.03), baseH + 0.012, Math.sin(a) * (baseR - 0.03)); g.add(bp);
    }
    shadow(g);
    // glass bell + slot frames where the tape passes
    const bell = [];
    const cylTop = 0.46;
    for (let i = 0; i <= 8; i++) bell.push([domeR, baseH + 0.012 + (i / 8) * (cylTop - baseH - 0.012)]);
    for (let i = 1; i <= 24; i++) { const a = (i / 24) * (Math.PI / 2); bell.push([domeR * Math.cos(a) + 1e-4, cylTop + domeR * Math.sin(a)]); }
    const glassMat = fresnelGlass({ color: "#eef6f2", alphaFace: 0.04, alphaRim: 0.55, fresnelPower: 3, rimStrength: 0.18, envIntensity: 0.9 });
    glassMat.name = "bellGlass";
    const glass = new THREE.Mesh(lathe(bell, 128), glassMat);
    glass.renderOrder = 5; glass.name = "bell"; glass.castShadow = false; glass.receiveShadow = false;
    g.add(glass);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.018, 24, 16), materials.brass);
    knob.position.y = cylTop + domeR + 0.012; g.add(knob);
    for (const sx of [-1, 1]) {
      const fr = new THREE.Group();
      for (const [w, h, y, z] of [[0.008, 0.006, 0.013, 0], [0.008, 0.006, -0.013, 0], [0.008, 0.032, 0, GEO.W / 2 + 0.01], [0.008, 0.032, 0, -GEO.W / 2 - 0.01]]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, z === 0 ? GEO.W + 0.028 : 0.006), materials.brass);
        bar.position.set(0, y, z); fr.add(bar);
      }
      fr.position.set(sx * Math.sqrt(domeR * domeR - 0.0006), YT, 0); g.add(fr);
    }
    g.userData = {
      wheelPivot, gear, armPivot, platen, platenY, glass,
      update(t) {
        const st = plan.wheelSteps(t);
        const a = -((plan.glyph[0] + st + 0.5) / tape.NG) * Math.PI * 2;
        wheelPivot.rotation.z = a;
        gear.rotation.z = a;
        platen.position.y = platenY + 0.0055 * plan.platen(t);
        armPivot.rotation.z = -0.09 * plan.armature(t);
      },
    };
    return g;
  }

  // ================================================================ paper reel (right) and reading bar + roller (left)
  function reel(plan) {
    const g = new THREE.Group(); g.name = "reel";
    const { x, r } = GEO.reel, cy = GEO.YT - r;
    const sideTex = newCanvas(256, 256), sx = canvas2d(sideTex);
    sx.fillStyle = "#efe2c2"; sx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 46; i++) { const rr = 40 + i * 1.9; sx.strokeStyle = i % 3 ? "rgba(150,120,70,0.18)" : "rgba(150,120,70,0.32)"; sx.lineWidth = 1; sx.beginPath(); sx.arc(128, 128, rr, 0, Math.PI * 2); sx.stroke(); }
    sx.fillStyle = "#8a6526"; sx.beginPath(); sx.arc(128, 128, 36, 0, Math.PI * 2); sx.fill();
    const sideMat = materials.paperRoll.clone(); sideMat.map = canvasTexture(sideTex); sideMat.name = "reelSide";
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(r, r, GEO.W, 72), [materials.paperRoll, sideMat, sideMat]);
    roll.rotation.x = Math.PI / 2;
    const spin = new THREE.Group(); spin.position.set(x, cy, 0); spin.add(roll); g.add(spin);
    for (let k = 0; k < 3; k++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.05, 0.004), materials.brassDark);
      const a = (k / 3) * Math.PI * 2;
      sp.position.set(Math.sin(a) * 0.025, Math.cos(a) * 0.025, GEO.W / 2 + 0.006); sp.rotation.z = -a; spin.add(sp);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, GEO.W + 0.03, 20), materials.brass);
    hub.rotation.x = Math.PI / 2; spin.add(hub);
    for (const z of [-1, 1]) {
      const sh = new THREE.Shape();
      sh.moveTo(-0.04, 0); sh.lineTo(0.04, 0); sh.lineTo(0.012, cy); sh.absarc(0, cy, 0.012, 0, Math.PI, false); sh.lineTo(-0.04, 0);
      const br = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.006, bevelEnabled: false }), materials.brass);
      br.position.set(x, 0, z * (GEO.W / 2 + 0.018) - 0.003); g.add(br);
    }
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.008, GEO.W + 0.06), materials.brassDark);
    foot.position.set(x, 0.004, 0); g.add(foot);
    shadow(g);
    g.userData = { update(t) { spin.rotation.z = -(plan.F(t) / r) % (Math.PI * 2); } };
    return g;
  }
  function readingBar(plan) {
    const g = new THREE.Group(); g.name = "readingBar";
    const { YT, roller, bar } = GEO;
    const L = bar.x0 - bar.x1;
    const plateB = new THREE.Mesh(new THREE.BoxGeometry(L, 0.005, GEO.W + 0.02), materials.brass);
    plateB.position.set((bar.x0 + bar.x1) / 2, YT - 0.004, 0); g.add(plateB);
    for (const z of [-1, 1]) {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(L, 0.009, 0.004), materials.brassDark);
      lip.position.set((bar.x0 + bar.x1) / 2, YT - 0.0005, z * (GEO.W / 2 + 0.008)); g.add(lip);
    }
    for (const x of [bar.x0 - 0.1, bar.x1 + 0.12]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, YT - 0.006, 16), materials.brass);
      post.position.set(x, (YT - 0.006) / 2, -0.012); g.add(post);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.01, 32), materials.brassDark);
      foot.position.set(x, 0.005, -0.012); g.add(foot);
    }
    const rol = new THREE.Mesh(new THREE.CylinderGeometry(roller.r, roller.r, GEO.W + 0.012, 32), materials.brass);
    rol.rotation.x = Math.PI / 2;
    const rp = new THREE.Group(); rp.position.set(roller.x, YT - roller.r, 0); rp.add(rol); g.add(rp);
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.004, GEO.W + 0.014), materials.brassDark);
    mark.position.set(0, roller.r - 0.001, 0); rp.add(mark);
    for (const z of [-1, 1]) {
      const fork = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.004), materials.brass);
      fork.position.set(roller.x + 0.02, YT - roller.r, z * (GEO.W / 2 + 0.01)); g.add(fork);
    }
    shadow(g);
    g.userData = { update(t) { rp.rotation.z = (plan.F(t) / roller.r) % (Math.PI * 2); } };
    return g;
  }

  // ================================================================ the wire basket
  function basket() {
    const g = new THREE.Group(); g.name = "basket";
    const { c, R, H } = GEO.basket;
    const m = materials.basket;
    const rodGeo = new THREE.CylinderGeometry(0.0028, 0.0028, H, 6);
    const nR = 40;
    const rods = new THREE.InstancedMesh(rodGeo, m, nR);
    const M = new THREE.Matrix4();
    for (let i = 0; i < nR; i++) {
      const a = (i / nR) * Math.PI * 2;
      M.makeTranslation(c[0] + R * Math.cos(a), H / 2, c[2] + R * Math.sin(a)); rods.setMatrixAt(i, M);
    }
    g.add(rods);
    for (const [y, tube] of [[0.004, 0.004], [H * 0.36, 0.003], [H * 0.7, 0.003], [H, 0.007]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R, tube, 8, 128), m);
      ring.rotation.x = Math.PI / 2; ring.position.set(c[0], y, c[2]); g.add(ring);
    }
    for (let k = 0; k < 4; k++) {   // bottom cross wires
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 2 * R, 6), m);
      b.rotation.z = Math.PI / 2; b.rotation.y = (k / 4) * Math.PI; b.position.set(c[0], 0.004, c[2]); g.add(b);
    }
    const inner = new THREE.Mesh(new THREE.TorusGeometry(R * 0.5, 0.003, 8, 64), m);
    inner.rotation.x = Math.PI / 2; inner.position.set(c[0], 0.004, c[2]); g.add(inner);
    shadow(g);
    return g;
  }

  // ================================================================ the wire with travelling pulses
  function signalWire(plan) {
    const W = spec.wire, pts = GEO.wire.map((p) => new THREE.Vector3(...p));
    const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
    const nS = 160, radial = 10;
    const geo = new THREE.TubeGeometry(curve, nS, W.radius, radial, false);
    // arc fraction from the MACHINE end (0) to the far end (1): TubeGeometry uv.x runs 0 at pts[0] (far) .. 1 (machine)
    const uv = geo.attributes.uv.array, aS = new Float32Array(uv.length / 2);
    for (let i = 0; i < aS.length; i++) aS[i] = 1 - uv[2 * i];
    geo.setAttribute("aS", new THREE.BufferAttribute(aS, 1));
    const mat = new THREE.MeshStandardMaterial({ color: P.wire, roughness: 0.9, metalness: 0 });
    mat.name = "wireCloth";
    const NP = 12;
    const U = { uP: { value: Array.from({ length: NP }, () => new THREE.Vector2(-9, 0)) }, uCol: { value: lin(P.pulse) }, uCore: { value: lin(P.pulseCore) }, uLevel: { value: W.pulseLevel }, uLen: { value: curve.getLength() } };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aS;\nvarying float vS;").replace("#include <uv_vertex>", "#include <uv_vertex>\nvS = aS;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying float vS;\nuniform vec2 uP[${NP}];\nuniform vec3 uCol, uCore;\nuniform float uLevel, uLen;`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  float pg = 0.0, pc = 0.0;
  for (int i = 0; i < ${NP}; i++) {
    float d = abs(vS - uP[i].x) * uLen, h = uP[i].y * uLen;
    pg += 1.0 - smoothstep(h * 0.4, h, d);
    pc += 1.0 - smoothstep(0.0, h * 0.55, d);
  }
  pg = clamp(pg, 0.0, 1.0); pc = clamp(pc, 0.0, 1.0);
  totalEmissiveRadiance += (uCol * pg + uCore * pc * 0.8) * uLevel;
  diffuseColor.rgb = mix(diffuseColor.rgb, uCol, pg * 0.6);`);
    };
    mat.customProgramCacheKey = () => "ticker-wire";
    const mesh = new THREE.Mesh(geo, mat); mesh.name = "signalWire";
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData = {
      length: curve.getLength(),
      update(t) {
        const ps = plan.pulses(t);
        for (let i = 0; i < NP; i++) {
          const p = ps[i];
          if (p) U.uP.value[i].set(p.d, p.len); else U.uP.value[i].set(-9, 0);
        }
      },
    };
    return mesh;
  }

  // ================================================================ overlay caption: a fixed tape-strip plate
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 slide */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const sizeFor = (s) => { mx.font = `${Q.weight} ${fontPx}px ${Q.font}`; const w = mx.measureText(s).width, avail = Q.w - 110; return w > avail ? Math.floor((fontPx * avail) / w) : fontPx; };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      // torn ends: a zig-zag edge on both short sides
      const outline = () => {
        const zz = 9, n = 8;
        x.beginPath(); x.moveTo(ox, oy); x.lineTo(ox + pw, oy);
        for (let i = 1; i <= n; i++) x.lineTo(ox + pw - (i % 2 ? zz : 0), oy + (i / n) * ph);
        x.lineTo(ox, oy + ph);
        for (let i = n - 1; i >= 0; i--) x.lineTo(ox + (i % 2 ? zz : 0), oy + (i / n) * ph);
        x.closePath();
      };
      x.save(); x.translate(4, 8); outline(); x.fillStyle = "rgba(30,20,10,0.32)"; x.fill(); x.restore();
      outline(); x.fillStyle = Q.plate; x.fill();
      x.fillStyle = Q.edge; x.fillRect(ox + 10, oy + 9, pw - 20, 4); x.fillRect(ox + 10, oy + ph - 13, pw - 20, 4);
      const tx = ox + 34;
      x.save(); x.beginPath(); x.rect(ox + 14, oy + 14, pw - 28, ph - 28); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const run = pw * 0.9, cy = oy + ph / 2 + 2;
      if (st.e < 1) { x.font = `${Q.weight} ${st.sa}px ${Q.font}`; x.fillText(st.a, tx - st.e * run, cy); }
      if (st.b) { x.font = `${Q.weight} ${st.sb}px ${Q.font}`; x.fillText(st.b, tx + (1 - st.e) * run, cy); }
      x.restore();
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

  const props = { room, machine, reel, readingBar, basket, signalWire, tapeRun, caption, glyphAtlas: () => atlas, paperMaterial };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: tape, motion: tape, upload: (...t) => uploadTexture(stage, ...t),
  };
}
