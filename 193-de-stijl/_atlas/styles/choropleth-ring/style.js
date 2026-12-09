// styles/choropleth-ring/style.js — "Choropleth Ring" (style contract, kit-api §3).
//
// Everything comes from spread-plan.js (Node-safe, computed once at load): forty tile meshes (marching-squares tops with
// faint relief, vertical walls down to the slab) each get their own small uniform block (fill colour, colour mix, rim
// flash) and their lift as a plain position.y; the counter rings are floating discs facing the hero camera with
// canvas faces (40 segments + label) and separate numeral planes, so a numeral can slide from one ring into the other.
// Each ring has a soft projected shadow on the slab (fades with the ring). The caption is an exact-colour overlay.
// The scene never animates anything itself: each prop's userData.update(t) reads the plan for t.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { uploadTexture } from "../../kit/textures.js";
import { fbm2 } from "../../kit/noise.js";
import { clamp, ease, lerp } from "../../kit/time.js";
import * as P from "./spread-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const lin = (hex) => new THREE.Color(hex);
const hexMix = (a, b, k) => "#" + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
/** a colour's own grey (same luminance, no hue) */
const ownGrey = (hex) => { const c = new THREE.Color(hex); const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; return new THREE.Color(l, l, l); };

/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const PAL = spec.palette;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const plan = P.buildPlan();
  const fp = P.fingerprint();
  if (typeof window !== "undefined") window.__spreadHash = fp;
  const fontOf = (px, w = spec.text.weight) => `${w} ${px}px ${spec.text.font}`;
  const sunDir = (() => {
    const s = spec.lights.find((l) => l.id === "sun");
    const d = new THREE.Vector3(...s.target).sub(new THREE.Vector3(...s.position)).normalize();
    return d;
  })();

  // ---------------------------------------------------------------- the slab (the sea)
  const SL = spec.slab;
  function slab() {
    const S = P.SLAB, w = S.x1 - S.x0, d = S.z1 - S.z0;
    const g = new THREE.PlaneGeometry(w, d, 152, 120);
    g.rotateX(-Math.PI / 2);
    g.translate((S.x0 + S.x1) / 2, 0, (S.z0 + S.z1) / 2);
    const p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let k = 0; k < p.count; k++) {
      const m = 1 + SL.mottle * 2 * (fbm2(p.getX(k) / SL.mottleScale + 4.4, p.getZ(k) / SL.mottleScale + 1.2, { seed: 1828, octaves: 4, period: 4096 }) - 0.5);
      col[3 * k] = m; col[3 * k + 1] = m; col[3 * k + 2] = m;
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const mat = new THREE.MeshStandardMaterial({ color: PAL.slab, vertexColors: true, roughness: SL.roughness, metalness: 0 });
    mat.name = "slab";
    const U = { uGrat: { value: SL.grat.every }, uGratL: { value: SL.grat.level }, uGratW: { value: SL.grat.width } };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vMap;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMap = position.xz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vMap;\nuniform float uGrat, uGratL, uGratW;")
        .replace("#include <color_fragment>", `#include <color_fragment>
  vec2 gq = vMap / uGrat;
  vec2 fg = max(fwidth(gq), vec2(1e-5));
  vec2 dg = abs(fract(gq + 0.5) - 0.5) / fg;
  float gl = 1.0 - smoothstep(uGratW - 0.6, uGratW + 0.6, min(dg.x, dg.y));
  diffuseColor.rgb *= 1.0 + gl * uGratL;`);
    };
    mat.customProgramCacheKey = () => "choropleth-ring-slab";
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true; mesh.name = "slab";
    return mesh;
  }

  // ---------------------------------------------------------------- the forty tiles
  const TS = spec.tiles;
  const C_GREY = lin(PAL.tile), C_OCHRE = lin(PAL.ochre), C_KHAKI = lin(PAL.khaki);
  const G_OCHRE = ownGrey(PAL.ochre).multiplyScalar(TS.dimTo), G_KHAKI = ownGrey(PAL.khaki).multiplyScalar(TS.dimTo);
  const DIMK = TS.dimMix / P.TIMES.dimW1.level;
  function tileMaterial(i) {
    const mat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: TS.roughness, metalness: 0 });
    mat.name = `tile${i}`;
    const U = {
      uGrey: { value: C_GREY.clone() }, uFill: { value: C_OCHRE.clone() }, uOn: { value: 0 }, uFlash: { value: 0 },
      uRimW: { value: TS.rim.width }, uRimL: { value: TS.rim.level }, uFlashW: { value: TS.flashRim.width }, uFlashL: { value: TS.flashRim.level },
      uWallDark: { value: TS.wallDark }, uWallFoot: { value: TS.wallFoot }, uWallGlow: { value: TS.wallGlow },
    };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec2 aInfo;\nvarying vec2 vInfo;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvInfo = aInfo;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
