// styles/day-night-map/style.js — "Day-Night Map": a big wall map as a thick slab that carries its own day and night.
// The look lives in spec.js; every time and position lives in sun-plan.js (THREE-free planner, shared with the SCORE);
// the coastlines in world-outline.js (hand-typed lat/lon table, copied unchanged from flight-arcs). This file turns a
// plan into pictures:
//   - slab(): the slab body (navy lacquer edges), a raised cream margin with degree ticks around the print, the wall.
//   - print(plan): ONE displaced grid mesh (0.5 degree quads) carrying the equirectangular print. Land is raised with soft
//     mountain relief (height map painted once from the coastline table + hand-typed range lines, read back on the CPU,
//     positions and normals built once). A patched MeshStandardMaterial computes, per fragment, the exact sine of the
//     sun's elevation from (lat, lon) and the sub-solar point, and mixes a day print, a night print and the dusk tint.
//   - cityLights(plan, print): raised bead "bulbs" at ~70 real cities (one InstancedMesh) + soft additive halos; each
//     bead's level is the planner's continuous function of its own sun elevation (with a seeded twinkle).
//   - trail(plan, print): the flown route as a dotted line on the print behind the plane (one InstancedMesh).
//   - markers(plan, print): orange rings at the departure and arrival cities, popped in with their beats.
//   - plane(plan, print): a small white airliner model built from primitives, posed from plan.planeAt(t).
//   - lightRig(): re-aims the key light and its shadow frustum at the camera's target every frame.
//   - caption(labels): one bottom-left overlay plate; labels roll like a counter wheel (never two overprinted).
// Props never animate themselves: the scene calls update(t) from renderAt.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { smoothstep, clamp, hash01 } from "../../kit/time.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas } from "../../kit/canvas.js";
import * as sunPlan from "./sun-plan.js";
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
  const P = spec.palette, PR = spec.print;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const K = PR.k, MW = 360 * K, MH = 180 * K;

  // ---------------------------------------------------------------- equirectangular painters
  const X = (lon, W) => ((lon + 180) / 360) * W;
  const Y = (lat, H) => ((90 - lat) / 180) * H;
  function ring(x, pts, W, H) {
    pts.forEach(([lo, la], i) => (i ? x.lineTo(X(lo, W), Y(la, H)) : x.moveTo(X(lo, W), Y(la, H))));
    x.closePath();
  }
  /** coastline strokes, skipping the table's artificial edges (along lon +-180 and the south-pole closure) */
  function coastPath(x, pts, W, H) {
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      if ((Math.abs(a[0]) >= 180 && Math.abs(b[0]) >= 180) || (a[1] <= -89.9 && b[1] <= -89.9)) continue;
      x.moveTo(X(a[0], W), Y(a[1], H)); x.lineTo(X(b[0], W), Y(b[1], H));
    }
  }
  function graticule(x, W, H, color, alpha, width, eqAlpha, eqWidth) {
    const g = PR.graticule;
    x.save(); x.strokeStyle = color;
    for (let lon = -180 + g.step; lon < 180; lon += g.step) {
      x.globalAlpha = alpha; x.lineWidth = width;
      x.beginPath(); x.moveTo(X(lon, W), 0); x.lineTo(X(lon, W), H); x.stroke();
    }
    for (let lat = -90 + g.step; lat < 90; lat += g.step) {
      const eq = lat === 0;
      x.globalAlpha = eq ? eqAlpha : alpha; x.lineWidth = eq ? eqWidth : width;
      x.beginPath(); x.moveTo(0, Y(lat, H)); x.lineTo(W, Y(lat, H)); x.stroke();
    }
    x.restore();
  }
  function paintDay() {
    const [W, H] = PR.dayTexture;
    const c = newCanvas(W, H), x = c.getContext("2d");
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, P.oceanPole); g.addColorStop(0.3, P.ocean); g.addColorStop(0.7, P.ocean); g.addColorStop(1, P.oceanPole);
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    for (const l of LAND) { x.fillStyle = P.lands[LAND_GROUP[l.name] ?? "islandsEU"]; x.beginPath(); ring(x, l.pts, W, H); x.fill(); }
    for (const w of WATER) { x.fillStyle = P.ocean; x.beginPath(); ring(x, w.pts, W, H); x.fill(); }
    x.save(); x.strokeStyle = P.coast; x.lineWidth = PR.coastWidth; x.lineJoin = "round"; x.lineCap = "round"; x.globalAlpha = 0.7;
    x.beginPath(); for (const l of LAND) coastPath(x, l.pts, W, H); for (const w of WATER) coastPath(x, w.pts, W, H); x.stroke(); x.restore();
    const gr = PR.graticule;
    graticule(x, W, H, P.grid, gr.alpha, gr.width, gr.equatorAlpha, gr.equatorWidth);
    return c;
  }
  function paintNight() {
    const [W, H] = PR.nightTexture, s = W / PR.dayTexture[0];
    const c = newCanvas(W, H), x = c.getContext("2d");
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, P.nightOceanPole); g.addColorStop(0.3, P.nightOcean); g.addColorStop(0.7, P.nightOcean); g.addColorStop(1, P.nightOceanPole);
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = P.nightLand;
    for (const l of LAND) { x.beginPath(); ring(x, l.pts, W, H); x.fill(); }
    for (const w of WATER) { x.fillStyle = P.nightOcean; x.beginPath(); ring(x, w.pts, W, H); x.fill(); }
    const gr = PR.graticule;
    graticule(x, W, H, P.nightGrid, gr.nightAlpha, gr.width * s, Math.min(1, gr.nightAlpha * 1.4), gr.equatorWidth * s);
    x.save(); x.strokeStyle = P.nightCoast; x.lineWidth = PR.nightCoastWidth; x.lineJoin = "round"; x.lineCap = "round"; x.globalAlpha = 0.8;
    x.beginPath(); for (const l of LAND) coastPath(x, l.pts, W, H); for (const w of WATER) coastPath(x, w.pts, W, H); x.stroke(); x.restore();
    return c;
  }
  function paintMask() {
    const [W, H] = PR.maskTexture;
    const c = newCanvas(W, H), x = c.getContext("2d");
    x.fillStyle = "#000"; x.fillRect(0, 0, W, H);
    x.fillStyle = "rgb(255,0,0)";
    for (const l of LAND) { x.beginPath(); ring(x, l.pts, W, H); x.fill(); }
    x.fillStyle = "#000"; for (const w of WATER) { x.beginPath(); ring(x, w.pts, W, H); x.fill(); }
    x.globalCompositeOperation = "lighter";
    x.strokeStyle = "rgb(0,255,0)"; x.lineWidth = PR.coastWidth * (W / PR.dayTexture[0]) * 1.1; x.lineJoin = "round"; x.lineCap = "round";
    x.beginPath(); for (const l of LAND) coastPath(x, l.pts, W, H); for (const w of WATER) coastPath(x, w.pts, W, H); x.stroke();
    x.globalCompositeOperation = "source-over";
    return c;
  }
  /** height map: land plateau + ranges clipped to land, blurred; read back as a Float32 grid in metres */
  function bakeHeights() {
    const [W, H] = PR.heightTexture, R = PR.relief;
    const a = newCanvas(W, H), x = a.getContext("2d");
    x.fillStyle = "#000"; x.fillRect(0, 0, W, H);
    const landLv = R.land / (R.land + R.mountains);
    const lv = Math.round(255 * landLv);
    x.fillStyle = `rgb(${lv},${lv},${lv})`;
    for (const l of LAND) { x.beginPath(); ring(x, l.pts, W, H); x.fill(); }
    x.fillStyle = "#000"; for (const w of WATER) { x.beginPath(); ring(x, w.pts, W, H); x.fill(); }
    // ranges on their own canvas, clipped to land, then added
    const m = newCanvas(W, H), y = m.getContext("2d");
    y.fillStyle = "#000"; y.fillRect(0, 0, W, H);
    y.lineCap = "round"; y.lineJoin = "round";
    y.filter = `blur(${(W / 360) * 1.6}px)`;
    for (const r of spec.mountains) {
      const v = Math.round(255 * (1 - landLv) * r.h);
      y.strokeStyle = `rgb(${v},${v},${v})`; y.lineWidth = r.w * (W / 360);
      y.beginPath(); r.pts.forEach(([lo, la], i) => (i ? y.lineTo(X(lo, W), Y(la, H)) : y.moveTo(X(lo, W), Y(la, H)))); y.stroke();
    }
    y.filter = "none";
    y.globalCompositeOperation = "destination-in";
    const lm = newCanvas(W, H), lx = lm.getContext("2d");
    lx.fillStyle = "#fff"; for (const l of LAND) { lx.beginPath(); ring(lx, l.pts, W, H); lx.fill(); }
    lx.globalCompositeOperation = "destination-out"; for (const w of WATER) { lx.beginPath(); ring(lx, w.pts, W, H); lx.fill(); }
    y.drawImage(lm, 0, 0);
    y.globalCompositeOperation = "source-over";
    x.globalCompositeOperation = "lighter"; x.drawImage(m, 0, 0); x.globalCompositeOperation = "source-over";
    const b = newCanvas(W, H), z = b.getContext("2d");
    z.fillStyle = "#000"; z.fillRect(0, 0, W, H);
    z.filter = `blur(${R.blur}px)`; z.drawImage(a, 0, 0); z.filter = "none";
    const px = z.getImageData(0, 0, W, H).data;
    const hgt = new Float32Array(W * H), top = R.land + R.mountains;
    for (let i = 0; i < W * H; i++) hgt[i] = (px[4 * i] / 255) * top;
    return { W, H, hgt };
  }

  let printCache = null;
  function prints() {
    if (printCache) return printCache;
    const day = new THREE.CanvasTexture(paintDay());
    day.colorSpace = THREE.SRGBColorSpace; day.anisotropy = 8;
    const night = new THREE.CanvasTexture(paintNight());
    night.colorSpace = THREE.SRGBColorSpace; night.anisotropy = 8;
    const mask = new THREE.CanvasTexture(paintMask());
    mask.colorSpace = THREE.NoColorSpace; mask.anisotropy = 4;
    for (const tx of [day, night, mask]) stage.renderer.initTexture(tx);
    printCache = { day, night, mask, heights: bakeHeights() };
    return printCache;
  }

  // ---------------------------------------------------------------- slab, margin and wall
  function slab() {
    const M = spec.margin, SL = spec.slab;
    const OW = MW + 2 * M.w, OH = MH + 2 * M.h;
    const root = new THREE.Group(); root.name = "slab";
    const body = new THREE.Mesh(new RoundedBoxGeometry(OW, OH, SL.depth, 3, SL.radius), materials.slab);
    body.name = "slabBody"; body.position.z = -SL.depth / 2; body.castShadow = true; body.receiveShadow = true;
    root.add(body);
    // the margin: a raised frame (rect with a rect hole), bevelled, printed with ticks
    const [TW, TH] = M.texture;
    const c = newCanvas(TW, TH), x = c.getContext("2d");
    const sx = TW / OW, sy = TH / OH;
    const fx = (wx) => (wx + OW / 2) * sx, fy = (wy) => (OH / 2 - wy) * sy;
    x.fillStyle = P.margin; x.fillRect(0, 0, TW, TH);
    x.strokeStyle = P.marginInk; x.fillStyle = P.marginInk;
    const ins = M.rule.inset;
    x.lineWidth = M.rule.width * sx;
    x.strokeRect(fx(-MW / 2 - ins), fy(MH / 2 + ins), (MW + 2 * ins) * sx, (MH + 2 * ins) * sy);
    x.lineWidth = M.rule.width * 0.5 * sx;
    x.strokeRect(fx(-OW / 2 + ins), fy(OH / 2 - ins), (OW - 2 * ins) * sx, (OH - 2 * ins) * sy);
    const T = M.tick;
    x.lineWidth = T.width * sx; x.lineCap = "butt";
    for (let lon = -180; lon <= 180; lon += T.every) {
      const L = lon % T.major === 0 ? T.majorLen : T.len, wx = lon * K;
      x.beginPath(); x.moveTo(fx(wx), fy(MH / 2 + ins)); x.lineTo(fx(wx), fy(MH / 2 + ins + L)); x.stroke();
      x.beginPath(); x.moveTo(fx(wx), fy(-MH / 2 - ins)); x.lineTo(fx(wx), fy(-MH / 2 - ins - L)); x.stroke();
    }
    for (let lat = -90; lat <= 90; lat += T.every) {
      const L = (lat % T.major === 0 ? T.majorLen : T.len) * 0.75, wy = lat * K;
      x.beginPath(); x.moveTo(fx(-MW / 2 - ins), fy(wy)); x.lineTo(fx(-MW / 2 - ins - L), fy(wy)); x.stroke();
      x.beginPath(); x.moveTo(fx(MW / 2 + ins), fy(wy)); x.lineTo(fx(MW / 2 + ins + L), fy(wy)); x.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    tex.repeat.set(1 / OW, 1 / OH); tex.offset.set(0.5, 0.5);
    stage.renderer.initTexture(tex);
    const bv = M.bevel;
    const outer = new THREE.Shape([[-OW / 2 + bv, -OH / 2 + bv], [OW / 2 - bv, -OH / 2 + bv], [OW / 2 - bv, OH / 2 - bv], [-OW / 2 + bv, OH / 2 - bv]].map(([a, b]) => new THREE.Vector2(a, b)));
    const hole = new THREE.Path([[-MW / 2 - bv, -MH / 2 - bv], [-MW / 2 - bv, MH / 2 + bv], [MW / 2 + bv, MH / 2 + bv], [MW / 2 + bv, -MH / 2 - bv]].map(([a, b]) => new THREE.Vector2(a, b)));
    outer.holes.push(hole);
    const mg = new THREE.ExtrudeGeometry(outer, { depth: Math.max(0.001, M.height - 2 * bv), bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelSegments: 2, curveSegments: 1 });
    const mm = materials.margin.clone(); mm.map = tex; mm.name = "margin";
    const margin = new THREE.Mesh(mg, mm);
    margin.name = "margin"; margin.position.z = bv; margin.castShadow = true; margin.receiveShadow = true;
    root.add(margin);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(spec.wall.w, spec.wall.h), materials.wall);
    wall.name = "wall"; wall.position.z = -SL.depth - SL.wallGap; wall.receiveShadow = true;
    root.add(wall);
    stage.scene.add(root);
    return { root, outer: [OW, OH] };
  }

  // ---------------------------------------------------------------- the print: displaced grid + day/night shader
  function print(plan) {
    const T = prints(), HT = T.heights;
    const [NL, NP] = PR.grid, BD = spec.band;
    /** bilinear height (m) at lon, lat, tapered to 0 within 3 degrees of the print's edges */
    function heightAt(lon, lat) {
      const u = ((lon + 180) / 360) * (HT.W - 1), v = ((90 - lat) / 180) * (HT.H - 1);
      const i = clamp(Math.floor(u), 0, HT.W - 2), j = clamp(Math.floor(v), 0, HT.H - 2), fu = clamp(u - i, 0, 1), fv = clamp(v - j, 0, 1);
      const h = HT.hgt, W = HT.W;
      const a = h[j * W + i], b = h[j * W + i + 1], c = h[(j + 1) * W + i], d = h[(j + 1) * W + i + 1];
      const e = Math.min(180 - Math.abs(lon), 90 - Math.abs(lat));
      return ((a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + d * fu) * fv) * smoothstep(0, 3, e);
    }
    const nV = (NL + 1) * (NP + 1);
    const pos = new Float32Array(nV * 3), nor = new Float32Array(nV * 3), uv = new Float32Array(nV * 2);
    const hs = new Float32Array(nV);
    for (let j = 0; j <= NP; j++) for (let i = 0; i <= NL; i++) {
      const v = j * (NL + 1) + i, lon = -180 + (360 * i) / NL, lat = -90 + (180 * j) / NP;
      hs[v] = heightAt(lon, lat);
      pos[3 * v] = lon * K; pos[3 * v + 1] = lat * K; pos[3 * v + 2] = PR.lift + hs[v];
      uv[2 * v] = i / NL; uv[2 * v + 1] = j / NP;
    }
    const dx = (360 / NL) * K, dy = (180 / NP) * K;
    for (let j = 0; j <= NP; j++) for (let i = 0; i <= NL; i++) {
      const v = j * (NL + 1) + i;
      const hl = hs[j * (NL + 1) + Math.max(0, i - 1)], hr = hs[j * (NL + 1) + Math.min(NL, i + 1)];
      const hd = hs[Math.max(0, j - 1) * (NL + 1) + i], hu = hs[Math.min(NP, j + 1) * (NL + 1) + i];
      const gx = (hr - hl) / (dx * (i > 0 && i < NL ? 2 : 1)), gy = (hu - hd) / (dy * (j > 0 && j < NP ? 2 : 1));
      const l = Math.hypot(gx, gy, 1);
      nor[3 * v] = -gx / l; nor[3 * v + 1] = -gy / l; nor[3 * v + 2] = 1 / l;
    }
    const idx = new Uint32Array(NL * NP * 6);
    let q = 0;
    for (let j = 0; j < NP; j++) for (let i = 0; i < NL; i++) {
      const a = j * (NL + 1) + i, b = a + 1, c = a + NL + 1, d = c + 1;
      idx[q++] = a; idx[q++] = b; idx[q++] = d; idx[q++] = a; idx[q++] = d; idx[q++] = c;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();

    const col = (h) => new THREE.Color(h);
    const U = {
      uNight: { value: T.night }, uMask: { value: T.mask },
      uSunLon: { value: 0 }, uSinD: { value: Math.sin(plan.decl * D2R) }, uCosD: { value: Math.cos(plan.decl * D2R) },
      uDayAt: { value: BD.day }, uNightAt: { value: BD.night }, uBandC: { value: BD.center ?? 0 }, uBandW: { value: BD.width }, uBandWd: { value: BD.widthDay ?? BD.width }, uBandK: { value: BD.strength },
      uPinkAt: { value: BD.pinkAt }, uWarmAt: { value: BD.warmAt }, uGlow: { value: BD.glow }, uCoastKeep: { value: BD.coastKeep },
      uOW: { value: col(P.duskOceanWarm) }, uOP: { value: col(P.duskOceanPink) }, uLW: { value: col(P.duskLandWarm) }, uLP: { value: col(P.duskLandPink) },
    };
    const mat = materials.print.clone();
    mat.name = "print";
    Object.assign(mat, { map: T.day, envMap: stage.scene.environment ?? null, envMapIntensity: 0.35 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
          uniform sampler2D uNight; uniform sampler2D uMask;
          uniform float uSunLon; uniform float uSinD; uniform float uCosD;
          uniform float uDayAt; uniform float uNightAt; uniform float uBandC; uniform float uBandW; uniform float uBandWd; uniform float uBandK;
          uniform float uPinkAt; uniform float uWarmAt; uniform float uGlow; uniform float uCoastKeep;
          uniform vec3 uOW; uniform vec3 uOP; uniform vec3 uLW; uniform vec3 uLP;`)
        .replace("#include <map_fragment>", `
          vec3 dayC = texture2D(map, vMapUv).rgb;
          vec3 nightC = texture2D(uNight, vMapUv).rgb;
          vec4 mk = texture2D(uMask, vMapUv);
          float latR = (vMapUv.y - 0.5) * PI;
          float lonR = (vMapUv.x - 0.5) * 2.0 * PI;
          // exact: sine of the sun's elevation at this point of the map
          float se = sin(latR) * uSinD + cos(latR) * uCosD * cos(lonR - uSunLon);
          float dayK = smoothstep(uNightAt, uDayAt, se);
          vec3 base = mix(nightC, dayC, dayK);
          float gW = smoothstep(uPinkAt, uWarmAt, se);
          vec3 dusk = mix(mix(uOP, uOW, gW), mix(uLP, uLW, gW), mk.r);
          float bd = se - uBandC, bw = mix(uBandW, uBandWd, step(0.0, bd));
          float band = exp(-(bd * bd) / (bw * bw));
          vec3 dnCol = mix(base, dusk, band * uBandK);
          dnCol *= 1.0 - uCoastKeep * mk.g * band;
          diffuseColor.rgb *= dnCol;
          vec3 duskGlow = dusk * band * uGlow;`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          totalEmissiveRadiance += duskGlow;`);
    };
    mat.customProgramCacheKey = () => "day-night-map-print";
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = "print"; mesh.castShadow = true; mesh.receiveShadow = true;
    stage.scene.add(mesh);
    return {
      mesh, U, heightAt,
      surfaceZ: (lon, lat) => PR.lift + heightAt(lon, lat),
      update(t) { U.uSunLon.value = plan.sunLon(t) * D2R; },
    };
  }

  // ---------------------------------------------------------------- city lights: beads + halos
  function haloTexture() {
    const n = 128, c = newCanvas(n, n), x = c.getContext("2d");
    const g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.18, "rgba(255,255,255,0.55)");
    g.addColorStop(0.45, "rgba(255,255,255,0.14)"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, n, n);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace;
    stage.renderer.initTexture(t);
    return t;
  }
  function cityLights(plan, pr) {
    const C = spec.cities, cs = plan.cities, n = cs.length;
    const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }), n);
    beads.name = "cityBeads"; beads.castShadow = false; beads.receiveShadow = false; beads.frustumCulled = false;
    const hm = new THREE.MeshBasicMaterial({ map: haloTexture(), color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    hm.name = "cityHalo";
    const halos = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), hm, n);
    halos.name = "cityHalos"; halos.frustumCulled = false; halos.renderOrder = 2;
    const on = new THREE.Color(P.cityOn), off = new THREE.Color(P.cityOff), halo = new THREE.Color(P.halo);
    const base = cs.map((c) => [c.x, c.y, pr.surfaceZ(c.lon, c.lat) + C.lift]);
    const tw = cs.map((c, i) => ({ w: 2.2 + 3.0 * hash01(i, 11), ph: 6.283 * hash01(i, 12) }));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), cc = new THREE.Color();
    beads.setColorAt(0, off); halos.setColorAt(0, halo);
    stage.scene.add(beads, halos);
    return {
      beads, halos,
      update(t) {
        for (let i = 0; i < n; i++) {
          const lv = plan.cityLevel(cs[i], t);
          const tw1 = 1 + C.twinkle * Math.sin(tw[i].w * t + tw[i].ph) * lv;
          const r = C.radius * (C.offScale + (1 - C.offScale) * lv);
          p.set(base[i][0], base[i][1], base[i][2] + r * C.flatten * 0.5);
          s.set(r, r, r * C.flatten);
          beads.setMatrixAt(i, m4.compose(p, q, s));
          cc.copy(off).multiplyScalar(C.offLevel * (1 - lv)).add(on.clone().multiplyScalar(C.onStrength * lv * tw1));
          beads.setColorAt(i, cc);
          const hs = C.halo * (0.6 + 0.4 * lv) * Math.max(1e-4, lv);
          p.set(base[i][0], base[i][1], base[i][2] + r * C.flatten + 0.002);
          s.set(hs, hs, 1);
          halos.setMatrixAt(i, m4.compose(p, q, s));
          cc.copy(halo).multiplyScalar(C.haloStrength * lv * tw1);
          halos.setColorAt(i, cc);
        }
        beads.instanceMatrix.needsUpdate = true; beads.instanceColor.needsUpdate = true;
        halos.instanceMatrix.needsUpdate = true; halos.instanceColor.needsUpdate = true;
      },
    };
  }

  // ---------------------------------------------------------------- the flown route: dots on the print
  function trail(plan, pr) {
    const TR = spec.trail;
    // dots at equal map spacing along the route table
    const R = plan.route, pts = [];
    let acc = 0, next = 0;
    for (let i = 0; i <= R.n; i++) {
      if (i > 0) acc += Math.hypot((R.lon[i] - R.lon[i - 1]) * K, (R.lat[i] - R.lat[i - 1]) * K);
      if (acc >= next) { pts.push({ f: i / R.n, s: acc, lon: R.lon[i], lat: R.lat[i] }); next += TR.spacing; }
    }
    const total = acc;
    const geo = new THREE.CylinderGeometry(1, 1, 1, 16); geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: P.trail }); mat.name = "trail";
    const mesh = new THREE.InstancedMesh(geo, mat, pts.length);
    mesh.name = "trail"; mesh.frustumCulled = false; mesh.castShadow = false;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(TR.radius, TR.radius, 0.002), p = new THREE.Vector3();
    pts.forEach((d, i) => { p.set(d.lon * K, d.lat * K, pr.surfaceZ(d.lon, d.lat) + TR.lift); mesh.setMatrixAt(i, m4.compose(p, q, s)); });
    mesh.count = 0;
    stage.scene.add(mesh);
    // map arc length at each route-table index (for the plane's position along the dots)
    const sTable = new Float64Array(R.n + 1);
    for (let i = 1; i <= R.n; i++) sTable[i] = sTable[i - 1] + Math.hypot((R.lon[i] - R.lon[i - 1]) * K, (R.lat[i] - R.lat[i - 1]) * K);
    return {
      mesh, total,
      update(t, gap = 0.16) {
        const f = plan.planeF(t), x = f * R.n, i = Math.min(R.n - 1, Math.floor(x));
        const sp = sTable[i] + (sTable[i + 1] - sTable[i]) * (x - i);
        let c = 0;
        while (c < pts.length && pts[c].s <= sp - gap) c++;
        mesh.count = t < plan.times.tRoll ? 0 : c;
      },
    };
  }

  // ---------------------------------------------------------------- city markers (departure / arrival rings)
  function markers(plan, pr) {
    const MK = spec.marker;
    const mk = (c) => {
      const g = new THREE.Group(); g.name = `marker-${c.name}`;
      const ringM = new THREE.Mesh(new THREE.TorusGeometry(MK.r, MK.tube, 12, 56), materials.marker);
      ringM.castShadow = true; g.add(ringM);
      g.position.set(c.lon * K, c.lat * K, pr.surfaceZ(c.lon, c.lat) + MK.tube);
      g.visible = false; stage.scene.add(g);
      return g;
    };
    const A = mk(plan.from), B = mk(plan.to);
    const outBack = (u) => 1 + 2.70158 * Math.pow(u - 1, 3) + 1.70158 * Math.pow(u - 1, 2);
    const pop = (g, t, t0) => {
      g.visible = t >= t0;
      g.scale.setScalar(Math.max(1e-4, t < t0 ? 0 : outBack(clamp((t - t0) / MK.pop))));
    };
    return { from: A, to: B, update(t, tFrom, tTo) { pop(A, t, tFrom); pop(B, t, tTo); } };
  }

  // ---------------------------------------------------------------- the plane model
  function wingShape(half, root, tip, sweep) {
    // top view, +x forward, +y left; symmetric planform, leading edge swept back by `sweep` at the tip
    const pts = [[root / 2, 0], [root / 2 - sweep, half], [root / 2 - sweep - tip, half], [-root / 2, 0], [root / 2 - sweep - tip, -half], [root / 2 - sweep, -half]];
    return new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
  }
  function planeModel() {
    const Q = spec.plane, L = Q.length, R = Q.radius;
    const g = new THREE.Group(); g.name = "planeModel";
    // fuselage: a lathe about +y, then turned to +x
    const prof = [];
    const N = 24;
    for (let i = 0; i <= N; i++) {
      const u = i / N, y = -L / 2 + u * L;
      // tail (u = 0) tapers to a third of the radius, the nose (u = 1) is a rounded cap
      const r = u < 0.2 ? R * (0.32 + 0.68 * Math.sin((u / 0.2) * Math.PI / 2)) : u > 0.86 ? R * Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.86) / 0.14, 2))) : R;
      prof.push(new THREE.Vector2(Math.max(0.0008, r), y));
    }
    prof[0].x = 0.0001; prof[N].x = 0.0001;
    const fus = new THREE.LatheGeometry(prof, 28);
    fus.rotateZ(-Math.PI / 2); // +y -> +x: the nose (high y) points forward
    const body = new THREE.Mesh(fus, materials.plane); body.castShadow = true; body.name = "fuselage";
    body.scale.set(1, 1, 0.92);
    g.add(body);
    const thick = 0.006;
    const extr = (shape, d) => { const e = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: true, bevelThickness: d * 0.3, bevelSize: d * 0.3, bevelSegments: 1, curveSegments: 1 }); e.translate(0, 0, -d / 2); return e; };
    const wing = new THREE.Mesh(extr(wingShape(Q.span / 2, 0.085, 0.026, 0.07), thick), materials.planeGrey);
    wing.position.set(0.005, 0, -0.004); wing.castShadow = true; wing.name = "wing"; g.add(wing);
    const tail = new THREE.Mesh(extr(wingShape(0.058, 0.04, 0.016, 0.03), thick * 0.8), materials.planeGrey);
    tail.position.set(-L / 2 + 0.03, 0, 0.004); tail.castShadow = true; tail.name = "tailplane"; g.add(tail);
    // fin: in the x-z plane, standing up (+z)
    const finS = new THREE.Shape([[0, 0], [0.055, 0], [0.012, 0.058], [-0.012, 0.058]].map(([a, b]) => new THREE.Vector2(a, b)));
    const fg = extr(finS, thick * 0.8); fg.rotateX(Math.PI / 2);
    const fin = new THREE.Mesh(fg, materials.planeAccent);
    fin.position.set(-L / 2 + 0.005, 0, R * 0.6); fin.castShadow = true; fin.name = "fin"; g.add(fin);
    for (const sgn of [1, -1]) {
      const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.009, 0.05, 18), materials.planeGrey);
      eng.rotation.z = -Math.PI / 2; eng.position.set(0.03, sgn * 0.058, -0.016); eng.castShadow = true; eng.name = "engine"; g.add(eng);
    }
    return g;
  }
  function plane(plan, pr) {
    const Q = spec.plane;
    const root = new THREE.Group(); root.name = "plane";
    const model = planeModel(); root.add(model);
    root.visible = false;
    stage.scene.add(root);
    const fwd = new THREE.Vector3(), up = new THREE.Vector3(), left = new THREE.Vector3(), m4 = new THREE.Matrix4();
    function groundZ(st) {
      // the highest surface under the plane's footprint (it sits level on slopes)
      const hx = st.heading[0], hy = st.heading[1], r = 0.12 / K;
      let h = 0;
      for (const [a, b] of [[0, 0], [hx, hy], [-hx, -hy], [-hy, hx], [hy, -hx]]) h = Math.max(h, pr.heightAt(st.lon + a * r, st.lat + b * r));
      return PR.lift + h + Q.ground;
    }
    return {
      root,
      update(t, cam) {
        const st = plan.planeAt(t);
        root.visible = st.visible && st.pop > 0;
        if (!root.visible) { root.scale.setScalar(1e-4); return st; }
        const z = groundZ(st) + (Q.cruise - groundZ(st)) * st.air;
        const pitch = clamp(st.climb * Q.pitchGain, -0.3, 0.3);
        fwd.set(st.heading[0], st.heading[1], 0).normalize();
        up.set(0, 0, 1);
        const f2 = fwd.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(up, Math.sin(pitch));
        const u2 = up.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(fwd, -Math.sin(pitch));
        left.crossVectors(u2, f2).normalize();
        m4.makeBasis(f2, left, u2);
        root.quaternion.setFromRotationMatrix(m4);
        root.position.set(st.x, st.y, z);
        const cd = cam ? Math.hypot(cam.pos[0] - cam.target[0], cam.pos[1] - cam.target[1], cam.pos[2] - cam.target[2]) : Q.wideFrom;
        const ws = 1 + (Q.wideScale - 1) * smoothstep(Q.wideFrom, Q.wideTo, cd);
        root.scale.setScalar(Math.max(1e-4, st.pop * ws));
        return { ...st, z };
      },
    };
  }

  // ---------------------------------------------------------------- key light follows the view (shadow frustum)
  function lightRig() {
    const key = lights.key, S = spec.shadow;
    const kp = spec.lights.find((l) => l.id === "key").position;
    const dir = new THREE.Vector3(kp[0], kp[1], kp[2]).normalize();
    return {
      update(cam) {
        if (!key) return;
        const tgt = cam.target;
        key.position.set(tgt[0] + dir.x * S.dist, tgt[1] + dir.y * S.dist, tgt[2] + dir.z * S.dist);
        key.target.position.set(tgt[0], tgt[1], tgt[2]);
        const d = Math.hypot(cam.pos[0] - tgt[0], cam.pos[1] - tgt[1], cam.pos[2] - tgt[2]);
        const viewW = 2 * d * Math.tan((cam.fov * D2R) / 2) * (16 / 9);
        const e = clamp(viewW * S.extentK, S.min, S.max);
        const sc = key.shadow.camera;
        sc.left = sc.bottom = -e; sc.right = sc.top = e; sc.near = 0.5; sc.far = S.dist + 8;
        sc.updateProjectionMatrix();
        key.updateMatrixWorld(); key.target.updateMatrixWorld();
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
      x.shadowColor = "rgba(14, 20, 36, 0.38)"; x.shadowBlur = 18; x.shadowOffsetY = 5;
      x.fillStyle = P.plate; x.beginPath(); x.roundRect(m, m, w, h, Q.radius); x.fill();
      x.restore();
      x.fillStyle = P.plateAccent; x.beginPath(); x.roundRect(m, m, Q.accentW + Q.radius, h, [Q.radius, 0, 0, Q.radius]); x.fill();
      x.fillStyle = P.plate; x.fillRect(m + Q.accentW, m, Q.radius, h);
      x.save();
      x.beginPath(); x.rect(m + Q.accentW, m + 6, w - Q.accentW - 6, h - 12); x.clip();
      x.font = font; x.fillStyle = P.plateText; x.textAlign = "left"; x.textBaseline = "middle";
      const tx = m + Q.accentW + Q.padX, ty = m + h / 2 + 2;
      for (const [s, dy] of st.lines ?? []) x.fillText(s, tx, ty + dy);
      x.restore();
    }, { upload: true, willReadFrequently: true });
    cv.renderOrder = 10;
    cv.userData.place(Q.x - m, Q.y - m);
    cv.userData.opacity(1);
    const box = { x: Q.x, y: Q.y, w, h };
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

  const props = { slab, print, cityLights, trail, markers, plane, lightRig, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: sunPlan, motion: sunPlan,
  };
}
