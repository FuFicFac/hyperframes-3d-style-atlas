// styles/claw-machine/style.js — "Claw Machine" (style contract, kit-api §3).
//
// A candy arcade cabinet built from primitives: striped back wall, polka-dot side walls, a glowing ceiling, a chrome
// gantry, a hot-pink front frame studded with chasing marquee bulbs (one InstancedMesh, colours set from t), faint glass
// streaks, an acrylic chute with a yellow landing tray, an instanced pastel prize pile (two-tone capsules, balls, rounded
// cubes, puffy stars), a three-prong chrome claw on a cable, a gold capsule with a hinged lid and a prize star inside,
// and a burst of stars. Nothing animates itself: every prop's userData.update(t) reads the plan (grab.js) at t.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { canvasTexture } from "../../kit/textures.js";
import { clamp, ease } from "../../kit/time.js";
import * as grab from "./grab.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const { CAB, CHUTE, CLAW, CAPSULE, PRIZE } = grab;

function starShape(rO, rI, n = 5) {
  const s = new THREE.Shape();
  for (let i = 0; i <= 2 * n; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / n, r = i % 2 ? rI : rO;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  return s;
}
function puffyStar(rO, depth) {
  const g = new THREE.ExtrudeGeometry(starShape(rO, rO * 0.5), {
    depth, bevelEnabled: true, bevelThickness: depth * 0.7, bevelSize: rO * 0.16, bevelSegments: 3, curveSegments: 4,
  });
  g.translate(0, 0, -depth / 2);
  g.computeVertexNormals();
  return g;
}

export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const P = spec.palette, CB = spec.cabinet;

  const shade = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };

  // ---------------------------------------------------------------- the claw's planned soft shadow
  // A soft disc projected along the key light's direction from the claw, darkening whatever pile surface is on top
  // (in-shader, world space): it reads on a bumpy pile where a flat decal would be buried. Uniforms set from t.
  const SD = spec.clawShadow;
  const shadowU = { uClawSh: { value: new THREE.Vector3(0, 0, 0) }, uClawShR: { value: SD.w / 2 }, uClawShCol: { value: new THREE.Color(SD.color) } };
  function withClawShadow(mat) {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, shadowU);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vClawW;")
        .replace("#include <project_vertex>", `#include <project_vertex>
  vec4 clawW = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    clawW = instanceMatrix * clawW;
  #endif
  vClawW = (modelMatrix * clawW).xyz;`);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vClawW;\nuniform vec3 uClawSh;\nuniform float uClawShR;\nuniform vec3 uClawShCol;")
        .replace("#include <dithering_fragment>", `#include <dithering_fragment>
  float clawD = length(vClawW.xz - uClawSh.xy);
  float clawS = uClawSh.z * (1.0 - smoothstep(uClawShR * 0.3, uClawShR, clawD));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * uClawShCol, clawS);`);
    };
    mat.customProgramCacheKey = () => "clawShadow1";
    return mat;
  }

  // ---------------------------------------------------------------- the cabinet
  function cabinet() {
    const g = new THREE.Group();
    const W = CAB.x1 - CAB.x0, D = CAB.z1 - CAB.z0, H = CAB.h;
    // back wall: wide vertical candy stripes (≥ 6 px on screen in the wide) with a scalloped band of dots
    const bc = newCanvas(1024, 512), bx = canvas2d(bc);
    const n = CB.stripes;
    for (let i = 0; i < n; i++) { bx.fillStyle = i % 2 ? CB.stripeB : CB.stripeA; bx.fillRect((i * 1024) / n, 0, 1024 / n + 1, 512); }
    bx.fillStyle = "rgba(255,255,255,0.55)";
    for (let i = 0; i < 24; i++) { bx.beginPath(); bx.arc(21 + i * 42.6, 70, 11, 0, 7); bx.fill(); }
    const back = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: canvasTexture(bc), roughness: 0.75 }));
    back.position.set(0, H / 2, CAB.z0); back.receiveShadow = true; g.add(back);
    // side walls: mint with polka dots
    const sc = newCanvas(512, 512), sx = canvas2d(sc);
    sx.fillStyle = CB.side; sx.fillRect(0, 0, 512, 512); sx.fillStyle = CB.sideDot;
    for (let r = 0; r < CB.dots; r++) for (let c = 0; c < CB.dots; c++) { sx.beginPath(); sx.arc((c + (r % 2) * 0.5 + 0.25) * (512 / CB.dots), (r + 0.5) * (512 / CB.dots), 15, 0, 7); sx.fill(); }
    const sideMat = new THREE.MeshStandardMaterial({ map: canvasTexture(sc), roughness: 0.7 });
    for (const sgn of [-1, 1]) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(D, H), sideMat);
      s.rotation.y = -sgn * Math.PI / 2; s.position.set(sgn * CAB.x1, H / 2, 0); s.receiveShadow = true; g.add(s);
    }
    // deck + ceiling
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(W, D + 0.1), new THREE.MeshStandardMaterial({ color: CB.deck, roughness: 0.8 }));
    deck.rotation.x = -Math.PI / 2; deck.position.set(0, 0, 0.05); deck.receiveShadow = true; g.add(deck);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), materials.ceiling);
    ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, 0); g.add(ceil);
    // gantry side rails
    for (const sgn of [-1, 1]) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, D, 16), materials.chrome);
      r.rotation.x = Math.PI / 2; r.position.set(sgn * (CAB.x1 - 0.03), CLAW.carriageY + 0.06, 0); g.add(r);
    }
    // the chute: acrylic walls + yellow landing tray + white edge trims
    const ac = new THREE.MeshStandardMaterial({ color: CB.acrylic.color, transparent: true, opacity: CB.acrylic.alpha, roughness: 0.1, depthWrite: false, side: THREE.DoubleSide });
    const cw = CHUTE.x1 - CHUTE.x0, cd = CHUTE.z1 - CHUTE.z0, wh = CHUTE.wallH;
    const wallA = new THREE.Mesh(new THREE.PlaneGeometry(cd, wh), ac);
    wallA.rotation.y = Math.PI / 2; wallA.position.set(CHUTE.x1, wh / 2, (CHUTE.z0 + CHUTE.z1) / 2); g.add(wallA);
    const wallB = new THREE.Mesh(new THREE.PlaneGeometry(cw, wh), ac);
    wallB.position.set((CHUTE.x0 + CHUTE.x1) / 2, wh / 2, CHUTE.z0); g.add(wallB);
    const trim = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.3 });
    const tA = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, cd), trim); tA.position.set(CHUTE.x1, wh, (CHUTE.z0 + CHUTE.z1) / 2); g.add(tA);
    const tB = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.022, 0.022), trim); tB.position.set((CHUTE.x0 + CHUTE.x1) / 2, wh, CHUTE.z0); g.add(tB);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.024, wh, 0.024), trim); post.position.set(CHUTE.x1, wh / 2, CHUTE.z0); g.add(post);
    const tray = shade(new THREE.Mesh(new RoundedBoxGeometry(cw - 0.02, CHUTE.binY, cd - 0.02, 3, 0.02), materials.bin));
    tray.position.set((CHUTE.x0 + CHUTE.x1) / 2, CHUTE.binY / 2, (CHUTE.z0 + CHUTE.z1) / 2); g.add(tray);
    // a starburst decal on the tray ("WIN" without words)
    const dc = newCanvas(256, 256), dx = canvas2d(dc);
    dx.fillStyle = "#ff4f9a"; dx.beginPath();
    for (let i = 0; i <= 24; i++) { const a = (i * Math.PI) / 12, r = i % 2 ? 70 : 122; i ? dx.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r) : dx.moveTo(128 + r, 128); }
    dx.fill(); dx.fillStyle = "#fff2a8"; dx.beginPath(); dx.arc(128, 128, 52, 0, 7); dx.fill();
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(cw * 0.78, cw * 0.78), new THREE.MeshStandardMaterial({ map: canvasTexture(dc), transparent: true, roughness: 0.6 }));
    decal.rotation.x = -Math.PI / 2; decal.position.set((CHUTE.x0 + CHUTE.x1) / 2, CHUTE.binY + 0.002, (CHUTE.z0 + CHUTE.z1) / 2); decal.receiveShadow = true; g.add(decal);

    // front frame (around the glass opening), header and foot panels
    const fw = CB.frameW, fd = CB.frameD, z = CAB.glassZ + fd / 2;
    const bar = (w, h, x, y, mat = materials.frame) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, fd, 3, 0.025), mat); m.position.set(x, y, z); g.add(m); return m; };
    bar(fw, H + 2 * fw + CB.headerH + CB.footH, CAB.x0 - fw / 2, (H - CB.footH + CB.headerH) / 2);
    bar(fw, H + 2 * fw + CB.headerH + CB.footH, CAB.x1 + fw / 2, (H - CB.footH + CB.headerH) / 2);
    bar(W, fw, 0, H + fw / 2);
    bar(W, fw, 0, -fw / 2);
    bar(W + 2 * fw, CB.headerH, 0, H + fw + CB.headerH / 2, materials.frameDark);
    bar(W + 2 * fw, CB.footH, 0, -fw - CB.footH / 2, materials.frameDark);
    // marquee bulbs along the frame's centre lines (one InstancedMesh; chase colours set from t)
    const pts = [];
    const ring = (x0, y0, x1, y1) => {
      const per = [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
      for (const [ax, ay, bx2, by] of per) {
        const len = Math.hypot(bx2 - ax, by - ay), m = Math.max(1, Math.round(len / CB.bulbStep));
        for (let i = 0; i < m; i++) pts.push([ax + ((bx2 - ax) * i) / m, ay + ((by - ay) * i) / m]);
      }
    };
    ring(CAB.x0 - fw / 2, -fw / 2, CAB.x1 + fw / 2, H + fw / 2);
    const bulbGeo = new THREE.SphereGeometry(CB.bulbR, 14, 10);
    const bulbMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, pts.length);
    const M = new THREE.Matrix4();
    pts.forEach(([x, y], i) => { M.makeTranslation(x, y, CAB.glassZ + fd + 0.006); bulbs.setMatrixAt(i, M); });
    // sockets behind each bulb
    const sock = new THREE.InstancedMesh(new THREE.CylinderGeometry(CB.bulbR * 1.35, CB.bulbR * 1.35, 0.012, 16), materials.chrome, pts.length);
    pts.forEach(([x, y], i) => { M.makeRotationX(Math.PI / 2).setPosition(x, y, CAB.glassZ + fd + 0.002); sock.setMatrixAt(i, M); });
    g.add(sock);
    const cols = CB.bulbs.map((c) => new THREE.Color(c));
    const tmp = new THREE.Color();
    for (let i = 0; i < pts.length; i++) bulbs.setColorAt(i, cols[0]);
    g.add(bulbs);
    // glass: a few faint soft diagonal streaks kept to the corners (never over the pile's middle)
    const gc = newCanvas(1024, 640), gx = canvas2d(gc);
    gx.clearRect(0, 0, 1024, 640);
    const streak = (cx, w) => {
      const gr = gx.createLinearGradient(cx - w, 0, cx + w, 0);
      gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.5, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
      gx.save(); gx.translate(0, 0); gx.transform(1, 0, -0.45, 1, 0, 0); gx.fillStyle = gr; gx.fillRect(cx - w, 0, 2 * w, 640); gx.restore();
    };
    streak(330, 40); streak(420, 16); streak(1290, 50);
    const glassMat = new THREE.MeshBasicMaterial({ map: canvasTexture(gc), transparent: true, opacity: CB.glass.alpha, depthWrite: false, toneMapped: true });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(W, H), glassMat);
    glass.position.set(0, H / 2, CAB.glassZ); glass.renderOrder = 5; g.add(glass);

    g.userData.update = (t) => {
      // chase: three bulbs lit in every four, stepping round the frame
      const ph = t * CB.chase;
      for (let i = 0; i < pts.length; i++) {
        const u = ((i / 4 - ph) % 1 + 1) % 1;
        const lit = Math.pow(0.5 + 0.5 * Math.cos(u * Math.PI * 2), 3);
        const k = CB.bulbLow + (CB.bulbHigh - CB.bulbLow) * lit;
        tmp.copy(cols[Math.floor(((i / 4 - ph) % 3 + 3) % 3)]).multiplyScalar(k);
        bulbs.setColorAt(i, tmp);
      }
      bulbs.instanceColor.needsUpdate = true;
    };
    g.userData.glass = glass;
    return g;
  }

  // ---------------------------------------------------------------- the prize pile (instanced)
  function pile(plan) {
    const g = new THREE.Group();
    const items = plan.pile.items;
    const cols = P.prizes.map((c) => new THREE.Color(c));
    const mk = (geo, mat, list) => {
      const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
      m.castShadow = true; m.receiveShadow = true;
      const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
      list.forEach((it, i) => {
        e.set(it.rot[0], it.rot[1], it.rot[2]); q.setFromEuler(e); s.setScalar(it.s); p.set(...it.p);
        M.compose(p, q, s); m.setMatrixAt(i, M);
        if (mat.userData.colored) m.setColorAt(i, cols[it.c]);
      });
      m.count = list.length;
      g.add(m);
      return m;
    };
    const colored = (o = {}) => { const m = withClawShadow(new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: spec.pile.roughness, clearcoat: spec.pile.clearcoat, clearcoatRoughness: 0.2, ...o })); m.userData.colored = true; return m; };
    const white = withClawShadow(new THREE.MeshPhysicalMaterial({ color: spec.pile.white, roughness: 0.3, clearcoat: 0.6 }));
    const byType = (ty) => items.filter((it) => it.type === ty);
    const caps = byType("capsule");
    const rc = PRIZE.capsule;
    mk(new THREE.SphereGeometry(rc, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), colored(), caps);
    mk(new THREE.SphereGeometry(rc, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), white, caps);
    mk(new THREE.SphereGeometry(PRIZE.sphere, 28, 18), colored({ roughness: 0.6, clearcoat: 0.1 }), byType("sphere"));
    mk(new RoundedBoxGeometry(PRIZE.cube, PRIZE.cube, PRIZE.cube, 4, 0.03), colored({ roughness: 0.55, clearcoat: 0.2 }), byType("cube"));
    mk(puffyStar(PRIZE.star, 0.03), colored({ roughness: 0.6, clearcoat: 0.1 }), byType("star"));
    return g;
  }

  // ---------------------------------------------------------------- gantry + claw
  function claw(plan) {
    const g = new THREE.Group();
    const D = CAB.z1 - CAB.z0;
    const bridge = new THREE.Mesh(new RoundedBoxGeometry(CAB.x1 - CAB.x0 - 0.02, 0.05, 0.075, 2, 0.015), materials.chromeDark);
    bridge.position.y = CLAW.carriageY + 0.06; g.add(bridge);
    const carriage = new THREE.Group(); g.add(carriage);
    const cbox = new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.08, 0.15, 3, 0.02), materials.hubCap);
    cbox.position.y = CLAW.carriageY + 0.03; carriage.add(cbox);
    const pivot = new THREE.Group(); pivot.rotation.order = "ZXY"; g.add(pivot);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 1, 8), materials.cable);
    cable.geometry.translate(0, -0.5, 0); cable.castShadow = true; pivot.add(cable);
    const hub = new THREE.Group(); pivot.add(hub);
    const body = shade(new THREE.Mesh(new THREE.CylinderGeometry(CLAW.hubR * 0.85, CLAW.hubR, CLAW.hubH, 32), materials.chrome));
    hub.add(body);
    const cap = shade(new THREE.Mesh(new THREE.SphereGeometry(CLAW.hubR * 0.86, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), materials.hubCap));
    cap.position.y = CLAW.hubH / 2 - 0.002; cap.scale.y = 0.55; hub.add(cap);
    const collar = shade(new THREE.Mesh(new THREE.TorusGeometry(CLAW.hubR * 0.92, 0.012, 10, 36), materials.hubCap));
    collar.rotation.x = Math.PI / 2; collar.position.y = -CLAW.hubH / 2 + 0.01; hub.add(collar);
    const curve = new THREE.CatmullRomCurve3(CLAW.prong.map(([x, y]) => new THREE.Vector3(x, y, 0)));
    const prongGeo = new THREE.TubeGeometry(curve, 40, CLAW.prongR, 10, false);
    const tipGeo = new THREE.SphereGeometry(CLAW.prongR * 1.25, 14, 10);
    const knuckleGeo = new THREE.SphereGeometry(CLAW.prongR * 1.7, 16, 12);
    const prongs = [];
    for (let k = 0; k < 3; k++) {
      const arm = new THREE.Group(); arm.rotation.y = (k * 2 * Math.PI) / 3; hub.add(arm);
      const pv = new THREE.Group(); pv.position.set(CLAW.pivotR, CLAW.pivotY, 0); arm.add(pv);
      pv.add(shade(new THREE.Mesh(prongGeo, materials.chrome)));
      const tip = shade(new THREE.Mesh(tipGeo, materials.chrome)); tip.position.set(...CLAW.prong[CLAW.prong.length - 1], 0); pv.add(tip);
      const kn = shade(new THREE.Mesh(knuckleGeo, materials.hubCap)); pv.add(kn);
      prongs.push(pv);
    }
    g.userData.update = (t) => {
      const h = plan.hubWorld(t);
      bridge.position.z = h.gz;
      carriage.position.set(h.gx, 0, h.gz);
      pivot.position.set(h.gx, CLAW.carriageY, h.gz);
      pivot.rotation.set(h.az, 0, h.ax);
      cable.scale.set(1, h.L, 1);
      hub.position.y = -(h.L + CLAW.hubTop);
      const a = plan.prongAt(t);
      for (const pv of prongs) pv.rotation.z = a;
      // fades as the claw nears the pile (it would sit under the prongs) and over the chute (no pile there)
      const op = SD.opacity * plan.shadowAt(t) * clamp((h.p[1] - SD.fadeY0) / (SD.fadeY1 - SD.fadeY0)) * clamp((h.p[0] - CHUTE.x1 - 0.04) / 0.16);
      shadowU.uClawSh.value.set(h.p[0] + SD.offset[0], h.p[2] + SD.offset[1], Math.round(op * 1000) / 1000);
      return h;
    };
    return g;
  }

  // ---------------------------------------------------------------- gold capsule, prize star, burst
  function goldCapsule(plan) {
    const g = new THREE.Group(); g.rotation.order = "ZXY";
    const r = CAPSULE.r;
    const creamMat = materials.cream.clone(); creamMat.side = THREE.DoubleSide;
    const bottom = shade(new THREE.Mesh(new THREE.SphereGeometry(r, 40, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), creamMat));
    g.add(bottom);
    // inside of the bottom shell (seen once the lid opens)
    const inner = new THREE.Mesh(new THREE.CircleGeometry(r * 0.97, 40), new THREE.MeshStandardMaterial({ color: "#ffe9b0", roughness: 0.6 }));
    inner.rotation.x = -Math.PI / 2; inner.position.y = 0.001; g.add(inner);
    const band = shade(new THREE.Mesh(new THREE.TorusGeometry(r * 1.0, 0.009, 10, 48), materials.hubCap));
    band.rotation.x = Math.PI / 2; g.add(band);
    const hinge = new THREE.Group(); hinge.position.set(0, 0, -r); g.add(hinge);
    const lidMat = materials.gold.clone(); lidMat.side = THREE.DoubleSide;
    const lid = shade(new THREE.Mesh(new THREE.SphereGeometry(r * 1.005, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), lidMat));
    lid.position.set(0, 0, r); hinge.add(lid);
    const prize = shade(new THREE.Mesh(puffyStar(0.095, 0.035), materials.prizeStar));
    const BS = spec.burst;
    const bcols = BS.colors.map((c) => new THREE.Color(c).multiplyScalar(1 + BS.emissive));
    const N = plan.burstAt(100).length;
    const burst = new THREE.InstancedMesh(puffyStar(0.05, 0.016), new THREE.MeshBasicMaterial({ color: "#ffffff" }), N);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < N; i++) { burst.setColorAt(i, bcols[0]); burst.setMatrixAt(i, zero); }
    burst.frustumCulled = false;
    const root = new THREE.Group(); root.add(g, prize, burst);
    root.userData.update = (t) => {
      const c = plan.capsuleAt(t);
      g.position.set(...c.p);
      g.rotation.set(c.rx, c.ry, c.rz);
      hinge.rotation.x = -1.85 * c.lid;
      const pz = plan.prizeAt(t);
      prize.visible = pz.on > 0;
      prize.position.set(...pz.p); prize.rotation.set(0, 0.45 * Math.sin(pz.spin), 0.25 * Math.sin(0.6 * pz.spin)); prize.scale.setScalar(Math.max(1e-3, pz.s));
      const B = plan.burstAt(t);
      for (let i = 0; i < N; i++) {
        const b = B[i];
        if (!b || b.s <= 0.001) { burst.setMatrixAt(i, zero); continue; }
        e.set(0, 0, b.spin); q.setFromEuler(e); sv.setScalar(b.s); pv.set(...b.p);
        M.compose(pv, q, sv); burst.setMatrixAt(i, M); burst.setColorAt(i, bcols[b.c]);
      }
      burst.instanceMatrix.needsUpdate = true; burst.instanceColor.needsUpdate = true;
      return c;
    };
    return root;
  }

  // ---------------------------------------------------------------- overlay caption: fixed plate, one line, rolling
  /** caption() -> overlay plate; userData.show({ a, b, u }) — a = current label, b = next label, u = 0..1 roll */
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
      x.fillStyle = "rgba(80,0,40,0.35)"; x.beginPath(); x.roundRect(ox + 5, oy + 9, pw, ph, 30); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 30); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 5; x.beginPath(); x.roundRect(ox + 2.5, oy + 2.5, pw - 5, ph - 5, 28); x.stroke();
      // marquee dots along the plate's inner rim (static), a star badge on the left
      x.fillStyle = Q.bulbs;
      for (let i = 0; i < 26; i++) { const px = ox + 36 + (i * (pw - 72)) / 25; x.beginPath(); x.arc(px, oy + 13, 3.2, 0, 7); x.fill(); x.beginPath(); x.arc(px, oy + ph - 13, 3.2, 0, 7); x.fill(); }
      x.beginPath();
      for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? 11 : 25; const px = ox + 52 + Math.cos(a) * rr, py = oy + ph / 2 + Math.sin(a) * rr; i ? x.lineTo(px, py) : x.moveTo(px, py); }
      x.fill();
      const tx = ox + 96;
      x.save(); x.beginPath(); x.rect(tx - 8, oy + 22, pw - (tx - ox) - 10, ph - 44); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "left";
      const roll = ph * 0.62;
      const line = (s, size, dy) => { x.font = `${Q.weight} ${size}px ${Q.font}`; x.fillText(s, tx, oy + ph / 2 + size * 0.05 + dy); };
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

  // ---------------------------------------------------------------- overlay inset: top-down map + cross-hair (no text)
  function inset(plan, o = {}) {
    const Q = { ...spec.inset, ...o };
    const Wp = Q.w + 20, Hp = Q.h + 20;
    const ox = 6, oy = 6, pad = 18;
    const mapX = (x) => ox + pad + ((x - CAB.x0) / (CAB.x1 - CAB.x0)) * (Q.w - 2 * pad);
    const mapZ = (z) => oy + pad + ((z - CAB.z0) / (CAB.z1 - CAB.z0)) * (Q.h - 2 * pad);
    const items = plan.pile.items.filter((it) => it.p[1] > 0.12);
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      x.fillStyle = "rgba(80,0,40,0.3)"; x.beginPath(); x.roundRect(ox + 4, oy + 7, Q.w, Q.h, 22); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, Q.w, Q.h, 22); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 6; x.beginPath(); x.roundRect(ox + 3, oy + 3, Q.w - 6, Q.h - 6, 20); x.stroke();
      x.fillStyle = Q.deck; x.fillRect(mapX(CAB.x0), mapZ(CAB.z0), mapX(CAB.x1) - mapX(CAB.x0), mapZ(CAB.z1) - mapZ(CAB.z0));
      for (const it of items) { x.fillStyle = P.prizes[it.c]; x.beginPath(); x.arc(mapX(it.p[0]), mapZ(it.p[2]), 7, 0, 7); x.fill(); }
      x.fillStyle = Q.chute; x.fillRect(mapX(CHUTE.x0), mapZ(CHUTE.z0), mapX(CHUTE.x1) - mapX(CHUTE.x0), mapZ(CHUTE.z1) - mapZ(CHUTE.z0));
      x.strokeStyle = "#ff4f9a"; x.lineWidth = 3; x.strokeRect(mapX(CHUTE.x0) + 2, mapZ(CHUTE.z0), mapX(CHUTE.x1) - mapX(CHUTE.x0) - 2, mapZ(CHUTE.z1) - mapZ(CHUTE.z0) - 2);
      const G = plan.gold.p;
      x.fillStyle = Q.gold; x.strokeStyle = "#ffffff"; x.lineWidth = 3; x.beginPath(); x.arc(mapX(G[0]), mapZ(G[2]), 12, 0, 7); x.fill(); x.stroke();
      // cross-hair at the claw
      const cx = st.x, cz = st.z;
      x.strokeStyle = Q.cross; x.lineWidth = 4;
      x.beginPath(); x.moveTo(cx, mapZ(CAB.z0)); x.lineTo(cx, mapZ(CAB.z1)); x.moveTo(mapX(CAB.x0), cz); x.lineTo(mapX(CAB.x1), cz); x.stroke();
      x.lineWidth = 5; x.beginPath(); x.arc(cx, cz, 20, 0, 7); x.stroke();
    }, { upload: true, willReadFrequently: true });
    mesh.userData.place(Q.x, Q.y);
    mesh.userData.update = (t) => {
      const s = plan.insetAt(t);
      if (s.on <= 0.001) { mesh.userData.opacity(0); return; }
      mesh.userData.set({ x: Math.round(mapX(s.x) * 2) / 2, z: Math.round(mapZ(s.z) * 2) / 2 });
      mesh.userData.opacity(Math.round(s.on * 1000) / 1000);
    };
    return mesh;
  }

  /** clawMachine(plan) -> group with update(t) driving the whole cabinet from the plan */
  function clawMachine(plan) {
    const g = new THREE.Group();
    const cab = cabinet(), pl = pile(plan), cl = claw(plan), gold = goldCapsule(plan);
    g.add(cab, pl, cl, gold);
    g.userData.update = (t) => { cab.userData.update(t); cl.userData.update(t); gold.userData.update(t); };
    g.userData.parts = { cab, pile: pl, claw: cl, gold };
    return g;
  }

  const props = { cabinet, pile, claw, goldCapsule, clawMachine, caption, inset };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: grab, motion: grab,
  };
}
