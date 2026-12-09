// styles/strip-map/style.js — "Strip Map": a rubber relief map whose winding road is pulled into a straight strip.
// createStyle(stage) -> { spec, palette, materials, lights, post, textStyle, camera, props, factories, sfx, plan }.
// The planner (strip-plan.js, Node-safe) owns the geometry: the road, road coordinates (s, d), heights, the warp,
// the far field, tufts, landmarks and every timing. This file only turns that into meshes and paints the map canvas.
// Props never animate themselves: the scene calls userData.update(...) with values derived from t.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d, canvasTexture } from "../../kit/textures.js";
import { clamp, ease } from "../../kit/time.js";
import * as plan from "./strip-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC, P = spec.palette, M = spec.map;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  lights.key.target.position.set(0, 0, 0);
  lights.key.target.updateMatrixWorld();
  const R = plan.RECT, L = plan.ROAD.L;

  // ---------------------------------------------------------------- the map canvas (original map coordinates)
  function paintMap() {
    const W = M.texWidth, H = Math.round((W * R.h) / R.w), ppm = W / R.w;
    const cv = newCanvas(W, H), x = canvas2d(cv);
    x.reset?.();
    const img = x.createImageData(W, H), px = img.data;
    const FC = P.fields.map(rgb), HC = rgb(P.hedge), WC = rgb(P.wood);
    const hw = M.hedge, aa = 1 / ppm;
    for (let py = 0; py < H; py++) {
      const z = R.z0 + (py + 0.5) / ppm;
      for (let qx = 0; qx < W; qx++) {
        const xw = R.x0 + (qx + 0.5) / ppm;
        const f = plan.fieldAt(xw, z);
        let c = FC[f.col];
        const k = clamp((f.edge - hw) / aa + 0.5);
        let r = HC[0] + (c[0] - HC[0]) * k, g = HC[1] + (c[1] - HC[1]) * k, b = HC[2] + (c[2] - HC[2]) * k;
        if (plan.woodAt(xw, z)) { r = WC[0]; g = WC[1]; b = WC[2]; }
        const o = 4 * (py * W + qx);
        px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = 255;
      }
    }
    x.putImageData(img, 0, 0);
    const toPx = (p) => [(p[0] - R.x0) * ppm, (p[1] - R.z0) * ppm];
    const path = (pts) => { x.beginPath(); pts.forEach((p, i) => { const [a, b] = toPx(p); if (i) x.lineTo(a, b); else x.moveTo(a, b); }); };
    x.lineJoin = "round"; x.lineCap = "round";
    // sea: sand strip, water, shallows inside the coast
    path(plan.COAST); x.strokeStyle = P.sand; x.lineWidth = 2 * M.sand * ppm; x.stroke();
    path(plan.SEA_POLY); x.closePath(); x.fillStyle = P.sea; x.fill();
    x.save(); path(plan.SEA_POLY); x.closePath(); x.clip();
    path(plan.COAST); x.strokeStyle = P.shallows; x.lineWidth = 0.13 * ppm; x.stroke();
    x.restore();
    // road (with its straight run-ins beyond the band, out to the map edges)
    const road = [];
    for (let s = -3.6; s <= L + 3.6 + 1e-9; s += 0.03) road.push(plan.orig(s, 0));
    path(road); x.strokeStyle = P.roadCasing; x.lineWidth = (plan.ROAD.width + 2 * M.casing) * ppm; x.stroke();
    path(road); x.strokeStyle = P.road; x.lineWidth = plan.ROAD.width * ppm; x.stroke();
    x.setLineDash([M.dashes[0] * ppm, M.dashes[1] * ppm]); x.lineCap = "butt";
    path(road); x.strokeStyle = P.roadDash; x.lineWidth = M.dashWidth * ppm; x.stroke();
    x.setLineDash([]); x.lineCap = "round";
    // river last: it cuts through the road under the bridge deck
    path(plan.RIVER); x.strokeStyle = P.riverBank; x.lineWidth = (plan.RIVER_W + 2 * M.bank) * ppm; x.stroke();
    path(plan.RIVER); x.strokeStyle = P.river; x.lineWidth = plan.RIVER_W * ppm; x.stroke();
    const tex = canvasTexture(cv, { anisotropy: 8 });
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }
  const mapTex = paintMap();

  // ---------------------------------------------------------------- the desk
  function desk() {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), materials.desk);
    m.rotation.x = -Math.PI / 2;
    m.receiveShadow = true;
    m.name = "desk";
    return m;
  }

  // ---------------------------------------------------------------- the rubber map: band (warped) + far field (fades)
  function map() {
    const g = new THREE.Group();
    g.name = "map";
    const lay = plan.bandLayout();
    const NS = lay.ns, NDd = lay.nd, n = lay.n;
    const pos = new Float32Array(n * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("uv", new THREE.BufferAttribute(lay.UV, 2));
    geo.setIndex(lay.index);
    const mapMat = new THREE.MeshStandardMaterial({ map: mapTex, roughness: M.roughness, metalness: 0 });
    mapMat.name = "mapBand";
    const band = new THREE.Mesh(geo, mapMat);
    band.name = "band";
    band.castShadow = true; band.receiveShadow = true;
    band.frustumCulled = false;
    g.add(band);

    // skirt: four vertical strips under the band's edges and end caps, down to the desk
    const sides = [];
    for (let i = 0; i <= NS; i++) sides.push(i * (NDd + 1)); // edge d = -D
    const sideA = sides.slice();
    const sideB = sideA.map((k) => k + NDd); // edge d = +D
    const capA = Array.from({ length: NDd + 1 }, (_, j) => j); // s = 0
    const capB = capA.map((j) => NS * (NDd + 1) + j); // s = L
    const strips = [sideA, sideB, capA, capB];
    const sk = strips.reduce((a, s) => a + s.length * 2, 0);
    const spos = new Float32Array(sk * 3);
    const sidx = [];
    let base = 0;
    const map2 = [];
    for (const st of strips) {
      for (let q = 0; q < st.length; q++) {
        map2.push(st[q]);
        if (q + 1 < st.length) { const a = base + 2 * q, b = a + 1, c = a + 2, d = a + 3; sidx.push(a, b, c, c, b, d); }
      }
      base += st.length * 2;
    }
    const sgeo = new THREE.BufferGeometry();
    sgeo.setAttribute("position", new THREE.BufferAttribute(spos, 3).setUsage(THREE.DynamicDrawUsage));
    sgeo.setIndex(sidx);
    const skirt = new THREE.Mesh(sgeo, materials.rubber);
    skirt.name = "skirt";
    skirt.castShadow = true; skirt.receiveShadow = true;
    skirt.frustumCulled = false;
    g.add(skirt);

    // far field: static grid outside the band, plus its outer rim; fades + sinks
    const far = new THREE.Group();
    far.name = "farField";
    const fl = plan.farLayout();
    const fgeo = new THREE.BufferGeometry();
    fgeo.setAttribute("position", new THREE.BufferAttribute(fl.P, 3));
    fgeo.setAttribute("uv", new THREE.BufferAttribute(fl.UV, 2));
    fgeo.setIndex(fl.index);
    fgeo.computeVertexNormals();
    fgeo.setAttribute("aBand", new THREE.BufferAttribute(fl.B, 1));
    const farMat = new THREE.MeshStandardMaterial({ map: mapTex, roughness: M.roughness, metalness: 0, transparent: true, opacity: 1 });
    farMat.name = "mapFar";
    // discard the far field's fragments inside the band (signed band distance < 0) — at the END of main, after every
    // texture sample, so no derivative is taken in non-uniform control flow
    farMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float aBand;\nvarying float vBand;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvBand = aBand;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vBand;")
        .replace("#include <dithering_fragment>", "#include <dithering_fragment>\nif (vBand < 0.0) discard;");
    };
    farMat.customProgramCacheKey = () => "strip-map-far-discard";
    const farMesh = new THREE.Mesh(fgeo, farMat);
    farMesh.receiveShadow = true; farMesh.castShadow = false;
    far.add(farMesh);
    // rim walls around the rectangle
    const rimPts = [];
    const nx = fl.nx, nz = fl.nz, at = (i, j) => { const k = j * (nx + 1) + i; return [fl.P[3 * k], fl.P[3 * k + 1], fl.P[3 * k + 2]]; };
    for (let i = 0; i <= nx; i++) rimPts.push(at(i, 0));
    for (let j = 1; j <= nz; j++) rimPts.push(at(nx, j));
    for (let i = nx - 1; i >= 0; i--) rimPts.push(at(i, nz));
    for (let j = nz - 1; j >= 0; j--) rimPts.push(at(0, j));
    const rp = new Float32Array(rimPts.length * 6), ri = [];
    rimPts.forEach((p, q) => {
      rp.set([p[0], p[1], p[2], p[0], -0.2, p[2]], q * 6);
      if (q + 1 < rimPts.length) { const a = 2 * q; ri.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    });
    const rgeo = new THREE.BufferGeometry();
    rgeo.setAttribute("position", new THREE.BufferAttribute(rp, 3));
    rgeo.setIndex(ri);
    rgeo.computeVertexNormals();
    const rimMat = materials.rubber.clone();
    rimMat.transparent = true;
    rimMat.name = "rimFar";
    far.add(new THREE.Mesh(rgeo, rimMat));
    g.add(far);

    // tufts (woods): band tufts ride the warp; far tufts fade with the far field
    const tufts = plan.tuftPlan();
    const tGeo = new THREE.IcosahedronGeometry(1, 1);
    const TC = P.tufts.map((h) => new THREE.Color(h));
    const mk = (list, mat) => {
      const im = new THREE.InstancedMesh(tGeo, mat, Math.max(1, list.length));
      im.count = list.length;
      list.forEach((u, i) => im.setColorAt(i, TC[u.col]));
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.castShadow = true; im.receiveShadow = true;
      im.frustumCulled = false;
      return im;
    };
    const bandT = tufts.filter((u) => u.band), farT = tufts.filter((u) => !u.band);
    const tMatBand = materials.tuft;
    const tMatFar = materials.tuft.clone(); tMatFar.transparent = true; tMatFar.name = "tuftFar";
    const imBand = mk(bandT, tMatBand), imFar = mk(farT, tMatFar);
    imFar.castShadow = false;
    const mtx = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
    farT.forEach((u, i) => { mtx.compose(v3.set(u.x, u.h + u.r * 0.5 * u.hs, u.z), q4.identity(), s3.set(u.r, u.r * u.hs, u.r)); imFar.setMatrixAt(i, mtx); });
    imFar.instanceMatrix.needsUpdate = true;
    g.add(imBand);
    far.add(imFar);

    g.userData.update = ({ line, lift, farA, sink }) => {
      // band: P_e(s) + d·N_e(s), heights kept
      for (let i = 0; i <= NS; i++) {
        const cx = line.x[i], cz = line.z[i], c = line.c[i], sn = line.n[i];
        for (let j = 0; j <= NDd; j++) {
          const k = i * (NDd + 1) + j, d = lay.D[k];
          pos[3 * k] = cx - d * sn; pos[3 * k + 1] = lay.H[k] + lift; pos[3 * k + 2] = cz + d * c;
        }
      }
      geo.attributes.position.needsUpdate = true;
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      // skirt
      for (let q = 0; q < map2.length; q++) {
        const k = map2[q];
        spos[6 * q] = pos[3 * k]; spos[6 * q + 1] = pos[3 * k + 1]; spos[6 * q + 2] = pos[3 * k + 2];
        spos[6 * q + 3] = pos[3 * k]; spos[6 * q + 4] = -0.01; spos[6 * q + 5] = pos[3 * k + 2];
      }
      sgeo.attributes.position.needsUpdate = true;
      sgeo.computeVertexNormals();
      sgeo.computeBoundingSphere();
      // band tufts
      bandT.forEach((u, i) => {
        const [x, z, th] = plan.pointAt(line, u.s, u.d);
        q4.setFromAxisAngle(v3.set(0, 1, 0), -th);
        mtx.compose(v3.set(x, u.h + lift + u.r * 0.5 * u.hs, z), q4, s3.set(u.r, u.r * u.hs, u.r));
        imBand.setMatrixAt(i, mtx);
      });
      imBand.instanceMatrix.needsUpdate = true;
      // far field
      far.visible = farA > 0.002;
      far.position.y = -sink;
      farMat.opacity = farA; rimMat.opacity = farA; tMatFar.opacity = farA;
    };
    g.userData.band = band;
    return g;
  }

  // ---------------------------------------------------------------- landmarks (local: x along the road, +z toward it)
  const box = (w, h, d, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };
  const cyl = (rt, rb, h, seg, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.set(x, y, z); return m; };
  const cone = (r, h, seg, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat); m.position.set(x, y, z); return m; };
  const shade = (g) => { g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return g; };

  function bridge() {
    const g = new THREE.Group();
    const roadTop = new THREE.MeshStandardMaterial({ color: P.road, roughness: 0.7 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.024, 0.36), [materials.stone, materials.stone, roadTop, materials.stoneDark, materials.stone, materials.stone]);
    deck.position.y = 0.016;
    g.add(deck);
    for (const side of [-1, 1]) {
      g.add(box(0.52, 0.06, 0.034, materials.stone, 0, 0.058, side * 0.163));
      // arch wall: a notch-arch outline extruded
      const sh = new THREE.Shape();
      sh.moveTo(-0.26, -0.075); sh.lineTo(-0.135, -0.075);
      sh.absellipse(0, -0.075, 0.135, 0.085, Math.PI, 0, true);
      sh.lineTo(0.26, -0.075); sh.lineTo(0.26, 0.028); sh.lineTo(-0.26, 0.028); sh.closePath();
      const wg = new THREE.ExtrudeGeometry(sh, { depth: 0.034, bevelEnabled: false, curveSegments: 16 });
      const w = new THREE.Mesh(wg, materials.stone);
      w.position.z = side * 0.163 - 0.017;
      g.add(w);
      // cut-water piers at the bank ends
      g.add(box(0.05, 0.09, 0.4, materials.stoneDark, -0.25, -0.02, 0), box(0.05, 0.09, 0.4, materials.stoneDark, 0.25, -0.02, 0));
    }
    return shade(g);
  }
  function church() {
    const g = new THREE.Group();
    g.add(box(0.17, 0.46, 0.17, materials.stone, -0.12, 0.23, 0));
    const sp = cone(0.135, 0.3, 4, materials.slate, -0.12, 0.46 + 0.15, 0); sp.rotation.y = Math.PI / 4; g.add(sp);
    g.add(box(0.045, 0.075, 0.006, materials.dark, -0.12, 0.38, 0.087), box(0.05, 0.09, 0.006, materials.dark, -0.12, 0.045, 0.087));
    g.add(box(0.34, 0.2, 0.19, materials.stone, 0.13, 0.1, -0.005));
    const tri = new THREE.Shape(); tri.moveTo(-0.12, 0); tri.lineTo(0.12, 0); tri.lineTo(0, 0.12); tri.closePath();
    const rg = new THREE.ExtrudeGeometry(tri, { depth: 0.36, bevelEnabled: false });
    const roof = new THREE.Mesh(rg, materials.roof); roof.rotation.y = Math.PI / 2; roof.position.set(-0.05, 0.2, -0.005); g.add(roof);
    for (const xw of [0.05, 0.13, 0.21]) g.add(box(0.035, 0.07, 0.006, materials.dark, xw, 0.11, 0.088));
    return shade(g);
  }
  function windmill() {
    const g = new THREE.Group();
    g.add(cyl(0.085, 0.135, 0.48, 8, materials.white, 0, 0.24, 0));
    g.add(cyl(0.1, 0.1, 0.03, 8, materials.dark, 0, 0.49, 0));
    g.add(cone(0.11, 0.13, 8, materials.roof, 0, 0.57, 0));
    g.add(box(0.05, 0.085, 0.006, materials.dark, 0, 0.045, 0.128));
    g.add(box(0.035, 0.045, 0.006, materials.dark, 0, 0.27, 0.108));
    const sails = new THREE.Group();
    sails.position.set(0, 0.5, 0.125);
    const hub = cyl(0.028, 0.028, 0.05, 10, materials.dark); hub.rotation.x = Math.PI / 2; sails.add(hub);
    for (let k = 0; k < 4; k++) {
      const arm = new THREE.Group(); arm.rotation.z = (k * Math.PI) / 2;
      arm.add(box(0.016, 0.33, 0.012, materials.dark, 0, 0.17, 0.012));
      arm.add(box(0.07, 0.25, 0.007, materials.white, 0.04, 0.2, 0.014));
      sails.add(arm);
    }
    g.add(sails);
    g.userData.sails = sails;
    return shade(g);
  }
  function waterTower() {
    const g = new THREE.Group();
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(cyl(0.013, 0.016, 0.42, 6, materials.dark, sx * 0.095, 0.21, sz * 0.095));
    for (const y of [0.14, 0.3]) { g.add(box(0.2, 0.012, 0.012, materials.dark, 0, y, 0.095), box(0.2, 0.012, 0.012, materials.dark, 0, y, -0.095), box(0.012, 0.012, 0.2, materials.dark, 0.095, y, 0), box(0.012, 0.012, 0.2, materials.dark, -0.095, y, 0)); }
    g.add(cyl(0.175, 0.175, 0.016, 20, materials.dark, 0, 0.42, 0));
    g.add(cyl(0.155, 0.155, 0.18, 20, materials.steel, 0, 0.52, 0));
    g.add(cyl(0.157, 0.157, 0.02, 20, materials.red, 0, 0.54, 0));
    g.add(cone(0.168, 0.1, 20, materials.slate, 0, 0.66, 0));
    return shade(g);
  }
  function lighthouse() {
    const g = new THREE.Group();
    const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(0.19, 0), materials.rock); rock.scale.set(1, 0.32, 1); rock.position.y = 0.0; g.add(rock);
    const H = 0.56, r0 = 0.095, r1 = 0.064, nb = 4;
    for (let b = 0; b < nb; b++) {
      const ya = (b / nb) * H, yb = ((b + 1) / nb) * H;
      const ra = r0 + (r1 - r0) * (b / nb), rb = r0 + (r1 - r0) * ((b + 1) / nb);
      g.add(cyl(rb, ra, yb - ya, 18, b % 2 ? materials.white : materials.red, 0, 0.04 + (ya + yb) / 2, 0));
    }
    g.add(cyl(0.092, 0.092, 0.018, 18, materials.dark, 0, 0.04 + H + 0.009, 0));
    g.add(cyl(0.056, 0.056, 0.085, 14, materials.lantern, 0, 0.04 + H + 0.06, 0));
    g.add(cone(0.075, 0.08, 14, materials.red, 0, 0.04 + H + 0.14, 0));
    g.add(box(0.04, 0.07, 0.006, materials.dark, 0, 0.08, 0.093));
    return shade(g);
  }
  const BUILD = { bridge, church, windmill, waterTower, lighthouse };
  function landmarks() {
    const g = new THREE.Group();
    g.name = "landmarks";
    const items = plan.LANDMARKS.map((m) => {
      const o = BUILD[m.id]();
      o.name = m.id;
      const [x, z] = plan.orig(m.s, m.d);
      const base = m.id === "bridge" ? plan.roadHeight(m.s) : plan.heightAt(x, z, m.s, m.d);
      g.add(o);
      return { m, o, base };
    });
    g.userData.update = ({ line, lift, t }) => {
      items.forEach(({ m, o, base }, k) => {
        const [x, z, th] = plan.pointAt(line, m.s, m.d);
        const h = plan.hop(k, t);
        o.position.set(x, base + lift + h.y, z);
        o.rotation.set(0, -th, 0);
        o.scale.set(1 / Math.sqrt(h.sq), h.sq, 1 / Math.sqrt(h.sq));
        if (o.userData.sails) o.userData.sails.rotation.z = -plan.sailAngle(t);
      });
    };
    g.userData.items = items;
    return g;
  }

  // ---------------------------------------------------------------- the car (local x = forward)
  function car() {
    const g = new THREE.Group();
    g.name = "car";
    const body = new THREE.Mesh(new RoundedBoxGeometry(0.21, 0.052, 0.105, 2, 0.016), materials.car); body.position.y = 0.046; g.add(body);
    const cab = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.046, 0.092, 2, 0.012), materials.glass); cab.position.set(-0.018, 0.09, 0); g.add(cab);
    g.add(box(0.1, 0.012, 0.086, materials.white, -0.018, 0.115, 0));
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const w = cyl(0.024, 0.024, 0.02, 12, materials.tyre, sx * 0.066, 0.024, sz * 0.052); w.rotation.x = Math.PI / 2; g.add(w); }
    g.add(box(0.006, 0.012, 0.022, materials.lantern, 0.106, 0.05, 0.034), box(0.006, 0.012, 0.022, materials.lantern, 0.106, 0.05, -0.034));
    shade(g);
    const sB = plan.LANDMARKS[plan.BRIDGE_K].s;
    g.userData.update = ({ line, lift, s, t }) => {
      const lane = 0.062;
      const [x, z, th] = plan.pointAt(line, s, lane);
      const onBridge = 1 - clamp((Math.abs(s - sB) - 0.2) / 0.08);
      const y = plan.roadHeight(s) + lift + 0.028 * onBridge + plan.hop(plan.BRIDGE_K, t).y * onBridge;
      g.position.set(x, y, z);
      g.rotation.set(0, -th, 0);
    };
    return g;
  }

  // ---------------------------------------------------------------- the ghost: a small pale copy of the original S map
  function ghost() {
    const G = spec.ghost;
    const g = new THREE.Group();
    g.name = "ghost";
    const gw = 1, gh = R.h / R.w, f = G.frame, ln = G.line;
    const top = new THREE.MeshBasicMaterial({ map: mapTex, transparent: true, opacity: 1, depthWrite: false });
    const frameMat = new THREE.MeshBasicMaterial({ color: G.frameColor, transparent: true, opacity: 1, depthWrite: false });
    const lineMat = new THREE.MeshBasicMaterial({ color: P.ghostEdge, transparent: true, opacity: 1, depthWrite: false });
    const plane = (w, h, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); g.add(m); return m; };
    plane(gw + 2 * f, gh + 2 * f, frameMat, 0, 0, -0.002);
    for (const [w, h, x, y] of [[gw + 2 * ln, ln, 0, gh / 2 + ln / 2], [gw + 2 * ln, ln, 0, -gh / 2 - ln / 2], [ln, gh, gw / 2 + ln / 2, 0], [ln, gh, -gw / 2 - ln / 2, 0]]) plane(w, h, lineMat, x, y, -0.001);
    plane(gw, gh, top, 0, 0, 0);
    g.traverse((o) => { o.renderOrder = 5; });
    g.userData.update = ({ on, pose }) => {
      g.visible = on > 0.002;
      const k = ease.outCubic(on);
      top.opacity = G.opacity * k; frameMat.opacity = k; lineMat.opacity = k;
      const sc = pose.width * (0.86 + 0.14 * k);
      g.scale.set(sc, sc, sc);
      g.position.set(pose.pos[0], pose.pos[1] - 0.12 * (1 - k), pose.pos[2]);
      g.rotation.set(pose.tilt, 0, 0);
    };
    return g;
  }

  // ---------------------------------------------------------------- two bar clamps that grip the road's ends and pull
  function clamps() {
    const Q = spec.clamp, g = new THREE.Group();
    g.name = "clamps";
    const body = new THREE.MeshStandardMaterial({ color: Q.color, roughness: 0.45, metalness: 0.1 });
    const jaw = new THREE.MeshStandardMaterial({ color: Q.jaw, roughness: 0.35, metalness: 0.6 });
    const span = 2 * plan.D + 2 * Q.overhang;
    const ends = [0, 1].map((k) => {
      const c = new THREE.Group();
      const bar = new THREE.Mesh(new RoundedBoxGeometry(Q.depth, Q.height, span, 2, 0.025), body);
      bar.position.set(0, Q.height / 2, 0); c.add(bar);
      const lip = new THREE.Mesh(new RoundedBoxGeometry(Q.depth * 0.75, 0.025, span - 0.06, 2, 0.01), jaw);
      lip.position.set(0, Q.height + 0.012, 0); c.add(lip);
      for (const z of [-span / 2 + 0.12, span / 2 - 0.12]) {
        const knob = cyl(0.03, 0.03, 0.05, 12, jaw, 0, Q.height + 0.04, z); c.add(knob);
      }
      shade(c);
      g.add(c);
      return { c, s: k ? L + Q.depth / 2 - 0.02 : -Q.depth / 2 + 0.02 };
    });
    g.userData.update = ({ line, lift, on }) => {
      g.visible = on > 0.002;
      const k = ease.outBack(on);
      for (const { c, s } of ends) {
        const [x, z, th] = plan.pointAt(line, s, 0);
        c.position.set(x, plan.H0 * 0.4 + lift * 0.5 + 0.25 * (1 - k), z);
        c.rotation.set(0, -th, 0);
        c.scale.setScalar(Math.max(0.001, 0.6 + 0.4 * k));
      }
    };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: fixed plate, one line, rolling swap
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(20,30,25,0.28)"; x.beginPath(); x.roundRect(ox + 4, oy + 8, pw, ph, 18); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 18); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 3; x.beginPath(); x.roundRect(ox + 7, oy + 7, pw - 14, ph - 14, 12); x.stroke();
      // a little red road dash motif at each end
      for (const sx of [ox + 34, ox + pw - 34]) {
        x.fillStyle = Q.accent; x.beginPath(); x.roundRect(sx - 14, oy + ph / 2 - 7, 28, 14, 5); x.fill();
        x.fillStyle = Q.edge; x.fillRect(sx - 7, oy + ph / 2 - 1.5, 14, 3);
      }
      x.save(); x.beginPath(); x.rect(ox + 58, oy + 9, pw - 116, ph - 18); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "center";
      x.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const roll = ph * 0.95, cy = oy + ph / 2 + fontPx * 0.04;
      if (st.e < 1) x.fillText(st.a, ox + pw / 2, cy - st.e * roll);
      if (st.b) x.fillText(st.b, ox + pw / 2, cy + (1 - st.e) * roll);
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.cx - Wp / 2, Q.y - 6);
    mesh.userData.show = (Lb) => {
      const u = Math.round(clamp(Lb.u) * 1000) / 1000;
      const b = u > 0 && Lb.b ? Lb.b : null;
      const e = b ? Math.round(ease.inOutExpo(u) * 1000) / 1000 : 0;
      mesh.userData.set({ a: Lb.a, b, e });
      mesh.userData.opacity(1);
    };
    return mesh;
  }

  const props = { desk, map, landmarks, car, ghost, clamps, caption, bridge, church, windmill, waterTower, lighthouse };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan, motion: plan, mapTexture: mapTex,
  };
}
