// 08 · Voxel Studio (HIGH) — "How AI Makes an Image" (Dense 2,200+ Voxel Lighthouse Diorama + Revolving Beam)
import {
  THREE,
  createStage,
  makeRng,
  makeCanvasTexture,
  clamp,
  lerp,
  smoothstep,
  smootherstep,
  evalCamera,
} from './neon-stage.js';

const BEATS = [
  { t: 0.4, dur: 3.1, title: 'Step 0 · Pure Static', sub: 'Image diffusion begins as a chaotic 3D cloud of random noise' },
  { t: 3.8, dur: 3.2, title: 'Coarse Composition', sub: 'Guided by your prompt, the coastline and tower emerge first' },
  { t: 7.3, dur: 3.4, title: 'Iterative Denoising', sub: 'Stray noise dissolves while fine blocks, waves, and details lock in' },
  { t: 11.0, dur: 3.6, title: 'A Crisp Sculpted Scene', sub: 'An entire coastal lighthouse sculpted out of pure static' },
];

const stage = createStage({
  bg: 0xdde5f0,
  fov: 34,
  exposure: 1.0,
  fog: { color: 0xdde5f0, density: 0.009 },
  env: true,
  envOptions: { warm: 0xfff5e0, cool: 0xdbeafe, floor: 0x94a3b8, intensity: 0.65 },
  bloom: null,
  beats: BEATS,
});
const { scene, camera } = stage;

// Bright photographic cyclorama studio lighting
scene.add(new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.2));
const key = new THREE.DirectionalLight(0xfffaf0, 2.2);
key.position.set(11, 19, 13);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -11;
key.shadow.camera.right = 11;
key.shadow.camera.top = 11;
key.shadow.camera.bottom = -11;
key.shadow.bias = -0.0005;
scene.add(key);

const rim = new THREE.DirectionalLight(0xc4b5fd, 0.95);
rim.position.set(-12, 9, -11);
scene.add(rim);

// Seamless matte studio floor
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 60),
  new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const turntable = new THREE.Group();
scene.add(turntable);

// Photographic studio turntable with printed precision degree scale ticks!
const dialTex = makeCanvasTexture(1024, 1024, (ctx, w, h) => {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.47, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const r0 = i % 6 === 0 ? w * 0.42 : w * 0.445;
    ctx.strokeStyle = i % 6 === 0 ? '#334155' : '#94a3b8';
    ctx.lineWidth = i % 6 === 0 ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(w / 2 + Math.cos(a) * r0, h / 2 + Math.sin(a) * r0);
    ctx.lineTo(w / 2 + Math.cos(a) * (w * 0.47), h / 2 + Math.sin(a) * (w * 0.47));
    ctx.stroke();
  }
});

const plinthTop = new THREE.Mesh(
  new THREE.CylinderGeometry(5.3, 5.45, 0.35, 64),
  [
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.82 }),
    new THREE.MeshStandardMaterial({ map: dialTex, roughness: 0.4 }),
    new THREE.MeshStandardMaterial({ color: 0x64748b }),
  ]
);
plinthTop.position.y = 0.18;
plinthTop.receiveShadow = true;
plinthTop.castShadow = true;
turntable.add(plinthTop);

// Construct dense, detailed miniature coastal lighthouse diorama in voxels!
const rng = makeRng(8888);
const voxels = [];
const STEP = 0.32;

function addVox(gx, gy, gz, hex, rank = 1, isSmoke = false) {
  voxels.push({
    target: new THREE.Vector3(gx * STEP, 0.52 + gy * STEP, gz * STEP),
    noise: new THREE.Vector3((rng() - 0.5) * 9.6, 0.7 + rng() * 7.2, (rng() - 0.5) * 9.6),
    targetCol: new THREE.Color(hex),
    noiseCol: new THREE.Color().setHSL(rng(), 0.76, 0.56),
    rank,
    isSmoke,
    seed: rng(),
  });
}

// 1. Ocean circular base (r <= 12) with turquoise waves & crashing white shoreline foam
for (let x = -12; x <= 12; x++) {
  for (let z = -12; z <= 12; z++) {
    const r = Math.hypot(x, z);
    if (r <= 12.2) {
      if (r > 6.6) {
        const isFoam = r < 7.5 && (x + z) % 2 === 0;
        addVox(x, 0, z, isFoam ? 0xf8fafc : (x * x + z) % 3 === 0 ? 0x38bdf8 : 0x0284c7, 0);
      } else {
        addVox(x, 0, z, 0x64748b, 0);
      }
    }
  }
}

