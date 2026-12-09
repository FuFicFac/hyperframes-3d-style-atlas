// styles/map-projection/style.js — "Map Projection": a paper-skinned school globe whose skin is slit, unrolled and stretched.
// The look lives in spec.js; every shape and time lives in projection-plan.js (THREE-free planner, shared with SCORE);
// the coastlines in world-outline.js (hand-typed lat/lon table, copied from flight-arcs). This file turns a plan into
// pictures:
//   - backdrop(): the studio wall (vertical gradient, receives the shadows).
//   - sheet(plan): ONE (360 x 180)-quad mesh indexed by (lon, lat). Each frame its positions and analytic normals are
//     written by plan.writeGrid from the exact shape at t (memoised on the shape's inputs only). One patched
//     MeshStandardMaterial: equirectangular paper print (ocean, pastel land, graticule, orange discs) + bump (land and
//     discs raised) + a mask texture (R discs, G dashed cut line, B Greenland) read in the shader: discs blush toward
//     red by their row's exact vertical stretch, the dashed line shows only where the scissors have not cut yet, the
//     Greenland outline fades in, and the back of the paper is plain paper.
//   - scissors(plan, parent): steel blades + navy handle rings on a brass pivot, posed on the cut meridian by
//     plan.scissorsAt(t); the blades open and close one snip per cycle.
//   - ghostGlobe(sheet): a small pale globe with the same print (lightened, white rim), popped in for the comparison.
//   - caption(labels): bottom-left overlay plate; labels roll like a counter wheel (never two overprinted).
// Props never animate themselves: the scene calls update(t) from renderAt.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { smoothstep, clamp } from "../../kit/time.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas } from "../../kit/canvas.js";
import * as projectionPlan from "./projection-plan.js";
import { LAND, WATER } from "./world-outline.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const D2R = Math.PI / 180;
const LAND_GROUP = {
  Greenland: "Greenland", Antarctica: "Antarctica", "North America": "North America", "South America": "South America",
  Africa: "Africa", Madagascar: "islandsAF", Eurasia: "Eurasia", Australia: "Australia", "New Guinea": "islandsAU",
  Tasmania: "islandsAU", "New Zealand North Island": "islandsAU", "New Zealand South Island": "islandsAU",
  "Baffin Island": "islandsNA", "Victoria Island": "islandsNA", "Banks Island": "islandsNA", "Ellesmere Island": "islandsNA",
  "Devon Island": "islandsNA", "Southampton Island": "islandsNA", Newfoundland: "islandsNA", Cuba: "islandsNA", Hispaniola: "islandsNA",
};

