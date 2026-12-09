// styles/collage-globe/style.js — "Collage globe": the engraved paper world of collage-atlas glued round a real ball.
// The look lives in spec.js; WHERE things are and WHEN they happen comes from globe-plan.js (THREE-free, shared with the
// SCORE). This file turns plans into pictures:
//   - desk(): dark walnut desk with a warm pool of light round the stand.
//   - globe(): a TILT group (the axis leans 23.4 deg) holding a SPIN group: a plaster core, twelve printed gores (one mesh;
//     a few edges lift a hair), the last gore as its own mesh whose free edge peels up and presses flat, two polar caps.
//     ONE patched MeshStandardMaterial prints the whole engraving from a baked field (metric distance to the coast + hatch
//     angle): coastline, waterline echoes, ruled seas, diagonal hatching printed straight on each flat gore (so it breaks at
//     the seams, as on a real globe), a dashed graticule, faint seams, paper grain and a tint per paper piece.
//   - stand(globe): turned wooden base and stem, brass collar, brass meridian half-arc and pole pins.
//   - bands(list): vermilion tape laid round circles of latitude from the far side, eastward (the head lifts as it is laid).
//   - flags(list): steel pins with red glass heads and vermilion paper flags, flying in along the pin, then turning with the
//     ball. pen(strokes): felt-pen strokes on the paper. squares(rows, frame): cut-out letter squares that slap down on
//     the desk. caption(plans): the torn caption card with a FIG tag (overlay, exact pixels).
// Props never animate themselves: the scene calls update(t) from renderAt.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { clamp, smoothstep, ease, rng } from "../../kit/time.js";
import { screenCanvas } from "../../kit/overlay.js";
import { uploadTexture, canvasTexture, newCanvas, paintPixels } from "../../kit/textures.js";
import { fbm2 } from "../../kit/noise.js";
import { typedCount } from "../../kit/choreo.js";
import * as G from "./globe-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const col = (c) => new THREE.Color(c);
const D2R = Math.PI / 180;
const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

/** a jagged (torn) polygon around a w x h rectangle (from collage-atlas) */
function tornRect(R, w, h, { tear = 6, teeth = 9, tornX = true, tornY = false }) {
  const pts = [];
  const nx = Math.max(2, Math.round(w / 40)), ny = Math.max(2, teeth);
  for (let i = 0; i <= nx; i++) pts.push([(w * i) / nx, tornY ? R.range(-tear, tear * 0.4) : R.range(-0.6, 0.6)]);
  for (let j = 1; j <= ny; j++) pts.push([w + (tornX ? R.range(-tear, tear) : R.range(-0.6, 0.6)), (h * j) / ny]);
  for (let i = nx - 1; i >= 0; i--) pts.push([(w * i) / nx, h + (tornY ? R.range(-tear * 0.4, tear) : R.range(-0.6, 0.6))]);
  for (let j = ny - 1; j >= 1; j--) pts.push([tornX ? R.range(-tear, tear) : R.range(-0.6, 0.6), (h * j) / ny]);
  return pts;
}
const polyPath = (x, pts, ox = 0, oy = 0) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a + ox, b + oy) : x.moveTo(a + ox, b + oy))); x.closePath(); };

// ------------------------------------------------------------------------------------------------ the paper shader
const PRINT_HEAD = /* glsl */ `
  uniform sampler2D uDist; uniform sampler2D uAux; uniform sampler2D uPaperTex;
  uniform vec3 uPaper; uniform vec3 uPaperBack; uniform vec3 uInk;
  uniform vec3 uCoast; uniform float uEcho[5]; uniform float uEchoA[5]; uniform float uEchoK[5]; uniform vec3 uEchoW; uniform float uEchoEnd;
  uniform vec2 uRules; uniform vec3 uRulesW; uniform vec2 uHatch; uniform vec3 uHatchW;
  uniform vec4 uGrat; uniform vec3 uGratW; uniform vec2 uLod; uniform vec4 uSeam;
  uniform vec4 uGrain; uniform vec2 uGrain2; uniform vec3 uGore; uniform float uTint[14];
  uniform vec2 uRulesFade; uniform float uSheetGap;
  varying vec3 vRest; varying float vCap; varying vec2 vSheet;
  float lineAA(float distPx, float wPx) {
    float w = max(wPx, 1.0);
    return (1.0 - smoothstep(w * 0.5 - 0.5, w * 0.5 + 0.5, distPx)) * min(wPx, 1.0);
  }
  float wrapd(float x) { return mod(x + 180.0, 360.0) - 180.0; }
  /** least singular value of the 2-column screen Jacobian (columns a, b): the true print scale, deg per px */
  float leastScale(float ja, float jb, float jc) {
    float jm = 0.5 * (ja + jc), jr = sqrt(max(0.25 * (ja - jc) * (ja - jc) + jb * jb, 0.0));
    return sqrt(max(jm - jr, 0.0));
  }`;
// --- the ball: every quantity from the unit-sphere point of the paper (aRest), so a lifted flap keeps its print
const PRELUDE_BALL = /* glsl */ `
    const float R2D = 57.29577951;
    vec3 P = normalize(vRest);
    float lat = asin(clamp(P.y, -1.0, 1.0)) * R2D;
    float lon = atan(P.x, P.z) * R2D;
    float sla = sin(lat / R2D), cla = max(cos(lat / R2D), 1e-3), slo = sin(lon / R2D), clo = cos(lon / R2D);
    vec3 E = vec3(clo, 0.0, -slo), N = vec3(-sla * slo, cla, -sla * clo);
    // screen derivatives of the surface point: the least-stretched scale (true print scale) and per-direction rates
    vec3 dPx = dFdx(P), dPy = dFdy(P);
    float pxIso = max(leastScale(dot(dPx, dPx), dot(dPx, dPy), dot(dPy, dPy)), 1e-7) * R2D;
    vec2 gE = R2D * vec2(dot(dPx, E), dot(dPy, E));                     // metric east-west deg per px
    vec2 gN = R2D * vec2(dot(dPx, N), dot(dPy, N));                     // latitude deg per px
    vec2 gCx = R2D * vec2(dPx.x, dPy.x), gCz = R2D * vec2(dPx.z, dPy.z); // cap plane
    float isCap = step(0.5, vCap);
    // which paper piece: gore k (seams along meridians) or a polar cap (edge along a circle of latitude)
    float gw = 360.0 / uGore.x;
    float kf = floor((wrapd(lon - uGore.y) + 180.0) / gw);
    float gc = wrapd(uGore.y + 0.5 * gw + kf * gw - 180.0);
    float dlon = wrapd(lon - gc);
    float seamD = mix((0.5 * gw - abs(dlon)) * cla, abs(lat) - uGore.z, isCap);
    float gs = max(mix(length(gE), length(gN), isCap), 1e-7);
    vec2 fx = mix(vec2(dlon * cla, lat), P.xz * R2D, isCap);          // flat print coordinates of this piece
    float piece = mix(kf, 12.0 + step(lat, 0.0), isCap);
    float inside = 1.0;`;
