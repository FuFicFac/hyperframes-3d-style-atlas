// styles/kaleidoscope/style.js — "Kaleidoscope" (style contract, kit-api §3).
//
// One real wedge: the chips in the end cell are real meshes (layers 0 + 1). An orthographic camera on layer 1 renders
// them head-on over the frosted floor into a HalfFloat target every frame. Two fold shaders sample that target: the
// eyepiece window (disc-local coordinates, rosette centred on a mirror vertex, rotating with the tube angle) and a
// full-frame screen pass whose fundamental triangle is the chamber's own projection through the main camera — so the
// real wedge lines up with the real chips and its mirror copies unfold around it. The fold is exact: repeated
// reflection across the three mirror lines (mirror.js foldPoint is the same algorithm in JS), then barycentric lookup.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { paintPixels, canvasTexture, fbm2 } from "../../kit/textures.js";
import { clamp, ease, smoothstep } from "../../kit/time.js";
import * as mirror from "./mirror.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const K = mirror.KALEIDO;
const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

// ------------------------------------------------------------------------------------------------ GLSL: the fold
const FOLD = /* glsl */ `
uniform sampler2D uCell;
uniform vec2 uU0, uU1, uU2;   // target uv of the chamber vertices
uniform float uInset;
vec3 kaleido(vec2 p, vec2 A, vec2 B, vec2 C, out float cnt, out float dmin) {
  vec2 e0 = B - A, e1 = C - B, e2 = A - C;
  vec2 n0 = normalize(vec2(-e0.y, e0.x)), n1 = normalize(vec2(-e1.y, e1.x)), n2 = normalize(vec2(-e2.y, e2.x));
  cnt = 0.0;
  for (int i = 0; i < 48; i++) {
    float d0 = dot(p - A, n0); if (d0 < 0.0) { p -= 2.0 * d0 * n0; cnt += 1.0; }
    float d1 = dot(p - B, n1); if (d1 < 0.0) { p -= 2.0 * d1 * n1; cnt += 1.0; }
    float d2 = dot(p - C, n2); if (d2 < 0.0) { p -= 2.0 * d2 * n2; cnt += 1.0; }
    if (d0 >= 0.0 && d1 >= 0.0 && d2 >= 0.0) break;
  }
  float f0 = dot(p - A, n0), f1 = dot(p - B, n1), f2 = dot(p - C, n2);
  dmin = max(min(f0, min(f1, f2)), 0.0);
  vec3 b = max(vec3(f1 / dot(A - B, n1), f2 / dot(B - C, n2), f0 / dot(C - A, n0)), 0.0);
  b /= max(b.x + b.y + b.z, 1e-6);
  b = mix(b, vec3(1.0 / 3.0), uInset);
  vec2 uv = b.x * uU0 + b.y * uU1 + b.z * uU2;
  return textureLod(uCell, uv, 0.0).rgb;
}`;

