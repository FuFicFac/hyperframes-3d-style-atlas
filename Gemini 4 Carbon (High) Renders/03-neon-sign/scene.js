// 03 · Neon Sign — Gemini 4 Carbon (High)
// "Glass-tube neon on a dark painted brick wall at night" — "What is a token?"
// Built with REAL 3D vector-stroke bent glass neon glyph tubes (TubeGeometry), porcelain standoffs & wet asphalt reflection!
import {
  THREE,
  initCarbonStage,
  createPrng,
  paintTexture,
  paintNormalMap,
  clamp,
  mix,
  smooth,
  quintic,
  sampleCamera,
} from './carbon-core.js';

const CHAPTERS = [
  { t: 0.4, dur: 3.1, title: 'One Word on the Wall', sub: '"SMARTEST" glows as continuous bent glass neon tubing' },
  { t: 3.8, dur: 3.2, title: 'Sliced Into Subwords', sub: 'Motorized rails part the root "SMART" from suffix "EST"' },
  { t: 7.3, dur: 3.3, title: 'Vocabulary Token IDs', sub: 'Each subword lights up its integer ID: [1408] + [0392]' },
  { t: 10.9, dur: 3.7, title: 'Reusable Building Blocks', sub: 'Swap "EST" for "ING" [0215] — tokens recombine endlessly' },
];

const { scene, camera, start } = initCarbonStage({
  bg: 0x07090e,
  fov: 33,
  exposure: 1.02,
  fog: { color: 0x07090e, density: 0.02 },
  ibl: { top: 0x22d3ee, key: 0xf43f5e, fill: 0xfbbf24, ground: 0x05070b, gain: 0.45 },
  bloom: { strength: 0.34, radius: 0.32, threshold: 1.35 },
  chapters: CHAPTERS,
});

scene.add(new THREE.AmbientLight(0x1e293b, 0.55));
const moonRim = new THREE.DirectionalLight(0x64748b, 0.75);
moonRim.position.set(-8, 12, 10);
scene.add(moonRim);

// Dark painted brick wall with true Sobel NormalMap mortar grooves
const rng = createPrng(30303);
const brickAlbedo = paintTexture(1024, 1024, (ctx, w, h) => {
  ctx.fillStyle = '#0d1017';
  ctx.fillRect(0, 0, w, h);
  const rows = 18, cols = 8;
  const rh = h / rows, cw = w / cols, gap = 7;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + off + gap / 2, y = r * rh + gap / 2;
      const v = 28 + Math.floor((rng() - 0.5) * 14);
      ctx.fillStyle = `rgb(${v},${v + 4},${v + 12})`;
      ctx.fillRect(x, y, cw - gap, rh - gap);
    }
  }
}, { repeat: [3.6, 2.3] });

const brickNorm = paintNormalMap(512, 512, (ctx, w, h) => {
  ctx.fillStyle = '#141414';
  ctx.fillRect(0, 0, w, h);
  const rows = 18, cols = 8;
  const rh = h / rows, cw = w / cols, gap = 4;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const shade = Math.floor(195 + (rng() - 0.5) * 35);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(c * cw + off + gap / 2, r * rh + gap / 2, cw - gap, rh - gap);
    }
  }
}, { strength: 2.6, repeat: [3.6, 2.3] });

const wall = new THREE.Mesh(
  new THREE.PlaneGeometry(34, 20),
  new THREE.MeshStandardMaterial({ map: brickAlbedo, normalMap: brickNorm, roughness: 0.56, metalness: 0.12 })
);
wall.position.z = -0.42;
scene.add(wall);

// Rain-wet dark asphalt & stone sill catching colored specular neon spill below
const wetLedge = new THREE.Mesh(
  new THREE.BoxGeometry(26, 0.5, 3.2),
  new THREE.MeshStandardMaterial({ color: 0x0f131c, roughness: 0.12, metalness: 0.55 })
);
wetLedge.position.set(0, -3.55, 0.9);
scene.add(wetLedge);

// Industrial steel sign cage & motorized horizontal guide tracks
const cageSteel = new THREE.MeshStandardMaterial({ color: 0x262d3d, roughness: 0.34, metalness: 0.85 });
const bootMat = new THREE.MeshStandardMaterial({ color: 0x0c0e14, roughness: 0.88 });