// --- the flat sheet of gores on the desk: 12 gores side by side (sinusoidal per gore, the same flat print as on the ball)
const PRELUDE_SHEET = /* glsl */ `
    const float R2D = 57.29577951;
    vec2 S = vSheet;                                   // sheet coordinates in degrees (x across the row, y = latitude)
    float gw = 360.0 / uGore.x, pitch = gw + uSheetGap;
    float kf = clamp(floor(S.x / pitch), 0.0, uGore.x - 1.0);
    float xg = S.x - (kf + 0.5) * pitch;
    float lat = clamp(S.y, -89.0, 89.0);
    float cla = max(cos(lat / R2D), 1e-3);
    float gc = wrapd(uGore.y + 0.5 * gw + kf * gw - 180.0);
    float lon = wrapd(gc + xg / cla);
    vec2 gE = vec2(dFdx(S.x), dFdy(S.x)), gN = vec2(dFdx(S.y), dFdy(S.y));
    vec2 gCx = vec2(0.0), gCz = vec2(0.0);
    float pxIso = max(leastScale(dot(vec2(gE.x, gN.x), vec2(gE.x, gN.x)), dot(vec2(gE.x, gN.x), vec2(gE.y, gN.y)), dot(vec2(gE.y, gN.y), vec2(gE.y, gN.y))), 1e-7);
    float isCap = 0.0;
    float seamD = 0.5 * gw * cla - abs(xg);
    float gs = max(length(gE), 1e-7);
    vec2 fx = vec2(xg, lat);
    float piece = kf;
    float inside = step(0.0, seamD) * (1.0 - step(uGore.z + 1.0, abs(S.y)));`;
const PRINT_BODY = /* glsl */ `
    vec2 fuv = vec2((lon + 180.0) / 360.0, (lat + 90.0) / 180.0);
    float d = texture2D(uDist, fuv).r;
    float ang = texture2D(uAux, fuv).r * 3.14159265;
    float tint = uTint[int(piece + 0.5)];
    // paper: mottling and fine grain per piece, a few foxing spots, a tint per piece
    float mott = texture2D(uPaperTex, fx / uGrain.z + vec2(piece * 0.37, piece * 0.61)).r;
    float fine = texture2D(uPaperTex, fx / uGrain.w).g;
    vec3 paper = uPaper * (1.0 + (mott - 0.5) * 2.0 * uGrain.x + (fine - 0.5) * 2.0 * uGrain.y + tint);
    float fox = smoothstep(0.7, 0.84, texture2D(uPaperTex, fx / 19.0 + vec2(0.37 + piece * 0.21, 0.11)).b);
    paper *= mix(vec3(1.0), vec3(0.93, 0.88, 0.8), fox * 0.5);
    // coastline + waterline echoes (widths: an engraver's px at the print scale, foreshortened across the line)
    float gd = max(length(vec2(dFdx(d), dFdy(d))), 1e-7);
    float fsd = clamp(pxIso / gd, 0.15, 1.0);
    float coast = lineAA(abs(d) / gd, clamp(uCoast.x / pxIso, uCoast.y, uCoast.z) * fsd);
    float wE = clamp(uEchoW.x / pxIso, uEchoW.y, uEchoW.z) * fsd;
    float echo = 0.0;
    for (int i = 0; i < 5; i++) echo = max(echo, lineAA(abs(d - uEcho[i]) / gd, wE * uEchoK[i]) * uEchoA[i]);
    float eGap = (uEcho[1] - uEcho[0]) / gd;
    float eMean = clamp(4.2 * wE * gd / uEchoEnd, 0.0, 0.7) * step(0.0, d) * (1.0 - smoothstep(uEchoEnd - 0.3, uEchoEnd, d));
    echo = mix(eMean, echo, smoothstep(uLod.x, uLod.y, eGap));
    // ruled seas: parallels of latitude beyond the echoes, fading out toward the caps
    float gl = max(length(gN), 1e-7);
    float rp = uRules.x / gl;
    float rd = abs(fract(lat / uRules.x + 0.5) - 0.5) * uRules.x / gl;
    float wR = clamp(uRulesW.x / pxIso, uRulesW.y, uRulesW.z) * clamp(pxIso / gl, 0.15, 1.0);
    float rl = mix(min(wR / rp, 1.0), lineAA(rd, wR), smoothstep(uLod.x, uLod.y, rp));
    float rules = rl * uRules.y * smoothstep(uEchoEnd, uEchoEnd + 1.2, d) * (1.0 - smoothstep(uRulesFade.x, uRulesFade.y, d)) * (1.0 - smoothstep(62.0, 72.0, abs(lat)));
    // land hatching, one direction per landmass, straight on each flat paper piece; it swells toward the coast
    float ca = cos(ang), sa = sin(ang);
    float hv = fx.x * ca + fx.y * sa;
    float gh = max(mix(length(ca * gE + sa * gN), length(ca * gCx + sa * gCz), isCap), 1e-7);
    float hp = uHatch.x / gh;
    float hd = abs(fract(hv / uHatch.x + 0.5) - 0.5) * uHatch.x / gh;
    float swell = 1.0 + 1.1 * exp(min(d, 0.0) / 1.2);
    float wH = clamp(uHatchW.x * swell / pxIso, uHatchW.y, uHatchW.z * swell) * clamp(pxIso / gh, 0.15, 1.0);
    float hl = mix(min(wH / hp, 1.0), lineAA(hd, wH), smoothstep(uLod.x, uLod.y, hp));
    float hatch = hl * uHatch.y * (1.0 - smoothstep(-0.3, -0.08, d));
    // dashed graticule every 30 deg (meridians fade out under the caps)
    float P30 = uGrat.x;
    float mlx = wrapd(lon - P30 * floor(lon / P30 + 0.5)) * cla;
    float gm = max(length(gE), 1e-7);
    float plat = lat - P30 * floor(lat / P30 + 0.5);
    float wG = clamp(uGratW.x / pxIso, uGratW.y, uGratW.z);
    float qm = fract(lat / uGrat.y), qp = fract(lon * cla / uGrat.y);
    float em = 1.5 * gl / uGrat.y, ep = 1.5 * gm / uGrat.y;
    float onM = smoothstep(0.0, em, qm) * (1.0 - smoothstep(uGrat.z - em, uGrat.z, qm));
    float onP = smoothstep(0.0, ep, qp) * (1.0 - smoothstep(uGrat.z - ep, uGrat.z, qp));
    float grat = max(lineAA(abs(mlx) / gm, wG * clamp(pxIso / gm, 0.15, 1.0)) * onM * (1.0 - smoothstep(68.0, 75.0, abs(lat))),
                     lineAA(abs(plat) / gl, wG * clamp(pxIso / gl, 0.15, 1.0)) * onP) * uGrat.w;
    float ink = 1.0 - (1.0 - coast) * (1.0 - echo) * (1.0 - rules) * (1.0 - hatch) * (1.0 - grat);
    ink = clamp(ink * (1.0 - (fine - 0.5) * 2.0 * uGrain2.x), 0.0, 1.0) * inside;
    vec3 colr = mix(paper, uInk, ink);
    float sPx = abs(seamD) / gs;
  #ifdef SHEET
    // the printed sheet: a dashed cut line round every gore
    float qd = fract(lat / 1.7);
    float cutDash = smoothstep(0.0, 0.08, qd) * (1.0 - smoothstep(0.5, 0.58, qd)) * (1.0 - step(uGore.z + 1.0, abs(lat)));
    colr = mix(colr, uInk, lineAA(sPx, 1.4) * 0.8 * cutDash);
  #else
    // the seams: the paper edge dips a touch and a dark hairline marks the join
    colr *= 1.0 - uSeam.z * exp(-sPx / uSeam.w);
    colr = mix(colr, uInk, lineAA(sPx, uSeam.y) * uSeam.x);
    // the plain back of the paper (seen only where the last gore's edge lifts)
    colr = mix(uPaperBack * (1.0 + (mott - 0.5) * 0.08), colr, gl_FrontFacing ? 1.0 : 0.0);
  #endif
    diffuseColor.rgb = colr;`;
