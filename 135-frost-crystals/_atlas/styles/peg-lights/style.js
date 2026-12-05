// styles/peg-lights/style.js — "Peg Lights" (style contract, kit-api §3).
//
// The board is ONE plane whose fragment shader draws every hole of the hex grid (nearest of 9 candidate cells, analytic
// anti-aliasing), the chamfer ring that catches the room light, the faint warm backlight in empty holes and the soft
// halo each lit peg throws on the black plastic (a cols x rows DataTexture of colour x lit, 9 taps). The pegs are ONE
// InstancedMesh (lathe: shaft + flange + domed head) with a small custom shader: translucent plastic in room light plus
// emission when lit, brighter in the core, with a short flash as it seats. The scene never animates anything itself:
// board.userData.update(t, room) reads the plan (pegs.js) for t and writes instance matrices, attributes and the glow
// texture (uploaded at once: determinism). room.userData.setLevel(k) dims the room for the lights-off beat.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { woodTexture, uploadTexture } from "../../kit/textures.js";
import { GLSL_SAFE } from "../../kit/materials.js";
import { clamp, ease, rng } from "../../kit/time.js";
import * as pegs from "./pegs.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

// ------------------------------------------------------------------------------------------------ GLSL
const BOARD_VS = /* glsl */ `
varying vec3 vL; varying vec3 vW;
void main() {
  vL = position;
  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const BOARD_FS = /* glsl */ `