// 2. Terraced rocky cliff + lush grass plateau
for (let x = -7; x <= 7; x++) {
  for (let z = -7; z <= 7; z++) {
    const r = Math.hypot(x + 0.5, z + 0.3);
    if (r <= 6.4) addVox(x, 1, z, r > 5.2 ? 0x78716c : 0x475569, 0);
    if (r <= 5.4) addVox(x, 2, z, r > 4.4 ? 0x94a3b8 : 0x22c55e, 1);
    if (r <= 4.1) addVox(x, 3, z, (x + z) % 2 === 0 ? 0x4ade80 : 0x22c55e, 1);
  }
}

// 3. Striped Red-and-White Voxel Lighthouse Tower (gy = 4..15)
for (let y = 4; y <= 15; y++) {
  const rad = y < 8 ? 2.1 : y < 12 ? 1.75 : 1.45;
  const band = Math.floor((y - 4) / 2) % 2 === 0;
  for (let x = -2; x <= 2; x++) {
    for (let z = -2; z <= 2; z++) {
      const r = Math.hypot(x, z);
      if (r <= rad && r >= rad - 1.15) {
        addVox(x - 1, y, z - 1, band ? 0xe11d48 : 0xf8fafc, 1);
      }
    }
  }
}
// Balcony gallery ring (gy = 16) + Glowing Golden Lantern Room (gy = 17..18) + Dark Roof Cap (gy = 19..21)
for (let x = -2; x <= 2; x++) {
  for (let z = -2; z <= 2; z++) {
    const r = Math.hypot(x, z);
    if (r <= 2.15 && r >= 1.2) addVox(x - 1, 16, z - 1, 0x1e293b, 2);
    if (r <= 1.25) {
      addVox(x - 1, 17, z - 1, 0xfef08a, 2);
      addVox(x - 1, 18, z - 1, 0xfde047, 2);
      addVox(x - 1, 19, z - 1, 0x1e293b, 2);
    }
  }
}
addVox(-1, 20, -1, 0x0f172a, 2);
addVox(-1, 21, -1, 0xf59e0b, 2);

// 4. Keeper's Cottage with Pitched Terracotta Roof, Warm Glowing Window & Chimney Smoke!
for (let x = 2; x <= 5; x++) {
  for (let z = -1; z <= 2; z++) {
    for (let y = 3; y <= 5; y++) {
      const isWin = y === 4 && z === 2 && (x === 3 || x === 4);
      addVox(x, y, z, isWin ? 0xfef08a : 0xfffbeb, 2);
    }
    addVox(x, 6, z, 0xd97706, 2);
  }
}
for (let x = 3; x <= 4; x++) {
  for (let z = -1; z <= 2; z++) addVox(x, 7, z, 0xb45309, 2);
}
addVox(5, 7, 0, 0x78716c, 2);
addVox(5, 8, 0, 0x78716c, 2);
// Rising voxel chimney smoke puffs
[9, 10, 11].forEach((sy, idx) => addVox(5 + (idx % 2), sy, 0, 0xf8fafc, 2, true));

// 5. Wooden Pier + Moored Voxel Sailboat!
for (let x = 5; x <= 10; x++) {
  addVox(x, 1, 4, 0x92400e, 2);
  addVox(x, 1, 5, 0x78350f, 2);
}
// Tiny sailboat floating beside the pier
for (let x = 7; x <= 9; x++) addVox(x, 1, 7, 0xe11d48, 2);
addVox(8, 2, 7, 0xffffff, 2);
addVox(8, 3, 7, 0xffffff, 2);
addVox(8, 4, 7, 0xffffff, 2);
addVox(9, 3, 7, 0xf8fafc, 2);

// 6. Voxel Pine Trees around the plateau
[[-4, 3, 2], [-3, 3, 4], [2, 3, -4], [-4, 3, -3]].forEach(([tx, ty, tz]) => {
  addVox(tx, ty, tz, 0x78350f, 2);
  addVox(tx, ty + 1, tz, 0x15803d, 2);
  addVox(tx + 1, ty + 1, tz, 0x16a34a, 2);
  addVox(tx - 1, ty + 1, tz, 0x16a34a, 2);
  addVox(tx, ty + 1, tz + 1, 0x16a34a, 2);
  addVox(tx, ty + 1, tz - 1, 0x16a34a, 2);
  addVox(tx, ty + 2, tz, 0x22c55e, 2);
  addVox(tx, ty + 3, tz, 0x4ade80, 2);
});

