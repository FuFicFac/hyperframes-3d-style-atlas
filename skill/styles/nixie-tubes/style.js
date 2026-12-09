// styles/nixie-tubes/style.js — "Nixie Tubes" (style contract, kit-api §3).
//
// Six glass display tubes in brass collars on a dark walnut base, on a dim workshop bench. Each tube is built from
// real parts: a lathed glass envelope (fresnel glass shader with the environment's softbox and strip reflected, plus
// an orange sheen where the lit numeral sits), a cylindrical hexagonal anode mesh in front of and behind the stack
// (analytic, anti-aliased hex lines in the shader, no texture, so no moiré), ten numerals swept as thin wire tubes
// along the planner's centre-lines at ten depths, mica spacers, side rods, stem pins. A lit cathode is an HDR
// emissive wire plus an additive halo card at ITS depth (the glyph blurred twice, baked once), so when the count
// steps the glow visibly jumps forward or back in the stack. Each tube has a soft glow pool reflected on the walnut
// in front of it and a faint violet haze sprite near its base (no point lights: their specular dots on the glass
// read as bulbs). Nothing animates itself: display.userData.update(t, camera) asks the plan for every cathode level
// at t (tube-plan.js) and sets materials from it.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { woodTexture, canvasTexture, blobTexture } from "../../kit/textures.js";
import { RoundedBoxGeometry } from "../../kit/builders.js";
import { sweepGeometry } from "../../kit/paths.js";
import { clamp, ease } from "../../kit/time.js";
import * as tubePlan from "./tube-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const C3 = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC, P = spec.palette, G = spec.glow;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const TB = tubePlan.TUBE;

  // ---------------------------------------------------------------- environment: a dim workshop, baked once
  function env(brass = false) {
    const E = spec.env, room = new THREE.Scene();
    const flat = (color, level, w, h) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: C3(color, level), side: THREE.DoubleSide, toneMapped: false }));
    const { w: RW, h: RH, d: RD, floorY } = E.room;
    const add = (m, pos, rotY = 0, rotX = 0) => { m.position.set(...pos); m.rotation.set(rotX, rotY, 0); room.add(m); return m; };
    add(flat(E.floor.color, E.floor.level, RW, RD), [0, floorY, 0], 0, -Math.PI / 2);
    add(flat(E.ceiling.color, E.ceiling.level, RW, RD), [0, floorY + RH, 0], 0, Math.PI / 2);
    add(flat(E.wall.color, E.wall.level, RW, RH), [0, floorY + RH / 2, -RD / 2]);
    add(flat(E.wall.color, E.wall.level, RW, RH), [0, floorY + RH / 2, RD / 2], Math.PI);
    add(flat(E.wall.color, E.wall.level * 0.9, RD, RH), [-RW / 2, floorY + RH / 2, 0], Math.PI / 2);
    add(flat(E.wall.color, E.wall.level * 0.9, RD, RH), [RW / 2, floorY + RH / 2, 0], -Math.PI / 2);
    const S = E.softbox; add(flat(S.color, S.level, S.w, S.h), S.pos, Math.PI);
    const St = E.strip; add(flat(St.color, St.level, St.w, St.h), St.pos, 0);
    const L = E.lamp; add(flat(L.color, L.level, L.w, L.h), L.pos, -Math.PI / 2);
    if (brass) { // the brass-only room: a lamp-lit front wall low down and a warm lit floor
      const Bx = spec.brassEnv;
      add(flat(Bx.front.color, Bx.front.level, RW, Bx.front.h), [0, Bx.front.y, RD / 2 - 0.05], Math.PI);
      add(flat(Bx.floor.color, Bx.floor.level, RW, RD), [0, floorY + 0.02, 0], 0, -Math.PI / 2);
    }
    const pmrem = new THREE.PMREMGenerator(stage.renderer);
    const rt = pmrem.fromScene(room, E.sigma, 0.1, 40);
    pmrem.dispose();
    return rt;
  }
  stage.scene.environment = env().texture;
  stage.scene.environmentIntensity = spec.env.intensity;
  materials.brass.envMap = env(true).texture;
  materials.brass.envMapIntensity = spec.brassEnv.intensity;

  // ---------------------------------------------------------------- the set: dark bench + dim wall with a warm pool
  function room() {
    const R = spec.room, g = new THREE.Group();
    const benchTex = woodTexture({ size: 1024, boards: 4, seed: 189, contrast: 0.32, dark: "#2a1b12", mid: P.bench, light: "#4c3626", seam: "#1a100a", repeat: R.bench.repeat });
    const benchMat = materials.bench.clone(); benchMat.map = benchTex;
    const bench = new THREE.Mesh(new THREE.PlaneGeometry(R.bench.w, R.bench.d), benchMat);
    bench.rotation.x = -Math.PI / 2; bench.position.set(0, R.benchY, 0); bench.receiveShadow = true;
    g.add(bench);
    const W = 1024, H = Math.round((W * R.wallH) / R.wallW);
    const cv = newCanvas(W, H), x = canvas2d(cv);
    const grd = x.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, "#120c09"); grd.addColorStop(0.55, P.wall); grd.addColorStop(1, "#1c1410");
    x.fillStyle = grd; x.fillRect(0, 0, W, H);
    const Pl = R.pool, rg = x.createRadialGradient(W * Pl.x, H * Pl.y, 4, W * Pl.x, H * Pl.y, W * Pl.r);
    rg.addColorStop(0, Pl.color); rg.addColorStop(1, "rgba(255,170,110,0)");
    x.fillStyle = rg; x.fillRect(0, 0, W, H);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(R.wallW, R.wallH), new THREE.MeshBasicMaterial({ map: canvasTexture(cv) }));
    wall.position.set(0, R.benchY + R.wallH / 2 - 0.4, R.wallZ);
    g.add(wall);
    return g;
  }

  // ---------------------------------------------------------------- glass: fresnel shell + reflected glow sheen
  const GL = spec.glass;
  function glassMaterial(side) {
    const m = new THREE.MeshPhysicalMaterial({
      color: GL.color, roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: GL.envIntensity,
      transparent: true, depthWrite: false, side,
    });
    const U = {
      uAlpha: { value: new THREE.Vector2(GL.alphaFace, GL.alphaRim) }, uFres: { value: GL.fresnelPower },
      uRim: { value: C3(GL.rim, GL.rimStrength) },
      uGlowCol: { value: C3(G.core, 0) }, uGlowY: { value: TB.digitY0 + TB.digitH / 2 }, uGlowZ: { value: 0 },
    };
    m.userData.glass = U;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vGlassP;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlassP = position;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vGlassP;\nuniform vec2 uAlpha;\nuniform float uFres;\nuniform vec3 uRim;\nuniform vec3 uGlowCol;\nuniform float uGlowY, uGlowZ;")
        .replace("#include <opaque_fragment>", `
          float gFres = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), uFres);
          float gA = mix(uAlpha.x, uAlpha.y, gFres);
          vec3 gSpec = max(outgoingLight - totalDiffuse, vec3(0.0));
          float gy = (vGlassP.y - uGlowY) / 0.15;
          float gz = 0.6 + 0.4 * clamp(vGlassP.z * 8.0 + 0.5 + uGlowZ * 6.0, 0.0, 1.0);
          vec3 gGlow = uGlowCol * exp(-gy * gy) * (0.35 + 1.4 * gFres) * gz;
          gl_FragColor = vec4(totalDiffuse * gA + gSpec + uRim * gFres + gGlow, max(gA, 0.0));`);
    };
    m.customProgramCacheKey = () => `nixie-glass-${side}`;
    m.blending = THREE.CustomBlending;
    m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
    m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    return m;
  }
  function glassGeometry() {
    const pts = [], R = TB.R, y1 = TB.glassY1, dh = TB.domeH, pr = TB.pip.r;
    pts.push(new THREE.Vector2(R * 0.985, -0.004), new THREE.Vector2(R, 0.004));
    for (let k = 0; k <= 8; k++) pts.push(new THREE.Vector2(R, (y1 * k) / 8));
    for (let k = 1; k <= 14; k++) {
      const a = (k / 14) * (Math.PI / 2), r = pr + (R - pr) * Math.cos(a);
      pts.push(new THREE.Vector2(r, y1 + dh * Math.sin(a)));
    }
    pts.push(new THREE.Vector2(pr * 0.85, y1 + dh + TB.pip.h * 0.6), new THREE.Vector2(pr * 0.4, y1 + dh + TB.pip.h), new THREE.Vector2(0.0001, y1 + dh + TB.pip.h + 0.002));
    return new THREE.LatheGeometry(pts, 72);
  }

  // ---------------------------------------------------------------- anode mesh: analytic hex lines (object space)
  const HX = spec.hexMesh;
  function hexMeshMaterial(opacity) {
    const m = materials.mesh.clone();
    m.transparent = true; m.depthWrite = false; m.side = THREE.DoubleSide;
    const U = { uCell: { value: TB.mesh.cell }, uLine: { value: HX.line }, uOpacity: { value: opacity }, uTint: { value: C3(G.core, 0) } };
    m.userData.hex = U;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vHexP;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvHexP = position;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vHexP;\nuniform float uCell, uLine, uOpacity;\nuniform vec3 uTint;")
        .replace("#include <alphatest_fragment>", `#include <alphatest_fragment>
          {
            float ang = atan(vHexP.x, vHexP.z);
            vec2 hp = vec2(ang * ${TB.mesh.r.toFixed(4)}, vHexP.y) / uCell;
            const vec2 hs = vec2(1.0, 1.7320508);
            vec4 hc = floor(vec4(hp, hp - vec2(0.5, 1.0)) / hs.xyxy) + 0.5;
            vec4 hh = vec4(hp - hc.xy * hs, hp - (hc.zw + 0.5) * hs);
            vec2 hq = dot(hh.xy, hh.xy) < dot(hh.zw, hh.zw) ? hh.xy : hh.zw;
            hq = abs(hq);
            float edge = 0.5 - max(dot(hq, hs * 0.5), hq.x);
            float fw = length(fwidth(hp)) * 0.75;
            float cov = 1.0 - smoothstep(uLine - fw, uLine + fw, edge);
            diffuseColor.a *= cov * uOpacity;
          }`)
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += uTint;");
    };
    m.customProgramCacheKey = () => "nixie-hex-mesh";
    return m;
  }

  // ---------------------------------------------------------------- numerals: swept wire + baked halo card
  const glyphGeo = [];
  for (let d = 0; d < 10; d++) {
    const parts = [];
    for (const pl of tubePlan.glyphPolylines(d)) {
      parts.push(sweepGeometry(pl, TB.wireR, 8).toNonIndexed());
      for (const p of [pl[0], pl[pl.length - 1]]) {
        const s = new THREE.SphereGeometry(TB.wireR, 8, 5).toNonIndexed();
        s.deleteAttribute("uv"); s.translate(...p); parts.push(s);
      }
    }
    for (const q of parts) if (q.attributes.uv) q.deleteAttribute("uv");
    const total = parts.reduce((n, q) => n + q.attributes.position.count, 0);
    const Pz = new Float32Array(total * 3), Nz = new Float32Array(total * 3);
    let o = 0;
    for (const q of parts) { Pz.set(q.attributes.position.array, o); Nz.set(q.attributes.normal.array, o); o += q.attributes.position.array.length; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(Pz, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(Nz, 3));
    glyphGeo.push(geo);
  }
  // halo texture per numeral: the stroke drawn on a canvas, box-blurred twice (narrow sheath + wide glow), alpha only
  const pad = G.haloPad, HW = TB.digitH * TB.unitW + 2 * pad, HH = TB.digitH + 2 * pad, PPM = 900;
  const hw = Math.round(HW * PPM), hh = Math.round(HH * PPM);
  const blur = (src, w, h, r) => {
    let a = src, b = new Float32Array(w * h);
    for (let pass = 0; pass < 3; pass++) {
      for (let y = 0; y < h; y++) { // horizontal
        let acc = 0; const row = y * w;
        for (let x = -r; x <= r; x++) acc += a[row + Math.min(w - 1, Math.max(0, x))];
        for (let x = 0; x < w; x++) {
          b[row + x] = acc / (2 * r + 1);
          acc += a[row + Math.min(w - 1, x + r + 1)] - a[row + Math.max(0, x - r)];
        }
      }
      [a, b] = [b, a];
      for (let x = 0; x < w; x++) { // vertical
        let acc = 0;
        for (let y = -r; y <= r; y++) acc += a[Math.min(h - 1, Math.max(0, y)) * w + x];
        for (let y = 0; y < h; y++) {
          b[y * w + x] = acc / (2 * r + 1);
          acc += a[Math.min(h - 1, y + r + 1) * w + x] - a[Math.max(0, y - r) * w + x];
        }
      }
      [a, b] = [b, a];
    }
    return a;
  };
  const haloTex = [];
  for (let d = 0; d < 10; d++) {
    const cv = newCanvas(hw, hh), x = canvas2d(cv);
    x.fillStyle = "#000"; x.fillRect(0, 0, hw, hh);
    x.strokeStyle = "#fff"; x.lineWidth = TB.wireR * 2 * PPM * 2.2; x.lineCap = "round"; x.lineJoin = "round";
    const X = (px) => (px + HW / 2) * PPM, Y = (py) => (TB.digitY0 + TB.digitH + pad - py) * PPM;
    for (const pl of tubePlan.glyphPolylines(d)) {
      x.beginPath(); pl.forEach((p, i) => (i ? x.lineTo(X(p[0]), Y(p[1])) : x.moveTo(X(p[0]), Y(p[1])))); x.stroke();
    }
    const img = x.getImageData(0, 0, hw, hh), src = new Float32Array(hw * hh);
    for (let i = 0; i < hw * hh; i++) src[i] = img.data[i * 4] / 255;
    const [r1, r2] = G.haloBlur, [m1, m2] = G.haloMix;
    const a1 = blur(src, hw, hh, r1), a2 = blur(src, hw, hh, r2);
    let mx = 0; const v = new Float32Array(hw * hh);
    for (let i = 0; i < v.length; i++) { v[i] = m1 * a1[i] + m2 * a2[i] * 2.2; mx = Math.max(mx, v[i]); }
    for (let i = 0; i < v.length; i++) {
      const k = i * 4, a = Math.min(1, v[i] / mx);
      img.data[k] = img.data[k + 1] = img.data[k + 2] = 255; img.data[k + 3] = Math.round(255 * a);
    }
    x.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.NoColorSpace; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    haloTex.push(tex);
  }
  const hazeTex = (() => {
    const W = 64, H = 128, cv = newCanvas(W, H), x = canvas2d(cv), img = x.createImageData(W, H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const u = (i + 0.5) / W - 0.5, v = (j + 0.5) / H; // v 0 top .. 1 bottom
      const a = Math.exp(-(u * u) / 0.045) * Math.pow(clamp((v - 0.15) / 0.85), 1.6) * (1 - clamp((v - 0.9) / 0.1));
      const k = (j * W + i) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = 255; img.data[k + 3] = Math.round(255 * clamp(a));
    }
    x.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  })();
  const pool = blobTexture({ size: 128, stops: [[0, 1], [0.4, 0.55], [0.75, 0.15], [1, 0]] });

  // ---------------------------------------------------------------- one tube
  const coreCol = new THREE.Color(G.core), hotCol = new THREE.Color(G.hot), wireCol = new THREE.Color(materials.wire.color);
  function tube(i) {
    const g = new THREE.Group();
    g.position.x = tubePlan.tubeX(i);
    // collar (brass ring the glass sits in)
    const Cl = TB.collar;
    // profile listed bottom -> top on the outside so the lathe's faces point outward; the foot sinks 3 mm into the
    // walnut (no z-fighting with the base top)
    const cp = [[TB.R, -0.003], [Cl.r + 0.004, -0.003], [Cl.r + 0.004, 0.001], [Cl.r, 0.008], [Cl.r, Cl.h - Cl.lip], [Cl.r - Cl.lip, Cl.h], [TB.R + 0.002, Cl.h], [TB.R - 0.001, Cl.h - 0.004]];
    const collar = new THREE.Mesh(new THREE.LatheGeometry(cp.map(([r, y]) => new THREE.Vector2(r, y)), 72), materials.brass);
    collar.castShadow = true; collar.receiveShadow = true;
    g.add(collar);
    // stem, pins, mica spacers, side rods
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(TB.stem.r, TB.stem.r * 1.08, 0.03, 40), materials.stem);
    stem.position.y = TB.stem.y; g.add(stem);
    const pinGeo = new THREE.CylinderGeometry(0.0016, 0.0016, TB.mica.y[0] - TB.stem.y, 6);
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * Math.PI * 2 + 0.3, pin = new THREE.Mesh(pinGeo, materials.rod);
      pin.position.set(0.062 * Math.sin(a), (TB.mica.y[0] + TB.stem.y) / 2, 0.062 * Math.cos(a)); g.add(pin);
    }
    for (const y of TB.mica.y) {
      const mica = new THREE.Mesh(new THREE.CylinderGeometry(TB.mica.r, TB.mica.r, TB.mica.h, 40), materials.mica);
      mica.position.y = y; g.add(mica);
    }
    const rodGeo = new THREE.CylinderGeometry(0.0022, 0.0022, TB.mica.y[1] - TB.mica.y[0], 8);
    for (const sx of [-1, 1]) for (const sz of [-0.35, 0.35]) {
      const rod = new THREE.Mesh(rodGeo, materials.rod);
      rod.position.set(sx * 0.082, (TB.mica.y[0] + TB.mica.y[1]) / 2, sz * 0.1); g.add(rod);
    }
    // the ten numerals at their depths, each with its own material and halo card
    const digits = [], halos = [];
    for (let d = 0; d < 10; d++) {
      const m = materials.wire.clone();
      m.emissive = new THREE.Color(0, 0, 0);
      const w = new THREE.Mesh(glyphGeo[d], m);
      w.position.z = tubePlan.depthOf(d);
      g.add(w); digits.push(w);
      const hm = new THREE.MeshBasicMaterial({ map: haloTex[d], color: C3(G.halo, 0), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      const halo = new THREE.Mesh(new THREE.PlaneGeometry(HW, HH), hm);
      halo.position.set(0, TB.digitY0 + TB.digitH / 2, tubePlan.depthOf(d) - 0.0005);
      halo.visible = false;
      g.add(halo); halos.push(halo);
    }
    // anode mesh: front (around +z) and back (around -z) cylinder sections
    const Mh = TB.mesh, mh = Mh.y1 - Mh.y0;
    const frontMesh = new THREE.Mesh(new THREE.CylinderGeometry(Mh.r, Mh.r, mh, 48, 1, true, -Mh.arc, 2 * Mh.arc), hexMeshMaterial(HX.opacity));
    frontMesh.position.y = (Mh.y0 + Mh.y1) / 2; g.add(frontMesh);
    const backMesh = new THREE.Mesh(new THREE.CylinderGeometry(Mh.r, Mh.r, mh, 48, 1, true, Math.PI - Mh.arc, 2 * Mh.arc), hexMeshMaterial(HX.backOpacity));
    backMesh.position.y = (Mh.y0 + Mh.y1) / 2; g.add(backMesh);
    // violet haze near the base (camera-facing)
    const haze = new THREE.Sprite(new THREE.SpriteMaterial({ map: hazeTex, color: C3(G.violet, 0), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    haze.scale.set(0.2, 0.2, 1); haze.position.set(0, 0.1, 0); g.add(haze);
    // glass (back half first, front half last)
    const ggeo = glassGeometry();
    const glassBack = new THREE.Mesh(ggeo, glassMaterial(THREE.BackSide));
    const glassFront = new THREE.Mesh(ggeo, glassMaterial(THREE.FrontSide));
    g.add(glassBack, glassFront);
    // glow pool reflected on the walnut in front of the tube
    const F = G.floor;
    const poolM = new THREE.MeshBasicMaterial({ map: pool, color: C3(G.halo, 0), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const poolMesh = new THREE.Mesh(new THREE.PlaneGeometry(F.w, F.d), poolM);
    poolMesh.rotation.x = -Math.PI / 2; poolMesh.position.set(0, 0.0012, F.z); g.add(poolMesh);
    // render order inside the tube (the display sets a per-tube base each frame, far tubes first)
    const layers = [[glassBack, 1], [backMesh, 2], ...halos.map((h) => [h, 3]), [haze, 4], [frontMesh, 5], [poolMesh, 6], [glassFront, 7]];
    g.userData = { i, digits, halos, frontMesh, backMesh, haze, glassBack, glassFront, poolMesh, layers };
    return g;
  }

  // ---------------------------------------------------------------- the display: base + six tubes, driven by the plan
  function display(plan) {
    const g = new THREE.Group(), B = TB.base;
    const len = (TB.n - 1) * TB.pitch + 2 * (TB.R + B.margin);
    const walnutTex = woodTexture({ size: 1024, boards: 3, seed: 1890, contrast: 0.5, ...spec.wood, repeat: [2.2, 1] });
    const walnut = materials.walnut.clone(); walnut.map = walnutTex;
    const base = new THREE.Mesh(new RoundedBoxGeometry(len, B.h, B.depth, 4, 0.012), walnut);
    base.position.set(0, -B.h / 2, B.z); base.castShadow = base.receiveShadow = true;
    g.add(base);
    const tubes = [];
    for (let i = 0; i < TB.n; i++) { const t = tube(i); g.add(t); tubes.push(t); }
    const camPos = new THREE.Vector3();
    g.userData = {
      tubes, plan,
      update(t, camera) {
        camera.updateWorldMatrix(true, false);
        camPos.setFromMatrixPosition(camera.matrixWorld);
        // far tubes draw their transparent layers first
        const order = tubes.map((tb) => ({ tb, d: Math.hypot(camPos.x - tb.position.x, camPos.z - tb.position.z) }))
          .sort((a, b) => b.d - a.d || a.tb.userData.i - b.tb.userData.i);
        order.forEach(({ tb }, rank) => { for (const [obj, k] of tb.userData.layers) obj.renderOrder = 10 + rank * 10 + k; });
        for (const tb of tubes) {
          const U = tb.userData, s = plan.tube(U.i, t);
          let sum = 0, zW = 0;
          for (let d = 0; d < 10; d++) { sum += s.levels[d]; zW += s.levels[d] * tubePlan.depthOf(d); }
          const glowAll = clamp(sum, 0, 1.4);
          for (let d = 0; d < 10; d++) {
            const L = s.levels[d], m = U.digits[d].material;
            const lit = clamp(L);
            m.color.copy(wireCol).multiplyScalar((1 - 0.85 * lit) * (1 - G.wireDim * clamp(glowAll) * (1 - lit)));
            m.emissive.copy(coreCol).lerp(hotCol, G.hotMix * lit).multiplyScalar(G.coreStrength * L + G.wireTint * glowAll * (1 - lit));
            const h = U.halos[d];
            h.visible = L > 0.002;
            h.material.color.copy(C3(G.halo, G.haloLevel * L * s.halo));
          }
          const zc = sum > 1e-4 ? zW / sum : 0;
          for (const mesh of [U.frontMesh, U.backMesh]) mesh.material.userData.hex.uTint.value.copy(coreCol).multiplyScalar(G.meshTint * glowAll * (mesh === U.backMesh ? 0.7 : 1));
          for (const gm of [U.glassBack, U.glassFront]) {
            gm.material.userData.glass.uGlowCol.value.copy(coreCol).multiplyScalar(G.glassTint * glowAll * s.halo);
            gm.material.userData.glass.uGlowZ.value = zc;
          }
          U.poolMesh.material.color.copy(C3(G.halo, G.floor.level * glowAll * s.halo));
          U.haze.material.color.copy(C3(G.violet, G.violetLevel * s.haze));
          U.haze.visible = s.haze > 0.002;
        }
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
      const w = mx.measureText(s).width, avail = Q.w - 150;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const zeroPl = tubePlan.glyphPolylines(0);
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(0,0,0,0.35)"; x.beginPath(); x.roundRect(ox + 3, oy + 6, pw, ph, 20); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 20); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 3; x.beginPath(); x.roundRect(ox + 2, oy + 2, pw - 4, ph - 4, 18); x.stroke();
      // accent: a tiny lit "0" cathode in a glass ring
      const cx = ox + 52, cy = oy + ph / 2, sc = 260;
      x.strokeStyle = "rgba(230,238,242,0.55)"; x.lineWidth = 2; x.beginPath(); x.ellipse(cx, cy, 24, 34, 0, 0, Math.PI * 2); x.stroke();
      x.strokeStyle = "rgba(255,110,40,0.45)"; x.lineWidth = 7; x.lineCap = "round";
      const gx = (p) => cx + p[0] * sc, gy = (p) => cy - (p[1] - TB.digitY0 - TB.digitH / 2) * sc;
      for (const pl of zeroPl) { x.beginPath(); pl.forEach((p, i) => (i ? x.lineTo(gx(p), gy(p)) : x.moveTo(gx(p), gy(p)))); x.stroke(); }
      x.strokeStyle = "#ffb26a"; x.lineWidth = 2.4;
      for (const pl of zeroPl) { x.beginPath(); pl.forEach((p, i) => (i ? x.lineTo(gx(p), gy(p)) : x.moveTo(gx(p), gy(p)))); x.stroke(); }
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

  const props = { room, display, tube, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: tubePlan, motion: tubePlan,
  };
}
