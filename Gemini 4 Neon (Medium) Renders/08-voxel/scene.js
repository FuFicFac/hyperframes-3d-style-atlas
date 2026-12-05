// 08 · Voxel Studio — "How AI Makes an Image" (Step-by-Step Diffusion Denoising)
import {
  THREE,
  createStage,
  makeRng,
  clamp,
  lerp,
  smoothstep,
  smootherstep,
  evalCamera,
} from './neon-stage.js';

const BEATS = [
  { t: 0.4, dur: 3.1, title: 'Step 0 · Pure Noise', sub: 'Image diffusion begins as a chaotic cloud of random static' },
  { t: 3.8, dur: 3.2, title: 'Coarse Structure', sub: 'Guided by your prompt, the big shapes emerge from the fog' },
  { t: 7.3, dur: 3.4, title: 'Iterative Denoising', sub: 'Every pass removes static and sharpens edges and color' },
  { t: 11.0, dur: 3.6, title: 'A Crisp New Image', sub: 'A complete scene sculpted out of nothing but noise' },
];

const stage = createStage({
  bg: 0xf1f5f9,
  fov: 34,
  exposure: 1.06,
  fog: { color: 0xf1f5f9, density: 0.011 },
  beats: BEATS,
});
const { scene, camera } = stage;

// Photographic cyclorama studio lighting
scene.add(new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.25));
const key = new THREE.DirectionalLight(0xfffaf0, 2.0);
key.position.set(10, 18, 12);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -10;
key.shadow.camera.right = 10;
key.shadow.camera.top = 10;
key.shadow.camera.bottom = -10;
key.shadow.bias = -0.0005;
scene.add(key);

const rim = new THREE.DirectionalLight(0xc4b5fd, 0.85);
rim.position.set(-11, 9, -10);
scene.add(rim);

// Studio floor + turntable plinth
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(50, 50),
  new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.88 })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const turntable = new THREE.Group();
scene.add(turntable);

const plinth = new THREE.Mesh(
  new THREE.CylinderGeometry(4.4, 4.7, 0.45, 48),
  new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.05 })
);
plinth.position.y = 0.22;
plinth.receiveShadow = true;
plinth.castShadow = true;
turntable.add(plinth);

// Build target voxel sculpture: a charming coastal lighthouse on a rocky island over turquoise water!
const rng = makeRng(808);
const voxels = [];
const STEP = 0.42;

function addVox(gx, gy, gz, hex, layerRank = 1) {
  voxels.push({
    target: new THREE.Vector3(gx * STEP, 0.66 + gy * STEP, gz * STEP),
    noise: new THREE.Vector3((rng() - 0.5) * 8.2, 0.8 + rng() * 6.4, (rng() - 0.5) * 8.2),
    targetCol: new THREE.Color(hex),
    noiseCol: new THREE.Color().setHSL(rng(), 0.72, 0.56),
    layerRank,
    seed: rng(),
  });
}

// Water base (gy = 0)
for (let x = -6; x <= 6; x++) {
  for (let z = -6; z <= 6; z++) {
    const r = Math.hypot(x, z);
    if (r <= 6.2) {
      if (r > 3.6) {
        addVox(x, 0, z, (x + z) % 2 === 0 ? 0x38bdf8 : 0x0ea5e9, 0);
      } else {
        addVox(x, 0, z, 0x64748b, 0);
      }
    }
  }
}
// Rocky cliff & grass top (gy = 1..2)
for (let x = -3; x <= 3; x++) {
  for (let z = -3; z <= 3; z++) {
    const r = Math.hypot(x, z);
    if (r <= 3.3) addVox(x, 1, z, r > 2.4 ? 0x78716c : 0x4ade80, 0);
    if (r <= 2.3) addVox(x, 2, z, 0x22c55e, 1);
  }
}
// Lighthouse red-and-white striped tower (gy = 3..9)
for (let y = 3; y <= 9; y++) {
  const rad = y < 6 ? 1.35 : 1.05;
  const isRed = y % 2 === 1;
  for (let x = -1; x <= 1; x++) {
    for (let z = -1; z <= 1; z++) {
      if (Math.hypot(x, z) <= rad) {
        addVox(x, y, z, isRed ? 0xe11d48 : 0xf8fafc, 1);
      }
    }
  }
}
// Lantern room (gy = 10) & dark roof (gy = 11..12)
for (let x = -1; x <= 1; x++) {
  for (let z = -1; z <= 1; z++) {
    if (Math.abs(x) + Math.abs(z) <= 1) {
      addVox(x, 10, z, 0xfef08a, 2);
      addVox(x, 11, z, 0x1e293b, 2);
    }
  }
}
addVox(0, 12, 0, 0xf59e0b, 2);

