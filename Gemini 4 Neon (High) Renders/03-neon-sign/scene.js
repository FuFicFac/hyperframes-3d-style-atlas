// 03 · Neon Sign (HIGH) — "What is a Token?" (Real Bent-Glass Neon, Hardware Mounts & Selective HDR Bloom)
import {
  THREE,
  createStage,
  makeBrickTextures,
  makeCanvasTexture,
  clamp,
  lerp,
  smoothstep,
  smootherstep,
  evalCamera,
} from './neon-stage.js';

const BEATS = [
  { t: 0.4, dur: 3.1, title: 'Words Split Into Pieces', sub: 'AI reads reusable subword chunks — not individual letters' },
  { t: 3.8, dur: 3.2, title: 'Subword Tokenization', sub: '"UNBELIEVABLE" breaks cleanly into three glowing tokens' },
  { t: 7.3, dur: 3.3, title: 'Every Token Maps to an ID', sub: 'Each glowing chunk becomes a unique vocabulary number' },
  { t: 10.9, dur: 3.7, title: 'Tokens Are the Currency', sub: 'Context windows, speed, and cost all count in tokens' },
];

const stage = createStage({
  bg: 0x090c14,
  fov: 36,
  exposure: 1.08,
  fog: { color: 0x090c14, density: 0.022 },
  env: true,
  envOptions: { warm: 0x22d3ee, cool: 0xf43f5e, floor: 0x0a0d16, intensity: 0.55 },
  bloom: { strength: 0.32, radius: 0.32, threshold: 1.25 },
  beats: BEATS,
});
const { scene, camera } = stage;

scene.add(new THREE.AmbientLight(0x1e293b, 0.65));
const streetLight = new THREE.DirectionalLight(0x64748b, 0.85);
streetLight.position.set(-7, 11, 9);
scene.add(streetLight);

// Weathered painted brick wall with mortar depth bump
const brick = makeBrickTextures({ brick: '#252b38', mortar: '#0e1118', seed: 303 });
brick.map.repeat.set(3.8, 2.4);
brick.bump.repeat.set(3.8, 2.4);
const wall = new THREE.Mesh(
  new THREE.PlaneGeometry(36, 22),
  new THREE.MeshStandardMaterial({
    map: brick.map,
    bumpMap: brick.bump,
    bumpScale: 0.24,
    roughness: 0.58,
    metalness: 0.12,
  })
);
wall.position.z = -0.42;
scene.add(wall);

// Rain-slicked dark concrete sill ledge underneath the sign that reflects the neon!
const sill = new THREE.Mesh(
  new THREE.BoxGeometry(24, 0.55, 2.2),
  new THREE.MeshStandardMaterial({ color: 0x161b26, roughness: 0.16, metalness: 0.45 })
);
sill.position.set(0, -3.55, 0.5);
scene.add(sill);

// Steel backing conduit grid + transformer box + standoff mounting brackets
const steelMat = new THREE.MeshStandardMaterial({ color: 0x272e3d, roughness: 0.36, metalness: 0.82 });
const rubberMat = new THREE.MeshStandardMaterial({ color: 0x0f1218, roughness: 0.9 });

[-2.8, 0.85, 2.8].forEach((y) => {
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 13.8, 12), steelMat);
  rail.rotation.z = Math.PI / 2;
  rail.position.set(0, y, -0.22);
  scene.add(rail);
});
[-5.9, -2.0, 2.0, 5.9].forEach((x) => {
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 6.4, 10), steelMat);
  post.position.set(x, 0, -0.24);
  scene.add(post);
});

// Wall-mounted high-voltage neon transformer box at top-right
const txBox = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.72, 0.45), steelMat);
txBox.position.set(6.45, 2.55, -0.2);
scene.add(txBox);

function neonFlicker(t, tOn, seed = 1) {
  if (t < tOn) return 0.05;
  const age = t - tOn;
  if (age < 0.58) {
    const step = Math.floor(age * 30);
    const h = Math.sin(step * 12.9898 + seed * 78.233) * 43758.5453;
    return h - Math.floor(h) > 0.36 ? 1.0 : 0.1;
  }
  return 0.96 + 0.04 * Math.sin(t * 19 + seed);
}

