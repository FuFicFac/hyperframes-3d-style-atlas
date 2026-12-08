// styles/newtons-cradle/style.js — "Newton's Cradle" (style contract, kit-api §3).
//
// Five mirror-steel balls on twin dark threads (a V from two brass rails) in a walnut-and-brass frame on a pale oak
// desk. The steel only looks like steel because it has something bright to reflect: env() builds a small procedural
// room (window panes with mullions, warm walls, a dark bookcase, a strip window behind the camera, the desk below) and
// bakes it ONCE into a PMREM (synchronous, deterministic). The balls share one MeshPhysicalMaterial whose shader adds
// the art-directed slow-motion pulse: an HDR cyan band at world x = uPulseX that blooms. Nothing animates itself:
// cradle.userData.update(t) asks the plan (swing.js) for every angle, thread and the pulse at t.
import * as THREE from "three";
import { applyStyleSpec } from "../../kit/spec.js";
import { FONTS } from "../../kit/text.js";
import { screenCanvas } from "../../kit/overlay.js";
import { newCanvas, canvas2d } from "../../kit/canvas.js";
import { woodTexture, canvasTexture, blobTexture } from "../../kit/textures.js";
import { RoundedBoxGeometry } from "../../kit/builders.js";
import { clamp, ease } from "../../kit/time.js";
import * as swing from "./swing.js";
import { STYLE_SPEC } from "./spec.js";
export { STYLE_SPEC };

const C3 = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const Y = new THREE.Vector3(0, 1, 0);

