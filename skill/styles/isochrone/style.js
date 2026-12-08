// styles/isochrone/style.js — "Isochrone": travel time floods a white architectural town model along its roads in
// five coloured bands. The look lives in spec.js; WHERE everything is and WHEN the front reaches it lives in
// reach-plan.js (THREE-free planner shared with the SCORE). This file turns a plan into pictures:
//   - town(plan): table, plinth (river-bed blue top), glossy water, the land (two banks, extruded; its top IS the road
//     surface), kerbed lots, buildings, a bridge, white model trees. Land, lots, buildings and the bridge deck all read
//     ONE arrival field (a half-float texture baked once from the plan: fieldGrid) in their shaders:
//       road top: wet where arrival <= tau, band colour + glow at the front;  lots / kerbs: the spill (walking time);
//       building walls: colour laps the foot of the walls behind the front; finale: each building fills base -> roof
//       with the band of its nearest road point (planner data, per vertex).
//   - pin(): a glossy map pin drops, bounces and sends pulse rings.
//   - caption(): one overlay plate, bottom centre; labels roll like a counter wheel (old out, new in, never overprint).
// Props never animate themselves: the scene calls update(t) from renderAt.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { clamp, smoothstep, ease } from "../../kit/time.js";
import { screenCanvas } from "../../kit/overlay.js";
import { uploadTexture } from "../../kit/textures.js";
import * as reach from "./reach-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

