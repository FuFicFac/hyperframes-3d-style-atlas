// 08 · Voxel Studio — Gemini 4 Carbon (High)
// "How AI makes an image" (diffusion = step-by-step denoising) in the Voxel Studio style.
// 2,500+ crisp studio voxels resolving a Japanese Pagoda, Torii Gate, Sakura Trees & Arched Koi Bridge on a warm-slate cyclorama!
import {
  THREE,
  initCarbonStage,
  createPrng,
  paintTexture,
  clamp,
  mix,
  smooth,
  quintic,
  sampleCamera,
} from './carbon-core.js';

const CHAPTERS = [
  { t: 0.4, dur: 3.1, title: 'Step 0 · Gaussian Static', sub: 'Generation begins with a 3D cube of pure random noise' },
  { t: 3.8, dur: 3.2, title: 'Low-Frequency Silhouettes', sub: 'Your prompt pulls coarse masses of color out of the static' },
  { t: 7.3, dur: 3.4, title: 'Denoising Sweep', sub: 'Each pass strips away static and locks crisp voxel architecture' },
  { t: 11.0, dur: 3.6, title: 'Fully Resolved Sculpture', sub: 'Pagoda, sakura blossoms, and koi bridge spin in studio light' },
];

const { scene, camera, start } = initCarbonStage({
  bg: 0xcbd5e1,
  fov: 32,
  exposure: 0.98,
  fog: { color: 0xcbd5e1, density: 0.009 },
  ibl: { top: 0xffffff, key: 0xfff3db, fill: 0xbae6fd, ground: 0x64748b, gain: 0.62 },
  chapters: CHAPTERS,
});

scene.add(new THREE.HemisphereLight(0xf8fafc, 0x94a3b8, 1.05));
const key = new THREE.DirectionalLight(0xfffaf0, 2.15);
key.position.set(11, 18, 12);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -10;
key.shadow.camera.right = 10;
key.shadow.camera.top = 10;
key.shadow.camera.bottom = -10;
key.shadow.bias = -0.0004;
scene.add(key);

const rim = new THREE.DirectionalLight(0x93c5fd, 0.85);
rim.position.set(-11, 9, -10);
scene.add(rim);

// Warm-slate photographic cyclorama floor (zero white blowout!)
const cove = new THREE.Mesh(
  new THREE.PlaneGeometry(64, 64),
  new THREE.MeshStandardMaterial({ color: 0xc4cfdd, roughness: 0.86 })
);
cove.rotation.x = -Math.PI / 2;
cove.receiveShadow = true;
scene.add(cove);

const rig = new THREE.Group();
scene.add(rig);

// Brushed charcoal-and-brass photographic turntable plinth
const dialTopTex = paintTexture(1024, 1024, (ctx, w, h) => {
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.47, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const r0 = i % 6 === 0 ? w * 0.425 : w * 0.45;
    ctx.strokeStyle = i % 6 === 0 ? '#facc15' : '#94a3b8';
    ctx.lineWidth = i % 6 === 0 ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(w / 2 + Math.cos(a) * r0, h / 2 + Math.sin(a) * r0);
    ctx.lineTo(w / 2 + Math.cos(a) * (w * 0.47), h / 2 + Math.sin(a) * (w * 0.47));
    ctx.stroke();
  }
});
const turntable = new THREE.Mesh(
  new THREE.CylinderGeometry(5.35, 5.55, 0.36, 64),
  [
    new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.28, metalness: 0.85 }),
    new THREE.MeshStandardMaterial({ map: dialTopTex, roughness: 0.55 }),
    new THREE.MeshStandardMaterial({ color: 0x0f172a }),
  ]
);
turntable.position.y = 0.18;
turntable.receiveShadow = true;
turntable.castShadow = true;
rig.add(turntable);

// Build 2,500+ Voxel Japanese Pagoda, Koi Canal, Arched Bridge & Pink Sakura Island!
const rng = createPrng(80808);
const voxels = [];
const U = 0.31;

