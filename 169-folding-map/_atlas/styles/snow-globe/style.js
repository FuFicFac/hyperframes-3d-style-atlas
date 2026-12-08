// styles/snow-globe/style.js — "Snow Globe": shake, then wait. The look lives in spec.js; the flake plan (resting
// spots, settle times, closed-form swirl paths, cap fill, tip angle, haze) lives in flurry.js (THREE-free, shared with
// the SCORE). This file turns a plan into pictures:
//   - room(): light oak desk + a soft painted window wall behind (a CPU canvas blurred once at load).
//   - globe(plan): a turned walnut base (lathe) with a brass ring; inside, a snowy mound, a striped lighthouse, five
//     houses with gable roofs, pines; ONE Points draw call for every flake (+ dotted trails for a few hero flakes); a
//     milky haze sphere for the white-out. Glass = an opaque shader shell that samples a SAME-FRAME pre-render of the
//     scene without the glass (the "glass-light" trick): magnified at the centre like a water lens, pulled in at the rim,
//     plus fresnel, a window highlight and a hot spot. The interior is drawn only in the pre-pass.
//   - caption() — overlay plate, two lines, a vertical roll between labels (exactly one label readable at any time).
// Props never animate themselves: the scene calls globe.update(t) and then style.render(t).
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { canvasTexture } from "../../kit/textures.js";
import { contactShadow } from "../../kit/builders.js";
import { clamp, ease, smoothstep, TAU } from "../../kit/time.js";
import * as flurry from "./flurry.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const { GLOBE, VILLAGE, groundY, houseFrame } = flurry;
const lin = (hex) => new THREE.Color(hex); // three converts sRGB hex to the linear working space

