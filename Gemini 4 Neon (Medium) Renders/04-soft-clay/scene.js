// 04 · Soft Clay — "What is Training Data?" (Stop-Motion Claymation Tabletop)
import {
  THREE,
  createStage,
  makeRng,
  makeCanvasTexture,
  clamp,
  lerp,
  smoothstep,
  smootherstep,
  easeOutBack,
  evalCamera,
} from './neon-stage.js';

const BEATS = [
  { t: 0.4, dur: 3.1, title: 'Raw Examples Pile In', sub: 'Books, photos, code, and speech become clay ingredients' },
  { t: 3.8, dur: 3.3, title: 'Filter & Shape', sub: 'Noisy scraps are cleaned and pressed into balanced patterns' },
  { t: 7.4, dur: 3.3, title: 'Absorb the Patterns', sub: 'The clay model grows stronger with every batch it studies' },
  { t: 11.0, dur: 3.6, title: 'Ready to Create', sub: 'Training data shapes everything the model knows' },
];

const stage = createStage({
  bg: 0xfef3e2,
  fov: 35,
  exposure: 1.05,
  fog: { color: 0xfef3e2, density: 0.011 },
  beats: BEATS,
});
const { scene, camera } = stage;

// Warm claymation studio lighting
scene.add(new THREE.HemisphereLight(0xfffbeb, 0xfecdd3, 1.15));
const key = new THREE.DirectionalLight(0xfff5e4, 2.0);
key.position.set(8, 15, 11);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -11;
key.shadow.camera.right = 11;
key.shadow.camera.top = 11;
key.shadow.camera.bottom = -11;
key.shadow.bias = -0.0005;
scene.add(key);

const rim = new THREE.DirectionalLight(0xbae6fd, 0.85);
rim.position.set(-10, 8, -9);
scene.add(rim);

// Subtle clay thumbprint bump texture
const clayBump = makeCanvasTexture(512, 512, (ctx, w, h) => {
  const rng = makeRng(404);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 65; i++) {
    const cx = rng() * w;
    const cy = rng() * h;
    for (let r = 8; r < 52; r += 7) {
      ctx.strokeStyle = r % 14 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * 0.72, rng() * Math.PI, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}, { srgb: false });

const clayMat = (hex) =>
  new THREE.MeshStandardMaterial({
    color: hex,
    bumpMap: clayBump,
    bumpScale: 0.035,
    roughness: 0.84,
    metalness: 0.0,
  });

// Pastel studio tabletop + curved cyclorama feel
const table = new THREE.Mesh(
  new THREE.CylinderGeometry(16, 16, 0.5, 48),
  clayMat(0xfde8cd)
);
table.position.y = -0.25;
table.receiveShadow = true;
scene.add(table);

// Central clay studio pedestal
const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.35, 0.45, 32), clayMat(0xe2e8f0));
pedestal.position.set(1.6, 0.22, 0);
pedestal.castShadow = true;
pedestal.receiveShadow = true;
scene.add(pedestal);

// Left: Clay Funnel / Mixer Machine
const mixer = new THREE.Group();
mixer.position.set(-3.1, 0, 0);
scene.add(mixer);

const mixerBase = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.55, 1.4, 24), clayMat(0x38bdf8));
mixerBase.position.y = 0.7;
mixerBase.castShadow = true;
mixerBase.receiveShadow = true;
mixer.add(mixerBase);

const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 0.95, 1.35, 24, 1, true), clayMat(0xfbbf24));
funnel.material.side = THREE.DoubleSide;
funnel.position.y = 1.95;
funnel.castShadow = true;
mixer.add(funnel);

const funnelRim = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.16, 14, 32), clayMat(0xf59e0b));
funnelRim.rotation.x = Math.PI / 2;
funnelRim.position.y = 2.6;
funnelRim.castShadow = true;
mixer.add(funnelRim);

// Curved clay chute connecting mixer -> hero clay model
const chuteCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-1.85, 0.95, 0),
  new THREE.Vector3(-0.7, 0.82, 0.15),
  new THREE.Vector3(0.35, 0.72, 0),
]);
const chute = new THREE.Mesh(new THREE.TubeGeometry(chuteCurve, 24, 0.38, 16, false), clayMat(0xfb7185));
chute.castShadow = true;
chute.receiveShadow = true;
scene.add(chute);

