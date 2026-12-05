import fs from 'node:fs';
import path from 'node:path';
import { writeStyleHtml } from './make-index.mjs';

const BASE = '/Volumes/Panther/3D Style Atlas/Gemini 4 Neon (High) Renders';
const STAGE_SRC = path.join(BASE, 'shared/neon-stage.js');

const STYLES = [
  { id: '01-low-poly', badge: '01 · Low-Poly Miniature', accent: '#f59e0b', darkCaption: false },
  { id: '02-paper-pop-up', badge: '02 · Paper Pop-Up', accent: '#e11d48', darkCaption: false },
  { id: '03-neon-sign', badge: '03 · Neon Sign', accent: '#22d3ee', darkCaption: true },
  { id: '04-soft-clay', badge: '04 · Soft Clay', accent: '#fb7185', darkCaption: false },
  { id: '05-tiny-diorama', badge: '05 · Tiny Diorama', accent: '#38bdf8', darkCaption: false },
  { id: '06-blueprint-build', badge: '06 · Blueprint Build', accent: '#7dd3fc', darkCaption: true },
  { id: '07-split-flap-board', badge: '07 · Split-Flap Board', accent: '#facc15', darkCaption: true },
  { id: '08-voxel', badge: '08 · Voxel Studio', accent: '#a78bfa', darkCaption: false },
  { id: '09-spotlight-stage', badge: '09 · Spotlight Stage', accent: '#f59e0b', darkCaption: true },
  { id: '10-exploded-view', badge: '10 · Exploded View', accent: '#38bdf8', darkCaption: true },
];

for (const s of STYLES) {
  const dir = path.join(BASE, s.id);
  writeStyleHtml(dir, s);
  fs.copyFileSync(STAGE_SRC, path.join(dir, 'neon-stage.js'));
  console.log('Scaffolded High:', s.id);
}
