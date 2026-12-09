// styles/sat-nav/style.js — "Sat-Nav": a bright 3D toy city, a glowing route ribbon, a white arrowhead puck, hovering
// turn arrows and a goal flag. The look lives in spec.js; WHERE everything is and WHEN it happens lives in
// route-plan.js (a THREE-free planner shared with the SCORE). This file turns the plan into pictures:
//   * the city: street planes, pavement and park slabs, ~650 instanced buildings (walls with ribbon windows drawn in
//     the shader, pastel roof caps), instanced trees, the river channel with embankments, bridges with railings;
//   * route ribbons: one strip mesh per route, drawn by a shader from arc length (rounded head, white rim, soft halo,
//     grey state, dashed ghost after a retract, bright pulse at a snapping head);
//   * the puck, the turn arrows, the flag with its ring, and an overlay caption.
// Props never animate themselves: the scene calls nav.update(t).
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { blobTexture, noiseTexture } from "../../kit/textures.js";
import { clamp, lerp, ease } from "../../kit/time.js";
import * as plan from "./route-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const col = (h) => new THREE.Color(h);

const RIBBON_VS = /* glsl */ `
attribute float aS;
attribute float aV;
uniform float uHalo;
varying float vS;
varying float vX;
#include <common>
#include <fog_pars_vertex>
void main() {
  vS = aS;
  vX = aV * uHalo;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const RIBBON_FS = /* glsl */ `