const EYE_VS = /* glsl */ `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const EYE_FS = /* glsl */ `
varying vec2 vP;
uniform vec2 uA, uB, uC; uniform float uSeam, uLevel, uR;
${FOLD}
void main() {
  float cnt, dmin;
  vec3 col = kaleido(vP, uA, uB, uC, cnt, dmin);
  float fw = fwidth(dmin);
  col *= 1.0 - uSeam * (1.0 - smoothstep(0.0, 1.6 * fw + 1e-7, dmin));
  float r = length(vP) / uR;
  col *= 1.0 - 0.55 * smoothstep(0.9, 1.0, r);           // a soft dark rim at the window edge
  gl_FragColor = vec4(col * uLevel, 1.0);
}`;

const SCREEN_VS = /* glsl */ `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const SCREEN_FS = /* glsl */ `
uniform vec2 uA, uB, uC;                // the real wedge, in frame pixels
uniform float uSeam, uRealA, uReveal, uStep, uFade, uDim, uDesat, uToMid, uMid, uOutline, uLinePx, uGlowPx, uLineLevel;
uniform vec3 uGold;
${FOLD}
float sdTri(vec2 p, vec2 A, vec2 B, vec2 C) {
  vec2 e0 = B - A, e1 = C - B, e2 = A - C;
  vec2 n0 = normalize(vec2(-e0.y, e0.x)), n1 = normalize(vec2(-e1.y, e1.x)), n2 = normalize(vec2(-e2.y, e2.x));
  return min(dot(p - A, n0), min(dot(p - B, n1), dot(p - C, n2)));
}
void main() {
  vec2 q = gl_FragCoord.xy;
  float cnt, dmin;
  vec3 col = kaleido(q, uA, uB, uC, cnt, dmin);
  float fw = fwidth(dmin);
  col *= 1.0 - uSeam * (1.0 - smoothstep(0.0, 1.6 * fw + 1e-5, dmin));
  float isCopy = step(0.5, cnt);
  // the copies dim toward their own mid-tone: desaturate, then pull the luminance toward the mid value
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  vec3 quiet = mix(vec3(l), col, 1.0 - uDesat);
  quiet *= mix(1.0, uMid / max(l, 1e-3), uToMid);
  col = mix(col, quiet, uDim * isCopy);
  float a = mix(uRealA, clamp((uReveal - (cnt - 1.0) * uStep) / uFade, 0.0, 1.0), isCopy);
  // gold outline around the real wedge (anti-aliased) + a soft glow outside it
  float d = sdTri(q, uA, uB, uC);
  float aa = max(fwidth(d), 0.75);
  float line = 1.0 - smoothstep(uLinePx * 0.5 - aa, uLinePx * 0.5 + aa, abs(d));
  float glow = exp(-max(-d, 0.0) / uGlowPx) * (1.0 - step(0.0, d)) * 0.35;
  col = mix(col, uGold * uLineLevel, clamp(line + glow * isCopy, 0.0, 1.0) * uOutline);
  gl_FragColor = vec4(col, a);
}`;

const DIFF_FS = /* glsl */ `
varying vec2 vP; uniform vec3 uC0, uC1; uniform float uR, uLevel;
void main() { float r = clamp(length(vP) / uR, 0.0, 1.0); gl_FragColor = vec4(mix(uC0, uC1, r * r) * uLevel, 1.0); }`;

