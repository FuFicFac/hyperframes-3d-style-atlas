// styles/pin-tumbler/style.js — "Pin Tumbler" (style contract, kit-api §3).
//
// A polished brass pin-tumbler lock cut in half lengthwise (z <= 0 kept), on a walnut plinth on a maple bench. The
// housing and plug are built from cross-sections extruded along x (bore, tower, square chambers, keyway): one
// cross-section per span between chambers, so no CSG. Cut faces (object-space normal +z) are tinted in the shader:
// pale satin brass on the housing, deeper gold on the plug, so the shear line between them reads even before the
// bright line drawn on it. Pins (lathed), springs (a coil rewritten from its length each frame), keys (the bitting
// profile extruded) and the bolt are full 3D in front of the cut. Nothing animates itself: lock.userData.update(t)
// asks the plan (bitting.js) for every pin height, key position, plug angle, bolt throw, flash, marker and glow at t.
// The brass only looks like brass because it has something to reflect: env() bakes a bright workshop into a PMREM once.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { woodTexture, canvasTexture } from "../../kit/textures.js";
import { clamp, ease } from "../../kit/time.js";
import * as bitting from "./bitting.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const C3 = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC, P = spec.palette;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const LK = bitting.LOCK;

  // ---------------------------------------------------------------- environment: a bright workshop, baked once
  function env() {
    const E = spec.env, room = new THREE.Scene();
    const flat = (color, level, w, h) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: C3(color, level), side: THREE.DoubleSide, toneMapped: false }));
    const { w: RW, h: RH, d: RD, floorY } = E.room;
    const add = (m, pos, rotY = 0, rotX = 0) => { m.position.set(...pos); m.rotation.set(rotX, rotY, 0); room.add(m); return m; };
    add(flat(E.floor.color, E.floor.level, RW, RD), [0, floorY, 0], 0, -Math.PI / 2);
    add(flat(E.ceiling.color, E.ceiling.level, RW, RD), [0, floorY + RH, 0], 0, Math.PI / 2);
    add(flat(E.wall.color, E.wall.level, RW, RH), [0, floorY + RH / 2, -RD / 2]);
    add(flat(E.wall.color, E.wall.level, RW, RH), [0, floorY + RH / 2, RD / 2], Math.PI);
    add(flat(E.wall.color, E.wall.level * 0.92, RD, RH), [-RW / 2, floorY + RH / 2, 0], Math.PI / 2);
    add(flat(E.wall.color, E.wall.level * 0.9, RD, RH), [RW / 2, floorY + RH / 2, 0], -Math.PI / 2);
    const Wd = E.window, x = -RW / 2 + 0.02;
    const [nx, ny] = Wd.panes, pw = Wd.w / nx, ph = Wd.h / ny;
    add(flat(Wd.frame, 1, Wd.w + 0.3, Wd.h + 0.3), [x - 0.005, Wd.y, 0.6], Math.PI / 2);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      add(flat(Wd.color, Wd.level * (1 - 0.06 * j), pw - Wd.mullion, ph - Wd.mullion), [x, Wd.y - Wd.h / 2 + ph * (j + 0.5), 0.6 - Wd.w / 2 + pw * (i + 0.5)], Math.PI / 2);
    }
    const B = E.back;
    add(flat(B.color, B.level, B.w, B.h), [0.4, B.y, RD / 2 - 0.02], Math.PI);
    const S = E.shelf;
    add(flat(S.color, S.level, S.w, S.h), [RW / 2 - 0.02, S.y, -0.4], -Math.PI / 2);
    for (let k = 0; k < 14; k++) { // tool handles on a dark rack (contrast in the reflections)
      const c = E.tools[k % E.tools.length];
      add(flat(c, 0.6, 0.12, 0.8 - 0.1 * (k % 3)), [RW / 2 - 0.03, S.y, -0.4 - S.w / 2 + 0.3 + k * 0.26], -Math.PI / 2);
    }
    const Bn = E.bench;
    add(flat(Bn.color, Bn.level, Bn.w, Bn.h), [0, Bn.y, -RD / 2 + 0.02]);
    const Su = E.sun;
    add(new THREE.Mesh(new THREE.CircleGeometry(Su.r, 32), new THREE.MeshBasicMaterial({ color: C3(Su.color, Su.level), toneMapped: false, side: THREE.DoubleSide })), Su.pos, Math.PI / 2);
    const pmrem = new THREE.PMREMGenerator(stage.renderer);
    const rt = pmrem.fromScene(room, E.sigma, 0.1, 50);
    stage.scene.environment = rt.texture;
    stage.scene.environmentIntensity = E.intensity;
    pmrem.dispose();
    return rt;
  }
  env();

  // ---------------------------------------------------------------- the set: maple bench, warm wall, walnut plinth
  function room() {
    const R = spec.room, g = new THREE.Group();
    const mapleTex = woodTexture({ size: 1024, boards: 5, seed: 157, contrast: 0.3, dark: "#dcc29c", mid: "#ead8ba", light: "#f6ead6", seam: "#c6a47c", repeat: R.bench.repeat });
    const maple = materials.maple.clone(); maple.map = mapleTex;
    const bench = new THREE.Mesh(new THREE.PlaneGeometry(R.bench.w, R.bench.d), maple);
    bench.rotation.x = -Math.PI / 2; bench.position.set(0.5, R.benchY, -0.5); bench.receiveShadow = true;
    g.add(bench);
    const W = 1024, H = Math.round((W * R.wallH) / R.wallW);
    const cv = newCanvas(W, H), x = canvas2d(cv);
    const grd = x.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, "#e2d6c2"); grd.addColorStop(0.6, P.wall); grd.addColorStop(1, "#e7dac6");
    x.fillStyle = grd; x.fillRect(0, 0, W, H);
    const rg = x.createRadialGradient(W * 0.42, H * 0.55, 10, W * 0.42, H * 0.55, W * 0.45);
    rg.addColorStop(0, "rgba(255,250,236,0.75)"); rg.addColorStop(1, "rgba(255,250,236,0)");
    x.fillStyle = rg; x.fillRect(0, 0, W, H);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(R.wallW, R.wallH), new THREE.MeshBasicMaterial({ map: canvasTexture(cv) }));
    wall.position.set(0.5, R.benchY + R.wallH / 2 - 0.3, R.wallZ);
    g.add(wall);
    const Pl = R.plinth;
    const walnutTex = woodTexture({ size: 512, boards: 2, seed: 57, contrast: 0.5, dark: "#3e2416", mid: P.walnut, light: "#94603f", seam: "#2a170d", repeat: [1, 1] });
    const walnut = materials.walnut.clone(); walnut.map = walnutTex; walnut.envMapIntensity = 0.4;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(Pl.x1 - Pl.x0, Pl.y1 - R.benchY, Pl.z1 - Pl.z0), walnut);
    plinth.position.set((Pl.x0 + Pl.x1) / 2, (Pl.y1 + R.benchY) / 2, (Pl.z0 + Pl.z1) / 2);
    plinth.castShadow = plinth.receiveShadow = true;
    g.add(plinth);
    return g;
  }

  // ---------------------------------------------------------------- cut-face shading (object-space normal +z)
  const cutShader = (mat, col, rough, key) => {
    const U = { uCutCol: { value: new THREE.Color(col) }, uCutRough: { value: rough }, uRecess: { value: spec.cut.recess } };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vObjN;\nvarying float vObjZ;")
        .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nvObjN = objectNormal;\nvObjZ = position.z;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vObjN;\nvarying float vObjZ;\nuniform vec3 uCutCol;\nuniform float uCutRough, uRecess;")
        .replace("#include <color_fragment>", "#include <color_fragment>\nfloat cutM = step(0.97, vObjN.z);\nfloat recM = cutM * step(vObjZ, -0.004);\ndiffuseColor.rgb = mix(diffuseColor.rgb, uCutCol * mix(1.0, uRecess, recM), cutM);")
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, uCutRough, cutM);");
    };
    mat.customProgramCacheKey = () => `pt-cut-${key}`;
    return mat;
  };
  const camMat = materials.plug.clone();
  const brass = cutShader(materials.brass, spec.cut.housing, spec.cut.housingRough, "housing");
  const plugMat = cutShader(materials.plug, spec.cut.plug, spec.cut.plugRough, "plug");

  // ---------------------------------------------------------------- cross-sections extruded along x
  // shape coords: X = -z (>= 0 is the kept half), Y = y.  arc(r, a0, a1): angle from +Y toward +X (0 top, PI bottom)
  const arc = (r, a0, a1, n = 48) => {
    const out = [];
    for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; out.push([r * Math.sin(a), r * Math.cos(a)]); }
    return out;
  };
  const radialFix = (g, rings) => {
    const pos = g.attributes.position, nor = g.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i), z = pos.getZ(i), r = Math.hypot(y, z);
      if (r < 1e-6) continue;
      for (const { r: R, s } of rings) {
        if (Math.abs(r - R) > 1e-5) continue;
        const ny = (s * y) / r, nz = (s * z) / r;
        if (nor.getY(i) * ny + nor.getZ(i) * nz < 0.6) continue; // a cut face or cap vertex on the rim: keep flat
        nor.setXYZ(i, 0, ny, nz);
      }
    }
    nor.needsUpdate = true;
  };
  const extrudeX = (pts, x0, x1, rings = []) => {
    const shape = new THREE.Shape(pts.map(([X, Y]) => new THREE.Vector2(X, Y)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: x1 - x0, bevelEnabled: false, steps: 1, curveSegments: 1 });
    g.rotateY(Math.PI / 2);
    g.translate(x0, 0, 0);
    radialFix(g, rings);
    return g;
  };
  // spans along x: [x0, x1, isChamber]
  const spans = (xa, xb) => {
    const out = [];
    let x = xa;
    for (let i = 0; i < LK.N; i++) {
      const c = bitting.stationX(i);
      out.push([x, c - LK.rc, false], [c - LK.rc, c + LK.rc, true]);
      x = c + LK.rc;
    }
    out.push([x, xb, false]);
    return out;
  };
  const housingSection = (ch) => {
    const { Rh, Rp, Wt, yTop, yCt, rc } = LK;
    const at = Math.asin(Wt / Rh);
    const pts = [[0, -Rh], ...arc(Rh, Math.PI, at), [Wt, yTop], [0, yTop]];
    if (ch) pts.push([0, yCt], [rc, yCt], ...arc(Rp, Math.asin(rc / Rp), Math.PI));
    else pts.push(...arc(Rp, 0, Math.PI));
    return pts; // closes back to (0, -Rh)
  };
  const plugSection = (ch) => {
    const { Rp, rc } = LK, K = LK.keyway;
    const pts = ch ? [...arc(Rp, Math.PI, Math.asin(rc / Rp)), [rc, K.yKt]] : [...arc(Rp, Math.PI, 0), [0, K.yKt]];
    pts.push([K.kw, K.yKt], [K.kw, K.yKb], [0, K.yKb]);
    return pts;
  };
  const flangeSection = () => [...arc(LK.flange.r, Math.PI, 0), ...arc(LK.Rp, 0, Math.PI)];

  // ---------------------------------------------------------------- lathed pins, coil springs
  const lathe = (profile) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 40);
  const keyPinGeo = (len) => {
    const { rT, hT } = LK.tip, r = LK.rPin;
    return lathe([[0, 0], [rT * 0.35, hT * 0.18], [rT, hT], [r, hT + 0.012], [r, len - 0.004], [r - 0.004, len], [0, len]]);
  };
  const driverGeo = () => {
    const r = LK.rPin, L = LK.Ld;
    return lathe([[0, 0], [r - 0.004, 0], [r, 0.004], [r, L - 0.004], [r - 0.004, L], [0, L]]);
  };
  function coil(mat) {
    const S = LK.spring, ns = S.turns * 24, nr = 6;
    const nv = (ns + 1) * (nr + 1);
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), idx = [];
    for (let i = 0; i < ns; i++) for (let j = 0; j < nr; j++) {
      const a = i * (nr + 1) + j, b = a + nr + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    g.setIndex(idx);
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false; m.castShadow = true;
    m.userData.set = (h) => { // rewritten from h every call (no state)
      const w = S.wire, R = S.r, rise = Math.max(0, h - 2 * w);
      for (let i = 0; i <= ns; i++) {
        const s = i / ns, a = 2 * Math.PI * S.turns * s;
        const ca = Math.cos(a), sa = Math.sin(a);
        const cx = R * ca, cy = w + rise * s, cz = R * sa;
        let tx = -R * sa * 2 * Math.PI * S.turns, ty = rise, tz = R * ca * 2 * Math.PI * S.turns;
        const tl = Math.hypot(tx, ty, tz); tx /= tl; ty /= tl; tz /= tl;
        const Nx = ca, Ny = 0, Nz = sa;
        const Bx = ty * Nz - tz * Ny, By = tz * Nx - tx * Nz, Bz = tx * Ny - ty * Nx;
        for (let j = 0; j <= nr; j++) {
          const ph = (2 * Math.PI * j) / nr, cp = Math.cos(ph), sp = Math.sin(ph);
          const nx = cp * Nx + sp * Bx, ny = cp * Ny + sp * By, nz = cp * Nz + sp * Bz;
          const k = (i * (nr + 1) + j) * 3;
          pos[k] = cx + w * nx; pos[k + 1] = cy + w * ny; pos[k + 2] = cz + w * nz;
          nor[k] = nx; nor[k + 1] = ny; nor[k + 2] = nz;
        }
      }
      g.attributes.position.needsUpdate = true;
      g.attributes.normal.needsUpdate = true;
    };
    m.userData.set(0.2);
    return m;
  }

  // ---------------------------------------------------------------- a key: blade profile + neck + coloured bow
  function key(cuts, bladeMat, bowColor) {
    const K = LK.key, prof = bitting.keyProfile(cuts), uSh = LK.uShoulder;
    const g = new THREE.Group();
    const pts = [[0, K.yBot + 0.012], [0, K.yTip]];
    for (const [u, y] of prof.verts) if (u > 0) pts.push([-u, y]);
    pts.push([-uSh, K.Hmax + 0.045], [-uSh - 0.07, K.Hmax + 0.045], [-uSh - 0.07, K.yBot - 0.03], [-uSh, K.yBot - 0.03], [-uSh, K.yBot], [-0.012, K.yBot]);
    const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const bg = new THREE.ExtrudeGeometry(shape, { depth: K.tk, bevelEnabled: false, curveSegments: 1 });
    bg.translate(0, 0, -K.tk / 2);
    const blade = new THREE.Mesh(bg, bladeMat);
    blade.castShadow = true;
    g.add(blade);
    const cy = (K.yBot + K.Hmax) / 2, cx = -uSh - 0.2, R = 0.14;
    const bs = new THREE.Shape();
    bs.absarc(cx, cy, R, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    hole.absarc(cx - 0.065, cy, 0.035, 0, Math.PI * 2, true);
    bs.holes.push(hole);
    const bowGeo = new THREE.ExtrudeGeometry(bs, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 3, curveSegments: 40 });
    bowGeo.translate(0, 0, -0.02);
    const bowMat = materials.bow.clone(); bowMat.color = new THREE.Color(bowColor);
    const bow = new THREE.Mesh(bowGeo, bowMat);
    bow.castShadow = true;
    g.add(bow);
    g.userData.profile = prof;
    return g;
  }

  // ---------------------------------------------------------------- the lock
  function lock(plan, o = {}) {
    const root = new THREE.Group();
    const housing = new THREE.Group(), plug = new THREE.Group();
    root.add(housing, plug);
    const tF = LK.flange.t, L = LK.L;
    const ringsH = [{ r: LK.Rh, s: 1 }, { r: LK.Rp, s: -1 }];
    for (const [x0, x1, ch] of spans(0, L)) {
      const m = new THREE.Mesh(extrudeX(housingSection(ch), x0, x1, ringsH), brass);
      m.castShadow = m.receiveShadow = true; housing.add(m);
      const p = new THREE.Mesh(extrudeX(plugSection(ch), x0, x1, [{ r: LK.Rp, s: 1 }]), plugMat);
      p.castShadow = p.receiveShadow = true; plug.add(p);
    }
    const pf = new THREE.Mesh(extrudeX(plugSection(false), -tF, 0, [{ r: LK.Rp, s: 1 }]), plugMat);
    pf.castShadow = pf.receiveShadow = true; plug.add(pf);
    const fl = new THREE.Mesh(extrudeX(flangeSection(), -tF, 0, [{ r: LK.flange.r, s: 1 }, { r: LK.Rp, s: -1 }]), brass);
    fl.castShadow = fl.receiveShadow = true; housing.add(fl);

    // cam (turns with the plug) + lever, bolt case (cut) + bracket, steel bolt
    const CM = LK.cam;
    const camDisc = new THREE.Mesh(new THREE.CylinderGeometry(CM.r, CM.r, CM.t, 48), camMat);
    camDisc.rotation.z = Math.PI / 2; camDisc.position.set(L + CM.t / 2, 0, 0); camDisc.castShadow = true;
    plug.add(camDisc);
    const lever = new THREE.Mesh(new THREE.BoxGeometry(CM.t * 0.9, 0.05, CM.lever), materials.steel);
    lever.position.set(L + CM.t / 2, 0, CM.lever / 2); lever.castShadow = true;
    plug.add(lever);
    const BC = LK.boltCase, BO = LK.bolt;
    const caseGeo = new THREE.BoxGeometry(BC.x1 - BC.x0, 2 * BC.h, BC.d);
    caseGeo.translate(L + (BC.x0 + BC.x1) / 2, 0, -BC.d / 2);
    const boltCase = new THREE.Mesh(caseGeo, brass);
    boltCase.castShadow = boltCase.receiveShadow = true; housing.add(boltCase);
    const bracketGeo = new THREE.BoxGeometry(0.22, -BC.h - spec.room.plinth.y1 + 0.01, 0.1);
    const bracket = new THREE.Mesh(bracketGeo, brass);
    bracket.position.set(L + (BC.x0 + BC.x1) / 2, (-BC.h + spec.room.plinth.y1) / 2, -0.06);
    housing.add(bracket);
    const bs = new THREE.Shape([[BO.x0, -BO.h], [BO.x1 - 0.05, -BO.h], [BO.x1, -BO.h + 0.05], [BO.x1, BO.h], [BO.x0, BO.h]].map(([x, y]) => new THREE.Vector2(L + x, y)));
    const boltGeo = new THREE.ExtrudeGeometry(bs, { depth: 2 * BO.d, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 1 });
    boltGeo.translate(0, 0, -BO.d);
    const bolt = new THREE.Mesh(boltGeo, materials.steel);
    bolt.castShadow = true; housing.add(bolt);

    // pins and springs
    const driverMat = materials.steel.clone();
    driverMat.emissive = C3(P.flash); driverMat.emissiveIntensity = 0;
    const dGeo = driverGeo();
    const keyPins = [], drivers = [], springs = [];
    for (let i = 0; i < LK.N; i++) {
      const X = bitting.stationX(i);
      const km = materials.keyPin.clone(); km.color = new THREE.Color(P.keyPins[i]);
      const kp = new THREE.Mesh(keyPinGeo(bitting.keyPinLength(plan.code[i])), km);
      kp.position.x = X; kp.castShadow = true; plug.add(kp); keyPins.push(kp);
      const dp = new THREE.Mesh(dGeo, driverMat);
      dp.position.x = X; dp.castShadow = true; housing.add(dp); drivers.push(dp);
      const sp = coil(materials.spring);
      sp.position.x = X; housing.add(sp); springs.push(sp);
    }

    // the shear line (on the cut face) + a ring round each pin at the line
    const Ln = spec.line;
    const lineMat = new THREE.MeshStandardMaterial({ color: C3(P.line), emissive: C3(P.line), emissiveIntensity: Ln.level, roughness: 0.4, metalness: 0 });
    const line = new THREE.Mesh(new THREE.BoxGeometry(L + tF, Ln.h, 0.002), lineMat);
    line.position.set((L - tF) / 2, LK.Rp, 0.0015);
    housing.add(line);
    const rings = [];
    for (let i = 0; i < LK.N; i++) {
      const rm = lineMat.clone();
      const r = new THREE.Mesh(new THREE.TorusGeometry(LK.rPin + Ln.ring + 0.0015, Ln.ring, 10, 48), rm);
      r.rotation.x = Math.PI / 2; r.position.set(bitting.stationX(i), LK.Rp, 0);
      housing.add(r); rings.push(r);
    }

    // red miss markers (beat 3): a bar across each pin at its gap + a tick from the gap to the line
    const M = spec.marker;
    const missMat = new THREE.MeshBasicMaterial({ color: C3(P.miss, M.level), transparent: true, opacity: 1, depthWrite: false });
    const markers = [];
    for (let i = 0; i < LK.N; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2 * LK.rPin + 2 * M.w, M.h, 0.004), missMat);
      const tick = new THREE.Mesh(new THREE.BoxGeometry(M.h * 0.8, 1, 0.004), missMat);
      bar.renderOrder = tick.renderOrder = 3;
      housing.add(bar, tick);
      markers.push({ bar, tick, X: bitting.stationX(i) });
    }

    // keys (inside the plug group: they turn with it)
    const keyObjs = plan.keys.map((k) => {
      const mat = k.aligned ? materials.nickel : materials.gunmetal;
      const obj = key(k.bitting, mat, k.aligned ? P.rightBow : P.wrongBow);
      plug.add(obj);
      return obj;
    });

    const glowCol = C3(P.glow), lineCol = C3(P.line);
    root.userData.update = (t) => {
      const pins = plan.pinsAt(t);
      const ang = plan.plugAngle(t);
      plug.rotation.set(ang, 0, 0);
      plan.keyAt(t).forEach((k, j) => { keyObjs[j].visible = k.visible; keyObjs[j].position.set(k.x, 0, 0); });
      for (let i = 0; i < LK.N; i++) {
        const p = pins[i];
        keyPins[i].position.y = p.tip;
        drivers[i].position.y = p.gap;
        springs[i].position.y = p.top;
        springs[i].userData.set(p.spring);
      }
      driverMat.emissiveIntensity = spec.flash.level * plan.flashAt(t);
      const mk = plan.markersAt(t);
      missMat.opacity = mk;
      for (let i = 0; i < LK.N; i++) {
        const m = markers[i], gy = pins[i].gap;
        m.bar.visible = m.tick.visible = mk > 0;
        m.bar.position.set(m.X, gy, LK.rPin + 0.004);
        const lo = Math.min(gy, LK.Rp), hi = Math.max(gy, LK.Rp);
        m.tick.scale.y = Math.max(1e-4, hi - lo);
        m.tick.position.set(m.X + LK.rPin + M.w * 0.85, (lo + hi) / 2, LK.rPin + 0.004);
      }
      const G = plan.glowAt(t);
      lineMat.emissive.copy(lineCol).lerp(glowCol, G.line);
      lineMat.color.copy(lineCol).lerp(glowCol, G.line);
      lineMat.emissiveIntensity = Ln.level + (Ln.glowLevel - Ln.level) * G.line;
      rings.forEach((r, i) => {
        const v = G.rings[i];
        r.material.emissive.copy(lineCol).lerp(glowCol, v);
        r.material.color.copy(lineCol).lerp(glowCol, v);
        r.material.emissiveIntensity = Ln.level + (Ln.glowLevel - Ln.level) * v;
      });
      bolt.position.x = LK.bolt.throw * plan.boltAt(t);
      return pins;
    };
    root.userData.parts = { housing, plug, keyPins, drivers, springs, line, rings, keys: keyObjs, bolt };
    return root;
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
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(20,14,8,0.28)"; x.beginPath(); x.roundRect(ox + 4, oy + 8, pw, ph, 22); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 22); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 4; x.beginPath(); x.roundRect(ox + 2, oy + 2, pw - 4, ph - 4, 20); x.stroke();
      // accent: five tiny pin stacks (coloured key pin under a steel driver) across a gold line
      const heights = [16, 26, 12, 22, 19];
      for (let k = 0; k < 5; k++) {
        const cx = ox + 26 + k * 14, base = oy + ph / 2 + 22, kh = heights[k];
        x.fillStyle = P.keyPins[k]; x.beginPath(); x.roundRect(cx - 4.5, base - kh, 9, kh, 3); x.fill();
        x.fillStyle = "#cfd5db"; x.beginPath(); x.roundRect(cx - 4.5, base - kh - 18, 9, 17, 3); x.fill();
      }
      x.fillStyle = Q.edge; x.fillRect(ox + 18, oy + ph / 2 - 3, 74, 2.5);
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

  const props = { room, lock, key, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: bitting, motion: bitting,
  };
}
