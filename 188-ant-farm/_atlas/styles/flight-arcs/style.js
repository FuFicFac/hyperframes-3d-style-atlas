// styles/flight-arcs/style.js — "Flight Arcs": a matte desk globe in bright studio light with great-circle routes lifting
// off it as glowing coral tubes. The look lives in spec.js; WHERE everything is lives in arcs-plan.js (THREE-free
// planner, shared with SCORE) and the coastlines in world-outline.js (hand-typed lat/lon table). This file turns a plan
// into pictures:
//   - globe(): sphere with an equirectangular canvas map (ocean, pale shelf, soft coast shadow, cream land, graticule)
//     and a height canvas used as displacement (land raised a hair) + bump (lit coast bevel); brass pole caps.
//   - arcs(plan): ONE merged tube mesh holding every route (attributes aU along the route, aRoute index, aCenter); the
//     shader reads per-route growth and plane position from uniform arrays: it discards past the growing tip, tapers the
//     tip to a point and brightens a glint around each plane. A patched depth material casts the same shape as shadow.
//   - planes(plan): ONE InstancedMesh of tiny white planes riding the arcs (closed-form plan.planeAt).
//   - studs(plan): brass studs (InstancedMesh) that pop in with their first route, and one pulse ring per city.
//   - flatLines(plan, pairs): dashed ink "straight on a flat map" (rhumb) lines, kit screenLines, depth-tested.
//   - lightRig(): key / rim / fill re-aimed from the camera each frame (the studio lamp stays put while we orbit).
//   - caption(): top-centre overlay plate; labels roll like a counter wheel (old out, new in, clipped: never overprint).
// Props never animate themselves: the scene calls update(t) from renderAt.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { clamp, smoothstep, ease } from "../../kit/time.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas } from "../../kit/canvas.js";
import { screenLines } from "../../kit/lines.js";
import * as arcsPlan from "./arcs-plan.js";
import { LAND, WATER } from "./world-outline.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const { toVec, arcPoint, arcSamples, planeAt, growAt, norm, sub, cross, dot, len } = arcsPlan;

