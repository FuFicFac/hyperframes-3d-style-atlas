// Gemini 4 Neon — Clean-Room 3D Stage & Procedural Utilities
// Written from scratch for the 01–10 3D Style Atlas compare-and-contrast showcase.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.181.2/+esm';

export { THREE };

/** Deterministic Mulberry32 PRNG */
export function makeRng(seed = 1337) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => (b === a ? 0 : clamp((v - a) / (b - a)));
export const smoothstep = (a, b, v) => {
  const x = invLerp(a, b, v);
  return x * x * (3 - 2 * x);
};
export const smootherstep = (a, b, v) => {
  const x = invLerp(a, b, v);
  return x * x * x * (x * (x * 6 - 15) + 10);
};
export const easeOutCubic = (x) => 1 - Math.pow(1 - clamp(x), 3);
export const easeInOutCubic = (x) => {
  const t = clamp(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
export const easeOutBack = (x, s = 1.70158) => {
  const t = clamp(x) - 1;
  return 1 + (s + 1) * t * t * t + s * t * t;
};
export const easeOutElastic = (x) => {
  const t = clamp(x);
  if (t === 0 || t === 1) return t;
  return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
};

/** Evaluate piecewise camera keyframes: [{ t, pos:[x,y,z], target:[x,y,z], fov?:38 }] */
export function evalCamera(keys, t) {
  if (!keys.length) return { pos: [0, 4, 10], target: [0, 0, 0], fov: 38 };
  if (t <= keys[0].t) return { pos: [...keys[0].pos], target: [...keys[0].target], fov: keys[0].fov ?? 38 };
  const last = keys[keys.length - 1];
  if (t >= last.t) return { pos: [...last.pos], target: [...last.target], fov: last.fov ?? 38 };
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (t >= a.t && t <= b.t) {
      const u = smootherstep(a.t, b.t, t);
      return {
        pos: [lerp(a.pos[0], b.pos[0], u), lerp(a.pos[1], b.pos[1], u), lerp(a.pos[2], b.pos[2], u)],
        target: [lerp(a.target[0], b.target[0], u), lerp(a.target[1], b.target[1], u), lerp(a.target[2], b.target[2], u)],
        fov: lerp(a.fov ?? 38, b.fov ?? 38, u),
      };
    }
  }
  return { pos: [...last.pos], target: [...last.target], fov: last.fov ?? 38 };
}

/** Procedural canvas texture helper */
export function makeCanvasTexture(width, height, drawFn, { repeat = [1, 1], srgb = true } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural wood plank texture */
export function makeWoodTexture({ base = '#c89b6e', grain = '#9e6f43', planks = 6, seed = 42 } = {}) {
  const rng = makeRng(seed);
  return makeCanvasTexture(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    const plankH = h / planks;
    for (let p = 0; p < planks; p++) {
      const y0 = p * plankH;
      ctx.fillStyle = `rgba(0,0,0,${(rng() * 0.06).toFixed(3)})`;
      ctx.fillRect(0, y0, w, plankH);
      for (let i = 0; i < 45; i++) {
        const y = y0 + rng() * plankH;
        ctx.strokeStyle = grain;
        ctx.globalAlpha = 0.08 + rng() * 0.14;
        ctx.lineWidth = 1 + rng() * 3;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w * 0.33, y + (rng() - 0.5) * 14, w * 0.66, y + (rng() - 0.5) * 14, w, y + (rng() - 0.5) * 6);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#3a2210';
      ctx.fillRect(0, y0, w, 2);
    }
    ctx.globalAlpha = 1;
  });
}

/** Procedural painted brick texture (albedo + bump) */
export function makeBrickTextures({ brick = '#1f232c', mortar = '#12151b', seed = 99 } = {}) {
  const rng = makeRng(seed);
  const map = makeCanvasTexture(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = mortar;
    ctx.fillRect(0, 0, w, h);
    const rows = 16;
    const cols = 8;
    const rh = h / rows;
    const cw = w / cols;
    const gap = 6;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + offset + gap * 0.5;
        const y = r * rh + gap * 0.5;
        ctx.fillStyle = brick;
        ctx.fillRect(x, y, cw - gap, rh - gap);
        const shade = (rng() - 0.5) * 20;
        ctx.fillStyle = shade > 0 ? `rgba(255,255,255,${(shade / 255).toFixed(3)})` : `rgba(0,0,0,${(-shade / 255).toFixed(3)})`;
        ctx.fillRect(x, y, cw - gap, rh - gap);
      }
    }
  });
  const bump = makeCanvasTexture(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#181818';
    ctx.fillRect(0, 0, w, h);
    const rows = 16;
    const cols = 8;
    const rh = h / rows;
    const cw = w / cols;
    const gap = 6;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        ctx.fillStyle = '#dadada';
        ctx.fillRect(c * cw + offset + gap * 0.5, r * rh + gap * 0.5, cw - gap, rh - gap);
      }
    }
  }, { srgb: false });
  return { map, bump };
}

