// styles/pop-halftone/style.js — "Pop Halftone" (style contract, kit-api §3).
//
// A print-shop light table (glowing opal glass in a white frame, a steel register-pin bar) and four acetate films:
// yellow, red and blue dot screens and a black outline film. How it works:
//   * The art (dot-plan.js) is rasterised ONCE: a tone canvas whose r, g, b are the yellow / red / blue dot radius of
//     each region, and a black-ink mask turned into a signed distance field (exact EDT in the planner), so the outlines
//     stay crisp in the close-up.
//   * Each film is one plane with a ShaderMaterial drawn with MULTIPLY blending (dst x src): it outputs its own light
//     transmittance (acetate tint x ink). Dots: the film's screen is rotated to its angle; each pixel looks at its own
//     cell and the two nearest neighbours, reads the tone at those cell CENTRES (so every dot is a whole circle of one
//     table radius), quantises it to the level table and draws analytic anti-aliased circles. Below ~4 px per cell
//     the dots fade to their mean coverage (no aliasing). The black film reads the distance field. Registration marks
//     (same on every film), punched pin holes and a darker cut-edge band are analytic too.
//   * Light from the table passes through every film above it, so stacked films multiply like transparent inks.
//   * The glass, the frame and the bench get the films' SHADOWS analytically: from each surface point the key-light ray
//     is intersected with every film plane (from its current world matrix) and that film's transmittance is evaluated
//     there, blurred by the distance (penumbra = distance x light size), so hovering films throw soft tinted shadows
//     and registered films tight dot shadows one gap apart.
// Nothing animates itself: films.userData.update(t) poses the films from plan.poseAt and refreshes the shadow matrices.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { RoundedBoxGeometry } from "../../kit/builders.js";
import { clamp, ease } from "../../kit/time.js";
import * as dots from "./dot-plan.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const D2R = Math.PI / 180;
const lin = (hex) => new THREE.Color(hex); // THREE.Color(hex) converts sRGB hex to linear working space

