// styles/rubber-stamp/style.js — "Rubber Stamp" (style contract, kit-api §3).
//
// A wooden-handled stamp whose grey rubber face carries a carved leaf in real relief (a 300 x 300 grid displaced from
// the analytic motif in imprint.js, true vertex normals), two tin ink pads with ink-soaked felt, heavy cream paper on a
// pale birch desk. The face's ink is a shader mix (uWet, uGloss, uInk) on the raised parts only. Each print is its own
// flat decal whose RGBA canvas is baked ONCE at load from imprint.printCoverage (mask x noise x ink load); renderAt
// only toggles visibility (t >= contact time) and the wet-to-dry sheen. Nothing animates itself.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { woodTexture, paperTexture, canvasTexture, noiseTexture } from "../../kit/textures.js";
import { RoundedBoxGeometry } from "../../kit/builders.js";
import { clamp, ease, smoothstep } from "../../kit/time.js";
import * as imprint from "./imprint.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC, P = spec.palette;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const ST = imprint.STAMP, DK = imprint.DESK, F = ST.face;
  const inkCol = spec.inks.map((k) => new THREE.Color(k.color));
  const wetCol = spec.inks.map((k) => new THREE.Color(k.wet));

  // canvas painted per pixel in face coordinates (fx right, fy up = world -z); returns the canvas
  const paintFace = (px, fn) => {
    const cv = newCanvas(px, px), x = canvas2d(cv);
    const img = x.createImageData(px, px), d = img.data;
    for (let j = 0; j < px; j++) {
      const fy = 1 - (2 * (j + 0.5)) / px;
      for (let i = 0; i < px; i++) {
        const fx = -1 + (2 * (i + 0.5)) / px;
        const [r, g, b, a] = fn(fx, fy);
        const o = (j * px + i) * 4;
        d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = a;
      }
    }
    x.putImageData(img, 0, 0);
    return cv;
  };
  const tex = (cv, srgb = true) => {
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    return t;
  };

  // ---------------------------------------------------------------- the set: birch desk + cream paper
  function desk() {
    const g = new THREE.Group(), D = spec.desk;
    const wood = woodTexture({ size: 1024, boards: 5, seed: 154, contrast: 0.28, dark: "#d9bf98", mid: "#e8d4b3", light: "#f3e5cc", seam: "#c7a47a", repeat: D.repeat });
    const m = materials.desk.clone(); m.map = wood;
    const top = new THREE.Mesh(new THREE.PlaneGeometry(D.w, D.d), m);
    top.rotation.x = -Math.PI / 2; top.receiveShadow = true;
    g.add(top);
    const Pp = DK.paper;
    const pm = materials.paper.clone();
    pm.map = paperTexture({ size: 1024, base: P.paper, fiber: 0.05, grain: 0.06, seed: 9, variant: "even", repeat: [1.5, 1] });
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(Pp.w, Pp.y, Pp.d), pm);
    sheet.position.set(Pp.x, Pp.y / 2, Pp.z); sheet.receiveShadow = true;
    g.add(sheet);
    return g;
  }

  // ---------------------------------------------------------------- ink pads: a tin tray with ink-soaked felt
  function pads() {
    const g = new THREE.Group();
    DK.pads.forEach((pd, k) => {
      const t = new THREE.Group(), th = 0.004, tin = materials.tin;
      const box = (w, h, d, x, y, z, mat) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.45), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; t.add(m); return m; };
      box(pd.w, th, pd.d, 0, th / 2, 0, tin);
      box(pd.w, pd.h, th, 0, pd.h / 2, pd.d / 2 - th / 2, tin);
      box(pd.w, pd.h, th, 0, pd.h / 2, -pd.d / 2 + th / 2, tin);
      box(th, pd.h, pd.d, pd.w / 2 - th / 2, pd.h / 2, 0, tin);
      box(th, pd.h, pd.d, -pd.w / 2 + th / 2, pd.h / 2, 0, tin);
      const I = spec.inks[k];
      const felt = new THREE.MeshPhysicalMaterial({
        map: noiseTexture({ size: 256, scale: 24, octaves: 4, seed: 20 + k, colorA: I.felt, colorB: I.wet, contrast: 1.1 }),
        roughness: 0.55, clearcoat: 0.55, clearcoatRoughness: 0.32,
      });
      const ft = imprint.padTop(k);
      const fm = new THREE.Mesh(new THREE.BoxGeometry(pd.w - 2 * th - 0.002, ft - th, pd.d - 2 * th - 0.002), felt);
      fm.position.y = th + (ft - th) / 2; fm.receiveShadow = true;
      t.add(fm);
      t.position.set(pd.x, 0, pd.z);
      g.add(t);
    });
    return g;
  }

  // ---------------------------------------------------------------- the stamp
  const faceU = { uMask: { value: null }, uInk: { value: new THREE.Color() }, uWet: { value: 0 }, uGloss: { value: 0 }, uWetRough: { value: spec.face.wetRough } };
  function stamp() {
    const g = new THREE.Group(); // pivot = face centre (contact plane y = 0)
    g.rotation.order = "YXZ";
    const R = ST.relief, G = spec.face.grid;
    // relief face: plane facing -y, raised parts at y = 0, carved floor at y = R
    const geo = new THREE.PlaneGeometry(F, F, G, G);
    geo.rotateX(Math.PI / 2);
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const fx = (2 * x) / F, fy = (-2 * z) / F;
      const edge = Math.max(Math.abs(fx), Math.abs(fy)) > 0.999 ? 0 : 1; // floor at the rim so the sides close
      pos.setY(i, R * (1 - imprint.motifHeight(fx, fy) * edge));
      uv.setXY(i, 0.5 + x / F, 0.5 - z / F);
    }
    geo.computeVertexNormals();
    const MP = spec.face.maskPx;
    const maskCv = paintFace(MP, (fx, fy) => { const v = Math.round(255 * smoothstep(0.004, 0.012, imprint.motifSD(fx, fy))); return [v, v, v, 255]; });
    faceU.uMask.value = tex(maskCv, false);
    const top = new THREE.Color(P.rubberTop), low = new THREE.Color(P.rubber).multiplyScalar(0.92);
    const colCv = paintFace(MP, (fx, fy) => {
      const sd = imprint.motifSD(fx, fy);
      const h = smoothstep(-0.02, 0.02, sd), ao = smoothstep(-0.06, 0.0, sd); // darker in the carved floor near walls
      const k = 0.7 + 0.3 * ao;
      const c = low.clone().multiplyScalar(k).lerp(top, h);
      return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255), 255];
    });
    const rub = materials.rubber.clone();
    rub.map = tex(colCv);
    rub.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, faceU);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform sampler2D uMask;\nuniform vec3 uInk;\nuniform float uWet, uGloss, uWetRough;")
        .replace("#include <map_fragment>", "#include <map_fragment>\nfloat inkM = texture2D(uMask, vMapUv).r;\ndiffuseColor.rgb = mix(diffuseColor.rgb, uInk, clamp(uWet * 1.4, 0.0, 0.96) * inkM);")
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, uWetRough, uGloss * inkM);");
    };
    rub.customProgramCacheKey = () => "rs-face";
    const face = new THREE.Mesh(geo, rub);
    face.castShadow = true; face.receiveShadow = true;
    g.add(face);
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(F + 0.004, ST.rubber, F + 0.004), materials.rubber.clone());
    sheet.material.color = new THREE.Color(P.rubber).multiplyScalar(0.8);
    sheet.position.y = R + 0.0002 + ST.rubber / 2; sheet.castShadow = true;
    g.add(sheet);
    // maple mount block
    const B = ST.block, by = R + ST.rubber + B.h / 2;
    const maple = materials.maple.clone();
    maple.map = woodTexture({ size: 512, boards: 1, seed: 31, contrast: 0.35, dark: "#cfa874", mid: P.maple, light: "#f0dbb6", seam: "#b88b55", repeat: [1, 1] });
    const block = new THREE.Mesh(new RoundedBoxGeometry(B.w, B.h, B.w, 4, B.radius), maple);
    block.position.y = by; block.castShadow = block.receiveShadow = true;
    g.add(block);
    // index: the motif printed on top of the block (as the print will look)
    const idxCv = paintFace(256, (fx, fy) => { const a = smoothstep(-0.01, 0.01, imprint.motifSD(fx, fy)); return [31, 122, 70, Math.round(a * 235)]; });
    const idx = new THREE.Mesh(new THREE.PlaneGeometry(F * 0.62, F * 0.62), new THREE.MeshStandardMaterial({ map: tex(idxCv), transparent: true, roughness: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    idx.rotation.x = -Math.PI / 2; idx.position.set(-0.026, by + B.h / 2 + 0.0003, 0.026);
    g.add(idx);
    // turned cherry handle
    const H = ST.handle, y0 = by + B.h / 2;
    const prof = [];
    const pts = [[0.0, 0], [0.026, 0], [0.027, 0.003], [0.022, 0.008], [0.017, 0.02], [H.neck, 0.045], [0.017, 0.058], [0.026, 0.07], [H.knob, 0.085], [0.03, 0.097], [0.021, H.h - 0.002], [0.0, H.h]];
    for (const [r, y] of pts) prof.push(new THREE.Vector2(r, y));
    const cherry = materials.cherry.clone();
    cherry.map = woodTexture({ size: 512, boards: 1, seed: 77, contrast: 0.45, dark: "#6e2e18", mid: P.cherry, light: "#b8643f", seam: "#5a2412", repeat: [1, 1] });
    const handle = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), cherry);
    handle.position.y = y0; handle.castShadow = true;
    g.add(handle);
    g.userData.update = (pose, ink) => {
      g.position.set(pose.p[0], pose.p[1], pose.p[2]);
      g.rotation.set(pose.r[0], pose.r[1], pose.r[2]);
      faceU.uInk.value.copy(wetCol[ink.col]);
      faceU.uWet.value = ink.wet; faceU.uGloss.value = ink.gloss;
    };
    return g;
  }

  // ---------------------------------------------------------------- prints: one decal per press, baked once
  function prints(plan) {
    const g = new THREE.Group(), PR = spec.print;
    const list = plan.prints.map((p) => {
      const c = spec.inks[p.col].color, col = new THREE.Color(c);
      const r = Math.round(col.r * 255), gg = Math.round(col.g * 255), b = Math.round(col.b * 255);
      const cv = paintFace(PR.px, (fx, fy) => [r, gg, b, Math.round(255 * PR.alpha * (0.82 + 0.18 * p.load) * imprint.printCoverage(p, fx, fy))]);
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: PR.dryRough, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(F, F), m);
      mesh.rotation.order = "YXZ";
      mesh.rotation.set(-Math.PI / 2, p.yaw, 0);
      mesh.position.set(p.x, DK.paper.y + 0.0002, p.z);
      mesh.receiveShadow = true; mesh.visible = false;
      g.add(mesh);
      return { p, mesh };
    });
    g.userData.update = (t) => {
      for (const { p, mesh } of list) {
        mesh.visible = t >= p.tc;
        const wet = mesh.visible ? Math.exp(-(t - p.tc) / PR.dryTime) : 0;
        mesh.material.roughness = PR.dryRough + (PR.wetRough - PR.dryRough) * wet;
      }
    };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: fixed plate, one line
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
      x.fillStyle = "rgba(30,20,10,0.25)"; x.beginPath(); x.roundRect(ox + 4, oy + 8, pw, ph, 22); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 22); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 4; x.beginPath(); x.roundRect(ox + 2, oy + 2, pw - 4, ph - 4, 20); x.stroke();
      // accent: two little stamped leaves (green, rust)
      const leaf = (cx, cy, s, a, c) => {
        x.save(); x.translate(cx, cy); x.rotate(a); x.fillStyle = c;
        x.beginPath(); x.moveTo(0, s); x.quadraticCurveTo(s * 0.75, 0, 0, -s); x.quadraticCurveTo(-s * 0.75, 0, 0, s); x.fill();
        x.restore();
      };
      leaf(ox + 40, oy + ph / 2, 22, 0.6, spec.inks[0].color);
      leaf(ox + 70, oy + ph / 2 + 2, 18, -2.6, spec.inks[1].color);
      const tx = ox + pw / 2 + 40;
      x.save(); x.beginPath(); x.rect(ox + 100, oy + 6, pw - 112, ph - 12); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "center";
      const roll = ph * 0.9;
      const line = (s, size, dy) => { x.font = `${Q.weight} ${size}px ${Q.font}`; x.fillText(s, tx, oy + ph / 2 + size * 0.04 + dy); };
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

  const props = { desk, pads, stamp, prints, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: imprint, motion: imprint,
  };
}