varying vec3 vL; varying vec3 vW;
uniform sampler2D uGlow;
uniform vec3 uSurf, uSheenCol, uBack, uRimCol, uWin;
uniform float uRoom, uBackLv, uHalo, uHaloR, uSheen;
uniform vec2 uField;   // cols, rows
uniform vec3 uGrid;    // pitch, row height, hole radius
uniform float uRimW;
${GLSL_SAFE}
void main() {
  float NC = uField.x, NR = uField.y, P = uGrid.x, RH = uGrid.y, rH = uGrid.z;
  vec2 q = vL.xy;
  float jf = (NR - 1.0) * 0.5 - q.y / RH;
  float j0 = floor(jf + 0.5);
  float dmin = 1e3;
  vec3 glow = vec3(0.0);
  float R2 = uHaloR * uHaloR;
  for (int dj = -2; dj <= 2; dj++) {
    float j = j0 + float(dj);
    float off = mod(j, 2.0) * 0.5;
    float i0 = floor(q.x / P + (NC - 0.5) * 0.5 - off + 0.5);
    for (int di = -2; di <= 2; di++) {
      float i = i0 + float(di);
      vec2 c = vec2((i + off - (NC - 0.5) * 0.5) * P, ((NR - 1.0) * 0.5 - j) * RH);
      vec2 dq = q - c;
      float d2 = dot(dq, dq);
      float inside = step(0.0, i) * step(i, NC - 1.0) * step(0.0, j) * step(j, NR - 1.0);
      vec3 g = texture2D(uGlow, vec2((clamp(i, 0.0, NC - 1.0) + 0.5) / NC, (clamp(j, 0.0, NR - 1.0) + 0.5) / NR)).rgb;
      float w = clamp(1.0 - d2 / R2, 0.0, 1.0);          // compact kernel: zero before the 5 x 5 neighbourhood ends
      glow += g * inside * w * w * w;
      dmin = min(dmin, sqrt(d2) + (1.0 - inside) * 1e3);
    }
  }
  float aa = max(fwidth(dmin), 1e-5) * 0.8;
  float hole = 1.0 - smoothstep(rH - aa, rH + aa, dmin);
  float rim = smoothstep(rH - aa, rH + aa, dmin) * (1.0 - smoothstep(rH + uRimW - aa, rH + uRimW + aa, dmin));
  // satin black plastic: a dim base + a broad soft reflection of the room's window
  vec3 V = safeNorm(cameraPosition - vW);
  vec3 R = reflect(-V, vec3(0.0, 0.0, 1.0));
  float sh = safePow(clamp(0.5 + 0.5 * dot(R, safeNorm(uWin)), 0.0, 1.0), 5.0);
  vec3 surf = uSurf * (0.2 + 0.8 * uRoom) + uSheenCol * uSheen * uRoom * sh;
  // empty hole: warm light from the lightbox, brighter in the middle
  float c01 = clamp(dmin / rH, 0.0, 1.0);
  vec3 holeCol = uBack * uBackLv * (0.06 + 0.94 * exp(-c01 * c01 * 4.5));
  vec3 rimCol = uRimCol * (0.08 + 0.92 * uRoom) * (0.6 + 0.4 * sh);
  vec3 col = surf * (1.0 - hole - rim) + holeCol * hole + rimCol * rim;
  col += glow * uHalo;
  gl_FragColor = vec4(col, 1.0);
}`;

const PEG_VS = /* glsl */ `
attribute vec3 aCol; attribute float aLit; attribute float aFlash;
varying vec3 vN; varying vec3 vC; varying float vLit; varying float vFlash; varying vec3 vW; varying float vZ;
void main() {
  vec4 p = vec4(position, 1.0);
  #ifdef USE_INSTANCING
  p = instanceMatrix * p;
  #endif
  vec4 w = modelMatrix * p;
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vC = aCol; vLit = aLit; vFlash = aFlash; vZ = position.z;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const PEG_FS = /* glsl */ `
varying vec3 vN; varying vec3 vC; varying float vLit; varying float vFlash; varying vec3 vW; varying float vZ;
uniform float uRoom, uEmit, uAmb, uFlash;
uniform vec3 uKey;
${GLSL_SAFE}
void main() {
  vec3 N = safeNorm(vN);
  vec3 V = safeNorm(cameraPosition - vW);
  vec3 L = safeNorm(uKey);
  float facing = clamp(dot(N, V), 0.0, 1.0);
  float diff = clamp(dot(N, L), 0.0, 1.0);
  // translucent plastic in room light: own colour, a soft wrap, a glossy highlight
  vec3 base = vC * uRoom * uAmb * (0.35 + 0.65 * (0.3 + 0.7 * diff));
  float spec = safePow(clamp(dot(reflect(-L, N), V), 0.0, 1.0), 48.0) * uRoom * 0.55;
  // lit from behind: emission, hotter in the core (facing the camera), a whitish centre and a short flash
  float core = 0.5 + 0.5 * facing;
  float lv = vLit * (uEmit + uFlash * vFlash);
  vec3 emit = vC * lv * core + vec3(1.0, 0.94, 0.84) * lv * 0.22 * safePow(facing, 8.0);
  // the shaft (inside the hole) stays dark
  float shaft = smoothstep(-0.0005, 0.0012, vZ);
  gl_FragColor = vec4((base + emit) * shaft + vec3(spec) * shaft, 1.0);
}`;

// ------------------------------------------------------------------------------------------------ createStyle
/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const pegLin = pegs.COLORS.map((n) => lin(spec.pegColors[n]));
  const BX = spec.box, BD = spec.board, PG = spec.peg;
  const pitch = pegs.BOARD.pitch;
  /** plate size + world height of the board centre (the lightbox stands on the table at y = 0) */
  const { plateW, plateH, boardY } = pegs.layout(BX);

  // ---------------------------------------------------------------- peg geometry (axis +z, z = 0 at the board face)
  function pegGeometry(segs = 18) {
    const r = PG.head * pitch, hh = PG.headH * pitch, rs = PG.shaft * pitch;
    const prof = [[0.0001, -0.6 * pitch], [rs, -0.6 * pitch], [rs, -0.0004], [r * 0.96, 0.0], [r, 0.0006], [r * 0.99, hh * 0.5]];
    for (let k = 1; k <= 6; k++) { const a = (k / 6) * (Math.PI / 2); prof.push([Math.max(0.0001, r * 0.99 * Math.cos(a)), hh * 0.5 + hh * 0.5 * Math.sin(a)]); }
    const g = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), segs);
    g.rotateX(Math.PI / 2);
    return g;
  }

  // ---------------------------------------------------------------- the room: wall, table, tray of loose pegs
  function room() {
    const R = spec.room;
    const g = new THREE.Group(); g.name = "room";
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(R.wallW, R.wallH), materials.wall);
    wall.position.set(0, R.wallH / 2 - 0.2, R.wallZ); wall.receiveShadow = true; wall.name = "wall";
    g.add(wall);
    const T = R.table;
    const wood = woodTexture({ size: 512, boards: 4, seed: 131, grainFreq: 10, contrast: 0.35, dark: "#cfae82", mid: "#e6cda6", light: "#f3e2c4", seam: "#b8925f" });
    wood.repeat?.set?.(1.2, 0.8);
    const topMat = materials.table.clone(); topMat.map = wood; topMat.name = "birch";
    const top = new THREE.Mesh(new THREE.BoxGeometry(T.w, T.h, T.d), [materials.tableEdge, materials.tableEdge, topMat, materials.tableEdge, materials.tableEdge, materials.tableEdge]);
    top.position.set(0, -T.h / 2, T.z - T.d / 2 + 0.35); top.receiveShadow = true; top.name = "table";
    g.add(top);
    // the tray: a shallow open box with loose pegs lying in it
    const Y = R.tray;
    const tray = new THREE.Group(); tray.name = "tray";
    const th = 0.004;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(Y.w, th, Y.d), materials.tray);
    floor.position.y = th / 2; tray.add(floor);
    for (const [w, d, x, z] of [[Y.w, th, 0, Y.d / 2 - th / 2], [Y.w, th, 0, -Y.d / 2 + th / 2], [th, Y.d, Y.w / 2 - th / 2, 0], [th, Y.d, -Y.w / 2 + th / 2, 0]]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(w, Y.h, d), materials.tray);
      s.position.set(x, Y.h / 2, z); s.castShadow = true; s.receiveShadow = true; tray.add(s);
    }
    floor.receiveShadow = true;
    const looseMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0, clearcoat: 0.25, envMapIntensity: 0.4 });
    looseMat.name = "loosePeg";
    const loose = new THREE.InstancedMesh(pegGeometry(14), looseMat, Y.pegs);
    const r = rng(Y.seed), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let k = 0; k < Y.pegs; k++) {
      const layer = k < Y.pegs * 0.6 ? 0 : 1;
      e.set(Math.PI / 2 + r.range(-0.3, 0.3), r.range(0, Math.PI * 2), r.range(-0.4, 0.4), "YXZ");
      q.setFromEuler(e);
      m.compose(new THREE.Vector3(r.range(-Y.w / 2 + 0.012, Y.w / 2 - 0.012), th + pitch * 0.42 + layer * pitch * 0.5, r.range(-Y.d / 2 + 0.012, Y.d / 2 - 0.012)), q, new THREE.Vector3(1, 1, 1));
      loose.setMatrixAt(k, m);
      loose.setColorAt(k, pegLin[r.int(0, 8)].clone().multiplyScalar(0.8));
    }
    loose.castShadow = true; loose.receiveShadow = true;
    tray.add(loose);
    tray.position.set(Y.x, 0, Y.z);
    g.add(tray);
    const base = {
      sky: lights.sky?.intensity ?? 0, key: lights.key?.intensity ?? 0, fill: lights.fill?.intensity ?? 0,
      env: spec.world.environmentIntensity ?? 1,
    };
    const bg0 = lin(P.bg);
    g.userData = {
      wall, table: top, tray,
      trayWorld: [Y.x, 0, Y.z],
      /** setLevel(k): 1 = bright craft room, ~0 = lights off */
      setLevel(k) {
        if (lights.sky) lights.sky.intensity = base.sky * k;
        if (lights.key) lights.key.intensity = base.key * k;
        if (lights.fill) lights.fill.intensity = base.fill * k;
        stage.scene.environmentIntensity = base.env * k;
        if (stage.scene.background?.isColor) stage.scene.background.copy(bg0).multiplyScalar(k);
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- the lightbox, the board and the pegs
  function pegBoard(plan) {
    const g = new THREE.Group(); g.name = "pegBoard";
    // case: a frame standing proud of the board, a deep back box and a plinth
    const fw = plateW + 2 * BX.border, fh = plateH + 2 * BX.border;
    const frame = new THREE.Group(); frame.name = "case";
    const bar = (w, h, x, y) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, BX.lip + 0.012), materials.case); b.position.set(x, y, BX.lip / 2 - 0.006); b.castShadow = true; b.receiveShadow = true; frame.add(b); };
    bar(fw, BX.border, 0, plateH / 2 + BX.border / 2);
    bar(fw, BX.border, 0, -plateH / 2 - BX.border / 2);
    bar(BX.border, plateH, -plateW / 2 - BX.border / 2, 0);
    bar(BX.border, plateH, plateW / 2 + BX.border / 2, 0);
    const back = new THREE.Mesh(new THREE.BoxGeometry(fw - 0.004, fh - 0.004, BX.depth), materials.caseDark);
    back.position.z = -BX.depth / 2 - 0.006; back.castShadow = true; frame.add(back);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(fw + 0.03, BX.base, BX.depth + 0.05), materials.case);
    plinth.position.set(0, -fh / 2 - BX.base / 2, -BX.depth / 2 + 0.012); plinth.castShadow = true; plinth.receiveShadow = true;
    frame.add(plinth);
    g.add(frame);
    // the board plate (holes, backlight, halos in the shader)
    const NC = pegs.BOARD.cols, NR = pegs.BOARD.rows;
    const glowData = new Uint8Array(NC * NR * 4);
    const glowTex = new THREE.DataTexture(glowData, NC, NR, THREE.RGBAFormat, THREE.UnsignedByteType);
    glowTex.minFilter = THREE.NearestFilter; glowTex.magFilter = THREE.NearestFilter; glowTex.generateMipmaps = false;
    glowTex.colorSpace = THREE.NoColorSpace; glowTex.needsUpdate = true;
    const UB = {
      uGlow: { value: glowTex },
      uSurf: { value: lin(P.board) }, uSheenCol: { value: lin("#fff1e2") }, uBack: { value: lin(P.backlight) },
      uRimCol: { value: lin("#5a5c68") }, uWin: { value: new THREE.Vector3(-0.5, 0.7, 0.5) },
      uRoom: { value: 1 }, uBackLv: { value: BD.back }, uHalo: { value: BD.halo }, uHaloR: { value: BD.haloR * pitch }, uSheen: { value: BD.sheen },
      uField: { value: new THREE.Vector2(NC, NR) }, uGrid: { value: new THREE.Vector3(pitch, pegs.ROW_H, BD.hole * pitch) },
      uRimW: { value: BD.rim * pitch },
    };
    UB.uSurf.value.multiplyScalar(BD.surface / Math.max(1e-4, (UB.uSurf.value.r + UB.uSurf.value.g + UB.uSurf.value.b) / 3));
    const boardMat = new THREE.ShaderMaterial({ uniforms: UB, vertexShader: BOARD_VS, fragmentShader: BOARD_FS });
    boardMat.name = "pegBoardPlate";
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(plateW, plateH), boardMat);
    plate.name = "plate"; plate.receiveShadow = false;
    g.add(plate);
    // the pegs: one instance per hole
    const N = plan.cells.length;
    const geo = pegGeometry(18);
    const aCol = new Float32Array(N * 3), aLit = new Float32Array(N), aFlash = new Float32Array(N);
    plan.cells.forEach((c, k) => { const col = pegLin[c.color]; aCol[k * 3] = col.r; aCol[k * 3 + 1] = col.g; aCol[k * 3 + 2] = col.b; });
    geo.setAttribute("aCol", new THREE.InstancedBufferAttribute(aCol, 3));
    const litAttr = new THREE.InstancedBufferAttribute(aLit, 1); litAttr.setUsage(THREE.DynamicDrawUsage);
    const flashAttr = new THREE.InstancedBufferAttribute(aFlash, 1); flashAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aLit", litAttr); geo.setAttribute("aFlash", flashAttr);
    const UP = {
      uRoom: { value: 1 }, uEmit: { value: PG.emit }, uAmb: { value: PG.ambient }, uFlash: { value: PG.flash },
      uKey: { value: new THREE.Vector3(...PG.key) },
    };
    const pegMat = new THREE.ShaderMaterial({ uniforms: UP, vertexShader: PEG_VS, fragmentShader: PEG_FS });
    pegMat.name = "pegLight";
    const inst = new THREE.InstancedMesh(geo, pegMat, N);
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    inst.frustumCulled = false; inst.name = "pegs";
    g.add(inst);
    g.position.set(0, boardY, 0);
    const m = new THREE.Matrix4();

    g.userData = {
      plate, pegs: inst, frame, uniforms: { board: UB, peg: UP }, plateW, plateH, boardY,
      /** update(t, dark): every peg pose, lit level and the halo texture from the plan at t; dark = 0 lit room .. 1 lights off */
      update(t, dark = 0) {
        let k = 0;
        for (const c of plan.cells) {
          const s = plan.pegAt(c, t);
          if (s.vis) m.makeTranslation(s.p[0], s.p[1], s.p[2]); else m.makeScale(0, 0, 0);
          inst.setMatrixAt(k, m);
          aLit[k] = s.lit;
          aFlash[k] = s.age >= 0 ? Math.exp(-s.age / PG.flashT) : 0;
          const o = (c.j * NC + c.i) * 4, col = pegLin[c.color];
          glowData[o] = Math.round(clamp(col.r * s.lit) * 255);
          glowData[o + 1] = Math.round(clamp(col.g * s.lit) * 255);
          glowData[o + 2] = Math.round(clamp(col.b * s.lit) * 255);
          glowData[o + 3] = 255;
          k++;
        }
        inst.instanceMatrix.needsUpdate = true;
        litAttr.needsUpdate = true; flashAttr.needsUpdate = true;
        uploadTexture(stage, glowTex);
        const room = 1 - dark * (1 - spec.dark.room);
        UB.uRoom.value = room; UP.uRoom.value = room;
        UB.uBackLv.value = BD.back + (BD.backDark - BD.back) * dark;
        UB.uHalo.value = BD.halo + (BD.haloDark - BD.halo) * dark;
        UP.uEmit.value = PG.emit + (PG.emitDark - PG.emit) * dark;
        return room;
      },
      /** world position of a board-local point */
      worldOf(p) { return [p[0], p[1] + boardY, p[2]]; },
    };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: fixed plate, one-line labels
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const tx0 = 6 + 96;
    const sizeFor = (s) => {
      mx.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const w = mx.measureText(s).width, avail = Q.w - (tx0 - 6) - 30;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(10,10,30,0.35)"; x.beginPath(); x.roundRect(ox + 4, oy + 8, pw, ph, 22); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 22); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 4; x.beginPath(); x.roundRect(ox + 2, oy + 2, pw - 4, ph - 4, 20); x.stroke();
      // three glowing pegs as the accent (a little hex cluster)
      const cx = ox + 48, cy = oy + ph / 2;
      [[-13, -11, 0], [13, -11, 1], [0, 12, 2]].forEach(([dx, dy, n]) => {
        x.fillStyle = Q.dots[n]; x.beginPath(); x.arc(cx + dx, cy + dy, 10.5, 0, Math.PI * 2); x.fill();
        x.fillStyle = "rgba(255,255,255,0.55)"; x.beginPath(); x.arc(cx + dx - 3, cy + dy - 3, 3.5, 0, Math.PI * 2); x.fill();
      });
      x.save(); x.beginPath(); x.rect(tx0 - 6, oy + 6, pw - (tx0 - ox) - 6, ph - 12); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const roll = ph * 0.95;
      const line = (s, size, dy) => { x.font = `${Q.weight} ${size}px ${Q.font}`; x.fillText(s, tx0, oy + ph / 2 + size * 0.05 + dy); };
      if (st.e < 1) line(st.a, st.sa, -st.e * roll);
      if (st.b) line(st.b, st.sb, (1 - st.e) * roll);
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

  const props = { room, pegBoard, caption, pegGeometry };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: pegs, motion: pegs, boardY, plateW, plateH,
  };
}
