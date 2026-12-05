// Gemini 4 Neon (High) — Clean-Room Cinema-Grade 3D Stage, Studio HDR IBL & Selective Bloom Engine
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.181.2/+esm';
import { EffectComposer } from 'https://cdn.jsdelivr.net/npm/three@0.181.2/examples/jsm/postprocessing/EffectComposer.js/+esm';
import { RenderPass } from 'https://cdn.jsdelivr.net/npm/three@0.181.2/examples/jsm/postprocessing/RenderPass.js/+esm';
import { UnrealBloomPass } from 'https://cdn.jsdelivr.net/npm/three@0.181.2/examples/jsm/postprocessing/UnrealBloomPass.js/+esm';
import { OutputPass } from 'https://cdn.jsdelivr.net/npm/three@0.181.2/examples/jsm/postprocessing/OutputPass.js/+esm';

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
export const easeOutBack = (x, s = 1.65) => {
  const t = clamp(x) - 1;
  return 1 + (s + 1) * t * t * t + s * t * t;
};

/** Smooth piecewise camera spline/keyframe evaluator */
export function evalCamera(keys, t) {
  if (!keys.length) return { pos: [0, 4, 10], target: [0, 0, 0], fov: 36 };
  if (t <= keys[0].t) return { pos: [...keys[0].pos], target: [...keys[0].target], fov: keys[0].fov ?? 36 };
  const last = keys[keys.length - 1];
  if (t >= last.t) return { pos: [...last.pos], target: [...last.target], fov: last.fov ?? 36 };
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (t >= a.t && t <= b.t) {
      const u = smootherstep(a.t, b.t, t);
      return {
        pos: [lerp(a.pos[0], b.pos[0], u), lerp(a.pos[1], b.pos[1], u), lerp(a.pos[2], b.pos[2], u)],
        target: [lerp(a.target[0], b.target[0], u), lerp(a.target[1], b.target[1], u), lerp(a.target[2], b.target[2], u)],
        fov: lerp(a.fov ?? 36, b.fov ?? 36, u),
      };
    }
  }
  return { pos: [...last.pos], target: [...last.target], fov: last.fov ?? 36 };
}

/** Procedural canvas texture helper */
export function makeCanvasTexture(width, height, drawFn, { repeat = [1, 1], srgb = true, anisotropy = 8 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = anisotropy;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural Studio HDR Softbox Environment Map via PMREMGenerator */
export function buildStudioEnv(renderer, { warm = 0xfff4e0, cool = 0xc7e5ff, floor = 0x262a34, intensity = 1.0 } = {}) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(floor);

  // Overhead giant key softbox
  const topBox = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(warm).multiplyScalar(2.4 * intensity), side: THREE.DoubleSide })
  );
  topBox.position.set(0, 7.5, 0);
  topBox.rotation.x = Math.PI / 2;
  envScene.add(topBox);

  // Left warm studio strip
  const leftBox = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 5),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(warm).multiplyScalar(1.9 * intensity), side: THREE.DoubleSide })
  );
  leftBox.position.set(-8, 3.2, 4);
  leftBox.lookAt(0, 1, 0);
  envScene.add(leftBox);

  // Right cool studio strip
  const rightBox = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 5),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(cool).multiplyScalar(1.8 * intensity), side: THREE.DoubleSide })
  );
  rightBox.position.set(8, 3.5, -3);
  rightBox.lookAt(0, 1, 0);
  envScene.add(rightBox);

  // Back rim bar
  const rimBox = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 2.2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffffff).multiplyScalar(2.2 * intensity), side: THREE.DoubleSide })
  );
  rimBox.position.set(0, 4.8, -8);
  rimBox.lookAt(0, 1, 0);
  envScene.add(rimBox);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

