// styles/relief-atlas/style.js — "Relief Atlas" (style contract, kit-api §3).
//
// Everything comes from atlas-plan.js (Node-safe, computed once at load): the coast field, the relief and the border's
// signed distance become one displaced grid with per-vertex attributes; one shader (MeshStandardMaterial + an injected
// colour block) paints paper, cream land, the two tints, the graticule, the coast edge and the label shadows, while the
// real sun (with shadows) does the hillshade on boosted normals. The border is two screen-space lines (pale casing +
// near-black core) on the planner's draped stations; beads, floating labels and the caption read the plan for any t.
// The scene never animates anything itself: each prop's userData.update(t) reads the plan for t.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { screenCanvas } from "../../kit/overlay.js";
import { screenLines } from "../../kit/lines.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { paintPixels, canvasTexture, fbm2 } from "../../kit/textures.js";
import { clamp, ease, smoothstep } from "../../kit/time.js";
import * as P from "./atlas-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const lin = (hex) => new THREE.Color(hex);

/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const PAL = spec.palette;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const A = P.atlas();
  if (typeof window !== "undefined") window.__atlasPlanHash = A.fp;
  const G = A.grid, BD = A.border;
  const cam = P.makeCamera(BD);
  const sunTarget = new THREE.Vector3(...spec.lights.find((l) => l.id === "sun").target);

  // ---------------------------------------------------------------- fonts: measure the real cap height once
  const capRatio = (() => {
    const c = canvas2d(newCanvas(8, 8));
    c.font = `${spec.text.weight} 100px ${spec.text.font}`;
    const m = c.measureText("H");
    return (m.actualBoundingBoxAscent || 70) / 100;
  })();

  // ---------------------------------------------------------------- label layout (shared by labels and their shadows)
  const LS = spec.labels;
  function layoutLabel(L) {
    const ppm = LS.pxPerMetre, fontPx = Math.round((L.cap * ppm) / capRatio), track = L.track * L.cap * ppm;
    const c = canvas2d(newCanvas(8, 8));
    c.font = `${spec.text.weight} ${fontPx}px ${spec.text.font}`;
    c.letterSpacing = `${track}px`;
    const tw = c.measureText(L.text).width - track; // the last letter carries no trailing space
    const pad = Math.round(fontPx * 0.25);
    const W = Math.ceil(tw + 2 * pad), H = Math.ceil(fontPx * 1.25 + 2 * pad);
    return { fontPx, track, tw, pad, W, H, w: W / ppm, h: H / ppm, ppm };
  }
  const LAYOUT = { north: layoutLabel(P.LABELS.north), south: layoutLabel(P.LABELS.south) };

  // ---------------------------------------------------------------- textures: paper mottling, label shadows
  const MP = spec.map;
  const blotchTex = (() => {
    const B = MP.blotch;
    const cv = paintPixels(B.size, (u, v) => {
      const a = fbm2(u * B.cells, v * B.cells, { seed: B.seed, octaves: 4, period: B.cells });
      const b = fbm2(u * B.cells * 4 + 3, v * B.cells * 4 + 7, { seed: B.seed + 1, octaves: 2, period: B.cells * 4 });
      return clamp(0.5 + 1.6 * (a - 0.5) + 0.35 * (b - 0.5));
    });
    const t = canvasTexture(cv, { srgb: false, anisotropy: 4 });
    t.name = "paperBlotch";
    return t;
  })();
  const shadowBox = { x0: P.GRID.x0, z0: P.GRID.z0, w: P.GRID.x1 - P.GRID.x0, d: P.GRID.z1 - P.GRID.z0 };
  const shadowTex = (() => {
    const S = LS.shadow, k = S.texPerMetre;
    const W = Math.round(shadowBox.w * k), H = Math.round(shadowBox.d * k);
    const cv = newCanvas(W, H), x = canvas2d(cv);
    x.fillStyle = "#000"; x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = "lighter";
    for (const [key, col] of [["north", "#ff0000"], ["south", "#00ff00"]]) {
      const L = P.LABELS[key], Ly = LAYOUT[key], s = k / Ly.ppm;
      x.save();
      x.filter = `blur(${(S.blur * k).toFixed(2)}px)`;
      x.font = `${spec.text.weight} ${Math.round(Ly.fontPx * s)}px ${spec.text.font}`;
      x.letterSpacing = `${Ly.track * s}px`;
      x.textAlign = "left"; x.textBaseline = "middle"; x.fillStyle = col;
      const cx = (L.at[0] + S.offset[0] - shadowBox.x0) * k, cz = (L.at[1] + S.offset[1] - shadowBox.z0) * k;
      x.fillText(L.text, cx - (Ly.tw * s) / 2, cz + Ly.fontPx * s * 0.04);
      x.restore();
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.flipY = false; // canvas row = +z
    t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
    t.name = "labelShadows";
    return t;
  })();

  // ---------------------------------------------------------------- the map shader (paper + land + tints + print)
  const U = {
    uPaper: { value: lin(PAL.paper) }, uLand: { value: lin(PAL.land) }, uTintN: { value: lin(MP.tintAlbedo[0]).multiplyScalar(MP.tintLift[0]) }, uTintS: { value: lin(MP.tintAlbedo[1]).multiplyScalar(MP.tintLift[1]) },
    uEdge: { value: lin(PAL.coastEdge) }, uAmtN: { value: 0 }, uAmtS: { value: 0 }, uDimN: { value: 1 },
    uRiver: { value: lin(PAL.river) }, uRiverW: { value: new THREE.Vector3(MP.river.w0, MP.river.w1, MP.river.level) },
    uEdgeW: { value: MP.edgeWidth }, uEdgeDark: { value: MP.edgeDark },
    uBlotch: { value: blotchTex }, uBlotchAmp: { value: MP.blotch.amp }, uLandBlotch: { value: MP.landBlotch }, uBlotchScale: { value: MP.blotch.perMetre },
    uShadowTex: { value: shadowTex }, uShadowBox: { value: new THREE.Vector4(shadowBox.x0, shadowBox.z0, shadowBox.w, shadowBox.d) },
    uShadowA: { value: new THREE.Vector2(0, 0) }, uShadowK: { value: MP.shadowK },
    uGrat: { value: new THREE.Vector4(MP.graticule.pole, MP.graticule.rStep, MP.graticule.thetaStep, MP.graticule.width) },
    uGratDark: { value: new THREE.Vector2(MP.graticule.paper, MP.graticule.land) },
  };
  const mapMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  mapMat.name = "atlasMap";
  mapMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aF; attribute float aSide; attribute float aTone; attribute float aRiv; attribute float aRivU;\nvarying float vF; varying float vSide; varying float vTone; varying vec2 vXZ; varying float vRiv; varying float vRivU;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvF = aF; vSide = aSide; vTone = aTone; vRiv = aRiv; vRivU = aRivU; vXZ = (modelMatrix * vec4(position, 1.0)).xz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
varying float vF; varying float vSide; varying float vTone; varying vec2 vXZ; varying float vRiv; varying float vRivU;
uniform vec3 uPaper, uLand, uTintN, uTintS, uEdge, uRiver, uRiverW;
uniform float uAmtN, uAmtS, uDimN, uEdgeW, uEdgeDark, uBlotchAmp, uLandBlotch, uBlotchScale, uShadowK;
uniform sampler2D uBlotch; uniform sampler2D uShadowTex;
uniform vec4 uShadowBox; uniform vec2 uShadowA; uniform vec4 uGrat; uniform vec2 uGratDark;`)
      .replace("#include <color_fragment>", `#include <color_fragment>
  {
    // every pixel runs the same code (no derivative inside a branch)
    float fwF = max(fwidth(vF), 1e-5);
    float land = smoothstep(-0.75 * fwF, 0.75 * fwF, vF);
    float bl = texture2D(uBlotch, vXZ * uBlotchScale).r * 2.0 - 1.0;
    vec3 paper = uPaper * (1.0 + uBlotchAmp * bl);
    float fwS = max(fwidth(vSide), 1e-5);
    float north = smoothstep(-0.75 * fwS, 0.75 * fwS, vSide);
    // the north steps back toward its own quieter mid-tone while the south arrives (dim, don't remove)
    vec3 tn = mix(vec3(dot(uTintN, vec3(0.2126, 0.7152, 0.0722))) * 1.35, uTintN, mix(0.45, 1.0, uDimN));
    vec3 cN = mix(uLand, tn, uAmtN);
    vec3 cS = mix(uLand, uTintS, uAmtS);
    vec3 landC = mix(cS, cN, north) * (1.0 + uBlotchAmp * uLandBlotch * bl) * vTone;
    // the printed river: a thin slate-blue line that widens toward the mouth (screen px, anti-aliased)
    float fwR = max(fwidth(vRiv), 1e-5);
    float rw = mix(uRiverW.x, uRiverW.y, vRivU);
    float riv = (1.0 - smoothstep(rw * 0.5 - 0.5, rw * 0.5 + 0.5, abs(vRiv) / fwR)) * smoothstep(0.0, 0.05, vRivU);
    landC = mix(landC, uRiver * (1.0 + uBlotchAmp * uLandBlotch * bl), riv * uRiverW.z);
    vec3 c = mix(paper, landC, land);
    // graticule: parallels are arcs round a far northern pole, meridians converge on it
    vec2 q = vec2(vXZ.x, vXZ.y + uGrat.x);
    float gr = length(q) / uGrat.y;
    float gt = atan(q.x, q.y) / uGrat.z;
    float dr = abs(fract(gr + 0.5) - 0.5) / max(fwidth(gr), 1e-5);
    float dt = abs(fract(gt + 0.5) - 0.5) / max(fwidth(gt), 1e-5);
    float gl = 1.0 - smoothstep(uGrat.w * 0.5 - 0.5, uGrat.w * 0.5 + 0.5, min(dr, dt));
    c *= 1.0 - gl * mix(uGratDark.x, uGratDark.y, land);
    // soft label shadows (baked once, offset away from the sun; faded with each label)
    vec2 su = (vXZ - uShadowBox.xy) / uShadowBox.zw;
    vec2 shd = texture2D(uShadowTex, su).rg;
    c *= 1.0 - uShadowK * dot(shd, uShadowA);
    // thin dark coast edge
    float dE = abs(vF) / fwF;
    float edge = 1.0 - smoothstep(uEdgeW * 0.5 - 0.5, uEdgeW * 0.5 + 0.5, dE);
    c = mix(c, uEdge, edge * uEdgeDark);
    diffuseColor.rgb = c;
  }`);
  };
  mapMat.customProgramCacheKey = () => "relief-atlas-map";

  // ---------------------------------------------------------------- the map: relief grid + outer paper sheet
  function map() {
    const g = new THREE.Group(); g.name = "atlasMap";
    const { nx, nz, dx, dz, x0, z0 } = G, N = nx * nz;
    const pos = new Float32Array(N * 3);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      pos[3 * k] = x0 + i * dx; pos[3 * k + 1] = G.H[k]; pos[3 * k + 2] = z0 + j * dz;
    }
    const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
    let q = 0;
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(G.N, 3));
    geo.setAttribute("aF", new THREE.BufferAttribute(G.F, 1));
    geo.setAttribute("aSide", new THREE.BufferAttribute(A.side, 1));
    geo.setAttribute("aTone", new THREE.BufferAttribute(G.T, 1));
    geo.setAttribute("aRiv", new THREE.BufferAttribute(G.RD, 1));
    geo.setAttribute("aRivU", new THREE.BufferAttribute(G.RU, 1));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    const relief = new THREE.Mesh(geo, mapMat);
    relief.name = "relief"; relief.castShadow = true; relief.receiveShadow = true;
    // the rest of the sheet: flat paper just below the grid's own paper
    const S = P.SHEET;
    const sg = new THREE.PlaneGeometry(S.w, S.d, 1, 1);
    sg.rotateX(-Math.PI / 2);
    const nv = sg.attributes.position.count;
    sg.setAttribute("aF", new THREE.BufferAttribute(new Float32Array(nv).fill(-1), 1));
    sg.setAttribute("aSide", new THREE.BufferAttribute(new Float32Array(nv).fill(-1), 1));
    sg.setAttribute("aTone", new THREE.BufferAttribute(new Float32Array(nv).fill(1), 1));
    sg.setAttribute("aRiv", new THREE.BufferAttribute(new Float32Array(nv).fill(9), 1));
    sg.setAttribute("aRivU", new THREE.BufferAttribute(new Float32Array(nv).fill(0), 1));
    const sheet = new THREE.Mesh(sg, mapMat);
    sheet.position.y = -0.002; sheet.name = "sheet"; sheet.receiveShadow = true;
    g.add(sheet, relief);
    g.userData = {
      relief, sheet,
      /** update(t): tints, the north's step back, label shadows */
      update(t) {
        U.uAmtN.value = P.tintN(t);
        U.uAmtS.value = P.tintS(t);
        U.uDimN.value = P.dimN(t);
        U.uShadowA.value.set(P.labelState(t, "north").a, P.labelState(t, "south").a);
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- the border: pale casing + near-black core + pen nib
  const BS = spec.border;
  const borderPts = Array.from({ length: BD.n }, (_, i) => [BD.x[i], BD.y[i], BD.z[i]]);
  function border() {
    const g = new THREE.Group(); g.name = "border";
    const casing = screenLines(stage, [borderPts], { width: BS.casing, color: PAL.casing, level: BS.casingLevel, depth: "visible", bias: BS.bias, blending: "normal", name: "borderCasing", renderOrder: 20 });
    const core = screenLines(stage, [borderPts], { width: BS.width, color: PAL.border, depth: "visible", bias: BS.bias, blending: "normal", name: "borderCore", renderOrder: 21 });
    // the pen nib: a small dark ball riding the head while the line draws (makes the crawl readable in a still)
    const nib = new THREE.Mesh(new THREE.SphereGeometry(BS.nib, 20, 14), materials.beadRing);
    nib.name = "penNib"; nib.castShadow = true;
    g.add(casing, core, nib);
    const cm = core.userData.materials[0], km = casing.userData.materials[0];
    const cBlack = lin(PAL.border), cAmber = lin(PAL.amber), cCase = lin(PAL.casing), cCaseA = lin(PAL.amberPale);
    g.userData = {
      core, casing,
      update(t) {
        const p = P.drawP(t);
        // progress is by 3D length: the screenLines clock runs over the polyline's 3D length too
        core.userData.setProgress(p);
        casing.userData.setProgress(p);
        const D = P.TIMES.draw;
        const ns = ease.outCubic(clamp((t - D.t0) / 0.15)) * (1 - smoothstep(D.t1 - 0.05, D.t1 + 0.2, t));
        nib.visible = ns > 0.002;
        if (nib.visible) {
          const h = P.borderPoint(BD, P.headIndex(BD, p));
          nib.position.set(h[0], h[1] + BS.nib * 0.55, h[2]);
          nib.scale.setScalar(ns);
        }
        const k = P.pulseAt(t);
        cm.uniforms.uColor.value.lerpColors(cBlack, cAmber, k);
        cm.uniforms.uWidth.value = BS.width + (BS.pulseWidth - BS.width) * k;
        km.uniforms.uColor.value.lerpColors(cCase, cCaseA, k);
        km.uniforms.uWidth.value = BS.casing + (BS.pulseCasing - BS.casing) * k;
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- white beads where the line meets each coast
  function beads() {
    const Bd = spec.bead;
    const mk = (end, name, scaleAt) => {
      const g = new THREE.Group(); g.name = name;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(Bd.r, 28, 18), materials.bead);
      ball.position.y = Bd.r * 0.62; ball.castShadow = true;
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(Bd.ring, Bd.ring, 0.006, 36), materials.beadRing);
      ring.position.y = 0.003; ring.castShadow = true;
      g.add(ring, ball);
      g.position.set(end[0], end[1] - P.BORDER.lift, end[2]);
      g.userData.update = (t) => { const s = scaleAt(t); g.visible = s > 0.002; g.scale.setScalar(Math.max(1e-4, s)); };
      return g;
    };
    const g = new THREE.Group(); g.name = "beads";
    const w = mk(BD.ends[0], "beadWest", P.beadW), e = mk(BD.ends[1], "beadEast", P.beadE);
    g.add(w, e);
    g.userData.update = (t) => { w.userData.update(t); e.userData.update(t); };
    return g;
  }

  // ---------------------------------------------------------------- two-scale labels floating above the relief
  function label(key) {
    const L = P.LABELS[key], Ly = LAYOUT[key];
    const cv = newCanvas(Ly.W, Ly.H), x = canvas2d(cv);
    x.clearRect(0, 0, Ly.W, Ly.H);
    x.font = `${spec.text.weight} ${Ly.fontPx}px ${spec.text.font}`;
    x.letterSpacing = `${Ly.track}px`;
    x.textAlign = "left"; x.textBaseline = "middle"; x.fillStyle = PAL.labelInk;
    x.fillText(L.text, Ly.pad, Ly.H / 2 + Ly.fontPx * 0.04);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, opacity: 0 });
    mat.name = `label:${key}`;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(Ly.w, Ly.h), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.renderOrder = 30; mesh.name = `label:${L.text}`;
    const y0 = A.labelY[key];
    mesh.position.set(L.at[0], y0, L.at[1]);
    mesh.userData.update = (t) => {
      const s = P.labelState(t, key);
      mat.opacity = s.a;
      mesh.visible = s.a > 0.003;
      mesh.position.y = y0 - s.drop;
    };
    return mesh;
  }
  function labels() {
    const g = new THREE.Group(); g.name = "labels";
    const n = label("north"), s = label("south");
    g.add(n, s);
    g.userData.update = (t) => { n.userData.update(t); s.userData.update(t); };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: fixed flat plate, rolling line
  /** caption() -> overlay plate; userData.show({ a, b, u, na, nb }) — labels, roll 0..1, step numerals */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w, Hp = Q.h;
    const fontPx = Math.round(Q.cap / capRatio);
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      x.fillStyle = Q.plate; x.fillRect(0, 0, W, H); // flat solid plate: no border, no gradient
      const roll = H * 0.92;
      x.save(); x.beginPath(); x.rect(0, 0, W, H); x.clip();
      const chipX = 18, chipY = (H - Q.chip) / 2, tx = chipX + Q.chip + 22;
      const line = (label, num, dy, alpha) => {
        x.globalAlpha = alpha;
        x.fillStyle = Q.chipFill; x.fillRect(chipX, chipY + dy, Q.chip, Q.chip);
        x.fillStyle = Q.chipInk; x.textAlign = "center"; x.textBaseline = "middle";
        x.font = `${Q.weight} ${Math.round(fontPx * 0.98)}px ${Q.font}`; x.letterSpacing = "0px";
        x.fillText(String(num), chipX + Q.chip / 2, H / 2 + dy + fontPx * 0.04);
        x.fillStyle = Q.ink; x.textAlign = "left";
        x.font = `${Q.weight} ${fontPx}px ${Q.font}`; x.letterSpacing = `${Q.track}px`;
        x.fillText(label.toUpperCase(), tx, H / 2 + dy + fontPx * 0.04);
      };
      // the outgoing label rolls up and fades, the incoming one rolls in from below (fully opaque by mid-roll)
      if (st.e < 1) line(st.a, st.na, -st.e * roll, 1 - st.e);
      if (st.b) line(st.b, st.nb, (1 - st.e) * roll, Math.min(1, st.e * 2));
      x.globalAlpha = 1;
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.x, Q.y);
    mesh.userData.show = (Lb) => {
      const u = Math.round(clamp(Lb.u) * 1000) / 1000;
      const b = u > 0 && Lb.b ? Lb.b : null;
      const e = b ? Math.round(ease.inOutCubic(u) * 1000) / 1000 : 0;
      mesh.userData.set({ a: Lb.a, b, e, na: Lb.na, nb: b ? Lb.nb : 0 });
      mesh.userData.opacity(1);
    };
    /** measured text width of the longest caption (px) for the layout check */
    mesh.userData.measure = (s) => {
      const c = canvas2d(newCanvas(8, 8));
      c.font = `${Q.weight} ${fontPx}px ${Q.font}`; c.letterSpacing = `${Q.track}px`;
      return c.measureText(s.toUpperCase()).width + 18 + Q.chip + 22;
    };
    return mesh;
  }

  /** sun(t): the low sun swings from the west to the north-west during the opening, then holds */
  const sunV = new THREE.Vector3();
  const sun = (t) => {
    const d = P.sunDir(t);
    sunV.set(d[0], d[1], d[2]).multiplyScalar(12).add(sunTarget);
    lights.sun.position.copy(sunV);
    lights.sun.target.position.copy(sunTarget);
    lights.sun.target.updateMatrixWorld();
  };

  /** aim(t): the planner's camera for t, applied to stage.camera (call last, right before stage.render) */
  const aim = (t) => {
    const c = cam.camAt(t), C = stage.camera;
    C.position.set(c.pos[0], c.pos[1], c.pos[2]);
    if (C.fov !== c.fov) { C.fov = c.fov; C.updateProjectionMatrix(); }
    C.lookAt(c.target[0], c.target[1], c.target[2]);
    C.updateMatrixWorld(true);
    return c;
  };

  const props = { map, border, beads, labels, caption };
  return {
    spec, palette: PAL, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: P, motion: P, atlas: A, fingerprint: A.fp, aim, sun, camAt: cam.camAt, capRatio, layout: LAYOUT,
  };
}
