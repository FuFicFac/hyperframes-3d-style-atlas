// Gemini 4 Neon (High) — Cinema-Grade Procedural Stereo WAV Synthesizer with Lush Studio Reverb
import fs from 'node:fs';
import path from 'node:path';

const SR = 48000;
const DUR = 15.0;

function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function applyStereoReverb(L, R, mix = 0.24) {
  const n = L.length;
  const delaysL = [1553, 2111, 2903, 3917];
  const delaysR = [1619, 2237, 3049, 4127];
  const outL = new Float32Array(n);
  const outR = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let rL = 0, rR = 0;
    for (let k = 0; k < 4; k++) {
      const dL = i - delaysL[k];
      const dR = i - delaysR[k];
      const g = 0.45 - k * 0.08;
      if (dL >= 0) rL += (L[dL] + outL[dL] * 0.42) * g;
      if (dR >= 0) rR += (R[dR] + outR[dR] * 0.42) * g;
    }
    outL[i] = L[i] * (1 - mix) + rL * mix;
    outR[i] = R[i] * (1 - mix) + rR * mix;
  }
  return [outL, outR];
}

function writeWav(filePath, rawL, rawR) {
  const [L, R] = applyStereoReverb(rawL, rawR, 0.22);
  const n = L.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 4, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 4, 40);

  let peak = 0.001;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const scale = peak > 0.85 ? 0.85 / peak : 1.0;

  let off = 44;
  for (let i = 0; i < n; i++) {
    const l = Math.max(-1, Math.min(1, Math.tanh(L[i] * scale * 1.15) * 0.92));
    const r = Math.max(-1, Math.min(1, Math.tanh(R[i] * scale * 1.15) * 0.92));
    buf.writeInt16LE(Math.round(l * 32767), off);
    buf.writeInt16LE(Math.round(r * 32767), off + 2);
    off += 4;
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buf);
}

function createMixer(dur = DUR) {
  const n = Math.floor(SR * dur);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const panGains = (pan) => [Math.cos(((pan + 1) * Math.PI) / 4), Math.sin(((pan + 1) * Math.PI) / 4)];

  function addPad(t0, durS, freqs, gain = 0.15, pan = 0) {
    const i0 = Math.max(0, Math.floor(t0 * SR));
    const len = Math.floor(durS * SR);
    const [gL, gR] = panGains(pan);
    for (let k = 0; k < len && i0 + k < n; k++) {
      const u = k / SR;
      const env = Math.min(1, u / 0.9) * Math.min(1, (durS - u) / 1.2);
      const shimmer = 0.9 + 0.1 * Math.sin(2 * Math.PI * 0.35 * u);
      let s = 0;
      for (let fIdx = 0; fIdx < freqs.length; fIdx++) {
        const f = freqs[fIdx];
        const det = 1 + (fIdx % 2 === 0 ? 0.0022 : -0.0022);
        s += Math.sin(2 * Math.PI * f * u) * 0.62 + Math.sin(2 * Math.PI * f * det * 2 * u) * 0.22;
      }
      s = (s / freqs.length) * env * shimmer * gain;
      L[i0 + k] += s * gL;
      R[i0 + k] += s * gR;
    }
  }

  function addPluck(t0, freq, durS = 0.75, gain = 0.22, pan = 0, bright = 0.6) {
    const i0 = Math.max(0, Math.floor(t0 * SR));
    const len = Math.floor(durS * SR);
    const [gL, gR] = panGains(pan);
    for (let k = 0; k < len && i0 + k < n; k++) {
      const u = k / SR;
      const env = Math.exp(-u / (durS * 0.28)) * Math.min(1, u / 0.004);
      const s =
        (Math.sin(2 * Math.PI * freq * u) +
          bright * 0.45 * Math.sin(2 * Math.PI * freq * 2 * u) * Math.exp(-u * 7) +
          bright * 0.22 * Math.sin(2 * Math.PI * freq * 3 * u) * Math.exp(-u * 13)) *
        env *
        gain;
      L[i0 + k] += s * gL;
      R[i0 + k] += s * gR;
    }
  }

  function addClick(t0, freq = 1400, durS = 0.045, gain = 0.25, pan = 0, seed = 1) {
    const rng = makeRng(seed + Math.floor(t0 * 1000));
    const i0 = Math.max(0, Math.floor(t0 * SR));
    const len = Math.floor(durS * SR);
    const [gL, gR] = panGains(pan);
    for (let k = 0; k < len && i0 + k < n; k++) {
      const u = k / SR;
      const env = Math.exp(-u / (durS * 0.22));
      const s = ((rng() * 2 - 1) * 0.55 + Math.sin(2 * Math.PI * freq * u) * 0.65) * env * gain;
      L[i0 + k] += s * gL;
      R[i0 + k] += s * gR;
    }
  }

  function addWhoosh(t0, durS = 0.75, gain = 0.16, pan = 0, seed = 7) {
    const rng = makeRng(seed + Math.floor(t0 * 500));
    const i0 = Math.max(0, Math.floor(t0 * SR));
    const len = Math.floor(durS * SR);
    const [gL, gR] = panGains(pan);
    let lp = 0;
    for (let k = 0; k < len && i0 + k < n; k++) {
      const u = k / len;
      const env = Math.sin(Math.PI * u) * Math.sin(Math.PI * u);
      const cut = 0.02 + 0.14 * Math.sin(Math.PI * u);
      lp += cut * ((rng() * 2 - 1) - lp);
      const s = lp * env * gain;
      L[i0 + k] += s * gL;
      R[i0 + k] += s * gR;
    }
  }

  function addHum(t0, durS, freq = 120, gain = 0.065) {
    const i0 = Math.max(0, Math.floor(t0 * SR));
    const len = Math.floor(durS * SR);
    for (let k = 0; k < len && i0 + k < n; k++) {
      const u = k / SR;
      const env = Math.min(1, u / 0.4) * Math.min(1, (durS - u) / 0.6);
      const s = (Math.sin(2 * Math.PI * freq * u) * 0.6 + Math.sin(2 * Math.PI * freq * 2 * u) * 0.25 + Math.sin(2 * Math.PI * freq * 3 * u) * 0.12) * env * gain;
      L[i0 + k] += s;
      R[i0 + k] += s;
    }
  }

  return { L, R, addPad, addPluck, addClick, addWhoosh, addHum };
}