/** Rich Wood Plank PBR Texture Set (albedo + bump) */
export function makeWoodTextures({ base = '#c89b6e', grain = '#8c5d33', planks = 7, seed = 42 } = {}) {
  const rng = makeRng(seed);
  const map = makeCanvasTexture(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    const plankH = h / planks;
    for (let p = 0; p < planks; p++) {
      const y0 = p * plankH;
      const tone = (rng() - 0.5) * 18;
      ctx.fillStyle = tone > 0 ? `rgba(255,245,230,${(tone / 255).toFixed(3)})` : `rgba(30,15,5,${(-tone / 255).toFixed(3)})`;
      ctx.fillRect(0, y0, w, plankH);
      for (let i = 0; i < 65; i++) {
        const y = y0 + rng() * plankH;
        ctx.strokeStyle = grain;
        ctx.globalAlpha = 0.06 + rng() * 0.14;
        ctx.lineWidth = 1 + rng() * 2.8;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w * 0.33, y + (rng() - 0.5) * 18, w * 0.66, y + (rng() - 0.5) * 18, w, y + (rng() - 0.5) * 8);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.38;
      ctx.fillStyle = '#2c180a';
      ctx.fillRect(0, y0, w, 3);
    }
    ctx.globalAlpha = 1;
  });
  const bump = makeCanvasTexture(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#909090';
    ctx.fillRect(0, 0, w, h);
    const plankH = h / planks;
    for (let p = 0; p < planks; p++) {
      const y0 = p * plankH;
      ctx.fillStyle = '#202020';
      ctx.fillRect(0, y0, w, 4);
      for (let i = 0; i < 40; i++) {
        const y = y0 + rng() * plankH;
        ctx.strokeStyle = i % 2 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y + (rng() - 0.5) * 6);
        ctx.stroke();
      }
    }
  }, { srgb: false });
  return { map, bump };
}

/** Weathered Brick PBR Texture Set (albedo + bump + roughness) */
export function makeBrickTextures({ brick = '#242934', mortar = '#0e1117', seed = 99 } = {}) {
  const rng = makeRng(seed);
  const rows = 18;
  const cols = 8;
  const map = makeCanvasTexture(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = mortar;
    ctx.fillRect(0, 0, w, h);
    const rh = h / rows;
    const cw = w / cols;
    const gap = 7;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + offset + gap * 0.5;
        const y = r * rh + gap * 0.5;
        ctx.fillStyle = brick;
        ctx.fillRect(x, y, cw - gap, rh - gap);
        const shade = (rng() - 0.5) * 28;
        ctx.fillStyle = shade > 0 ? `rgba(255,255,255,${(shade / 255).toFixed(3)})` : `rgba(0,0,0,${(-shade / 255).toFixed(3)})`;
        ctx.fillRect(x, y, cw - gap, rh - gap);
        // Micro brick speckles
        for (let s = 0; s < 14; s++) {
          ctx.fillStyle = s % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.09)';
          ctx.fillRect(x + rng() * (cw - gap), y + rng() * (rh - gap), 4 + rng() * 8, 2 + rng() * 5);
        }
      }
    }
  });
  const bump = makeCanvasTexture(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#141414';
    ctx.fillRect(0, 0, w, h);
    const rh = h / rows;
    const cw = w / cols;
    const gap = 7;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + offset + gap * 0.5;
        const y = r * rh + gap * 0.5;
        const v = Math.floor(190 + (rng() - 0.5) * 40);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, cw - gap, rh - gap);
      }
    }
  }, { srgb: false });
  return { map, bump };
}

