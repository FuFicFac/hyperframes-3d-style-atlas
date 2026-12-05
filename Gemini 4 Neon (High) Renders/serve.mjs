// 3D Style Atlas — Zero-Dependency Dynamic Multi-Model Arena Server (Range + Live Auto-Discovery)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = '/Volumes/Panther/3D Style Atlas';
const PORT = Number(process.argv[2] || 4322);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.wav': 'audio/wav',
};

const IGNORE_DIRS = new Set(['Site', '_ALL VIDEOS', '_orchestration', 'skill']);

const STYLE_META = {
  '01-low-poly': { num: '01', name: 'Low-Poly Miniature', topic: 'How a Neural Network Learns' },
  '02-paper-pop-up': { num: '02', name: 'Paper Pop-Up', topic: 'A Short History of AI' },
  '03-neon-sign': { num: '03', name: 'Neon Sign', topic: 'What is a Token?' },
  '04-soft-clay': { num: '04', name: 'Soft Clay', topic: 'What is Training Data?' },
  '05-tiny-diorama': { num: '05', name: 'Tiny Diorama', topic: 'Where Does Your Prompt Go?' },
  '06-blueprint-build': { num: '06', name: 'Blueprint Build', topic: 'Anatomy of an AI Agent' },
  '07-split-flap-board': { num: '07', name: 'Split-Flap Board', topic: 'What Can AI Do Today?' },
  '08-voxel': { num: '08', name: 'Voxel Studio', topic: 'How AI Makes an Image' },
  '09-spotlight-stage': { num: '09', name: 'Spotlight Stage', topic: 'The Turing Test' },
  '10-exploded-view': { num: '10', name: 'Exploded View', topic: 'Inside a Robot Vacuum' },
};

const STYLE_IDS = Object.keys(STYLE_META);

function encodeSegments(relPath) {
  return '/' + relPath.split('/').filter(Boolean).map(encodeURIComponent).join('/');
}

/** Find video & poster for a given style inside a model base folder */
function findStyleMedia(baseAbs, baseRel, styleId) {
  const styleDir = path.join(baseAbs, styleId);
  if (!fs.existsSync(styleDir) || !fs.statSync(styleDir).isDirectory()) return null;

  const candidateVideos = [
    `renders/${styleId}.mp4`,
    `${styleId}.mp4`,
  ];
  let videoRel = null;
  for (const c of candidateVideos) {
    if (fs.existsSync(path.join(styleDir, c))) {
      videoRel = path.posix.join(baseRel, styleId, c);
      break;
    }
  }
  // Fallback: any .mp4 inside renders/ or styleDir
  if (!videoRel) {
    const rDir = path.join(styleDir, 'renders');
    if (fs.existsSync(rDir) && fs.statSync(rDir).isDirectory()) {
      const mp4 = fs.readdirSync(rDir).find((f) => !f.startsWith('.') && /\.mp4$/i.test(f));
      if (mp4) videoRel = path.posix.join(baseRel, styleId, 'renders', mp4);
    }
  }
  if (!videoRel) {
    const mp4 = fs.readdirSync(styleDir).find((f) => !f.startsWith('.') && /\.mp4$/i.test(f));
    if (mp4) videoRel = path.posix.join(baseRel, styleId, mp4);
  }
  if (!videoRel) return null;

  const candidatePosters = [
    'renders/poster.jpg',
    'renders/poster.png',
    'renders/checks/t8.jpg',
    'renders/checks/t7.5.jpg',
    'poster.jpg',
  ];
  let posterRel = null;
  for (const p of candidatePosters) {
    if (fs.existsSync(path.join(styleDir, p))) {
      posterRel = path.posix.join(baseRel, styleId, p);
      break;
    }
  }
  if (!posterRel) {
    const checksDir = path.join(styleDir, 'renders/checks');
    if (fs.existsSync(checksDir) && fs.statSync(checksDir).isDirectory()) {
      const jpgs = fs.readdirSync(checksDir).filter((f) => !f.startsWith('.') && /\.(jpg|jpeg|png)$/i.test(f)).sort();
      if (jpgs.length) posterRel = path.posix.join(baseRel, styleId, 'renders/checks', jpgs[Math.floor(jpgs.length / 2)]);
    }
  }

  return {
    video: encodeSegments(videoRel),
    poster: posterRel ? encodeSegments(posterRel) : null,
  };
}

