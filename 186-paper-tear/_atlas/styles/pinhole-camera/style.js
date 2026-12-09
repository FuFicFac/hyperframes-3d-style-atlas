// styles/pinhole-camera/style.js — "Pinhole camera" (#163; style contract, kit-api §3).
//
// A matte black camera-obscura box on a wooden table, facing a bright toy seaside diorama. The planner (rays.js) owns
// the optics: the hole, the screen, project(P) through the hole, the hole diameter / image fade / cutaway / rays over
// time. The image on the back wall is made the same way the maths says: a virtual camera at the pinhole whose frustum
// is exactly the screen seen through the hole renders the diorama into a half-float target; the screen shader samples
// it at (u, 1 - v) — rotated 180 deg — through a disc kernel of the geometric blur diameter, times the hole-area gain,
// times the natural cos^4 fall-off of a flat screen. Nothing animates itself: the scene calls update(t).
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { blobTexture } from "../../kit/textures.js";
import { screenCanvas } from "../../kit/overlay.js";
import { screenLines } from "../../kit/lines.js";
import { clamp, ease } from "../../kit/time.js";
import * as rays from "./rays.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const { BOX, HOLE, SCENE } = rays;
const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

// ------------------------------------------------------------------------------------------------ GLSL: the screen
const SCREEN_VS = /* glsl */ `
varying vec2 vUv; varying vec3 vL;
uniform vec3 uHole;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vL = w.xyz - uHole;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const SCREEN_FS = /* glsl */ `
#define TAPS __TAPS__
varying vec2 vUv; varying vec3 vL;
uniform sampler2D uImg;
uniform float uGain, uOn, uBack;
uniform vec2 uBlur;          // blur disc RADIUS in uv (x, y)
uniform vec3 uPaper, uOut;   // the screen's own level inside the dark box / seen from behind in the room
void main() {
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);           // rotated 180 deg: the pinhole camera's view, upside down + reversed
  vec3 acc = vec3(0.0);
  for (int i = 0; i < TAPS; i++) {
    float fi = float(i);
    float r = sqrt((fi + 0.5) / float(TAPS));
    float a = fi * 2.39996323;
    acc += texture2D(uImg, uv + vec2(cos(a), sin(a)) * r * uBlur).rgb;
  }
  acc /= float(TAPS);
  // natural fall-off of a flat screen behind a pinhole: cos^4 of the ray's angle to the axis
  float c = -vL.z / max(length(vL), 1e-4);
  float fall = c * c * c * c;
  vec3 img = acc * uGain * uOn * fall;
  vec3 col = gl_FrontFacing ? uPaper + img : uOut + img * uBack;
  gl_FragColor = vec4(col, 1.0);
}`;

// ------------------------------------------------------------------------------------------------ GLSL: sky backdrop
const SKY_VS = /* glsl */ `
varying float vY; varying vec3 vN; varying vec3 vW;
void main() { vY = position.y; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
const SKY_FS = /* glsl */ `
varying float vY; varying vec3 vN; varying vec3 vW;
uniform vec3 uTop, uLow; uniform float uH, uLevel;
void main() {
  float k = clamp(vY / uH, 0.0, 1.0);
  vec3 col = mix(uLow, uTop, smoothstep(0.05, 0.95, k));
  gl_FragColor = vec4(col * uLevel, 1.0);
}`;

/** createStyle(stage, opts?) -> style   opts: { post = true } */
export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const P = spec.palette, IM = spec.image;
  const { materials: M, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const renderer = stage.renderer;
  const shadow = (o, c = true, r = true) => { o.traverse((m) => { if (m.isMesh) { m.castShadow = c; m.receiveShadow = r; } }); return o; };

  // ---------------------------------------------------------------- the room: table + a warm back wall
  function room() {
    const g = new THREE.Group(); g.name = "room";
    const top = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.06, 3.6), M.table);
    top.position.set(0, -0.03, 0.25); top.receiveShadow = true; g.add(top);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(9, 4), M.wall);
    wall.position.set(0, 1.2, -1.75); wall.receiveShadow = true; g.add(wall);
    return g;
  }

  // ---------------------------------------------------------------- the boat (group > yaw > roll)
  function boat() {
    const B = SCENE.boat;
    const g = new THREE.Group(); g.name = "boat";
    const roll = new THREE.Group(); g.add(roll);
    const hs = new THREE.Shape();
    hs.moveTo(-0.105, 0); hs.lineTo(0.1, 0); hs.lineTo(B.hullL / 2 + 0.01, B.hullH); hs.lineTo(-B.hullL / 2, B.hullH); hs.lineTo(-0.105, 0);
    const hg = new THREE.ExtrudeGeometry(hs, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2 });
    hg.translate(0, 0, -0.04);
    roll.add(new THREE.Mesh(hg, M.hull));
    const deck = new THREE.Mesh(new THREE.BoxGeometry(B.hullL * 0.85, 0.006, 0.07), M.sail2);
    deck.position.set(0.005, B.hullH + 0.004, 0); roll.add(deck);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0055, B.mastH, 10), M.mast);
    mast.position.set(0.02, B.hullH + B.mastH / 2, 0); roll.add(mast);
    const tri = (pts, mat) => {
      const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) s.lineTo(p[0], p[1]);
      return new THREE.Mesh(new THREE.ShapeGeometry(s), mat);
    };
    const y0 = B.hullH;
    roll.add(tri([[0.013, y0 + 0.022], [0.013, y0 + B.mastH - 0.012], [-0.125, y0 + 0.03]], M.sail));       // mainsail (red)
    roll.add(tri([[0.027, y0 + B.mastH * 0.82], [0.155, y0 + 0.02], [0.027, y0 + 0.02]], M.sail2));        // jib (white)
    const flag = tri([[0.02, y0 + B.mastH + 0.004], [0.02, y0 + B.mastH - 0.03], [-0.035, y0 + B.mastH - 0.013]], M.sail2);
    flag.position.z = 0.001; roll.add(flag);
    shadow(g);
    g.userData.update = (p) => {
      g.position.set(p.x, p.y, p.z); g.rotation.set(0, p.yaw, 0); roll.rotation.set(p.roll, 0, 0);
    };
    return g;
  }

  // ---------------------------------------------------------------- the diorama: sea, hills, sky backdrop, sun, clouds, boat
  function diorama() {
    const g = new THREE.Group(); g.name = "diorama";
    const S = SCENE;
    const sea = new THREE.Mesh(new THREE.BoxGeometry(S.sea.x[1] - S.sea.x[0], S.sea.h, S.sea.z[1] - S.sea.z[0]), M.sea);
    sea.position.set((S.sea.x[0] + S.sea.x[1]) / 2, S.sea.h / 2, (S.sea.z[0] + S.sea.z[1]) / 2); sea.receiveShadow = true; g.add(sea);
    // a few lighter wave bands on the sea (flat strips, bold toy look)
    const bandMat = new THREE.MeshStandardMaterial({ color: P.sea2, roughness: 0.5 });
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.002, 0.018), bandMat);
      b.position.set(i % 2 ? 0.08 : -0.1, S.sea.h + 0.001, 0.47 + i * 0.19); g.add(b);
    }
    for (const h of S.hills) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), M[h.color]);
      m.scale.set(h.r[0], h.r[1], h.r[2]); m.position.set(...h.c); shadow(m); g.add(m);
    }
    const BD = S.backdrop;
    const skyMat = new THREE.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.DoubleSide,
      uniforms: { uTop: { value: lin(P.skyTop) }, uLow: { value: lin(P.skyLow) }, uH: { value: BD.h }, uLevel: { value: 1.15 } } });
    // open cylinder arc around the hole axis, facing the box (theta measured from +Z)
    const cyl = new THREE.CylinderGeometry(BD.r, BD.r, BD.h, 64, 8, true, -BD.half, BD.half * 2);
    cyl.translate(0, BD.h / 2, 0);
    const sky = new THREE.Mesh(cyl, skyMat); sky.position.set(0, 0, BD.cz); sky.name = "sky"; g.add(sky);
    const face = (c) => { const v = new THREE.Vector3(c[0], 0, c[2]).normalize(); return Math.atan2(-v.x, -v.z); };
    const sun = new THREE.Mesh(new THREE.CircleGeometry(S.sun.r, 48), M.sun);
    sun.position.set(...S.sun.c); sun.rotation.y = face(S.sun.c); g.add(sun);
    for (const [i, c] of S.clouds.entries()) {
      const cg = new THREE.Group();
      const puffs = [[0, 0, 0.55], [0.5, 0.05, 0.42], [-0.48, -0.02, 0.4], [0.2, 0.3, 0.42], [-0.18, 0.24, 0.36]];
      for (const [px, py, pr] of puffs) {
        const m = new THREE.Mesh(new THREE.CircleGeometry(pr, 32), M.cloud); m.position.set(px, py, 0.002 * (i + 1)); cg.add(m);
      }
      const base = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.3), M.cloud); base.position.set(0.01, -0.12, 0.001); cg.add(base);
      cg.scale.setScalar(c.s); cg.position.set(...c.c); cg.rotation.y = face(c.c); g.add(cg);
    }
    const b = boat(); g.add(b);
    g.userData.boat = b;
    return g;
  }

  // ---------------------------------------------------------------- the camera obscura box
  function obscura() {
    const g = new THREE.Group(); g.name = "obscura";
    const { W, H, f, t } = BOX;
    const add = (w, h, d, x, y, z, mat = M.box, parent = g) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
    };
    const zc = (-f - t + t / 2) / 2, dz = f + t + t / 2;           // walls run from the back lip to the front wall's face
    add(W + 2 * t, t, dz, 0, t / 2, zc);                           // floor
    add(W + 2 * t, t, dz, 0, t + H + t / 2, zc);                   // top
    add(t, H, dz, W / 2 + t / 2, t + H / 2, zc);                   // right wall (+x)
    const cut = new THREE.Group(); cut.name = "cutaway"; g.add(cut);
    add(t, H, dz, -W / 2 - t / 2, t + H / 2, zc, M.box, cut);      // left wall (-x): lifts away
    add(W, H, t, 0, t + H / 2, 0);                                 // front wall (the hole is at its centre, z = 0)
    // brass plate + the hole (bright: the lit screen seen through it)
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(spec.hole.plateR, spec.hole.plateR, 0.003, 48), M.brass);
    plate.rotation.x = Math.PI / 2; plate.position.set(HOLE[0], HOLE[1], t / 2 + 0.0015); g.add(plate);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(spec.hole.ringR, 0.0018, 10, 40), M.brass);
    ring.position.set(HOLE[0], HOLE[1], t / 2 + 0.0032); g.add(ring);
    const holeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.5, 40), holeMat);
    hole.position.set(HOLE[0], HOLE[1], t / 2 + 0.0031); g.add(hole);
    const haloMat = new THREE.MeshBasicMaterial({ map: blobTexture(), color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(2 * spec.hole.halo, 2 * spec.hole.halo), haloMat);
    halo.position.set(HOLE[0], HOLE[1], t / 2 + 0.0034); g.add(halo);
    // the screen: the back wall, white, slightly translucent (the image also reads from behind)
    const rt = new THREE.WebGLRenderTarget(IM.rt[0], IM.rt[1], { type: THREE.HalfFloatType, depthBuffer: true, samples: 0 });
    rt.texture.colorSpace = THREE.LinearSRGBColorSpace;
    rt.texture.minFilter = THREE.LinearFilter; rt.texture.magFilter = THREE.LinearFilter; rt.texture.generateMipmaps = false;
    rt.texture.wrapS = rt.texture.wrapT = THREE.ClampToEdgeWrapping;
    const scrMat = new THREE.ShaderMaterial({
      vertexShader: SCREEN_VS, fragmentShader: SCREEN_FS.replace("__TAPS__", String(IM.taps)), side: THREE.DoubleSide,
      uniforms: {
        uImg: { value: rt.texture }, uGain: { value: 1 }, uOn: { value: 0 }, uBack: { value: IM.back },
        uBlur: { value: new THREE.Vector2() }, uPaper: { value: new THREE.Vector3(...IM.paper) },
        uOut: { value: lin(P.screen, IM.outside) }, uHole: { value: new THREE.Vector3(...HOLE) },
      },
    });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(W, H), scrMat);
    screen.position.set(HOLE[0], HOLE[1], -f); screen.name = "screen"; g.add(screen);
    // the virtual camera at the pinhole: its frustum is exactly the screen seen through the hole
    const pin = new THREE.PerspectiveCamera(rays.VFOV_DEG, rays.ASPECT, 0.02, 30);
    pin.position.set(...HOLE); pin.lookAt(HOLE[0], HOLE[1], HOLE[2] + 1); pin.updateMatrixWorld(true);
    g.userData = {
      rt, pin, screen, hole, cut,
      /** update(state) -> sets the hole, cutaway and screen uniforms from the plan state */
      update(st) {
        hole.scale.setScalar(st.d);
        const k = 0.35 + 0.65 * clamp(st.gain / 2.5);
        holeMat.color.setRGB(spec.hole.glow * k, spec.hole.glow * k * 0.93, spec.hole.glow * k * 0.8);
        haloMat.color.setRGB(spec.hole.haloLevel * k, spec.hole.haloLevel * k * 0.9, spec.hole.haloLevel * k * 0.7);
        cut.position.set(-0.1 * st.wall, 0.6 * st.wall, 0); cut.visible = st.wall < 0.999; // lifts straight up and out
        const u = scrMat.uniforms;
        u.uGain.value = st.gain * IM.exposure; u.uOn.value = st.image;
        u.uBlur.value.set(st.blur / 2 / W, st.blur / 2 / H);
      },
    };
    return g;
  }

  // ---------------------------------------------------------------- rays: a core line + a soft glow line + a landing dot
  function rayLines(entries, colors) {
    const g = new THREE.Group(); g.name = "rays";
    const R = spec.rays;
    const items = entries.map((r) => {
      const col = colors[r.from];
      const zero = [[[0, 0, 0], [0, 0, 0.01], [0, 0, 0.02]]];
      const glow = screenLines(stage, zero, { width: R.glowWidth, color: col, level: R.glowLevel, depth: "visible", bias: 0.004, renderOrder: 3, blending: "normal" });
      // the core also draws its hidden stretches (behind the box walls / through the translucent screen) dashed
      const core = screenLines(stage, zero, { width: R.width, color: col, level: 1, depth: "visible", bias: 0.004, renderOrder: 4, blending: "normal",
        hidden: { width: R.hiddenWidth, level: R.hiddenLevel, dash: R.dash, color: col } });
      const dot = new THREE.Mesh(new THREE.SphereGeometry(R.dot, 16, 12), new THREE.MeshBasicMaterial({ color: lin(col, 2.2) }));
      g.add(glow, core, dot);
      return { r, glow, core, dot };
    });
    g.userData.update = (st) => {
      st.rays.forEach((ry, i) => {
        const it = items[i];
        const on = ry.level > 0.001 && ry.progress > 0;
        it.glow.visible = it.core.visible = on;
        it.dot.visible = on && ry.hit && ry.level > 0.02;
        if (!on) return;
        it.glow.userData.setPolys([ry.pts]); it.core.userData.setPolys([ry.pts]);
        it.glow.userData.setProgress(ry.progress); it.core.userData.setProgress(ry.progress);
        it.glow.userData.setLevel(ry.level); it.core.userData.setLevel(ry.level);
        it.dot.position.set(ry.S[0], ry.S[1], ry.S[2] + 0.002);
        it.dot.scale.setScalar(Math.max(0.01, ry.level));
      });
    };
    return g;
  }

  // ---------------------------------------------------------------- render the pinhole view (call before stage.render)
  /** pinholePass(box, hide[]) -> renders the scene from the pinhole into the screen's target with `hide` objects off */
  function pinholePass(box, hide = []) {
    const was = hide.map((o) => o.visible);
    hide.forEach((o) => (o.visible = false));
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(box.userData.rt);
    renderer.clear(true, true, true);
    renderer.render(stage.scene, box.userData.pin);
    renderer.setRenderTarget(prev);
    hide.forEach((o, i) => (o.visible = was[i]));
  }

  // ---------------------------------------------------------------- overlay caption: fixed black plaque, brass edge
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 roll */
  function caption(o = {}) {
    const Q = { ...spec.caption, ...o };
    const Wp = Q.w + 24, Hp = Q.h + 24;
    const fontPx = Math.round(Q.cap / Q.capRatio);
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(0,0,0,0.35)"; x.beginPath(); x.roundRect(ox + 3, oy + 7, pw, ph, 16); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 16); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 4; x.beginPath(); x.roundRect(ox + 6, oy + 6, pw - 12, ph - 12, 11); x.stroke();
      // a small brass pinhole disc on each end, the style's mark
      for (const sx of [ox + 30, ox + pw - 30]) {
        x.fillStyle = Q.edge; x.beginPath(); x.arc(sx, oy + ph / 2, 10, 0, Math.PI * 2); x.fill();
        x.fillStyle = "#fff6d8"; x.beginPath(); x.arc(sx, oy + ph / 2, 3, 0, Math.PI * 2); x.fill();
      }
      x.save(); x.beginPath(); x.rect(ox + 50, oy + 9, pw - 100, ph - 18); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "center";
      x.font = `${Q.weight} ${fontPx}px ${Q.font}`;
      const roll = ph * 0.95, cy = oy + ph / 2 + fontPx * 0.04;
      if (st.e < 1) x.fillText(st.a, ox + pw / 2, cy - st.e * roll);
      if (st.b) x.fillText(st.b, ox + pw / 2, cy + (1 - st.e) * roll);
      x.restore();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.cx - Wp / 2, Q.y - 6);
    mesh.userData.show = (Lb) => {
      const u = Math.round(clamp(Lb.u) * 1000) / 1000;
      const b = u > 0 && Lb.b ? Lb.b : null;
      const e = b ? Math.round(ease.inOutExpo(u) * 1000) / 1000 : 0;
      mesh.userData.set({ a: Lb.a, b, e });
      mesh.userData.opacity(1);
    };
    return mesh;
  }

  // ---------------------------------------------------------------- overlay loupe: the hole drawn to scale (beat 4)
  /** loupe() -> overlay gauge; userData.show(st) — st.d (m), st.loupe (0..1 fade) */
  function loupe(o = {}) {
    const L = { ...spec.loupe, ...o };
    const S = L.size;
    const mesh = screenCanvas(stage, S, S, (x, W, H, st) => {
      const cx = S / 2, cy = S / 2, R = S / 2 - 10;
      x.globalAlpha = st.a;
      x.fillStyle = "rgba(0,0,0,0.45)"; x.beginPath(); x.arc(cx + 4, cy + 8, R, 0, Math.PI * 2); x.fill();
      x.fillStyle = L.brass; x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.fill();
      x.fillStyle = L.plate; x.beginPath(); x.arc(cx, cy, R - 16, 0, Math.PI * 2); x.fill();
      // millimetre ticks round the rim (every mm of radius scale, long every 5)
      x.strokeStyle = L.tick; x.lineWidth = 3;
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * Math.PI * 2, r0 = R - 18, r1 = R - (i % 5 ? 30 : 44);
        x.beginPath(); x.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); x.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); x.stroke();
      }
      // the hole, to scale: light glowing through it
      const r = Math.max(2.5, (st.d * 1000 * L.pxPerMm) / 2);
      const gr = x.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.9);
      gr.addColorStop(0, "rgba(255,244,216,0.55)"); gr.addColorStop(1, "rgba(255,244,216,0)");
      x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, r * 1.9, 0, Math.PI * 2); x.fill();
      x.fillStyle = L.light; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
      x.strokeStyle = L.brass; x.lineWidth = 4; x.beginPath(); x.arc(cx, cy, r + 2, 0, Math.PI * 2); x.stroke();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(L.x, L.y);
    mesh.userData.show = (st) => {
      const a = Math.round(clamp(st.loupe) * 100) / 100;
      if (a <= 0.003) { mesh.userData.opacity(0); return; }
      mesh.userData.set({ d: Math.round(st.d * 1e6) / 1e6, a: 1 });
      mesh.userData.opacity(a);
    };
    return mesh;
  }

  const props = { room, diorama, boat, obscura, rayLines, caption, loupe };
  const helpers = { pinholePass };
  return {
    spec, palette: P, materials: M, lights, post, textStyle, camera: spec.camera, props, helpers, factories: {}, sfx: spec.sfx,
    plan: rays, motion: rays,
  };
}