[-2.65, 0.95, 2.35].forEach((y) => {
  const bar = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.09, 0.12), cageSteel);
  bar.position.set(0, y, -0.24);
  scene.add(bar);
});
[-6.2, -2.2, 2.2, 6.2].forEach((x) => {
  const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 5.8, 10), cageSteel);
  strut.position.set(x, -0.15, -0.28);
  scene.add(strut);
});

// Vector stroke font for REAL 3D bent-glass neon letters & digits!
const GLYPHS = {
  S: [[[0.85, 0.85], [0.2, 0.95], [0.1, 0.65], [0.85, 0.38], [0.85, 0.08], [0.15, 0.08]]],
  M: [[[0.1, 0.05], [0.1, 0.95], [0.5, 0.42], [0.9, 0.95], [0.9, 0.05]]],
  A: [[[0.1, 0.05], [0.5, 0.95], [0.9, 0.05]], [[0.24, 0.38], [0.76, 0.38]]],
  R: [[[0.15, 0.05], [0.15, 0.95], [0.78, 0.92], [0.82, 0.56], [0.15, 0.5]], [[0.48, 0.5], [0.88, 0.05]]],
  T: [[[0.08, 0.93], [0.92, 0.93]], [[0.5, 0.93], [0.5, 0.05]]],
  E: [[[0.85, 0.93], [0.15, 0.93], [0.15, 0.07], [0.85, 0.07]], [[0.15, 0.5], [0.72, 0.5]]],
  I: [[[0.25, 0.93], [0.75, 0.93]], [[0.5, 0.93], [0.5, 0.07]], [[0.25, 0.07], [0.75, 0.07]]],
  N: [[[0.14, 0.06], [0.14, 0.94], [0.86, 0.06], [0.86, 0.94]]],
  G: [[[0.86, 0.78], [0.5, 0.95], [0.12, 0.72], [0.12, 0.25], [0.5, 0.06], [0.88, 0.24], [0.88, 0.48], [0.52, 0.48]]],
  '0': [[[0.5, 0.94], [0.15, 0.72], [0.15, 0.28], [0.5, 0.06], [0.85, 0.28], [0.85, 0.72], [0.5, 0.94]]],
  '1': [[[0.28, 0.76], [0.52, 0.94], [0.52, 0.06]], [[0.24, 0.06], [0.8, 0.06]]],
  '2': [[[0.15, 0.74], [0.5, 0.94], [0.85, 0.74], [0.8, 0.48], [0.14, 0.07], [0.88, 0.07]]],
  '3': [[[0.16, 0.84], [0.55, 0.94], [0.84, 0.72], [0.46, 0.52], [0.86, 0.28], [0.5, 0.06], [0.15, 0.18]]],
  '4': [[[0.72, 0.06], [0.72, 0.94], [0.12, 0.34], [0.9, 0.34]]],
  '5': [[[0.85, 0.93], [0.18, 0.93], [0.16, 0.54], [0.78, 0.5], [0.84, 0.18], [0.46, 0.06], [0.14, 0.16]]],
  '8': [[[0.5, 0.52], [0.18, 0.74], [0.5, 0.94], [0.82, 0.74], [0.5, 0.52], [0.15, 0.26], [0.5, 0.06], [0.85, 0.26], [0.5, 0.52]]],
  '9': [[[0.84, 0.52], [0.48, 0.44], [0.16, 0.68], [0.5, 0.94], [0.84, 0.72], [0.84, 0.22], [0.46, 0.06], [0.18, 0.16]]],
  '#': [[[0.32, 0.08], [0.38, 0.92]], [[0.64, 0.08], [0.7, 0.92]], [[0.12, 0.36], [0.88, 0.36]], [[0.12, 0.66], [0.88, 0.66]]],
};

function buildTubeGroup(strokes, colorHex, radius = 0.055) {
  const grp = new THREE.Group();
  const plasmaMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: colorHex,
    emissiveIntensity: 2.8,
    roughness: 0.15,
  });
  const auraMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (const pts of strokes) {
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.25);
    const segs = Math.max(16, pts.length * 10);
    grp.add(new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, 10, false), plasmaMat));
    grp.add(new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius * 2.1, 8, false), auraMat));
    [pts[0], pts[pts.length - 1]].forEach((endPt) => {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.45, radius * 1.45, 0.22, 8), bootMat);
      cap.rotation.x = Math.PI / 2;
      cap.position.set(endPt.x, endPt.y, endPt.z - 0.13);
      grp.add(cap);
    });
  }
  grp.userData.setGlow = (p) => {
    plasmaMat.emissiveIntensity = p * 3.1;
    plasmaMat.color.setHex(p > 0.25 ? 0xffffff : 0x293242);
    auraMat.opacity = p * 0.26;
  };
  return grp;
}