function makeNeonTube(curve, colorHex, radius = 0.072) {
  const g = new THREE.Group();
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: colorHex,
    emissiveIntensity: 3.4,
    roughness: 0.12,
    metalness: 0.05,
  });
  const glassSheen = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 48, radius * 1.32, 12, false),
    new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const core = new THREE.Mesh(new THREE.TubeGeometry(curve, 52, radius, 12, false), coreMat);
  // Standoff brackets & black rubber electrode boots at endpoints
  const p0 = curve.getPoint(0);
  const p1 = curve.getPoint(1);
  [p0, p1].forEach((pt) => {
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.45, radius * 1.45, 0.22, 10), rubberMat);
    boot.rotation.x = Math.PI / 2;
    boot.position.set(pt.x, pt.y, pt.z - 0.14);
    g.add(boot);
  });
  g.add(core, glassSheen);
  g.userData = {
    setPower(p) {
      coreMat.emissiveIntensity = p * 3.6;
      coreMat.color.setHex(p > 0.28 ? 0xffffff : 0x334155);
      glassSheen.material.opacity = p * 0.28;
    },
  };
  return g;
}

function roundedRectCurve(w, h, r, z = 0.14) {
  const hw = w / 2;
  const hh = h / 2;
  const pts = [];
  const seg = 6;
  const corners = [
    [hw - r, hh - r, 0, Math.PI / 2],
    [-hw + r, hh - r, Math.PI / 2, Math.PI],
    [-hw + r, -hh + r, Math.PI, Math.PI * 1.5],
    [hw - r, -hh + r, Math.PI * 1.5, Math.PI * 2],
  ];
  for (const [cx, cy, a0, a1] of corners) {
    for (let i = 0; i <= seg; i++) {
      const a = lerp(a0, a1, i / seg);
      pts.push(new THREE.Vector3(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z));
    }
  }
  pts.push(pts[0].clone());
  return new THREE.CatmullRomCurve3(pts, false);
}

// High-contrast double-layer neon tube typography (white hot core + colored glass bloom)
function makeNeonSignText(text, colorHex, w = 3.2, h = 1.25) {
  const cssCol = '#' + colorHex.toString(16).padStart(6, '0');
  const tex = makeCanvasTexture(768, 300, (ctx, cw, ch) => {
    ctx.clearRect(0, 0, cw, ch);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 138px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
    ctx.shadowColor = cssCol;
    ctx.shadowBlur = 38;
    ctx.strokeStyle = cssCol;
    ctx.lineWidth = 18;
    ctx.strokeText(text, cw / 2, ch / 2);
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, cw / 2, ch / 2);
  });
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.z = 0.2;
  return { mesh, mat };
}

// Outer double-tube marquee border
const outerFrame = makeNeonTube(roundedRectCurve(12.6, 6.2, 0.58, 0.1), 0x22d3ee, 0.068);
scene.add(outerFrame);

// Header mini-tube "TOKENIZER"
const headerPlate = makeNeonSignText('TOKENIZER · BPE', 0x38bdf8, 4.4, 0.72);
headerPlate.mesh.position.set(0, 2.55, 0.18);
scene.add(headerPlate.mesh);

const tokenSpecs = [
  { word: 'UN', id: '#1942', x: -3.75, w: 2.45, col: 0x22d3ee, on: 0.6, idOn: 7.3 },
  { word: 'BELIEV', id: '#8820', x: 0.0, w: 3.9, col: 0xf43f5e, on: 0.95, idOn: 7.8 },
  { word: 'ABLE', id: '#0417', x: 3.75, w: 2.75, col: 0xfbbf24, on: 1.3, idOn: 8.3 },
];