/** Live-scan /Volumes/Panther/3D Style Atlas for Original Atlas + EVERY model folder! */
function scanManifest() {
  const models = [];

  // Scan every subfolder in ROOT that looks like a model renders directory
  const entries = fs.readdirSync(ROOT, { withFileTypes: true });
  const subModels = [];

  for (const e of entries) {
    if (!e.isDirectory()) continue;
    if (e.name.startsWith('.') || e.name.startsWith('_') || IGNORE_DIRS.has(e.name)) continue;
    if (/^\d{2,3}-/.test(e.name)) continue;

    const abs = path.join(ROOT, e.name);
    const stylesMap = {};
    let count = 0;
    for (const sid of STYLE_IDS) {
      const media = findStyleMedia(abs, e.name, sid);
      if (media) {
        stylesMap[sid] = media;
        count++;
      }
    }
    if (count > 0) {
      const cleanName = e.name.replace(/\s+Renders$/i, '').trim();
      const shortName = cleanName
        .replace(/\(Extra High\)/i, '· XL')
        .replace(/\(High\)/i, '· High')
        .replace(/\(Medium\)/i, '· Med')
        .replace(/\(Low\)/i, '· Low')
        .replace(/\s+/g, ' ')
        .trim();
      const stat = fs.statSync(abs);
      subModels.push({
        id: e.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
        folder: e.name,
        name: cleanName,
        shortName,
        count,
        mtimeMs: stat.mtimeMs,
        styles: stylesMap,
      });
    }
  }

  // Preferred editorial sort: Carbon (High), Neon (High), Astra, Neon (Medium), Original Atlas
  const rank = (m) => {
    const n = m.name.toLowerCase();
    if (n.includes('gemini 4 carbon') && n.includes('high')) return 0;
    if (n.includes('gemini 4 neon') && n.includes('high')) return 1;
    if (n.includes('astra')) return 2;
    if (n.includes('gemini 4 neon') && n.includes('medium')) return 3;
    return 10;
  };
  subModels.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  models.push(...subModels);

  // Add Original 3D Style Atlas (root folders 01-low-poly..10-exploded-view)
  const origMap = {};
  let origCount = 0;
  for (const sid of STYLE_IDS) {
    const media = findStyleMedia(ROOT, '', sid);
    if (media) {
      origMap[sid] = media;
      origCount++;
    }
  }
  if (origCount > 0) {
    models.push({
      id: 'original-atlas',
      folder: '(root)',
      name: 'Original 3D Style Atlas',
      shortName: 'Original Atlas',
      count: origCount,
      styles: origMap,
    });
  }

  return {
    scannedAt: new Date().toISOString(),
    root: ROOT,
    styles: STYLE_IDS.map((id) => ({ id, ...STYLE_META[id] })),
    models,
  };
}

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);

  if (urlPath === '/' || urlPath === '') {
    res.writeHead(302, { Location: '/Gemini%204%20Neon%20(High)%20Renders/Site-Swiss-Archival/index.html' });
    return res.end();
  }

  if (urlPath === '/api/manifest.json') {
    const data = JSON.stringify(scanManifest(), null, 2);
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    return res.end(data);
  }

  const filePath = path.resolve(ROOT, '.' + urlPath);
  if (!filePath.startsWith(ROOT)) { res.writeHead(403); return res.end('Forbidden'); }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) { res.writeHead(404); return res.end('Not found'); }

  const stat = fs.statSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME[ext] || 'application/octet-stream';
  const range = req.headers.range;

  if (range) {
    const [s, e] = range.replace(/bytes=/, '').split('-');
    const start = parseInt(s, 10);
    const end = e ? parseInt(e, 10) : stat.size - 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': contentType,
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': stat.size,
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
    });
    fs.createReadStream(filePath).pipe(res);
  }
});

server.listen(PORT, '127.0.0.1', () => {
  const m = scanManifest();
  console.log(`3D Style Atlas Multi-Model Server on http://127.0.0.1:${PORT}`);
  console.log(`  Discovered ${m.models.length} models: ${m.models.map((x) => x.name).join(' | ')}`);
  console.log(`  Swiss Archival (Official): http://127.0.0.1:${PORT}/Gemini%204%20Neon%20(High)%20Renders/Site-Swiss-Archival/index.html`);
});