/** Rich Cyanotype Blueprint Drafting Sheet Texture */
export function makeBlueprintTexture() {
  return makeCanvasTexture(1024, 1024, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, w * 0.72);
    grad.addColorStop(0, '#0f5499');
    grad.addColorStop(0.6, '#0a3a6e');
    grad.addColorStop(1, '#062447');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle paper fiber grain
    for (let i = 0; i < 6000; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.025)' : 'rgba(0,10,30,0.03)';
      ctx.fillRect((i * 97) % w, (i * 193) % h, 2, 2);
    }

    // Fine grid
    ctx.strokeStyle = 'rgba(186,230,253,0.12)';
    ctx.lineWidth = 1;
    const step = 32;
    for (let x = 0; x <= w; x += step) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y <= h; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    // Major grid
    ctx.strokeStyle = 'rgba(224,242,254,0.28)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= w; x += step * 4) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y <= h; y += step * 4) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    // Crosshair marks at major intersections
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    for (let x = step * 4; x < w; x += step * 4) {
      for (let y = step * 4; y < h; y += step * 4) {
        ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x + 6, y); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x, y + 6); ctx.stroke();
      }
    }
  });
}

/** Tactile Thumbprint & Sculpting Clay Bump Map */
export function makeClayBump(seed = 404) {
  const rng = makeRng(seed);
  return makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const cx = rng() * w;
      const cy = rng() * h;
      const rot = rng() * Math.PI;
      for (let r = 6; r < 54; r += 6) {
        ctx.strokeStyle = r % 12 === 0 ? 'rgba(255,255,255,0.11)' : 'rgba(0,0,0,0.09)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, r, r * 0.68, rot, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }, { srgb: false });
}

/** Create crisp 3D floating engineering callout sprite */
export function makeCalloutSprite(label, sub = '', { accent = '#38bdf8', bg = 'rgba(9,13,24,0.86)' } = {}) {
  const tex = makeCanvasTexture(512, 148, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = bg;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(10, 10, w - 20, h - 20, 18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.fillRect(28, 34, 8, h - 68);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 40px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 52, sub ? 54 : h / 2);

    if (sub) {
      ctx.fillStyle = 'rgba(203, 213, 225, 0.85)';
      ctx.font = '600 26px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(sub, 52, 98);
    }
  }, { repeat: [1, 1], srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 1, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.8, 0.82, 1);
  return sprite;
}

/** Create Cinema-Grade HyperFrames Stage with optional Studio HDR IBL & Selective UnrealBloom */
export function createStage({
  canvasId = 'three-layer',
  bg = 0x0b0f18,
  fov = 36,
  exposure = 1.08,
  shadows = true,
  fog = null,
  env = true,
  envOptions = {},
  bloom = null,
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
  if (env) {
    scene.environment = buildStudioEnv(renderer, envOptions);
  }

  const camera = new THREE.PerspectiveCamera(fov, 1920 / 1080, 0.1, 240);
  camera.position.set(0, 5, 12);

  // Optional selective HDR UnrealBloom post-processing
  let composer = null;
  if (bloom) {
    composer = new EffectComposer(renderer);
    composer.setSize(1920, 1080);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(1920, 1080),
      bloom.strength ?? 0.55,
      bloom.radius ?? 0.45,
      bloom.threshold ?? 0.92
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
  }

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
    const fadeIn = smoothstep(active.t, active.t + 0.32, t);
    const fadeOut = 1 - smoothstep(active.t + active.dur - 0.32, active.t + active.dur, t);
    const alpha = fadeIn * fadeOut;
    pillEl.style.opacity = alpha.toFixed(3);
    pillEl.style.transform = `translateY(${((1 - fadeIn) * 8).toFixed(1)}px)`;
    if (captionEl && captionEl.textContent !== active.title) captionEl.textContent = active.title;
    if (subEl && subEl.textContent !== (active.sub || '')) subEl.textContent = active.sub || '';
  }

  function mount(renderFn) {
    const draw = (time) => {
      const t = Number.isFinite(time) ? time : 0;
      renderFn(t);
      updateCaption(t);
      if (composer) composer.render();
      else renderer.render(scene, camera);
    };
    window.__neonRenderAt = draw;
    window.addEventListener('hf-seek', (ev) => draw(ev.detail?.time ?? 0));
    draw(window.__hfThreeTime || 0);
  }

  return { THREE, renderer, scene, camera, composer, mount, updateCaption };
}