// 7. Extra pure-noise stray voxels that dissolve away during denoising
for (let i = 0; i < 240; i++) {
  voxels.push({
    target: new THREE.Vector3((rng() - 0.5) * 8, 1.0 + rng() * 6, (rng() - 0.5) * 8),
    noise: new THREE.Vector3((rng() - 0.5) * 10.2, 0.7 + rng() * 7.5, (rng() - 0.5) * 10.2),
    targetCol: new THREE.Color(0x94a3b8),
    noiseCol: new THREE.Color().setHSL(rng(), 0.8, 0.58),
    rank: 3,
    isStray: true,
    seed: rng(),
  });
}

const voxGeo = new THREE.BoxGeometry(STEP * 0.94, STEP * 0.94, STEP * 0.94);
const voxMat = new THREE.MeshStandardMaterial({ roughness: 0.36, metalness: 0.05 });
const inst = new THREE.InstancedMesh(voxGeo, voxMat, voxels.length);
inst.castShadow = true;
inst.receiveShadow = true;
turntable.add(inst);

// Revolving volumetric golden lighthouse beacon beam!
const beamGroup = new THREE.Group();
beamGroup.position.set(-1 * STEP, 0.52 + 17.5 * STEP, -1 * STEP);
const beamMat = new THREE.MeshBasicMaterial({
  color: 0xfef08a,
  transparent: true,
  opacity: 0.0,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.DoubleSide,
});
[-1, 1].forEach((dir) => {
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.15, 5.2, 20, 1, true), beamMat);
  cone.rotation.z = dir * (Math.PI / 2);
  cone.position.x = dir * 2.6;
  beamGroup.add(cone);
});
const beaconLight = new THREE.PointLight(0xfef08a, 0, 12);
beamGroup.add(beaconLight);
turntable.add(beamGroup);

const dummy = new THREE.Object3D();
const tmpCol = new THREE.Color();

const CAM_KEYS = [
  { t: 0.0, pos: [9.4, 7.6, 11.8], target: [0, 2.8, 0], fov: 35 },
  { t: 3.8, pos: [7.8, 6.2, 10.6], target: [0, 2.7, 0], fov: 34 },
  { t: 7.5, pos: [-7.2, 5.8, 10.2], target: [0, 2.8, 0], fov: 34 },
  { t: 11.2, pos: [6.4, 5.4, 10.2], target: [0, 2.8, 0], fov: 34 },
  { t: 15.0, pos: [8.8, 6.8, 11.6], target: [0, 2.7, 0], fov: 35 },
];

stage.mount((t) => {
  const cam = evalCamera(CAM_KEYS, t);
  camera.position.set(...cam.pos);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...cam.target);

  turntable.rotation.y = t * 0.3;
  const denoise = smootherstep(2.2, 10.4, t);

  for (let i = 0; i < voxels.length; i++) {
    const v = voxels[i];
    const localU = clamp((denoise - v.rank * 0.08 - v.seed * 0.14) / 0.54);
    const u = smootherstep(0, 1, localU);

    if (v.isStray) {
      const shrink = 1 - smoothstep(0.16, 0.72, denoise - v.seed * 0.15);
      dummy.position.copy(v.noise);
      dummy.position.y += Math.sin(t * 3 + v.seed * 20) * 0.25 * shrink;
      dummy.rotation.set(t * 1.2 + v.seed * 6, t * 0.9, 0);
      dummy.scale.setScalar(Math.max(0.001, shrink * 0.85));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, v.noiseCol);
    } else {
      dummy.position.lerpVectors(v.noise, v.target, u);
      const jitter = (1 - u) * 0.28;
      dummy.position.y += Math.sin(t * 3.5 + v.seed * 24) * jitter;
      if (v.isSmoke && u > 0.9) dummy.position.y += Math.sin(t * 2.5 + v.seed * 10) * 0.08;
      dummy.rotation.set((1 - u) * (v.seed * 6 + t), (1 - u) * (v.seed * 5 - t), 0);
      dummy.scale.setScalar(lerp(0.72, 1.0, u));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      tmpCol.copy(v.noiseCol).lerp(v.targetCol, smoothstep(0.24, 0.92, u));
      inst.setColorAt(i, tmpCol);
    }
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;

  const lit = smoothstep(9.8, 11.2, t);
  beamGroup.rotation.y = t * 1.9;
  beamMat.opacity = lit * 0.22;
  beaconLight.intensity = lit * 6.5;
});