const SCORES = {
  '01-low-poly'(m) {
    m.addPad(0, 15, [146.83, 220, 293.66, 369.99, 440], 0.16);
    [0.6, 2.0, 3.6, 5.2, 6.8, 8.4, 10.0, 11.4].forEach((t, i) => {
      const scale = [293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.25, 739.99];
      m.addPluck(t, scale[i], 1.1, 0.22, (i % 2 ? 0.35 : -0.35), 0.75);
    });
    m.addPluck(12.0, 587.33, 2.2, 0.25, -0.2, 0.85);
    m.addPluck(12.15, 739.99, 2.2, 0.22, 0.0, 0.85);
    m.addPluck(12.3, 880, 2.2, 0.2, 0.25, 0.9);
  },
  '02-paper-pop-up'(m) {
    m.addPad(0, 15, [130.81, 196, 261.63, 329.63, 392], 0.14);
    [0.4, 3.65, 7.25, 10.85].forEach((t, i) => {
      m.addWhoosh(t, 0.8, 0.24, i % 2 ? 0.35 : -0.35, 20 + i);
      m.addClick(t + 0.38, 660, 0.08, 0.2, 0, 30 + i);
      m.addPluck(t + 0.45, [392, 440, 523.25, 659.25][i], 1.3, 0.22, 0, 0.55);
      m.addPluck(t + 0.62, [523.25, 587.33, 659.25, 783.99][i], 1.2, 0.16, 0.2, 0.55);
    });
  },
  '03-neon-sign'(m) {
    m.addHum(0.2, 14.6, 120, 0.06);
    m.addPad(0, 15, [110, 164.81, 220, 261.63, 329.63], 0.15);
    [0.45, 0.72, 1.05, 3.8, 7.4, 7.9, 8.4, 11.0].forEach((t, i) => {
      m.addClick(t, 2800 + i * 180, 0.06, 0.28, (i % 2 ? 0.4 : -0.4), 50 + i);
      m.addPluck(t + 0.05, [220, 261.63, 329.63, 392, 440, 523.25, 587.33, 659.25][i], 1.0, 0.19, 0, 0.85);
    });
  },
  '04-soft-clay'(m) {
    m.addPad(0, 15, [174.61, 261.63, 349.23, 440], 0.13);
    for (let i = 0; i < 18; i++) {
      const t = 0.6 + i * 0.76;
      const notes = [349.23, 392, 440, 523.25, 587.33, 698.46];
      m.addPluck(t, notes[i % notes.length], 0.52, 0.2, ((i % 5) - 2) * 0.22, 0.4);
      m.addClick(t, 440, 0.04, 0.15, 0, 80 + i);
    }
  },
  '05-tiny-diorama'(m) {
    m.addPad(0, 15, [164.81, 246.94, 329.63, 415.3], 0.15);
    [1.2, 3.4, 5.6, 7.5, 9.2, 11.0, 13.0].forEach((t, i) => {
      m.addPluck(t, [329.63, 415.3, 493.88, 659.25, 739.99, 659.25, 830.61][i], 1.1, 0.22, (i - 3) * 0.2, 0.75);
      m.addWhoosh(t - 0.18, 0.55, 0.12, 0, 100 + i);
    });
  },
  '06-blueprint-build'(m) {
    m.addPad(0, 15, [110, 164.81, 220, 329.63], 0.14);
    for (let i = 0; i < 20; i++) {
      const t = 0.45 + i * 0.68;
      m.addClick(t, 2300 + (i % 4) * 320, 0.032, 0.2, ((i % 3) - 1) * 0.35, 140 + i);
      if (i % 3 === 0) m.addPluck(t, [440, 523.25, 659.25, 783.99, 880, 1046.5, 1174.66][(i / 3) | 0], 0.9, 0.17, 0, 0.85);
    }
  },
  '07-split-flap-board'(m) {
    m.addPad(0, 15, [98, 146.83, 196, 246.94], 0.12);
    [0.5, 3.8, 7.4, 11.0].forEach((bt, bIdx) => {
      for (let k = 0; k < 22; k++) {
        m.addClick(bt + k * 0.048, 920 + (k % 6) * 135, 0.03, 0.24, ((k % 7) - 3) * 0.2, 200 + bIdx * 30 + k);
      }
      m.addPluck(bt + 1.1, [293.66, 369.99, 440, 587.33][bIdx], 1.2, 0.2, 0, 0.65);
    });
  },
  '08-voxel'(m) {
    m.addPad(0, 15, [130.81, 196, 261.63, 392], 0.14);
    for (let i = 0; i < 26; i++) {
      const t = 0.5 + i * 0.5;
      const scale = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25];
      m.addPluck(t, scale[i % scale.length], 0.42, 0.18, ((i % 5) - 2) * 0.25, 0.7);
    }
    m.addPluck(12.2, 523.25, 2.2, 0.25, 0, 0.85);
    m.addPluck(12.35, 783.99, 2.2, 0.2, 0.2, 0.85);
  },
  '09-spotlight-stage'(m) {
    m.addPad(0, 15, [123.47, 185, 246.94, 311.13, 369.99], 0.16);
    m.addWhoosh(0.3, 1.2, 0.22, 0, 310);
    [0.5, 3.8, 7.4, 11.0].forEach((t, i) => {
      m.addClick(t, 520, 0.07, 0.24, i % 2 ? 0.35 : -0.35, 300 + i);
      m.addPluck(t + 0.12, [246.94, 311.13, 369.99, 493.88][i], 1.6, 0.24, 0, 0.7);
    });
  },
  '10-exploded-view'(m) {
    m.addPad(0, 15, [110, 164.81, 220, 277.18, 329.63], 0.16);
    [2.3, 5.2, 8.4, 11.2].forEach((t, i) => {
      m.addWhoosh(t, 1.0, 0.22, i % 2 ? 0.3 : -0.3, 400 + i);
      m.addPluck(t + 0.35, [220, 277.18, 329.63, 440][i], 1.3, 0.24, 0, 0.8);
      m.addClick(t + 0.32, 1850, 0.04, 0.22, 0, 410 + i);
    });
  },
};

const baseDir = '/Volumes/Panther/3D Style Atlas/Gemini 4 Neon (High) Renders';
const target = process.argv[2];
const ids = target ? [target] : Object.keys(SCORES);

for (const id of ids) {
  const fn = SCORES[id];
  if (!fn) process.exit(1);
  const m = createMixer(DUR);
  fn(m);
  const outPath = path.join(baseDir, id, 'sfx.wav');
  writeWav(outPath, m.L, m.R);
  console.log('Wrote High SFX', outPath);
}