/** Procedural cyanotype blueprint grid texture */
export function makeBlueprintTexture() {
  return makeCanvasTexture(1024, 1024, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 60, w * 0.5, h * 0.5, w * 0.75);
    grad.addColorStop(0, '#0f4c8a');
    grad.addColorStop(1, '#082c54');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(180,225,255,0.14)';
    ctx.lineWidth = 1;
    const step = 32;
    for (let x = 0; x <= w; x += step) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y <= h; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(210,240,255,0.30)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= w; x += step * 4) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y <= h; y += step * 4) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
  });
}

/** Create a HyperFrames-wired 1920x1080 WebGL stage + caption overlay controller */
export function createStage({
  canvasId = 'three-layer',
  bg = 0x10141c,
  fov = 38,
  exposure = 1.05,
  shadows = true,
  fog = null,
  beats = [],
} = {}) {
  const canvas = document.getElementById(canvasId);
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
  if (shadows) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  const scene = new THREE.Scene();
  if (bg !== null) scene.background = new THREE.Color(bg);
  if (fog) scene.fog = new THREE.FogExp2(fog.color, fog.density);

  const camera = new THREE.PerspectiveCamera(fov, 1920 / 1080, 0.1, 200);
  camera.position.set(0, 5, 12);

  const captionEl = document.getElementById('caption-text');
  const subEl = document.getElementById('caption-sub');
  const pillEl = document.getElementById('caption-pill');

  function updateCaption(t) {
    if (!pillEl || !beats.length) return;
    let active = null;
    for (const b of beats) {
      if (t >= b.t && t < b.t + b.dur) {
        active = b;
        break;
      }
    }
    if (!active) {
      pillEl.style.opacity = '0';
      return;
    }
    const fadeIn = smoothstep(active.t, active.t + 0.35, t);
    const fadeOut = 1 - smoothstep(active.t + active.dur - 0.35, active.t + active.dur, t);
    const alpha = fadeIn * fadeOut;
    pillEl.style.opacity = alpha.toFixed(3);
    pillEl.style.transform = `translateY(${((1 - fadeIn) * 10).toFixed(1)}px)`;
    if (captionEl && captionEl.textContent !== active.title) captionEl.textContent = active.title;
    if (subEl && subEl.textContent !== (active.sub || '')) subEl.textContent = active.sub || '';
  }

  function mount(renderFn) {
    const draw = (time) => {
      const t = Number.isFinite(time) ? time : 0;
      renderFn(t);
      updateCaption(t);
      renderer.render(scene, camera);
    };
    window.__neonRenderAt = draw;
    window.addEventListener('hf-seek', (ev) => draw(ev.detail?.time ?? 0));
    draw(window.__hfThreeTime || 0);
  }

  return { THREE, renderer, scene, camera, mount, updateCaption };
}