const tokenGroups = tokenSpecs.map((sp, idx) => {
  const g = new THREE.Group();
  g.position.set(sp.x, 0.8, 0);

  const frame = makeNeonTube(roundedRectCurve(sp.w, 1.85, 0.28, 0.15), sp.col, 0.072);
  g.add(frame);

  const wordPlate = makeNeonSignText(sp.word, sp.col, sp.w * 0.94, 1.15);
  g.add(wordPlate.mesh);

  // Curved glass jumper down to ID badge
  const wireCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.96, 0.15),
    new THREE.Vector3(0, -1.42, 0.28),
    new THREE.Vector3(0, -1.92, 0.15),
  ]);
  const wire = makeNeonTube(wireCurve, 0xc084fc, 0.048);
  g.add(wire);

  const idGroup = new THREE.Group();
  idGroup.position.set(0, -2.48, 0);
  const idFrame = makeNeonTube(roundedRectCurve(sp.w * 0.86, 1.12, 0.24, 0.15), 0xa855f7, 0.058);
  const idPlate = makeNeonSignText(sp.id, 0xe879f9, sp.w * 0.82, 0.86);
  idGroup.add(idFrame, idPlate.mesh);
  g.add(idGroup);

  const light = new THREE.PointLight(sp.col, 0, 11);
  light.position.set(0, 0.15, 1.55);
  g.add(light);

  const idLight = new THREE.PointLight(0xc084fc, 0, 8.5);
  idLight.position.set(0, -2.48, 1.45);
  g.add(idLight);

  scene.add(g);
  return { sp, idx, g, frame, wordPlate, wire, idFrame, idPlate, light, idLight };
});

// Electric magenta vertical slice bars
const sliceBars = [-1.96, 1.98].map((x) => {
  const c = new THREE.CatmullRomCurve3([
    new THREE.Vector3(x, 2.05, 0.28),
    new THREE.Vector3(x, -0.45, 0.28),
  ]);
  const tube = makeNeonTube(c, 0xec4899, 0.058);
  scene.add(tube);
  return tube;
});

const CAM_KEYS = [
  { t: 0.0, pos: [0.0, 0.2, 13.8], target: [0, 0.05, 0], fov: 36 },
  { t: 3.6, pos: [-2.4, 0.55, 11.2], target: [-0.4, 0.45, 0], fov: 35 },
  { t: 7.4, pos: [2.2, -0.35, 11.4], target: [0.2, -0.35, 0], fov: 35 },
  { t: 11.0, pos: [0.0, 0.1, 13.2], target: [0, -0.05, 0], fov: 36 },
  { t: 15.0, pos: [1.3, 0.3, 14.0], target: [0, -0.05, 0], fov: 36 },
];

stage.mount((t) => {
  const cam = evalCamera(CAM_KEYS, t);
  camera.position.set(...cam.pos);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...cam.target);

  const frameP = neonFlicker(t, 0.3, 11);
  outerFrame.userData.setPower(frameP * (0.7 + 0.3 * smoothstep(10.5, 11.4, t)));
  headerPlate.mat.opacity = frameP;

  const splitU = smootherstep(3.8, 5.1, t);

  tokenGroups.forEach((tg) => {
    const pWord = neonFlicker(t, tg.sp.on, 21 + tg.idx * 7);
    tg.frame.userData.setPower(pWord);
    tg.wordPlate.mat.opacity = pWord;
    tg.light.intensity = pWord * 8.5;

    tg.g.position.x = lerp(tg.sp.x * 0.78, tg.sp.x, splitU);

    const pId = neonFlicker(t, tg.sp.idOn, 51 + tg.idx * 9);
    tg.wire.userData.setPower(pId);
    tg.idFrame.userData.setPower(pId);
    tg.idPlate.mat.opacity = pId;
    tg.idLight.intensity = pId * 6.0;
  });

  const sliceP = smoothstep(3.8, 4.2, t) * (1 - 0.55 * smoothstep(6.7, 7.4, t));
  sliceBars.forEach((sb, i) => {
    sb.userData.setPower(sliceP * neonFlicker(t, 3.8 + i * 0.12, 90 + i));
  });
});
