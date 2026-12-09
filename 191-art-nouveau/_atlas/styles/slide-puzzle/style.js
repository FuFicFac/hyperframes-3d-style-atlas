// styles/slide-puzzle/style.js — "Slide Puzzle" (style contract, kit-api §3).
//
// A chunky walnut tray on a pale birch desk, a dark green felt floor, fifteen rounded beech tiles. One picture (a bold
// four-colour sunrise over two hills, drawn once into a 2048 px canvas atlas) is painted across the tiles: each tile's
// material samples its own window of the atlas from its OBJECT-space position, so the paint stays on the tile while it
// slides, wraps a little over the rounded top edge and leaves the sides as bare beech. The engraved number in each
// tile's corner is in the atlas too (pale wood showing through the paint, a dark wall on the shadow side).
// Nothing animates itself: tiles.userData.update(t) asks the plan (puzzle-plan.js) for every tile pose, outline level,
// row-lock glint and the final light sweep; trail.userData.update(t) for the dotted path of the gap.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { woodTexture, canvasTexture, noiseTexture } from "../../kit/textures.js";
import { RoundedBoxGeometry, contactShadow } from "../../kit/builders.js";
import { clamp, ease } from "../../kit/time.js";
import * as puzzle from "./puzzle-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const C3 = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC, P = spec.palette, Z = spec.puzzle;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const pitch = Z.pitch, W = Z.tile, H = Z.thick;
  const inner = puzzle.N * pitch + 2 * Z.clearance;
  /** cell centre in tray space (x right, z toward the viewer = down the picture) */
  const cellXZ = (r, c) => [(c - 1.5) * pitch, (r - 1.5) * pitch];

  // ---------------------------------------------------------------- the picture atlas (drawn once)
  function pictureCanvas() {
    const Pc = spec.picture, S = Pc.px;
    const cv = newCanvas(S, S), x = canvas2d(cv);
    x.fillStyle = P.sky; x.fillRect(0, 0, S, S);
    const sx = Pc.sun.u * S, sy = Pc.sun.v * S, sr = Pc.sun.r * S;
    // rays: wedges fanning upward from the sun, starting a little outside the disc
    x.fillStyle = P.sun;
    const n = Pc.rays.count, hw = ((Pc.rays.width * Math.PI) / 180) / 2, r0 = sr * Pc.rays.start, R = S * 2;
    for (let i = 0; i < n; i++) {
      const a = Math.PI + (Math.PI * (i + 0.5)) / n;
      x.beginPath();
      x.moveTo(sx + r0 * Math.cos(a - hw), sy + r0 * Math.sin(a - hw));
      x.lineTo(sx + R * Math.cos(a - hw), sy + R * Math.sin(a - hw));
      x.lineTo(sx + R * Math.cos(a + hw), sy + R * Math.sin(a + hw));
      x.lineTo(sx + r0 * Math.cos(a + hw), sy + r0 * Math.sin(a + hw));
      x.closePath(); x.fill();
    }
    x.beginPath(); x.arc(sx, sy, sr, 0, Math.PI * 2); x.fill();
    // hills: smooth curves through the control points, closed along the bottom
    const hill = (pts, color) => {
      const p = pts.map(([u, v]) => [u * S, v * S]);
      x.fillStyle = color;
      x.beginPath();
      x.moveTo(-4, S + 4); x.lineTo(-4, p[0][1]); x.lineTo(p[0][0], p[0][1]);
      for (let i = 1; i < p.length - 1; i++) {
        const mx = (p[i][0] + p[i + 1][0]) / 2, my = (p[i][1] + p[i + 1][1]) / 2;
        x.quadraticCurveTo(p[i][0], p[i][1], mx, my);
      }
      const L = p[p.length - 1];
      x.lineTo(L[0], L[1]); x.lineTo(S + 4, L[1]); x.lineTo(S + 4, S + 4);
      x.closePath(); x.fill();
    };
    hill(Pc.hillBack, P.hillBack);
    hill(Pc.hillFront, P.hillFront);
    // engraved numbers: top-left corner of each tile's visible top, cut through the paint to pale wood
    const ppm = S / (puzzle.N * pitch), Nm = Pc.number;
    const fontPx = Math.round((Nm.cap * ppm) / 0.71);
    x.font = `${Nm.weight} ${fontPx}px ${Nm.font}`;
    x.textBaseline = "alphabetic"; x.textAlign = "left";
    for (let k = 1; k < puzzle.CELLS; k++) {
      const r = (k - 1) >> 2, c = (k - 1) & 3;
      const X0 = (c * pitch + pitch / 2 - W / 2 + Nm.inset) * ppm;
      const Y0 = (r * pitch + pitch / 2 - W / 2 + Nm.inset + Nm.cap) * ppm;
      const s = Nm.shadow;
      x.lineJoin = "round";
      x.strokeStyle = "rgba(40,22,10,0.45)"; x.lineWidth = s * 2.2; x.strokeText(String(k), X0, Y0);
      x.fillStyle = P.engraveShadow; x.fillText(String(k), X0 - s, Y0 - s);
      x.fillStyle = P.engrave; x.fillText(String(k), X0, Y0);
    }
    return cv;
  }
  const picTex = canvasTexture(pictureCanvas(), { repeat: [1, 1], anisotropy: 8 });
  picTex.wrapS = picTex.wrapT = THREE.ClampToEdgeWrapping;

  // ---------------------------------------------------------------- materials
  const beechTex = woodTexture({ size: 512, boards: 1, seed: 190, contrast: 0.32, grainFreq: 9, dark: "#d2a978", mid: "#e4c394", light: "#f2dcb6", seam: "#e0be8e", repeat: [1, 1] });
  const walnutTex = woodTexture({ size: 512, boards: 3, seed: 91, contrast: 0.45, dark: "#4a2a17", mid: P.tray, light: "#a06a42", seam: "#331c0f", repeat: [3, 3] });
  const deskTex = woodTexture({ size: 1024, boards: 6, seed: 19, contrast: 0.28, dark: "#dcc6a2", mid: "#ebdcc2", light: "#f6ecdb", seam: "#cdb38c", repeat: spec.room.desk.repeat });
  const feltTex = noiseTexture({ size: 256, scale: 24, octaves: 2, seed: 7, colorA: "#173129", colorB: "#24473d", contrast: 0.9, repeat: [2, 2] });

  const OL = spec.outline;
  const tileMaterial = (tile) => {
    const m = materials.tile.clone();
    m.map = beechTex;
    const home = tile - 1, r = home >> 2, c = home & 3, span = puzzle.N * pitch;
    const U = {
      uPic: { value: picTex },
      uRect: { value: new THREE.Vector4((c * pitch + pitch / 2 - W / 2) / span, (r * pitch + pitch / 2 - W / 2) / span, W / span, W / span) },
      uHalf: { value: W / 2 },
      uOutline: { value: 0 },
      uOut: { value: new THREE.Vector3(OL.inner, OL.outer, OL.edge) },
      uAmber: { value: C3(P.amber) },
      uAmberEdge: { value: C3(P.amberEdge) },
      uOutLevel: { value: OL.level },
      uGlint: { value: 0 },
      uGlintCol: { value: C3(P.glint) },
      uSweepPos: { value: -9 },
      uSweepDir: { value: new THREE.Vector2(...spec.sweep.dir).normalize() },
      uSweepW: { value: spec.sweep.width },
      uSweepLevel: { value: spec.sweep.level },
      uPaintRough: { value: 0.42 },
    };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vPzObj;\nvarying vec3 vPzN;\nvarying vec3 vPzW;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPzObj = position;\nvPzN = normal;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvPzW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
varying vec3 vPzObj;
varying vec3 vPzN;
varying vec3 vPzW;
uniform sampler2D uPic;
uniform vec4 uRect;
uniform float uHalf, uOutline, uOutLevel, uGlint, uSweepPos, uSweepW, uSweepLevel, uPaintRough;
uniform vec3 uOut, uAmber, uAmberEdge, uGlintCol;
uniform vec2 uSweepDir;`)
        .replace("#include <map_fragment>", `#include <map_fragment>
float pzTop = smoothstep(0.5, 0.78, vPzN.y);
vec2 pzQ = clamp(vPzObj.xz / (2.0 * uHalf) + 0.5, 0.0, 1.0);
vec2 pzUV = uRect.xy + pzQ * uRect.zw;
vec3 pzPaint = texture2D(uPic, vec2(pzUV.x, 1.0 - pzUV.y)).rgb;
float pzWood = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
pzPaint *= 0.9 + 0.16 * pzWood;
diffuseColor.rgb = mix(diffuseColor.rgb, pzPaint, pzTop);
float pzD = uHalf - max(abs(vPzObj.x), abs(vPzObj.z));
float pzBand = smoothstep(uOut.x, uOut.x + 0.0006, pzD) * (1.0 - smoothstep(uOut.y - 0.0006, uOut.y, pzD));
float pzEdge = smoothstep(uOut.x - uOut.z, uOut.x - uOut.z + 0.0005, pzD) * (1.0 - smoothstep(uOut.y + uOut.z - 0.0005, uOut.y + uOut.z, pzD));
float pzTopFlat = smoothstep(0.9, 0.98, vPzN.y);
diffuseColor.rgb = mix(diffuseColor.rgb, uAmberEdge, pzEdge * uOutline * pzTopFlat);
diffuseColor.rgb = mix(diffuseColor.rgb, uAmber, pzBand * uOutline * pzTopFlat);
float pzS = dot(vPzW.xz, uSweepDir);
float pzSd = (pzS - uSweepPos) / uSweepW;
float pzSweep = exp(-pzSd * pzSd) * pzTop;`)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, uPaintRough, pzTop);")
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
totalEmissiveRadiance += uAmber * (pzBand * uOutline * pzTopFlat * uOutLevel);
totalEmissiveRadiance += uGlintCol * (uGlint * pzTop + pzSweep * uSweepLevel) * (0.45 * diffuseColor.rgb + 0.2);`);
    };
    m.customProgramCacheKey = () => "slide-puzzle-tile";
    m.userData.U = U;
    return m;
  };

  // ---------------------------------------------------------------- the set: desk, tray, felt
  function room() {
    const g = new THREE.Group();
    const D = spec.room.desk;
    const desk = new THREE.Mesh(new THREE.PlaneGeometry(D.w, D.d), materials.desk.clone());
    desk.material.map = deskTex;
    desk.rotation.x = -Math.PI / 2; desk.receiveShadow = true;
    g.add(desk);
    const cs = contactShadow({ w: inner + 2 * Z.border + 0.07, opacity: 0.4, color: "#2a1a0e", y: 0.0008 });
    g.add(cs);
    return g;
  }
  function tray() {
    const g = new THREE.Group();
    const half = inner / 2, oh = half + Z.border, ro = 0.014, b = Z.rimBevel;
    const s = new THREE.Shape();
    s.moveTo(-oh + ro, -oh); s.lineTo(oh - ro, -oh); s.quadraticCurveTo(oh, -oh, oh, -oh + ro);
    s.lineTo(oh, oh - ro); s.quadraticCurveTo(oh, oh, oh - ro, oh);
    s.lineTo(-oh + ro, oh); s.quadraticCurveTo(-oh, oh, -oh, oh - ro);
    s.lineTo(-oh, -oh + ro); s.quadraticCurveTo(-oh, -oh, -oh + ro, -oh);
    const hole = new THREE.Path();
    hole.moveTo(-half, -half); hole.lineTo(-half, half); hole.lineTo(half, half); hole.lineTo(half, -half); hole.lineTo(-half, -half);
    s.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(s, { depth: Z.rimTop - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 3, curveSegments: 6 });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, b, 0);
    geo.computeVertexNormals();
    const mat = materials.tray.clone(); mat.map = walnutTex;
    const rim = new THREE.Mesh(geo, mat);
    rim.castShadow = rim.receiveShadow = true;
    g.add(rim);
    const fm = materials.felt.clone(); fm.map = feltTex;
    const felt = new THREE.Mesh(new THREE.BoxGeometry(inner, Z.floorY, inner), fm);
    felt.position.y = Z.floorY / 2; felt.receiveShadow = true;
    g.add(felt);
    return g;
  }

  // ---------------------------------------------------------------- the tiles
  function tiles(plan) {
    const g = new THREE.Group();
    const geo = new RoundedBoxGeometry(W, H, W, 3, Z.radius);
    const list = [];
    for (let k = 1; k < puzzle.CELLS; k++) {
      const m = new THREE.Mesh(geo, tileMaterial(k));
      m.castShadow = m.receiveShadow = true;
      m.name = `tile${k}`;
      g.add(m);
      list[k] = m;
    }
    const axis = new THREE.Vector3(), q = new THREE.Quaternion(), off = new THREE.Vector3();
    const yC = Z.floorY + H / 2, D2R = Math.PI / 180;
    g.userData.update = (t) => {
      const sw = plan.sweepAt(t), sweepPos = sw < 0 || sw > 1 ? -9 : -0.42 + 0.84 * ease.inOutSine(sw);
      for (let k = 1; k < puzzle.CELLS; k++) {
        const m = list[k], p = plan.tileAt(k, t);
        const [x, z] = cellXZ(p.r, p.c);
        if (p.moving && p.lift > 0) {
          const th = (p.n > 1 ? Z.lift.push : Z.lift.single) * D2R * p.lift;
          axis.set(-p.dr, 0, p.dc).normalize();
          q.setFromAxisAngle(axis, th);
          off.set((p.dc * W) / 2, H / 2, (p.dr * W) / 2).applyQuaternion(q);
          m.position.set(x - (p.dc * W) / 2 + off.x, Z.floorY + off.y, z - (p.dr * W) / 2 + off.z);
          m.quaternion.copy(q);
        } else {
          m.position.set(x, yC, z);
          m.quaternion.identity();
        }
        const U = m.material.userData.U;
        U.uOutline.value = plan.outlineLevel(k, t);
        U.uGlint.value = plan.glintAt(k, t) * spec.glint.level;
        U.uSweepPos.value = sweepPos;
      }
    };
    g.userData.list = list;
    return g;
  }

  // ---------------------------------------------------------------- the gap's dotted trail
  function trail(plan) {
    const T = spec.trail, cells = plan.trailCells;
    const pts = cells.map((c) => cellXZ(c >> 2, c & 3));
    const dots = []; // { x, z, a (cells along the path) }
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
      const n = Math.max(1, Math.round(pitch / T.spacing));
      for (let j = i === 0 ? 0 : 1; j <= n; j++) dots.push({ x: x0 + ((x1 - x0) * j) / n, z: z0 + ((z1 - z0) * j) / n, a: i + j / n, k: i === 0 && j === 0 ? T.start : 1 });
    }
    const S = 64, cv = newCanvas(S, S), x = canvas2d(cv);
    x.clearRect(0, 0, S, S);
    x.fillStyle = P.trail; x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 1, 0, Math.PI * 2); x.fill();
    x.fillStyle = P.trailCore; x.beginPath(); x.arc(S / 2, S / 2, (S / 2 - 1) * (T.r / T.rim), 0, Math.PI * 2); x.fill();
    const tex = canvasTexture(cv, { repeat: [1, 1] });
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: T.opacity, toneMapped: false });
    const geo = new THREE.PlaneGeometry(2 * T.rim, 2 * T.rim);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, dots.length));
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    const y = Z.floorY + H + 0.0012, M4 = new THREE.Matrix4(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
    mesh.userData.update = (t) => {
      const st = plan.trailAt(t);
      mesh.visible = st.alpha > 0.002 && dots.length > 0;
      mat.opacity = T.opacity * st.alpha;
      dots.forEach((d, i) => {
        const on = d.a <= st.s + 1e-6;
        if (on) M4.makeScale(d.k, 1, d.k).setPosition(d.x, y, d.z); else M4.copy(zero);
        mesh.setMatrixAt(i, M4);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
    mesh.userData.dots = dots;
    return mesh;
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
      const w = mx.measureText(s).width, avail = Q.w - 150;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, Wc, Hc, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(20,14,8,0.28)"; x.beginPath(); x.roundRect(ox + 4, oy + 8, pw, ph, 22); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 22); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 4; x.beginPath(); x.roundRect(ox + 2, oy + 2, pw - 4, ph - 4, 20); x.stroke();
      // accent: a tiny 3 x 3 slide puzzle, one cell empty
      const cs = 19, gx = ox + 26, gy = oy + ph / 2 - (3 * cs + 4) / 2;
      const cols = [P.sky, P.sun, P.sky, P.sun, P.sun, P.hillBack, P.hillBack, P.hillFront];
      let n = 0;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
        if (r === 2 && c === 2) { x.fillStyle = P.felt; x.fillRect(gx + c * (cs + 2), gy + r * (cs + 2), cs, cs); continue; }
        x.fillStyle = cols[n++]; x.beginPath(); x.roundRect(gx + c * (cs + 2), gy + r * (cs + 2), cs, cs, 3); x.fill();
      }
      const tx = ox + pw / 2 + 40;
      x.save(); x.beginPath(); x.rect(ox + 100, oy + 6, pw - 112, ph - 12); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "center";
      const roll = ph * 0.9;
      const lineAt = (s, size, dy) => { x.font = `${Q.weight} ${size}px ${Q.font}`; x.fillText(s, tx, oy + ph / 2 + size * 0.04 + dy); };
      if (st.e < 1) lineAt(st.a, st.sa, -st.e * roll);
      if (st.b) lineAt(st.b, st.sb, (1 - st.e) * roll);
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

  const props = { room, tray, tiles, trail, caption, pictureCanvas };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: puzzle, motion: puzzle, helpers: { cellXZ, inner },
  };
}