/** piecewise-linear lookup in [[x, y], ...] */
export function pwl(knots, x) {
  if (x <= knots[0][0]) return knots[0][1];
  for (let i = 1; i < knots.length; i++) {
    const [x0, y0] = knots[i - 1], [x1, y1] = knots[i];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return knots[knots.length - 1][1];
}

/**
 * prismGeometry(polys, y0, y1, { top = true, sides = true, attrs: (polyIndex) => ({ name: value }) , wallFilter })
 *   -> BufferGeometry: each polygon [[x, z], ...] (any simple polygon; the top is triangulated) extruded from y0 to y1
 *   (y1 may be a function of the polygon index). Non-indexed, flat normals; extra per-polygon float attributes.
 */
export function prismGeometry(polys, y0, y1, o = {}) {
  const pos = [], nor = [], extra = {};
  const names = o.attrs ? Object.keys(o.attrs(0)) : [];
  for (const n of names) extra[n] = [];
  const push = (x, y, z, nx, ny, nz, A) => {
    pos.push(x, y, z); nor.push(nx, ny, nz);
    for (const n of names) extra[n].push(A[n]);
  };
  polys.forEach((p, pi) => {
    const A = o.attrs ? o.attrs(pi) : {};
    const top = typeof y1 === "function" ? y1(pi) : y1, bot = typeof y0 === "function" ? y0(pi) : y0;
    // orientation: counter-clockwise seen from above (+y) means clockwise in (x, z) since z points toward the viewer
    const area = reach.polyArea(p);
    const P = area > 0 ? p.slice().reverse() : p.slice(); // now area < 0 in x-z = CCW from above
    if (o.top !== false) {
      const tri = THREE.ShapeUtils.triangulateShape(P.map((q) => new THREE.Vector2(q[0], -q[1])), []);
      for (const [a, b, c] of tri) {
        // front face must look up (+y): ((b - a) x (c - a)).y = dz1 dx2 - dx1 dz2 > 0, else swap
        const dx1 = P[b][0] - P[a][0], dz1 = P[b][1] - P[a][1], dx2 = P[c][0] - P[a][0], dz2 = P[c][1] - P[a][1];
        const order = dz1 * dx2 - dx1 * dz2 > 0 ? [a, b, c] : [a, c, b];
        for (const k of order) push(P[k][0], top, P[k][1], 0, 1, 0, A);
      }
    }
    if (o.sides !== false) {
      for (let k = 0; k < P.length; k++) {
        if (o.wallFilter && !o.wallFilter(pi, k, P[k], P[(k + 1) % P.length])) continue;
        const a = P[k], b = P[(k + 1) % P.length];
        const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1;
        // outward normal for a polygon that is CCW seen from above (= clockwise in x-z): (-dz, dx)
        const nx = -dz / L, nz = dx / L;
        push(a[0], bot, a[1], nx, 0, nz, A); push(b[0], bot, b[1], nx, 0, nz, A); push(b[0], top, b[1], nx, 0, nz, A);
        push(a[0], bot, a[1], nx, 0, nz, A); push(b[0], top, b[1], nx, 0, nz, A); push(a[0], top, a[1], nx, 0, nz, A);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  for (const n of names) g.setAttribute(n, new THREE.Float32BufferAttribute(extra[n], 1));
  g.computeBoundingSphere();
  return g;
}

/**
 * createStyle(stage, opts?) -> style   opts: { post = true }
 */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, H = spec.heights, LQ = spec.liquid;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  stage.scene.background = new THREE.Color(P.bg);
  if (lights.key) lights.key.castShadow = true;

  // ---------------------------------------------------------------- the arrival field + shared shader uniforms
  const bandCols = P.bands.map((c) => new THREE.Color(c)); // linear (three converts hex sRGB -> linear working space)
  const U = {
    uField: { value: null },
    uBox: { value: new THREE.Vector4() },
    uTau: { value: -1 },
    uBands: { value: bandCols },
    uFrontW: { value: LQ.frontWidth },
    uFrontGlow: { value: LQ.frontGlow },
    uFrontWhite: { value: LQ.frontWhite },
    uSoft: { value: LQ.edgeSoft },
    uRoadMix: { value: LQ.roadMix }, uRoadEmit: { value: LQ.roadEmit },
    uLotMix: { value: LQ.lotMix }, uLotEmit: { value: LQ.lotEmit },
    uLap: { value: LQ.lapHeight }, uLapMix: { value: LQ.lapMix },
    uBodyMix: { value: LQ.bodyMix }, uBodyEmit: { value: LQ.bodyEmit },
    uRise: { value: [0, 0, 0, 0, 0] },
  };
  const FIELD_HEAD = /* glsl */ `
    uniform sampler2D uField; uniform vec4 uBox; uniform float uTau; uniform vec3 uBands[5];
    uniform float uFrontW; uniform float uFrontGlow; uniform float uFrontWhite; uniform float uSoft;
    uniform float uRoadMix; uniform float uRoadEmit; uniform float uLotMix; uniform float uLotEmit;
    uniform float uLap; uniform float uLapMix; uniform float uBodyMix; uniform float uBodyEmit; uniform float uRise[5];
    varying vec3 vWPos; varying vec3 vWNorm; varying float vBand; varying float vBaseY; varying float vH;
    vec3 bandAt(float a, float w) {
      vec3 c = uBands[0];
      c = mix(c, uBands[1], smoothstep(1.0 - w, 1.0 + w, a));
      c = mix(c, uBands[2], smoothstep(2.0 - w, 2.0 + w, a));
      c = mix(c, uBands[3], smoothstep(3.0 - w, 3.0 + w, a));
      c = mix(c, uBands[4], smoothstep(4.0 - w, 4.0 + w, a));
      return c;
    }
    vec3 bandOf(float k) {
      vec3 c = uBands[0];
      c = mix(c, uBands[1], step(0.5, k)); c = mix(c, uBands[2], step(1.5, k));
      c = mix(c, uBands[3], step(2.5, k)); c = mix(c, uBands[4], step(3.5, k));
      return c;
    }
    float riseOf(float k) {
      float r = uRise[0];
      r = mix(r, uRise[1], step(0.5, k)); r = mix(r, uRise[2], step(1.5, k));
      r = mix(r, uRise[3], step(2.5, k)); r = mix(r, uRise[4], step(3.5, k));
      return r;
    }`;
  /** mode: 0 road top (land, bridge deck) | 1 bank wall | 2 lot | 3 building */
  function fieldMaterial(base, mode, name) {
    const m = base.clone();
    m.name = name;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>
          attribute float aBand; attribute float aBaseY; attribute float aH;
          varying vec3 vWPos; varying vec3 vWNorm; varying float vBand; varying float vBaseY; varying float vH;`)
        .replace("#include <project_vertex>", `#include <project_vertex>
          vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vWNorm = normalize(mat3(modelMatrix) * objectNormal);
          vBand = ${mode === 3 ? "aBand" : "0.0"}; vBaseY = ${mode === 3 ? "aBaseY" : "0.0"}; vH = ${mode === 3 ? "aH" : "0.0"};`);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\n" + FIELD_HEAD)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          {
            vec2 fuv = (vWPos.xz - uBox.xy) * uBox.zw;
            float a = texture2D(uField, fuv).r;
            float fw = max(fwidth(a), 0.002);
            float wet = 1.0 - smoothstep(uTau - fw - uSoft * 0.5, uTau + fw, a);
            vec3 band = bandAt(a, fw);
            float age = uTau - a;
            float glow = wet * (1.0 - smoothstep(0.0, uFrontW, age));
            vec3 glowCol = mix(band, vec3(1.0), uFrontWhite);
            float up = step(0.5, vWNorm.y);
            #if ${mode} == 0
              diffuseColor.rgb = mix(diffuseColor.rgb, band, wet * uRoadMix * up);
              totalEmissiveRadiance += (band * uRoadEmit * wet + glowCol * glow * uFrontGlow) * up;
            #elif ${mode} == 1
              diffuseColor.rgb = mix(diffuseColor.rgb, band, wet * 0.9);
              totalEmissiveRadiance += band * uRoadEmit * wet * 0.8 + glowCol * glow * uFrontGlow * 0.5;
            #elif ${mode} == 2
              float k = mix(0.7, 1.0, up);
              diffuseColor.rgb = mix(diffuseColor.rgb, band, wet * uLotMix * k);
              totalEmissiveRadiance += band * uLotEmit * wet * k + glowCol * glow * uFrontGlow * 0.25;
            #else
              float hgt = max(0.0, vWPos.y - vBaseY);
              float lap = wet * exp(-hgt / uLap) * uLapMix * (1.0 - up);
              diffuseColor.rgb = mix(diffuseColor.rgb, band, lap);
              totalEmissiveRadiance += band * lap * 0.3;
              vec3 own = bandOf(vBand);
              float fillH = riseOf(vBand) * (vH + 0.004);
              float fill = 1.0 - smoothstep(fillH - 0.006, fillH + 0.002, hgt);
              fill *= step(0.0005, riseOf(vBand));
              diffuseColor.rgb = mix(diffuseColor.rgb, own, fill * uBodyMix);
              totalEmissiveRadiance += own * fill * uBodyEmit;
            #endif
          }`);
    };
    m.customProgramCacheKey = () => "iso-field-" + mode;
    return m;
  }
  const roadMat = fieldMaterial(new THREE.MeshStandardMaterial({ color: P.land, roughness: 0.55, metalness: 0 }), 0, "road");
  const bankMat = fieldMaterial(new THREE.MeshStandardMaterial({ color: P.land, roughness: 0.6, metalness: 0 }), 1, "bankWall");
  const lotMat = fieldMaterial(new THREE.MeshStandardMaterial({ color: P.lot, roughness: 0.85, metalness: 0 }), 2, "lot");
  const bldMat = fieldMaterial(new THREE.MeshStandardMaterial({ color: P.building, roughness: 0.8, metalness: 0 }), 3, "building");

  // ---------------------------------------------------------------- the town model
  /** town(plan) -> { group, field, update(t, tau) } */
  function town(plan) {
    const G = new THREE.Group(); G.name = "town";
    const B = plan.P.base, R = plan.river;
    const W = B.x1 - B.x0, D = B.z1 - B.z0;

    // arrival field -> half-float texture (bands), row 0 = z0
    const F = reach.fieldGrid(plan, spec.field);
    const half = new Uint16Array(F.data.length);
    for (let k = 0; k < F.data.length; k++) half[k] = THREE.DataUtils.toHalfFloat(Math.min(F.data[k], 60000));
    const tex = new THREE.DataTexture(half, F.w, F.h, THREE.RedFormat, THREE.HalfFloatType);
    tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    U.uField.value = tex;
    U.uBox.value.set(B.x0, B.z0, 1 / W, 1 / D);
    uploadTexture(stage, tex);

    // table + plinth (top face = river bed)
    const table = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), materials.table);
    table.rotation.x = -Math.PI / 2; table.position.y = H.table; table.receiveShadow = true; table.name = "table";
    G.add(table);
    const ph = -H.table;
    const plinthGeo = new THREE.BoxGeometry(W, ph, D);
    const plinth = new THREE.Mesh(plinthGeo, [materials.plinth, materials.plinth, materials.riverBed, materials.plinth, materials.plinth, materials.plinth]);
    plinth.position.set((B.x0 + B.x1) / 2, H.table / 2, (B.z0 + B.z1) / 2);
    plinth.castShadow = true; plinth.receiveShadow = true; plinth.name = "plinth";
    G.add(plinth);
    const band = new THREE.Mesh(new THREE.BoxGeometry(W + 0.012, 0.05, D + 0.012), materials.plinthBand);
    band.position.set(plinth.position.x, H.table + 0.025, plinth.position.z); band.name = "plinthBand";
    G.add(band);

    // river outline from the dense centreline, clipped to the base z range
    const left = [], right = [];
    const zs = [];
    for (let z = B.z0; z <= B.z1 + 1e-9; z += 0.06) zs.push(Math.min(B.z1, z));
    if (zs[zs.length - 1] < B.z1) zs.push(B.z1);
    for (const z of zs) { const x = R.xAt(z); left.push([x - R.halfWidth, z]); right.push([x + R.halfWidth, z]); }
    const waterPoly = [...left, ...right.slice().reverse()];
    const waterGeo = prismGeometry([waterPoly], 0, H.water, { sides: false });
    const water = new THREE.Mesh(waterGeo, materials.water);
    water.name = "water"; water.receiveShadow = true;
    G.add(water);

    // the land: west bank and east bank polygons; top = road surface, river walls = bank material, outer walls = plinth
    const westPoly = [[B.x0, B.z0], ...left, [B.x0, B.z1]]; // down the west bank (z ascending)
    const eastPoly = [...right.slice().reverse(), [B.x1, B.z0], [B.x1, B.z1]]; // up the east bank, then the east edge
    const landPolys = [westPoly, eastPoly];
    const isRiverEdge = (a, b) => Math.abs(a[0] - R.xAt(a[1])) < R.halfWidth + 1e-6 && Math.abs(b[0] - R.xAt(b[1])) < R.halfWidth + 1e-6 && !(a[1] === b[1]);
    const landTop = new THREE.Mesh(prismGeometry(landPolys, 0, H.land, { sides: false }), roadMat);
    landTop.name = "landTop"; landTop.receiveShadow = true;
    const landBank = new THREE.Mesh(prismGeometry(landPolys, 0, H.land, { top: false, wallFilter: (pi, k, a, b) => isRiverEdge(a, b) }), bankMat);
    landBank.name = "bankWalls"; landBank.receiveShadow = true; landBank.castShadow = true;
    const landOuter = new THREE.Mesh(prismGeometry(landPolys, 0, H.land, { top: false, wallFilter: (pi, k, a, b) => !isRiverEdge(a, b) }), materials.plinth);
    landOuter.name = "landOuter"; landOuter.receiveShadow = true;
    G.add(landTop, landBank, landOuter);

    // lots (kerbed plates) and buildings
    const lots = new THREE.Mesh(prismGeometry(plan.lots.map((l) => l.poly), H.land - 0.004, H.lot), lotMat);
    lots.name = "lots"; lots.castShadow = true; lots.receiveShadow = true;
    G.add(lots);
    const bl = plan.buildings;
    const bGeo = prismGeometry(bl.map((b) => b.poly), H.lot - 0.004, (i) => H.lot + bl[i].h, {
      attrs: (i) => ({ aBand: bl[i].band, aBaseY: H.lot, aH: bl[i].h }),
    });
    const buildings = new THREE.Mesh(bGeo, bldMat);
    buildings.name = "buildings"; buildings.castShadow = true; buildings.receiveShadow = true;
    G.add(buildings);

    // bridge: deck (road surface on top), parapets, piers
    const nW = plan.nodes[plan.bridgeW], nE = plan.nodes[plan.bridgeE];
    const bx = nE.x - nW.x, bz = nE.z - nW.z, bl2 = Math.hypot(bx, bz), ang = Math.atan2(-bz, bx);
    const zb = (nW.z + nE.z) / 2, xr = R.xAt(zb);
    const span = (R.halfWidth + 0.16) * 2 / Math.max(0.3, Math.abs(bx / bl2));
    const bw = plan.P.road.bridge + 0.1;
    const bridge = new THREE.Group(); bridge.name = "bridge";
    const cx = xr, cz = nW.z + (bz * (xr - nW.x)) / bx;
    bridge.position.set(cx, 0, cz); bridge.rotation.y = ang;
    const deckGeo = new THREE.BoxGeometry(span, 0.05, bw);
    const deckSide = new THREE.Mesh(deckGeo, materials.bridge);
    deckSide.position.y = H.deck - 0.025 - 0.0015; deckSide.castShadow = true; deckSide.receiveShadow = true; deckSide.name = "deckBody";
    bridge.add(deckSide);
    const deckTopGeo = new THREE.PlaneGeometry(span + 0.004, plan.P.road.bridge + 0.02);
    deckTopGeo.rotateX(-Math.PI / 2);
    const deckTop = new THREE.Mesh(deckTopGeo, roadMat);
    deckTop.position.y = H.deck; deckTop.receiveShadow = true; deckTop.name = "deckTop";
    bridge.add(deckTop);
    for (const s of [-1, 1]) {
      const par = new THREE.Mesh(new THREE.BoxGeometry(span, 0.035, 0.03), materials.bridge);
      par.position.set(0, H.deck + 0.0175, s * (bw / 2 - 0.015)); par.castShadow = true; par.receiveShadow = true;
      bridge.add(par);
    }
    for (const s of [-0.28, 0.28]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.08, H.deck - 0.016, bw * 0.8), materials.bridge);
      pier.position.set(s * span, (H.deck - 0.016) / 2, 0); pier.castShadow = true;
      bridge.add(pier);
    }
    G.add(bridge);

    // white model trees on the promenades
    const tr = plan.trees;
    const tGeo = new THREE.SphereGeometry(1, 18, 12);
    const trees = new THREE.InstancedMesh(tGeo, materials.tree, tr.length);
    const m4 = new THREE.Matrix4();
    tr.forEach((q, i) => { m4.makeScale(q.r, q.r * 1.08, q.r).setPosition(q.x, H.land + q.r * 1.02, q.z); trees.setMatrixAt(i, m4); });
    trees.instanceMatrix.needsUpdate = true;
    trees.castShadow = true; trees.receiveShadow = true; trees.name = "trees";
    G.add(trees);

    stage.scene.add(G);
    return {
      group: G, field: F, tex, water, buildings, lots, bridge,
      /** update(t, tau (time units), rise[5] 0..1 per band) */
      update(t, tau, rise) {
        U.uTau.value = tau / plan.bandW;
        for (let k = 0; k < 5; k++) U.uRise.value[k] = rise[k];
      },
    };
  }

  // ---------------------------------------------------------------- the pin
  function pinGeometry(Hh, Rr) {
    const c = Hh - Rr, g = Math.acos(Rr / c);
    const pts = [new THREE.Vector2(0.0001, 0)];
    const n = 28;
    for (let k = 0; k <= n; k++) {
      const psi = -(Math.PI / 2 - g) + ((Math.PI / 2 + (Math.PI / 2 - g)) * k) / n;
      pts.push(new THREE.Vector2(Math.max(0.0001, Rr * Math.cos(psi)), c + Rr * Math.sin(psi)));
    }
    const geo = new THREE.LatheGeometry(pts, 40);
    geo.computeVertexNormals();
    return geo;
  }
  /** pin(plan) -> { group, update(t) } */
  function pin(plan) {
    const Q = spec.pin;
    const G = new THREE.Group(); G.name = "pin";
    const body = new THREE.Mesh(pinGeometry(Q.height, Q.head), materials.pin);
    body.castShadow = true; body.name = "pinBody";
    // the white dot faces the camera side (south, up): a small sphere just proud of the head
    const dot = new THREE.Mesh(new THREE.SphereGeometry(Q.head * 0.4, 24, 16), materials.pinDot);
    const hc = Q.height - Q.head, dd = Q.head - Q.head * 0.22;
    dot.position.set(0, hc + dd * 0.55, dd * 0.835); dot.name = "pinDot";
    // the pin draws in the transparent pass AFTER the pulse rings (which ignore depth), so a ring never crosses it
    for (const mm of [body, dot]) { mm.material = mm.material.clone(); mm.material.transparent = true; mm.material.opacity = 1; mm.renderOrder = 6; }
    const holder = new THREE.Group();
    holder.add(body, dot);
    G.add(holder);
    const base = [plan.pin.x, H.land, plan.pin.z];
    G.position.set(base[0], base[1], base[2]);
    // pulse rings
    const rings = Q.pulses.map((_, i) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 64), new THREE.MeshBasicMaterial({ color: P.pin, transparent: true, opacity: 0, depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2; m.position.y = 0.004; m.renderOrder = 5; m.name = "pulse" + i;
      G.add(m);
      return m;
    });
    stage.scene.add(G);
    return {
      group: G,
      update(t) {
        const u = clamp((t - Q.dropAt) / (Q.landAt - Q.dropAt), 0, 1);
        const y = Q.dropFrom * (1 - ease.outBounce(u));
        holder.position.y = y;
        // a small squash right at each contact
        const sq = t >= Q.landAt ? 1 - 0.12 * Math.exp(-(t - Q.landAt) * 14) * Math.cos((t - Q.landAt) * 30) : 1;
        holder.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
        rings.forEach((m, i) => {
          const s = Q.pulses[i], v = (t - s) / Q.pulseDur;
          if (v <= 0 || v >= 1) { m.visible = false; return; }
          m.visible = true;
          const r = 0.12 + (Q.ringMax - 0.12) * ease.outCubic(v);
          m.scale.set(r, r, r);
          m.material.opacity = 0.9 * (1 - v) * (1 - v);
        });
      },
    };
  }

  // ---------------------------------------------------------------- caption plate (overlay, bottom centre)
  /** caption() -> { plate, texts, show(labels, t, { roll, lead }) } — labels: [{ text, on }] in order */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const m = 14, Wc = Q.w + 2 * m, Hc = Q.h + 2 * m;
    const iconX = m + 64;
    const plate = screenCanvas(stage, Wc, Hc, (x) => {
      x.save();
      x.shadowColor = "rgba(20, 24, 40, 0.32)"; x.shadowBlur = 14; x.shadowOffsetY = 4;
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(m, m, Q.w, Q.h, Q.radius); x.fill();
      x.restore();
      x.strokeStyle = Q.edge; x.lineWidth = 2.5; x.beginPath(); x.roundRect(m + 6, m + 6, Q.w - 12, Q.h - 12, Q.radius - 6); x.stroke();
      // icon: five nested band arcs around a pin dot
      const cy = m + Q.h / 2 + 10;
      for (let k = 4; k >= 0; k--) {
        x.fillStyle = P.bands[k];
        x.beginPath(); x.arc(iconX, cy, 10 + k * 6.5, Math.PI, 2 * Math.PI); x.closePath(); x.fill();
      }
      x.fillStyle = "#ffffff"; x.beginPath(); x.arc(iconX, cy - 2, 6, 0, Math.PI * 2); x.fill();
    }, { upload: true, willReadFrequently: true });
    plate.userData.place(Q.x - m, Q.y - m);
    plate.userData.set({ v: 1 });
    plate.userData.opacity(1);
    plate.renderOrder = 10;
    const textX = (iconX + 50 + Wc - m - 30) / 2;
    const rollH = Math.round(Q.h * 0.72);
    const texts = [0, 1].map(() => {
      const c = screenCanvas(stage, Wc, Hc, (x, Wd, Hd, st) => {
        if (!st.text) return;
        x.save();
        x.beginPath(); x.roundRect(m + 8, m + 8, Q.w - 16, Q.h - 16, Q.radius - 8); x.clip();
        x.font = `${Q.weight} ${Q.cap}px ${Q.font}`;
        x.fillStyle = Q.text; x.textAlign = "center"; x.textBaseline = "middle";
        x.fillText(st.text, textX, m + Q.h / 2 + 2 + (st.dy ?? 0));
        x.restore();
      }, { upload: true, willReadFrequently: true });
      c.renderOrder = 11;
      c.userData.place(Q.x - m, Q.y - m);
      return c;
    });
    /**
     * show(labels, t, { roll = .26, lead = .04 }): label i holds until the roll to label i+1, which runs over
     * [on - lead - roll, on - lead]: the old line rolls up out of the plate's window while the new one rolls up into it
     * (clipped, never overprinting). Always exactly one label; returns the index of the arriving/shown label.
     */
    function show(labels, t, o2 = {}) {
      const roll = o2.roll ?? 0.26, lead = o2.lead ?? 0.04;
      let i = 0;
      for (let k = 1; k < labels.length; k++) if (t >= labels[k].on - lead - roll) i = k;
      const u = i === 0 ? 1 : smoothstep(labels[i].on - lead - roll, labels[i].on - lead, t);
      const cur = texts[i % 2], prev = texts[(i + 1) % 2];
      if (u >= 1) {
        cur.userData.set({ text: labels[i].text, dy: 0 }); cur.userData.opacity(1);
        prev.userData.set({ text: "" }); prev.userData.opacity(0);
      } else {
        const qz = (v) => Math.round(v * 2) / 2;
        prev.userData.set({ text: labels[i - 1].text, dy: qz(-u * rollH) }); prev.userData.opacity(1);
        cur.userData.set({ text: labels[i].text, dy: qz((1 - u) * rollH) }); cur.userData.opacity(1);
      }
      return i;
    }
    return { plate, texts, show };
  }

  const props = { town, pin, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    helpers: { pwl, prismGeometry, fieldMaterial }, plan: reach, motion: reach,
  };
}