// Raw data clay blobs (books, stars, capsules, spheres) that hop into the funnel
const rawColors = [0xf43f5e, 0x3b82f6, 0x10b981, 0xf59e0b, 0x8b5cf6, 0xec4899, 0x06b6d4, 0x84cc16];
const rawItems = rawColors.map((hex, i) => {
  const geo =
    i % 3 === 0
      ? new THREE.BoxGeometry(0.68, 0.52, 0.52)
      : i % 3 === 1
      ? new THREE.SphereGeometry(0.38, 20, 16)
      : new THREE.CapsuleGeometry(0.24, 0.38, 8, 16);
  const m = new THREE.Mesh(geo, clayMat(hex));
  m.castShadow = true;
  m.receiveShadow = true;
  const startAngle = (i / rawColors.length) * Math.PI * 1.4 - 0.7;
  const startPos = new THREE.Vector3(-4.8 - (i % 2) * 0.9 + Math.cos(startAngle) * 0.8, 0.42, (i - 3.5) * 0.68);
  m.userData = { startPos, launchT: 2.2 + i * 0.52 };
  scene.add(m);
  return m;
});

// Clean clay pellets rolling out of the chute into the model
const pellets = rawColors.map((hex, i) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.26, 18, 14), clayMat(hex));
  m.castShadow = true;
  m.userData = { emergeT: 4.3 + i * 0.56 };
  scene.add(m);
  return m;
});

// Hero Clay Character / Model Orb on the pedestal that grows & gains cheerful features
const hero = new THREE.Group();
hero.position.set(1.6, 0.45, 0);
scene.add(hero);

const body = new THREE.Mesh(new THREE.SphereGeometry(1.15, 28, 22), clayMat(0xfb7185));
body.position.y = 1.05;
body.castShadow = true;
body.receiveShadow = true;
hero.add(body);

// Decorative colorful clay rings hugging the hero as it learns
const bands = [0xfbbf24, 0x38bdf8, 0x34d399].map((hex, i) => {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.06 - i * 0.14, 0.13, 14, 32), clayMat(hex));
  ring.rotation.x = Math.PI / 2 + (i - 1) * 0.22;
  ring.position.y = 0.72 + i * 0.34;
  ring.castShadow = true;
  hero.add(ring);
  return ring;
});

// Cute clay eyes + antenna crown
const eyeMat = clayMat(0x1e293b);
const whiteMat = clayMat(0xffffff);
[-0.36, 0.36].forEach((ex) => {
  const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 14), whiteMat);
  eyeW.position.set(ex, 1.25, 0.98);
  const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), eyeMat);
  pupil.position.set(ex, 1.26, 1.12);
  hero.add(eyeW, pupil);
});

const crownStem = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.55, 12), clayMat(0xfbbf24));
crownStem.position.y = 2.35;
const crownBulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 16), clayMat(0xfde047));
crownBulb.position.y = 2.72;
crownBulb.castShadow = true;
hero.add(crownStem, crownBulb);

// Tidy stacks of finished clay blocks at right
const stacks = new THREE.Group();
stacks.position.set(4.5, 0, -0.5);
scene.add(stacks);
for (let k = 0; k < 6; k++) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.42, 0.75), clayMat(rawColors[k]));
  b.position.set((k % 2) * 0.95, 0.21 + Math.floor(k / 2) * 0.44, ((k % 3) - 1) * 0.3);
  b.rotation.y = (k - 2) * 0.14;
  b.castShadow = true;
  b.receiveShadow = true;
  stacks.add(b);
}

const CAM_KEYS = [
  { t: 0.0, pos: [-2.8, 5.2, 11.4], target: [-0.8, 1.4, 0], fov: 35 },
  { t: 3.8, pos: [-4.6, 4.5, 8.6], target: [-2.7, 1.6, 0], fov: 34 },
  { t: 7.5, pos: [0.4, 3.8, 8.8], target: [0.4, 1.3, 0], fov: 34 },
  { t: 11.2, pos: [3.2, 3.4, 7.8], target: [1.7, 1.5, 0], fov: 34 },
  { t: 15.0, pos: [0.2, 4.6, 11.2], target: [0.2, 1.4, 0], fov: 36 },
];