// Little voxel pine tree & cottage beside lighthouse
addVox(-2, 2, 1, 0x78350f, 2);
addVox(-2, 3, 1, 0x15803d, 2);
addVox(-2, 4, 1, 0x16a34a, 2);
addVox(2, 2, 1, 0xfef3c7, 2);
addVox(2, 3, 1, 0xd97706, 2);

// Extra pure-noise stray voxels that dissolve away during denoising
for (let i = 0; i < 120; i++) {
  voxels.push({
    target: new THREE.Vector3((rng() - 0.5) * 6.5, 1.0 + rng() * 5.0, (rng() - 0.5) * 6.5),
    noise: new THREE.Vector3((rng() - 0.5) * 8.6, 0.8 + rng() * 6.6, (rng() - 0.5) * 8.6),
    targetCol: new THREE.Color(0x94a3b8),
    noiseCol: new THREE.Color().setHSL(rng(), 0.78, 0.58),
    layerRank: 3,
    isStray: true,
    seed: rng(),
  });
}

const voxGeo = new THREE.BoxGeometry(STEP * 0.94, STEP * 0.94, STEP * 0.94);
const voxMat = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.04 });
const inst = new THREE.InstancedMesh(voxGeo, voxMat, voxels.length);
inst.castShadow = true;
inst.receiveShadow = true;
turntable.add(inst);

// Lighthouse warm beacon light
const beaconLight = new THREE.PointLight(0xfef08a, 0, 10);
beaconLight.position.set(0, 0.66 + 10 * STEP, 0);
turntable.add(beaconLight);

const dummy = new THREE.Object3D();
const tmpCol = new THREE.Color();

const CAM_KEYS = [
  { t: 0.0, pos: [7.6, 6.2, 9.6], target: [0, 2.7, 0], fov: 35 },
  { t: 3.8, pos: [6.4, 5.4, 8.6], target: [0, 2.5, 0], fov: 34 },
  { t: 7.5, pos: [-5.8, 5.0, 8.4], target: [0, 2.6, 0], fov: 34 },
  { t: 11.2, pos: [4.8, 4.6, 8.2], target: [0, 2.6, 0], fov: 33 },
  { t: 15.0, pos: [7.2, 5.8, 9.4], target: [0, 2.5, 0], fov: 35 },
];

stage.mount((t) => {
  const cam = evalCamera(CAM_KEYS, t);
  camera.position.set(...cam.pos);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...cam.target);

  turntable.rotation.y = t * 0.28;

  // Denoising progression 0 (pure noise) -> 1 (crisp sculpture)
  const denoise = smootherstep(2.4, 10.6, t);

  for (let i = 0; i < voxels.length; i++) {
    const v = voxels[i];
    const localU = clamp((denoise - v.layerRank * 0.08 - v.seed * 0.14) / 0.55);
    const u = smootherstep(0, 1, localU);

    if (v.isStray) {
      const shrink = 1 - smoothstep(0.18, 0.72, denoise - v.seed * 0.15);
      dummy.position.copy(v.noise);
      dummy.position.y += Math.sin(t * 3 + v.seed * 20) * 0.25 * shrink;
      dummy.rotation.set(t * 1.2 + v.seed * 6, t * 0.9, 0);
      dummy.scale.setScalar(Math.max(0.001, shrink * 0.85));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, v.noiseCol);
    } else {
      dummy.position.lerpVectors(v.noise, v.target, u);
      const jitter = (1 - u) * 0.25;
      dummy.position.y += Math.sin(t * 3.5 + v.seed * 24) * jitter;
      dummy.rotation.set((1 - u) * (v.seed * 6 + t), (1 - u) * (v.seed * 5 - t), 0);
      dummy.scale.setScalar(lerp(0.75, 1.0, u));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      tmpCol.copy(v.noiseCol).lerp(v.targetCol, smoothstep(0.25, 0.92, u));
      inst.setColorAt(i, tmpCol);
    }
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;

  beaconLight.intensity = smoothstep(9.8, 11.2, t) * (4.5 + 1.5 * Math.sin(t * 6));
});