const PRINT_FRAG_BALL = "{" + PRELUDE_BALL + PRINT_BODY + "}";
const PRINT_FRAG_SHEET = "{" + PRELUDE_SHEET + PRINT_BODY + "}";

// ------------------------------------------------------------------------------------------------ ribbons on the ball
const PEN_VS = /* glsl */ `
  attribute vec3 aSideDir; attribute float aSide; attribute float aS;
  uniform float uHW; uniform float uHWpx; uniform float uPxK;
  varying float vS; varying float vSide; varying float vHWpx;
  void main() {
    vec4 wc = modelMatrix * vec4(position, 1.0);
    float pxw = max(length(cameraPosition - wc.xyz) * uPxK, 1e-6);
    vec3 sd = normalize((modelMatrix * vec4(aSideDir, 0.0)).xyz);
    float hw = max(uHW, uHWpx * pxw);
    vec3 p = wc.xyz + sd * aSide * hw;
    vS = aS; vSide = aSide; vHWpx = hw / pxw;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;
const PEN_FS = /* glsl */ `
  uniform float uProg; uniform vec3 uColor; uniform float uAlpha; uniform float uStreak;
  varying float vS; varying float vSide; varying float vHWpx;
  void main() {
    float fs = max(fwidth(vS), 1e-5);
    float cut = 1.0 - smoothstep(uProg - fs, uProg, vS);
    float edge = 1.0 - smoothstep(1.0 - 1.2 / max(vHWpx, 0.6), 1.0, abs(vSide));
    float streak = 1.0 - uStreak * (0.5 + 0.5 * sin(vS * 1.7 + vSide * 1.3)) * (0.6 + 0.4 * abs(vSide));
    float a = cut * edge * uAlpha * streak;
    if (a < 0.003) discard;
    gl_FragColor = vec4(uColor, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/**
 * createStyle(stage, opts?) -> style   opts: { post = true }
 */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, GL = spec.globe, PR = spec.print;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  stage.scene.background = col(P.bg);
  const pxK = (2 * Math.tan(((spec.camera.fov ?? 28) * Math.PI) / 360)) / stage.height;
  // a small studio reflection for the metal parts only (brass, steel, glass heads); the paper stays matte
  const pmrem = new THREE.PMREMGenerator(stage.renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  const brassMat = new THREE.MeshStandardMaterial({ color: col(P.brass), metalness: 0.85, roughness: 0.34, envMap: envTex, envMapIntensity: 0.9 });
  brassMat.name = "brass";
  const steelMat = new THREE.MeshStandardMaterial({ color: col(P.steel), metalness: 0.9, roughness: 0.25, envMap: envTex, envMapIntensity: 1.0 });
  steelMat.name = "steel";
  const headMat = new THREE.MeshStandardMaterial({ color: col(P.accent), metalness: 0.0, roughness: 0.18, envMap: envTex, envMapIntensity: 0.7 });
  headMat.name = "pinHead";
  const shadowOn = (m, cast = true, receive = true) => { m.castShadow = cast; m.receiveShadow = receive; return m; };

  // ---------------------------------------------------------------- desk
  function desk({ pool = [-1.6, -1.8], radius = 9.5, floor = 0.3 } = {}) {
    const g = new THREE.PlaneGeometry(80, 80); g.rotateX(-Math.PI / 2);
    const mat = materials.desk;
    if (mat.map) { mat.map.repeat.set(12, 12); mat.map.anisotropy = 8; mat.map.wrapS = mat.map.wrapT = THREE.RepeatWrapping; }
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uPool = { value: new THREE.Vector4(pool[0], pool[1], radius, floor) };
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vDeskW;")
        .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvDeskW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform vec4 uPool; varying vec3 vDeskW;")
        .replace("#include <map_fragment>", "#include <map_fragment>\n{ vec2 q = (vDeskW.xz - uPool.xy) / uPool.z; diffuseColor.rgb *= mix(uPool.w, 1.0, exp(-dot(q, q))); }");
    };
    mat.customProgramCacheKey = () => "collage-globe-desk-1";
    const m = shadowOn(new THREE.Mesh(g, mat), false, true);
    m.name = "desk";
    stage.scene.add(m);
    return { mesh: m };
  }

  // ---------------------------------------------------------------- the paper globe
  const U = {
    uDist: { value: null }, uAux: { value: null }, uPaperTex: { value: null },
    uPaper: { value: col(P.paper) }, uPaperBack: { value: col(P.paperBack) }, uInk: { value: col(P.ink) },
    uCoast: { value: new THREE.Vector3(PR.coast.w, PR.coast.px[0], PR.coast.px[1]) },
    uEcho: { value: PR.echo.offsets.slice() }, uEchoA: { value: PR.echo.alpha.slice() }, uEchoK: { value: PR.echo.widthK.slice() },
    uEchoW: { value: new THREE.Vector3(PR.echo.w, PR.echo.px[0], PR.echo.px[1]) },
    uEchoEnd: { value: PR.echo.offsets[PR.echo.offsets.length - 1] + 0.5 },
    uRules: { value: new THREE.Vector2(PR.rules.spacing, PR.rules.alpha) },
    uRulesW: { value: new THREE.Vector3(PR.rules.w, PR.rules.px[0], PR.rules.px[1]) },
    uHatch: { value: new THREE.Vector2(PR.hatch.spacing, PR.hatch.alpha) },
    uHatchW: { value: new THREE.Vector3(PR.hatch.w, PR.hatch.px[0], PR.hatch.px[1]) },
    uGrat: { value: new THREE.Vector4(PR.grat.every, PR.grat.dash, PR.grat.duty, PR.grat.alpha) },
    uGratW: { value: new THREE.Vector3(PR.grat.w, PR.grat.px[0], PR.grat.px[1]) },
    uLod: { value: new THREE.Vector2(PR.lod[0], PR.lod[1]) },
    uSeam: { value: new THREE.Vector4(PR.seam.dark, PR.seam.px, PR.seam.valley, PR.seam.valleyPx) },
    uGrain: { value: new THREE.Vector4(PR.grain.mottle, PR.grain.fine, PR.grain.mottleScale, PR.grain.fineScale) },
    uGrain2: { value: new THREE.Vector2(PR.grain.ink, 0) },
    uGore: { value: new THREE.Vector3(GL.gores, GL.seam0, GL.capLat) },
    uTint: { value: (() => { const R = rng(1852); return Array.from({ length: 14 }, () => R.range(-1, 1) * PR.grain.goreTint); })() },
    uRulesFade: { value: new THREE.Vector2(PR.rules.fade[0], PR.rules.fade[1]) },
    uSheetGap: { value: spec.sheet.gap },
  };
  function printMaterial(side, key) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93, metalness: 0, side });
    mat.name = "print-" + key;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec3 aRest; attribute float aCap; varying vec3 vRest; varying float vCap;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = aRest; vCap = aCap;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\n" + PRINT_HEAD)
        .replace("#include <map_fragment>", PRINT_FRAG_BALL);
    };
    mat.customProgramCacheKey = () => "collage-globe-print-" + key;
    return mat;
  }
  /** gore k as a grid (across x along); lift(u, lat) -> radial lift in radii */
  function goreGrid(k, liftFn) {
    const A = GL.seg.across, L = GL.seg.along, w = 360 / GL.gores, c = GL.seam0 + w / 2 + k * w - 180;
    const lat0 = -(GL.capLat + 1), lat1 = GL.capLat + 1;
    const pos = [], rest = [], cap = [], idx = [], meta = [];
    for (let j = 0; j <= L; j++) {
      const lat = lat0 + ((lat1 - lat0) * j) / L;
      for (let i = 0; i <= A; i++) {
        const u = -1 + (2 * i) / A, lon = c + (u * w) / 2;
        const p = G.lonLatToVec(lon, lat), r = 1 + (liftFn ? liftFn(u, lat) : 0);
        pos.push(p[0] * r, p[1] * r, p[2] * r); rest.push(...p); cap.push(0); meta.push([u, lon, lat]);
      }
    }
    for (let j = 0; j < L; j++) for (let i = 0; i < A; i++) {
      const a = j * (A + 1) + i, b = a + 1, cc = a + A + 1, d = cc + 1;
      idx.push(a, b, d, a, d, cc);
    }
    return { pos, rest, cap, idx, meta };
  }
  function capGrid(north) {
    const S = 96, Rn = 7, pos = [], rest = [], cap = [], idx = [], sgn = north ? 1 : -1, r = 1.0016;
    for (let j = 0; j <= Rn; j++) {
      const lat = sgn * (GL.capLat + ((90 - GL.capLat) * j) / Rn);
      for (let i = 0; i <= S; i++) {
        const lon = -180 + (360 * i) / S, p = G.lonLatToVec(lon, lat);
        pos.push(p[0] * r, p[1] * r, p[2] * r); rest.push(...p); cap.push(1);
      }
    }
    for (let j = 0; j < Rn; j++) for (let i = 0; i < S; i++) {
      const a = j * (S + 1) + i, b = a + 1, cc = a + S + 1, d = cc + 1;
      if (north) idx.push(a, b, d, a, d, cc); else idx.push(a, d, b, a, cc, d);
    }
    return { pos, rest, cap, idx };
  }
  function mergeGrids(parts) {
    const pos = [], rest = [], cap = [], idx = [];
    for (const g of parts) {
      const base = pos.length / 3;
      pos.push(...g.pos); rest.push(...g.rest); cap.push(...g.cap);
      for (const i of g.idx) idx.push(i + base);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("aRest", new THREE.Float32BufferAttribute(rest, 3));
    geo.setAttribute("aCap", new THREE.Float32BufferAttribute(cap, 1));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  function globe() {
    const F = G.bakeSphereField({ ...PR.field, angles: PR.angles, smooth: PR.smooth });
    const n = F.w * F.h, half = new Uint16Array(n), aux = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      half[i] = THREE.DataUtils.toHalfFloat(F.dist[i]);
      aux[i * 4] = Math.round(clamp(F.ang[i] / Math.PI, 0, 1) * 255);
      aux[i * 4 + 3] = 255;
    }
    const mk = (data, fmt, type) => {
      const t = new THREE.DataTexture(data, F.w, F.h, fmt, type);
      t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
      t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = THREE.NoColorSpace;
      t.needsUpdate = true;
      return t;
    };
    const dist = mk(half, THREE.RedFormat, THREE.HalfFloatType), auxT = mk(aux, THREE.RGBAFormat, THREE.UnsignedByteType);
    const pc = paintPixels(256, (u, v) => [
      fbm2(u * 5, v * 5, { seed: 11, octaves: 4, period: 5 }),
      0.5 * fbm2(u * 48, v * 48, { seed: 23, octaves: 2, period: 48 }) + 0.5 * fbm2(u * 96, v * 96, { seed: 29, octaves: 1, period: 96 }),
      fbm2(u * 9, v * 9, { seed: 37, octaves: 3, period: 9 }),
    ]);
    const paperTex = canvasTexture(pc, { srgb: false, anisotropy: 4 });
    paperTex.wrapS = paperTex.wrapT = THREE.RepeatWrapping;
    U.uDist.value = dist; U.uAux.value = auxT; U.uPaperTex.value = paperTex;
    uploadTexture(stage, dist, auxT, paperTex);

    // lean (which way the axis leans) > tilt (how far) > spin: the same order globe-plan.makeGlobe replays
    const lean = new THREE.Group(); lean.name = "globeLean";
    lean.position.set(...GL.centre); lean.rotation.y = (GL.tiltAz ?? 0) * D2R;
    const tilt = new THREE.Group(); tilt.name = "globeTilt";
    tilt.rotation.z = -GL.tilt * D2R;
    const spin = new THREE.Group(); spin.name = "globeSpin";
    lean.add(tilt); tilt.add(spin);
    stage.scene.add(lean);
    // the plaster ball under the paper (seen only under the lifted edge)
    const core = shadowOn(new THREE.Mesh(new THREE.SphereGeometry(0.995, 96, 64), new THREE.MeshStandardMaterial({ color: col(GL.core), roughness: 0.95 })));
    core.name = "core";
    spin.add(core);
    // eleven glued gores (a few edges lift a hair near the poles) + the two caps: one mesh
    const lifts = { 1: [1, 52, 70], 6: [-1, -64, -48], 10: [1, 18, 40] };
    const parts = [];
    for (let k = 0; k < GL.gores; k++) {
      if (k === GL.peel.gore) continue;
      const L = lifts[k];
      parts.push(goreGrid(k, L ? (u, lat) => GL.lift * smoothstep(0.55, 1, u * L[0]) * smoothstep(L[1] - 6, L[1] + 2, lat) * (1 - smoothstep(L[2] - 2, L[2] + 6, lat)) : null));
    }
    parts.push(capGrid(true), capGrid(false));
    const matF = printMaterial(THREE.FrontSide, "f"), matD = printMaterial(THREE.DoubleSide, "d");
    const gores = shadowOn(new THREE.Mesh(mergeGrids(parts), matF));
    gores.name = "gores";
    spin.add(gores);
    // the last gore: its free edge peels up and presses flat (positions rewritten from t)
    const pg = goreGrid(GL.peel.gore, null);
    const peelGeo = mergeGrids([pg]);
    const peel = shadowOn(new THREE.Mesh(peelGeo, matD));
    peel.name = "peelGore";
    spin.add(peel);
    const PE = GL.peel, cap0 = GL.capLat;
    let lastA = null;
    function setPeel(A) {
      if (A === lastA) return;
      lastA = A;
      const pa = peelGeo.attributes.position;
      pg.meta.forEach(([u, lon, lat], i) => {
        const q = clamp((u * PE.edge - PE.from) / (1 - PE.from), 0, 1);
        const zl = (lat - PE.lat[0]) / PE.lat[1];
        const prof = Math.exp(-zl * zl) * smoothstep(cap0 - 2, cap0 - 16, Math.abs(lat));   // an unglued patch, not the whole edge
        const lift = A * prof * q * q;
        const back = -PE.edge * (A / Math.max(PE.height, 1e-6)) * prof * q * q * PE.slide * 30;
        const p = G.lonLatToVec(lon + back, lat), r = 1 + lift;
        pa.setXYZ(i, p[0] * r, p[1] * r, p[2] * r);
      });
      pa.needsUpdate = true;
      peelGeo.computeVertexNormals();
      peelGeo.computeBoundingSphere();
    }
    return {
      tilt, spin, gores, peel, field: F,
      update(t, spinDeg) {
        spin.rotation.y = spinDeg * D2R;
        const u = clamp((t - PE.flat[0]) / (PE.flat[1] - PE.flat[0]), 0, 1);
        setPeel(+(PE.height * (1 - ease.inOutCubic(u))).toFixed(6));
      },
    };
  }

  // ---------------------------------------------------------------- the stand: turned wood, brass collar, meridian arc
  function stand(gl) {
    const S = spec.stand, C = GL.centre, A = S.arc;
    const yTop = C[1] - A.rOut - 0.005;
    const prof = [[0, 0], [S.baseR, 0], [S.baseR + 0.012, 0.018], [S.baseR, 0.042], [S.baseR - 0.05, 0.058], [S.baseR - 0.1, 0.064],
      [S.baseR - 0.14, 0.09], [0.32, 0.11], [0.2, 0.125], [0.13, 0.15], [0.105, 0.19], [0.125, 0.23], [0.15, 0.27], [0.14, 0.31],
      [0.1, 0.36], [0.07, 0.41], [0.06, yTop - 0.07], [0.075, yTop - 0.045], [0.0, yTop - 0.04]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    const wood = materials.stand;
    if (wood.map) { wood.map.wrapS = wood.map.wrapT = THREE.RepeatWrapping; wood.map.repeat.set(2, 1); }
    const base = shadowOn(new THREE.Mesh(new THREE.LatheGeometry(prof, 96), wood));
    base.name = "standWood";
    stage.scene.add(base);
    const collar = shadowOn(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 0.07, 48), brassMat));
    collar.position.set(0, yTop - 0.01, 0); collar.name = "collar";
    stage.scene.add(collar);
    // meridian half-arc in the tilt frame: the right half of the circle in local XY (N through +X to S)
    const sh = new THREE.Shape();
    sh.absarc(0, 0, A.rOut, -Math.PI / 2, Math.PI / 2, false);
    sh.absarc(0, 0, A.rIn, Math.PI / 2, -Math.PI / 2, true);
    const arcGeo = new THREE.ExtrudeGeometry(sh, { depth: A.thick, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 96 });
    arcGeo.translate(0, 0, -A.thick / 2);
    const arc = shadowOn(new THREE.Mesh(arcGeo, brassMat));
    arc.name = "meridianArc";
    gl.tilt.add(arc);
    // pole pins: axis stubs through the caps to the arc, with a nut outside
    for (const s of [1, -1]) {
      const pin = shadowOn(new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, A.rOut - 0.98 + 0.02, 20), brassMat));
      pin.position.set(0, s * (0.98 + (A.rOut - 0.98) / 2), 0);
      gl.tilt.add(pin);
      const nut = shadowOn(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 6), brassMat));
      nut.position.set(0, s * (A.rOut + 0.012), 0);
      gl.tilt.add(nut);
      const boss = shadowOn(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.012, 32), brassMat));
      boss.position.set(0, s * 1.004, 0);
      gl.spin.add(boss);
    }
    // the arc meets the stem at the world-bottom point: a short brass block there
    const blk = shadowOn(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, A.thick + 0.02), brassMat));
    const bl = new THREE.Vector3(0, -(A.rOut + 0.012), 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), GL.tilt * D2R);
    blk.position.copy(bl); blk.rotation.z = GL.tilt * D2R;
    gl.tilt.add(blk);
    return { base, arc };
  }

  // ---------------------------------------------------------------- the printed sheet of gores lying on the desk
  /** sheet({ centre [x, z], yaw (rad) }) — call after globe() (it shares the baked field). Twelve gores side by side,
   *  each the same flat print that is glued on the ball, with dashed cut lines; the margins curl up a little. */
  function sheet({ centre = [-4.4, -1.6], yaw = 0 } = {}) {
    const SS = spec.sheet, k = D2R;                    // world units per degree (the ball's scale, R = 1)
    const wDeg = GL.gores * (360 / GL.gores + SS.gap), hDeg = 2 * (GL.capLat + 1);
    const W = wDeg * k + 2 * SS.margin, H = hDeg * k + 2 * SS.margin;
    const g = new THREE.PlaneGeometry(W, H, 140, 48);
    g.rotateX(-Math.PI / 2);
    const pa = g.attributes.position, sheetUV = [];
    for (let i = 0; i < pa.count; i++) {
      const X = pa.getX(i), Z = pa.getZ(i);
      const sx = 1 - smoothstep(0, SS.curl.reach, W / 2 - Math.abs(X)), sz = 1 - smoothstep(0, SS.curl.reach, H / 2 - Math.abs(Z));
      pa.setY(i, SS.curl.edge * 0.5 * (sx * sx + sz * sz) + SS.curl.corner * sx * sx * sz * sz);
      sheetUV.push((X + W / 2 - SS.margin) / k, -Z / k);
    }
    g.setAttribute("aSheet", new THREE.Float32BufferAttribute(sheetUV, 2));
    g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 });
    mat.name = "goreSheet";
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec2 aSheet; varying vec2 vSheet;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSheet = aSheet;");
      sh.fragmentShader = "#define SHEET\n" + sh.fragmentShader
        .replace("#include <common>", "#include <common>\n" + PRINT_HEAD)
        .replace("#include <map_fragment>", PRINT_FRAG_SHEET);
    };
    mat.customProgramCacheKey = () => "collage-globe-sheet";
    const mesh = shadowOn(new THREE.Mesh(g, mat), true, true);
    mesh.position.set(centre[0], 0.004, centre[1]);
    mesh.rotation.y = yaw;
    mesh.name = "goreSheet";
    stage.scene.add(mesh);
    return { mesh, W, H };
  }

  // ---------------------------------------------------------------- vermilion tape bands
  function bands(list) {
    const B = spec.band;
    const fib = paintPixels(128, (u, v) => [fbm2(u * 32, v * 4, { seed: 71, octaves: 2, period: 32 }), fbm2(u * 64, v * 2, { seed: 73, octaves: 1, period: 64 }), 0.5]);
    const fibTex = canvasTexture(fib, { srgb: false, anisotropy: 4 });
    fibTex.wrapS = fibTex.wrapT = THREE.RepeatWrapping;
    const items = list.map((b) => {
      const NL = 720, NA = 4, pos = [], aLon = [], aAc = [], idx = [];
      for (let i = 0; i <= NL; i++) {
        const lon = -180 + (360 * i) / NL;
        for (let j = 0; j <= NA; j++) {
          const ac = -1 + (2 * j) / NA, lat = b.lat + ac * B.halfWidth, r = B.r + 0.0012 * (1 - ac * ac);
          const p = G.lonLatToVec(lon, lat, r);
          pos.push(...p); aLon.push(lon); aAc.push(ac);
        }
      }
      for (let i = 0; i < NL; i++) for (let j = 0; j < NA; j++) {
        const a = i * (NA + 1) + j, c = a + NA + 1;
        idx.push(a, c, a + 1, a + 1, c, c + 1);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute("aLon", new THREE.Float32BufferAttribute(aLon, 1));
      geo.setAttribute("aAcross", new THREE.Float32BufferAttribute(aAc, 1));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const u = { uStart: { value: b.lonStart }, uReveal: { value: 0 }, uLift: { value: B.lift }, uLiftDeg: { value: B.liftDeg }, uTear: { value: B.tear },
        uDim: { value: 0 }, uAccent: { value: col(P.accent) }, uDeep: { value: col(P.accentDeep) }, uPale: { value: col(P.accentPale) }, uFib: { value: fibTex } };
      const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.58, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      mat.name = "band-" + b.id;
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, u);
        sh.vertexShader = sh.vertexShader
          .replace("#include <common>", "#include <common>\nattribute float aLon; attribute float aAcross; uniform float uStart; uniform float uReveal; uniform float uLift; uniform float uLiftDeg; varying float vRel; varying float vAc; varying float vLon;")
          .replace("#include <begin_vertex>", `#include <begin_vertex>
            float rel = mod(aLon - uStart + 360.0, 360.0);       // laid from the start longitude eastward
            float behind = uReveal - rel;                          // degrees behind the head
            float drawing = 1.0 - step(359.9, uReveal);
            transformed *= 1.0 + uLift * (1.0 - smoothstep(0.0, uLiftDeg, behind)) * drawing * step(-1.0, behind);
            vRel = rel; vAc = aAcross; vLon = aLon;`);
        sh.fragmentShader = sh.fragmentShader
          .replace("#include <common>", "#include <common>\nuniform float uStart; uniform float uReveal; uniform float uTear; uniform float uDim; uniform vec3 uAccent; uniform vec3 uDeep; uniform vec3 uPale; uniform sampler2D uFib; varying float vRel; varying float vAc; varying float vLon;")
          .replace("#include <map_fragment>", `{
            float drawing = 1.0 - step(359.9, uReveal);
            float tear = uTear * (0.55 + 0.45 * sin(vAc * 7.0 + 1.3) * cos(vAc * 17.0 + 0.4));
            float relF = mod(vLon - uStart + 360.0, 360.0);       // per fragment (no wrap inside a quad)
            if (relF > uReveal - tear * drawing) discard;
            float f = texture2D(uFib, vec2(vLon / 9.0, vAc * 0.5 + 0.5)).r;
            vec3 c = uAccent * (1.0 + (f - 0.5) * 0.16);
            c = mix(c, uDeep, smoothstep(0.78, 0.98, abs(vAc)) * 0.55);
            c = mix(c, uPale, uDim);
            diffuseColor.rgb = c;
          }`);
      };
      mat.customProgramCacheKey = () => "collage-globe-band";
      const mesh = shadowOn(new THREE.Mesh(geo, mat), false, true);
      mesh.name = "band-" + b.id;
      mesh.renderOrder = 2;
      return { b, mesh, u };
    });
    return {
      items,
      /** update(t, dimOf(i, t) -> 0..1) */
      update(t, dimOf = () => 0) {
        items.forEach((it, i) => {
          const r = it.b.reveal(t);
          it.u.uReveal.value = r;
          it.u.uDim.value = dimOf(i, t);
          it.mesh.visible = r > 0.01;
        });
      },
      attach(parent) { items.forEach((it) => parent.add(it.mesh)); },
    };
  }

  // ---------------------------------------------------------------- pin flags
  function flagLines(name, deg) {
    const words = name.split(" ");
    if (words.length === 1) return [name, deg];
    if (words[0] === "TROPIC") return ["TROPIC OF", words.slice(2).join(" "), deg];
    return [words[0], words.slice(1).join(" "), deg];
  }
  function flagCanvas(lines, seed, aspect, hang) {
    const R = rng(seed), H = 300, W = Math.round(H * aspect);
    const c = newCanvas(W, H), x = c.getContext("2d");
    const pts = tornRect(R, W - 16, H - 16, { tear: 8, teeth: 6, tornX: true, tornY: false });
    polyPath(x, pts, 8, 8);
    x.fillStyle = P.accent; x.fill();
    x.save(); x.clip();
    for (let k = 0; k < 10; k++) { x.fillStyle = `rgba(255,225,200,${0.04 + 0.05 * R.next()})`; x.fillRect(0, R.range(0, H), W, R.range(1, 4)); }
    x.fillStyle = "rgba(90,20,10,0.16)"; x.fillRect(0, hang > 0 ? H - 18 : 8, W, 10);   // the fold over the pin
    x.restore();
    const n = lines.length, lh = (H - 52) / n, fontPx = Math.round(lh * 0.86);
    x.font = `700 ${fontPx}px ${spec.fonts.type}`; x.letterSpacing = "3px";
    x.fillStyle = P.black; x.textAlign = "left"; x.textBaseline = "middle";
    const widest = Math.max(...lines.map((l) => x.measureText(l).width));
    const k = Math.min(1, (W - 60) / widest);
    lines.forEach((l, i) => {
      x.save();
      x.translate(30, 34 + lh * (i + 0.5));
      x.scale(k, 1);
      x.fillText(l, 0, 2);
      x.restore();
    });
    return c;
  }
  function flags(list) {
    const Q = spec.pin, F = spec.flag;
    const items = list.map((f, i) => {
      const lines = flagLines(f.name, f.deg);
      const h = F.h * (lines.length === 2 ? 0.74 : 1), w = F.w;
      const hang = f.hang ?? -1;
      const tex = canvasTexture(flagCanvas(lines, 300 + i, w / h, hang), { anisotropy: 8 });
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      const g = new THREE.PlaneGeometry(w, h, 12, 1);
      const pa = g.attributes.position;
      // a gentle wave, stronger at the free edge (away from the pin)
      for (let v = 0; v < pa.count; v++) { const xx = pa.getX(v), yy = pa.getY(v); pa.setZ(v, F.curl * Math.sin(Math.PI * (xx / w + 0.5)) * (0.4 + 0.6 * (0.5 + hang * yy / h))); }
      g.computeVertexNormals();
      g.translate(-Q.len + F.gap + w / 2, hang * (h / 2 + 0.004), 0);
      const front = shadowOn(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.7, metalness: 0, side: THREE.FrontSide })));
      const back = shadowOn(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col(P.flagBack), map: tex, alphaTest: 0.5, roughness: 0.8, side: THREE.BackSide })), false, true);
      // the back of the flag is plain (no type): keep the map's alpha for the torn edge, take the colour from `color`
      back.material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb = diffuse;"); };
      back.material.customProgramCacheKey = () => "collage-globe-flagback";
      const shaftLen = Q.len + Q.inside;
      const shaft = shadowOn(new THREE.Mesh(new THREE.CylinderGeometry(Q.r, Q.r * 0.6, shaftLen, 12).rotateZ(Math.PI / 2), steelMat));
      shaft.position.x = -Q.len + shaftLen / 2;
      const head = shadowOn(new THREE.Mesh(new THREE.SphereGeometry(Q.head, 24, 16), headMat));
      head.position.x = -Q.len - Q.head * 0.6;
      const grp = new THREE.Group();
      grp.add(front, back, shaft, head);
      grp.name = "flag-" + f.id;
      const basis = new THREE.Matrix4().makeBasis(v3(f.x), v3(f.y), v3(f.z));
      const q0 = new THREE.Quaternion().setFromRotationMatrix(basis);
      const entry = v3(f.entry).multiplyScalar(spec.band.r);
      // the pin is pushed in from the camera side, finishing along its own axis
      const flyDir = v3(f.axis).multiplyScalar(0.1).add(v3(f.z).multiplyScalar(0.95));
      return { f, grp, q0, entry, axis: v3(f.axis), flyDir };
    });
    const qa = new THREE.Quaternion(), zAx = new THREE.Vector3(0, 0, 1);
    return {
      items,
      attach(parent) { items.forEach((it) => parent.add(it.grp)); },
      update(t) {
        for (const it of items) {
          const t0 = it.f.land - F.flyDur;
          if (t < t0) { it.grp.visible = false; continue; }
          it.grp.visible = true;
          const u = clamp((t - t0) / F.flyDur, 0, 1), fly = F.fly * (1 - ease.inQuad(u));
          it.grp.position.copy(it.entry).addScaledVector(it.flyDir, fly);
          const v = Math.max(0, t - it.f.land);
          const wob = 0.07 * Math.exp(-v / 0.16) * Math.sin(v * 44) * (t >= it.f.land ? 1 : 0);
          qa.setFromAxisAngle(zAx, wob);
          it.grp.quaternion.copy(it.q0).multiply(qa);
        }
      },
    };
  }

  // ---------------------------------------------------------------- felt pen on the ball
  function pen(strokes) {
    const Q = spec.pen;
    const items = strokes.map((st) => {
      const pos = [], side = [], sdir = [], arc = [], idx = [], n = st.pts.length;
      for (let i = 0; i < n; i++) {
        const p = st.pts[i], a = st.pts[Math.max(0, i - 1)], b = st.pts[Math.min(n - 1, i + 1)];
        const tg = G.vec.norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), sd = G.vec.norm(G.vec.cross(p, tg));
        for (const s of [-1, 1]) { pos.push(p[0] * Q.r, p[1] * Q.r, p[2] * Q.r); side.push(s); sdir.push(...sd); arc.push(st.cum[i]); }
      }
      for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute("aSide", new THREE.Float32BufferAttribute(side, 1));
      geo.setAttribute("aSideDir", new THREE.Float32BufferAttribute(sdir, 3));
      geo.setAttribute("aS", new THREE.Float32BufferAttribute(arc, 1));
      geo.setIndex(idx);
      geo.computeBoundingSphere();
      const mat = new THREE.ShaderMaterial({
        uniforms: { uHW: { value: (st.width / 2) * D2R }, uHWpx: { value: Q.hwPx }, uPxK: { value: pxK }, uProg: { value: 0 }, uColor: { value: col(P.pen) }, uAlpha: { value: Q.alpha }, uStreak: { value: Q.streak } },
        vertexShader: PEN_VS, fragmentShader: PEN_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 5; mesh.name = "pen-" + st.id; mesh.frustumCulled = false;
      return { st, mesh, mat };
    });
    return {
      items,
      attach(parent) { items.forEach((it) => parent.add(it.mesh)); },
      update(t) {
        for (const it of items) {
          const u = clamp((t - it.st.start) / it.st.dur, 0, 1);
          it.mat.uniforms.uProg.value = ease.inOutSine(u) * it.st.length;
          it.mesh.visible = u > 0;
        }
      },
    };
  }

  // ---------------------------------------------------------------- cut-out letter squares on the desk
  const PAPERS = { black: [P.black, P.white], white: [P.white, P.black], accent: [P.accent, P.black] };
  function squareCanvas(row, seed) {
    const R = rng(seed), N = 192, c = newCanvas(N, N), x = c.getContext("2d");
    const [bg, fg] = PAPERS[row.paper] ?? PAPERS.white;
    const j = () => R.range(-7, 5);
    polyPath(x, [[8 + j(), 8 + j()], [N - 8 - j(), 8 + j()], [N - 8 - j(), N - 8 - j()], [8 + j(), N - 8 - j()]]);
    x.fillStyle = bg; x.fill();
    if (row.paper === "white") { x.strokeStyle = "rgba(60,50,40,0.22)"; x.lineWidth = 2; x.stroke(); }
    x.save(); x.clip();
    for (let k = 0; k < 40; k++) { x.fillStyle = row.paper === "black" ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.05)"; x.fillRect(R.range(0, N), R.range(0, N), R.range(1, 3), R.range(1, 3)); }
    x.restore();
    const face = spec.fonts.cutout[row.face % spec.fonts.cutout.length];
    let px = Math.round(150 * face.k);
    x.font = `${face.style} ${face.weight} ${px}px ${face.family}, Georgia, serif`;
    let m = x.measureText(row.ch);
    const gw = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, gh = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    const fit = Math.min(1, 132 / Math.max(gw, 1), 138 / Math.max(gh, 1));
    if (fit < 1) { px = Math.floor(px * fit); x.font = `${face.style} ${face.weight} ${px}px ${face.family}, Georgia, serif`; m = x.measureText(row.ch); }
    x.save();
    x.translate(N / 2 + R.range(-5, 5), N / 2 + R.range(-4, 4));
    x.rotate(R.range(-0.07, 0.07));
    x.fillStyle = fg;
    x.fillText(row.ch, -(m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    x.restore();
    return c;
  }
  /** squares(rows, frame: { origin [x, y, z], yaw (rad) }) -> { update(t) } — rows laid out with x = right, y = away */
  function squares(rows, frame) {
    const Q = spec.square, yaw = frame.yaw;
    const ux = [Math.cos(yaw), 0, -Math.sin(yaw)], uy = [-Math.sin(yaw), 0, -Math.cos(yaw)];
    const items = rows.map((r, i) => {
      const tex = canvasTexture(squareCanvas(r, 500 + i), { anisotropy: 8 }); tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      const mesh = shadowOn(new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.88, metalness: 0, side: THREE.DoubleSide })));
      mesh.name = `sq-${r.group}-${i}`;
      const X = frame.origin[0] + ux[0] * r.x + uy[0] * r.y, Z = frame.origin[2] + ux[2] * r.x + uy[2] * r.y;
      stage.scene.add(mesh);
      return { r, mesh, X, Z };
    });
    return {
      items,
      update(t) {
        for (const it of items) {
          const r = it.r, t0 = r.land - Q.fall;
          if (t < t0) { it.mesh.visible = false; continue; }
          it.mesh.visible = true;
          let h, k, sp;
          if (t < r.land) { const u = (t - t0) / Q.fall; h = Q.h0 * (1 - u * u); k = 1 + (Q.scale0 - 1) * (1 - u); sp = r.spin * (1 - u); }
          else { const v = t - r.land; h = Math.exp(-v / 0.05) * Math.abs(Math.sin(v * 40)) * 0.1 * (v < Q.settle ? 1 : 0); k = 1 + 0.03 * Math.exp(-v / 0.04); sp = 0; }
          h = h * r.size + Q.lift;
          it.mesh.position.set(it.X, frame.origin[1] + h, it.Z);
          it.mesh.rotation.set(r.rot3[0], yaw + r.angle + sp, r.rot3[1], "YXZ");
          it.mesh.scale.set(k * r.size, 1, k * r.size);
        }
      },
    };
  }

  // ---------------------------------------------------------------- caption card (overlay; from collage-atlas, vermilion tag)
  function caption(plans) {
    const C = spec.caption;
    const pad = C.pad, Wc = C.w + 2 * pad, Hc = C.h + 2 * pad;
    const R = rng(18501);
    const card = tornRect(R, C.w, C.h, { tear: 7, teeth: 8, tornX: true, tornY: false });
    const tag = tornRect(R, C.tagW, C.tagH, { tear: 4, teeth: 4, tornX: true });
    const fibres = Array.from({ length: 70 }, () => [R.range(8, C.w - 8), R.range(6, C.h - 6), R.range(3, 14), R.range(-0.6, 0.6), R.range(0.03, 0.07)]);
    const probe = newCanvas(8, 8).getContext("2d");
    let fontPx = C.cap;
    probe.font = `${C.weight} ${fontPx}px ${spec.fonts.card}`;
    const widest = Math.max(...plans.map((p) => probe.measureText(p.text).width));
    const room = C.w - 2 * 28;
    if (widest > room) fontPx = Math.floor((fontPx * room) / widest);
    const mesh = screenCanvas(stage, Wc, Hc, (x, w, h, st) => {
      x.save();
      x.translate(pad + C.w / 2, pad + C.h / 2); x.rotate((C.rot * Math.PI) / 180); x.translate(-C.w / 2, -C.h / 2);
      x.save();
      x.shadowColor = "rgba(14,8,4,0.55)"; x.shadowBlur = 16; x.shadowOffsetX = 8; x.shadowOffsetY = 11;
      polyPath(x, card); x.fillStyle = P.card; x.fill();
      x.restore();
      x.save(); polyPath(x, card); x.clip();
      for (const [fx, fy, l, a, al] of fibres) { x.strokeStyle = `rgba(110,90,60,${al})`; x.lineWidth = 1; x.beginPath(); x.moveTo(fx, fy); x.lineTo(fx + l * Math.cos(a), fy + l * Math.sin(a)); x.stroke(); }
      const g = x.createLinearGradient(0, 0, 0, C.h); g.addColorStop(0, "rgba(255,255,255,0.0)"); g.addColorStop(1, "rgba(120,100,70,0.06)");
      x.fillStyle = g; x.fillRect(0, 0, C.w, C.h);
      x.restore();
      x.save();
      x.translate(18, -14); x.rotate(-0.05);
      x.shadowColor = "rgba(14,8,4,0.3)"; x.shadowBlur = 5; x.shadowOffsetX = 2; x.shadowOffsetY = 3;
      polyPath(x, tag); x.fillStyle = P.accent; x.fill();
      x.shadowColor = "transparent";
      x.font = `700 ${C.tagCap}px ${spec.fonts.type}`; x.letterSpacing = "2px"; x.fillStyle = P.black; x.textAlign = "center"; x.textBaseline = "middle";
      x.fillText(st.fig, C.tagW / 2 + 1, C.tagH / 2 + 1);
      x.restore();
      x.font = `${C.weight} ${fontPx}px ${spec.fonts.card}`; x.letterSpacing = "0px";
      x.fillStyle = C.color; x.textAlign = "left"; x.textBaseline = "alphabetic";
      x.fillText(st.text, 28, C.h * 0.5 + fontPx * 0.36 + 8);
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(C.x - pad, C.y - pad);
    mesh.renderOrder = 20;
    return {
      mesh, fontPx,
      show(t) {
        let i = 0;
        for (let k = 1; k < plans.length; k++) if (t >= plans[k].start) i = k;
        const pl = plans[i];
        const n = Math.max(i === 0 ? 0 : 1, typedCount(t, pl));
        mesh.userData.set({ fig: pl.fig, text: pl.text.slice(0, n) });
        mesh.userData.opacity(1);
        return i;
      },
    };
  }

  const props = { desk, globe, stand, sheet, bands, flags, pen, squares, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    helpers: { tornRect, flagLines }, plan: G, motion: G,
  };
}
