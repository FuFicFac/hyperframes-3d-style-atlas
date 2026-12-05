// Gemini 4 Neon (High) — Shared Catalog with High, Medium & Original Atlas paths
export const STYLES = [
  {
    num: '01', id: '01-low-poly', name: 'Low-Poly Miniature', topic: 'How a Neural Network Learns',
    desc: 'Golden-hour floating archipelago with twin waterfalls, mountain village, windmill, local-trap ring, and crystalline global minimum.',
    beats: [
      { n: '01', label: 'Loss Landscape', t: 0.4 },
      { n: '02', label: 'Follow Slope', t: 3.9 },
      { n: '03', label: 'Escape Trap', t: 7.4 },
      { n: '04', label: 'Global Min', t: 11.0 },
    ],
  },
  {
    num: '02', id: '02-paper-pop-up', name: 'Paper Pop-Up', topic: 'A Short History of AI',
    desc: 'Illustrated cloth-bound mid-century pop-up folio with printed chapter pages, brass magnifying glass, silk bookmark, and 4 layered architectural spreads.',
    beats: [
      { n: '01', label: '1956 Logic', t: 0.4 },
      { n: '02', label: '1986 Nets', t: 3.9 },
      { n: '03', label: '2017 Attention', t: 7.5 },
      { n: '04', label: 'Today Worlds', t: 11.1 },
    ],
  },
  {
    num: '03', id: '03-neon-sign', name: 'Neon Sign', topic: 'What is a Token?',
    desc: 'Bent glass-tube neon mounted with steel standoffs, rubber boots, and transformer on wet brick — selective HDR bloom illuminates UN · BELIEV · ABLE and token IDs.',
    beats: [
      { n: '01', label: 'Ignite Word', t: 0.4 },
      { n: '02', label: 'Slice Tokens', t: 3.8 },
      { n: '03', label: 'Map to IDs', t: 7.3 },
      { n: '04', label: 'Full Currency', t: 10.9 },
    ],
  },
  {
    num: '04', id: '04-soft-clay', name: 'Soft Clay', topic: 'What is Training Data?',
    desc: 'Aardman-inspired stop-motion claymation studio bench with hand-sculpted books, camera, turning crank press, and articulated waving clay character.',
    beats: [
      { n: '01', label: 'Raw Pile', t: 0.4 },
      { n: '02', label: 'Filter & Knead', t: 3.8 },
      { n: '03', label: 'Absorb', t: 7.4 },
      { n: '04', label: 'Ready', t: 11.0 },
    ],
  },
  {
    num: '05', id: '05-tiny-diorama', name: 'Tiny Diorama', topic: 'Where Does Your Prompt Go?',
    desc: 'Walnut-and-brass floating 16:10 desk diorama with cutaway subterranean optical fiber, arched river bridge, studio loft, relay tower, and glass-walled GPU campus.',
    beats: [
      { n: '01', label: 'Hit Send', t: 0.4 },
      { n: '02', label: 'Towers & Fiber', t: 3.8 },
      { n: '03', label: 'GPU Campus', t: 7.3 },
      { n: '04', label: 'Answer Back', t: 11.0 },
    ],
  },
  {
    num: '06', id: '06-blueprint-build', name: 'Blueprint Build', topic: 'Anatomy of an AI Agent',
    desc: 'Prussian-blue cyanotype drafting table with title block, brass scale ruler, glowing extruded CAD subsystems, 3D callouts, and pulsing agent loop.',
    beats: [
      { n: '01', label: 'LLM Core', t: 0.4 },
      { n: '02', label: 'Memory Vaults', t: 3.8 },
      { n: '03', label: 'Tool Belt', t: 7.3 },
      { n: '04', label: 'Agent Loop', t: 10.9 },
    ],
  },
  {
    num: '07', id: '07-split-flap-board', name: 'Split-Flap Board', topic: 'What Can AI Do Today?',
    desc: 'Grand Central suspended Solari departure board with brushed steel rods, cove lamp, color-coded emerald/cyan/coral/gold status paddles, and zero edge clipping.',
    beats: [
      { n: '01', label: 'Daily Ready', t: 0.4 },
      { n: '02', label: 'Agentic Live', t: 3.8 },
      { n: '03', label: 'Human Lead', t: 7.4 },
      { n: '04', label: 'Together 10X', t: 11.0 },
    ],
  },
  {
    num: '08', id: '08-voxel', name: 'Voxel Studio', topic: 'How AI Makes an Image',
    desc: 'Dense 2,200+ voxel coastal lighthouse island with keeper cottage, chimney smoke, pier, sailboat, and revolving volumetric beacon on a studio degree turntable.',
    beats: [
      { n: '01', label: 'Pure Static', t: 0.4 },
      { n: '02', label: 'Coarse Shapes', t: 3.8 },
      { n: '03', label: 'Denoise', t: 7.3 },
      { n: '04', label: 'Sculpted Scene', t: 11.0 },
    ],
  },
  {
    num: '09', id: '09-spotlight-stage', name: 'Spotlight Stage', topic: 'The Turing Test',
    desc: 'Ornate collector Victorian toy theatre with fluted Corinthian pillars, pleated velvet curtains, clamshell footlights, moonlit sky backdrop, and clockwork automaton.',
    beats: [
      { n: '01', label: 'Act I Curtain', t: 0.4 },
      { n: '02', label: 'Act II Notes', t: 3.8 },
      { n: '03', label: 'Act III Reveal', t: 7.4 },
      { n: '04', label: 'Act IV Bow', t: 11.0 },
    ],
  },
  {
    num: '10', id: '10-exploded-view', name: 'Exploded View', topic: 'Inside a Robot Vacuum',
    desc: 'Flagship keynote hardware teardown with studio HDR reflections on titanium and copper, sweeping 360° cyan LiDAR fan, neural SoC PCB, and 3D leader callouts.',
    beats: [
      { n: '01', label: 'Hook', t: 0.4 },
      { n: '02', label: 'Teardown', t: 3.6 },
      { n: '03', label: 'LiDAR + SoC', t: 7.4 },
      { n: '04', label: 'Reassemble', t: 11.1 },
    ],
  },
];

export function mediaPaths(id) {
  return {
    highVideo: `../${id}/renders/${id}.mp4`,
    highPoster: `../${id}/renders/poster.jpg`,
    medVideo: `../../Gemini%204%20Neon%20(Medium)%20Renders/${id}/renders/${id}.mp4`,
    origVideo: `../../${id}/renders/${id}.mp4`,
  };
}