// Subtle 15fps claymation quantization for organic stop-motion charm
const clayClock = (t) => Math.floor(t * 15) / 15;

stage.mount((t) => {
  // Smooth camera, tactile stepped clay motion
  const cam = evalCamera(CAM_KEYS, t);
  camera.position.set(...cam.pos);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...cam.target);

  const ct = clayClock(t);

  // Mixer squash-and-stretch while processing
  const mixing = smoothstep(2.4, 3.2, t) * (1 - smoothstep(9.2, 10.2, t));
  const sq = Math.sin(ct * 11) * 0.08 * mixing;
  mixer.scale.set(1 + sq, 1 - sq, 1 + sq);

  // Raw items hop in playful arcs into the funnel
  rawItems.forEach((m, i) => {
    const appear = easeOutBack(clamp((ct - i * 0.15) / 0.55));
    const u = clamp((ct - m.userData.launchT) / 1.15);
    if (u <= 0) {
      m.visible = appear > 0.01;
      m.position.copy(m.userData.startPos);
      m.position.y += Math.abs(Math.sin(ct * 3.5 + i)) * 0.08;
      m.scale.setScalar(Math.max(0.01, appear));
      m.rotation.set(i * 0.4, ct * 0.6 + i, 0);
    } else if (u < 1) {
      m.visible = true;
      const target = new THREE.Vector3(-3.1, 2.35, 0);
      m.position.lerpVectors(m.userData.startPos, target, smootherstep(0, 1, u));
      m.position.y += Math.sin(u * Math.PI) * 2.4;
      const shrink = 1 - smoothstep(0.75, 1.0, u);
      m.scale.setScalar(Math.max(0.01, shrink));
      m.rotation.x = u * 7;
      m.rotation.z = u * 5;
    } else {
      m.visible = false;
    }
  });

  // Clean pellets pop out of chute and enter hero
  pellets.forEach((p) => {
    const u = clamp((ct - p.userData.emergeT) / 1.05);
    if (u <= 0 || u >= 1) {
      p.visible = false;
    } else {
      p.visible = true;
      const pos = chuteCurve.getPoint(Math.min(1, u * 1.15));
      if (u > 0.72) {
        const hop = (u - 0.72) / 0.28;
        p.position.set(lerp(0.35, 1.6, hop), lerp(0.72, 1.45, hop) + Math.sin(hop * Math.PI) * 0.65, 0);
      } else {
        p.position.copy(pos);
      }
      p.scale.setScalar(Math.sin(u * Math.PI) * 1.15);
    }
  });

  // Hero grows as batches arrive, with joyful clay bounce at the end
  const growth = lerp(0.55, 1.12, smootherstep(4.2, 10.6, ct));
  const celebrate = smoothstep(10.8, 11.4, ct);
  const hopY = celebrate * Math.abs(Math.sin((ct - 10.8) * 5.5)) * 0.32;
  const hSq = Math.sin(ct * 9) * 0.045 * (mixing + celebrate * 0.8);
  hero.position.y = 0.45 + hopY;
  hero.scale.set(growth * (1 + hSq), growth * (1 - hSq), growth * (1 + hSq));
  hero.rotation.y = Math.sin(ct * 1.3) * 0.22;

  bands.forEach((b, i) => {
    const sc = easeOutBack(clamp((ct - (5.2 + i * 1.5)) / 0.65));
    b.scale.setScalar(Math.max(0.001, sc));
  });

  const crownSc = easeOutBack(clamp((ct - 10.6) / 0.6));
  crownStem.scale.setScalar(Math.max(0.001, crownSc));
  crownBulb.scale.setScalar(Math.max(0.001, crownSc));

  // Stacks pop up during final beat
  stacks.children.forEach((b, i) => {
    const sc = easeOutBack(clamp((ct - (10.5 + i * 0.2)) / 0.55));
    b.scale.setScalar(Math.max(0.001, sc));
  });
});