function makeNeonWord(text, colorHex, charW = 0.78, charH = 1.15, gap = 0.2, radius = 0.052) {
  const strokes = [];
  const totalW = text.length * charW + (text.length - 1) * gap;
  const xStart = -totalW / 2;
  for (let i = 0; i < text.length; i++) {
    const def = GLYPHS[text[i]];
    if (!def) continue;
    const ox = xStart + i * (charW + gap);
    for (const poly of def) {
      strokes.push(poly.map(([u, v]) => new THREE.Vector3(ox + u * charW, (v - 0.5) * charH, 0.16)));
    }
  }
  return buildTubeGroup(strokes, colorHex, radius);
}

function makeBoxStrokes(w, h, r = 0.24, z = 0.12) {
  const hw = w / 2, hh = h / 2;
  const pts = [];
  const corners = [
    [hw - r, hh - r, 0, Math.PI / 2],
    [-hw + r, hh - r, Math.PI / 2, Math.PI],
    [-hw + r, -hh + r, Math.PI, Math.PI * 1.5],
    [hw - r, -hh + r, Math.PI * 1.5, Math.PI * 2],
  ];
  for (const [cx, cy, a0, a1] of corners) {
    for (let k = 0; k <= 5; k++) {
      const a = mix(a0, a1, k / 5);
      pts.push(new THREE.Vector3(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z));
    }
  }
  pts.push(pts[0].clone());
  return [pts];
}

function starterFlicker(t, tOn, seed) {
  if (t < tOn) return 0.04;
  const dt = t - tOn;
  if (dt < 0.52) {
    const k = Math.floor(dt * 30);
    const v = Math.sin(k * 19.19 + seed * 73.7) * 43758.54;
    return v - Math.floor(v) > 0.35 ? 1.0 : 0.1;
  }
  return 0.97 + 0.03 * Math.sin(t * 21 + seed);
}

// Outer sign border
const outerSign = buildTubeGroup(makeBoxStrokes(13.2, 6.2, 0.52, 0.08), 0x38bdf8, 0.06);
scene.add(outerSign);

// Module 1 (Left Root Token): "SMART" + ID "#1408"
const modSmart = new THREE.Group();
const smartWord = makeNeonWord('SMART', 0x22d3ee, 0.72, 1.15, 0.16, 0.052);
const smartBox = buildTubeGroup(makeBoxStrokes(4.95, 1.85, 0.25, 0.14), 0x22d3ee, 0.052);
const smartJumper = buildTubeGroup([[new THREE.Vector3(0, -0.94, 0.14), new THREE.Vector3(0, -1.78, 0.14)]], 0xa855f7, 0.042);
const smartIdBox = buildTubeGroup(makeBoxStrokes(3.6, 1.05, 0.2, 0.14), 0xa855f7, 0.045);
smartIdBox.position.y = -2.32;
const smartIdTxt = makeNeonWord('#1408', 0xe879f9, 0.48, 0.64, 0.12, 0.038);
smartIdTxt.position.y = -2.32;
const smartLight = new THREE.PointLight(0x22d3ee, 0, 11);
smartLight.position.set(0, 0, 1.6);
modSmart.add(smartWord, smartBox, smartJumper, smartIdBox, smartIdTxt, smartLight);
modSmart.position.y = 0.95;
scene.add(modSmart);

// Module 2 (Suffix A): "EST" + ID "#0392"
const modEst = new THREE.Group();
const estWord = makeNeonWord('EST', 0xf43f5e, 0.72, 1.15, 0.16, 0.052);
const estBox = buildTubeGroup(makeBoxStrokes(3.15, 1.85, 0.25, 0.14), 0xf43f5e, 0.052);
const estJumper = buildTubeGroup([[new THREE.Vector3(0, -0.94, 0.14), new THREE.Vector3(0, -1.78, 0.14)]], 0xfb7185, 0.042);
const estIdBox = buildTubeGroup(makeBoxStrokes(3.1, 1.05, 0.2, 0.14), 0xf43f5e, 0.045);
estIdBox.position.y = -2.32;
const estIdTxt = makeNeonWord('#0392', 0xfda4af, 0.46, 0.64, 0.11, 0.038);
estIdTxt.position.y = -2.32;
const estLight = new THREE.PointLight(0xf43f5e, 0, 10);
estLight.position.set(0, 0, 1.6);
modEst.add(estWord, estBox, estJumper, estIdBox, estIdTxt, estLight);
modEst.position.y = 0.95;
scene.add(modEst);

