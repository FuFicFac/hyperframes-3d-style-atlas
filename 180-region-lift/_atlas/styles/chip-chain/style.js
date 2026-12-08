// styles/chip-chain/style.js — "Chip Chain": numbered step chips pop into tinted outlined boxes hovering over a
// charcoal slab map, and a rule and an elbowed arrow hop between the regions. The look lives in spec.js; WHERE things
// are and WHEN they happen lives in chain-plan.js (THREE-free planner shared with the SCORE). This file turns a plan
// into pictures:
//   - slab(plan):   the map model. A baked field (land mask, hillshade, shelf) becomes two textures; every region is
//                   its own extruded top (so a lit region can glow faintly in its hue); each land has a coast wall
//                   (the slab's thickness); hairline coasts and borders; one hue outline per boxed region.
//   - layer(plan):  the hovering diagram: per box a tinted fill (its shadow fades in with it), a stroked outline, the
//                   name, cream chips (numeral + pictogram badge) that pop, small white captions; the rule pieces
//                   (screen-space lines, dimmed by COLOUR, never by level: level < 1 shows dots at the joints);
//                   arrowheads; and the amber finale line over the whole chain.
//   - caption():    one overlay plate, bottom centre; labels roll like a counter wheel (never two, never none).
// Props never animate themselves: the scene calls update(t) from renderAt.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { clamp, smoothstep } from "../../kit/time.js";
import { screenCanvas } from "../../kit/overlay.js";
import { uploadTexture, newCanvas } from "../../kit/textures.js";
import { screenLines } from "../../kit/lines.js";
import * as chainPlan from "./chain-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const hexRGB = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }; // linear
const srgb8 = (h) => { const v = parseInt(h.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };

/**
 * flatPrism(polys, y0, y1, { top, sides, uv: [x0, z0, x1, z1] }) -> BufferGeometry: simple polygons [[x, z]...]
 * extruded from y0 to y1; top triangulated (facing +y) with planar UVs over the rect; outward side walls.
 */
export function flatPrism(polys, y0, y1, o = {}) {
  const pos = [], nor = [], uv = [];
  const [ux0, uz0, ux1, uz1] = o.uv ?? [0, 0, 1, 1];
  const push = (x, y, z, nx, ny, nz) => { pos.push(x, y, z); nor.push(nx, ny, nz); uv.push((x - ux0) / (ux1 - ux0), 1 - (z - uz0) / (uz1 - uz0)); };
  for (const p0 of polys) {
    // make the polygon clockwise in (x, z) (= counter-clockwise seen from +y, since z points toward the viewer)
    const P = chainPlan.polyArea(p0) > 0 ? p0.slice().reverse() : p0.slice();
    if (o.top !== false) {
      const tri = THREE.ShapeUtils.triangulateShape(P.map((q) => new THREE.Vector2(q[0], q[1])), []);
      for (const [a, b, c] of tri) {
        const dx1 = P[b][0] - P[a][0], dz1 = P[b][1] - P[a][1], dx2 = P[c][0] - P[a][0], dz2 = P[c][1] - P[a][1];
        const order = dz1 * dx2 - dx1 * dz2 > 0 ? [a, b, c] : [a, c, b];
        for (const k of order) push(P[k][0], y1, P[k][1], 0, 1, 0);
      }
    }
    if (o.sides !== false) {
      for (let k = 0; k < P.length; k++) {
        const a = P[k], b = P[(k + 1) % P.length];
        const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1;
        const nx = -dz / L, nz = dx / L;
        push(a[0], y0, a[1], nx, 0, nz); push(b[0], y0, b[1], nx, 0, nz); push(b[0], y1, b[1], nx, 0, nz);
        push(a[0], y0, a[1], nx, 0, nz); push(b[0], y1, b[1], nx, 0, nz); push(a[0], y1, a[1], nx, 0, nz);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return g;
}

/**
 * fadeShadowDepth() -> MeshDepthMaterial for object.customDepthMaterial whose shadow fades with userData.fade.value
 * (0..1): an ordered 4x4 Bayer dither in shadow-map space, smoothed by the PCF kernel into a partial shadow. Lets a
 * hovering box's shadow fade in WITH the box instead of popping on at full strength.
 */
export function fadeShadowDepth() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.userData.fade = { value: 1 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFade = m.userData.fade;
    sh.fragmentShader = sh.fragmentShader.replace("void main() {", `uniform float uFade;
      float ccB2(vec2 a) { a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }
      float ccB4(vec2 a) { return ccB2(0.5 * a) * 0.25 + ccB2(a); }
      void main() {
        if (ccB4(gl_FragCoord.xy) >= uFade) discard;`);
  };
  m.customProgramCacheKey = () => "chip-chain-fade-depth";
  return m;
}

/** set a screenLines mesh's colour (linear rgb * k) — the dimming path (level stays 1) */
function lineColour(mesh, rgb, k) {
  for (const m of mesh.userData.materials) m.uniforms.uColor.value.setRGB(rgb[0] * k, rgb[1] * k, rgb[2] * k);
}

/**
 * createStyle(stage, opts?) -> style   opts: { post = true }
 */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, LY = spec.layer, FT = spec.font;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  stage.scene.background = new THREE.Color(P.bg);
  if (lights.key) {
    lights.key.castShadow = true;
    if ("intensity" in lights.key.shadow) lights.key.shadow.intensity = spec.shadowIntensity;
  }
  const hueHex = (name) => P.hues[name] ?? name;

  // ---------------------------------------------------------------- canvases
  /** a flat label lying in the xz plane (top edge toward -z), white glyphs: material.color sets colour + dimming */
  function flatLabel(text, { cap, font = FT.heavy, weight = FT.heavyWeight, spacing = 0.04, px = 120 }) {
    const meas = newCanvas(8, 8).getContext("2d");
    meas.font = `${weight} ${px}px ${font}`;
    if ("letterSpacing" in meas) meas.letterSpacing = `${Math.round(px * spacing)}px`;
    const m = meas.measureText(text), capPx = meas.measureText("H").actualBoundingBoxAscent || px * 0.7;
    const pad = Math.round(px * 0.2);
    const W = Math.ceil(m.width + pad * 2), Hh = Math.ceil(capPx + pad * 2 + px * 0.12);
    const c = newCanvas(W, Hh), x = c.getContext("2d");
    x.font = `${weight} ${px}px ${font}`;
    if ("letterSpacing" in x) x.letterSpacing = `${Math.round(px * spacing)}px`;
    x.fillStyle = "#ffffff"; x.textAlign = "center"; x.textBaseline = "alphabetic";
    x.fillText(text, W / 2 + Math.round(px * spacing) / 2, pad + capPx);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const s = cap / capPx;
    const geo = new THREE.PlaneGeometry(W * s, Hh * s);
    geo.rotateX(-Math.PI / 2);
    // centre the CAP box on the origin (so z = 0 is the middle of the capitals)
    geo.translate(0, 0, (Hh / 2 - (pad + capPx / 2)) * s);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 3;
    mesh.name = `flat:${text}`;
    mesh.userData.width = W * s;
    uploadTexture(stage, tex);
    return mesh;
  }

  /** chip face: cream disc, hue rim, big numeral in the hue */
  function chipTexture(n, hue) {
    const S = 512, c = newCanvas(S, S), x = c.getContext("2d");
    x.fillStyle = P.chip; x.beginPath(); x.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); x.fill();
    x.strokeStyle = hue; x.lineWidth = 24; x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 22, 0, Math.PI * 2); x.stroke();
    x.font = `${FT.heavyWeight} 330px ${FT.heavy}`;
    x.fillStyle = hue; x.textAlign = "center"; x.textBaseline = "alphabetic";
    const m = x.measureText(String(n)), a = m.actualBoundingBoxAscent || 230;
    x.fillText(String(n), S / 2, S / 2 + a / 2);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    uploadTexture(stage, tex);
    return tex;
  }

  /** pictogram badge: charcoal disc, thin hue ring, a white line icon (generic shapes drawn in code) */
  function badgeTexture(icon, hue) {
    const S = 256, c = newCanvas(S, S), x = c.getContext("2d");
    x.fillStyle = P.badge; x.beginPath(); x.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); x.fill();
    x.strokeStyle = hue; x.lineWidth = 12; x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 8, 0, Math.PI * 2); x.stroke();
    x.save();
    x.translate(S / 2, S / 2);
    x.strokeStyle = P.icon; x.fillStyle = P.icon; x.lineWidth = 13; x.lineCap = "round"; x.lineJoin = "round";
    x.beginPath();
    if (icon === "pencil") {
      x.rotate(-Math.PI / 4);
      x.rect(-62, -17, 92, 34);                       // body
      x.moveTo(30, -17); x.lineTo(68, 0); x.lineTo(30, 17); // tip
      x.moveTo(-40, -17); x.lineTo(-40, 17);          // ferrule
      x.stroke();
    } else if (icon === "gear") {
      const T = 8;
      for (let k = 0; k < T * 2; k++) {
        const a0 = (k / (T * 2)) * Math.PI * 2, a1 = ((k + 1) / (T * 2)) * Math.PI * 2, r = k % 2 ? 46 : 64;
        if (k === 0) x.moveTo(Math.cos(a0) * r, Math.sin(a0) * r);
        x.arc(0, 0, r, a0, a1);
        const r2 = k % 2 ? 64 : 46;
        x.lineTo(Math.cos(a1) * r2, Math.sin(a1) * r2);
      }
      x.closePath(); x.stroke();
      x.beginPath(); x.arc(0, 0, 18, 0, Math.PI * 2); x.stroke();
    } else if (icon === "box") {
      const r = 58, h = r * 0.5;
      x.moveTo(0, -r); x.lineTo(r * 0.87, -h); x.lineTo(r * 0.87, h); x.lineTo(0, r); x.lineTo(-r * 0.87, h); x.lineTo(-r * 0.87, -h); x.closePath();
      x.moveTo(-r * 0.87, -h); x.lineTo(0, 0); x.lineTo(r * 0.87, -h); x.moveTo(0, 0); x.lineTo(0, r);
      x.stroke();
    } else if (icon === "flask") {
      x.moveTo(-16, -62); x.lineTo(16, -62);
      x.moveTo(-12, -62); x.lineTo(-12, -18); x.lineTo(-52, 52); x.lineTo(52, 52); x.lineTo(12, -18); x.lineTo(12, -62);
      x.stroke();
      x.beginPath(); x.moveTo(-36, 24); x.lineTo(36, 24); x.stroke();
    } else if (icon === "tick") {
      x.lineWidth = 17;
      x.moveTo(-50, 2); x.lineTo(-16, 38); x.lineTo(54, -40); x.stroke();
    }
    x.restore();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    uploadTexture(stage, tex);
    return tex;
  }

  // ---------------------------------------------------------------- the slab map
  /** slab(plan) -> { group, regionMats, outlines, update(t) } */
  function slab(plan) {
    const G = new THREE.Group(); G.name = "slab";
    const Hh = plan.H, Rc = plan.P.rect;
    const F = chainPlan.bakeField(plan);
    const N = F.nx * F.nz;
    const landRGBA = new Uint8Array(N * 4), seaRGBA = new Uint8Array(N * 4);
    const lc = srgb8(P.land), sc = srgb8(P.sea), hc = srgb8(P.shelf);
    for (let j = 0; j < F.nz; j++) for (let i = 0; i < F.nx; i++) {
      const k = j * F.nx + i, o = ((F.nz - 1 - j) * F.nx + i) * 4; // row 0 of the texture = z1 (v = 0 at the bottom)
      const sh = F.shade[k];
      landRGBA[o] = clamp(lc[0] * sh, 0, 255); landRGBA[o + 1] = clamp(lc[1] * sh, 0, 255); landRGBA[o + 2] = clamp(lc[2] * sh, 0, 255); landRGBA[o + 3] = 255;
      const u = F.shelf[k], tn = F.tone[k];
      seaRGBA[o] = clamp((sc[0] + (hc[0] - sc[0]) * u) * tn, 0, 255); seaRGBA[o + 1] = clamp((sc[1] + (hc[1] - sc[1]) * u) * tn, 0, 255); seaRGBA[o + 2] = clamp((sc[2] + (hc[2] - sc[2]) * u) * tn, 0, 255); seaRGBA[o + 3] = 255;
    }
    const mkTex = (data) => {
      const t = new THREE.DataTexture(data, F.nx, F.nz, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = true; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
      uploadTexture(stage, t);
      return t;
    };
    const landTex = mkTex(landRGBA), seaTex = mkTex(seaRGBA);
    const uvRect = [Rc.x0, Rc.z0, Rc.x1, Rc.z1];

    // sea: the field rectangle, plus a wide skirt of open water beyond it (never in frame, but never a hole)
    const seaMat = materials.sea.clone(); seaMat.map = seaTex; seaMat.name = "sea";
    const seaGeo = new THREE.PlaneGeometry(Rc.x1 - Rc.x0, Rc.z1 - Rc.z0);
    seaGeo.rotateX(-Math.PI / 2); seaGeo.translate((Rc.x0 + Rc.x1) / 2, 0, (Rc.z0 + Rc.z1) / 2);
    const sea = new THREE.Mesh(seaGeo, seaMat); sea.receiveShadow = true; sea.name = "sea";
    const skirtGeo = new THREE.PlaneGeometry(400, 400); skirtGeo.rotateX(-Math.PI / 2);
    const skirt = new THREE.Mesh(skirtGeo, new THREE.MeshStandardMaterial({ color: P.sea, roughness: 0.85 }));
    skirt.position.y = -0.01; skirt.name = "seaSkirt";
    G.add(sea, skirt);

    // land: one top per region (focus regions own a material for their hue glow), one wall per land
    const landMat = materials.land.clone(); landMat.map = landTex; landMat.name = "land";
    const regionMats = {};
    for (const r of plan.regions) {
      let mat = landMat;
      if (r.box >= 0) { mat = landMat.clone(); mat.name = `land:${r.id}`; mat.emissive = new THREE.Color(hueHex(plan.boxes[r.box].hue)); mat.emissiveIntensity = 0; regionMats[r.box] = mat; }
      const top = new THREE.Mesh(flatPrism([r.poly], 0, Hh.land, { sides: false, uv: uvRect }), mat);
      top.receiveShadow = true; top.name = `region:${r.id}`;
      G.add(top);
    }
    const wallMat = materials.wall;
    for (const L of plan.lands) {
      const wall = new THREE.Mesh(flatPrism([L.coast], -0.02, Hh.land, { top: false, uv: uvRect }), wallMat);
      wall.receiveShadow = true; wall.castShadow = true; wall.name = `wall:${L.id}`;
      G.add(wall);
    }
    // hairlines: coasts (light, MAX blend) and borders (dark, normal blend), on the land top
    const yl = Hh.land + 0.003;
    const coastPolys = plan.lands.map((L) => [...L.coast, L.coast[0]].map((q) => [q[0], yl, q[1]]));
    const coastLines = screenLines(stage, coastPolys, { width: 1.25, color: P.coastLine, order: "parallel", name: "coastLines", renderOrder: 1 });
    const borderLines = screenLines(stage, plan.borders.map((b) => b.pts.map((q) => [q[0], yl, q[1]])), { width: 1.5, color: P.border, order: "parallel", blending: "normal", name: "borderLines", renderOrder: 1 });
    G.add(coastLines, borderLines);
    // one hue outline per boxed region (strokes on with its box, dims with it)
    const outlines = {};
    const key = (q) => `${q[0]},${q[1]}`;
    const focusKeys = plan.regions.filter((r) => r.box >= 0).map((r) => ({ r, keys: new Set(r.poly.map(key)) }));
    for (const r of plan.regions) {
      if (r.box < 0) continue;
      // a border shared with another boxed region stays a plain hairline (two hues on one line would mix)
      const shared = r.poly.map((q) => focusKeys.some((f) => f.r !== r && f.keys.has(key(q))));
      const n = r.poly.length, runs = [];
      let start = shared.findIndex((v, k) => v && !shared[(k + 1) % n]);
      if (start < 0) runs.push([...r.poly, r.poly[0]]);
      else {
        let cur = [r.poly[start]];
        for (let c = 1; c <= n; c++) {
          const k = (start + c) % n;
          cur.push(r.poly[k]);
          if (shared[k]) { if (cur.length > 1) runs.push(cur); cur = [r.poly[k]]; }
        }
        if (cur.length > 1) runs.push(cur);
      }
      const polys = runs.filter((p) => p.length > 1).map((p) => p.map((q) => [q[0], Hh.land + 0.006, q[1]]));
      const l = screenLines(stage, polys, { width: LY.regionPx, color: "#ffffff", name: `outline:${r.id}`, order: "parallel", renderOrder: 2 });
      outlines[r.box] = l;
      G.add(l);
    }
    stage.scene.add(G);
    const hueLin = plan.boxes.map((b) => hexRGB(hueHex(b.hue)));
    return {
      group: G, field: F, regionMats, outlines,
      update(t) {
        plan.boxes.forEach((b, i) => {
          const on = plan.boxOn(i, t), s = plan.boxStrength(i, t);
          const l = outlines[i];
          l.userData.setProgress(clamp((t - plan.P.time.boxOn[b.id]) / 0.7));
          lineColour(l, hueLin[i], LY.hueLine * s);
          regionMats[i].emissiveIntensity = LY.regionTint * on * s;
        });
      },
    };
  }

  // ---------------------------------------------------------------- the hovering layer
  /** layer(plan) -> { group, boxes, update(t) } */
  function layer(plan) {
    const G = new THREE.Group(); G.name = "layer";
    const y = plan.H.layer, C = LY.chip;
    const rule = hexRGB(P.rule), amber = hexRGB(P.amber);
    const boxes = plan.boxes.map((b, i) => {
      const hue = hueHex(b.hue), hueL = hexRGB(hue);
      const g = new THREE.Group(); g.name = `box:${b.id}`;
      // tinted fill (its shadow fades in with it)
      const fg = new THREE.PlaneGeometry(b.w, b.d); fg.rotateX(-Math.PI / 2);
      const fill = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: hue, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
      fill.position.set(b.c[0], y, b.c[1]); fill.renderOrder = 1; fill.castShadow = true; fill.name = `fill:${b.id}`;
      // a FrontSide plane is culled in the shadow pass (three renders back faces there): cast from both sides
      fill.material.shadowSide = THREE.DoubleSide;
      const fd = fadeShadowDepth(); fill.customDepthMaterial = fd;
      g.add(fill);
      // outline: strokes round from the top-left corner
      const yo = y + 0.004;
      const rect = [[b.x0, yo, b.z0], [b.x1, yo, b.z0], [b.x1, yo, b.z1], [b.x0, yo, b.z1], [b.x0, yo, b.z0]];
      const outline = screenLines(stage, [rect], { width: LY.outlinePx, color: "#ffffff", name: `boxline:${b.id}`, renderOrder: 2 });
      g.add(outline);
      // name, small heavy caps at the top centre, in a lightened hue
      const name = flatLabel(b.name, { cap: LY.nameCap, spacing: 0.12 });
      name.position.set(b.c[0], y + 0.012, b.z0 + LY.nameZ);
      const nameCol = new THREE.Color(hue).lerp(new THREE.Color("#ffffff"), LY.nameLighten);
      g.add(name);
      // chips
      const chips = b.chips.map((c) => {
        const cg = new THREE.Group(); cg.name = `chip:${c.n}`;
        cg.position.set(c.x, y + C.lift, c.z);
        const side = new THREE.Mesh(new THREE.CylinderGeometry(C.r, C.r, C.th, 72, 1, true), materials.chipSide.clone());
        side.position.y = C.th / 2; side.castShadow = true;
        const tg = new THREE.CircleGeometry(C.r, 72); tg.rotateX(-Math.PI / 2);
        const top = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ map: chipTexture(c.n, hue), toneMapped: false }));
        top.position.y = C.th + 0.001; top.castShadow = true; top.material.shadowSide = THREE.DoubleSide;
        const bg = new THREE.Group();
        bg.position.set(C.badgeAt[0] * C.r / 0.56, C.th + C.badgeLift, C.badgeAt[1] * C.r / 0.56);
        const bside = new THREE.Mesh(new THREE.CylinderGeometry(C.badgeR, C.badgeR, 0.03, 48, 1, true), new THREE.MeshBasicMaterial({ color: P.badge, toneMapped: false }));
        bside.position.y = -0.015;
        const btg = new THREE.CircleGeometry(C.badgeR, 48); btg.rotateX(-Math.PI / 2);
        const btop = new THREE.Mesh(btg, new THREE.MeshBasicMaterial({ map: badgeTexture(c.icon, hue), toneMapped: false }));
        btop.position.y = 0.001;
        bg.add(bside, btop);
        cg.add(side, top, bg);
        // caption on the box plane under the chip (fades in with the pop)
        const cap = flatLabel(c.label, { cap: C.captionCap, spacing: 0.1 });
        cap.position.set(c.x, y + 0.012, c.z + C.captionZ);
        g.add(cg, cap);
        return { c, group: cg, mats: [top.material, btop.material, bside.material], side: side.material, cap };
      });
      G.add(g);
      return { b, i, g, fill, fd, outline, name, nameCol, hueL, chips };
    });

    // rule pieces (one screenLines each: each dims with its owner box)
    const yr = y + 0.01;
    const pieces = plan.pieces.map((q) => {
      const l = screenLines(stage, [q.pts.map((p) => [p[0], yr, p[1]])], { width: LY.rulePx, color: "#ffffff", name: `rule:${q.id}`, renderOrder: 2 });
      G.add(l);
      return { q, l };
    });
    // arrowheads (flat solid triangles; tip at the head)
    const A = LY.arrow;
    const ag = new THREE.BufferGeometry();
    ag.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, -A.len, 0, -A.half, -A.len, 0, A.half], 3));
    ag.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    const heads = pieces.filter((p) => p.q.head).map((p) => {
      const m = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide, toneMapped: false }));
      m.castShadow = true; m.name = `arrow:${p.q.id}`; m.visible = false;
      G.add(m);
      return { p, m };
    });
    // the finale: amber light over the whole chain
    const amberLine = screenLines(stage, [plan.chain.map((p) => [p[0], yr + 0.004, p[1]])], { width: LY.amberPx, color: "#ffffff", name: "amberChain", renderOrder: 4 });
    lineColour(amberLine, amber, LY.amberLevel);
    G.add(amberLine);

    stage.scene.add(G);
    const sweepEndS = (t) => plan.sweepS(t);
    return {
      group: G, boxes, pieces, heads, amberLine,
      update(t) {
        for (const B of boxes) {
          const on = plan.boxOn(B.i, t), s = plan.boxStrength(B.i, t);
          B.fill.visible = on > 0.002;
          B.fill.material.opacity = LY.fill * on * (0.35 + 0.65 * s);
          B.fd.userData.fade.value = on;
          B.outline.userData.setProgress(clamp(on * 1.0001));
          lineColour(B.outline, B.hueL, LY.hueLine * s);
          B.name.visible = on > 0.002;
          B.name.material.color.copy(B.nameCol).multiplyScalar(s);
          B.name.material.opacity = on;
          for (const ch of B.chips) {
            const k = plan.chipPop(ch.c.n, t);
            ch.group.visible = k > 1e-4;
            ch.group.scale.setScalar(Math.max(k, 1e-4));
            for (const m of ch.mats) m.color.setScalar(s);
            ch.side.color.set(P.chipEdge).multiplyScalar(s);
            ch.cap.visible = k > 0.02;
            ch.cap.material.opacity = clamp(k * 1.4);
            ch.cap.material.color.set(P.caption).multiplyScalar(s);
          }
        }
        const sw = sweepEndS(t);
        for (const { q, l } of pieces) {
          const sDrawn = plan.pieceS(q.j, t);
          l.userData.setProgress(q.L > 0 ? sDrawn / q.L : 0);
          // the white rule hands over to the amber light as the finale passes along it
          const handed = smoothstep(plan.offsets[q.j], plan.offsets[q.j] + q.L, sw);
          lineColour(l, rule, plan.boxStrength(q.owner, t) * (1 - 0.85 * handed));
        }
        for (const { p, m } of heads) {
          const q = p.q, sDrawn = plan.pieceS(q.j, t);
          m.visible = sDrawn > 1e-4;
          if (!m.visible) continue;
          const at = chainPlan.pointAt(q.pts, sDrawn);
          m.position.set(at.p[0], yr + 0.006, at.p[1]);
          m.rotation.y = Math.atan2(-at.dir[1], at.dir[0]);
          const s = plan.boxStrength(q.owner, t);
          // turns amber once the finale light has passed it
          const passed = smoothstep(0, 0.6, sw - (plan.offsets[q.j] + q.L));
          m.material.color.setRGB(rule[0] * s + (amber[0] * 1.3 - rule[0] * s) * passed, rule[1] * s + (amber[1] * 1.3 - rule[1] * s) * passed, rule[2] * s + (amber[2] * 1.3 - rule[2] * s) * passed);
        }
        amberLine.userData.setProgress(plan.chainL > 0 ? sw / plan.chainL : 0);
      },
    };
  }

  // ---------------------------------------------------------------- caption plate (overlay, bottom centre)
  /** caption() -> { plate, texts, show(labels, t, { roll, lead }) } — labels: [{ text, on, tab }] in order */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const m = 12, Wc = Q.w + 2 * m, Hc = Q.h + 2 * m;
    const plate = screenCanvas(stage, Wc, Hc, (x) => {
      x.fillStyle = P.plate; x.fillRect(m, m, Q.w, Q.h);
    }, { upload: true, willReadFrequently: true });
    plate.userData.place(Q.x - m, Q.y - m);
    plate.userData.set({ v: 1 });
    plate.userData.opacity(1);
    plate.renderOrder = 10;
    const rollH = Math.round(Q.h * 0.8);
    const texts = [0, 1].map(() => {
      const c = screenCanvas(stage, Wc, Hc, (x, Wd, Hd, st) => {
        if (!st.text) return;
        x.save();
        x.beginPath(); x.rect(m, m, Q.w, Q.h); x.clip();
        const dy = st.dy ?? 0;
        x.fillStyle = st.tab; x.fillRect(m, m + dy, Q.tab, Q.h);
        x.font = `${Q.weight} ${Q.cap}px ${FT.heavy}`;
        if ("letterSpacing" in x) x.letterSpacing = "1px";
        x.fillStyle = P.plateText; x.textAlign = "center"; x.textBaseline = "alphabetic";
        const capPx = x.measureText("H").actualBoundingBoxAscent || Q.cap * 0.7;
        x.fillText(st.text, m + Q.tab + (Q.w - Q.tab) / 2, m + Q.h / 2 + capPx / 2 + dy);
        x.restore();
      }, { upload: true, willReadFrequently: true });
      c.renderOrder = 11;
      c.userData.place(Q.x - m, Q.y - m);
      return c;
    });
    /**
     * show(labels, t, { roll = .26, lead = .04 }): label i holds until the roll to label i+1 over
     * [on - lead - roll, on - lead]: the old line rolls up out of the plate while the new one rolls in (clipped,
     * never overprinting, never empty). Returns the index of the shown / arriving label.
     */
    function show(labels, t, o2 = {}) {
      const roll = o2.roll ?? 0.26, lead = o2.lead ?? 0.04;
      let i = 0;
      for (let k = 1; k < labels.length; k++) if (t >= labels[k].on - lead - roll) i = k;
      const u = i === 0 ? 1 : smoothstep(labels[i].on - lead - roll, labels[i].on - lead, t);
      const cur = texts[i % 2], prev = texts[(i + 1) % 2];
      const L = (k) => labels[k].text.toUpperCase();
      if (u >= 1) {
        cur.userData.set({ text: L(i), tab: labels[i].tab, dy: 0 }); cur.userData.opacity(1);
        prev.userData.set({ text: "" }); prev.userData.opacity(0);
      } else {
        const qz = (v) => Math.round(v * 2) / 2;
        prev.userData.set({ text: L(i - 1), tab: labels[i - 1].tab, dy: qz(-u * rollH) }); prev.userData.opacity(1);
        cur.userData.set({ text: L(i), tab: labels[i].tab, dy: qz((1 - u) * rollH) }); cur.userData.opacity(1);
      }
      return i;
    }
    return { plate, texts, show };
  }

  const props = { slab, layer, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    helpers: { flatPrism, fadeShadowDepth, flatLabel, chipTexture, badgeTexture }, plan: chainPlan, motion: chainPlan,
  };
}