export function createStyle(stage, opts = {}) {
  const spec = STYLE_SPEC, P = spec.palette;
  const { materials, lights, post } = applyStyleSpec(stage, spec, opts);
  const textStyle = { font: FONTS[spec.text.font] ?? spec.text.font, weight: spec.text.weight, color: spec.text.color, height: spec.text.height };
  const CR = swing.CRADLE;

  // ---------------------------------------------------------------- environment: a bright room, baked once
  function env() {
    const E = spec.env, room = new THREE.Scene();
    const flat = (color, level, w, h) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: C3(color, level), side: THREE.DoubleSide, toneMapped: false }));
    const { w: RW, h: RH, d: RD, floorY } = E.room;
    const top = floorY + RH;
    const add = (m, pos, rotY = 0, rotX = 0) => { m.position.set(...pos); m.rotation.set(rotX, rotY, 0); room.add(m); return m; };
    add(flat(E.floor.color, E.floor.level, RW, RD), [0, floorY, 0], 0, -Math.PI / 2);
    add(flat(E.ceiling.color, E.ceiling.level, RW, RD), [0, top, 0], 0, Math.PI / 2);
    add(flat(E.wall.color, E.wall.level, RW, RH), [0, floorY + RH / 2, -RD / 2]);
    add(flat(E.wall.color, E.wall.level, RW, RH), [0, floorY + RH / 2, RD / 2], Math.PI);
    add(flat(E.wall.color, E.wall.level * 0.92, RD, RH), [-RW / 2, floorY + RH / 2, 0], Math.PI / 2);
    add(flat(E.wall.color, E.wall.level * 0.9, RD, RH), [RW / 2, floorY + RH / 2, 0], -Math.PI / 2);
    // window on the left wall: panes with dark mullions (the classic reflection in a steel ball)
    const Wd = E.window, x = -RW / 2 + 0.02;
    const [nx, ny] = Wd.panes, pw = Wd.w / nx, ph = Wd.h / ny;
    add(flat(Wd.frame, 1, Wd.w + 0.3, Wd.h + 0.3), [x - 0.005, Wd.y, 0.4], Math.PI / 2);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      add(flat(Wd.color, Wd.level * (1 - 0.06 * j), pw - Wd.mullion, ph - Wd.mullion), [x, Wd.y - Wd.h / 2 + ph * (j + 0.5), 0.4 - Wd.w / 2 + pw * (i + 0.5)], Math.PI / 2);
    }
    const B = E.back;
    add(flat(B.color, B.level, B.w, B.h), [0.6, B.y, RD / 2 - 0.02], Math.PI);
    const S = E.shelf;
    add(flat(S.color, S.level, S.w, S.h), [RW / 2 - 0.02, S.y, -0.6], -Math.PI / 2);
    // book spines on the shelf (seeded by index only)
    for (let k = 0; k < 22; k++) {
      const c = E.books[k % E.books.length], bw = 0.11 + 0.04 * ((k * 7) % 3), row = k < 11 ? 0 : 1;
      const zz = -0.6 - S.w / 2 + 0.2 + (k % 11) * 0.29;
      add(flat(c, 0.55, bw, 0.62 - 0.08 * ((k * 5) % 3)), [RW / 2 - 0.03, S.y - 0.55 + row * 1.0, zz], -Math.PI / 2);
    }
    const Cb = E.cabinet;
    add(flat(Cb.color, Cb.level, Cb.w, Cb.h), [0, Cb.y, -RD / 2 + 0.02]);
    const Su = E.sun;
    const sun = new THREE.Mesh(new THREE.CircleGeometry(Su.r, 32), new THREE.MeshBasicMaterial({ color: C3(Su.color, Su.level), toneMapped: false, side: THREE.DoubleSide }));
    add(sun, Su.pos, Math.PI / 2);
    const Pl = E.plant;
    const leaf = new THREE.Mesh(new THREE.CircleGeometry(Pl.r, 24), new THREE.MeshBasicMaterial({ color: C3(Pl.color, Pl.level), toneMapped: false }));
    add(leaf, Pl.pos);
    const pmrem = new THREE.PMREMGenerator(stage.renderer);
    const rt = pmrem.fromScene(room, E.sigma, 0.1, 50);
    stage.scene.environment = rt.texture;
    stage.scene.environmentIntensity = E.intensity;
    pmrem.dispose();
    return rt;
  }
  env();

  // ---------------------------------------------------------------- the set: oak desk, warm wall with window light
  function room() {
    const R = spec.room, g = new THREE.Group();
    const oakTex = woodTexture({ size: 1024, boards: 4, seed: 152, contrast: 0.38, dark: P.oakDark, mid: P.oakMid, light: P.oakLight, seam: "#9a6e45", repeat: R.desk.repeat });
    const oak = materials.oak.clone(); oak.map = oakTex;
    const desk = new THREE.Mesh(new THREE.PlaneGeometry(R.desk.w, R.desk.d), oak);
    desk.rotation.x = -Math.PI / 2; desk.position.set(0, 0, -0.6); desk.receiveShadow = true;
    g.add(desk);
    // the back wall: warm plaster with two soft sun patches (window panes + mullion shadows), painted once
    const W = 1024, H = Math.round((W * R.wallH) / R.wallW);
    const cv = newCanvas(W, H), x = canvas2d(cv);
    const grd = x.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, "#e6d7c0"); grd.addColorStop(0.55, P.wall); grd.addColorStop(1, "#e2d2ba");
    x.fillStyle = grd; x.fillRect(0, 0, W, H);
    const toPx = (mx, my) => [((mx + R.wallW / 2) / R.wallW) * W, H - (my / R.wallH) * H];
    x.filter = `blur(${Math.round(R.sun.soft * W / R.wallW * 10) / 10}px)`;
    for (const [cx, cy, pw, ph] of R.sun.panes) {
      const [px, py] = toPx(cx, cy + ph), sw = (pw / R.wallW) * W, sh = (ph / R.wallH) * H;
      x.save(); x.translate(px, py); x.transform(1, 0, -R.sun.skew, 1, 0, 0);
      x.fillStyle = "rgba(255,246,222,0.95)"; x.fillRect(0, 0, sw, sh);
      x.fillStyle = "rgba(214,190,156,0.9)";
      const m = (R.sun.mullion / R.wallW) * W;
      x.fillRect(sw / 2 - m / 2, 0, m, sh); x.fillRect(0, sh / 2 - m / 2, sw, m);
      x.restore();
    }
    x.filter = "none";
    const wallTex = canvasTexture(cv);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(R.wallW, R.wallH), new THREE.MeshBasicMaterial({ map: wallTex }));
    wall.position.set(0, R.wallH / 2 - 0.4, R.wallZ);
    g.add(wall);
    return g;
  }

  // ---------------------------------------------------------------- strands: unit cylinders placed between points
  const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
  const strand = (mat, r) => {
    const m = new THREE.Mesh(unitCyl, mat);
    m.castShadow = true;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
    m.userData.set = (p, q) => {
      a.set(p[0], p[1], p[2]); b.set(q[0], q[1], q[2]); d.subVectors(b, a);
      const len = d.length();
      m.visible = len > 1e-5;
      if (!m.visible) return;
      m.position.addVectors(a, b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(Y, d.multiplyScalar(1 / len));
      m.scale.set(r, len, r);
    };
    return m;
  };

  // ---------------------------------------------------------------- the steel (shared material + pulse band)
  const PU = spec.pulse;
  const pulseU = { uPulseX: { value: 0 }, uPulseAmp: { value: 0 }, uPulseW: { value: PU.width }, uPulseCol: { value: C3(PU.color, PU.level) } };
  const steel = materials.steel;
  steel.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, pulseU);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPulseW;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvPulseW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPulseW;\nuniform float uPulseX, uPulseAmp, uPulseW;\nuniform vec3 uPulseCol;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n{ float dq = (vPulseW.x - uPulseX) / uPulseW; totalEmissiveRadiance += uPulseCol * uPulseAmp * exp(-dq * dq); }");
  };
  steel.customProgramCacheKey = () => "nc-steel-pulse";

  // ---------------------------------------------------------------- the cradle
  function cradle(plan) {
    const F = spec.frame, g = new THREE.Group();
    const walnutTex = woodTexture({ size: 1024, boards: 3, seed: 15, contrast: 0.55, dark: P.walnutDark, mid: P.walnut, light: "#9a6442", seam: "#2c170d", repeat: [1, 1] });
    const walnut = materials.walnut.clone(); walnut.map = walnutTex; walnut.envMapIntensity = F.walnutEnv;
    const bw = F.base;
    const base = new THREE.Mesh(new RoundedBoxGeometry(bw.w, bw.h, bw.d, 4, bw.radius), walnut);
    base.position.y = bw.h / 2; base.castShadow = base.receiveShadow = true;
    g.add(base);
    // brass inlay strip along the front edge
    const inlay = new THREE.Mesh(new THREE.BoxGeometry(bw.w - 0.08, 0.008, 0.004), materials.brass);
    inlay.position.set(0, bw.h * 0.55, bw.d / 2 + 0.0005); g.add(inlay);
    const brass = materials.brass;
    const rod = (a, b, r) => { const s = strand(brass, r); s.userData.set(a, b); s.receiveShadow = true; g.add(s); return s; };
    const top = CR.pivotY;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        rod([sx * CR.postX, bw.h, sz * CR.railZ], [sx * CR.postX, top, sz * CR.railZ], F.post.r);
        const fin = new THREE.Mesh(new THREE.SphereGeometry(F.finial, 24, 16), brass);
        fin.position.set(sx * CR.postX, top, sz * CR.railZ); fin.castShadow = true; g.add(fin);
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.012, 24), brass);
        foot.position.set(sx * CR.postX, bw.h + 0.006, sz * CR.railZ); g.add(foot);
      }
      // the end crossbar at the spool height carries the spool
      rod([sx * CR.postX, CR.spool.y, -CR.railZ], [sx * CR.postX, CR.spool.y, CR.railZ], F.post.r * 0.8);
    }
    for (const sz of [-1, 1]) rod([-CR.postX, top, sz * CR.railZ], [CR.postX, top, sz * CR.railZ], F.rail.r);
    // spools (rotate as thread winds)
    const spools = [-1, 1].map((sx) => {
      const sp = new THREE.Group();
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(CR.spool.r * 0.75, CR.spool.r * 0.75, 0.032, 24), brass);
      const fl = new THREE.CylinderGeometry(CR.spool.r * 1.25, CR.spool.r * 1.25, 0.004, 32);
      const f1 = new THREE.Mesh(fl, brass), f2 = new THREE.Mesh(fl, brass);
      f1.position.y = 0.017; f2.position.y = -0.017;
      const wound = new THREE.Mesh(new THREE.CylinderGeometry(CR.spool.r * 0.95, CR.spool.r * 0.95, 0.026, 24), materials.pull);
      const mark = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.036, CR.spool.r * 2.4), brass);
      sp.add(drum, f1, f2, wound, mark);
      sp.rotation.x = Math.PI / 2; // axis along z
      const holder = new THREE.Group(); holder.add(sp);
      holder.position.set(sx * CR.postX, CR.spool.y, 0);
      g.add(holder);
      return sp;
    });
    // balls
    const balls = [], threads = [], eyes = [];
    const ballGeo = new THREE.SphereGeometry(CR.R, spec.ball.segments, Math.round(spec.ball.segments * 0.75));
    const eyeGeo = new THREE.TorusGeometry(0.006, 0.0018, 8, 20);
    for (let i = 0; i < CR.N; i++) {
      const b = new THREE.Mesh(ballGeo, steel);
      b.castShadow = true; b.receiveShadow = false;
      const eye = new THREE.Mesh(eyeGeo, brass);
      eye.position.y = CR.R + 0.003; b.add(eye);
      g.add(b); balls.push(b); eyes.push(eye);
      for (const sz of [-1, 1]) { const s = strand(materials.thread, F.thread.r); g.add(s); threads.push({ s, i, sz }); }
    }
    const pulls = plan.cfg.lines.map(() => { const s = strand(materials.pull, F.pull.r); g.add(s); return s; });
    // the pulse halo (additive glow riding the band; bloom does the rest)
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: blobTexture({ size: 128 }), color: C3(PU.color, 1.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    halo.scale.set(PU.haloSize, PU.haloSize, 1); halo.renderOrder = 5; halo.visible = false;
    g.add(halo);

    g.userData.update = (t) => {
      const st = plan.ballsAt(t);
      st.forEach((b, i) => { balls[i].position.set(...b.c); balls[i].rotation.set(0, 0, b.th); });
      for (const T of threads) {
        const e = st[T.i].eye;
        T.s.userData.set([swing.pivotX(T.i), CR.pivotY, T.sz * CR.railZ], [e[0], e[1] + 0.006, e[2]]);
      }
      const ls = plan.linesAt(t);
      const wound = [0, 0];
      ls.forEach((L, k) => {
        if (L.visible) pulls[k].userData.set(L.from, L.to); else pulls[k].visible = false;
        wound[L.side > 0 ? 1 : 0] += L.visible ? L.len : 0;
      });
      spools[0].rotation.y = wound[0] / (CR.spool.r * 0.95);
      spools[1].rotation.y = -wound[1] / (CR.spool.r * 0.95);
      const p = plan.pulseAt(t);
      pulseU.uPulseX.value = p.x; pulseU.uPulseAmp.value = p.amp;
      halo.visible = p.amp > 0.002;
      halo.position.set(p.x, CR.pivotY - CR.L, CR.R * 1.05);
      halo.material.opacity = PU.halo * p.amp;
      return st;
    };
    g.userData.balls = balls;
    return g;
  }

  // ---------------------------------------------------------------- overlay caption: fixed plate, one line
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
    const mesh = screenCanvas(stage, Wp, Hp, (x, W, H, st) => {
      if (!st.a) return;
      const ox = 6, oy = 6, pw = Q.w, ph = Q.h;
      x.fillStyle = "rgba(30,16,8,0.28)"; x.beginPath(); x.roundRect(ox + 4, oy + 8, pw, ph, 22); x.fill();
      x.fillStyle = Q.plate; x.beginPath(); x.roundRect(ox, oy, pw, ph, 22); x.fill();
      x.strokeStyle = Q.edge; x.lineWidth = 4; x.beginPath(); x.roundRect(ox + 2, oy + 2, pw - 4, ph - 4, 20); x.stroke();
      // accent: five little steel balls touching, left of the text
      for (let k = 0; k < 5; k++) {
        const cx = ox + 30 + k * 13, cy = oy + ph / 2;
        const gr = x.createRadialGradient(cx - 2, cy - 2, 0.5, cx, cy, 6.5);
        gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.6, Q.dot); gr.addColorStop(1, "#8b939c");
        x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, 6.5, 0, Math.PI * 2); x.fill();
      }
      const tx = ox + pw / 2 + 40;
      x.save(); x.beginPath(); x.rect(ox + 100, oy + 6, pw - 112, ph - 12); x.clip();
      x.fillStyle = Q.ink; x.textBaseline = "middle"; x.textAlign = "center";
      const roll = ph * 0.9;
      const line = (s, size, dy) => { x.font = `${Q.weight} ${size}px ${Q.font}`; x.fillText(s, tx, oy + ph / 2 + size * 0.04 + dy); };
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

  const props = { room, cradle, caption };
  return {
    spec, palette: P, materials, lights, post, textStyle, camera: spec.camera, props, factories: {}, sfx: spec.sfx,
    plan: swing, motion: swing,
  };
}