function put(gx, gy, gz, hex, stageRank = 1) {
  voxels.push({
    goal: new THREE.Vector3(gx * U, 0.52 + gy * U, gz * U),
    staticPos: new THREE.Vector3((rng() - 0.5) * 7.8, 1.0 + rng() * 6.4, (rng() - 0.5) * 7.8),
    goalCol: new THREE.Color(hex),
    staticCol: new THREE.Color().setHSL(rng(), 0.75, 0.58),
    stageRank,
    jitterSeed: rng(),
  });
}

// 1. Circular garden base with diagonal turquoise koi stream + moss banks
for (let x = -12; x <= 12; x++) {
  for (let z = -12; z <= 12; z++) {
    const r = Math.hypot(x, z);
    if (r > 12.2) continue;
    const inStream = Math.abs(x + z * 0.65 - 2.5) < 2.2;
    if (inStream) {
      const isKoi = (x * 7 + z * 13) % 19 === 0;
      put(x, 0, z, isKoi ? 0xf97316 : (x + z) % 2 === 0 ? 0x0ea5e9 : 0x0284c7, 0);
    } else {
      put(x, 0, z, r > 11.1 ? 0x475569 : 0x64748b, 0);
      if (r <= 11.0) put(x, 1, z, (x + z) % 2 === 0 ? 0x52b788 : 0x40916c, 0);
    }
  }
}

// 2. Arched Vermilion Bridge over the Koi Stream
for (let s = -3; s <= 3; s++) {
  const bx = 2 + s;
  const bz = Math.round((2.5 - bx) / 0.65);
  const archY = 2 + (3 - Math.abs(s) > 1 ? 1 : 0);
  for (let w = -1; w <= 1; w++) {
    put(bx, archY, bz + w, 0xd62828, 2);
  }
  put(bx, archY + 1, bz - 1, 0xf77f00, 2);
  put(bx, archY + 1, bz + 1, 0xf77f00, 2);
}

// 3. Three-Tiered Japanese Pagoda Shrine on Left Terrace (cx = -3, cz = -2)
const px = -3, pz = -2;
for (let dx = -4; dx <= 4; dx++) {
  for (let dz = -4; dz <= 4; dz++) {
    put(px + dx, 2, pz + dz, Math.abs(dx) === 4 || Math.abs(dz) === 4 ? 0x94a3b8 : 0xe2e8f0, 1);
  }
}
const tiers = [
  { y0: 3, wallR: 2, roofR: 4 },
  { y0: 7, wallR: 2, roofR: 3 },
  { y0: 11, wallR: 1, roofR: 2 },
];
for (const tr of tiers) {
  for (let y = tr.y0; y <= tr.y0 + 2; y++) {
    for (let dx = -tr.wallR; dx <= tr.wallR; dx++) {
      for (let dz = -tr.wallR; dz <= tr.wallR; dz++) {
        if (Math.abs(dx) === tr.wallR || Math.abs(dz) === tr.wallR) {
          const isCorner = Math.abs(dx) === tr.wallR && Math.abs(dz) === tr.wallR;
          put(px + dx, y, pz + dz, isCorner ? 0xb91c1c : 0xfef3c7, 1);
        }
      }
    }
  }
  // Swept dark-slate pagoda roof eaves with upturned corners!
  const ry = tr.y0 + 3;
  for (let dx = -tr.roofR; dx <= tr.roofR; dx++) {
    for (let dz = -tr.roofR; dz <= tr.roofR; dz++) {
      const tip = Math.abs(dx) === tr.roofR && Math.abs(dz) === tr.roofR;
      put(px + dx, ry + (tip ? 1 : 0), pz + dz, tip ? 0xfacc15 : 0x1e293b, 1);
    }
  }
}
// Golden spire finial
for (let y = 15; y <= 18; y++) put(px, y, pz, 0xfacc15, 2);

// 4. Blooming Pink Sakura Cherry-Blossom Trees!
[[4, 2, -5], [-7, 2, 4], [6, 2, 5]].forEach(([tx, ty, tz]) => {
  for (let h = 0; h < 4; h++) put(tx, ty + h, tz, 0x5c3a21, 2);
  for (let dx = -2; dx <= 2; dx++) {
    for (let dy = 3; dy <= 6; dy++) {
      for (let dz = -2; dz <= 2; dz++) {
        if (Math.hypot(dx, (dy - 4.5) * 1.3, dz) <= 2.35 && rng() > 0.22) {
          put(tx + dx, ty + dy, tz + dz, (dx + dy + dz) % 2 === 0 ? 0xf472b6 : 0xfbcfe8, 2);
        }
      }
    }
  }
});

