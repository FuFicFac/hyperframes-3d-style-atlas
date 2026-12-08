// styles/lighthouse-lens/style.js — "Lighthouse Lens" (style contract, kit-api §3).
//
// A four-panel Fresnel flash lens whose glass is cut from the closed-form profile in rings.js (a custom revolved
// mesh with a hard edge at every facet and riser), brass frames, a glowing mantle, inside a glazed iron lantern on a
// red-and-white tower over the sea. Light rays are screen-space glowing ribbons (exact pixel width, additive, fading
// along their length, drawn on by a light front); the outside beams are additive haze cones whose spread is the
// planner's flame/focal-length angle. The section cutaway swaps two panels for half-revolved meshes plus flat section
// faces (one per ring, so each ring can flash as its ray levels). Nothing animates itself: the scene calls
// lens.userData.update({...}), rays.userData.setPolys(...), helpers.setDusk(d) with values the plan gives for t.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { blobTexture } from "../../kit/textures.js";
import { GLSL_SAFE, fresnelGlass } from "../../kit/materials.js";
import { clamp, ease, rng } from "../../kit/time.js";
import * as rings from "./rings.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const col = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

// ------------------------------------------------------------------------------------------------ GLSL
const SKY_VS = /* glsl */ `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const SKY_FS = /* glsl */ `
varying vec3 vD; uniform float uDusk; uniform vec3 uTop, uHor, uDTop, uDMid, uDHor;
void main(){
  float h = vD.y;
  vec3 day = mix(uHor, uTop, smoothstep(-0.02, 0.45, h));
  vec3 dusk = mix(uDHor, uDMid, smoothstep(-0.01, 0.14, h));
  dusk = mix(dusk, uDTop, smoothstep(0.1, 0.55, h));
  gl_FragColor = vec4(mix(day, dusk, uDusk), 1.0);
  #include <colorspace_fragment>
}`;
const SEA_VS = /* glsl */ `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const SEA_FS = /* glsl */ `
varying vec3 vW; uniform float uDusk, uT, uRip, uScale; uniform vec3 uSea, uDeep, uHor, uDSea, uDDeep, uDHor, uSky, uDSky;
${GLSL_SAFE}
void main(){
  vec3 V = safeNorm(cameraPosition - vW);
  float dist = length(cameraPosition.xz - vW.xz);
  float amp = uRip * (1.0 - smoothstep(40.0, 260.0, dist));
  vec2 p = vW.xz * uScale;
  float dx = amp * (cos(p.x * 3.1 + uT * 1.3) * 0.6 + cos((p.x + p.y) * 5.3 - uT * 1.9) * 0.4);
  float dz = amp * (cos(p.y * 2.7 - uT * 1.1) * 0.6 + cos((p.y - p.x * 0.6) * 4.7 + uT * 1.7) * 0.4);
  vec3 N = safeNorm(vec3(dx, 1.0, dz));
  float fr = 0.04 + 0.96 * safePow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
  vec3 sea = mix(mix(uSea, uDeep, smoothstep(0.0, 1.0, clamp(dot(N, V), 0.0, 1.0))), mix(uDSea, uDDeep, clamp(dot(N, V), 0.0, 1.0)), uDusk);
  vec3 sky = mix(uSky, uDSky, uDusk);
  vec3 c = mix(sea, sky, fr * 0.85);
  vec3 hor = mix(uHor, uDHor, uDusk);
  c = mix(c, hor, smoothstep(120.0, 1400.0, dist) * 0.9);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

// glowing ray ribbons: one instance per segment; s = metres along the ray from the lamp
const RAY_VS = /* glsl */ `
attribute vec3 iA; attribute vec3 iB; attribute vec2 iS; attribute float iK;
uniform vec2 uRes; uniform float uWidth;
varying vec2 vP; varying vec2 vA; varying vec2 vB; varying vec2 vS; varying float vK;
void main() {
  vec4 a = modelViewMatrix * vec4(iA, 1.0);
  vec4 b = modelViewMatrix * vec4(iB, 1.0);
  // clip segments that cross the camera plane (keep the visible part)
  if (a.z > -0.02 && b.z > -0.02) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vK = 0.0; return; }
  if (a.z > -0.02) a = mix(b, a, (b.z + 0.02) / (b.z - a.z));
  if (b.z > -0.02) b = mix(a, b, (a.z + 0.02) / (a.z - b.z));
  vec4 ca = projectionMatrix * a; vec4 cb = projectionMatrix * b;
  vec2 hr = uRes * 0.5;
  vec2 sa = ca.xy / ca.w * hr; vec2 sb = cb.xy / cb.w * hr;
  vec2 d = sb - sa; float L = length(d);
  vec2 dir = L > 1e-4 ? d / L : vec2(1.0, 0.0);
  vec2 nr = vec2(-dir.y, dir.x);
  float ext = uWidth * 2.2 + 2.0;
  vec2 p = (position.x < 0.5 ? sa - dir * ext : sb + dir * ext) + nr * position.y * ext;
  vec4 c = position.x < 0.5 ? ca : cb;
  gl_Position = vec4(p / hr * c.w, c.z, c.w);
  vP = p; vA = sa; vB = sb; vS = iS; vK = iK;
}`;
const RAY_FS = /* glsl */ `
uniform vec3 uColor; uniform vec3 uCore; uniform float uLevel; uniform float uWidth; uniform float uFront; uniform float uFade;
uniform float uCoreAlpha; uniform float uGlow;
varying vec2 vP; varying vec2 vA; varying vec2 vB; varying vec2 vS; varying float vK;
void main() {
  if (vK <= 0.0) discard;
  vec2 ab = vB - vA; float L2 = dot(ab, ab);
  float hRaw = L2 > 1e-6 ? dot(vP - vA, ab) / L2 : 0.0;
  float h = clamp(hRaw, 0.0, 1.0);
  float s = mix(vS.x, vS.y, h);
  if (s > uFront) discard;
  float d = length(vP - (vA + ab * h));
  float cov = clamp(uWidth * 0.5 + 0.5 - d, 0.0, 1.0);
  float soft = exp(-d * d / (uWidth * uWidth * 1.6));
  float head = smoothstep(uFront, uFront - 0.12, s);
  float fall = exp(-s / uFade);
  float I = uLevel * vK * fall * head;
  float a = clamp(cov * uCoreAlpha * I, 0.0, 1.0);
  vec3 c = uCore * cov * I + uColor * (soft * uGlow * I);
  if (a < 0.002 && max(c.r, max(c.g, c.b)) < 0.002) discard;
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}`;

// haze beam: an open cone along +X; brightness ~ chord through the cone (facing), falling with distance
const BEAM_VS = /* glsl */ `
varying vec3 vW; varying float vS;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
  vS = position.x;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