// Module 3 (Swappable Suffix B in Beat 4!): "ING" + ID "#0215"
const modIng = new THREE.Group();
const ingWord = makeNeonWord('ING', 0xfacc15, 0.72, 1.15, 0.16, 0.052);
const ingBox = buildTubeGroup(makeBoxStrokes(3.15, 1.85, 0.25, 0.14), 0xfacc15, 0.052);
const ingJumper = buildTubeGroup([[new THREE.Vector3(0, -0.94, 0.14), new THREE.Vector3(0, -1.78, 0.14)]], 0xfde047, 0.042);
const ingIdBox = buildTubeGroup(makeBoxStrokes(3.1, 1.05, 0.2, 0.14), 0xfacc15, 0.045);
ingIdBox.position.y = -2.32;
const ingIdTxt = makeNeonWord('#0215', 0xfef08a, 0.46, 0.64, 0.11, 0.038);
ingIdTxt.position.y = -2.32;
const ingLight = new THREE.PointLight(0xfacc15, 0, 10);
ingLight.position.set(0, 0, 1.6);
modIng.add(ingWord, ingBox, ingJumper, ingIdBox, ingIdTxt, ingLight);
modIng.position.y = 0.95;
scene.add(modIng);

const SHOTS = [
  { t: 0.0, eye: [0.0, 0.15, 13.6], look: [0, 0.1, 0], fov: 34 },
  { t: 3.6, eye: [-1.8, 0.45, 11.8], look: [-0.2, 0.35, 0], fov: 33 },
  { t: 7.4, eye: [1.6, -0.3, 12.0], look: [0.1, -0.25, 0], fov: 33 },
  { t: 11.0, eye: [0.4, 0.15, 13.2], look: [0, 0.0, 0], fov: 34 },
  { t: 15.0, eye: [-0.8, 0.25, 13.8], look: [0, 0.0, 0], fov: 35 },
];

start((t) => {
  const shot = sampleCamera(SHOTS, t);
  camera.position.set(...shot.eye);
  camera.fov = shot.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...shot.look);

  outerSign.userData.setGlow(starterFlicker(t, 0.25, 3) * 0.85);

  // Beat 1: SMART + EST sit flush together spelling "SMARTEST"
  // Beat 2: Rails slide apart cleanly; Beat 4: EST slides right/dims while ING glides in!
  const partU = quintic(3.8, 5.0, t);
  const swapU = quintic(10.9, 12.1, t);

  modSmart.position.x = mix(-1.42, -2.35, partU);
  modEst.position.x = mix(2.12, 2.55, partU) + swapU * 5.2;
  modIng.position.x = mix(7.6, 2.55, swapU);
  modEst.visible = swapU < 0.96;
  modIng.visible = swapU > 0.04;

  const pWord = starterFlicker(t, 0.5, 11);
  const pBox = starterFlicker(t, 3.85, 22) * smooth(3.8, 4.1, t);
  const pId = starterFlicker(t, 7.35, 33) * smooth(7.3, 7.6, t);

  // In Beat 1 both halves glow warm cyan-white together, then shift to distinct token colors on split
  smartWord.userData.setGlow(pWord);
  smartBox.userData.setGlow(pBox);
  smartJumper.userData.setGlow(pId);
  smartIdBox.userData.setGlow(pId);
  smartIdTxt.userData.setGlow(pId);
  smartLight.intensity = pWord * 8.5;

  const estAlive = 1 - smooth(10.9, 11.6, t);
  estWord.userData.setGlow(pWord * estAlive);
  estBox.userData.setGlow(pBox * estAlive);
  estJumper.userData.setGlow(pId * estAlive);
  estIdBox.userData.setGlow(pId * estAlive);
  estIdTxt.userData.setGlow(pId * estAlive);
  estLight.intensity = pWord * estAlive * 7.5;

  const ingAlive = starterFlicker(t, 11.1, 44) * smooth(11.0, 11.4, t);
  ingWord.userData.setGlow(ingAlive);
  ingBox.userData.setGlow(ingAlive);
  ingJumper.userData.setGlow(ingAlive);
  ingIdBox.userData.setGlow(ingAlive);
  ingIdTxt.userData.setGlow(ingAlive);
  ingLight.intensity = ingAlive * 8.0;
});