/**
 * createStyle(stage, opts?) -> style   opts: { post = true }
 */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, G = spec.globe, A = spec.arc;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const R = G.radius;

  // ---------------------------------------------------------------- the globe
  /** equirectangular painters: polygons drawn three times (-W, 0, +W) so blurs wrap across the date line */
  function polyPath(x, polys, W, H, dx = 0) {
    const X = (lon) => ((lon + 180) / 360) * W + dx, Y = (lat) => ((90 - lat) / 180) * H;
    for (const pts of polys) {
      pts.forEach(([lo, la], i) => (i ? x.lineTo(X(lo), Y(la)) : x.moveTo(X(lo), Y(la))));
      x.closePath();
    }
  }
  const landPolys = LAND.map((l) => l.pts), waterPolys = WATER.map((w) => w.pts);
  function fillWrapped(x, polys, W, H) {
    x.beginPath();
    for (const dx of [-W, 0, W]) polyPath(x, polys, W, H, dx);
    x.fill("nonzero");
  }
  function paintMap() {
    const [W, H] = G.texture;
    const c = newCanvas(W, H), x = c.getContext("2d");
    x.fillStyle = P.ocean; x.fillRect(0, 0, W, H);
    // a slightly deeper tone toward the poles keeps the ocean from looking flat
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, P.oceanDeep); g.addColorStop(0.3, P.ocean); g.addColorStop(0.7, P.ocean); g.addColorStop(1, P.oceanDeep);
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // pale shelf, then the soft coast shadow (blurred land silhouettes)
    x.save(); x.filter = `blur(${G.shelfBlur}px)`; x.globalAlpha = G.shelfAlpha; x.fillStyle = P.shelf; fillWrapped(x, landPolys, W, H); x.restore();
    x.save(); x.filter = `blur(${G.shadowBlur}px)`; x.globalAlpha = G.shadowAlpha; x.fillStyle = P.coastShadow; fillWrapped(x, landPolys, W, H); x.restore();
    // land, its rim, and the inland seas cut back out
    x.fillStyle = P.land; fillWrapped(x, landPolys, W, H);
    x.save(); x.lineWidth = 5; x.strokeStyle = P.landEdge; x.lineJoin = "round";
    x.beginPath(); for (const dx of [-W, 0, W]) polyPath(x, landPolys, W, H, dx); x.stroke(); x.restore();
    x.save(); x.filter = `blur(${G.shadowBlur * 0.5}px)`; x.globalAlpha = 0.9; x.fillStyle = P.landEdge; fillWrapped(x, waterPolys, W, H); x.restore();
    x.fillStyle = P.ocean; fillWrapped(x, waterPolys, W, H);
    // graticule: meridians and parallels every `step` degrees (equator a little heavier); fainter over land
    const gr = G.grid, X = (lon) => ((lon + 180) / 360) * W, Y = (lat) => ((90 - lat) / 180) * H;
    x.save();
    x.strokeStyle = P.grid; x.globalAlpha = gr.alpha;
    for (let lon = -180; lon < 180; lon += gr.step) { x.lineWidth = gr.width; x.beginPath(); x.moveTo(X(lon), Y(84)); x.lineTo(X(lon), Y(-84)); x.stroke(); }
    for (let lat = -75; lat <= 75; lat += gr.step) { x.lineWidth = lat === 0 ? gr.equatorWidth : gr.width; x.beginPath(); x.moveTo(0, Y(lat)); x.lineTo(W, Y(lat)); x.stroke(); }
    x.restore();
    return c;
  }
  function paintHeight() {
    const [W, H] = G.heightTexture;
    const a = newCanvas(W, H), x = a.getContext("2d");
    x.fillStyle = "#000"; x.fillRect(0, 0, W, H);
    x.fillStyle = "#fff"; fillWrapped(x, landPolys, W, H);
    x.fillStyle = "#000"; fillWrapped(x, waterPolys, W, H);
    const b = newCanvas(W, H), y = b.getContext("2d");
    y.fillStyle = "#000"; y.fillRect(0, 0, W, H);
    y.filter = `blur(${G.heightBlur}px)`; y.drawImage(a, 0, 0);
    return b;
  }
  function globe() {
    const grp = new THREE.Group(); grp.name = "globe";
    const mapC = paintMap(), hC = paintHeight();
    const map = new THREE.CanvasTexture(mapC);
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.wrapS = THREE.RepeatWrapping;
    const hmap = new THREE.CanvasTexture(hC);
    hmap.colorSpace = THREE.NoColorSpace; hmap.wrapS = THREE.RepeatWrapping;
    const mat = materials.globe.clone();
    mat.name = "globeSurface";
    Object.assign(mat, { map, bumpMap: hmap, bumpScale: G.bumpScale, displacementMap: hmap, displacementScale: G.landHeight * R, envMap: stage.scene.environment ?? null, envMapIntensity: G.envIntensity ?? 1 });
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(R, G.segments[0], G.segments[1]), mat);
    sphere.name = "globeSphere"; sphere.receiveShadow = true; sphere.castShadow = false;
    grp.add(sphere);
    // brass pole caps (the axis pins of a desk globe)
    const pc = G.poleCap;
    const capGeo = new THREE.LatheGeometry([[0, 0], [pc.radius, 0], [pc.radius, pc.height * 0.55], [pc.radius * 0.55, pc.height * 0.8], [pc.radius * 0.3, pc.height], [0, pc.height * 1.05]].map(([a, b]) => new THREE.Vector2(a, b)), 32);
    for (const s of [1, -1]) {
      const cap = new THREE.Mesh(capGeo, materials.brass);
      cap.name = s > 0 ? "poleCapN" : "poleCapS";
      cap.position.set(0, s * (R + G.landHeight * 0.2), 0);
      if (s < 0) cap.rotation.x = Math.PI;
      cap.castShadow = true;
      grp.add(cap);
    }
    stage.scene.add(grp);
    stage.renderer.initTexture(map);
    stage.renderer.initTexture(hmap);
    return { group: grp, sphere, map, hmap };
  }

  // ---------------------------------------------------------------- arcs: one merged, windowed tube mesh
  const ARC_VS_HEAD = (n) => /* glsl */ `
    attribute vec3 aCenter; attribute float aU; attribute float aRoute;
    uniform float uGrow[${n}]; uniform float uPlane[${n}]; uniform float uDim[${n}]; uniform float uTaper;
    varying float vU; varying float vGrow; varying float vPlane; varying float vDim;`;
  const ARC_VS_BODY = /* glsl */ `
    int ri = int(aRoute + 0.5);
    float g = uGrow[ri];
    vU = aU; vGrow = g; vPlane = uPlane[ri]; vDim = uDim[ri];
    float tip = clamp((g - aU) / uTaper, 0.0, 1.0);
    float sc = g >= 0.9999 ? 1.0 : sqrt(tip);
    vec3 transformed = aCenter + (vec3(position) - aCenter) * sc;`;
  function windowed(mat, U, n, depth = false) {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\n" + ARC_VS_HEAD(n))
        .replace("#include <begin_vertex>", ARC_VS_BODY);
      const head = "varying float vU; varying float vGrow; varying float vPlane; varying float vDim;\nuniform float uGlowW; uniform float uGlowGain;\n";
      sh.fragmentShader = head + sh.fragmentShader;
      if (depth) {
        sh.fragmentShader = sh.fragmentShader.replace("void main() {", "void main() {\n  if (vU > vGrow + 1e-4) discard;");
      } else {
        sh.fragmentShader = sh.fragmentShader
          .replace("void main() {", "void main() {\n  if (vU > vGrow + 1e-4) discard;")
          .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
            float gd = (vU - vPlane) / uGlowW;
            float glint = vPlane < -1.0 ? 0.0 : exp(-gd * gd);
            totalEmissiveRadiance *= (1.0 + uGlowGain * glint) * (1.0 - 0.8 * vDim);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * 1.1, 0.7 * vDim);`);
      }
    };
    mat.customProgramCacheKey = () => (depth ? "fa-arc-depth" : "fa-arc");
    return mat;
  }
  /** tube along pts (parallel-transport frame), with per-vertex u, route index and centre */
  function tubeInto(out, pts, us, radius, R0, ri) {
    const n = pts.length, base = out.pos.length / 3;
    let nx = 0, ny = 1, nz = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
      const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      if (i === 0) { const r = norm(pts[0]); nx = r[0]; ny = r[1]; nz = r[2]; } // start the frame on the radial direction
      const dp = nx * tx + ny * ty + nz * tz;
      nx -= dp * tx; ny -= dp * ty; nz -= dp * tz;
      const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
      for (let k = 0; k < R0; k++) {
        const ang = (k / R0) * Math.PI * 2, c = Math.cos(ang), s = Math.sin(ang);
        const ox = c * nx + s * bx, oy = c * ny + s * by, oz = c * nz + s * bz;
        out.pos.push(pts[i][0] + radius * ox, pts[i][1] + radius * oy, pts[i][2] + radius * oz);
        out.nor.push(ox, oy, oz);
        out.cen.push(pts[i][0], pts[i][1], pts[i][2]);
        out.u.push(us[i]); out.ri.push(ri);
      }
    }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < R0; k++) {
      const a = base + i * R0 + k, b = base + i * R0 + ((k + 1) % R0), c = a + R0, d = b + R0;
      out.idx.push(a, b, c, b, d, c);
    }
  }
  function arcs(plan) {
    const routes = plan.routes, N = routes.length;
    const out = { pos: [], nor: [], cen: [], u: [], ri: [], idx: [] };
    routes.forEach((rt, i) => {
      const s = arcSamples(rt, R, A.perRad);
      tubeInto(out, s.pts, s.us, rt.hero ? A.heroRadius : A.radius, A.radial, i);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(out.pos), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(out.nor), 3));
    g.setAttribute("aCenter", new THREE.BufferAttribute(new Float32Array(out.cen), 3));
    g.setAttribute("aU", new THREE.BufferAttribute(new Float32Array(out.u), 1));
    g.setAttribute("aRoute", new THREE.BufferAttribute(new Float32Array(out.ri), 1));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(out.idx), 1));
    g.computeBoundingSphere();
    const U = {
      uGrow: { value: new Float32Array(N) }, uPlane: { value: new Float32Array(N).fill(-10) }, uDim: { value: new Float32Array(N) },
      uTaper: { value: A.taper }, uGlowW: { value: A.glowWidth }, uGlowGain: { value: A.glowGain },
    };
    const mat = windowed(materials.arc.clone(), U, N);
    mat.name = "arcTubes";
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = "arcTubes"; mesh.castShadow = true; mesh.receiveShadow = false; mesh.frustumCulled = false;
    mesh.customDepthMaterial = windowed(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), U, N, true);
    if (stage.scene.environment) { mat.envMap = stage.scene.environment; mat.envMapIntensity = A.envIntensity ?? 0.3; }
    stage.scene.add(mesh);
    // the glow: the same tubes inflated into a soft shell, back faces only (the core tube hides the middle), alpha falling
    // to zero at the shell's silhouette. Normal blending, so it reads as a warm haze on the bright globe (no bloom needed).
    const H = spec.arcHalo;
    const hu = { ...U, uInflate: { value: H.inflate }, uColor: { value: new THREE.Color(H.color) }, uAlpha: { value: H.alpha }, uPow: { value: H.power } };
    const halo = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: "arcHalo", uniforms: hu, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false,
      vertexShader: /* glsl */ `
        attribute vec3 aCenter; attribute float aU; attribute float aRoute;
        uniform float uGrow[${N}]; uniform float uPlane[${N}]; uniform float uDim[${N}]; uniform float uTaper; uniform float uInflate;
        varying float vU; varying float vGrow; varying float vPlane; varying float vDim; varying vec3 vN; varying vec3 vV;
        void main() {
          int ri = int(aRoute + 0.5);
          float g = uGrow[ri];
          vU = aU; vGrow = g; vPlane = uPlane[ri]; vDim = uDim[ri];
          float tip = clamp((g - aU) / uTaper, 0.0, 1.0);
          float sc = (g >= 0.9999 ? 1.0 : sqrt(tip)) * uInflate;
          vec3 p = aCenter + (position - aCenter) * sc;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vN = normalize(normalMatrix * normal); vV = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; uniform float uAlpha; uniform float uPow; uniform float uGlowW;
        varying float vU; varying float vGrow; varying float vPlane; varying float vDim; varying vec3 vN; varying vec3 vV;
        void main() {
          if (vU > vGrow + 1e-4) discard;
          float f = abs(dot(normalize(vN), normalize(vV)));
          float gd = (vU - vPlane) / uGlowW;
          float glint = vPlane < -1.0 ? 0.0 : exp(-gd * gd);
          gl_FragColor = vec4(uColor, uAlpha * pow(f, uPow) * (1.0 + 0.8 * glint) * (1.0 - 0.85 * vDim));
          #include <colorspace_fragment>
        }`,
    }));
    halo.name = "arcHalo"; halo.frustumCulled = false; halo.renderOrder = 2; halo.castShadow = false;
    stage.scene.add(halo);
    return {
      mesh, halo, U,
      /** update(t, dimOf?) — dimOf(i, t) -> 0..1 quiets route i (focus dimming toward its own muted tone) */
      update(t, dimOf = null) {
        let any = false;
        for (let i = 0; i < N; i++) {
          U.uDim.value[i] = dimOf ? dimOf(i, t) : 0;
          const rt = routes[i];
          const gr = t < rt.start ? -1 : growAt(rt, t);
          U.uGrow.value[i] = gr;
          if (gr > 0) any = true;
          const st = planeAt(rt, t, spec.plane.fade);
          U.uPlane.value[i] = st && st.vis > 0.001 ? st.u : -10;
        }
        mesh.visible = any; halo.visible = any;
      },
    };
  }

  // ---------------------------------------------------------------- planes: one InstancedMesh
  function planeGeometry() {
    const L = spec.plane.length;
    const parts = [];
    const fus = new THREE.CylinderGeometry(L * 0.075, L * 0.05, L * 0.78, 10); fus.rotateX(Math.PI / 2); // along +Z
    parts.push(fus);
    const nose = new THREE.SphereGeometry(L * 0.075, 10, 8); nose.scale(1, 1, 1.8); nose.translate(0, 0, L * 0.39); parts.push(nose);
    const wingShape = new THREE.Shape();
    [[-0.5, -0.12], [-0.08, 0.1], [0.08, 0.1], [0.5, -0.12], [0.5, -0.2], [0.08, -0.06], [-0.08, -0.06], [-0.5, -0.2]]
      .forEach(([px, pz], i) => (i ? wingShape.lineTo(px * L, pz * L) : wingShape.moveTo(px * L, pz * L)));
    const wing = new THREE.ExtrudeGeometry(wingShape, { depth: L * 0.025, bevelEnabled: false });
    wing.rotateX(Math.PI / 2); wing.translate(0, L * 0.0125, L * 0.02); // shape y -> world +z (fore-aft), extrusion -> -y
    parts.push(wing);
    const tail = wing.clone(); tail.scale(0.36, 1, 0.5); tail.translate(0, 0, -L * 0.37); parts.push(tail);
    const fin = new THREE.BoxGeometry(L * 0.02, L * 0.16, L * 0.13); fin.translate(0, L * 0.08, -L * 0.33); parts.push(fin);
    const clean = parts.map((p) => { const q = p.index ? p.toNonIndexed() : p; for (const k of Object.keys(q.attributes)) if (k !== "position" && k !== "normal") q.deleteAttribute(k); return q; });
    const m = mergeGeometries(clean, false);
    m.computeBoundingSphere();
    return m;
  }
  function planes(plan) {
    const routes = plan.routes, N = routes.length;
    const mesh = new THREE.InstancedMesh(planeGeometry(), materials.plane, N);
    mesh.name = "planes"; mesh.castShadow = true; mesh.receiveShadow = false; mesh.frustumCulled = false;
    const m4 = new THREE.Matrix4(), bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3();
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    stage.scene.add(mesh);
    return {
      mesh,
      /** plane pose: position + forward/up for route i at t, or null */
      pose(i, t) {
        const rt = routes[i], st = planeAt(rt, t, spec.plane.fade);
        if (!st || st.vis <= 0.001) return null;
        const du = 0.004;
        const p = arcPoint(rt, st.u, R);
        const a = arcPoint(rt, clamp(st.u - du, 0, 1), R), b = arcPoint(rt, clamp(st.u + du, 0, 1), R);
        let f = norm(sub(b, a)); if (st.dir < 0) f = [-f[0], -f[1], -f[2]];
        const up = norm(p);
        const lift = (rt.hero ? A.heroRadius : A.radius) + spec.plane.lift;
        return { pos: [p[0] + up[0] * lift, p[1] + up[1] * lift, p[2] + up[2] * lift], f, up, vis: st.vis };
      },
      update(t) {
        for (let i = 0; i < N; i++) {
          const q = this.pose(i, t);
          if (!q) { mesh.setMatrixAt(i, zero); continue; }
          bz.set(q.f[0], q.f[1], q.f[2]);
          by.set(q.up[0], q.up[1], q.up[2]);
          by.addScaledVector(bz, -by.dot(bz)).normalize();
          bx.crossVectors(by, bz).normalize();
          const s = Math.max(0.0001, q.vis) * (routes[i].hero ? 1.15 : 1);
          m4.makeBasis(bx.multiplyScalar(s), by.multiplyScalar(s), bz.multiplyScalar(s));
          m4.setPosition(q.pos[0], q.pos[1], q.pos[2]);
          mesh.setMatrixAt(i, m4);
        }
        mesh.instanceMatrix.needsUpdate = true;
      },
    };
  }

  // ---------------------------------------------------------------- studs + pulse rings
  function studs(plan) {
    const C = arcsPlan.CITIES, S = spec.stud, RG = spec.ring;
    // profile from the bottom up (LatheGeometry winds outward for rising profiles)
    const prof = [[S.radius * 1.05, -S.height * 0.8], [S.radius * 1.05, 0], [S.radius, S.height * 0.3], [S.radius * 0.93, S.height * 0.6],
      [S.radius * 0.7, S.height * 0.85], [S.radius * 0.35, S.height * 0.97], [0, S.height]].map(([a, b]) => new THREE.Vector2(a, b));
    const geo = new THREE.LatheGeometry(prof, 28);
    const mesh = new THREE.InstancedMesh(geo, materials.brass, C.length);
    mesh.name = "studs"; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    stage.scene.add(mesh);
    const base = C.map((c) => {
      const n = toVec(c.lat, c.lon);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(n[0], n[1], n[2]));
      const p = toVec(c.lat, c.lon, R * (1 + G.landHeight * 0.75));
      return { n, q, p };
    });
    const ringGeo = new THREE.RingGeometry(1 - RG.width, 1, 56);
    const rings = C.map((c, i) => {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: P.ring, transparent: true, depthWrite: false, toneMapped: false }));
      m.name = `ring_${c.id}`; m.renderOrder = 4; m.visible = false;
      const b = base[i], p = toVec(c.lat, c.lon, R * (1 + G.landHeight + 0.0035));
      m.position.set(p[0], p[1], p[2]);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(b.n[0], b.n[1], b.n[2]));
      stage.scene.add(m);
      return m;
    });
    const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const outBack = (u) => 1 + 2.70158 * Math.pow(u - 1, 3) + 1.70158 * Math.pow(u - 1, 2);
    return {
      mesh, rings,
      update(t) {
        C.forEach((c, i) => {
          const at = plan.appear[c.id], b = base[i];
          const u = t < at ? 0 : clamp((t - at) / S.pop, 0, 1);
          const s = Math.max(0.0001, u <= 0 ? 0 : outBack(u));
          m4.compose(v.set(b.p[0], b.p[1], b.p[2]), b.q, sc.set(s, s, s));
          mesh.setMatrixAt(i, m4);
          const age = t < at ? Infinity : plan.pulseAge(c.id, t);
          const r = rings[i];
          if (age < RG.life) {
            const k = age / RG.life;
            r.visible = true;
            r.scale.setScalar(RG.r0 + (RG.r1 - RG.r0) * ease.outCubic(k));
            r.material.opacity = RG.alpha * Math.pow(1 - k, 1.4);
          } else r.visible = false;
        });
        mesh.instanceMatrix.needsUpdate = true;
      },
    };
  }

  // ---------------------------------------------------------------- dashed flat-map lines
  /** flatLine(a, b) -> screenLines mesh along the rhumb line between two cities (draw-on with setProgress) */
  function flatLine(a, b) {
    const F = spec.flatLine;
    const pts = arcsPlan.rhumbLatLon(a, b, 160).map(([la, lo]) => toVec(la, lo, R * F.lift));
    const l = screenLines(stage, [pts], { width: F.width, color: F.color, level: F.level, dash: F.dash, depth: "visible", bias: F.bias, blending: "normal", name: `flat_${a}_${b}`, renderOrder: 3 });
    l.userData.setProgress(0);
    stage.scene.add(l);
    return l;
  }

  // ---------------------------------------------------------------- lights that follow the camera
  function lightRig() {
    const LR = spec.lightRig;
    const fwd = new THREE.Vector3(), rt = new THREE.Vector3(), up = new THREE.Vector3(), d = new THREE.Vector3();
    const place = (light, w) => {
      d.set(0, 0, 0).addScaledVector(rt, w[0]).addScaledVector(up, w[1]).addScaledVector(fwd, -w[2]).normalize();
      light.position.copy(d).multiplyScalar(LR.dist);
      light.target.position.set(0, 0, 0);
      light.updateMatrixWorld(); light.target.updateMatrixWorld();
    };
    return {
      update(cam) {
        fwd.set(cam.target[0] - cam.pos[0], cam.target[1] - cam.pos[1], cam.target[2] - cam.pos[2]).normalize();
        up.set(cam.up[0], cam.up[1], cam.up[2]);
        rt.crossVectors(fwd, up).normalize();
        up.crossVectors(rt, fwd).normalize();
        if (lights.key) place(lights.key, LR.key);
        if (lights.rim) place(lights.rim, LR.rim);
        if (lights.fill) { lights.fill.position.copy(up); lights.fill.updateMatrixWorld(); }
      },
    };
  }

  // ---------------------------------------------------------------- caption plate (overlay, top centre)
  /** caption() -> { plate, texts, show(labels, t) } — labels: [{ text, on }]; the roll to label i runs over [on, on + roll] */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const m = 14, Wc = Q.w + 2 * m, Hc = Q.h + 2 * m;
    const iconX = m + 72;
    const plate = screenCanvas(stage, Wc, Hc, (x) => {
      x.save();
      x.shadowColor = "rgba(30, 24, 16, 0.32)"; x.shadowBlur = 16; x.shadowOffsetY = 4;
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(m, m, Q.w, Q.h, Q.radius); x.fill();
      x.restore();
      x.strokeStyle = Q.edge; x.lineWidth = 2.5; x.beginPath(); x.roundRect(m + 6, m + 6, Q.w - 12, Q.h - 12, Q.radius - 6); x.stroke();
      // the icon: a little globe with an arc lifting off it
      const cy = m + Q.h / 2 + 8;
      x.fillStyle = P.ocean; x.beginPath(); x.arc(iconX, cy + 6, 19, 0, Math.PI * 2); x.fill();
      x.fillStyle = P.land; x.beginPath(); x.ellipse(iconX - 5, cy + 1, 8, 6, 0.4, 0, Math.PI * 2); x.fill();
      x.strokeStyle = P.arc; x.lineWidth = 5; x.lineCap = "round";
      x.beginPath(); x.moveTo(iconX - 26, cy + 2); x.quadraticCurveTo(iconX, cy - 40, iconX + 26, cy + 2); x.stroke();
      x.fillStyle = "#ffffff"; x.beginPath(); x.arc(iconX + 1, cy - 19, 4, 0, Math.PI * 2); x.fill();
    }, { upload: true, willReadFrequently: true });
    plate.userData.place(Q.x - m, Q.y - m);
    plate.userData.set({ v: 1 });
    plate.userData.opacity(1);
    plate.renderOrder = 10;
    const textX = (iconX + 46 + Wc - m - 30) / 2;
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
    function show(labels, t) {
      const roll = Q.roll;
      let i = 0;
      for (let k = 1; k < labels.length; k++) if (t >= labels[k].on) i = k;
      const u = i === 0 ? 1 : smoothstep(labels[i].on, labels[i].on + roll, t);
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

  const props = { globe, arcs, planes, studs, flatLine, lightRig, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    helpers: { toVec, arcPoint }, plan: arcsPlan, motion: arcsPlan,
  };
}