// ------------------------------------------------------------------------------------------------ shaders
const GLASS_VS = /* glsl */ `
varying vec3 vN; varying vec3 vV;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const GLASS_FS = /* glsl */ `
uniform sampler2D tBg; uniform vec2 uRes; uniform vec2 uC; uniform vec2 uRad;
uniform float uMag; uniform float uPull; uniform vec3 uTint; uniform vec3 uRefA; uniform vec3 uRefB;
uniform float uF0; uniform float uFresPow; uniform float uRimLine;
uniform vec3 uHiC; uniform float uHiS; uniform vec4 uHiBox; uniform float uHiSoft;
uniform vec2 uSpotDir; uniform float uSpotSize; uniform float uSpotS;
varying vec3 vN; varying vec3 vV;
float sbox(float x, float a, float b, float s) { return smoothstep(a - s, a + s, x) * (1.0 - smoothstep(b - s, b + s, x)); }
void main() {
  vec3 n = normalize(vN); vec3 v = normalize(vV);
  float ndv = clamp(dot(n, v), 0.0, 1.0);
  float edge = 1.0 - ndv;
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 suv = uC + (uv - uC) / uMag - n.xy * uPull * uRad * pow(edge, 1.4);
  vec3 refr = texture2D(tBg, clamp(suv, vec2(0.001), vec2(0.999))).rgb * uTint;
  float F = uF0 + (1.0 - uF0) * pow(edge, uFresPow);
  vec3 r = reflect(-v, n);
  vec3 env = mix(uRefA, uRefB, smoothstep(-0.25, 0.55, r.y));
  // the window behind the camera, reflected: a soft box in normal space with a mullion gap
  float hb = sbox(n.x, uHiBox.x, uHiBox.y, uHiSoft) * sbox(n.y, uHiBox.z, uHiBox.w, uHiSoft);
  float mull = 1.0 - 0.75 * sbox(n.x, mix(uHiBox.x, uHiBox.y, 0.5) - 0.015, mix(uHiBox.x, uHiBox.y, 0.5) + 0.015, 0.012);
  float hi = hb * mull * (0.35 + 0.65 * smoothstep(0.2, 0.75, edge));
  vec2 ds = n.xy - uSpotDir;
  float spot = exp(-dot(ds, ds) / (uSpotSize * uSpotSize));
  vec3 col = refr * (1.0 - F) + env * F + uHiC * (uHiS * hi + uSpotS * spot) + env * uRimLine * pow(edge, 7.0);
  gl_FragColor = vec4(col, 1.0);
}`;
const FLAKE_VS = /* glsl */ `
attribute float aSize; attribute vec2 aMix; attribute float aTone; attribute float aKind;
uniform float uPx;
varying float vA; varying float vTone; varying float vKind;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float s = aSize * aMix.y * uPx / max(0.05, -mv.z);
  gl_PointSize = clamp(s, 1.5, 160.0);
  vA = aMix.x * smoothstep(0.6, 2.2, s); vTone = aTone; vKind = aKind;
}`;
const FLAKE_FS = /* glsl */ `
uniform vec3 uCol; uniform vec3 uShade; uniform vec3 uTrail; uniform float uBright;
varying float vA; varying float vTone; varying float vKind;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  float a = atan(p.y, p.x) + vTone * 6.2831;
  float star = r * (1.0 + 0.22 * cos(6.0 * a) * smoothstep(0.15, 0.6, r));
  float m = 1.0 - smoothstep(0.62, 0.92, star);
  if (m * vA < 0.004) discard;
  float core = 1.0 - smoothstep(0.0, 0.7, star);
  vec3 flake = mix(uShade, uCol, 0.45 + 0.55 * core) * uBright * (0.88 + 0.24 * vTone);
  vec3 c = mix(flake, uTrail, vKind);
  gl_FragColor = vec4(c, m * vA);
}`;
const MILK_VS = /* glsl */ `
varying vec3 vP; varying vec3 vN; varying vec3 vV;
void main() {
  vP = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal); vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const MILK_FS = /* glsl */ `
uniform float uMilk; uniform float uT; uniform vec3 uCol; uniform vec3 uShade; uniform float uSwirl; uniform float uBright;
varying vec3 vP; varying vec3 vN; varying vec3 vV;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float dots(vec2 uv) {
  vec2 id = floor(uv), f = fract(uv) - 0.5;
  vec2 o = vec2(h2(id), h2(id + 17.31)) - 0.5;
  float r = 0.16 + 0.2 * h2(id + 5.17);
  return 1.0 - smoothstep(r * 0.35, r, length(f - o * 0.55));
}
void main() {
  float ndv = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
  float a = atan(vP.z, vP.x) / 6.28318530718;
  // a blizzard: two layers of flecks whirling round the axis and tumbling down (whole cells per turn: no seam)
  float d1 = dots(vec2(a * 64.0 + uT * 9.0, vP.y * 10.8 + uT * 2.2));
  float d2 = dots(vec2(a * 110.0 - uT * 14.0 + 0.37, vP.y * 18.5 + uT * 3.4 + 0.61));
  float fl = max(d1, 0.8 * d2);
  float band = 0.5 + 0.5 * sin(a * 18.849 + vP.y * 6.0 - uT * 3.0);
  vec3 c = mix(uShade, uCol, clamp(0.25 + uSwirl * band + 0.75 * fl, 0.0, 1.0)) * uBright;
  float alpha = uMilk * (0.86 + 0.14 * ndv) + uMilk * uMilk * 0.15;
  gl_FragColor = vec4(c, clamp(alpha, 0.0, 1.0));
}`;