export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC, P = spec.palette, TB = spec.table, SH = spec.sheet, DT = spec.dots;
  const { materials, lights, post } = applyStyleSpec(stage, spec, { post: true, ...opts });
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const panelW = dots.PANEL.w / 1000, panelH = dots.PANEL.h / 1000;

  // ---------------------------------------------------------------- art textures (built once)
  let artCache = null;
  function artTextures(art) {
    if (artCache) return artCache;
    const A = spec.art;
    const tw = Math.round(dots.PANEL.w * A.tonePxPerMm), th = Math.round(dots.PANEL.h * A.tonePxPerMm);
    const tc = newCanvas(tw, th), tx = canvas2d(tc);
    dots.paintTones(tx, art, A.tonePxPerMm);
    const tone = new THREE.CanvasTexture(tc);
    tone.colorSpace = THREE.NoColorSpace;
    tone.minFilter = tone.magFilter = THREE.NearestFilter; tone.generateMipmaps = false;
    tone.wrapS = tone.wrapT = THREE.ClampToEdgeWrapping;
    tone.needsUpdate = true;
    const iw = Math.round(dots.PANEL.w * A.inkPxPerMm), ih = Math.round(dots.PANEL.h * A.inkPxPerMm);
    const ic = newCanvas(iw, ih), ix = canvas2d(ic);
    dots.paintInk(ix, art, A.inkPxPerMm);
    const img = ix.getImageData(0, 0, iw, ih).data, alpha = new Uint8Array(iw * ih);
    for (let i = 0; i < iw * ih; i++) alpha[i] = img[i * 4];
    const sdf = new THREE.DataTexture(dots.sdfFromMask(alpha, iw, ih, A.sdfRange), iw, ih, THREE.RedFormat, THREE.UnsignedByteType);
    sdf.colorSpace = THREE.NoColorSpace;
    sdf.minFilter = sdf.magFilter = THREE.LinearFilter; sdf.generateMipmaps = false;
    sdf.wrapS = sdf.wrapT = THREE.ClampToEdgeWrapping;
    sdf.needsUpdate = true;
    stage.renderer.initTexture(tone); stage.renderer.initTexture(sdf);
    artCache = { tone, sdf, toneCanvas: tc, inkCanvas: ic, sdfMetres: panelW / iw / 16 };
    return artCache;
  }

  // ---------------------------------------------------------------- shared uniforms (art + the four films)
  const trims = SH.trims;
  const inkT = [P.inkYellow, P.inkRed, P.inkBlue, P.inkBlack].map(lin);
  const keyL = lights.key;
  const keyDir = new THREE.Vector3(...spec.lights.find((l) => l.id === "key").position).normalize();
  const FU = {
    uTone: { value: null }, uSdf: { value: null },
    uPanelC: { value: new THREE.Vector2(...SH.panelOffset) }, uPanelS: { value: new THREE.Vector2(panelW, panelH) },
    uPitch: { value: DT.pitch }, uToneMax: { value: dots.TONE_MAX },
    uLv: { value: new THREE.Vector4(dots.LEVELS[1], dots.LEVELS[2], dots.LEVELS[3], dots.LEVELS[4]) },
    uSdfK: { value: 0 },
    uRegM: { value: new THREE.Vector3(SH.regMark.r, SH.regMark.line / 2, SH.regMark.arm) },
    uRegP: { value: new THREE.Vector4(panelW / 2 + SH.regMark.side, SH.panelOffset[1], SH.panelOffset[1] + panelH / 2 + SH.regMark.top, SH.panelOffset[1] - panelH / 2 - SH.regMark.bottom) },
    uHoles: { value: new THREE.Vector4(SH.holes[0][0], SH.holes[0][1], SH.holes[1][0], SH.holes[1][1]) },
    uHoleR: { value: SH.holeR },
    uFadePx: { value: new THREE.Vector2(...DT.fadePx) },
    uFilmInv: { value: [0, 1, 2, 3].map(() => new THREE.Matrix4()) },
    uFilmRect: { value: trims.map((r) => new THREE.Vector4(r.dx, r.dy, r.w / 2, r.h / 2)) },
    uFilmAng: { value: [...DT.angles.map((a) => a * D2R), 0] },
    uFilmChan: { value: [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, 0)] },
    uFilmKind: { value: [0, 0, 0, 1] },
    uFilmInk: { value: inkT },
    uFilmTint: { value: lin(P.acetate) },
    uKeyDir: { value: keyDir },
    uLightSize: { value: spec.shadow.lightSize },
  };
  const GLSL_ART = /* glsl */ `
    uniform sampler2D uTone; uniform sampler2D uSdf;
    uniform vec2 uPanelC; uniform vec2 uPanelS; uniform float uPitch; uniform float uToneMax; uniform vec4 uLv; uniform float uSdfK;
    uniform vec3 uRegM; uniform vec4 uRegP; uniform vec4 uHoles; uniform float uHoleR; uniform vec2 uFadePx;
    uniform mat4 uFilmInv[4]; uniform vec4 uFilmRect[4]; uniform float uFilmAng[4]; uniform vec3 uFilmChan[4];
    uniform float uFilmKind[4]; uniform vec3 uFilmInk[4]; uniform vec3 uFilmTint;
    uniform vec3 uKeyDir; uniform float uLightSize;
    float phSnap(float r) {
      float o = 0.0;
      o = mix(o, uLv.x, step(0.5 * uLv.x, r));
      o = mix(o, uLv.y, step(0.5 * (uLv.x + uLv.y), r));
      o = mix(o, uLv.z, step(0.5 * (uLv.y + uLv.z), r));
      o = mix(o, uLv.w, step(0.5 * (uLv.z + uLv.w), r));
      return o;
    }
    vec2 phUV(vec2 L) { return (L - uPanelC) / uPanelS + 0.5; }
    float phIn(vec2 uv) { return step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0); }
    float phRad(vec2 Lc, vec3 chan) {
      vec2 uv = phUV(Lc);
      return phSnap(dot(texture2D(uTone, clamp(uv, 0.0, 1.0)).rgb, chan) * uToneMax) * phIn(uv);
    }
    float phMean(float r) {
      float a = 3.14159265 * r * r;
      float rr = max(r, 0.5);
      float cut = 4.0 * (rr * rr * acos(clamp(0.5 / rr, 0.0, 1.0)) - 0.5 * sqrt(max(rr * rr - 0.25, 0.0)));
      return clamp(a - cut * step(0.5, r), 0.0, 1.0);
    }
    // dot coverage of a screen at angle ang (film coords L), pixel footprint aa (cells), extra blur (cells)
    float phDots(vec2 L, float ang, vec3 chan, float aa, float blur) {
      float c = cos(ang), s = sin(ang);
      vec2 q = vec2(c * L.x + s * L.y, -s * L.x + c * L.y) / uPitch;
      vec2 cell = floor(q) + 0.5;
      vec2 f = q - cell;
      vec2 sg = vec2(f.x >= 0.0 ? 1.0 : -1.0, f.y >= 0.0 ? 1.0 : -1.0);
      mat2 R = mat2(c, s, -s, c);
      float r0 = phRad(R * cell * uPitch, chan);
      float rx = phRad(R * (cell + vec2(sg.x, 0.0)) * uPitch, chan);
      float ry = phRad(R * (cell + vec2(0.0, sg.y)) * uPitch, chan);
      float d0 = length(f) - r0 + step(r0, 1e-4) * 9.0;
      float dx = length(f - vec2(sg.x, 0.0)) - rx + step(rx, 1e-4) * 9.0;
      float dy = length(f - vec2(0.0, sg.y)) - ry + step(ry, 1e-4) * 9.0;
      float w = max(aa, blur);
      float cov = 1.0 - smoothstep(-w, w, min(d0, min(dx, dy)));
      float sharp = smoothstep(uFadePx.x, uFadePx.y, 1.0 / max(aa, 1e-4)) * (1.0 - smoothstep(0.3, 0.9, blur));
      return mix(phMean(phRad(L, chan)), cov, sharp);   // far away: the mean tone at this very point (smooth region edges)
    }
    float phInk(vec2 L, float aaM) {
      vec2 uv = phUV(L);
      float sd = (texture2D(uSdf, clamp(uv, 0.0, 1.0)).r * 255.0 - 128.0) * uSdfK;
      sd = mix(1.0, sd, phIn(uv));
      return 1.0 - smoothstep(-aaM, aaM, sd);
    }
    float phReg(vec2 L, float aaM) {
      float d = 1e3;
      for (int k = 0; k < 4; k++) {
        vec2 c = k == 0 ? vec2(-uRegP.x, uRegP.y) : (k == 1 ? vec2(uRegP.x, uRegP.y) : (k == 2 ? vec2(0.0, uRegP.z) : vec2(0.0, uRegP.w)));
        vec2 p = L - c;
        float ring = abs(length(p) - uRegM.x);
        float h = length(vec2(max(abs(p.x) - uRegM.z, 0.0), p.y));
        float v = length(vec2(p.x, max(abs(p.y) - uRegM.z, 0.0)));
        d = min(d, min(ring, min(h, v)));
      }
      return 1.0 - smoothstep(uRegM.y - aaM, uRegM.y + aaM, d);
    }
    // film i's ink coverage at film point L (dots or outlines, plus registration marks)
    float phCov(int i, vec2 L, float aaM, float blurM) {
      float aaC = aaM / uPitch, blurC = blurM / uPitch;
      float cd = phDots(L, uFilmAng[i], uFilmChan[i], aaC, blurC);
      float ci = phInk(L, max(aaM, blurM));
      float cov = mix(cd, ci, uFilmKind[i]);
      return max(cov, phReg(L, max(aaM, blurM)));
    }
    // light transmittance of film i at film point L (no holes / edges: used for shadows)
    vec3 phTrans(int i, vec2 L, float aaM, float blurM) {
      return uFilmTint * mix(vec3(1.0), uFilmInk[i], phCov(i, L, aaM, blurM));
    }
    // product of every film's transmittance along the key-light ray from world point P
    vec3 phShadow(vec3 P, float pixM) {
      vec3 S = vec3(1.0);
      for (int i = 0; i < 4; i++) {
        vec3 Pl = (uFilmInv[i] * vec4(P, 1.0)).xyz;
        vec3 Dl = (uFilmInv[i] * vec4(uKeyDir, 0.0)).xyz;
        float dz = Dl.z >= 0.0 ? max(Dl.z, 1e-4) : min(Dl.z, -1e-4);
        float s = -Pl.z / dz;
        vec2 X = Pl.xy + s * Dl.xy;
        vec4 rc = uFilmRect[i];
        float on = step(0.0, s) * step(abs(X.x - rc.x), rc.z) * step(abs(X.y - rc.y), rc.w);
        vec3 T = phTrans(i, X, pixM, max(s, 0.0) * uLightSize);
        S *= mix(vec3(1.0), T, on);
      }
      return S;
    }
  `;

  // ---------------------------------------------------------------- the films
  function filmMaterial(i) {
    const U = { ...FU, uI: { value: i }, uFilmHalf: { value: new THREE.Vector4(trims[i].dx, trims[i].dy, trims[i].w / 2, trims[i].h / 2) },
      uEdge: { value: new THREE.Vector2(SH.edgeBand, SH.edgeDark) }, uAA: { value: DT.aa } };
    const mat = new THREE.ShaderMaterial({
      uniforms: U,
      vertexShader: /* glsl */ `
        varying vec2 vL;
        void main() { vL = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        ${GLSL_ART}
        uniform int uI; uniform vec4 uFilmHalf; uniform vec2 uEdge; uniform float uAA;
        varying vec2 vL;
        void main() {
          vec2 fw = fwidth(vL);
          float aaM = uAA * length(fw);
          vec3 T = phTrans(uI, vL, aaM, 0.0);
          // cut edge: a darker band just inside the trimmed edge
          float e = min(uFilmHalf.z - abs(vL.x - uFilmHalf.x), uFilmHalf.w - abs(vL.y - uFilmHalf.y));
          T *= mix(uEdge.y, 1.0, smoothstep(0.0, uEdge.x + aaM, e));
          // punched register holes: clear, with a thin dark cut ring
          float dh = min(length(vL - uHoles.xy), length(vL - uHoles.zw)) - uHoleR;
          float hole = 1.0 - smoothstep(-aaM, aaM, dh);
          float ring = 1.0 - smoothstep(0.00035 - aaM, 0.00035 + aaM, abs(dh));
          T = mix(T, vec3(1.0), hole) * mix(1.0, 0.55, ring);
          gl_FragColor = vec4(T, 1.0);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      toneMapped: false,
    });
    mat.name = `film-${dots.FILMS[i]}`;
    return mat;
  }
  const edgeMat = new THREE.MeshStandardMaterial({ color: P.acetateEdge, roughness: 0.25, metalness: 0, transparent: true, opacity: 0.8 });
  edgeMat.name = "filmEdge";
  const hidden = new THREE.MeshBasicMaterial({ visible: false });

  /** films(plan, art) -> Group of the four films; userData.update(t) poses them and refreshes the shadow matrices */
  function films(plan, art) {
    const tex = artTextures(art);
    FU.uTone.value = tex.tone; FU.uSdf.value = tex.sdf; FU.uSdfK.value = tex.sdfMetres;
    const g = new THREE.Group(); g.name = "films";
    const list = [];
    for (let i = 0; i < 4; i++) {
      const r = trims[i];
      const pivot = new THREE.Group(); pivot.name = `film-${dots.FILMS[i]}`;
      const geo = new THREE.PlaneGeometry(r.w, r.h, 1, 1); geo.translate(r.dx, r.dy, 0);
      const plane = new THREE.Mesh(geo, filmMaterial(i));
      plane.rotation.x = -Math.PI / 2; plane.renderOrder = 2 + i; plane.frustumCulled = false;
      pivot.add(plane);
      const eg = new THREE.BoxGeometry(r.w, SH.thick, r.h); eg.translate(r.dx, -SH.thick / 2 - 0.00002, -r.dy);
      const edge = new THREE.Mesh(eg, [edgeMat, edgeMat, hidden, hidden, edgeMat, edgeMat]);
      edge.renderOrder = 1;
      pivot.add(edge);
      g.add(pivot);
      list.push({ pivot, plane });
    }
    g.userData.update = (t) => {
      for (let i = 0; i < 4; i++) {
        const p = plan.poseAt(i, t), L = list[i];
        L.pivot.position.set(p.x, p.y, p.z);
        L.pivot.rotation.set(p.pitch * D2R, p.yaw * D2R, p.roll * D2R, "YXZ");
        L.plane.updateWorldMatrix(true, false);
        FU.uFilmInv.value[i].copy(L.plane.matrixWorld).invert();
      }
    };
    g.userData.list = list;
    return g;
  }

  // ---------------------------------------------------------------- film shadows on lit surfaces
  /** withFilmShadow(material): the films' analytic shadow multiplies this material's diffuse light */
  function withFilmShadow(m, key) {
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, FU);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vPhW;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvPhW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying vec3 vPhW;\n${GLSL_ART}`)
        .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
          vec3 phS = phShadow(vPhW, 0.6 * length(fwidth(vPhW)));
          reflectedLight.directDiffuse *= phS;
          reflectedLight.indirectDiffuse *= mix(vec3(1.0), phS, 0.6);`);
    };
    m.customProgramCacheKey = () => `pop-halftone-shadow-${key}`;
    return m;
  }

  // ---------------------------------------------------------------- the light table and the bench
  function lightTable() {
    const g = new THREE.Group(); g.name = "lightTable";
    const W = TB.glassW, D = TB.glassD, b = TB.border, H = TB.height;
    // glowing opal glass (y = 0)
    const glassMat = withFilmShadow(new THREE.MeshStandardMaterial({
      color: new THREE.Color(P.glass).multiplyScalar(TB.room), roughness: 0.62, metalness: 0,
      emissive: lin(TB.glowTint), emissiveIntensity: TB.glow,
    }), "glass");
    glassMat.name = "glass";
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.004, D + 0.004), glassMat);
    glass.rotation.x = -Math.PI / 2; glass.receiveShadow = true; glass.name = "glass";
    g.add(glass);
    // frame ring (rounded outside, square window) from below the glass to the lip
    const oh = [W / 2 + b, D / 2 + b], ro = TB.radius;
    const s = new THREE.Shape();
    s.moveTo(-oh[0] + ro, -oh[1]); s.lineTo(oh[0] - ro, -oh[1]); s.quadraticCurveTo(oh[0], -oh[1], oh[0], -oh[1] + ro);
    s.lineTo(oh[0], oh[1] - ro); s.quadraticCurveTo(oh[0], oh[1], oh[0] - ro, oh[1]);
    s.lineTo(-oh[0] + ro, oh[1]); s.quadraticCurveTo(-oh[0], oh[1], -oh[0], oh[1] - ro);
    s.lineTo(-oh[0], -oh[1] + ro); s.quadraticCurveTo(-oh[0], -oh[1], -oh[0] + ro, -oh[1]);
    const hole = new THREE.Path();
    hole.moveTo(-W / 2, -D / 2); hole.lineTo(-W / 2, D / 2); hole.lineTo(W / 2, D / 2); hole.lineTo(W / 2, -D / 2); hole.lineTo(-W / 2, -D / 2);
    s.holes.push(hole);
    const bev = 0.0025;
    const fg = new THREE.ExtrudeGeometry(s, { depth: H - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 3, curveSegments: 6 });
    fg.rotateX(-Math.PI / 2);
    fg.translate(0, TB.lip - H + bev, 0);
    fg.computeVertexNormals();
    const frameMat = withFilmShadow(materials.frame.clone(), "frame");
    const frame = new THREE.Mesh(fg, frameMat);
    frame.castShadow = true; frame.receiveShadow = true; frame.name = "frame";
    g.add(frame);
    // dark gasket strip where glass meets frame
    const gk = new THREE.Mesh(new THREE.BoxGeometry(W + 0.002, 0.0012, 0.003), materials.frameDark);
    for (const z of [-D / 2, D / 2]) { const m = gk.clone(); m.position.set(0, 0.0004, z); g.add(m); }
    const gk2 = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.0012, D + 0.002), materials.frameDark);
    for (const x of [-W / 2, W / 2]) { const m = gk2.clone(); m.position.set(x, 0.0004, 0); g.add(m); }
    // register pin bar and pins
    const PB = TB.pinBar, PN = TB.pins;
    const bar = new THREE.Mesh(new RoundedBoxGeometry(PB.w, PB.h, PB.d, 1, PB.h * 0.45), materials.pinBar);
    bar.position.set(0, PB.h / 2, PN.z); bar.receiveShadow = true; bar.castShadow = true; g.add(bar);
    const pinGeo = new THREE.CylinderGeometry(PN.r, PN.r, PN.h - PN.r * 0.6, 24);
    const capGeo = new THREE.SphereGeometry(PN.r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    for (const x of PN.x) {
      const pin = new THREE.Mesh(pinGeo, materials.steel);
      pin.position.set(x, (PN.h - PN.r * 0.6) / 2, PN.z); pin.castShadow = true; g.add(pin);
      const cap = new THREE.Mesh(capGeo, materials.steel);
      cap.scale.set(1, 0.6, 1);
      cap.position.set(x, PN.h - PN.r * 0.6, PN.z); cap.castShadow = true; g.add(cap);
    }
    // bench
    const benchMat = withFilmShadow(materials.bench.clone(), "bench");
    const bench = new THREE.Mesh(new THREE.PlaneGeometry(spec.bench.w, spec.bench.d), benchMat);
    bench.rotation.x = -Math.PI / 2; bench.position.y = -H + TB.lip; bench.receiveShadow = true; bench.name = "bench";
    g.add(bench);
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: a comic narration box
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const sizeFor = (s) => {
      mx.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const w = mx.measureText(s).width, avail = Q.w - 150;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const inks = [P.inkYellow, P.inkRed, P.inkBlue];
    const mesh = screenCanvas(stage, Wp, Hp, (x, Wc, Hc, st) => {
      if (!st.a) return;
      const ox = 4, oy = 4, pw = Q.w, ph = Q.h;
      x.fillStyle = Q.edge; x.fillRect(ox + 9, oy + 9, pw, ph);                 // hard offset shadow
      x.fillStyle = Q.plate; x.fillRect(ox, oy, pw, ph);
      x.strokeStyle = Q.edge; x.lineWidth = 5; x.strokeRect(ox + 2.5, oy + 2.5, pw - 5, ph - 5);
      // icon: three overlapping dot screens (yellow, red, blue) in a small rosette
      const cx = ox + 58, cy = oy + ph / 2;
      x.save(); x.beginPath(); x.arc(cx, cy, 30, 0, Math.PI * 2); x.clip();
      x.globalCompositeOperation = "multiply";
      inks.forEach((c, k) => {
        x.fillStyle = c;
        const a = ([0, 15, 75][k] * Math.PI) / 180, pitch = 11, rad = [4.6, 3.6, 3.2][k];
        for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
          const px = cx + pitch * (i * Math.cos(a) - j * Math.sin(a)), py = cy + pitch * (i * Math.sin(a) + j * Math.cos(a));
          x.beginPath(); x.arc(px, py, rad, 0, Math.PI * 2); x.fill();
        }
      });
      x.restore();
      x.strokeStyle = Q.edge; x.lineWidth = 4; x.beginPath(); x.arc(cx, cy, 30, 0, Math.PI * 2); x.stroke();
      const tx = ox + pw / 2 + 50;
      x.save(); x.beginPath(); x.rect(ox + 100, oy + 7, pw - 110, ph - 14); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "center";
      const roll = ph * 0.9;
      const lineAt = (s, size, dy) => { x.font = `${Q.weight} ${size}px ${Q.font}`; x.fillText(s, tx, oy + ph / 2 + size * 0.05 + dy); };
      if (st.e < 1) lineAt(st.a, st.sa, -st.e * roll);
      if (st.b) lineAt(st.b, st.sb, (1 - st.e) * roll);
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

  const props = { lightTable, films, caption, artTextures, withFilmShadow };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: dots, motion: dots, helpers: { panelW, panelH, keyDir: keyDir.toArray(), filmUniforms: FU },
  };
}
