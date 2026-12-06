// styles/sandcastle/style.js — "Sandcastle" (style contract, kit-api §3).
//
// The beach is ONE height field (a grid dense where the action is, coarse outside) rewritten from the plan (mould.js)
// every frame: the dry heap, scoops, the moat, the tide's mound; per-vertex wetness turns pale dry sand into damp and
// glossy wet sand (an onBeforeCompile roughness hook), and a foam line follows the water. The water is a flat sheet at
// the planned level on the same grid, coloured and faded by its depth over the sand. Moulded pieces (towers from the
// bucket, walls) are real meshes so their edges stay crisp; the tide slumps them with a closed-form squash/bulge/sag and
// they hand over to the mound. Tools (bucket, spade) follow keyed poses from the plan. Nothing here animates itself:
// every prop has userData.update(t) or set(state), called from renderAt.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { liveTube } from "../../kit/paths.js";
import { fbm2 } from "../../kit/noise.js";
import { clamp, ease, smoothstep } from "../../kit/time.js";
import * as mould from "./mould.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const col = (hex) => new THREE.Color(hex); // linear working colour

/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };

  // ---------------------------------------------------------------- the beach + the water (one grid)
  function beach(plan) {
    const G = mould.BEACH.grid;
    const xs = mould.gridAxis(G.x[0], G.x[1], G.denseX[0], G.denseX[1], G.h, G.grow);
    const zs = mould.gridAxis(G.z[0], G.z[1], G.denseZ[0], G.denseZ[1], G.h, G.grow);
    const nx = xs.length, nz = zs.length, N = nx * nz;
    const pos = new Float32Array(N * 3), colr = new Float32Array(N * 3), wetA = new Float32Array(N);
    const wpos = new Float32Array(N * 3), wcol = new Float32Array(N * 4), wnor = new Float32Array(N * 3);
    const B = new Float32Array(N), N1 = new Float32Array(N), N2 = new Float32Array(N), H = new Float32Array(N);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const v = j * nx + i, x = xs[i], z = zs[j];
      B[v] = mould.base(x, z);
      N1[v] = clamp((fbm2(x * 9 + 40, z * 9 + 40, { seed: 136, octaves: 3 }) - 0.2) / 0.6);
      N2[v] = clamp((fbm2(x * 22 + 7, z * 22 + 3, { seed: 137, octaves: 3 }) - 0.2) / 0.6);
      pos[v * 3] = x; pos[v * 3 + 2] = z; pos[v * 3 + 1] = B[v];
      wpos[v * 3] = x; wpos[v * 3 + 2] = z; wnor[v * 3 + 1] = 1;
    }
    const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
    let q = 0;
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colr, 3));
    geo.setAttribute("aWet", new THREE.BufferAttribute(wetA, 1));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    const BS = spec.beach;
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: BS.roughDry, metalness: 0 });
    sandMat.name = "sand";
    sandMat.onBeforeCompile = (sh) => {
      sh.uniforms.uRoughWet = { value: BS.roughWet };
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aWet;\nvarying float vWet;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWet = aWet;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vWet;\nuniform float uRoughWet;")
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, uRoughWet, smoothstep(0.62, 1.0, vWet));");
    };
    sandMat.customProgramCacheKey = () => "sandcastle-sand";
    const ground = new THREE.Mesh(geo, sandMat);
    ground.receiveShadow = true; ground.name = "beach"; ground.frustumCulled = false;

    const wgeo = new THREE.BufferGeometry();
    wgeo.setAttribute("position", new THREE.BufferAttribute(wpos, 3));
    wgeo.setAttribute("normal", new THREE.BufferAttribute(wnor, 3));
    wgeo.setAttribute("color", new THREE.BufferAttribute(wcol, 4));
    wgeo.setIndex(new THREE.BufferAttribute(idx, 1));
    const W = spec.water;
    const waterMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, transparent: true, roughness: W.roughness, metalness: 0, depthWrite: false });
    waterMat.name = "water";
    const water = new THREE.Mesh(wgeo, waterMat);
    water.renderOrder = 3; water.name = "water"; water.frustumCulled = false;

    const g = new THREE.Group(); g.name = "beachGroup";
    g.add(ground, water);
    const cFresh = col(P.sandFresh), cDry = col(P.sandDry), cDamp = col(P.sandDamp), cWet = col(P.sandWet), cFoam = col(P.foam);
    const cSh = col(P.waterShallow), cDeep = col(P.waterDeep);
    const out = [0, 0, 0, 0];
    const posAttr = geo.attributes.position, colAttr = geo.attributes.color, wetAttr = geo.attributes.aWet, wcolAttr = wgeo.attributes.color;
    g.userData = {
      ground, water, xs, zs,
      heightAt: (v) => H[v],
      /** update(t): heights, wetness, foam and the water sheet, all from plan.stateAt(t) */
      update(t) {
        const st = plan.stateAt(t);
        const pcs = plan.pieces;
        for (let j = 0, v = 0; j < nz; j++) {
          const z = zs[j];
          for (let i = 0; i < nx; i++, v++) {
            mould.groundSample(xs[i], z, B[v], N1[v], N2[v], st, pcs, out);
            const h = out[0], w = out[1], f = out[2];
            H[v] = h; pos[v * 3 + 1] = h; wetA[v] = w;
            // dry -> damp (w = .55) -> wet (1), mottled; foam on top
            let r, gg, b;
            if (w < 0.55) { const u = w / 0.55, fr = out[3]; r = cDry.r + (cFresh.r - cDry.r) * fr; gg = cDry.g + (cFresh.g - cDry.g) * fr; b = cDry.b + (cFresh.b - cDry.b) * fr; r += (cDamp.r - r) * u; gg += (cDamp.g - gg) * u; b += (cDamp.b - b) * u; }
            else if (false) { const u = w / 0.55; r = cDry.r + (cDamp.r - cDry.r) * u; gg = cDry.g + (cDamp.g - cDry.g) * u; b = cDry.b + (cDamp.b - cDry.b) * u; }
            else { const u = (w - 0.55) / 0.45; r = cDamp.r + (cWet.r - cDamp.r) * u; gg = cDamp.g + (cWet.g - cDamp.g) * u; b = cDamp.b + (cWet.b - cDamp.b) * u; }
            const m = 1 + BS.mottle * (N1[v] - 0.5) * 2;
            r *= m; gg *= m; b *= m;
            const ff = Math.min(1, f);
            colr[v * 3] = r + (cFoam.r - r) * ff; colr[v * 3 + 1] = gg + (cFoam.g - gg) * ff; colr[v * 3 + 2] = b + (cFoam.b - b) * ff;
            // water over this vertex
            const d = st.level - h;
            let a = W.alpha * smoothstep(-0.001, W.shallowDepth, d);
            const k = smoothstep(0.01, W.deepDepth, d);
            let wr = cSh.r + (cDeep.r - cSh.r) * k, wg = cSh.g + (cDeep.g - cSh.g) * k, wb = cSh.b + (cDeep.b - cSh.b) * k;
            const fd = (d - 0.005) / (W.foamDepth * (1 + 1.2 * st.surge));
            const wf = d > -0.002 ? Math.exp(-fd * fd) * (0.5 + 0.5 * N2[v]) * (0.75 + 0.5 * st.surge) : 0;
            const wfc = Math.min(1, wf);
            wr += (1 - wr) * wfc; wg += (1 - wg) * wfc; wb += (1 - wb) * wfc;
            a = Math.max(a, 0.95 * wfc);
            wcol[v * 4] = wr; wcol[v * 4 + 1] = wg; wcol[v * 4 + 2] = wb; wcol[v * 4 + 3] = a;
          }
        }
        posAttr.needsUpdate = true; colAttr.needsUpdate = true; wetAttr.needsUpdate = true; wcolAttr.needsUpdate = true;
        geo.computeVertexNormals();
        water.position.y = st.level;
        return st;
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- moulded pieces (crisp meshes) + slump
  function towerGeometry() {
    const T = mould.TOWER;
    const prof = [[0, -0.02], [T.r0 + 0.002, -0.02]];
    const rAt = (y) => T.r0 + (T.r1 - T.r0) * (y / T.body);
    for (let i = 0; i <= 20; i++) {
      const y = (T.body * i) / 20;
      let r = rAt(y);
      for (const yg of [0.07, 0.14]) r -= 0.0045 * Math.exp(-(((y - yg) / 0.006) ** 2));
      prof.push([r, y]);
    }
    prof.push([T.r1, T.body], [T.r1 - 0.004, T.body + 0.0005], [0, T.body + 0.0005]);
    let body = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 56);
    body.deleteAttribute("uv");
    body = mergeVertices(body, 1e-4);
    const parts = [body];
    const mh = T.h - T.body;
    for (let k = 0; k < T.merlons; k++) {
      const a = (k / T.merlons) * Math.PI * 2 + 0.3;
      const b = new THREE.BoxGeometry(0.044, mh + 0.002, 0.03, 2, 2, 2);
      b.deleteAttribute("uv");
      b.translate(0, T.body + mh / 2 - 0.001, T.r1 - 0.016);
      b.rotateY(a);
      parts.push(b);
    }
    const g = mergeGeometries(parts);
    g.computeVertexNormals();
    return g;
  }
  function wallGeometry() {
    const Wl = mould.WALL;
    const parts = [];
    const b = new THREE.BoxGeometry(Wl.len, Wl.h + 0.02, Wl.thick, 12, 4, 3);
    b.translate(0, (Wl.h + 0.02) / 2 - 0.02, 0);
    parts.push(b);
    for (let k = 0; k < Wl.merlons; k++) {
      const m = new THREE.BoxGeometry(0.06, Wl.merlon + 0.002, Wl.thick, 2, 2, 2);
      m.translate(-Wl.len / 2 + 0.07 + (k * (Wl.len - 0.14)) / (Wl.merlons - 1), Wl.h + Wl.merlon / 2 - 0.001, 0);
      parts.push(m);
    }
    const g = mergeGeometries(parts.map((p) => { p.deleteAttribute("uv"); return p; }));
    g.computeVertexNormals();
    return g;
  }
  /** slump(src, dst, s, kind): closed-form squash + bulge + sag of a piece's local vertices (s 0..1) */
  function slump(src, dst, s, kind) {
    const T = mould.TOWER, Wl = mould.WALL;
    const Hh = kind === "tower" ? T.h : Wl.h + Wl.merlon;
    for (let i = 0; i < src.length; i += 3) {
      let x = src[i], y = src[i + 1], z = src[i + 2];
      const top = kind === "tower" ? T.body : Wl.h;
      if (y > top) y = top + (y - top) * (1 - s) * (1 - s); // battlements melt first
      const yn = clamp(y / Hh);
      if (kind === "tower") {
        const rr = Math.min(1, Math.sqrt(x * x + z * z) / T.r0);
        const bul = 1 + s * (0.85 * (1 - yn) * (1 - yn) + 0.32);
        x *= bul; z *= bul;
        y = y * (1 - 0.78 * s) - s * (1 - 0.5 * s) * 0.6 * Hh * yn * rr * rr;
      } else {
        const zz = Math.min(1, Math.abs(z) / (Wl.thick / 2));
        z *= 1 + s * (1.4 * (1 - yn) * (1 - yn) + 0.45);
        x *= 1 + 0.1 * s;
        y = y * (1 - 0.74 * s) - s * 0.22 * Hh * yn * zz * zz;
      }
      y += s * (0.005 * Math.sin(37 * x + 29 * z) - 0.012);
      dst[i] = x; dst[i + 1] = Math.max(-0.03, y); dst[i + 2] = z;
    }
  }
  function castle(plan) {
    const g = new THREE.Group(); g.name = "castle";
    const sandMat = materials.castle.clone(); sandMat.name = "mouldedSand";
    const tg = towerGeometry(), wg = wallGeometry();
    const cDamp = col(P.sandDamp), cWet = col(P.sandWet);
    const items = plan.pieces.map((p) => {
      const src = p.kind === "tower" ? tg : wg;
      const geo = src.clone();
      const mesh = new THREE.Mesh(geo, sandMat);
      mesh.position.set(p.x, p.y, p.z); mesh.rotation.y = p.rot;
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = p.id;
      g.add(mesh);
      return { p, mesh, base: Float32Array.from(src.attributes.position.array), baseN: Float32Array.from(src.attributes.normal.array) };
    });
    // flag on the keep
    const flag = new THREE.Group(); flag.name = "flag";
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0045, 0.19, 10), materials.stick);
    stick.position.y = 0.095; stick.castShadow = true;
    const clothGeo = new THREE.PlaneGeometry(0.095, 0.058, 10, 4);
    clothGeo.translate(0.0475 + 0.003, 0.155, 0);
    const clothBase = Float32Array.from(clothGeo.attributes.position.array);
    const cloth = new THREE.Mesh(clothGeo, materials.flag); cloth.castShadow = true;
    flag.add(stick, cloth);
    g.add(flag);
    const keep = plan.pieces[0];
    g.userData = {
      items, flag,
      update(t, st) {
        const wetK = smoothstep(12.55, 13.4, t);
        sandMat.color.copy(cDamp).lerp(cWet, wetK);
        sandMat.roughness = 0.9 - 0.4 * wetK;
        items.forEach((it, i) => {
          const p = it.p;
          let vis = t >= p.t;
          let rise = 1;
          if (p.kind === "wall") rise = ease.outBack(clamp((t - p.t) / 0.34));
          const s = plan.slumpAt(i, t);
          if (s >= 0.995) vis = false;
          it.mesh.visible = vis && rise > 0.001;
          it.mesh.scale.set(1, Math.max(0.001, rise), 1);
          const pa = it.mesh.geometry.attributes.position, na = it.mesh.geometry.attributes.normal;
          if (s > 0) { slump(it.base, pa.array, s, p.kind); pa.needsUpdate = true; it.mesh.geometry.computeVertexNormals(); }
          else { pa.array.set(it.base); na.array.set(it.baseN); pa.needsUpdate = true; na.needsUpdate = true; }
        });
        // the flag: pops up on the keep, falls over with it and lies on the mound
        const F = plan.flagAt(t);
        flag.visible = F.scale > 0.001;
        flag.scale.setScalar(Math.max(0.001, F.scale));
        const s = F.slump;
        const top = mould.TOWER.body * (1 - 0.78 * s) - s * 0.012;
        const mound = st ? st.mounds[0] : 0;
        flag.position.set(keep.x + 0.02 * s, keep.y + Math.max(top, mound - 0.004), keep.z);
        flag.rotation.set(0, 0.35, -1.35 * ease.inOutSine(s));
        const ca = clothGeo.attributes.position;
        for (let i = 0; i < ca.count; i++) {
          const x = clothBase[i * 3], u = (x - 0.003) / 0.095;
          ca.array[i * 3 + 2] = 0.011 * u * Math.sin(u * 7 - t * 9) * (1 - 0.8 * s);
          ca.array[i * 3 + 1] = clothBase[i * 3 + 1] - 0.006 * u * u;
        }
        ca.needsUpdate = true;
        clothGeo.computeVertexNormals();
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- the bucket (origin = centre of its bottom)
  function bucket() {
    const Bk = mould.BUCKET;
    const outer = [[0, 0], [Bk.rBase - 0.006, 0], [Bk.rBase, 0.006]];
    for (let i = 1; i <= 18; i++) {
      const y = (Bk.depth * i) / 18;
      let r = Bk.rBase + (Bk.rOpen - Bk.rBase) * (y / Bk.depth);
      for (const yr of [0.07, 0.14]) r += 0.004 * Math.exp(-(((y - yr) / 0.007) ** 2));
      outer.push([r, y]);
    }
    const lip = [[Bk.rOpen + 0.007, Bk.depth + 0.002], [Bk.rOpen + 0.009, Bk.depth - 0.01], [Bk.rOpen + 0.002, Bk.depth - 0.014]];
    const inner = [[Bk.rOpen - Bk.wall, Bk.depth + 0.003], [Bk.rBase - Bk.wall, Bk.wall], [0, Bk.wall]];
    const prof = [...outer, ...lip.slice(0, 1), ...inner].map(([r, y]) => new THREE.Vector2(r, y));
    const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 64), materials.bucket);
    body.castShadow = true; body.receiveShadow = true; body.name = "bucketBody";
    const rim = new THREE.Mesh(new THREE.TorusGeometry(Bk.rOpen + 0.003, 0.0075, 10, 64), materials.bucket);
    rim.rotation.x = Math.PI / 2; rim.position.y = Bk.depth - 0.002; rim.castShadow = true;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(Bk.rOpen + 0.012, 0.0045, 8, 40, Math.PI), materials.bucketDark);
    handle.position.y = Bk.depth - 0.03; handle.rotation.x = -1.15; handle.castShadow = true;
    const lugs = [-1, 1].map((sx) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 14), materials.bucketDark);
      m.rotation.z = Math.PI / 2; m.position.set(sx * (Bk.rOpen + 0.006), Bk.depth - 0.03, 0); return m;
    });
    const fillMat = materials.castle.clone(); fillMat.name = "bucketFill";
    const fill = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.012, 40), fillMat);
    fill.receiveShadow = true;
    const g = new THREE.Group(); g.name = "bucket";
    g.add(body, rim, handle, ...lugs, fill);
    g.userData = {
      set(pose) {
        g.position.set(pose.p[0], pose.p[1], pose.p[2]);
        g.rotation.set(pose.r[0], pose.r[1], pose.r[2]);
        fill.visible = !!pose.fillOn && pose.fill > 0.001;
        const y = Bk.wall + (Bk.depth - Bk.wall - 0.004) * clamp(pose.fill);
        const r = Bk.rBase - Bk.wall + (Bk.rOpen - Bk.rBase) * (y / Bk.depth) - 0.001;
        fill.position.y = y - 0.006; fill.scale.set(r, 1, r);
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- the spade (origin = blade centre, rotation order YXZ)
  function spade() {
    const sh = new THREE.Shape();
    sh.moveTo(-0.056, 0.064); sh.lineTo(-0.056, -0.02);
    sh.quadraticCurveTo(-0.056, -0.066, 0, -0.07); sh.quadraticCurveTo(0.056, -0.066, 0.056, -0.02);
    sh.lineTo(0.056, 0.064); sh.lineTo(0.016, 0.076); sh.lineTo(-0.016, 0.076); sh.closePath();
    const bg = new THREE.ExtrudeGeometry(sh, { depth: 0.005, bevelEnabled: false, curveSegments: 12 });
    bg.translate(0, 0, -0.0025);
    const bp = bg.attributes.position;
    for (let i = 0; i < bp.count; i++) { const x = bp.getX(i); bp.setZ(i, bp.getZ(i) - 0.014 * (x / 0.056) ** 2); }
    bg.computeVertexNormals();
    const blade = new THREE.Mesh(bg, materials.blade); blade.castShadow = true; blade.receiveShadow = true;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.02, 0.03, 16), materials.blade);
    collar.position.y = 0.085; collar.castShadow = true;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.27, 14), materials.shaft);
    shaft.position.y = 0.235; shaft.castShadow = true;
    const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.07, 6, 12), materials.shaft);
    grip.rotation.z = Math.PI / 2; grip.position.y = 0.375; grip.castShadow = true;
    const clumpMat = materials.castle.clone(); clumpMat.name = "clump";
    const clump = new THREE.Mesh(new THREE.SphereGeometry(0.042, 20, 14), clumpMat);
    clump.position.set(0, -0.005, 0.022); clump.scale.set(1, 1.05, 0.55); clump.castShadow = true;
    const g = new THREE.Group(); g.name = "spade";
    g.rotation.order = "YXZ";
    g.add(blade, collar, shaft, grip, clump);
    g.userData = {
      set(pose) {
        g.visible = pose.visible;
        g.position.set(pose.p[0], pose.p[1], pose.p[2]);
        g.rotation.set(pose.r[0], pose.r[1], pose.r[2], "YXZ");
        clump.visible = pose.clump > 0.01;
        const k = Math.max(0.001, pose.clump);
        clump.scale.set(k, 1.05 * k, 0.55 * k);
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- small things: grains, drops, the pour
  function particles(plan) {
    const g = new THREE.Group(); g.name = "particles";
    const grainGeo = new THREE.IcosahedronGeometry(0.0062, 1);
    const grains = new THREE.InstancedMesh(grainGeo, materials.grain, plan.grains.length);
    grains.castShadow = true; grains.frustumCulled = false;
    const dropGeo = new THREE.IcosahedronGeometry(0.0065, 1);
    const drops = new THREE.InstancedMesh(dropGeo, materials.drop, plan.drops.length);
    drops.frustumCulled = false;
    const waterMat = new THREE.MeshPhysicalMaterial({ color: col(P.waterShallow), roughness: 0.06, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.88 });
    waterMat.name = "pour";
    const stream = liveTube(20, 12, 0.0095, waterMat);
    stream.castShadow = false;
    g.add(grains, drops, stream);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    g.userData = {
      update(t) {
        for (let i = 0; i < plan.grains.length; i++) {
          const s = plan.grainAt(i, t);
          if (s) { p.set(...s.p); sc.setScalar(Math.max(0.001, s.s)); } else { p.set(0, -5, 0); sc.setScalar(0.001); }
          m.compose(p, q, sc); grains.setMatrixAt(i, m);
        }
        grains.instanceMatrix.needsUpdate = true;
        for (let i = 0; i < plan.drops.length; i++) {
          const s = plan.dropAt(i, t);
          if (s) { p.set(...s.p); sc.setScalar(Math.max(0.001, s.s)); } else { p.set(0, -5, 0); sc.setScalar(0.001); }
          m.compose(p, q, sc); drops.setMatrixAt(i, m);
        }
        drops.instanceMatrix.needsUpdate = true;
        const st = plan.streamAt(t);
        stream.visible = !!st;
        if (st) {
          const pts = [];
          for (let i = 0; i < 20; i++) pts.push(plan.streamCurve(st.s0 + ((st.s1 - st.s0) * i) / 19));
          stream.userData.set(pts);
        }
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: fixed plate, one line, rolls
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const sizeFor = (s) => {
      mx.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const w = mx.measureText(s).width, avail = Q.w - 120;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(8,40,52,0.3)"; x.beginPath(); x.roundRect(ox + 4, oy + 9, pw, ph, 30); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 30); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 5; x.beginPath(); x.roundRect(ox + 2.5, oy + 2.5, pw - 5, ph - 5, 28); x.stroke();
      // accent: a tiny bucket-red dot and a sand dot either side of the text
      x.fillStyle = "#e8312a"; x.beginPath(); x.arc(ox + 40, oy + ph / 2, 10, 0, Math.PI * 2); x.fill();
      x.fillStyle = "#f1ddb0"; x.beginPath(); x.arc(ox + pw - 40, oy + ph / 2, 10, 0, Math.PI * 2); x.fill();
      x.save(); x.beginPath(); x.rect(ox + 60, oy + 8, pw - 120, ph - 16); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "center";
      const roll = ph * 0.9;
      const line = (s, size, dy) => { x.font = `${Q.weight} ${size}px ${Q.font}`; x.fillText(s, ox + pw / 2, oy + ph / 2 + size * 0.04 + dy); };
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

  // ---------------------------------------------------------------- macro inset: grains, then water bridges
  // anchor = [xPx, yPx] screen point on the heap the inset points to (computed by the scene from its camera keys)
  function inset(anchor) {
    const I = spec.inset;
    const X0 = 40, Y0 = 300, Wc = 1100, Hc = 600;
    const cx = I.cx - X0, cy = I.cy - Y0, R0 = I.r;
    const GR = [[-108, -92, 60], [14, -122, 57], [126, -66, 56], [-140, 28, 55], [-24, -6, 60], [98, 50, 58], [-88, 124, 52], [30, 116, 54], [150, 150, 44], [-176, -150, 40], [170, -170, 42]];
    const pairs = [];
    for (let i = 0; i < GR.length; i++) for (let j = i + 1; j < GR.length; j++) {
      const [ax, ay, ar] = GR[i], [bx, by, br] = GR[j];
      const gap = Math.hypot(bx - ax, by - ay) - ar - br;
      if (gap < 26) pairs.push([i, j]);
    }
    const mesh = screenCanvas(stage, Wc, Hc, (x, W, H, st) => {
      if (!st.on) return;
      const u = st.u, pull = 1 - 0.035 * u;
      const pt = (g) => [cx + g[0] * pull, cy + g[1] * pull, g[2]];
      // connector from the inset to the heap
      if (anchor) {
        const ax = anchor[0] - X0, ay = anchor[1] - Y0;
        const d = Math.hypot(ax - cx, ay - cy), nx = (ax - cx) / d, ny = (ay - cy) / d;
        x.strokeStyle = I.ring; x.lineWidth = 5; x.lineCap = "round";
        x.beginPath(); x.moveTo(cx + nx * (R0 + 6), cy + ny * (R0 + 6)); x.lineTo(ax - nx * 26, ay - ny * 26); x.stroke();
        x.lineWidth = 5; x.beginPath(); x.arc(ax, ay, 24, 0, Math.PI * 2); x.stroke();
        x.strokeStyle = I.edge; x.lineWidth = 2; x.beginPath(); x.arc(ax, ay, 28, 0, Math.PI * 2); x.stroke();
      }
      x.save();
      x.beginPath(); x.arc(cx, cy, R0, 0, Math.PI * 2); x.clip();
      const bgG = x.createRadialGradient(cx - 40, cy - 60, 20, cx, cy, R0);
      bgG.addColorStop(0, "#fff6e2"); bgG.addColorStop(1, "#ead3a4");
      x.fillStyle = bgG; x.fillRect(cx - R0, cy - R0, R0 * 2, R0 * 2);
      // water bridges first (grains are drawn over their ends)
      if (u > 0.01) {
        for (const [i, j] of pairs) {
          const [ax, ay, ar] = pt(GR[i]), [bx, by, br] = pt(GR[j]);
          const dx = bx - ax, dy = by - ay, dl = Math.hypot(dx, dy), ux = dx / dl, uy = dy / dl, vx = -uy, vy = ux;
          const al = 0.2 + 0.5 * u, mr = Math.min(ar, br);
          const A1 = [ax + ar * (Math.cos(al) * ux + Math.sin(al) * vx), ay + ar * (Math.cos(al) * uy + Math.sin(al) * vy)];
          const A2 = [ax + ar * (Math.cos(al) * ux - Math.sin(al) * vx), ay + ar * (Math.cos(al) * uy - Math.sin(al) * vy)];
          const B1 = [bx - br * (Math.cos(al) * ux - Math.sin(al) * vx), by - br * (Math.cos(al) * uy - Math.sin(al) * vy)];
          const B2 = [bx - br * (Math.cos(al) * ux + Math.sin(al) * vx), by - br * (Math.cos(al) * uy + Math.sin(al) * vy)];
          const mx0 = (ax + ar * ux + bx - br * ux) / 2, my0 = (ay + ar * uy + by - br * uy) / 2, wn = mr * Math.sin(al) * 0.35;
          x.fillStyle = I.water; x.globalAlpha = 0.92;
          x.beginPath(); x.moveTo(...A1);
          x.quadraticCurveTo(mx0 + vx * wn, my0 + vy * wn, ...B1); x.lineTo(...B2);
          x.quadraticCurveTo(mx0 - vx * wn, my0 - vy * wn, ...A2); x.closePath(); x.fill();
          x.globalAlpha = 0.85; x.strokeStyle = "#c9fbf6"; x.lineWidth = 3;
          x.beginPath(); x.moveTo(...A1); x.quadraticCurveTo(mx0 + vx * wn, my0 + vy * wn, ...B1); x.stroke();
          x.globalAlpha = 1;
        }
      }
      // grains: shaded spheres, darker when damp
      GR.forEach((g0, i) => {
        const [gx, gy, gr] = pt(g0);
        const c = I.grain;
        const gg = x.createRadialGradient(gx - gr * 0.35, gy - gr * 0.4, gr * 0.1, gx, gy, gr);
        gg.addColorStop(0, i % 3 === 0 ? "#fff4d8" : "#fbe8bd"); gg.addColorStop(0.55, c[1]); gg.addColorStop(1, c[2]);
        x.fillStyle = gg; x.beginPath(); x.arc(gx, gy, gr, 0, Math.PI * 2); x.fill();
        if (u > 0.01) { x.globalAlpha = 0.28 * u; x.fillStyle = "#7a5530"; x.beginPath(); x.arc(gx, gy, gr, 0, Math.PI * 2); x.fill(); x.globalAlpha = 1; }
      });
      x.restore();
      x.strokeStyle = I.edge; x.lineWidth = 12; x.beginPath(); x.arc(cx, cy, R0 + 4, 0, Math.PI * 2); x.stroke();
      x.strokeStyle = I.ring; x.lineWidth = 7; x.beginPath(); x.arc(cx, cy, R0 + 4, 0, Math.PI * 2); x.stroke();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(X0, Y0);
    mesh.userData.show = (s) => {
      mesh.userData.set(s.on ? { on: true, u: s.u } : { on: false });
      mesh.userData.opacity(s.on ? s.a : 0);
    };
    return mesh;
  }

  const props = { beach, castle, bucket, spade, particles, caption, inset };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: mould, motion: mould,
  };
}