varying vec2 vInfo;
uniform vec3 uGrey, uFill;
uniform float uOn, uFlash, uRimW, uRimL, uFlashW, uFlashL, uWallDark, uWallFoot, uWallGlow;`)
        .replace("#include <color_fragment>", `#include <color_fragment>
  float isWall = step(0.5, vInfo.y);
  float wallV = clamp(vInfo.y - 1.0, 0.0, 1.0);
  vec3 base = mix(uGrey, uFill, uOn);
  float e = max(vInfo.x, 0.0);
  float rim = (1.0 - smoothstep(0.0, uRimW, e)) * uRimL;
  float frim = (1.0 - smoothstep(0.0, uFlashW, e)) * uFlashL * uFlash;
  vec3 top = base * (1.0 + rim) + frim * (vec3(1.0) - base * 0.4);
  vec3 wall = base * mix(uWallDark, uWallFoot, wallV);
  diffuseColor.rgb = mix(top, wall, isWall);`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  totalEmissiveRadiance += isWall * base * uWallGlow;`);
    };
    mat.customProgramCacheKey = () => "choropleth-ring-tile";
    mat.userData.U = U;
    return mat;
  }
  function tiles() {
    const g = new THREE.Group(); g.name = "tiles";
    const items = [];
    for (let i = 0; i < P.N_TILES; i++) {
      const m = P.tileMesh(i);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(m.position, 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(m.normal, 3));
      geo.setAttribute("aInfo", new THREE.BufferAttribute(m.info, 2));
      geo.setIndex(new THREE.BufferAttribute(m.index, 1));
      geo.computeBoundingSphere();
      const mat = tileMaterial(i);
      const w = plan.waves.waveOf[i];
      mat.userData.U.uFill.value.copy(w === 2 ? C_KHAKI : C_OCHRE);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = `tile${i}`;
      g.add(mesh);
      items.push({ mesh, U: mat.userData.U, w });
    }
    const tmp = new THREE.Color();
    g.userData = {
      items,
      update(t) {
        items.forEach((it, i) => {
          const s = P.tileState(i, t);
          it.mesh.position.y = P.TILE.lift * s.lift;
          it.U.uOn.value = s.on;
          it.U.uFlash.value = s.flash;
          if (it.w) {
            const c = it.w === 2 ? C_KHAKI : C_OCHRE, gr = it.w === 2 ? G_KHAKI : G_OCHRE;
            tmp.copy(c).lerp(gr, clamp(s.dim * DIMK));
            it.U.uFill.value.copy(tmp);
          }
        });
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- the rings
  const RS = spec.ring, RP = P.RING;
  const basis = P.ringBasis();
  const BR = new THREE.Vector3(...basis.right), BU = new THREE.Vector3(...basis.up), BN = new THREE.Vector3(...basis.n);
  const Q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(BR, BU, BN));
  const local = (c, x, y, z = 0) => new THREE.Vector3(...c).addScaledVector(BR, x).addScaledVector(BU, y).addScaledVector(BN, z);

  /** a canvas texture that redraws only when its JSON state changes and uploads right away */
  function liveCanvas(w, h, draw) {
    const cv = newCanvas(w, h), cx = canvas2d(cv);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
    let last = null;
    return {
      tex,
      set(state) {
        const k = JSON.stringify(state);
        if (k === last) return;
        last = k;
        cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1; cx.globalCompositeOperation = "source-over";
        cx.shadowBlur = 0; cx.shadowColor = "rgba(0,0,0,0)"; cx.filter = "none";
        cx.clearRect(0, 0, w, h);
        draw(cx, w, h, state);
        uploadTexture(stage, tex);
      },
    };
  }
  const SEG_COL = (k, st) => (k < st.n1 ? st.c1 : k < st.n1 + st.n2 ? st.c2 : st.off);
  function drawFace(x, W, H, st) {
    const c = W / 2, R = W / 2;
    x.fillStyle = PAL.ringFace;
    x.beginPath(); x.arc(c, c, R - 1, 0, Math.PI * 2); x.fill();
    // forty segments, clockwise from the top
    const S = RP.segs, gap = (S.gapDeg * Math.PI) / 180, step = (2 * Math.PI) / S.n;
    const r0 = S.r0 * R, r1 = S.r1 * R;
    for (let k = 0; k < S.n; k++) {
      const a0 = -Math.PI / 2 + k * step + gap / 2, a1 = a0 + step - gap;
      x.fillStyle = SEG_COL(k, st);
      x.beginPath(); x.arc(c, c, r1, a0, a1); x.arc(c, c, r0, a1, a0, true); x.closePath(); x.fill();
    }
    // the thin white ring
    x.strokeStyle = st.ring; x.lineWidth = RS.stroke * R * 1.6;
    x.beginPath(); x.arc(c, c, R * 0.975, 0, Math.PI * 2); x.stroke();
    // the label
    const capPx = (st.labelCap / st.Rm) * R, px = Math.round(capPx / 0.7);
    x.font = fontOf(px); x.fillStyle = st.ink; x.textAlign = "center"; x.textBaseline = "middle";
    if ("letterSpacing" in x) x.letterSpacing = `${Math.round(px * 0.06)}px`;
    x.fillText(st.label, c, c - st.labelY * R + px * 0.04);
    if ("letterSpacing" in x) x.letterSpacing = "0px";
  }
  function faceDisc(Rm, T) {
    const g = new THREE.Group();
    const back = new THREE.CylinderGeometry(Rm, Rm, T, 128, 1, false);
    back.rotateX(Math.PI / 2); back.translate(0, 0, -T / 2);
    const side = new THREE.MeshBasicMaterial({ color: PAL.ringWhite, transparent: true });
    side.name = "ringRim";
    const cap = new THREE.MeshBasicMaterial({ color: PAL.ringFace, transparent: true });
    cap.name = "ringBack";
    const disc = new THREE.Mesh(back, [side, cap, cap]);
    disc.name = "ringDisc";
    const lc = liveCanvas(RS.facePx, RS.facePx, drawFace);
    const fm = new THREE.MeshBasicMaterial({ map: lc.tex, transparent: true });
    fm.name = "ringFace";
    const face = new THREE.Mesh(new THREE.CircleGeometry(Rm, 128), fm);
    face.position.z = 0.0015; face.name = "ringFaceMesh";
    g.add(disc, face);
    return { g, lc, mats: [side, cap, fm] };
  }
  /** a numeral plane: white text on a transparent canvas, tinted by material.color; height = cap / 0.7 * 1.45 */
  function numeral(cap, wPx, hPx, fontPx) {
    const lc = liveCanvas(wPx, hPx, (x, W, H, st) => {
      x.font = fontOf(fontPx, 900); x.fillStyle = "#ffffff"; x.textAlign = "center"; x.textBaseline = "middle";
      x.fillText(st.s, W / 2, H / 2 + fontPx * 0.05);
    });
    const hM = (cap * hPx) / (fontPx * 0.7), wM = (hM * wPx) / hPx;
    const mat = new THREE.MeshBasicMaterial({ map: lc.tex, transparent: true, depthWrite: false });
    mat.name = "numeral";
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wM, hM), mat);
    mesh.quaternion.copy(Q);
    mesh.renderOrder = 3;
    return { mesh, lc, mat };
  }
  function shadowBlob(c, Rm) {
    const N = 256, cv = newCanvas(N, N), x = canvas2d(cv);
    const gr = x.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
    const soft = RS.shadow.soft;
    gr.addColorStop(0, "rgba(0,0,0,1)"); gr.addColorStop(1 - soft * 1.6, "rgba(0,0,0,0.92)"); gr.addColorStop(1 - soft * 0.5, "rgba(0,0,0,0.35)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = gr; x.fillRect(0, 0, N, N);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    // project the disc's centre and in-plane axes onto the slab along the sun direction
    const proj = (v, isPoint) => {
      const s = isPoint ? -v.y / sunDir.y : -v.y / sunDir.y;
      return new THREE.Vector3(v.x + sunDir.x * s, isPoint ? 0.004 : 0, v.z + sunDir.z * s);
    };
    const cc = proj(new THREE.Vector3(...c), true);
    const k = Rm / (1 - soft * 0.9);
    const ar = proj(BR.clone().multiplyScalar(k), false), au = proj(BU.clone().multiplyScalar(k), false);
    const geo = new THREE.BufferGeometry();
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => cc.clone().addScaledVector(ar, a).addScaledVector(au, b));
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(corners.flatMap((v) => [v.x, v.y, v.z])), 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    geo.setIndex([0, 2, 1, 0, 3, 2]);
    // make sure it faces up
    const n = new THREE.Vector3().subVectors(corners[2], corners[0]).cross(new THREE.Vector3().subVectors(corners[1], corners[0]));
    if (n.y < 0) geo.setIndex([0, 1, 2, 0, 2, 3]);
    const mat = new THREE.MeshBasicMaterial({ color: "#000000", map: tex, transparent: true, depthWrite: false, opacity: 0 });
    mat.name = "ringShadow";
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = 1; m.name = "ringShadow";
    return m;
  }
  function sampleTag(c, Rm) {
    const wPx = 360, hPx = 96, cv = newCanvas(wPx, hPx), x = canvas2d(cv);
    x.fillStyle = PAL.sampleTag; x.fillRect(0, 0, wPx, hPx);
    const fpx = Math.round(hPx * 0.62);
    x.font = fontOf(fpx); x.fillStyle = PAL.ink; x.textAlign = "center"; x.textBaseline = "middle";
    if ("letterSpacing" in x) x.letterSpacing = `${Math.round(fpx * 0.12)}px`;
    x.fillText("SAMPLE", wPx / 2 + fpx * 0.06, hPx / 2 + fpx * 0.05);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const hM = (RS.sampleCap * hPx) / (fpx * 0.7), wM = (hM * wPx) / hPx;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
    mat.name = "sampleTag";
    const m = new THREE.Mesh(new THREE.PlaneGeometry(wM, hM), mat);
    m.quaternion.copy(Q);
    m.position.copy(local(c, 0, -(Rm + hM / 2 + 0.07), 0.0));
    m.name = "sampleTag";
    return m;
  }

  function rings() {
    const root = new THREE.Group(); root.name = "rings";
    const M = RP.main, S = RP.small;
    // main ring
    const main = faceDisc(M.R, M.T);
    main.g.quaternion.copy(Q); main.g.position.set(...M.c);
    const mainShadow = shadowBlob(M.c, M.R);
    const tag = sampleTag(M.c, M.R);
    const numA = numeral(RS.numCap, 640, 360, 280);
    const numB = numeral(RS.plusCap, 512, 220, 170);
    const numT = numeral(RS.numCap, 640, 360, 280);
    numT.lc.set({ s: "32" });
    // small ring
    const small = faceDisc(S.R, S.T);
    small.g.quaternion.copy(Q); small.g.position.set(...S.c);
    const smallShadow = shadowBlob(S.c, S.R);
    root.add(mainShadow, smallShadow, main.g, small.g, tag, numA.mesh, numB.mesh, numT.mesh);

    const slotMain = local(M.c, 0, RS.numY * M.R, 0.006), slotPlus = local(M.c, 0, RS.plusY * M.R, 0.006);
    const slotSmall = local(S.c, 0, RS.smallNumY * S.R, 0.006);
    const kSmall = RS.smallNumCap / RS.numCap;
    const FLIP = P.TIMES.merge.flip;
    // the rings are not coplanar (the small one floats nearer the camera): the arc's control point sits in front of
    // BOTH planes, so the numeral never dips behind a ring face on its way
    const dSmall = new THREE.Vector3(...S.c).sub(new THREE.Vector3(...M.c)).dot(BN);
    const flyCtrl = local(M.c, -1.45 * M.R, -1.5 * M.R, Math.max(0, dSmall) + 0.3);
    const cO = lin(PAL.ochre), cK = lin(PAL.khaki), cA = lin(PAL.accent), cG = lin(PAL.tile);
    const tmp = new THREE.Color();
    const dimHex = (hex, d) => "#" + lin(hex).lerp(ownGrey(hex), clamp(d)).getHexString();
    root.userData = {
      update(t) {
        const st = P.ringState(t);
        const a = P.ringIn(t);
        // main ring: fade + slight grow in; its shadow fades with it
        main.g.visible = a > 0.002;
        main.g.scale.setScalar(0.9 + 0.1 * a);
        main.mats.forEach((m) => { m.opacity = a; });
        tag.visible = a > 0.002; tag.material.opacity = a;
        mainShadow.material.opacity = RS.shadow.opacity * a;
        const d1 = clamp(P.dimW1(t) * DIMK);
        main.lc.set({
          n1: st.segs[0], n2: st.segs[1], c1: dimHex(PAL.ochre, d1), c2: PAL.khaki, off: PAL.segOff, ring: PAL.ringWhite,
          ink: PAL.ringWhite, label: RS.label, labelCap: RS.labelCap, labelY: RS.labelY, Rm: M.R,
        });
        // numeral A: the wave-one count; flies into the small ring at the swap
        numA.lc.set({ s: st.main });
        const ds = clamp(st.dimSmall * 1.55);
        const dA = Math.max(d1, ds);
        if (st.mainOn) tmp.copy(cO).lerp(ownGrey(PAL.ochre), dA); else tmp.copy(cG);
        numA.mat.color.copy(tmp);
        numA.mat.opacity = a;
        numA.mesh.visible = a > 0.002;
        const f = st.fly;
        // a quadratic arc that leaves the main ring to the LEFT (clear of the "+20" below the numeral) and drops into the small ring
        const f1 = 1 - f;
        numA.mesh.position.set(0, 0, 0).addScaledVector(slotMain, f1 * f1).addScaledVector(flyCtrl, 2 * f1 * f).addScaledVector(slotSmall, f * f);
        numA.mesh.scale.setScalar(lerp(1, kSmall, f) * (1 + 0.12 * st.bump1) * (0.9 + 0.1 * a));
        // numeral B: "+N", wave two, from beat 3; grows into the main slot and fades as the total appears
        numB.lc.set({ s: st.plus });
        const m = st.merge, mo = ease.inOutCubic(clamp(m / 0.7));
        // a flip, not a cross-fade: "+20" folds shut (scale y -> 0) in the main slot, then the total opens out of the fold
        const fold = ease.inCubic(clamp((m - FLIP.a) / (FLIP.b - FLIP.a)));
        numB.mesh.visible = st.plusIn > 0.002 && m < FLIP.b;
        numB.mat.color.copy(cK);
        numB.mat.opacity = st.plusIn;
        numB.mesh.position.copy(slotPlus).lerp(slotMain, mo);
        const sb = (0.55 + 0.45 * st.plusIn) * (1 + 0.14 * st.bump2) * lerp(1, RS.numCap / RS.plusCap, mo);
        numB.mesh.scale.set(sb, sb * (1 - fold), sb);
        // numeral T: the new total, in the accent
        const tIn = ease.outCubic(clamp((m - FLIP.b) / (FLIP.c - FLIP.b)));
        numT.mesh.visible = m >= FLIP.b && tIn > 0.002;
        numT.mat.color.copy(cA);
        numT.mat.opacity = 1;
        numT.mesh.position.copy(slotMain);
        numT.mesh.scale.set(1, tIn, 1);
        // small ring: pops in at beat 4, settles dim; keeps the previous figure (12 segments)
        const s = st.small;
        small.g.visible = s > 0.002;
        small.g.scale.setScalar(0.6 + 0.4 * s);
        small.mats.forEach((mm) => { mm.opacity = s; });
        smallShadow.material.opacity = RS.shadow.opacity * s * 0.9;
        const dd = Math.round(dA * 100) / 100;
        small.lc.set({
          n1: 12, n2: 0, c1: dimHex(PAL.ochre, dd), c2: PAL.khaki, off: PAL.segOff, ring: hexMix(PAL.ringWhite, "#8c8c8a", dd),
          ink: hexMix(PAL.ringWhite, "#9c9c9a", dd), label: RS.smallLabel, labelCap: RS.smallLabelCap, labelY: RS.smallLabelY, Rm: S.R,
        });
        small.mats[0].color.set(hexMix(PAL.ringWhite, "#8c8c8a", dd));
      },
    };
    return root;
  }

  // ---------------------------------------------------------------- overlay caption: one fixed plate, rolling labels
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 roll */
  function caption() {
    const Qc = spec.caption;
    const Wp = Qc.w + 24, Hp = Qc.h + 24;
    const fontPx = Math.round(Qc.cap / Qc.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const tx0 = 96;
    const sizeFor = (s) => {
      mx.font = fontOf(fontPx);
      const w = mx.measureText(s).width, avail = Qc.w - tx0 - 30;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Qc.w, ph = Qc.h;
      x.fillStyle = "rgba(0,0,0,0.32)"; x.fillRect(ox + 4, oy + 7, pw, ph);
      x.fillStyle = Qc.plate; x.fillRect(ox, oy, pw, ph);
      // the style's mark: a small ring with an ochre and a khaki arc
      const cx = ox + 50, cy = oy + ph / 2, r = 26;
      x.lineCap = "butt";
      x.lineWidth = 9; x.strokeStyle = "#bdbbb6";
      x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.stroke();
      x.strokeStyle = PAL.ochre; x.beginPath(); x.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * 0.3); x.stroke();
      x.strokeStyle = PAL.khaki; x.beginPath(); x.arc(cx, cy, r, -Math.PI / 2 + Math.PI * 2 * 0.3, -Math.PI / 2 + Math.PI * 2 * 0.8); x.stroke();
      const tx = ox + tx0;
      x.save(); x.beginPath(); x.rect(tx - 6, oy + 6, pw - (tx - ox) - 8, ph - 12); x.clip();
      x.fillStyle = Qc.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const roll = ph * 0.92;
      const line = (s, size, dy) => { x.font = fontOf(size); x.fillText(s, tx, oy + ph / 2 + size * 0.05 + dy); };
      if (st.e < 1) line(st.a, st.sa, -st.e * roll);
      if (st.b) line(st.b, st.sb, (1 - st.e) * roll);
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Qc.x - 6, Qc.y - 6);
    mesh.userData.show = (Lb) => {
      const u = Math.round(clamp(Lb.u) * 1000) / 1000;
      const A = Lb.a.toUpperCase(), B = u > 0 && Lb.b ? Lb.b.toUpperCase() : null;
      const e = B ? Math.round(ease.inOutCubic(u) * 1000) / 1000 : 0;
      mesh.userData.set({ a: A, b: B, e, sa: sizeFor(A), sb: B ? sizeFor(B) : 0 });
      mesh.userData.opacity(1);
    };
    return mesh;
  }

  const props = { slab, tiles, rings, caption };
  return {
    spec, palette: PAL, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: P, motion: P, fingerprint: fp,
  };
}