// ------------------------------------------------------------------------------------------------ createStyle
/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, PT = spec.pattern;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  // the cell target is lit by the same lights: enable layer 1 on every light
  stage.scene.traverse((o) => { if (o.isLight) o.layers.enable(1); });

  // ---------------------------------------------------------------- the table
  function table() {
    const g = new THREE.Group(); g.name = "table";
    const tex = canvasTexture(paintPixels(256, (u, v) => {
      const n = fbm2(u * 6, v * 6, { seed: 148, octaves: 4, period: 6 });
      return 0.94 + 0.06 * n;
    }), { repeat: [6, 6] });
    const m = materials.table.clone(); m.map = tex; m.name = "tableTop";
    const top = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), m);
    top.rotation.x = -Math.PI / 2; top.receiveShadow = true; top.name = "tableTop";
    g.add(top);
    return g;
  }

  // ---------------------------------------------------------------- the kaleidoscope
  function kaleidoscope(plan, o = {}) {
    const liftWin = o.lift ?? [Infinity, Infinity];
    const g = new THREE.Group(); g.name = "kaleidoscope";
    const yA = K.axisY;
    // tube-local frame: local +Y = world +X (the tube axis), local +X = world -Y, local +Z = world +Z
    const tube = new THREE.Group(); tube.name = "tube";
    tube.position.set(0, yA, 0); tube.rotation.z = -Math.PI / 2;
    g.add(tube);
    const cyl = (r, y0, y1, mat, { th0 = 0, thL = Math.PI * 2, side = THREE.FrontSide, segs = 96, name = "" } = {}) => {
      const geo = new THREE.CylinderGeometry(r, r, y1 - y0, segs, 1, true, th0, thL);
      const m = side === THREE.FrontSide ? mat : (() => { const c = mat.clone(); c.side = side; return c; })();
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.y = (y0 + y1) / 2; mesh.castShadow = side === THREE.FrontSide; mesh.receiveShadow = true; mesh.name = name;
      tube.add(mesh);
      return mesh;
    };
    const ring = (r0, r1, y, mat, { ph0 = 0, phL = Math.PI * 2, name = "" } = {}) => {
      const geo = new THREE.RingGeometry(r0, r1, 96, 1, ph0, phL);
      const m = mat.clone(); m.side = THREE.DoubleSide;
      const mesh = new THREE.Mesh(geo, m);
      mesh.rotation.x = -Math.PI / 2; mesh.position.y = y; mesh.receiveShadow = true; mesh.name = name;
      tube.add(mesh);
      return mesh;
    };
    // leather: tan grain + darker mottling, two stitch lines
    const leatherTex = canvasTexture(paintPixels([512, 256], (u, v) => {
      const n = fbm2(u * 40, v * 20, { seed: 31, octaves: 4, period: 40 });
      const m2 = fbm2(u * 6, v * 3, { seed: 7, octaves: 3, period: 6 });
      const base = new THREE.Color(P.leather);
      const k = 0.78 + 0.32 * n + 0.15 * (m2 - 0.5);
      const stitch = (Math.abs(v - 0.06) < 0.012 || Math.abs(v - 0.94) < 0.012) && ((u * 90) % 1) < 0.55 ? 1 : 0;
      return stitch ? [0.93, 0.82, 0.62] : [base.r * k, base.g * k, base.b * k];
    }), { repeat: [1, 1] });
    const leatherMat = materials.leather.clone(); leatherMat.map = leatherTex; leatherMat.name = "leatherWrap";

    const [b0, b1] = K.body, [c0, c1] = K.cut, [l0, l1] = K.leather;
    const thc = K.cutCentre, hw = K.cutWidth / 2;
    const solid0 = thc + hw, solidL = Math.PI * 2 - K.cutWidth;
    // brass + lining, full outside the cut, partial inside it
    cyl(K.rOut, b0, c0, materials.brass, { name: "brassA" });
    cyl(K.rOut, c1, b1, materials.brass, { name: "brassB" });
    cyl(K.rOut, c0, c1, materials.brass, { th0: solid0, thL: solidL, name: "brassCut" });
    cyl(K.rIn, b0, c0, materials.lining, { side: THREE.BackSide, name: "liningA" });
    cyl(K.rIn, c1, b1, materials.lining, { side: THREE.BackSide, name: "liningB" });
    cyl(K.rIn, c0, c1, materials.lining, { th0: solid0, thL: solidL, side: THREE.BackSide, name: "liningCut" });
    cyl(K.rLeather, l0, l1, leatherMat, { th0: solid0, thL: solidL, name: "leather" });
    // brass bands at the leather edges
    for (const y of [l0, l1]) {
      const band = cyl(K.rLeather + 0.0012, y - 0.004, y + 0.004, materials.brass, { th0: solid0, thL: solidL, name: "band" });
      band.castShadow = true;
    }
    // section faces (coral): two long cut faces and the two window ends
    const sec = materials.section;
    for (const th of [thc - hw, thc + hw]) {
      const d = [Math.sin(th), 0, Math.cos(th)];
      const add = (r0, r1, y0, y1, mat, name) => {
        const m = mat.clone(); m.side = THREE.DoubleSide;
        const pl = new THREE.Mesh(new THREE.PlaneGeometry(r1 - r0, y1 - y0), m);
        const rc = (r0 + r1) / 2;
        pl.position.set(d[0] * rc, (y0 + y1) / 2, d[2] * rc);
        pl.rotation.y = th - Math.PI / 2;
        pl.receiveShadow = true; pl.name = name;
        tube.add(pl);
      };
      add(K.rIn, K.rOut, c0, c1, sec, "sectionLong");
      const lm = materials.leather.clone(); lm.color = lin(P.leather, 0.55);
      add(K.rOut, K.rLeather, l0, l1, lm, "sectionLeather");
    }
    for (const y of [c0, c1]) ring(K.rIn, K.rOut, y, sec, { ph0: thc - hw - Math.PI / 2, phL: K.cutWidth, name: "sectionEnd" });

    // three long mirrors: chamber coords (u, v) -> tube-local (x = -v, z = u)
    const tri = K.tri;
    const mirrors = new THREE.Group(); mirrors.name = "mirrors"; tube.add(mirrors);
    // the mirror facing the cutaway (edge 2) is split: its middle piece lifts out of the window (exploded cutaway)
    let lifter = null;
    const liftDir = new THREE.Vector3();
    for (let i = 0; i < 3; i++) {
      const a = tri[i], b = tri[(i + 1) % 3];
      const pa = [-a[1], a[0]], pb = [-b[1], b[0]];
      const ex = pb[0] - pa[0], ez = pb[1] - pa[1], L = Math.hypot(ex, ez);
      const mx = (pa[0] + pb[0]) / 2, mz = (pa[1] + pb[1]) / 2, ml = Math.hypot(mx, mz);
      const spans = i === 2 ? [[b0 + 0.002, c0 + 0.004], [c0 + 0.006, c1 - 0.006], [c1 - 0.004, b1 - 0.002]] : [[b0 + 0.002, b1 - 0.002]];
      spans.forEach(([y0, y1], k) => {
        const box = new THREE.Mesh(new THREE.BoxGeometry(L * 1.02, y1 - y0, 0.0014),
          [materials.mirrorBack, materials.mirrorBack, materials.mirrorBack, materials.mirrorBack, materials.mirror, materials.mirror]);
        box.rotation.y = Math.atan2(-ez / L, ex / L);
        box.position.set(mx + (mx / ml) * 0.0008, (y0 + y1) / 2, mz + (mz / ml) * 0.0008);
        box.castShadow = true; box.receiveShadow = true; box.name = `mirror${i}${spans.length > 1 ? "_" + k : ""}`;
        mirrors.add(box);
        if (i === 2 && k === 1) { lifter = box; box.userData.base = box.position.clone(); liftDir.set(-1, 0, -0.32).normalize(); /* world: up, a little away from the camera side */ }
      });
    }

    // eyepiece end: brass collar, bezel and the viewing window (the fold shader)
    const ey = K.eye;
    cyl(ey.r + 0.003, ey.x0, ey.x1, materials.brass, { name: "eyeCollar" });
    const bez = new THREE.Mesh(new THREE.TorusGeometry(ey.r + 0.0025, 0.0032, 16, 96), materials.brass);
    bez.position.set(ey.x1, yA, 0); bez.rotation.y = Math.PI / 2; bez.castShadow = true; bez.name = "bezel";
    g.add(bez);

    // the cell target: an orthographic camera looking into the chamber from outside the lid, layer 1 only
    const CT = spec.cellTarget;
    const rt = new THREE.WebGLRenderTarget(CT.size, CT.size, { type: THREE.HalfFloatType, samples: 4 });
    rt.texture.minFilter = THREE.LinearFilter; rt.texture.magFilter = THREE.LinearFilter; rt.texture.generateMipmaps = false;
    const h = K.R * CT.margin;
    const rtCam = new THREE.OrthographicCamera(-h, h, h, -h, 0.005, 0.3);
    rtCam.position.set(K.chipX - 0.08, yA, 0); rtCam.up.set(0, 1, 0); rtCam.lookAt(K.chipX, yA, 0);
    rtCam.layers.set(1); rtCam.updateMatrixWorld(true); rtCam.updateProjectionMatrix();
    const triWorld = tri.map(([u, v]) => new THREE.Vector3(K.chipX, yA + v, u));
    const U = triWorld.map((w) => { const p = w.clone().project(rtCam); return new THREE.Vector2((p.x + 1) / 2, (p.y + 1) / 2); });
    const foldUniforms = () => ({ uCell: { value: rt.texture }, uU0: { value: U[0].clone() }, uU1: { value: U[1].clone() }, uU2: { value: U[2].clone() }, uInset: { value: PT.inset } });

    const eyeU = { ...foldUniforms(), uA: { value: new THREE.Vector2() }, uB: { value: new THREE.Vector2() }, uC: { value: new THREE.Vector2() },
      uSeam: { value: PT.seam }, uLevel: { value: 1 }, uR: { value: ey.r } };
    const eyeMat = new THREE.ShaderMaterial({ uniforms: eyeU, vertexShader: EYE_VS, fragmentShader: EYE_FS });
    eyeMat.name = "eyeWindow";
    const eye = new THREE.Mesh(new THREE.CircleGeometry(ey.r, 128), eyeMat);
    eye.position.set(ey.x1 + 0.0004, yA, 0); eye.rotation.y = Math.PI / 2; eye.name = "eyeWindow";
    g.add(eye);

    // the cell drum at the far end, its lining, the mask plate with the triangular opening, the frosted floor
    const D = K.drum;
    cyl(D.r, D.x0, D.x1, materials.brass, { name: "drum" });
    cyl(D.r - 0.003, D.x0, D.x1, materials.brassDark, { side: THREE.BackSide, name: "drumLining" });
    ring(D.r - 0.0035, D.r, D.x0, materials.brass, { name: "drumRim" });
    ring(K.rOut - 0.001, D.r, D.x1, materials.brass, { name: "drumShoulder" });
    const maskShape = new THREE.Shape(); maskShape.absarc(0, 0, D.r - 0.002, 0, Math.PI * 2, false);
    const hole = new THREE.Path(); hole.moveTo(tri[0][0], tri[0][1]); hole.lineTo(tri[2][0], tri[2][1]); hole.lineTo(tri[1][0], tri[1][1]); hole.closePath();
    maskShape.holes.push(hole);
    const cellFrame = (x) => { const f = new THREE.Group(); f.position.set(x, yA, 0); f.rotation.y = -Math.PI / 2; g.add(f); return f; };
    const maskMat = materials.brassDark.clone(); maskMat.side = THREE.DoubleSide;
    const mask = new THREE.Mesh(new THREE.ShapeGeometry(maskShape, 48), maskMat);
    const maskF = cellFrame(K.floorX - 0.0004); maskF.add(mask); mask.receiveShadow = true; mask.name = "cellMask";
    const diffU = { uC0: { value: lin(P.diffuseCentre, spec.diffuser.level) }, uC1: { value: lin(P.diffuseEdge, spec.diffuser.level) }, uR: { value: K.R }, uLevel: { value: 1 } };
    const diff = new THREE.Mesh(new THREE.CircleGeometry(K.rIn, 96), new THREE.ShaderMaterial({ uniforms: diffU, vertexShader: EYE_VS, fragmentShader: DIFF_FS }));
    diff.material.name = "frostedFloor"; diff.name = "frostedFloor";
    const diffF = cellFrame(K.floorX); diffF.add(diff); diff.layers.enable(1);
    // chamber walls (the mirrors' ends) between the floor and the lid — layer 0 only
    const wallDepth = K.floorX - K.wallX;
    const wallF = cellFrame((K.floorX + K.wallX) / 2);
    const opal = new THREE.MeshPhysicalMaterial({ color: lin("#f3f1fb"), roughness: 0.35, metalness: 0, emissive: lin("#efeaf8", 0.12), clearcoat: 0.6 }); opal.name = "chamberOpal";
    for (let i = 0; i < 3; i++) {
      const a = tri[i], b = tri[(i + 1) % 3];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const w = new THREE.Mesh(new THREE.BoxGeometry(L + 0.002, 0.0012, wallDepth), opal);
      w.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0);
      const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, cl = Math.hypot(cx, cy);
      w.position.x += (cx / cl) * 0.0007; w.position.y += (cy / cl) * 0.0007;
      w.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]);
      w.name = `chamberWall${i}`;
      wallF.add(w);
    }

    // chips and beads
    const chipF = cellFrame(K.chipX);
    const CH = spec.chips;
    const chipMeshes = plan.chips.map((c) => {
      let geo;
      if (c.kind === "chip") {
        const sh = new THREE.Shape();
        c.verts.forEach(([x, y], k) => (k ? sh.lineTo(x * c.r, y * c.r) : sh.moveTo(x * c.r, y * c.r)));
        sh.closePath();
        geo = new THREE.ExtrudeGeometry(sh, { depth: c.thick, bevelEnabled: true, bevelThickness: 0.0005, bevelSize: 0.0006, bevelSegments: 2, curveSegments: 4 });
        geo.translate(0, 0, -c.thick / 2);
      } else if (c.kind === "bead") {
        geo = new THREE.SphereGeometry(c.r, 32, 20); geo.scale(1, 1, 0.8);
      } else {
        geo = new THREE.CylinderGeometry(0.0017, 0.0017, c.r * 2.2, 24, 1); geo.rotateZ(Math.PI / 2);
      }
      geo.computeVertexNormals();
      const J = lin(mirror.JEWELS[c.colour].hex);
      const m = new THREE.MeshPhysicalMaterial({
        color: J, emissive: J.clone().multiplyScalar(CH.emissive), roughness: CH.roughness, metalness: 0, clearcoat: CH.clearcoat,
        clearcoatRoughness: 0.08, transparent: true, opacity: c.kind === "chip" ? CH.opacity : 0.95, depthWrite: false,
      });
      m.name = `chip_${mirror.JEWELS[c.colour].id}`;
      const mesh = new THREE.Mesh(geo, m);
      mesh.layers.enable(1); mesh.castShadow = false; mesh.name = c.id;
      chipF.add(mesh);
      return mesh;
    });

    // the lid: brass ring + frosted disc on a hinge at the -z edge of the drum (layer 0 only)
    const hinge = new THREE.Group(); hinge.name = "lidHinge";
    hinge.position.set(K.lidX, yA, -D.r); g.add(hinge);
    const lid = new THREE.Group(); lid.position.set(0, 0, D.r); lid.rotation.y = -Math.PI / 2; hinge.add(lid);
    const lidRing = new THREE.Mesh(new THREE.TorusGeometry(D.r - 0.001, 0.0028, 16, 96), materials.brass); lidRing.castShadow = true;
    const frost = new THREE.MeshPhysicalMaterial({ color: lin("#c9cfe6"), roughness: 0.45, metalness: 0, emissive: lin("#b9c2e4", 0.25), clearcoat: 0.8, side: THREE.DoubleSide });
    frost.name = "frostedLid";
    const lidDisc = new THREE.Mesh(new THREE.CircleGeometry(D.r - 0.002, 96), frost); lidDisc.castShadow = true;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 16, 12), materials.brass); knob.position.set(0, -D.r + 0.004, 0.002);
    lid.add(lidRing, lidDisc, knob);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.014, 16), materials.brassDark);
    hinge.add(pin);

    // two cradles
    for (const x of K.cradles) {
      const block = new THREE.Mesh(new THREE.BoxGeometry(0.03, yA - K.rLeather + 0.006, 0.07), materials.wood);
      block.position.set(x, (yA - K.rLeather + 0.006) / 2, 0); block.castShadow = true; block.receiveShadow = true; block.name = "cradle";
      g.add(block);
      const saddle = new THREE.Mesh(new THREE.TorusGeometry(K.rLeather + 0.0025, 0.0022, 12, 64, Math.PI), materials.brass);
      saddle.position.set(x, yA, 0); saddle.rotation.set(Math.PI, Math.PI / 2, 0); saddle.castShadow = true;
      g.add(saddle);
    }

    // eyepiece fold triangle (disc-local metres), vertex at the window centre
    const setEye = (theta, scale) => {
      const L = PT.eyeSide * scale, phi = theta + Math.PI / 6;
      eyeU.uA.value.set(0, 0);
      eyeU.uB.value.set(L * Math.cos(phi), L * Math.sin(phi));
      eyeU.uC.value.set(L * Math.cos(phi + Math.PI / 3), L * Math.sin(phi + Math.PI / 3));
    };

    g.userData = {
      rt, rtCam, triWorld, U, chipMeshes, foldUniforms, eye, lidHinge: hinge, mirrors,
      /** update(t): chips, lid, eyepiece fold — everything from the plan at t */
      update(t) {
        const poses = plan.chipsAt(t);
        poses.forEach((p, i) => { chipMeshes[i].position.set(p.u, p.v, p.z); chipMeshes[i].rotation.set(0, 0, p.a); });
        if (lifter) lifter.position.copy(lifter.userData.base).addScaledVector(liftDir, spec.lift.dist * ease.outCubic(clamp((t - liftWin[0]) / (liftWin[1] - liftWin[0]))));
        hinge.rotation.y = -plan.lidAt(t) * (115 * Math.PI) / 180;
        const th = plan.thetaAt(t);
        setEye(th + 0.06 * Math.sin(t * 0.9) * (1 - smoothstep(2.6, 3.0, t)), plan.breath(t));
        return { theta: th };
      },
      /** renderCell(renderer): the head-on render of the real chips into the cell target */
      renderCell(renderer) {
        g.updateWorldMatrix(true, true);
        const prev = renderer.getRenderTarget();
        renderer.setRenderTarget(rt);
        renderer.clear();
        renderer.render(stage.scene, rtCam);
        renderer.setRenderTarget(prev);
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- full-frame fold: the real wedge and its copies
  function patternPass(kal) {
    const O = PT.outline;
    const u = {
      ...kal.userData.foldUniforms(),
      uA: { value: new THREE.Vector2() }, uB: { value: new THREE.Vector2() }, uC: { value: new THREE.Vector2() },
      uSeam: { value: PT.seam }, uRealA: { value: 0 }, uReveal: { value: -1 }, uStep: { value: PT.revealStep }, uFade: { value: PT.revealFade },
      uDim: { value: 0 }, uDesat: { value: PT.dim.desat }, uToMid: { value: PT.dim.toMid }, uMid: { value: PT.mid },
      uOutline: { value: 0 }, uLinePx: { value: O.px }, uGlowPx: { value: O.glow }, uLineLevel: { value: O.level }, uGold: { value: lin(O.color) },
    };
    const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: SCREEN_VS, fragmentShader: SCREEN_FS, transparent: true, depthTest: false, depthWrite: false });
    mat.name = "kaleidoPass";
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false; quad.renderOrder = 50; quad.name = "kaleidoPass"; quad.visible = false;
    const tmp = new THREE.Vector3();
    quad.userData = {
      uniforms: u,
      /** set({ realA, reveal, dim, outline }) after the camera is final for this frame (stage.sync() first) */
      set(s) {
        const px = kal.userData.triWorld.map((w) => {
          tmp.copy(w).project(stage.camera);
          return [Math.round((tmp.x + 1) * 0.5 * stage.width * 1e3) / 1e3, Math.round((tmp.y + 1) * 0.5 * stage.height * 1e3) / 1e3];
        });
        // keep the triangle CCW so the inward normals point inside (swap the target uvs with it)
        const area = (px[1][0] - px[0][0]) * (px[2][1] - px[0][1]) - (px[2][0] - px[0][0]) * (px[1][1] - px[0][1]);
        const order = area > 0 ? [0, 1, 2] : [0, 2, 1];
        const Uv = kal.userData.U;
        u.uA.value.set(...px[order[0]]); u.uB.value.set(...px[order[1]]); u.uC.value.set(...px[order[2]]);
        u.uU0.value.copy(Uv[order[0]]); u.uU1.value.copy(Uv[order[1]]); u.uU2.value.copy(Uv[order[2]]);
        u.uRealA.value = s.realA; u.uReveal.value = s.reveal; u.uDim.value = s.dim; u.uOutline.value = s.outline;
        quad.visible = s.realA > 0.001;
      },
    };
    return quad;
  }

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
      x.fillStyle = "rgba(8,12,30,0.35)"; x.beginPath(); x.roundRect(ox + 5, oy + 10, pw, ph, 24); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 24); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 5; x.beginPath(); x.roundRect(ox + 2.5, oy + 2.5, pw - 5, ph - 5, 22); x.stroke();
      // accent: three little mirror triangles in jewel colours
      const cx = ox + 36, cy = oy + ph / 2;
      Q.accents.forEach((c, k) => {
        const yy = cy + (k - 1) * 34, s = 13, up = k % 2 === 0;
        x.fillStyle = c; x.beginPath();
        x.moveTo(cx, yy + (up ? -s : s)); x.lineTo(cx - s, yy + (up ? s * 0.75 : -s * 0.75)); x.lineTo(cx + s, yy + (up ? s * 0.75 : -s * 0.75));
        x.closePath(); x.fill();
      });
      const tx = ox + 72;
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

  const props = { table, kaleidoscope, patternPass, caption };
  const factories = {};
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories, sfx: spec.sfx,
    plan: mirror, motion: mirror,
  };
}