/**
 * createStyle(stage, opts?) -> style   opts: { post = true }
 */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, SH = spec.sheet;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };

  // ---------------------------------------------------------------- equirectangular painters
  const X = (lon, W) => ((lon + 180) / 360) * W;
  const Y = (lat, H) => ((90 - lat) / 180) * H;
  function ring(x, pts, W, H) {
    pts.forEach(([lo, la], i) => (i ? x.lineTo(X(lo, W), Y(la, H)) : x.moveTo(X(lo, W), Y(la, H))));
    x.closePath();
  }
  /** coast stroke, skipping the artificial edges of the table (along lon +-180 and the south-pole closure) */
  function coastPath(x, pts, W, H) {
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const fake = (Math.abs(a[0]) >= 180 && Math.abs(b[0]) >= 180) || (a[1] <= -89.9 && b[1] <= -89.9);
      if (fake) continue;
      x.moveTo(X(a[0], W), Y(a[1], H)); x.lineTo(X(b[0], W), Y(b[1], H));
    }
  }
  const discPoly = (d, n = 96) => Array.from({ length: n }, (_, i) => {
    const [la, lo] = projectionPlan.destination(d.lat, d.lon, d.r, (360 * i) / n);
    return [lo, la];
  });
  function paintMap(discs) {
    const [W, H] = SH.texture;
    const c = newCanvas(W, H), x = c.getContext("2d");
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, P.oceanPole); g.addColorStop(0.28, P.ocean); g.addColorStop(0.72, P.ocean); g.addColorStop(1, P.oceanPole);
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // land, per continent colour
    for (const l of LAND) { x.fillStyle = P.lands[LAND_GROUP[l.name] ?? "islandsEU"]; x.beginPath(); ring(x, l.pts, W, H); x.fill(); }
    x.save(); x.strokeStyle = P.coast; x.lineWidth = SH.coastWidth; x.lineJoin = "round"; x.lineCap = "round"; x.globalAlpha = 0.75;
    x.beginPath(); for (const l of LAND) coastPath(x, l.pts, W, H); x.stroke(); x.restore();
    for (const w of WATER) { x.fillStyle = P.ocean; x.beginPath(); ring(x, w.pts, W, H); x.fill(); }
    x.save(); x.strokeStyle = P.coast; x.lineWidth = SH.coastWidth; x.globalAlpha = 0.75;
    x.beginPath(); for (const w of WATER) ring(x, w.pts, W, H); x.stroke(); x.restore();
    // graticule over everything (equator heavier)
    const gr = SH.graticule;
    x.save(); x.strokeStyle = P.grid;
    for (let lon = -180 + gr.step; lon < 180; lon += gr.step) {
      const major = lon % gr.major === 0;
      x.globalAlpha = gr.alpha; x.lineWidth = major ? gr.majorWidth : gr.width;
      x.beginPath(); x.moveTo(X(lon, W), 0); x.lineTo(X(lon, W), H); x.stroke();
    }
    for (let lat = -90 + gr.step; lat < 90; lat += gr.step) {
      const eq = lat === 0, major = lat % gr.major === 0;
      x.globalAlpha = eq ? gr.equatorAlpha : gr.alpha; x.lineWidth = eq ? gr.equatorWidth : major ? gr.majorWidth : gr.width;
      x.beginPath(); x.moveTo(0, Y(lat, H)); x.lineTo(W, Y(lat, H)); x.stroke();
    }
    x.restore();
    // the discs: true circles on the globe (destination points), bold orange with a darker rim
    const sd = spec.discs.shadow;
    x.save(); x.filter = `blur(${sd.blur}px)`; x.globalAlpha = sd.alpha; x.fillStyle = sd.color;
    for (const d of discs) { x.save(); x.translate(sd.dx, sd.dy); x.beginPath(); ring(x, discPoly(d), W, H); x.fill(); x.restore(); }
    x.restore();
    for (const d of discs) {
      const pts = discPoly(d);
      x.fillStyle = P.disc; x.beginPath(); ring(x, pts, W, H); x.fill();
      x.save(); x.strokeStyle = P.discRim; x.lineWidth = spec.discs.rimWidth; x.lineJoin = "round";
      x.beginPath(); ring(x, pts, W, H); x.stroke(); x.restore();
    }
    return c;
  }
  function paintMask(discs, outlineWidth) {
    const [W, H] = SH.maskTexture;
    const c = newCanvas(W, H), x = c.getContext("2d");
    x.fillStyle = "#000"; x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = "lighter";
    // R: discs (slightly inside the rim so the rim stays orange-dark)
    x.fillStyle = "rgb(255,0,0)";
    for (const d of discs) { x.beginPath(); ring(x, discPoly({ ...d, r: d.r - 0.4 }), W, H); x.fill(); }
    // G: the dashed cut line, half on each edge of the texture (lon -180 and +180 are the same meridian)
    const DS = SH.dash, hw = DS.width / 2;
    x.fillStyle = "rgb(0,255,0)";
    for (let la = 90 - DS.gap / 2; la > -90; la -= DS.dash + DS.gap) {
      const y0 = Y(la, H), y1 = Y(Math.max(-90, la - DS.dash), H);
      x.fillRect(0, y0, hw, y1 - y0); x.fillRect(W - hw, y0, hw, y1 - y0);
    }
    // B: Greenland — faint fill (0.4) under a full-strength outline, drawn apart then added
    const gC = newCanvas(W, H), gx = gC.getContext("2d");
    const gl = LAND.find((l) => l.name === "Greenland");
    const lvl = Math.round(255 * SH.outline.fillLevel);
    gx.fillStyle = `rgb(0,0,${lvl})`; gx.beginPath(); ring(gx, gl.pts, W, H); gx.fill();
    gx.strokeStyle = "rgb(0,0,255)"; gx.lineWidth = outlineWidth; gx.lineJoin = "round";
    gx.beginPath(); ring(gx, gl.pts, W, H); gx.stroke();
    x.drawImage(gC, 0, 0);
    x.globalCompositeOperation = "source-over";
    return c;
  }
  function paintHeight(discs) {
    const [W, H] = SH.heightTexture;
    const a = newCanvas(W, H), x = a.getContext("2d");
    x.fillStyle = "#000"; x.fillRect(0, 0, W, H);
    const lv = Math.round(255 * SH.landHeight);
    x.fillStyle = `rgb(${lv},${lv},${lv})`;
    for (const l of LAND) { x.beginPath(); ring(x, l.pts, W, H); x.fill(); }
    x.fillStyle = "#000"; for (const w of WATER) { x.beginPath(); ring(x, w.pts, W, H); x.fill(); }
    const dv = Math.round(255 * spec.discs.height);
    x.fillStyle = `rgb(${dv},${dv},${dv})`;
    for (const d of discs) { x.beginPath(); ring(x, discPoly(d), W, H); x.fill(); }
    const b = newCanvas(W, H), y = b.getContext("2d");
    y.fillStyle = "#000"; y.fillRect(0, 0, W, H);
    y.filter = `blur(${SH.heightBlur}px)`; y.drawImage(a, 0, 0);
    return b;
  }
  let printCache = null;
  function prints(discs) {
    if (printCache) return printCache;
    const map = new THREE.CanvasTexture(paintMap(discs));
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.wrapS = THREE.RepeatWrapping;
    const mask = new THREE.CanvasTexture(paintMask(discs, SH.outline.width));
    mask.colorSpace = THREE.NoColorSpace; mask.wrapS = THREE.RepeatWrapping; mask.anisotropy = 4;
    const ghostMask = new THREE.CanvasTexture(paintMask(discs, SH.outline.ghostWidth));
    ghostMask.colorSpace = THREE.NoColorSpace; ghostMask.wrapS = THREE.RepeatWrapping; ghostMask.anisotropy = 4;
    const height = new THREE.CanvasTexture(paintHeight(discs));
    height.colorSpace = THREE.NoColorSpace; height.wrapS = THREE.RepeatWrapping;
    for (const tx of [map, mask, ghostMask, height]) stage.renderer.initTexture(tx);
    printCache = { map, mask, ghostMask, height };
    return printCache;
  }

  // ---------------------------------------------------------------- backdrop
  function backdrop() {
    const B = spec.backdrop;
    const c = newCanvas(16, 512), x = c.getContext("2d");
    const g = x.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, P.wallTop); g.addColorStop(0.5, P.wallMid); g.addColorStop(1, P.wallBottom);
    x.fillStyle = g; x.fillRect(0, 0, 16, 512);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const mat = materials.wall.clone(); mat.map = tex; mat.name = "wall";
    const m = new THREE.Mesh(new THREE.PlaneGeometry(B.w, B.h), mat);
    m.name = "backdrop"; m.position.set(0, B.y, B.z); m.receiveShadow = true;
    stage.scene.add(m);
    stage.renderer.initTexture(tex);
    return m;
  }

  // ---------------------------------------------------------------- the paper sheet
  function sheet(plan) {
    const [NL, NP] = SH.grid;
    const nV = (NL + 1) * (NP + 1);
    const pos = new Float32Array(nV * 3), nor = new Float32Array(nV * 3), uv = new Float32Array(nV * 2);
    for (let j = 0; j <= NP; j++) for (let i = 0; i <= NL; i++) { const v = j * (NL + 1) + i; uv[2 * v] = i / NL; uv[2 * v + 1] = j / NP; }
    const idx = new Uint32Array(NL * NP * 6);
    let q = 0;
    for (let j = 0; j < NP; j++) for (let i = 0; i < NL; i++) {
      const a = j * (NL + 1) + i, b = a + 1, c = a + NL + 1, d = c + 1;
      idx[q++] = a; idx[q++] = b; idx[q++] = d; idx[q++] = a; idx[q++] = d; idx[q++] = c;
    }
    const geo = new THREE.BufferGeometry();
    const pa = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
    const na = new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("position", pa); geo.setAttribute("normal", na);
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 6);

    const T = prints(plan.discs);
    const U = {
      uMask: { value: T.mask },
      uHeatA: { value: new THREE.Vector4() }, uHeatB: { value: 0 },
      uHotColor: { value: new THREE.Color(P.discHot) }, uHotGain: { value: SH.hotGain },
      uBladeLat: { value: 95 }, uDashColor: { value: new THREE.Color(P.dash) },
      uOutline: { value: 0 }, uOutlineColor: { value: new THREE.Color(P.outline) }, uFillLevel: { value: 0.35 },
      uBack: { value: new THREE.Color(P.paperBack) }, uBackShade: { value: 1 },
    };
    const mat = materials.sheet.clone();
    mat.name = "paperSheet";
    Object.assign(mat, { map: T.map, bumpMap: T.height, bumpScale: SH.bumpScale, side: THREE.DoubleSide, envMap: stage.scene.environment ?? null, envMapIntensity: SH.envIntensity });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
          uniform sampler2D uMask; uniform vec4 uHeatA; uniform float uHeatB; uniform vec3 uHotColor; uniform float uHotGain;
          uniform float uBladeLat; uniform vec3 uDashColor; uniform float uOutline; uniform vec3 uOutlineColor; uniform float uFillLevel;
          uniform vec3 uBack; uniform float uBackShade;`)
        .replace("#include <map_fragment>", `#include <map_fragment>
          vec4 mk = texture2D(uMask, vMapUv);
          float latD = (vMapUv.y - 0.5) * 180.0;
          float ri = clamp(floor((latD + 75.0) / 30.0), 0.0, 4.0);
          float heat = uHeatA.x * (1.0 - step(0.5, abs(ri - 0.0))) + uHeatA.y * (1.0 - step(0.5, abs(ri - 1.0)))
                     + uHeatA.z * (1.0 - step(0.5, abs(ri - 2.0))) + uHeatA.w * (1.0 - step(0.5, abs(ri - 3.0)))
                     + uHeatB * (1.0 - step(0.5, abs(ri - 4.0)));
          diffuseColor.rgb = mix(diffuseColor.rgb, uHotColor, clamp(mk.r * heat * uHotGain, 0.0, 1.0));
          float dashOn = 1.0 - smoothstep(uBladeLat - 1.2, uBladeLat, latD);
          diffuseColor.rgb = mix(diffuseColor.rgb, uDashColor, mk.g * dashOn);
          float olS = smoothstep(0.55, 0.85, mk.b);
          float olF = clamp(mk.b / 0.4, 0.0, 1.0) * (1.0 - olS);
          diffuseColor.rgb = mix(diffuseColor.rgb, uOutlineColor, clamp(uOutline * (olS + uFillLevel * olF), 0.0, 1.0));
          diffuseColor.rgb = gl_FrontFacing ? diffuseColor.rgb : uBack * uBackShade;`);
    };
    mat.customProgramCacheKey = () => "map-projection-sheet";
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = "paperSheet"; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    const group = new THREE.Group(); group.name = "globeTurn";
    group.add(mesh);
    stage.scene.add(group);

    const K = plan.cfg.cut, O = plan.cfg.outline;
    let lastKey = null;
    return {
      group, mesh, U, textures: T,
      update(t) {
        const S = plan.shapeAt(t);
        const live = S.lift > 0 || S.gap > 0;
        const tk = live ? clamp(t, K.t0, K.t1 + K.lag) : 0;
        const key = `${S.a}|${S.k}|${S.m}|${S.gap}|${S.lift}|${tk}`;
        if (key !== lastKey) {
          plan.writeGrid(S, NL, NP, pos, nor);
          pa.needsUpdate = true; na.needsUpdate = true;
          lastKey = key;
        }
        group.rotation.y = -S.c * D2R;
        const h = plan.rowHeat(S);
        U.uHeatA.value.set(h[0], h[1], h[2], h[3]); U.uHeatB.value = h[4];
        U.uBladeLat.value = t < K.t0 ? 95 : t > K.t1 ? -95 : S.cut.blade;
        U.uOutline.value = smoothstep(O.t0, O.t0 + O.dur, t);
        // inside the closed globe the paper is in its own shade (the slit reads as an opening); it opens to the light
        U.uBackShade.value = SH.backShade + (1 - SH.backShade) * smoothstep(plan.cfg.open.t0, plan.cfg.unroll.t1, t);
        return S;
      },
    };
  }

  // ---------------------------------------------------------------- scissors
  function scissors(plan, parent) {
    const Q = spec.scissors, L = Q.blade, Wb = Q.bladeW, th = Q.thick;
    function half(sign) {
      const g = new THREE.Group();
      let pts = [[-0.05, 0], [L, 0], [L - 0.035, 0.013], [0.62 * L, 0.85 * Wb], [0.12, Wb], [-0.05, 0.92 * Wb]].map(([a, b]) => [a, b * sign]);
      if (sign < 0) pts = pts.reverse();
      const shp = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
      const bg = new THREE.ExtrudeGeometry(shp, { depth: th, bevelEnabled: true, bevelThickness: th * 0.25, bevelSize: 0.004, bevelSegments: 1 });
      bg.translate(0, 0, -th / 2);
      const blade = new THREE.Mesh(bg, materials.steel); blade.name = "blade"; blade.castShadow = true;
      g.add(blade);
      // shank from the pivot to the ring, and the ring
      const [rx, ry] = [Q.ringAt[0], Q.ringAt[1] * sign];
      const sx = rx * 0.55, sy = ry * 0.5, len = Math.hypot(sx + 0.02, sy) + 0.03;
      const shank = new THREE.Mesh(new THREE.BoxGeometry(len, 0.03, th * 1.6), materials.handle);
      shank.position.set((sx - 0.02) / 2, sy / 2, 0); shank.rotation.z = Math.atan2(sy, sx + 0.02);
      shank.castShadow = true; g.add(shank);
      const ringM = new THREE.Mesh(new THREE.TorusGeometry(Q.ringR, Q.ringTube, 14, 40), materials.handle);
      ringM.position.set(rx, ry, 0); ringM.scale.set(1.15, 0.85, 1); ringM.castShadow = true; g.add(ringM);
      g.position.z = sign * (th * 0.75);
      return g;
    }
    const root = new THREE.Group(); root.name = "scissors";
    const rollG = new THREE.Group(); rollG.rotation.x = -Q.roll; root.add(rollG);
    const tilt = new THREE.Group(); tilt.rotation.z = -Q.tilt; tilt.position.y = Q.hover; rollG.add(tilt);
    const A = half(1), B = half(-1);
    tilt.add(A, B);
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, th * 4.2, 20), materials.screw);
    screw.rotation.x = Math.PI / 2; screw.castShadow = true; tilt.add(screw);
    root.scale.setScalar(Q.scale);
    root.visible = false;
    parent.add(root);
    const m4 = new THREE.Matrix4(), vf = new THREE.Vector3(), vn = new THREE.Vector3(), vs = new THREE.Vector3();
    return {
      root,
      update(t) {
        const s = plan.scissorsAt(t);
        if (!s) { root.visible = false; return null; }
        root.visible = true;
        vf.set(s.f[0], s.f[1], s.f[2]); vn.set(s.n[0], s.n[1], s.n[2]); vs.set(s.s[0], s.s[1], s.s[2]);
        m4.makeBasis(vf, vn, vs);
        root.quaternion.setFromRotationMatrix(m4);
        root.position.set(s.p[0], s.p[1], s.p[2]);
        A.rotation.z = s.open / 2; B.rotation.z = -s.open / 2;
        return s;
      },
    };
  }

  // ---------------------------------------------------------------- ghost globe
  function ghostGlobe(sheetProp) {
    const G = spec.ghost, T = sheetProp.textures;
    const U = { uMask: { value: T.ghostMask }, uOutline: { value: 0 }, uOutlineColor: { value: new THREE.Color(P.outline) }, uLighten: { value: G.lighten }, uRim: { value: new THREE.Color(G.rim) }, uRimK: { value: G.rimStrength } };
    const mat = materials.ghost.clone();
    mat.name = "ghostGlobe";
    Object.assign(mat, { map: T.map, envMap: stage.scene.environment ?? null, envMapIntensity: 0.3 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
          uniform sampler2D uMask; uniform float uOutline; uniform vec3 uOutlineColor; uniform float uLighten; uniform vec3 uRim; uniform float uRimK;`)
        .replace("#include <map_fragment>", `#include <map_fragment>
          vec4 mk = texture2D(uMask, vMapUv);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), uLighten * (1.0 - mk.r));
          float olS = smoothstep(0.55, 0.85, mk.b);
          float olF = clamp(mk.b / 0.4, 0.0, 1.0) * (1.0 - olS);
          diffuseColor.rgb = mix(diffuseColor.rgb, uOutlineColor, clamp(uOutline * (olS + 0.35 * olF), 0.0, 1.0));`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          float fr = 1.0 - abs(dot(normal, normalize(vViewPosition)));
          totalEmissiveRadiance += uRim * uRimK * pow(fr, 3.0);`);
    };
    mat.customProgramCacheKey = () => "map-projection-ghost";
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(G.radius, 96, 64), mat);
    mesh.name = "ghostGlobe"; mesh.castShadow = true; mesh.receiveShadow = false;
    const holder = new THREE.Group(); holder.name = "ghostHolder";
    holder.position.set(G.pos[0], G.pos[1], G.pos[2]);
    holder.add(mesh);
    holder.visible = false;
    stage.scene.add(holder);
    const outBack = (u) => 1 + 2.70158 * Math.pow(u - 1, 3) + 1.70158 * Math.pow(u - 1, 2);
    return {
      holder, mesh, U,
      update(t, { t0, pop, outline }) {
        if (t < t0) { holder.visible = false; return; }
        holder.visible = true;
        const u = clamp((t - t0) / pop, 0, 1);
        holder.scale.setScalar(Math.max(0.0001, outBack(u)));
        // lon F faces +Z after a turn of -(F + 90) deg (three's sphere UVs), then tilt latitude `lat` toward the camera
        mesh.rotation.set(G.face.lat * D2R, -(G.face.lon + 90) * D2R + G.spin * (t - t0), 0, "XYZ");
        U.uOutline.value = outline;
      },
    };
  }

  // ---------------------------------------------------------------- caption plate (overlay, bottom left)
  function caption(labels) {
    const Q = spec.caption, m = 16;
    const font = `${Q.weight} ${Q.cap}px ${Q.font}`;
    const probe = newCanvas(8, 8).getContext("2d");
    probe.font = font;
    const textW = Math.ceil(Math.max(...labels.map((l) => probe.measureText(l.text).width)));
    const w = textW + 2 * Q.padX + Q.accentW, h = Q.h, Wc = w + 2 * m, Hc = h + 2 * m;
    const rollH = Math.round(h * 0.8);
    const cv = screenCanvas(stage, Wc, Hc, (x, _W, _H, st) => {
      x.save();
      x.shadowColor = "rgba(20, 24, 32, 0.35)"; x.shadowBlur = 18; x.shadowOffsetY = 5;
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(m, m, w, h, Q.radius); x.fill();
      x.restore();
      x.fillStyle = Q.accent; x.beginPath(); x.roundRect(m, m, Q.accentW + Q.radius, h, [Q.radius, 0, 0, Q.radius]); x.fill();
      x.fillStyle = Q.plate; x.fillRect(m + Q.accentW, m, Q.radius, h);
      x.save();
      x.beginPath(); x.rect(m + Q.accentW, m + 6, w - Q.accentW - 6, h - 12); x.clip();
      x.font = font; x.fillStyle = Q.text; x.textAlign = "left"; x.textBaseline = "middle";
      const tx = m + Q.accentW + Q.padX, ty = m + h / 2 + 2;
      for (const [s, dy] of st.lines ?? []) x.fillText(s, tx, ty + dy);
      x.restore();
    }, { upload: true, willReadFrequently: true });
    cv.renderOrder = 10;
    cv.userData.place(Q.x - m, Q.y - m);
    cv.userData.opacity(1);
    const box = { x: Q.x, y: Q.y, w, h }; // frame pixels (top-left origin) of the plate
    function show(t) {
      let i = 0;
      for (let k = 1; k < labels.length; k++) if (t >= labels[k].on) i = k;
      const u = i === 0 ? 1 : smoothstep(labels[i].on, labels[i].on + Q.roll, t);
      const qz = (v) => Math.round(v * 2) / 2;
      const lines = u >= 1 ? [[labels[i].text, 0]] : [[labels[i - 1].text, qz(-u * rollH)], [labels[i].text, qz((1 - u) * rollH)]];
      cv.userData.set({ lines });
      return i;
    }
    return { canvas: cv, show, box, textW };
  }

  // ---------------------------------------------------------------- the key light's move (globe key -> raking sheet key)
  function lightRig() {
    const M = spec.keyMove, key = lights.key;
    return {
      update(t, { t0, t1 }) {
        if (!key) return;
        const u = smoothstep(t0, t1, t);
        key.position.set(M.from[0] + (M.to[0] - M.from[0]) * u, M.from[1] + (M.to[1] - M.from[1]) * u, M.from[2] + (M.to[2] - M.from[2]) * u);
        key.intensity = M.fromI + (M.toI - M.fromI) * u;
        key.updateMatrixWorld(); key.target.updateMatrixWorld();
      },
    };
  }

  const props = { backdrop, sheet, scissors, ghostGlobe, caption, lightRig };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: projectionPlan, motion: projectionPlan,
  };
}