// 5. Stray pure-static voxels that evaporate as denoising completes
for (let i = 0; i < 220; i++) {
  voxels.push({
    goal: new THREE.Vector3(0, 2, 0),
    staticPos: new THREE.Vector3((rng() - 0.5) * 8.6, 0.8 + rng() * 6.8, (rng() - 0.5) * 8.6),
    goalCol: new THREE.Color(0x94a3b8),
    staticCol: new THREE.Color().setHSL(rng(), 0.82, 0.6),
    stageRank: 3,
    stray: true,
    jitterSeed: rng(),
  });
}

const voxGeo = new THREE.BoxGeometry(U * 0.93, U * 0.93, U * 0.93);
const voxMat = new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.04 });
const mesh = new THREE.InstancedMesh(voxGeo, voxMat, voxels.length);
mesh.castShadow = true;
mesh.receiveShadow = true;
rig.add(mesh);

// Visible Denoising Laser Scan Ring sweeping vertically during Beat 2–3!
const scanRingMat = new THREE.MeshBasicMaterial({ color: 0xec4899, transparent: true, opacity: 0.0 });
const scanRing = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.045, 10, 64), scanRingMat);
scanRing.rotation.x = Math.PI / 2;
rig.add(scanRing);

const dummy = new THREE.Object3D();
const cTmp = new THREE.Color();

const SHOTS = [
  { t: 0.0, eye: [9.4, 7.4, 11.8], look: [0, 2.7, 0], fov: 33 },
  { t: 3.8, eye: [7.8, 6.0, 10.4], look: [0, 2.6, 0], fov: 32 },
  { t: 7.5, eye: [-7.4, 5.8, 10.2], look: [0, 2.7, 0], fov: 32 },
  { t: 11.2, eye: [6.6, 5.4, 10.0], look: [-0.4, 2.6, 0], fov: 32 },
  { t: 15.0, eye: [8.8, 6.8, 11.6], look: [-0.2, 2.6, 0], fov: 33 },
];

start((t) => {
  const shot = sampleCamera(SHOTS, t);
  camera.position.set(...shot.eye);
  camera.fov = shot.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...shot.look);

  rig.rotation.y = t * 0.3;
  const denoise = quintic(2.0, 10.4, t);

  // Sweep denoising ring upward
  const sweepActive = smooth(2.2, 2.8, t) * (1 - smooth(10.0, 10.8, t));
  scanRing.position.y = mix(0.5, 6.6, (t * 0.42) % 1);
  scanRingMat.opacity = sweepActive * 0.65;

  for (let i = 0; i < voxels.length; i++) {
    const v = voxels[i];
    if (v.stray) {
      const fade = 1 - smooth(0.15, 0.72, denoise - v.jitterSeed * 0.14);
      dummy.position.copy(v.staticPos);
      dummy.position.y += Math.sin(t * 3.2 + v.jitterSeed * 18) * 0.24 * fade;
      dummy.rotation.set(t + v.jitterSeed * 6, t * 0.8, 0);
      dummy.scale.setScalar(Math.max(0.001, fade * 0.85));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, v.staticCol);
    } else {
      const u = quintic(0, 1, clamp((denoise - v.stageRank * 0.08 - v.jitterSeed * 0.14) / 0.54));
      dummy.position.lerpVectors(v.staticPos, v.goal, u);
      dummy.position.y += Math.sin(t * 3.6 + v.jitterSeed * 20) * (1 - u) * 0.25;
      dummy.rotation.set((1 - u) * (v.jitterSeed * 6 + t), (1 - u) * (v.jitterSeed * 5 - t), 0);
      dummy.scale.setScalar(mix(0.74, 1.0, u));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      cTmp.copy(v.staticCol).lerp(v.goalCol, smooth(0.22, 0.9, u));
      mesh.setColorAt(i, cTmp);
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
});