// ===================================================================== createStyle ======================
/**
 * createStyle(stage, opts?) -> style. ALWAYS call style.render(t) (not stage.render): it runs the glass pre-pass.
 * props: room(), globe(plan) -> { group, update(t) }, caption() -> overlay plate.
 */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const { renderer, scene } = stage;
  const G = spec.glass;

  // ---- glass refraction source: same-frame pre-render without the glass (interior only drawn here)
  const bgRT = new THREE.WebGLRenderTarget(Math.round(stage.width * G.prepass), Math.round(stage.height * G.prepass), { type: THREE.HalfFloatType, samples: G.samples });
  const glassU = {
    tBg: { value: bgRT.texture }, uRes: { value: new THREE.Vector2(stage.width, stage.height) },
    uC: { value: new THREE.Vector2(0.5, 0.5) }, uRad: { value: new THREE.Vector2(0.3, 0.5) },
    uMag: { value: G.mag }, uPull: { value: G.rimPull }, uTint: { value: lin(G.tint) },
    uRefA: { value: lin(G.reflect[0]) }, uRefB: { value: lin(G.reflect[1]) },
    uF0: { value: G.f0 }, uFresPow: { value: G.fresPow }, uRimLine: { value: G.rimLine },
    uHiC: { value: lin(G.highlight.color) }, uHiS: { value: G.highlight.strength }, uHiBox: { value: new THREE.Vector4(...G.highlight.box) }, uHiSoft: { value: G.highlight.soft },
    uSpotDir: { value: new THREE.Vector2(...G.spot.dir) }, uSpotSize: { value: G.spot.size }, uSpotS: { value: G.spot.strength },
  };
  const glassMeshes = [], interiors = [];

  // ---------------------------------------------------------------- room
  function windowCanvas() {
    const W = spec.room.window;
    const pw = 2048, ph = Math.round((pw * W.h) / W.w);
    const a = newCanvas(pw, ph), x = canvas2d(a);
    const Y = (y) => ph - ((y - (W.y - W.h / 2)) / W.h) * ph;   // world y -> px
    const X = (xx) => ((xx + W.w / 2) / W.w) * pw;
    // wall
    x.fillStyle = W.wall; x.fillRect(0, 0, pw, ph);
    // window opening: from the sill up
    const x0 = X(-6.2), x1 = X(6.2), yTop = Y(W.top), yBot = Y(W.sill);
    const g = x.createLinearGradient(0, yTop, 0, yBot);
    g.addColorStop(0, W.sky[0]); g.addColorStop(1, W.sky[1]);
    x.fillStyle = g; x.fillRect(x0, yTop, x1 - x0, yBot - yTop);
    const hill = (base, amp, f1, p1, a2, f2, col) => {
      x.fillStyle = col; x.beginPath(); x.moveTo(x0, yBot);
      for (let i = 0; i <= 60; i++) { const u = i / 60; x.lineTo(x0 + u * (x1 - x0), Y(W.sill + base + amp * Math.sin(u * f1 + p1) + a2 * Math.sin(u * f2))); }
      x.lineTo(x1, yBot); x.closePath(); x.fill();
    };
    hill(1.25, 0.45, 6.1, 0.6, 0.2, 15.3, W.hillShade);
    // a row of distant pines on the far hill
    x.fillStyle = W.trees;
    for (let i = 0; i < 46; i++) {
      const u = (i + 0.5 * Math.sin(i * 12.9898)) / 46, xx = x0 + u * (x1 - x0);
      const base = Y(W.sill + 0.85 + 0.35 * Math.sin(u * 5.3 + 1.7));
      const hh = (0.35 + 0.25 * (0.5 + 0.5 * Math.sin(i * 78.233))) * (ph / W.h), ww = hh * 0.42;
      x.beginPath(); x.moveTo(xx, base - hh); x.lineTo(xx + ww / 2, base); x.lineTo(xx - ww / 2, base); x.closePath(); x.fill();
    }
    hill(0.55, 0.28, 5.3, 2.0, 0.1, 21.0, W.hills);
    // frame + mullions
    x.fillStyle = W.frame;
    const fw = (W.mullion / W.w) * pw * 2.2;
    x.fillRect(x0 - fw, yTop - fw, x1 - x0 + 2 * fw, fw); x.fillRect(x0 - fw, yBot, x1 - x0 + 2 * fw, fw * 1.6);
    x.fillRect(x0 - fw, yTop, fw, yBot - yTop); x.fillRect(x1, yTop, fw, yBot - yTop);
    for (let i = 1; i < W.panes[0]; i++) x.fillRect(x0 + ((x1 - x0) * i) / W.panes[0] - fw / 2, yTop, fw, yBot - yTop);
    for (let j = 1; j < W.panes[1]; j++) x.fillRect(x0, yTop + ((yBot - yTop) * j) / W.panes[1] - fw / 2, x1 - x0, fw);
    // soften (out of focus): blur once into a second CPU canvas
    const b = newCanvas(pw, ph), bx = canvas2d(b);
    bx.filter = `blur(${Math.round(W.soft * pw * 0.25)}px)`;
    bx.drawImage(a, 0, 0);
    bx.filter = "none";
    return b;
  }
  function room() {
    const g = new THREE.Group(); g.name = "room";
    const R = spec.room, W = R.window;
    const desk = new THREE.Mesh(new THREE.PlaneGeometry(R.deskSize, R.deskSize * 0.6), materials.desk);
    desk.rotation.x = -Math.PI / 2; desk.position.set(0, 0, W.z + R.deskSize * 0.3); desk.receiveShadow = true; desk.name = "desk";
    g.add(desk);
    const tex = canvasTexture(windowCanvas());
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(W.w, W.h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: true }));
    wall.material.color.setScalar(1.0);
    wall.position.set(0, W.y, W.z); wall.name = "windowWall";
    g.add(wall);
    const cs = contactShadow({ w: R.contact.w, opacity: R.contact.opacity, color: R.contact.color, y: 0.004 });
    cs.name = "globeContact";
    g.add(cs);
    scene.add(g);
    g.userData.contact = cs;
    return g;
  }

  // ---------------------------------------------------------------- village pieces (globe-local)
  function lighthouse() {
    const L = VILLAGE.lighthouse, g = new THREE.Group(); g.name = "lighthouse";
    const gy = groundY(L.x, L.z);
    g.position.set(L.x, gy, L.z);
    const nb = L.bands, bh = L.h / nb;
    for (let k = 0; k < nb; k++) {
      const ra = L.r0 + (L.r1 - L.r0) * (k / nb), rb = L.r0 + (L.r1 - L.r0) * ((k + 1) / nb);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rb, ra, bh, 40), k % 2 ? materials.stripeRed : materials.stripeWhite);
      m.position.y = bh * (k + 0.5); m.castShadow = true; m.receiveShadow = true; g.add(m);
    }
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 0.02), materials.door);
    door.position.set(0, 0.035, L.r0 - 0.004); g.add(door);
    const gal = new THREE.Mesh(new THREE.CylinderGeometry(L.r1 + 0.03, L.r1 + 0.02, 0.018, 40), materials.iron);
    gal.position.y = L.h + 0.009; gal.castShadow = true; g.add(gal);
    const rail = new THREE.Mesh(new THREE.TorusGeometry(L.r1 + 0.028, 0.004, 8, 40), materials.iron);
    rail.rotation.x = Math.PI / 2; rail.position.y = L.h + 0.05; g.add(rail);
    const lampMat = materials.lamp.clone(); lampMat.name = "lampLive";
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(L.r1 * 0.78, L.r1 * 0.78, 0.075, 32), lampMat);
    lamp.position.y = L.h + 0.056; g.add(lamp);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(L.r1 + 0.012, 0.075, 32), materials.stripeRed);
    roof.position.y = L.h + 0.13; roof.castShadow = true; g.add(roof);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 8), materials.iron);
    ball.position.y = L.h + 0.172; g.add(ball);
    g.userData.lamp = lampMat;
    g.userData.top = [L.x, gy + L.h + 0.056, L.z];
    return g;
  }
  function gableGeometry(w, d, rise) {
    const sh = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise)]);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false });
    geo.translate(0, 0, -w / 2);
    geo.rotateY(Math.PI / 2);   // triangle in the local z-y plane, extruded along x
    return geo;
  }
  function house(hs, idx) {
    const F = houseFrame(hs), g = new THREE.Group(); g.name = `house${idx}`;
    g.position.set(hs.x, F.gy, hs.z); g.rotation.y = hs.rot;
    const wallMat = new THREE.MeshStandardMaterial({ color: hs.wall, roughness: 0.75 }); wallMat.name = `wall${idx}`;
    const roofMat = new THREE.MeshStandardMaterial({ color: hs.roof, roughness: 0.6 }); roofMat.name = `roof${idx}`;
    const body = new THREE.Mesh(new THREE.BoxGeometry(hs.w, hs.h, hs.d), wallMat);
    body.position.y = hs.h / 2; body.castShadow = true; body.receiveShadow = true; g.add(body);
    const gable = new THREE.Mesh(gableGeometry(hs.w, hs.d, F.ridgeH), wallMat);
    gable.position.y = hs.h; gable.castShadow = true; g.add(gable);
    // roof planes (thin slabs) + their snow caps
    const ang = Math.atan2(F.ridgeH, hs.d / 2), thk = 0.014, len = F.slopeLen * 1.12, wid = hs.w * 1.14;
    const caps = [];
    for (const side of [-1, 1]) {
      const pl = new THREE.Group();
      pl.position.set(0, hs.h + F.ridgeH / 2, (side * hs.d) / 4);
      pl.rotation.x = side * ang;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(wid, thk, len), roofMat);
      slab.castShadow = true; slab.receiveShadow = true; pl.add(slab);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.97, 1, len * 0.96), materials.snow);
      cap.castShadow = false; cap.receiveShadow = true;
      pl.add(cap); caps.push(cap);
      // pivot so the half-height offset is right whatever the scale
      cap.userData.thk = thk;
      g.add(pl);
    }
    // windows (warm) + a door on the front (+z) face, a window on each side
    const win = (x, y, z, ry, s = 1) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.034 * s, 0.04 * s), materials.window);
      m.position.set(x, y, z); m.rotation.y = ry; g.add(m);
    };
    win(-hs.w * 0.25, hs.h * 0.58, hs.d / 2 + 0.001, 0);
    win(hs.w * 0.25, hs.h * 0.58, hs.d / 2 + 0.001, 0);
    win(hs.w / 2 + 0.001, hs.h * 0.55, 0, Math.PI / 2);
    win(-hs.w / 2 - 0.001, hs.h * 0.55, 0, -Math.PI / 2);
    win(0, hs.h * 0.55, -hs.d / 2 - 0.001, Math.PI);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.036, 0.062), materials.door);
    door.position.set(0, 0.031, hs.d / 2 + 0.0015); g.add(door);
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.07, 0.026), roofMat);
    chim.position.set(hs.w * 0.28, hs.h + F.ridgeH * 0.75, -hs.d * 0.12); chim.castShadow = true; g.add(chim);
    g.userData.setCap = (c) => {
      const tk = 0.0015 + spec.village.houseCap * Math.pow(c, 1.6);   // thin at first, filling out late
      for (const cap of caps) { cap.scale.y = tk; cap.position.y = thk / 2 + tk / 2; cap.visible = c > 0.002; }
    };
    return g;
  }
  function pine(p, idx) {
    const g = new THREE.Group(); g.name = `pine${idx}`;
    g.position.set(p.x, flurry.pineBase(p), p.z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, p.h * 0.2, 8), materials.trunk);
    trunk.position.y = p.h * 0.1; g.add(trunk);
    const tiers = [[0.42, 0.15, 0.5], [0.33, 0.42, 0.42], [0.22, 0.66, 0.34]];
    const snows = [];
    tiers.forEach(([rf, y, hf], k) => {
      const c = new THREE.Mesh(new THREE.ConeGeometry(p.h * rf, p.h * hf, 9), materials.pine);
      c.position.y = p.h * (y + hf / 2); c.castShadow = true; c.receiveShadow = true; g.add(c);
      const s = new THREE.Mesh(new THREE.ConeGeometry(p.h * rf * 0.62, p.h * hf * 0.45, 9), materials.snow);
      s.position.y = p.h * (y + hf) - p.h * hf * 0.2; s.castShadow = false; g.add(s);
      s.userData.base = s.position.y; s.userData.k = k;
      snows.push(s);
    });
    g.userData.setCap = (c) => {
      for (const s of snows) {
        const k = 0.25 + 0.75 * c;
        s.scale.set(k, 0.2 + 0.8 * c, k);
        s.visible = c > 0.01;
      }
    };
    return g;
  }
  function snowGround() {
    const S = spec.village.ground, g = new THREE.Group(); g.name = "snowGround";
    const geo = new THREE.CircleGeometry(GLOBE.groundR, S.segments * 2, 0, TAU);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, groundY(pos.getX(i), pos.getZ(i)));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, materials.snow); m.receiveShadow = true; g.add(m);
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(GLOBE.groundR, GLOBE.groundR * 0.94, GLOBE.groundY0 - GLOBE.baseH + 0.02, 64, 1, true), materials.snow);
    skirt.position.y = (GLOBE.groundY0 + GLOBE.baseH) / 2 - 0.01; g.add(skirt);
    return g;
  }

  // ---------------------------------------------------------------- the base
  function base() {
    const B = spec.base, g = new THREE.Group(); g.name = "base";
    const pts = B.profile.map(([r, y]) => new THREE.Vector2(r, y));
    const geo = new THREE.LatheGeometry(pts, B.segments);
    const m = new THREE.Mesh(geo, materials.walnut); m.castShadow = true; m.receiveShadow = true; g.add(m);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(B.ring.r, B.ring.tube, 12, B.segments), materials.brass);
    ring.rotation.x = Math.PI / 2; ring.position.y = B.ring.y; g.add(ring);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.04, 0.012, 10, B.segments), materials.brass);
    ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.06; g.add(ring2);
    return g;
  }

  // ---------------------------------------------------------------- flakes
  function flakePoints(plan) {
    const F = spec.flakes;
    const N = plan.N, nh = plan.hero.length, NG = plan.opts.hero?.ghosts ?? 0;
    const M = N + nh * NG;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(M * 3), size = new Float32Array(M), mix = new Float32Array(M * 2), tone = new Float32Array(M), kind = new Float32Array(M);
    for (let i = 0; i < N; i++) { size[i] = plan.size[i] * 2 * F.sizeMul; tone[i] = plan.tone[i]; mix[i * 2] = 1; mix[i * 2 + 1] = 1; }
    for (let k = 0; k < nh; k++) for (let g = 0; g < NG; g++) { const j = N + k * NG + g; size[j] = plan.size[plan.hero[k]] * 1.1; tone[j] = 0.5; kind[j] = 1; }
    const aPos = new THREE.BufferAttribute(pos, 3); aPos.setUsage(THREE.DynamicDrawUsage);
    const aMix = new THREE.BufferAttribute(mix, 2); aMix.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("position", aPos); geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    geo.setAttribute("aMix", aMix); geo.setAttribute("aTone", new THREE.BufferAttribute(tone, 1)); geo.setAttribute("aKind", new THREE.BufferAttribute(kind, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(...GLOBE.C), GLOBE.R * 1.2);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uPx: { value: 1 }, uCol: { value: lin(F.color) }, uShade: { value: lin(F.shade) }, uTrail: { value: lin(F.hero.trail) }, uBright: { value: F.brightness } },
      vertexShader: FLAKE_VS, fragmentShader: FLAKE_FS, transparent: true, depthWrite: false,
    });
    mat.name = "flakes";
    const pts = new THREE.Points(geo, mat); pts.name = "flakes"; pts.renderOrder = 3; pts.frustumCulled = false;
    const tmp = [0, 0, 0];
    const isHero = new Uint8Array(N); plan.hero.forEach((i) => (isHero[i] = 1));
    pts.userData.update = (t, { heroOn = 0, heroGrow = 1 } = {}) => {
      mat.uniforms.uPx.value = stage.height / (2 * Math.tan(THREE.MathUtils.degToRad(stage.camera.fov) / 2));
      for (let i = 0; i < N; i++) {
        const p = plan.flakeAt(i, t, tmp);
        pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = p[2];
        mix[i * 2] = plan.alphaAt(i, t) * (isHero[i] ? 1 : 1 - F.hero.dim * heroOn); mix[i * 2 + 1] = 1;
      }
      for (let k = 0; k < nh; k++) {
        const i = plan.hero[k];
        mix[i * 2 + 1] = 1 + (heroGrow - 1) * heroOn;
        for (let g = 0; g < NG; g++) {
          const j = N + k * NG + g;
          const p = plan.flakeAt(i, t - (g + 1) * plan.opts.hero.dt, tmp);
          pos[j * 3] = p[0]; pos[j * 3 + 1] = p[1]; pos[j * 3 + 2] = p[2];
          mix[j * 2] = F.hero.trailAlpha * heroOn * (1 - g / NG); mix[j * 2 + 1] = F.hero.trailSize * (1 - 0.45 * (g / NG));
        }
      }
      aPos.needsUpdate = true; aMix.needsUpdate = true;
    };
    return pts;
  }
  function milkSphere() {
    const F = spec.flakes.milk;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uMilk: { value: 0 }, uT: { value: 0 }, uCol: { value: lin(F.color) }, uShade: { value: lin(F.shade) }, uSwirl: { value: F.swirl }, uBright: { value: F.bright } },
      vertexShader: MILK_VS, fragmentShader: MILK_FS, transparent: true, depthWrite: false,
    });
    mat.name = "milk";
    const m = new THREE.Mesh(new THREE.SphereGeometry(GLOBE.Rin + 0.02, 64, 40), mat);
    m.position.set(...GLOBE.C); m.renderOrder = 2; m.name = "milk";
    m.userData.set = (k, t) => { mat.uniforms.uMilk.value = k; mat.uniforms.uT.value = t; m.visible = k > 0.002; };
    return m;
  }
  function glassShell() {
    const mat = new THREE.ShaderMaterial({ uniforms: glassU, vertexShader: GLASS_VS, fragmentShader: GLASS_FS });
    mat.name = "glass";
    const m = new THREE.Mesh(new THREE.SphereGeometry(GLOBE.R, 128, 80), mat);
    m.position.set(...GLOBE.C); m.name = "glass"; m.castShadow = false; m.receiveShadow = false;
    glassMeshes.push(m);
    return m;
  }

  // ---------------------------------------------------------------- the whole globe for one plan
  /**
   * globe(plan, { lampBearing }) -> { group, update(t, { heroOn }) }. group = the tipping globe (globe-local frame).
   */
  function globe(plan) {
    const outer = new THREE.Group(); outer.name = "globe";
    const bs = base(); outer.add(bs);
    const inner = new THREE.Group(); inner.name = "interior"; outer.add(inner); interiors.push(inner);
    inner.add(snowGround());
    const lh = lighthouse(); inner.add(lh);
    const houses = VILLAGE.houses.map((hs, i) => { const h = house(hs, i); inner.add(h); return h; });
    const pines = VILLAGE.pines.map((p, i) => { const g = pine(p, i); inner.add(g); return g; });
    const flakes = flakePoints(plan); inner.add(flakes);
    const milk = milkSphere(); inner.add(milk);
    const glass = glassShell(); outer.add(glass);
    scene.add(outer);
    const lampMat = lh.userData.lamp, lampBase = spec.materials.lamp.emission.strength;
    const camLocal = new THREE.Vector3(), cW = new THREE.Vector3();
    return {
      group: outer, lighthouse: lh, flakes, milk, glass,
      update(t, o = {}) {
        // tip about the base edge on the side it leans to
        const a = plan.tipAt(t);
        const px = a > 0 ? -1.04 : 1.04;
        const c = Math.cos(a), s = Math.sin(a);
        outer.rotation.set(0, 0, a);
        outer.position.set(px - (c * px), -(s * px), 0);
        outer.updateWorldMatrix(true, true);
        houses.forEach((h, i) => h.userData.setCap(plan.capAt(1 + i, t)));
        pines.forEach((p, i) => p.userData.setCap(plan.capAt(1 + plan.H + i, t)));
        flakes.userData.update(t, o);
        milk.userData.set(plan.milkAt(t), t);
        // lens glint toward the camera
        cW.copy(stage.camera.position); camLocal.copy(cW); outer.worldToLocal(camLocal);
        const L = VILLAGE.lighthouse;
        const bearing = Math.atan2(camLocal.z - L.z, camLocal.x - L.x);
        const ph = plan.lampAngle(t) - bearing;
        const gl = Math.pow(Math.max(0, Math.cos(ph)), spec.lamp.power) + Math.pow(Math.max(0, -Math.cos(ph)), spec.lamp.power);
        lampMat.emissiveIntensity = lampBase * (0.8 + spec.lamp.glint * gl);
      },
    };
  }

  // ---------------------------------------------------------------- caption: two lines, a vertical roll
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next, u = 0..1 roll. */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 20, Hp = Q.h + 24;
    const fpx = Math.round(Q.cap / Q.capRatio);
    const font = `${Q.weight} ${fpx}px ${Q.font}`;
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const widthOf = (s) => { mx.font = font; return Math.ceil(mx.measureText(s).width); };
    const ic = Math.round(Q.h * 0.36), pad = 30;
    const textW = Q.w - pad - ic - pad - pad;
    // split into at most two lines: the break that makes the longer line shortest
    const splitCache = new Map();
    const split = (s) => {
      if (splitCache.has(s)) return splitCache.get(s);
      const words = s.split(" ");
      let best = [s], bw = widthOf(s);
      for (let k = 1; k < words.length; k++) {
        const l1 = words.slice(0, k).join(" "), l2 = words.slice(k).join(" ");
        const m = Math.max(widthOf(l1), widthOf(l2));
        if (m < bw) { bw = m; best = [l1, l2]; }
      }
      if (best.length === 1 && bw <= textW * 0.7) best = [s];
      splitCache.set(s, best);
      return best;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const pw = Q.w, ph = Q.h, ox = 6, oy = 6;
      x.fillStyle = "rgba(10,20,40,0.28)"; x.beginPath(); x.roundRect(ox + 4, oy + 9, pw, ph, 24); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 24); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 4; x.beginPath(); x.roundRect(ox + 2, oy + 2, pw - 4, ph - 4, 22); x.stroke();
      // icon: a six-armed snowflake
      const icx = ox + pad + ic / 2, icy = oy + ph / 2;
      x.strokeStyle = Q.icon; x.lineWidth = 6; x.lineCap = "round";
      for (let k = 0; k < 6; k++) {
        const an = (k / 6) * TAU, ca = Math.cos(an), sa = Math.sin(an), R0 = ic / 2;
        x.beginPath(); x.moveTo(icx, icy); x.lineTo(icx + ca * R0, icy + sa * R0); x.stroke();
        const bx = icx + ca * R0 * 0.58, by = icy + sa * R0 * 0.58;
        for (const sgn of [-1, 1]) {
          const a2 = an + sgn * 0.75;
          x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + Math.cos(a2) * R0 * 0.3, by + Math.sin(a2) * R0 * 0.3); x.stroke();
        }
      }
      const tx = ox + pad + ic + pad;
      x.save(); x.beginPath(); x.rect(tx - 4, oy + 8, pw - (tx - ox) - 10, ph - 16); x.clip();
      x.font = font; x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const lh = fpx * Q.lineGap, roll = ph * 0.95;
      const drawLabel = (s, dy) => {
        const ls = split(s), n = ls.length;
        ls.forEach((l, k) => x.fillText(l, tx, oy + ph / 2 + 3 + (k - (n - 1) / 2) * lh + dy));
      };
      if (st.e < 1) drawLabel(st.a, -st.e * roll);
      if (st.b) drawLabel(st.b, (1 - st.e) * roll);
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.x - 6, Q.y - 6);
    mesh.userData.show = (L) => {
      const u = Math.round(clamp(L.u) * 1000) / 1000;
      const b = u > 0 ? L.b : "";
      const e = b ? Math.round(ease.inOutExpo(u) * 1000) / 1000 : 0;
      mesh.userData.set({ a: L.a, b, e });
      mesh.userData.opacity(1);
    };
    mesh.userData.split = split;
    mesh.userData.widthOf = widthOf;
    mesh.userData.textW = textW;
    return mesh;
  }

  // ---------------------------------------------------------------- render: glass pre-pass + frame
  const cC = new THREE.Vector3(), cR = new THREE.Vector3(), right = new THREE.Vector3();
  function render(t) {
    const cam = stage.camera;
    cam.updateMatrixWorld();
    // where the dome sits on screen (for the water-lens mapping)
    for (const gm of glassMeshes) {
      gm.updateWorldMatrix(true, false);
      gm.getWorldPosition(cC);
      right.setFromMatrixColumn(cam.matrixWorld, 0).normalize();
      cR.copy(cC).addScaledVector(right, GLOBE.R);
      const pc = cC.clone().project(cam), pr = cR.clone().project(cam);
      glassU.uC.value.set(pc.x * 0.5 + 0.5, pc.y * 0.5 + 0.5);
      const rx = Math.abs(pr.x - pc.x) * 0.5;
      glassU.uRad.value.set(rx, rx * (stage.width / stage.height));
    }
    glassMeshes.forEach((m) => (m.visible = false));
    interiors.forEach((m) => (m.visible = true));
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(bgRT);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.setRenderTarget(prev);
    glassMeshes.forEach((m) => (m.visible = true));
    interiors.forEach((m) => (m.visible = false));
    stage.render(t);
  }

  const props = { room, globe, caption, base, lighthouse, house, pine, snowGround };
  return {
    spec, palette: spec.palette, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: flurry, motion: flurry, render,
  };
}
