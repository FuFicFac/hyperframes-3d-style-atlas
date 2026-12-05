// Gemini 4 Carbon (High) — Independent Clean-Room 3D Cinema & PBR Micro-Surface Engine
// Built from first principles solely from the 10 short style descriptions.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.181.2/+esm';
import { EffectComposer } from 'https://cdn.jsdelivr.net/npm/three@0.181.2/examples/jsm/postprocessing/EffectComposer.js/+esm';
import { RenderPass } from 'https://cdn.jsdelivr.net/npm/three@0.181.2/examples/jsm/postprocessing/RenderPass.js/+esm';
import { UnrealBloomPass } from 'https://cdn.jsdelivr.net/npm/three@0.181.2/examples/jsm/postprocessing/UnrealBloomPass.js/+esm';
import { OutputPass } from 'https://cdn.jsdelivr.net/npm/three@0.181.2/examples/jsm/postprocessing/OutputPass.js/+esm';

export { THREE };

/** Deterministic SplitMix32 PRNG */
export function createPrng(seed = 20261124) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x9e3779b9) >>> 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
    return ((z ^ (z >>> 16)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const remap = (a, b, v) => (b === a ? 0 : clamp((v - a) / (b - a)));
export const smooth = (a, b, v) => {
  const x = remap(a, b, v);
  return x * x * (3 - 2 * x);
};
export const quintic = (a, b, v) => {
  const x = remap(a, b, v);
  return x * x * x * (x * (x * 6 - 15) + 10);
};
export const springOut = (x, overshoot = 1.55) => {
  const u = clamp(x) - 1;
  return 1 + (overshoot + 1) * u * u * u + overshoot * u * u;
};

/** Smooth camera rig evaluator with subtle handheld/breathing option */
export function sampleCamera(shots, t) {
  if (!shots.length) return { eye: [0, 4, 11], look: [0, 1, 0], fov: 32 };
  if (t <= shots[0].t) return { eye: [...shots[0].eye], look: [...shots[0].look], fov: shots[0].fov ?? 32 };
  const end = shots[shots.length - 1];
  if (t >= end.t) return { eye: [...end.eye], look: [...end.look], fov: end.fov ?? 32 };
  for (let i = 0; i < shots.length - 1; i++) {
    const s0 = shots[i];
    const s1 = shots[i + 1];
    if (t >= s0.t && t <= s1.t) {
      const u = quintic(s0.t, s1.t, t);
      return {
        eye: [mix(s0.eye[0], s1.eye[0], u), mix(s0.eye[1], s1.eye[1], u), mix(s0.eye[2], s1.eye[2], u)],
        look: [mix(s0.look[0], s1.look[0], u), mix(s0.look[1], s1.look[1], u), mix(s0.look[2], s1.look[2], u)],
        fov: mix(s0.fov ?? 32, s1.fov ?? 32, u),
      };
    }
  }
  return { eye: [...end.eye], look: [...end.look], fov: end.fov ?? 32 };
}

/** Procedural 2D Canvas Texture Builder */
export function paintTexture(w, h, painter, { repeat = [1, 1], srgb = true, clampEdge = false } = {}) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  painter(ctx, w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = 8;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Convert a grayscale height canvas into a true tangent-space Sobel NormalMap */
export function paintNormalMap(w, h, heightPainter, { strength = 2.2, repeat = [1, 1] } = {}) {
  const hc = document.createElement('canvas');
  hc.width = w;
  hc.height = h;
  const hctx = hc.getContext('2d');
  heightPainter(hctx, w, h);
  const src = hctx.getImageData(0, 0, w, h).data;

  const nc = document.createElement('canvas');
  nc.width = w;
  nc.height = h;
  const nctx = nc.getContext('2d');
  const out = nctx.createImageData(w, h);
  const dst = out.data;

  const hAt = (x, y) => {
    const xi = ((x % w) + w) % w;
    const yi = ((y % h) + h) % h;
    return src[(yi * w + xi) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = hAt(x - 1, y - 1), tc = hAt(x, y - 1), tr = hAt(x + 1, y - 1);
      const ml = hAt(x - 1, y), mr = hAt(x + 1, y);
      const bl = hAt(x - 1, y + 1), bc = hAt(x, y + 1), br = hAt(x + 1, y + 1);
      const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * strength;
      const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * strength;
      const dz = 1.0;
      const inv = 1 / Math.hypot(dx, dy, dz);
      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  nctx.putImageData(out, 0, 0);
  const tex = new THREE.CanvasTexture(nc);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Soft radial ambient-occlusion contact shadow disc */
let _aoTex = null;
export function makeContactDisc(radius = 2.5, opacity = 0.36) {
  if (!_aoTex) {
    _aoTex = paintTexture(256, 256, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(0,0,0,0.85)');
      g.addColorStop(0.55, 'rgba(0,0,0,0.32)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }, { clampEdge: true });
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({ map: _aoTex, transparent: true, opacity, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  return m;
}

/** Custom Studio Softbox IBL Environment via PMREMGenerator */
export function buildCarbonIBL(renderer, { top = 0xfff8eb, key = 0xffe8c8, fill = 0xbde0fe, ground = 0x1e222a, gain = 0.85 } = {}) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const s = new THREE.Scene();
  s.background = new THREE.Color(ground);

  const mkPanel = (w, h, col, mult, pos, look) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(mult * gain), side: THREE.DoubleSide })
    );
    m.position.set(...pos);
    m.lookAt(...look);
    s.add(m);
  };
  mkPanel(14, 10, top, 2.2, [0, 8, 0], [0, 0, 0]);
  mkPanel(9, 6, key, 1.85, [-8.5, 4, 5], [0, 1, 0]);
  mkPanel(9, 6, fill, 1.65, [8.5, 4, -4], [0, 1, 0]);
  mkPanel(12, 2.4, 0xffffff, 2.0, [0, 5, -9], [0, 1, 0]);

  const tex = pmrem.fromScene(s, 0.045).texture;
  pmrem.dispose();
  return tex;
}

/** Floating crisp 3D architectural tag sprite */
export function makeTagSprite(title, detail = '', { color = '#38bdf8', dark = true } = {}) {
  const tex = paintTexture(540, 144, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = dark ? 'rgba(10, 13, 20, 0.88)' : 'rgba(250, 247, 240, 0.94)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(8, 8, w - 16, h - 16, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.fillRect(24, 30, 7, h - 60);

    ctx.fillStyle = dark ? '#f8fafc' : '#141416';
    ctx.font = '800 38px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 46, detail ? 52 : h / 2);

    if (detail) {
      ctx.fillStyle = dark ? 'rgba(203, 213, 225, 0.86)' : 'rgba(63, 63, 70, 0.86)';
      ctx.font = '600 24px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(detail, 46, 96);
    }
  }, { clampEdge: true });
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 1, depthTest: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(2.65, 0.72, 1);
  return sp;
}

/** Initialize Carbon 1920x1080 Deterministic Stage + HUD Sync */
export function initCarbonStage({
  bg = 0x0b0e14,
  fov = 32,
  exposure = 1.02,
  fog = null,
  ibl = {},
  bloom = null,
  chapters = [],
} = {}) {
  const canvas = document.getElementById('carbon-canvas');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.setSize(1920, 1080, false);
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  if (bg !== null) scene.background = new THREE.Color(bg);
  if (fog) scene.fog = new THREE.FogExp2(fog.color, fog.density);
  if (ibl !== null) scene.environment = buildCarbonIBL(renderer, ibl);

  const camera = new THREE.PerspectiveCamera(fov, 1920 / 1080, 0.1, 240);
  camera.position.set(0, 5, 13);

  let composer = null;
  if (bloom) {
    composer = new EffectComposer(renderer);
    composer.setSize(1920, 1080);
    composer.addPass(new RenderPass(scene, camera));
    // Strictly high threshold (>= 1.35 by default) so non-emissive whites never blow out!
    composer.addPass(
      new UnrealBloomPass(
        new THREE.Vector2(1920, 1080),
        bloom.strength ?? 0.3,
        bloom.radius ?? 0.35,
        bloom.threshold ?? 1.4
      )
    );
    composer.addPass(new OutputPass());
  }

  const cardEl = document.getElementById('slate-card');
  const headEl = document.getElementById('slate-head');
  const bodyEl = document.getElementById('slate-body');
  const stepEl = document.getElementById('slate-step');
  const barEl = document.getElementById('slate-bar');

  function syncHud(t) {
    if (!cardEl || !chapters.length) return;
    let cur = null;
    let idx = 0;
    for (let i = 0; i < chapters.length; i++) {
      const c = chapters[i];
      if (t >= c.t && t < c.t + c.dur) {
        cur = c;
        idx = i;
        break;
      }
    }
    if (!cur) {
      cardEl.style.opacity = '0';
      return;
    }
    const enter = smooth(cur.t, cur.t + 0.3, t);
    const exit = 1 - smooth(cur.t + cur.dur - 0.3, cur.t + cur.dur, t);
    const a = enter * exit;
    cardEl.style.opacity = a.toFixed(3);
    cardEl.style.transform = `translateY(${((1 - enter) * 8).toFixed(1)}px)`;
    if (stepEl) stepEl.textContent = `BEAT 0${idx + 1} / 0${chapters.length}`;
    if (headEl && headEl.textContent !== cur.title) headEl.textContent = cur.title;
    if (bodyEl && bodyEl.textContent !== (cur.sub || '')) bodyEl.textContent = cur.sub || '';
    if (barEl) {
      const pct = clamp((t - cur.t) / cur.dur) * 100;
      barEl.style.width = `${pct.toFixed(1)}%`;
    }
  }

  function start(updateFn) {
    const renderFrame = (rawTime) => {
      const t = Number.isFinite(rawTime) ? rawTime : 0;
      updateFn(t);
      syncHud(t);
      if (composer) composer.render();
      else renderer.render(scene, camera);
    };
    window.__carbonSeek = renderFrame;
    window.addEventListener('hf-seek', (e) => renderFrame(e.detail?.time ?? 0));
    renderFrame(window.__hfThreeTime || 0);
  }

  return { THREE, renderer, scene, camera, start };
}