// haze beam: brightness ~ the length of the view ray inside the cone: chord across the cone at the closest approach
// (sqrt(1 - (d/r)^2)) stretched by 1 / sin(angle between the view ray and the beam axis), falling with distance
const BEAM_FS = /* glsl */ `
varying vec3 vW; varying float vS;
uniform vec3 uColor, uOrigin, uAxis; uniform float uLevel, uDecay, uStart, uR0, uTanH, uSoft, uLen;
${GLSL_SAFE}
void main(){
  vec3 D = safeNorm(vW - cameraPosition);
  // closest approach between the view ray (C + tD) and the beam axis (O + uA)
  vec3 w0 = cameraPosition - uOrigin;
  float b = dot(D, uAxis), d0 = dot(D, w0), e0 = dot(uAxis, w0);
  float den = max(1.0 - b * b, 1e-5);
  float u = max((e0 - b * d0) / den, 0.0);
  float tt = max((b * e0 - d0) / den, 0.0);
  float d = length(cameraPosition + D * tt - (uOrigin + uAxis * u));
  float sn = sqrt(den);
  float s = max(dot(vW - uOrigin, uAxis), 0.0);
  float r = uR0 + uTanH * max(u, s);
  float chord = safePow(max(1.0 - (d * d) / (r * r), 0.0), uSoft);
  float stretch = min(1.0 / max(sn, 0.08), 6.0);
  float fall = exp(-max(s - uStart, 0.0) / uDecay) * smoothstep(uStart, uStart + 2.5, s) * (1.0 - smoothstep(uLen * 0.5, uLen * 0.95, s));
  vec3 c = uColor * (uLevel * chord * stretch * fall);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

/**
 * createStyle(stage, opts?) -> style
 */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const TW = spec.tower, LT = TW.lantern, L = rings.LENS, PR = rings.PROFILE;
  stage.scene.fog = new THREE.Fog(P.skyHorizon, spec.daylight.haze.day[0], spec.daylight.haze.day[1]);
  const dbl = (m) => { const c = m.clone(); c.side = THREE.DoubleSide; return c; };

  // ---------------------------------------------------------------- sky + sea
  function skyDome() {
    const U = {
      uDusk: { value: 0 }, uTop: { value: col(P.skyTop) }, uHor: { value: col(P.skyHorizon) },
      uDTop: { value: col(P.duskTop) }, uDMid: { value: col(P.duskMid) }, uDHor: { value: col(P.duskHorizon) },
    };
    const m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false });
    m.name = "sky";
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1800, 48, 24), m);
    mesh.renderOrder = -10; mesh.name = "sky"; mesh.frustumCulled = false;
    mesh.userData.uniforms = U;
    return mesh;
  }
  function sea() {
    const U = {
      uDusk: { value: 0 }, uT: { value: 0 }, uRip: { value: spec.sea.ripple }, uScale: { value: spec.sea.scale },
      uSea: { value: col(P.sea) }, uDeep: { value: col(P.seaDeep) }, uHor: { value: col(P.skyHorizon) },
      uDSea: { value: col(P.duskSea) }, uDDeep: { value: col(P.duskSeaDeep) }, uDHor: { value: col(P.duskHorizon).lerp(col(P.duskMid), 0.35) },
      uSky: { value: col(P.skyHorizon).lerp(col(P.skyTop), 0.3) }, uDSky: { value: col(P.duskMid).lerp(col(P.duskHorizon), 0.3) },
    };
    const m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: SEA_VS, fragmentShader: SEA_FS });
    m.name = "sea";
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3600, 3600, 1, 1), m);
    mesh.rotation.x = -Math.PI / 2; mesh.name = "sea";
    mesh.userData.uniforms = U;
    return mesh;
  }

  // ---------------------------------------------------------------- tower + lantern room
  function tower() {
    const g = new THREE.Group(); g.name = "tower";
    const FY = TW.floorY;
    // body: tapered lathe with sharp red bands (duplicated profile points at band edges)
    const ys = [0.6];
    for (const [a, b] of TW.bands) ys.push(a - 0.002, a, b, b + 0.002);
    for (let y = 1; y < FY - 0.6; y += 1.5) ys.push(y);
    ys.push(FY - 0.6);
    ys.sort((a, b) => a - b);
    const rAt = (y) => TW.baseR + (TW.topR - TW.baseR) * Math.pow(y / (FY - 0.6), 0.9);
    const prof = ys.map((y) => new THREE.Vector2(rAt(y), y));
    prof.push(new THREE.Vector2(TW.topR + 0.15, FY - 0.45), new THREE.Vector2(TW.gallery.R - 0.1, FY - 0.12), new THREE.Vector2(TW.gallery.R - 0.1, FY - 0.1));
    const geo = new THREE.LatheGeometry(prof, 72);
    const cRed = new THREE.Color(P.towerRed), cWhite = new THREE.Color(P.wallWhite), cIron = new THREE.Color(P.iron);
    const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      let c = cWhite;
      for (const [a, b] of TW.bands) if (y >= a - 1e-4 && y <= b + 1e-4) c = cRed;
      if (y > FY - 0.5) c = cIron;
      cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    const body = new THREE.Mesh(geo, materials.tower); body.name = "towerBody"; g.add(body);
    // windows: small dark slots up the tower (front side and back)
    const winGeo = new THREE.BoxGeometry(0.45, 0.9, 0.2);
    for (const [y, az] of [[8.2, 0.3], [15.6, 2.4], [8.2, 3.6], [15.6, 5.3], [4.2, 1.4], [19.2, 0.9]]) {
      const w = new THREE.Mesh(winGeo, materials.iron);
      const r = rAt(y) - 0.04;
      w.position.set(r * Math.cos(az), y, r * Math.sin(az)); w.rotation.y = -az + Math.PI / 2; g.add(w);
    }
    // gallery deck + railing
    const G = TW.gallery;
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(G.R, G.R - 0.1, 0.2, 64), materials.iron);
    deck.position.y = FY - 0.1; g.add(deck);
    const postGeo = new THREE.CylinderGeometry(0.025, 0.025, G.rail, 6);
    const posts = new THREE.InstancedMesh(postGeo, materials.iron, G.posts);
    const M = new THREE.Matrix4();
    for (let i = 0; i < G.posts; i++) { const a = (i / G.posts) * Math.PI * 2; M.makeTranslation((G.R - 0.06) * Math.cos(a), FY + G.rail / 2, (G.R - 0.06) * Math.sin(a)); posts.setMatrixAt(i, M); }
    g.add(posts);
    for (const y of [G.rail, G.rail * 0.5]) {
      const rail = new THREE.Mesh(new THREE.TorusGeometry(G.R - 0.06, 0.028, 6, 96), materials.iron);
      rail.rotation.x = Math.PI / 2; rail.position.y = FY + y; g.add(rail);
    }
    // lantern room
    const n = LT.sides, R = LT.R, rot = Math.PI / n;
    const white = dbl(materials.paintWhite);
    const parapet = new THREE.Mesh(new THREE.CylinderGeometry(R, R, LT.parapet, n, 1, true, rot), white);
    parapet.position.y = FY + LT.parapet / 2; g.add(parapet);
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.04, n, 1, false, rot), materials.floor);
    floor.position.y = FY + 0.02; g.add(floor);
    const sill = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.06, R + 0.06, 0.08, n, 1, false, rot), materials.ironLight);
    sill.position.y = FY + LT.parapet; g.add(sill);
    // glazing bars: verticals at the octagon corners + horizontal rings
    const H = LT.glazeTop - LT.parapet;
    const vGeo = new THREE.BoxGeometry(LT.mullion * 1.6, H, LT.mullion * 1.6);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const v = new THREE.Mesh(vGeo, materials.iron);
      v.position.set(R * Math.sin(a), FY + LT.parapet + H / 2, R * Math.cos(a)); v.rotation.y = a; g.add(v);
    }
    const side = 2 * R * Math.sin(Math.PI / n);
    const hGeo = new THREE.BoxGeometry(side, LT.mullion, LT.mullion);
    for (const y of LT.rails) {
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n) * Math.PI * 2, rr = R * Math.cos(Math.PI / n);
        const h = new THREE.Mesh(hGeo, materials.iron);
        h.position.set(rr * Math.sin(a), FY + y, rr * Math.cos(a)); h.rotation.y = a; g.add(h);
      }
    }
    // faint glass panes (fresnel shell)
    const glass = fresnelGlass({ color: "#e8f6ff", alphaFace: 0.03, alphaRim: 0.22, rimStrength: 0.08, fresnelPower: 3 });
    glass.name = "lanternGlass";
    const panes = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.01, R - 0.01, H, n, 1, true, rot), glass);
    panes.position.y = FY + LT.parapet + H / 2; panes.renderOrder = 3; g.add(panes);
    // roof: cornice, an eight-sided copper cone, vent ball
    const cornice = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.22, R + 0.05, 0.22, n, 1, false, rot), materials.iron);
    cornice.position.y = FY + LT.glazeTop + 0.1; g.add(cornice);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.28, R + 0.22, LT.roof, n, 1, false, rot), dbl(materials.copper));
    roof.position.y = FY + LT.glazeTop + 0.2 + LT.roof / 2; g.add(roof);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(LT.ball, 24, 16), materials.copper);
    ball.position.y = FY + LT.glazeTop + 0.2 + LT.roof + LT.ball * 0.8; g.add(ball);
    const vane = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 6), materials.iron);
    vane.position.y = ball.position.y + 0.6; g.add(vane);
    // rocks round the foot
    const RR = rng(TW.rock.seed);
    for (let i = 0; i < TW.rock.count; i++) {
      const a = (i / TW.rock.count) * Math.PI * 2 + RR.range(-0.2, 0.2);
      const rad = RR.range(1.4, 2.6);
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(rad, 0), materials.rock);
      const d = TW.baseR + RR.range(0.2, 2.6);
      m.position.set(d * Math.cos(a), RR.range(-0.4, 0.5), d * Math.sin(a));
      m.rotation.set(RR.range(0, 3), RR.range(0, 3), RR.range(0, 3));
      m.scale.set(1, RR.range(0.55, 0.9), 1);
      g.add(m);
    }
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(TW.baseR + 0.5, TW.baseR + 1.4, 1.4, 48), materials.rock);
    plinth.position.y = 0.2; g.add(plinth);
    return g;
  }

  // ---------------------------------------------------------------- the lens
  /** revolved Fresnel panel about local +X (lamp at the origin); half: keep the side with sign(z) == half */
  function panelGeometry(half = 0) {
    // profile (a = axial, r = radial), traversed front (r up) -> edge -> back (r down); one flat normal per segment
    const prof = [];
    for (const gR of PR.rings) {
      const pts = gR.pts, step = Math.max(1, Math.floor((pts.length - 1) / 8));
      for (let i = 0; i < pts.length; i += step) prof.push([pts[i][0], L.f + pts[i][1]]);
      const last = pts[pts.length - 1];
      prof.push([last[0], L.f + last[1]]);
    }
    prof.push([L.R, L.f]); // edge down to the back
    prof.push([0, L.f]);   // back face
    const segs = [];
    for (let i = 0; i + 1 < prof.length; i++) {
      const [r1, a1] = prof[i], [r2, a2] = prof[i + 1];
      if (Math.hypot(r2 - r1, a2 - a1) < 1e-6) continue;
      segs.push([r1, a1, r2, a2]);
    }
    const NS = half ? 48 : 96;
    const ps0 = half > 0 ? 0 : half < 0 ? Math.PI : 0, span = half ? Math.PI : Math.PI * 2;
    const pos = [], nor = [];
    for (const [r1, a1, r2, a2] of segs) {
      const tr = r2 - r1, ta = a2 - a1, tl = Math.hypot(tr, ta);
      const nr = -ta / tl, na = tr / tl; // outward normal in (r, a)
      for (let k = 0; k < NS; k++) {
        const p0 = ps0 + (span * k) / NS, p1 = ps0 + (span * (k + 1)) / NS;
        const P = (r, a, p) => [a, r * Math.cos(p), r * Math.sin(p)];
        const N = (p) => [na, nr * Math.cos(p), nr * Math.sin(p)];
        const A = P(r1, a1, p0), B = P(r2, a2, p0), C = P(r2, a2, p1), D = P(r1, a1, p1);
        const nA = N(p0), nB = N(p1);
        pos.push(...A, ...C, ...B, ...A, ...D, ...C);
        nor.push(...nA, ...nB, ...nA, ...nA, ...nB, ...nB);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    return geo;
  }
  /** flat section faces of one panel in the plane z = 0 (local), one Shape per ring and side */
  function sectionShapes() {
    const out = []; // { j, shape, outline }
    for (const gR of PR.rings) {
      for (const sgn of gR.j === 0 ? [0] : [1, -1]) {
        const s = new THREE.Shape();
        const front = gR.pts.filter((_, i) => i % 4 === 0 || i === gR.pts.length - 1);
        if (sgn === 0) {
          // bullseye: from -r1 to r1 across the axis
          const all = [...front.slice().reverse().map(([r, T]) => [-r, T]), ...front.slice(1).map(([r, T]) => [r, T])];
          s.moveTo(L.f, -gR.r1);
          for (const [r, T] of all) s.lineTo(L.f + T, r);
          s.lineTo(L.f, gR.r1);
          s.closePath();
          out.push({ j: 0, shape: s, outline: all.map(([r, T]) => [L.f + T, r]) });
        } else {
          s.moveTo(L.f, sgn * gR.r0);
          for (const [r, T] of front) s.lineTo(L.f + T, sgn * r);
          s.lineTo(L.f, sgn * gR.r1);
          s.closePath();
          const ol = [[L.f + front[0][1], sgn * gR.r0], ...front.map(([r, T]) => [L.f + T, sgn * r])];
          out.push({ j: gR.j, shape: s, outline: ol });
        }
      }
    }
    return out;
  }

  // ---------------------------------------------------------------- rays (glowing ribbons)
  /** rays({ capacity, width, fade, level, color, core }) -> Mesh; userData.setPolys([{ pts, k, s0 }]), set({ front, level }) */
  function rays(o = {}) {
    const C = { capacity: 512, width: spec.rays.width, fade: spec.rays.beamFade, level: spec.rays.level, color: P.ray, core: P.rayCore, coreAlpha: spec.rays.coreAlpha, glow: spec.rays.glow, ...o };
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0]), 3));
    geo.setIndex([0, 2, 1, 2, 3, 1]);
    const iA = new THREE.InstancedBufferAttribute(new Float32Array(C.capacity * 3), 3);
    const iB = new THREE.InstancedBufferAttribute(new Float32Array(C.capacity * 3), 3);
    const iS = new THREE.InstancedBufferAttribute(new Float32Array(C.capacity * 2), 2);
    const iK = new THREE.InstancedBufferAttribute(new Float32Array(C.capacity), 1);
    for (const a of [iA, iB, iS, iK]) a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("iA", iA); geo.setAttribute("iB", iB); geo.setAttribute("iS", iS); geo.setAttribute("iK", iK);
    geo.instanceCount = 0;
    const U = {
      uRes: { value: new THREE.Vector2(stage.width, stage.height) }, uWidth: { value: C.width },
      uColor: { value: col(C.color, 1) }, uCore: { value: col(C.core, 1) }, uLevel: { value: 0 },
      uFront: { value: 0 }, uFade: { value: C.fade }, uCoreAlpha: { value: C.coreAlpha }, uGlow: { value: C.glow },
    };
    // premultiplied: a solid core (alpha = coverage) plus an additive halo (rgb beyond alpha)
    const m = new THREE.ShaderMaterial({
      uniforms: U, vertexShader: RAY_VS, fragmentShader: RAY_FS, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    m.name = "rays";
    const mesh = new THREE.Mesh(geo, m);
    mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.userData.noDepth = true;
    mesh.userData.setPolys = (polys) => {
      let n = 0;
      for (const p of polys) {
        let s = p.s0 ?? 0;
        for (let i = 0; i + 1 < p.pts.length && n < C.capacity; i++) {
          const a = p.pts[i], b = p.pts[i + 1];
          const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
          iA.setXYZ(n, a[0], a[1], a[2]); iB.setXYZ(n, b[0], b[1], b[2]);
          iS.setXY(n, s, s + l); iK.setX(n, p.k ?? 1);
          s += l; n++;
        }
      }
      // zero the unused tail so the buffer content depends only on this call
      for (let i = n; i < C.capacity; i++) { iA.setXYZ(i, 0, 0, 0); iB.setXYZ(i, 0, 0, 0); iS.setXY(i, 0, 0); iK.setX(i, 0); }
      for (const a of [iA, iB, iS, iK]) a.needsUpdate = true;
      geo.instanceCount = n;
      mesh.visible = n > 0 && U.uLevel.value > 0.001;
    };
    mesh.userData.set = ({ front, level, fade }) => {
      U.uFront.value = front ?? U.uFront.value; U.uLevel.value = level ?? U.uLevel.value;
      if (fade !== undefined) U.uFade.value = fade;
      mesh.visible = geo.instanceCount > 0 && U.uLevel.value > 0.001;
    };
    return mesh;
  }

  function lens() {
    const LL = spec.lensLook, FY = TW.floorY, LY = TW.lampY, H = L.panelH, W = L.panelW, fb = LL.frame;
    const g = new THREE.Group(); g.name = "lensAssembly";
    g.position.set(0, LY, 0);
    // turntable column + lamp burner (static)
    const seatY = -H / 2 - 0.09;
    const colH = seatY - 0.05 - (FY - LY);
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, colH, 32), materials.ironLight);
    column.position.y = FY - LY + colH / 2; g.add(column);
    const table = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.05, 48), materials.brassDark);
    table.position.y = seatY - 0.025; g.add(table);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.03, -seatY - 0.04, 16), materials.brass);
    stem.position.y = seatY / 2 - 0.02; g.add(stem);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.03, 0.04, 20), materials.brass);
    cup.position.y = -0.045; g.add(cup);
    // the lamp: mantle (HDR basic) + glow sprite + warm point light
    const LM = spec.lampLook;
    const mantleMat = new THREE.MeshBasicMaterial({ color: col(P.lamp, 0) }); mantleMat.name = "mantle";
    const mantle = new THREE.Mesh(new THREE.CylinderGeometry(LM.mantle, LM.mantle * 0.8, LM.mantle * 2.6, 16), mantleMat);
    g.add(mantle);
    const glowMat = new THREE.SpriteMaterial({ map: blobTexture(), color: col(P.lamp, 0), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    glowMat.name = "lampGlow";
    const glow = new THREE.Sprite(glowMat); glow.scale.setScalar(LM.glowSize); glow.renderOrder = 7; g.add(glow);
    const lampLight = new THREE.PointLight(P.lamp, 0, 0, 2); g.add(lampLight);

    // turning part (beams too) and the lifting lens inside it
    const turn = new THREE.Group(); turn.name = "turn"; g.add(turn);
    const lift = new THREE.Group(); lift.name = "lift"; turn.add(lift);
    const fullGeo = panelGeometry(0), halfNeg = panelGeometry(-1), halfPos = panelGeometry(1);
    const gusset = (() => {
      const s = new THREE.Shape();
      s.moveTo(-W / 2, -H / 2); s.lineTo(W / 2, -H / 2); s.lineTo(W / 2, H / 2); s.lineTo(-W / 2, H / 2); s.closePath();
      const hole = new THREE.Path(); hole.absarc(0, 0, L.R + 0.004, 0, Math.PI * 2, true); s.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false, curveSegments: 48 });
      geo.rotateY(Math.PI / 2); // depth along +x
      return geo;
    })();
    const barH = new THREE.BoxGeometry(fb * 1.4, fb, W + fb);
    const panels = [];
    const glassMats = [];
    const secShapes = sectionShapes();
    const ringMats = PR.rings.map((gR) => {
      const m = new THREE.MeshBasicMaterial({ color: col(P.section, 0.5), transparent: true, opacity: LL.sectionAlpha, side: THREE.DoubleSide, depthWrite: false });
      m.name = `sectionRing${gR.j}`;
      return m;
    });
    const brassSec = dbl(materials.brass);
    for (let k = 0; k < L.panels; k++) {
      const A = (k * Math.PI * 2) / L.panels;
      const pg = new THREE.Group(); pg.name = `panel${k}`; pg.rotation.y = -A; lift.add(pg);
      const GL = spec.glassLook;
      const gm = fresnelGlass({ color: P.glass, alphaFace: GL.alphaFace, alphaRim: GL.alphaRim, fresnelPower: 2.2, rimStrength: GL.rimStrength, innerGlow: 1, toLight: [-1, 0, 0], envIntensity: GL.envIntensity, clearcoat: GL.clearcoat });
      gm.name = `lensGlass${k}`;
      gm.specularIntensity = GL.specular;
      glassMats.push(gm);
      const full = new THREE.Mesh(fullGeo, gm); full.renderOrder = 4; pg.add(full);
      // which half keeps world z <= 0 in the section (panel axes +X: local z = world z; -X: flipped)
      const keepNeg = Math.cos(A) > 0 ? -1 : 1;
      const half = new THREE.Mesh(keepNeg < 0 ? halfNeg : halfPos, gm); half.renderOrder = 4; half.visible = false; pg.add(half);
      const frame = new THREE.Group(); frame.name = `frame${k}`; pg.add(frame);
      const gs = new THREE.Mesh(gusset, materials.brassDark); gs.position.x = L.f - 0.004; frame.add(gs);
      for (const y of [H / 2, -H / 2]) { const b = new THREE.Mesh(barH, materials.brass); b.position.set(L.f + 0.01, y, 0); frame.add(b); }
      // ring edges: an ink circle at each riser top and a glint circle at its foot (the steps read in a small still)
      const circ = (r, a, n = 64, ph0 = 0, span = Math.PI * 2) => Array.from({ length: n + 1 }, (_, i) => { const p = ph0 + (span * i) / n; return [a, r * Math.cos(p), r * Math.sin(p)]; });
      const ink = rays({ capacity: 9 * 64, width: LL.inkWidth, fade: 1e4, level: 1, color: P.ringInk, core: P.ringInk, coreAlpha: LL.inkAlpha, glow: 0 });
      const glint = rays({ capacity: 9 * 64, width: LL.glintWidth, fade: 1e4, level: 1, color: P.ringGlint, core: P.ringGlint, coreAlpha: 0.0, glow: 1.0 });
      const inkP = [], glP = [];
      for (const gR of PR.rings) {
        if (gR.j > 0) { inkP.push({ pts: circ(gR.r0, L.f + gR.Tstart + 0.002) }); glP.push({ pts: circ(gR.r0 + 0.004, L.f + L.Tb + 0.003) }); }
      }
      inkP.push({ pts: circ(L.R, L.f + L.Tb + 0.002) });
      ink.userData.setPolys(inkP); ink.userData.set({ front: 1e4, level: 1 });
      glint.userData.setPolys(glP); glint.userData.set({ front: 1e4, level: 0 });
      ink.renderOrder = 5; glint.renderOrder = 5;
      pg.add(ink); pg.add(glint);
      // section faces (only the two panels the cut passes through)
      const sec = new THREE.Group(); sec.name = `section${k}`; sec.visible = false; pg.add(sec);
      const secLines = [];
      if (Math.abs(Math.sin(A)) < 1e-6) {
        for (const S of secShapes) {
          const m = new THREE.Mesh(new THREE.ShapeGeometry(S.shape), ringMats[S.j]);
          m.renderOrder = 5; sec.add(m);
          secLines.push({ pts: S.outline.map(([x, y]) => [x, y, 0.004]), j: S.j });
        }
        // brass frame cut: bars at top and bottom + gusset plate between the disc and the bars
        const rect = (x0, x1, y0, y1) => { const sh = new THREE.Shape(); sh.moveTo(x0, y0); sh.lineTo(x1, y0); sh.lineTo(x1, y1); sh.lineTo(x0, y1); sh.closePath(); return new THREE.ShapeGeometry(sh); };
        for (const sg of [1, -1]) {
          const bar = new THREE.Mesh(rect(L.f + 0.01 - fb * 0.7, L.f + 0.01 + fb * 0.7, sg * (H / 2 - fb / 2), sg * (H / 2 + fb / 2)), brassSec); sec.add(bar);
          const gp = new THREE.Mesh(rect(L.f - 0.004, L.f + 0.008, sg * (L.R + 0.004), sg * (H / 2 - fb / 2)), brassSec); sec.add(gp);
        }
      }
      panels.push({ k, A, pg, full, half, frame, sec, secLines, keepNeg, ink, glint });
    }
    // corner posts (at the four corners of the square drum), crown and base plate, each split in z halves
    const posts = [];
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, H + fb, 12), materials.brass);
      p.position.set(x * (L.f + 0.012), 0, z * (L.f + 0.012)); lift.add(p); posts.push({ p, z });
    }
    const halves = [];
    const addHalf = (geoFn, mat, y, zs) => { for (const z of zs) { const m = new THREE.Mesh(geoFn(z), mat); m.position.y = y; lift.add(m); halves.push({ m, z }); } };
    const sq = W + 0.08;
    addHalf((z) => new THREE.BoxGeometry(sq, 0.07, sq / 2).translate(0, 0, (z * sq) / 4), materials.brass, H / 2 + 0.05, [1, -1]);
    addHalf((z) => new THREE.BoxGeometry(sq, 0.06, sq / 2).translate(0, 0, (z * sq) / 4), materials.brass, -H / 2 - 0.05, [1, -1]);
    addHalf((z) => new THREE.SphereGeometry(0.42, 32, 12, z > 0 ? 0 : Math.PI, Math.PI, 0, Math.PI / 2), materials.brass, H / 2 + 0.085, [1, -1]);
    addHalf((z) => new THREE.CylinderGeometry(0.035, 0.06, 0.22, 12, 1, false, z > 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI), materials.brass, H / 2 + 0.58, [1, -1]);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 4, 10), materials.brassDark);
    rod.position.y = H / 2 + 0.6 + 2.0; lift.add(rod);
    // section outline ribbons (crisp step edges) — a ray mesh used as an ink line
    const outline = rays({ capacity: 512, width: 3.0, fade: 1e4, level: 1, color: P.sectionEdge, core: P.sectionInk, coreAlpha: 1, glow: 0.6 });
    outline.renderOrder = 6; lift.add(outline);
    const outlinePolys = [];
    for (const pn of panels) for (const sl of pn.secLines) {
      const c = Math.cos(pn.A);
      outlinePolys.push({ pts: sl.pts.map(([x, y, z]) => [x * c, y, 0.006]), k: 1 });
    }
    outline.userData.setPolys(outlinePolys);
    outline.userData.set({ front: 1e4, level: 0 });

    // beams (dusk): four haze cones along each panel axis
    const BM = spec.beam;
    const half0 = rings.beamHalfAngle();
    const beamMats = [], beams = [];
    for (let k = 0; k < L.panels; k++) {
      const A = (k * Math.PI * 2) / L.panels;
      const r0 = L.R + 0.02, r1 = r0 + Math.tan(half0) * BM.length;
      const geo = new THREE.CylinderGeometry(r1, r0, BM.length, 40, 24, true);
      geo.rotateZ(-Math.PI / 2); // axis +X, bottom (r0) at -len/2
      geo.translate(BM.length / 2 + L.f, 0, 0);
      const U = {
        uColor: { value: col(P.beam) }, uLevel: { value: 0 }, uDecay: { value: BM.decay }, uSoft: { value: BM.soft }, uStart: { value: BM.start },
        uOrigin: { value: new THREE.Vector3() }, uAxis: { value: new THREE.Vector3(1, 0, 0) }, uR0: { value: r0 }, uTanH: { value: Math.tan(half0) }, uLen: { value: BM.length },
      };
      const m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: BEAM_VS, fragmentShader: BEAM_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide });
      m.name = `beam${k}`;
      const mesh = new THREE.Mesh(geo, m); mesh.rotation.y = -A; mesh.renderOrder = 8; mesh.userData.noDepth = true; mesh.visible = false;
      turn.add(mesh); beams.push(mesh); beamMats.push(U);
    }

    g.userData = {
      panels, turn, lift, beams, outline, mantle, glow, lampLight,
      /**
       * update({ lamp, drop, rot, section, flash: [per ring 0..1], glow, beam, lampLight })
       */
      update(s) {
        const lamp = s.lamp ?? 0;
        mantleMat.color.copy(col(P.lamp, LM.core * lamp + 0.15));
        glowMat.color.copy(col(P.lamp, LM.glow * lamp * (1 + (s.dusk ?? 0) * LM.duskGlow)));
        glow.scale.setScalar(LM.glowSize * (1 + (s.dusk ?? 0) * LM.duskSize));
        glow.visible = lamp > 0.001;
        lampLight.intensity = (s.lampLight ?? 2) * lamp;
        turn.rotation.y = -(s.rot ?? 0);
        lift.position.y = s.drop ?? 0;
        const sec = !!s.section;
        for (const pn of panels) {
          const cut = sec && Math.abs(Math.sin(pn.A)) < 1e-6;
          const gone = sec && Math.sin(pn.A) > 0.5;      // the camera-side panel is removed in the cutaway
          pn.full.visible = !cut && !gone;
          pn.half.visible = cut;
          pn.frame.visible = !cut && !gone;
          pn.ink.visible = !cut && !gone;
          pn.glint.userData.set({ level: LL.glint * lamp });
          pn.glint.visible = !cut && !gone && lamp > 0.001;
          pn.sec.visible = cut;
          // glass glow faces the lamp: toLight = -axis (world)
          const A = pn.A + (s.rot ?? 0);
          pn.full.material.userData.glass.uToLight.value.set(-Math.cos(A), 0, -Math.sin(A));
          const back = sec && Math.sin(pn.A) < -0.5;
          const seated = clamp(1 - (s.drop ?? 0) / 0.35);  // the panels only glow once the lamp sits at their focus
          pn.full.material.userData.glass.uGlow.value.copy(col(P.lamp, LL.glow * lamp * seated * (s.glow ?? 1) * (back ? LL.backGlow : 1)));
        }
        for (const p of posts) p.p.visible = !(sec && p.z > 0);
        for (const h of halves) h.m.visible = !(sec && h.z > 0);
        PR.rings.forEach((gR, j) => {
          const f = (s.flash?.[j] ?? 0);
          ringMats[j].color.copy(col(P.section, 0.42 + LL.flash * f).lerp(col(P.lamp, 0.42 + LL.flash * f), clamp(f)));
        });
        outline.userData.set({ level: sec ? 0.9 : 0 });
        g.updateWorldMatrix(true, false);
        for (let k = 0; k < beams.length; k++) {
          const A = (k * Math.PI * 2) / L.panels + (s.rot ?? 0);
          beamMats[k].uOrigin.value.set(g.matrixWorld.elements[12], g.matrixWorld.elements[13], g.matrixWorld.elements[14]);
          beamMats[k].uAxis.value.set(Math.cos(A), 0, Math.sin(A));
          beamMats[k].uLevel.value = spec.beam.density * (s.beam ?? 0);
          beams[k].visible = (s.beam ?? 0) > 0.001;
        }
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- flare (camera-facing glow + streak at the lamp)
  function flare() {
    const F = spec.flare;
    const g = new THREE.Group(); g.name = "flare";
    const mk = (sx, sy, stops) => {
      const m = new THREE.SpriteMaterial({ map: blobTexture({ stops }), color: col(P.beam, 0), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, fog: false });
      const sp = new THREE.Sprite(m); sp.scale.set(sx, sy, 1); sp.renderOrder = 9; g.add(sp);
      return sp;
    };
    const disc = mk(F.size, F.size, [[0, 1], [0.2, 0.55], [0.55, 0.12], [1, 0]]);
    const streak = mk(F.size * F.streak, F.size * 0.12, [[0, 1], [0.3, 0.4], [1, 0]]);
    g.visible = false;
    g.userData.set = (level) => {
      disc.material.color.copy(col(P.beam, F.level * level));
      streak.material.color.copy(col("#ffe9c9", F.level * 0.8 * level));
      g.visible = level > 0.002;
    };
    return g;
  }

  // ---------------------------------------------------------------- time of day
  const DL = spec.daylight;
  const skyDay = { color: col("#d8ecff"), ground: col("#4a6a8a") }, skyDusk = { color: col("#8f86d8"), ground: col("#2a2550") };
  function setDusk(d, parts = {}) {
    const a = DL.day, b = DL.dusk, mix = (x, y) => x + (y - x) * d;
    lights.sky.intensity = mix(a.sky, b.sky);
    lights.sky.color.copy(skyDay.color).lerp(skyDusk.color, d);
    lights.sky.groundColor.copy(skyDay.ground).lerp(skyDusk.ground, d);
    lights.sun.intensity = mix(a.sun, b.sun);
    lights.rim.intensity = mix(a.rim, b.rim);
    stage.scene.environmentIntensity = mix(a.env, b.env);
    stage.scene.fog.color.copy(col(P.skyHorizon)).lerp(col(P.duskHorizon).lerp(col(P.duskMid), 0.45), d);
    stage.scene.fog.near = mix(DL.haze.day[0], DL.haze.dusk[0]);
    stage.scene.fog.far = mix(DL.haze.day[1], DL.haze.dusk[1]);
    if (post) post.set({ bloom: { strength: mix(a.bloom, b.bloom) } });
    if (parts.sky) parts.sky.userData.uniforms.uDusk.value = d;
    if (parts.sea) parts.sea.userData.uniforms.uDusk.value = d;
    return { lampLight: mix(a.lampLight, b.lampLight) };
  }

  // ---------------------------------------------------------------- overlay caption: fixed plate, two lines
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current lines, b = next lines, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mc = newCanvas(8, 8), mx = canvas2d(mc);
    const sizeFor = (lines) => {
      mx.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const w = Math.max(...lines.map((s) => mx.measureText(s).width));
      const avail = Q.w - 100;
      return w > avail ? Math.floor((fontPx * avail) / w) : fontPx;
    };
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(6,10,30,0.35)"; x.beginPath(); x.roundRect(ox + 5, oy + 9, pw, ph, 26); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 26); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 5; x.beginPath(); x.roundRect(ox + 2.5, oy + 2.5, pw - 5, ph - 5, 24); x.stroke();
      // accent: a little lamp with three level rays
      const cx = ox + 34, cy = oy + ph / 2;
      x.fillStyle = Q.dot; x.beginPath(); x.arc(cx - 6, cy, 9, 0, Math.PI * 2); x.fill();
      x.strokeStyle = Q.dot; x.lineWidth = 3.5; x.lineCap = "round";
      for (const dy of [-12, 0, 12]) { x.beginPath(); x.moveTo(cx + 8, cy + dy); x.lineTo(cx + 24, cy + dy); x.stroke(); }
      const tx = ox + 76;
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
    mesh.userData.capPx = (lines) => sizeFor(lines) * Q.capRatio;
    mesh.userData.show = (Lb) => {
      const u = Math.round(clamp(Lb.u) * 1000) / 1000;
      const b = u > 0 && Lb.b ? Lb.b : null;
      const e = b ? Math.round(ease.inOutExpo(u) * 1000) / 1000 : 0;
      mesh.userData.set({ a: Lb.a, b, e, sa: sizeFor(Lb.a), sb: b ? sizeFor(b) : 0 });
      mesh.userData.opacity(1);
    };
    return mesh;
  }

  const props = { skyDome, sea, tower, lens, rays, flare, caption };
  const factories = {};
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories, sfx: spec.sfx,
    helpers: { setDusk }, plan: rings, motion: rings,
  };
}
