// styles/hourglass/style.js — "Hourglass" (style contract, kit-api §3).
//
// A turned-wood hourglass on a sunlit shelf. The glass is a lathe of pour.js's outer profile with the kit's fresnel
// glass; the sand is two dynamic lathes (rewritten from the plan's profiles every frame: upper bulb with the pit, lower
// bulb with the cone and its avalanche lumps), a neck plug, a thin solid thread and an InstancedMesh of grains. The
// sand material adds object-space per-grain speckle (faded out where a grain is smaller than a pixel). The scene never
// animates anything itself: hourglass.userData.update(t) reads the plan for t.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { woodTexture, paintPixels, canvasTexture } from "../../kit/textures.js";
import { fresnelGlass } from "../../kit/materials.js";
import { clamp, ease } from "../../kit/time.js";
import * as pour from "./pour.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

// ------------------------------------------------------------------------------------------------ sand speckle
function sandSurface(m, L) {
  m.userData.sand = { uCell: { value: L.cell }, uAmp: { value: L.speckle }, uFade: { value: new THREE.Vector2(...L.grainFade) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, m.userData.sand);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSandP;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSandP = position;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
varying vec3 vSandP; uniform float uCell; uniform float uAmp; uniform vec2 uFade;
float sandH(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
{
  // packed grains: nearest jittered feature point per cell (Worley F1) -> a bead with a dark gap round it,
  // its own tint; faded out where a grain is smaller than ~2 px (no sub-pixel noise). Same code for every pixel.
  vec3 q = vSandP / uCell;
  float fw = length(fwidth(q));
  vec3 ip = floor(q), fp = fract(q);
  float d1 = 8.0, id = 0.5;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 o = vec3(float(x), float(y), float(z));
    vec3 c = ip + o;
    vec3 jp = 0.15 + 0.7 * vec3(sandH(c), sandH(c + 17.13), sandH(c + 31.71));
    vec3 d = o + jp - fp;
    float dd = dot(d, d);
    float take = step(dd, d1);
    id = mix(id, sandH(c + 5.31), take);
    d1 = min(d1, dd);
  }
  float k = 1.0 - smoothstep(uFade.x, uFade.y, fw);
  float bead = (0.78 + 0.44 * id) * (1.1 - 0.5 * smoothstep(0.18, 0.62, d1));
  diffuseColor.rgb *= mix(1.0, bead, k * clamp(uAmp * 2.6, 0.0, 1.0));
}`);
  };
  m.customProgramCacheKey = () => "hourglass-sand-2";
  return m;
}

// ------------------------------------------------------------------------------------------------ dynamic lathe
/** a lathe whose profile (n points) is rewritten every frame; positions, analytic grid normals, vertex colours */
function dynamicLathe(n, seg, material) {
  const cols = seg + 1, N = n * cols;
  const pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), col = new Float32Array(N * 3).fill(1);
  const idx = [];
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * cols + j, b = a + 1, c = a + cols, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  const sinT = [], cosT = [];
  for (let j = 0; j <= seg; j++) { const a = (j / seg) * Math.PI * 2; sinT.push(Math.sin(a)); cosT.push(Math.cos(a)); }
  /** set(pts, { disp(i, j) -> dy, tint(i, j) -> k }) */
  mesh.userData.set = (pts, o = {}) => {
    for (let i = 0; i < n; i++) {
      const [r, y] = pts[i];
      for (let j = 0; j < cols; j++) {
        const v = (i * cols + j) * 3;
        const dy = o.disp ? o.disp(i, j) : 0;
        pos[v] = r * sinT[j]; pos[v + 1] = y + dy; pos[v + 2] = r * cosT[j];
        const k = o.tint ? o.tint(i, j) : 1;
        col[v] = k; col[v + 1] = k; col[v + 2] = k;
      }
    }
    // normals from the grid (wrapping round the seam); axis points fall back to the profile normal
    const P = (i, j, out) => { const v = (i * cols + j) * 3; out[0] = pos[v]; out[1] = pos[v + 1]; out[2] = pos[v + 2]; };
    const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0], d = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
      const dr = pts[i1][0] - pts[i0][0], dyp = pts[i1][1] - pts[i0][1];
      const l2 = Math.hypot(dr, dyp) || 1;
      const pr = dyp / l2, py = -dr / l2; // profile normal (outward for this winding)
      for (let j = 0; j < cols; j++) {
        const jm = j === 0 ? seg - 1 : j - 1, jp = j === seg ? 1 : j + 1;
        P(i1, j, a); P(i0, j, b); P(i, jp, c); P(i, jm, d);
        const ux = a[0] - b[0], uy = a[1] - b[1], uz = a[2] - b[2];
        const wx = c[0] - d[0], wy = c[1] - d[1], wz = c[2] - d[2];
        let nx = wy * uz - wz * uy, ny = wz * ux - wx * uz, nz = wx * uy - wy * ux;
        let l = Math.hypot(nx, ny, nz);
        if (l < 1e-12 || pts[i][0] < 1e-6) { nx = pr * sinT[j]; ny = py; nz = pr * cosT[j]; l = Math.hypot(nx, ny, nz) || 1; }
        const v = (i * cols + j) * 3;
        nor[v] = nx / l; nor[v + 1] = ny / l; nor[v + 2] = nz / l;
      }
    }
    g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true; g.attributes.color.needsUpdate = true;
  };
  return mesh;
}

// ------------------------------------------------------------------------------------------------ createStyle
/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, SL = spec.sandLook;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const G = pour.GLASS;

  // ---------------------------------------------------------------- the room: sage wall, oak shelf, sun patch
  function room() {
    const R = spec.room;
    const g = new THREE.Group(); g.name = "room";
    const wallTex = canvasTexture(paintPixels([256, 256], (u, v) => {
      const k = 0.96 + 0.04 * Math.sin(u * 9.0 + Math.sin(v * 7.0) * 1.3) * Math.sin(v * 5.0 + 1.7);
      return [k, k, k];
    }), { repeat: [2, 1] });
    const wallMat = materials.wall.clone(); wallMat.map = wallTex; wallMat.name = "plaster";
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(R.wallW, R.wallH), wallMat);
    wall.position.set(0, R.wallH / 2 - 0.25, R.wallZ); wall.receiveShadow = true; wall.name = "wall";
    g.add(wall);
    // sun patch: a soft warm rectangle of light on the wall (additive, before tone mapping)
    const sp = R.sunPatch;
    const patchTex = canvasTexture(paintPixels([128, 128], (u, v) => {
      const e = (x) => clamp(x / 0.28);
      const k = e(u) * e(1 - u) * e(v) * e(1 - v);
      return [k, k, k];
    }), { srgb: false });
    const patchMat = new THREE.MeshBasicMaterial({ color: lin(P.wallSun, sp.level), map: patchTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    patchMat.name = "sunPatch";
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(sp.w, sp.h), patchMat);
    patch.position.set(sp.x, sp.y, R.wallZ + 0.002); patch.userData.noDepth = true;
    g.add(patch);
    // shelf
    const S = R.shelf;
    const oakTex = woodTexture({ size: 512, boards: 1, seed: 155, grainFreq: 9, contrast: 0.18, dark: "#c9a57a", mid: "#d8b88e", light: "#e5c9a0", seam: "#b8946a" });
    oakTex.repeat?.set?.(2.2, 0.6);
    const oakMat = materials.oak.clone(); oakMat.map = oakTex; oakMat.name = "oakTop";
    const top = new THREE.Mesh(new THREE.BoxGeometry(S.w, S.h, S.d), [materials.oakEdge, materials.oakEdge, oakMat, materials.oakEdge, materials.oakEdge, materials.oakEdge]);
    top.position.set(0, -S.h / 2, S.z); top.receiveShadow = true; top.castShadow = true; top.name = "shelf";
    g.add(top);
    return g;
  }

  // ---------------------------------------------------------------- the hourglass
  function lathe(points, segs = 96) { return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(Math.max(r, 0), y)), segs); }
  function hourglass(plan) {
    const g = new THREE.Group(); g.name = "hourglass";
    const walnutTex = woodTexture({ size: 512, boards: 1, seed: 1551, grainFreq: 18, contrast: 0.5, dark: "#4a2614", mid: "#6e3f22", light: "#8e5631", seam: "#3a1d0f" });
    const walnut = materials.walnut.clone(); walnut.map = walnutTex; walnut.name = "walnutTurned";
    // discs: a rounded slab with a bead on the rim (one geometry, the lower one turned over)
    const D = G.disc, y0 = G.Hb + D.gap, y1 = y0 + D.h;
    const discProf = [[0, y0], [D.r - 0.008, y0]];
    for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + (i / 8) * (Math.PI / 2); discProf.push([D.r - 0.008 + 0.006 * Math.cos(a), y0 + 0.006 + 0.006 * Math.sin(a)]); }
    for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + (i / 10) * Math.PI; discProf.push([D.r - 0.002 + 0.0035 * Math.cos(a), y0 + 0.006 + (D.h - 0.012) * (0.5 + 0.5 * Math.sin(a))]); }
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); discProf.push([D.r - 0.008 + 0.006 * Math.cos(a), y1 - 0.006 + 0.006 * Math.sin(a)]); }
    discProf.push([0.03, y1], [0, y1]);
    const discGeo = lathe(discProf, 96);
    const top = new THREE.Mesh(discGeo, walnut); top.castShadow = true; top.receiveShadow = true; top.name = "discTop";
    const bot = new THREE.Mesh(discGeo, walnut); bot.rotation.x = Math.PI; bot.castShadow = true; bot.receiveShadow = true; bot.name = "discBottom";
    g.add(top, bot);
    // spindles: turned posts with end beads, coves and a centre ball
    const PS = G.posts, yy = y0;
    const postProf = [];
    const NPp = 90;
    for (let i = 0; i <= NPp; i++) {
      const y = -yy + (2 * yy * i) / NPp, u = Math.abs(y) / yy; // 0 centre .. 1 ends
      let r = PS.r * (0.82 + 0.18 * u * u);
      r += (PS.bead - PS.r) * Math.exp(-(((u - 0.9) / 0.045) ** 2));          // end beads
      r += (PS.bead * 1.05 - PS.r) * Math.exp(-((u / 0.11) ** 2));            // centre ball
      r += 0.0016 * Math.exp(-(((u - 0.62) / 0.05) ** 2));                   // small rings
      if (u > 0.97) r = PS.r * 1.15;
      postProf.push([r, y]);
    }
    const postGeo = lathe([[0, -yy], ...postProf, [0, yy]], 24);
    const posts = [];
    for (let k = 0; k < PS.n; k++) {
      const a = Math.PI / 2 + Math.PI / 3 + (k * 2 * Math.PI) / PS.n; // two in front (+-60 deg off +z), one at the back
      const m = new THREE.Mesh(postGeo, walnut); m.position.set(PS.R * Math.cos(a), 0, PS.R * Math.sin(a));
      m.castShadow = true; m.receiveShadow = true; m.name = `post${k}`;
      g.add(m); posts.push(m);
    }
    // glass: the outer shell (fresnel) and a faint inner wall
    const GL = spec.glass;
    const glassMat = fresnelGlass({ color: GL.color, alphaFace: GL.alphaFace, alphaRim: GL.alphaRim, fresnelPower: GL.fresnelPower, rimStrength: GL.rimStrength, envIntensity: GL.envIntensity });
    glassMat.name = "glass";
    const glass = new THREE.Mesh(lathe(pour.glassProfile(220), 128), glassMat);
    glass.renderOrder = 5; glass.name = "glass"; glass.castShadow = false;
    g.add(glass);
    // sand
    const sandMat = sandSurface(materials.sand.clone(), SL); sandMat.name = "sand";
    sandMat.color = lin("#ffffff"); sandMat.vertexColors = true;
    const sandBase = lin(P.sand);
    sandMat.color.copy(sandBase);
    const upper = dynamicLathe(plan.NP, SL.seg, sandMat); upper.name = "sandTop"; upper.castShadow = true; upper.receiveShadow = true;
    const lower = dynamicLathe(86, SL.seg, sandMat); lower.name = "sandBottom"; lower.castShadow = true; lower.receiveShadow = true;
    g.add(upper, lower);
    const plugMat = sandSurface(materials.sand.clone(), SL); plugMat.vertexColors = false; plugMat.color.copy(sandBase); plugMat.name = "sandPlug";
    const plug = new THREE.Mesh(new THREE.CylinderGeometry(G.rni - 0.0004, G.rni - 0.0004, 0.012, 20, 1, true), plugMat);
    plug.name = "neckPlug"; g.add(plug);
    const threadMat = materials.grain.clone(); threadMat.color = lin(P.sand); threadMat.transparent = true; threadMat.depthWrite = false; threadMat.name = "thread";
    const thread = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16, 1, true), threadMat);
    thread.name = "thread"; thread.renderOrder = 3; g.add(thread);
    const CAP = 340;
    const grainMat = materials.grain.clone(); grainMat.name = "grains";
    const grains = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), grainMat, CAP);
    grains.name = "grains"; grains.frustumCulled = false; grains.castShadow = false;
    const gcol = [lin(P.sandLight), lin(P.sand), lin(P.sandDark)];
    for (let i = 0; i < CAP; i++) grains.setColorAt(i, gcol[1]);
    g.add(grains);

    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sc = new THREE.Vector3(), C = new THREE.Color();
    const E = new THREE.Euler();
    const seg = SL.seg;
    g.userData = {
      glass, upper, lower, grains, thread, plug, posts, discs: [top, bot],
      /** update(t) -> { angle, lift, f } every mesh from the plan at t */
      update(t) {
        const fl = plan.flipAt(t);
        g.rotation.z = fl.angle;
        g.position.y = pour.HALF + fl.lift;
        // upper sand
        const up = plan.upperProfile(t);
        upper.visible = !!up;
        if (up) {
          const fNow = plan.fAt(t), slumped = t >= plan.cfg.slump[1];
          const u = plan.upperAt(fNow);
          upper.userData.set(up, slumped && u.D > 1e-4 ? { tint: (i) => { const y = up[i][1]; const onSurf = up[i][0] < u.rc && up[i][0] < pour.rInner(y) - G.eps - 0.0006; return 1 - SL.pitShade * Math.pow(clamp((u.L - y) / u.D), 0.6) * (onSurf ? 1 : 0); } } : {});
        }
        // lower sand with avalanche lumps + streaks
        const lo = plan.lowerProfile(t);
        lower.visible = !!lo;
        if (lo) {
          const slides = plan.slidesAt(t), s0 = lo.surf0, nS = 86 - 1 - s0;
          const qOf = (i) => (i < s0 ? 1.2 : 1 - (i - s0) / nS); // 0 at apex .. 1 at the wall meet
          const angOf = (j) => (j / seg) * Math.PI * 2;
          const wrap = (a) => { a = a % (Math.PI * 2); if (a > Math.PI) a -= Math.PI * 2; if (a < -Math.PI) a += Math.PI * 2; return a; };
          const scale = lo.rm * pour.GLASS.repose;
          lower.userData.set(lo.pts, {
            disp: slides.length ? (i, j) => {
              const q = qOf(i); if (q > 1.05) return 0;
              let d = 0;
              for (const s of slides) {
                const da = wrap(angOf(j) - s.phi), wA = Math.exp(-((da / s.w) ** 2));
                const x = (q - s.q) / 0.1; // > 0 downhill of the front
                const ridge = x > 0 ? Math.exp(-((x / 0.35) ** 2)) : Math.exp(-((x / 1.3) ** 2));
                d += s.amp * wA * Math.min(1, scale / 0.02 + 0.3) * (ridge - 0.45 * Math.exp(-(((x + 2.6) / 1.3) ** 2))); // a steep-fronted tongue + the scar it leaves
              }
              return d;
            } : null,
            tint: slides.length ? (i, j) => {
              const q = qOf(i); if (q > 1.05) return 1;
              let k = 0;
              for (const s of slides) {
                const da = wrap(angOf(j) - s.phi), wA = Math.exp(-((da / (s.w * 0.8)) ** 2));
                k = Math.max(k, s.streak * wA * smoothEdge(q, s.reach));
              }
              return 1 - SL.streak * k;
            } : null,
          });
        }
        // stream
        const st = plan.streamAt(t);
        const flowing = st.on > 0.001;
        plug.visible = flowing || (t > plan.cfg.slump[1] && plan.fAt(t) < 1);
        plug.position.y = 0.002;
        thread.visible = flowing;
        if (flowing) {
          const len = st.y0 - st.y1;
          thread.scale.set(SL.thread * (0.7 + 0.3 * st.on), len, SL.thread * (0.7 + 0.3 * st.on));
          thread.position.set(0, (st.y0 + st.y1) / 2, 0);
          threadMat.opacity = st.on * (0.22 * clamp((st.rate - 0.45) / 0.5) + 0.6 * clamp((st.rate - 1) / 4));
        }
        const gs = plan.grainsAt(t);
        const n = Math.min(CAP, gs.length);
        for (let i = 0; i < n; i++) {
          const q = gs[i];
          const s = SL.grainR * q.s;
          E.set(q.k * 0.7, q.k * 1.3, 0); Q.setFromEuler(E);
          V.set(q.p[0], q.p[1], q.p[2]); Sc.set(s, s * (0.85 + 0.3 * q.c), s);
          M4.compose(V, Q, Sc); grains.setMatrixAt(i, M4);
          C.copy(q.c < 0.33 ? gcol[0] : q.c < 0.8 ? gcol[1] : gcol[2]); grains.setColorAt(i, C);
        }
        // grains rolling down the cone (after the run) and tumbling at each avalanche front
        let m = n;
        if (lo) for (const sl of plan.slidesAt(t)) {
          if (sl.amp <= 0) continue;
          for (let k = 0; k < SL.slideGrains && m < CAP; k++) {
            const h1 = hashK(sl.phi, k, 1), h2 = hashK(sl.phi, k, 2), h3 = hashK(sl.phi, k, 3);
            const q = clamp(sl.q + (h1 - 0.65) * 0.16, 0.02, 1);
            const ph = sl.phi + (h2 - 0.5) * sl.w * 1.3;
            const rr = q * lo.rm, s = SL.grainR * (1.5 + 0.8 * h3);
            const y = lo.apexY - rr * pour.GLASS.repose + s * 0.8 + sl.amp * 0.6 * Math.exp(-(((q - sl.q) / 0.1) ** 2));
            E.set(t * 9 + k, k, t * 5); Q.setFromEuler(E);
            V.set(rr * Math.sin(ph), y, rr * Math.cos(ph)); Sc.set(s, s, s);
            M4.compose(V, Q, Sc); grains.setMatrixAt(m, M4); grains.setColorAt(m, gcol[k % 3]); m++;
          }
        }
        if (lo) for (const r of plan.rollersAt(t)) {
          if (m >= CAP) break;
          const rr = r.q * lo.rm, y = lo.apexY - rr * pour.GLASS.repose + SL.grainR * r.s * 0.9;
          const s = SL.grainR * r.s;
          E.set(r.spin, 0, r.spin * 0.6); Q.setFromEuler(E);
          V.set(rr * Math.sin(r.phi), y, rr * Math.cos(r.phi)); Sc.set(s, s, s);
          M4.compose(V, Q, Sc); grains.setMatrixAt(m, M4); grains.setColorAt(m, gcol[0]); m++;
        }
        grains.count = m;
        grains.visible = m > 0;
        grains.instanceMatrix.needsUpdate = true;
        if (grains.instanceColor) grains.instanceColor.needsUpdate = true;
        return { angle: fl.angle, lift: fl.lift, f: plan.fAt(t) };
      },
    };
    return g;
  }
  const smoothEdge = (q, reach) => 1 - clamp((q - reach) / 0.12);
  const hashK = (a, k, j) => { const x = Math.sin(a * 12.9898 + k * 78.233 + j * 37.719) * 43758.5453; return x - Math.floor(x); };

  // ---------------------------------------------------------------- overlay caption: fixed plate, two-line labels
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current lines, b = next lines, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const sizeFor = (lines) => {
      mx.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const w = Math.max(...lines.map((s) => mx.measureText(s).width));
      const avail = Q.w - 96;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(30,18,8,0.3)"; x.beginPath(); x.roundRect(ox + 5, oy + 10, pw, ph, 24); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 24); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 5; x.beginPath(); x.roundRect(ox + 2.5, oy + 2.5, pw - 5, ph - 5, 22); x.stroke();
      // a small hourglass icon on the left edge
      const cx = ox + 38, cy = oy + ph / 2, hw = 15, hh = 30;
      x.fillStyle = Q.icon; x.fillRect(cx - hw - 4, cy - hh - 6, 2 * hw + 8, 5); x.fillRect(cx - hw - 4, cy + hh + 1, 2 * hw + 8, 5);
      x.strokeStyle = Q.icon; x.lineWidth = 3.5; x.beginPath();
      x.moveTo(cx - hw, cy - hh); x.lineTo(cx + hw, cy - hh); x.lineTo(cx + 2, cy); x.lineTo(cx + hw, cy + hh); x.lineTo(cx - hw, cy + hh); x.lineTo(cx - 2, cy); x.closePath(); x.stroke();
      x.fillStyle = Q.iconSand; x.beginPath(); x.moveTo(cx - hw + 5, cy + hh - 2); x.lineTo(cx, cy + hh - 15); x.lineTo(cx + hw - 5, cy + hh - 2); x.closePath(); x.fill();
      x.beginPath(); x.moveTo(cx - 8, cy - hh + 12); x.lineTo(cx + 8, cy - hh + 12); x.lineTo(cx, cy - 4); x.closePath(); x.fill();
      const tx = ox + 78;
      x.save(); x.beginPath(); x.rect(tx - 6, oy + 8, pw - (tx - ox) - 10, ph - 16); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const roll = ph * 0.92;
      const block = (lines, size, dy) => {
        x.font = `${Q.weight} ${size}px ${Q.font}`;
        const lh = size * Q.lineGap, h0 = oy + ph / 2 - ((lines.length - 1) * lh) / 2 + size * 0.04;
        lines.forEach((s, i) => x.fillText(s, tx, h0 + i * lh + dy));
      };
      if (st.e < 1) block(st.a, st.sa, -st.e * roll);
      if (st.b) block(st.b, st.sb, (1 - st.e) * roll);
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

  const props = { room, hourglass, caption };
  const factories = {};
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories, sfx: spec.sfx,
    plan: pour, motion: pour,
  };
}