uniform float uHead, uSolid, uGreyFrom, uGrey, uGhost, uCore, uHalo, uRim, uHaloA, uCentre, uGlow, uPulse, uPulseAmt;
uniform float uDash, uDuty, uGhostCore, uGhostA, uOpacity;
uniform vec3 cRoute, cLight, cRim, cHalo, cGrey, cGreyRim, cGhost;
varying float vS;
varying float vX;
#include <common>
#include <fog_pars_fragment>
void main() {
  // every pixel runs the same code (derivatives outside any branch)
  float aaS = fwidth(vS) + 1e-4;
  float aaX = fwidth(vX) + 1e-4;
  float aa = max(aaS, aaX) * 0.75;
  float E = min(uHead, uSolid);                   // end of the solid line
  float on = step(0.0, E);
  float ds = max(vS - (E - uCore), 0.0);
  float d = length(vec2(ds, vX)) - uCore;         // capsule distance: < 0 inside the core, round cap at the end
  float core = (1.0 - smoothstep(-aa, aa, d)) * on;
  float hk = clamp(d / max(uHalo - uCore, 1e-3), 0.0, 1.0);
  float halo = (1.0 - hk) * (1.0 - hk) * uHaloA * on * step(0.0, d);
  float rim = smoothstep(-uRim - aa, -uRim + aa, d) * core;
  float centre = 1.0 - smoothstep(uCentre * uCore - aa, uCentre * uCore + aa, abs(vX));
  float near = exp(-max(E - vS, 0.0) / 9.0) * uPulse;
  vec3 blue = mix(cRoute, cLight, 0.5 * centre) * uGlow + cLight * near * uPulseAmt;
  float g = uGrey * smoothstep(uGreyFrom - 1.5, uGreyFrom + 1.5, vS);
  vec3 coreCol = mix(mix(blue, cGrey, g), mix(cRim, cGreyRim, g), rim);
  float haloA = halo * (1.0 - g) * (1.0 + 0.8 * near);
  vec3 outC = mix(cHalo, coreCol, core);
  float outA = max(core, haloA);
  // the ghost: a thin dashed grey line where the solid line has retracted
  float ghostOn = smoothstep(E - aaS, E + aaS, vS) * (1.0 - smoothstep(uHead - aaS, uHead + aaS, vS)) * uGhost;
  float ph = fract(vS / uDash);
  float daa = aaS / uDash + 0.004;
  float dash = smoothstep(0.0, daa, ph) * (1.0 - smoothstep(uDuty - daa, uDuty, ph));
  float gA = (1.0 - smoothstep(-aaX, aaX, abs(vX) - uGhostCore)) * dash * ghostOn * uGhostA;
  outC = mix(outC, cGhost, gA * (1.0 - core));
  outA = max(outA, gA);
  gl_FragColor = vec4(outC, outA * uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

/**
 * createStyle(stage, opts?) -> style
 */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const P = spec.palette;
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const C = spec.city;

  // ---------------------------------------------------------------- city
  function windowsOn(mat) {
    const Wn = C.windows;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uWin = { value: col(P.window) };
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vSatW;\nvarying vec3 vSatN;\nvarying float vSatTop;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          vec4 satW = vec4(transformed, 1.0);
          vSatTop = 0.5;
          #ifdef USE_INSTANCING
            satW = instanceMatrix * satW;
            vSatTop = (instanceMatrix * vec4(0.0, 0.5, 0.0, 1.0)).y;
          #endif
          vSatW = (modelMatrix * satW).xyz;
          vSatN = abs(objectNormal);`);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform vec3 uWin;\nvarying vec3 vSatW;\nvarying vec3 vSatN;\nvarying float vSatTop;")
        .replace("#include <color_fragment>", `#include <color_fragment>
          {
            float yy = vSatW.y - ${C.slab.toFixed(3)};
            float f = yy / ${Wn.storey.toFixed(3)};
            float aa = fwidth(f) + 1e-4;
            float fr = fract(f);
            float band = smoothstep(${Wn.band[0].toFixed(3)} - aa, ${Wn.band[0].toFixed(3)} + aa, fr) * (1.0 - smoothstep(${Wn.band[1].toFixed(3)} - aa, ${Wn.band[1].toFixed(3)} + aa, fr));
            float along = mix(vSatW.x, vSatW.z, step(vSatN.z, vSatN.x)) / 2.7;
            float aa2 = fwidth(along) + 1e-4;
            float fa = fract(along);
            float mull = smoothstep(0.12 - aa2, 0.12 + aa2, fa) * (1.0 - smoothstep(0.88 - aa2, 0.88 + aa2, fa));
            float wall = 1.0 - step(0.5, vSatN.y);
            float inside = step(${Wn.from.toFixed(3)}, yy) * step(vSatW.y, vSatTop - 0.7);
            diffuseColor.rgb = mix(diffuseColor.rgb, uWin, band * mull * wall * inside * ${Wn.mix.toFixed(3)});
          }`);
    };
    mat.customProgramCacheKey = () => "sat-nav-windows";
    return mat;
  }

  function instanced(geo, mat, list, place, colorOf, { cast = true, receive = true } = {}) {
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    const o = new THREE.Object3D(), c = new THREE.Color();
    list.forEach((it, k) => {
      place(o, it);
      o.updateMatrix();
      m.setMatrixAt(k, o.matrix);
      if (colorOf) m.setColorAt(k, c.set(colorOf(it)));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.castShadow = cast; m.receiveShadow = receive;
    m.computeBoundingSphere();
    m.frustumCulled = false;
    return m;
  }

  function box(x0, x1, y0, y1, z0, z1, mat, { cast = false, receive = true } = {}) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.castShadow = cast; m.receiveShadow = receive;
    return m;
  }

  /** city(pl) -> Group: streets, slabs, buildings, roofs, parks, trees, river, bridges */
  function city(pl) {
    const g = new THREE.Group(); g.name = "city";
    const B = pl.bounds, pad = C.groundPad, rz = pl.riverZ, wz = pl.water;
    // streets: two big planes either side of the river band
    const plane = (x0, x1, z0, z1, mat) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat);
      m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
      m.receiveShadow = true; return m;
    };
    g.add(plane(B.xMin - pad, B.xMax + pad, rz.south, B.zMax + pad, materials.street));
    g.add(plane(B.xMin - pad, B.xMax + pad, B.zMin - pad, rz.north, materials.street));
    // river: water, promenades (pavement on top, embankment wall on the water side), bridges
    const water = materials.water.clone();
    water.color.set("#ffffff"); // the map carries the colour
    water.map = noiseTexture({ size: 256, scale: 6, octaves: 3, seed: 1741, colorA: P.water, colorB: P.waterDeep, contrast: 0.55, repeat: [18, 1] });
    const wm = plane(B.xMin - pad, B.xMax + pad, wz.z0 - 2, wz.z1 + 2, water);
    wm.position.y = C.waterY;
    g.add(wm);
    const promMats = [materials.bank, materials.bank, materials.pavement, materials.bank, materials.bank, materials.bank];
    const cuts = [B.xMin - pad, ...pl.bridges.flatMap((b) => [b.x - b.w / 2, b.x + b.w / 2]), B.xMax + pad];
    for (let k = 0; k < cuts.length; k += 2) {
      g.add(box(cuts[k], cuts[k + 1], C.waterY - 0.5, C.slab, rz.north, wz.z0, promMats));
      g.add(box(cuts[k], cuts[k + 1], C.waterY - 0.5, C.slab, wz.z1, rz.south, promMats));
    }
    for (const b of pl.bridges) {
      g.add(box(b.x - b.w / 2, b.x + b.w / 2, -C.deck, 0, b.z0, b.z1, materials.deck, { cast: true }));
      for (const sx of [-1, 1]) {
        g.add(box(b.x + sx * (b.w / 2 - 0.25) - 0.25, b.x + sx * (b.w / 2 - 0.25) + 0.25, 0, C.rail, b.z0 + 0.5, b.z1 - 0.5, materials.rail, { cast: true }));
      }
      for (const pz of [wz.z0 + (wz.z1 - wz.z0) * 0.33, wz.z0 + (wz.z1 - wz.z0) * 0.67]) {
        g.add(box(b.x - b.w / 2 + 1.2, b.x + b.w / 2 - 1.2, C.waterY - 0.6, -C.deck, pz - 1.4, pz + 1.4, materials.bank));
      }
    }
    // block slabs: pavement for built blocks, grass for parks (+ the grassed-over closed streets)
    const unit = new THREE.BoxGeometry(1, 1, 1);
    const built = pl.blocks.filter((b) => b.kind !== "park"), parks = pl.blocks.filter((b) => b.kind === "park");
    const slabAt = (h) => (o, b) => { o.position.set((b.x0 + b.x1) / 2, h / 2, (b.z0 + b.z1) / 2); o.scale.set(b.x1 - b.x0, h, b.z1 - b.z0); };
    g.add(instanced(unit, materials.pavement, built, slabAt(C.slab), null, { cast: false }));
    g.add(instanced(unit, materials.grass, [...parks, ...pl.parkLinks], slabAt(C.slab + 0.05), null, { cast: false }));
    // buildings + pastel roof caps
    const wallMat = windowsOn(materials.wall.clone());
    g.add(instanced(unit, wallMat, pl.buildings, (o, b) => {
      o.position.set(b.x, C.slab + b.h / 2, b.z); o.scale.set(b.w, b.h, b.d);
    }, (b) => P.wall[b.wall]));
    g.add(instanced(unit, materials.roof, pl.buildings, (o, b) => {
      o.position.set(b.x, C.slab + b.h + C.roofCap / 2 - 0.05, b.z); o.scale.set(b.w + 0.5, C.roofCap, b.d + 0.5);
    }, (b) => P.roof[b.roof]));
    // trees
    const crown = new THREE.IcosahedronGeometry(1, 1);
    const trunk = new THREE.CylinderGeometry(0.3, 0.42, 1, 6);
    const baseY = (tr) => (tr.prom ? C.slab : C.slab + 0.05);
    g.add(instanced(crown, materials.tree, pl.trees, (o, tr) => {
      o.position.set(tr.x, baseY(tr) + 1.6 + tr.r * 0.82, tr.z); o.scale.set(tr.r, tr.r * 0.9, tr.r); o.rotation.set(0, tr.x * 0.37, 0);
    }, (tr) => P.tree[tr.tone]));
    g.add(instanced(trunk, materials.trunk, pl.trees, (o, tr) => {
      o.position.set(tr.x, baseY(tr) + 1.0, tr.z); o.scale.set(1, 2.0, 1);
    }, null, { cast: false }));
    return g;
  }

  // ---------------------------------------------------------------- route ribbon
  /** ribbon(route, o) -> Mesh; userData.set({ head, solid, greyFrom, grey, ghost, pulse }) */
  function ribbon(route, o = {}) {
    const Rb = { ...spec.ribbon, ...o };
    const pts = route.pts, cum = route.cum, n = pts.length;
    const pos = [], aS = [], aV = [], idx = [];
    for (let k = 0; k < n; k++) {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)];
      let tx = b[0] - a[0], tz = b[2] - a[2];
      const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      const nx = -tz, nz = tx; // left normal
      for (const sgn of [-1, 1]) {
        pos.push(pts[k][0] + nx * sgn * Rb.halo, Rb.y, pts[k][2] + nz * sgn * Rb.halo);
        aS.push(cum[k]); aV.push(sgn);
      }
      if (k < n - 1) { const q = 2 * k; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } // faces up (+y)
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("aS", new THREE.Float32BufferAttribute(aS, 1));
    geo.setAttribute("aV", new THREE.Float32BufferAttribute(aV, 1));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    const U = {
      uHead: { value: -1 }, uSolid: { value: 1e6 }, uGreyFrom: { value: 1e6 }, uGrey: { value: 0 }, uGhost: { value: 0 },
      uCore: { value: Rb.core }, uHalo: { value: Rb.halo }, uRim: { value: Rb.rim }, uHaloA: { value: Rb.haloAlpha },
      uCentre: { value: Rb.centre }, uGlow: { value: Rb.glow }, uPulse: { value: 0 }, uPulseAmt: { value: Rb.pulse },
      uDash: { value: Rb.ghost.dash }, uDuty: { value: Rb.ghost.duty }, uGhostCore: { value: Rb.ghost.core }, uGhostA: { value: Rb.ghost.alpha },
      uOpacity: { value: 1 },
      cRoute: { value: col(P.route) }, cLight: { value: col(P.routeLight) }, cRim: { value: col(P.routeRim) }, cHalo: { value: col(P.halo) },
      cGrey: { value: col(P.grey) }, cGreyRim: { value: col(P.greyRim) }, cGhost: { value: col(P.ghost) },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, U]),
      vertexShader: RIBBON_VS, fragmentShader: RIBBON_FS,
      transparent: true, depthWrite: false, fog: true,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    });
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = 2; m.frustumCulled = false;
    m.userData.set = (st) => {
      const u = mat.uniforms;
      for (const [k, v] of Object.entries(st)) {
        const name = "u" + k[0].toUpperCase() + k.slice(1);
        if (u[name]) u[name].value = v;
      }
      m.visible = (st.head ?? u.uHead.value) > 0;
    };
    return m;
  }

  // ---------------------------------------------------------------- the puck (white arrowhead, blue sides, glow)
  function puck() {
    const Q = spec.puck;
    const sh = new THREE.Shape();
    sh.moveTo(0, Q.len * 0.55);
    sh.lineTo(Q.wid / 2, -Q.len * 0.45);
    sh.lineTo(0, -Q.len * 0.45 + Q.notch);
    sh.lineTo(-Q.wid / 2, -Q.len * 0.45);
    sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: Q.thick, bevelEnabled: true, bevelThickness: Q.bevel, bevelSize: Q.bevel, bevelSegments: 3, curveSegments: 4 });
    geo.rotateX(-Math.PI / 2); // shape +Y -> world -Z (north), extrusion -> +Y
    const body = new THREE.Mesh(geo, [materials.puckTop, materials.puckSide]);
    body.position.y = Q.y + Q.bevel;
    body.castShadow = true; body.receiveShadow = false;
    const glowTex = blobTexture({ size: 128 });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2 * Q.glowR, 2 * Q.glowR),
      new THREE.MeshBasicMaterial({ map: glowTex, color: col(P.halo), transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = spec.ribbon.y + 0.04; glow.renderOrder = 3;
    // the recompute ring: a thin blue ring that expands from the puck when the new route is found
    const ringMat = new THREE.MeshBasicMaterial({ color: col(P.route), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 72), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = spec.ribbon.y + 0.06; ring.renderOrder = 3;
    const g = new THREE.Group(); g.name = "puck";
    g.add(glow, body, ring);
    const blue = col(P.halo), amber = col(P.amber);
    /** set(x, z, hx, hz, off, ringU): off = 0..1 off-route (glow turns amber), ringU = recompute ring progress or -1 */
    g.userData.set = (x, z, hx, hz, off = 0, ringU = -1) => {
      g.position.set(x, 0, z); g.rotation.set(0, Math.atan2(-hx, -hz), 0);
      glow.material.color.copy(blue).lerp(amber, off);
      glow.material.opacity = 0.55 + 0.25 * off;
      if (ringU >= 0 && ringU <= 1) {
        ring.visible = true;
        ring.scale.setScalar(Q.glowR * 0.6 + (Q.ring - Q.glowR * 0.6) * ease.outCubic(ringU));
        ringMat.opacity = 0.85 * (1 - ringU) * Math.min(1, ringU * 8);
      } else ring.visible = false;
    };
    return g;
  }

  // ---------------------------------------------------------------- turn arrow (extruded "turn left" arrow)
  function chevron(turn = "L") {
    const Q = spec.chevron, s = Q.size / 10, m = turn === "R" ? -1 : 1;
    // outline in a 10 x 9 box: the stem rises on the right, bends, and the head points left (mirrored for a right turn)
    const pts = [[-5, 1.6], [-1.4, 4.8], [-1.4, 2.8], [2.2, 2.8], [4.4, 0.6], [4.4, -4.6], [1.8, -4.6], [1.8, 0.2], [-1.4, 0.2], [-1.4, -1.6]];
    const sh = new THREE.Shape();
    pts.forEach(([x, y], k) => (k ? sh.lineTo(m * x * s, y * s) : sh.moveTo(m * x * s, y * s)));
    sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: Q.depth, bevelEnabled: true, bevelThickness: Q.bevel, bevelSize: Q.bevel, bevelSegments: 2, curveSegments: 4 });
    geo.translate(0, 0, -Q.depth / 2);
    if (m < 0) { const ix = geo.index; if (ix) { for (let k = 0; k < ix.count; k += 3) { const a = ix.getX(k + 1); ix.setX(k + 1, ix.getX(k + 2)); ix.setX(k + 2, a); } } }
    const face = materials.chevronFace.clone(), side = materials.chevronSide.clone();
    const mesh = new THREE.Mesh(geo, [face, side]);
    mesh.castShadow = true;
    const g = new THREE.Group(); g.name = "chevron";
    g.add(mesh);
    const white = col(P.chevron), amber = col(P.amber), blue = col(P.chevronSide), tmp = new THREE.Color();
    g.userData.face = face;
    /** place(x, z, hx, hz): hover over (x, z), facing a vehicle approaching along (hx, hz) */
    g.userData.place = (x, z, hx, hz) => {
      g.position.set(x, Q.y, z);
      const X = new THREE.Vector3(-hz, 0, hx), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(-hx, 0, -hz);
      g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
    };
    g.userData.set = (st, bob) => {
      g.visible = st.visible;
      const sc = Math.max(1e-4, st.scale);
      mesh.scale.set(sc, sc, sc);
      mesh.position.y = bob;
      face.color.copy(tmp.copy(white).lerp(amber, st.amber));
      face.emissive.copy(tmp.copy(white).lerp(amber, st.amber));
      face.emissiveIntensity = lerp(spec.materials.chevronFace.emission.strength, 0.55, st.amber);
      side.color.copy(tmp.copy(blue).lerp(amber, st.amber * 0.85));
      side.emissive.copy(side.color);
    };
    return g;
  }

  // ---------------------------------------------------------------- goal flag + ground ring
  function flag() {
    const Q = spec.flag;
    const g = new THREE.Group(); g.name = "flag";
    const inner = new THREE.Group(); g.add(inner);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(Q.poleR, Q.poleR * 1.15, Q.pole, 12), materials.pole);
    pole.position.y = Q.pole / 2; pole.castShadow = true;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(Q.poleR * 2.2, 16, 12), materials.gold);
    ball.position.y = Q.pole + Q.poleR; ball.castShadow = true;
    const clothGeo = new THREE.PlaneGeometry(Q.w, Q.h, 18, 6);
    clothGeo.translate(Q.w / 2, 0, 0);
    const clothMat = materials.flag.clone();
    const uT = { value: 0 };
    clothMat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = uT;
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uT;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          float fk = transformed.x / ${Q.w.toFixed(2)};
          transformed.z += fk * (0.55 * sin(transformed.x * 0.9 - uT * 6.0) + 0.25 * sin(transformed.x * 1.7 + transformed.y * 0.6 - uT * 8.3));
          transformed.y -= fk * fk * 0.35;`);
    };
    clothMat.customProgramCacheKey = () => "sat-nav-flag";
    const cloth = new THREE.Mesh(clothGeo, clothMat);
    cloth.position.set(Q.poleR, Q.pole - Q.h / 2 - 0.2, 0); cloth.castShadow = true;
    inner.add(pole, ball, cloth);
    // ground marker: a white ring with a coral centre, and an expanding pulse ring
    const ringMat = new THREE.MeshBasicMaterial({ color: col("#ffffff"), polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(Q.ring * 0.62, Q.ring * 0.8, 48), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = spec.ribbon.y + 0.06; ring.renderOrder = 4;
    const dot = new THREE.Mesh(new THREE.CircleGeometry(Q.ring * 0.62, 48), new THREE.MeshBasicMaterial({ color: col(P.flag), polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
    dot.rotation.x = -Math.PI / 2; dot.position.y = spec.ribbon.y + 0.06; dot.renderOrder = 4;
    const pulseMat = new THREE.MeshBasicMaterial({ color: col(P.flag), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
    const pulse = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 64), pulseMat);
    pulse.rotation.x = -Math.PI / 2; pulse.position.y = spec.ribbon.y + 0.08; pulse.renderOrder = 5;
    g.add(ring, dot, pulse);
    g.userData.set = (st, t) => {
      uT.value = t;
      const sc = Math.max(1e-4, st.scale);
      inner.scale.set(sc, sc * (1 + 0.08 * st.bounce), sc);
      inner.rotation.z = 0.05 * st.bounce;
      ring.scale.setScalar(sc); dot.scale.setScalar(sc);
      inner.visible = ring.visible = dot.visible = st.scale > 1e-3;
      if (st.ring >= 0) {
        const r = Q.ring * (0.8 + 2.6 * ease.outCubic(st.ring));
        pulse.scale.setScalar(r);
        pulseMat.opacity = 0.75 * (1 - st.ring);
        pulse.visible = true;
      } else pulse.visible = false;
    };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: one plate; old line rolls up, new rolls in
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.maxW + 40, Hp = Q.h + 24;
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      x.font = `${Q.weight} ${Math.round(Q.cap * 1.38)}px ${Q.font}`;
      const pad = Math.round(Q.cap * 0.62), bar = 12;
      const wOf = (s) => (s ? Math.round(x.measureText(s).width) : 0);
      const e = st.u, wa = wOf(st.a), wb = wOf(st.b);
      const tw = Math.round(wb >= wa ? lerp(wa, wb, clamp(e * 3)) : lerp(wa, wb, clamp(e * 3 - 2)));
      const pw = Math.min(W - 14, bar + pad + tw + pad), ph = Q.h, ox = 4, oy = 4;
      x.fillStyle = Q.shadow; x.beginPath(); x.roundRect(ox + 3, oy + 6, pw, ph, 12); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 12); x.fill();
      x.fillStyle = Q.accent; x.beginPath(); x.roundRect(ox, oy, bar, ph, [12, 0, 0, 12]); x.fill();
      x.save();
      x.beginPath(); x.rect(ox + bar, oy + 3, pw - bar - 3, ph - 6); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const cy = oy + Math.round(ph / 2) + 2, tx = ox + bar + pad;
      if (st.a && e < 1) x.fillText(st.a, tx, cy - Math.round(e * ph));
      if (st.b) x.fillText(st.b, tx, cy + Math.round((1 - e) * ph));
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.x, Q.y);
    /** show(prev, text, u): u = 0 shows prev, 1 shows text; in between prev rolls up and out while text rolls in */
    mesh.userData.show = (a, b, u) => {
      const q = Math.round(clamp(u) * 48) / 48;
      mesh.userData.set(q >= 1 ? { a: "", b, u: 1 } : { a, b, u: +ease.outCubic(q).toFixed(4) });
      mesh.userData.opacity(1);
    };
    return mesh;
  }

  // ---------------------------------------------------------------- everything, from one plan
  /** satNav(pl) -> { group, city, ribbonA, ribbonB, puck, chevrons, flag, update(t) }  (adds itself to the scene) */
  function satNav(pl) {
    const group = new THREE.Group(); group.name = "sat-nav";
    const cityG = city(pl);
    const rA = ribbon(pl.A), rB = ribbon(pl.B);
    const pk = puck();
    const chevs = pl.chevrons.map((c) => { const ch = chevron(c.turn); ch.userData.place(c.x, c.z, c.hx, c.hz); return ch; });
    const fl = flag();
    fl.position.set(pl.goal[0], 0, pl.goal[1]);
    const sparkMat = new THREE.MeshBasicMaterial({ map: blobTexture({ size: 128, stops: [[0, 1], [0.25, 0.9], [0.6, 0.3], [1, 0]] }), color: col("#e6efff"), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
    const spark = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sparkMat);
    spark.rotation.x = -Math.PI / 2; spark.renderOrder = 6;
    group.add(cityG, rA, rB, pk, fl, spark, ...chevs);
    stage.scene.add(group);
    const sunL = lights.sun;
    if (sunL && sunL.shadow) { sunL.shadow.camera.updateProjectionMatrix(); }

    function update(t) {
      const a = pl.ribbonA(t);
      rA.userData.set({ head: a.head, solid: a.solid, greyFrom: a.greyFrom, grey: a.grey, ghost: a.ghost, pulse: 0 });
      const b = pl.ribbonB(t);
      rB.userData.set({ head: b.head, solid: 1e6, pulse: b.pulse });
      if (b.head > 0 && b.pulse > 0.01) {
        const hp = pl.B.at(Math.max(0, b.head - spec.ribbon.core * 0.6)).p;
        spark.visible = true;
        spark.position.set(hp[0], spec.ribbon.y + 0.1, hp[2]);
        spark.scale.setScalar(spec.puck.spark * (0.75 + 0.25 * b.pulse));
        sparkMat.opacity = b.pulse;
      } else spark.visible = false;
      const p = pl.puck(t);
      pk.userData.set(p.x, p.z, p.hx, p.hz, pl.offRoute(t), pl.reroute(t));
      pl.chevrons.forEach((c, k) => {
        const st = pl.chevronState(c, t);
        chevs[k].userData.set(st, spec.chevron.bob * Math.sin(((t - c.up) * Math.PI * 2) / 1.7));
      });
      fl.userData.set(pl.flag(t), t);
    }
    return { group, city: cityG, ribbonA: rA, ribbonB: rB, puck: pk, chevrons: chevs, flag: fl, update };
  }

  const props = { city, ribbon, puck, chevron, flag, caption, satNav };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan, motion: plan,
  };
}
