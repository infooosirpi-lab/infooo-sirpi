// GeminIsland — 3 Playable 3D Football Grounds & 4 Playable 3D Cricket Grounds.
// Full physics soccer dribbling/kicking/goals + live cricket bowling & batting with 3D scoreboards,
// animated NPC athletes (all talkable!), WebAudio fanfare, particle bursts, and multiplayer sync.

import * as THREE from "three";
import { Vox, buildVoxelMesh } from "./vox.js";
import {
  buildCharacterAvatarRig,
  createSpeechBubbleSprite,
  sanitizeAppearance,
} from "./character_system.js";

function wrapPi(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(a, b, alpha) {
  return a + wrapPi(b - a) * alpha;
}

// Lightweight WebAudio sound cues for kicks, goals, bat cracks, and wicket rattles
let sportAudioCtx = null;
function playSportCue(kind) {
  if (typeof window === "undefined") return;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return;
  try {
    if (!sportAudioCtx) sportAudioCtx = new Ctor();
    if (sportAudioCtx.state === "suspended") sportAudioCtx.resume().catch(() => {});
    if (sportAudioCtx.state !== "running") return;

    const now = sportAudioCtx.currentTime;
    const tone = (freq, dur, type = "triangle", vol = 0.08, delay = 0) => {
      const osc = sportAudioCtx.createOscillator();
      const gain = sportAudioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + delay);
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.exponentialRampToValueAtTime(vol, now + delay + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
      osc.connect(gain);
      gain.connect(sportAudioCtx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.02);
    };

    if (kind === "kick") {
      tone(135, 0.11, "sine", 0.11, 0);
      tone(95, 0.09, "triangle", 0.06, 0.02);
    } else if (kind === "goal") {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => tone(f, 0.24, "triangle", 0.09, idx * 0.075));
    } else if (kind === "bat_hit") {
      tone(320, 0.07, "square", 0.07, 0);
      tone(580, 0.09, "triangle", 0.06, 0.015);
    } else if (kind === "six") {
      [440, 554.37, 659.25, 880, 1108.7].forEach((f, idx) => tone(f, 0.22, "triangle", 0.09, idx * 0.065));
    } else if (kind === "four") {
      [440, 587.33, 739.99].forEach((f, idx) => tone(f, 0.2, "triangle", 0.08, idx * 0.07));
    } else if (kind === "bowled") {
      tone(210, 0.16, "sawtooth", 0.07, 0);
      tone(145, 0.22, "sawtooth", 0.07, 0.09);
    }
  } catch {
    // Ignore audio context edge cases
  }
}

// ─── Procedural Field Textures & Dynamic 3D Scoreboards ───────────────────────

function createFootballTurfTexture() {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 640;
  const ctx = c.getContext("2d");

  // Striped lush mowed grass
  const stripes = 12;
  const sw = c.width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#4ba844" : "#56b74e";
    ctx.fillRect(i * sw, 0, sw + 1, c.height);
  }

  // Crisp white FIFA pitch markings
  ctx.strokeStyle = "rgba(252, 255, 250, 0.94)";
  ctx.lineWidth = 7;
  const m = 34;
  const w = c.width - m * 2;
  const h = c.height - m * 2;
  ctx.strokeRect(m, m, w, h);

  // Halfway line & center circle
  ctx.beginPath();
  ctx.moveTo(c.width / 2, m);
  ctx.lineTo(c.width / 2, c.height - m);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(c.width / 2, c.height / 2, 86, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(c.width / 2, c.height / 2, 9, 0, Math.PI * 2);
  ctx.fill();

  // Penalty areas & goal boxes
  const penW = 148;
  const penH = 310;
  const boxW = 54;
  const boxH = 152;
  ctx.strokeRect(m, (c.height - penH) / 2, penW, penH);
  ctx.strokeRect(c.width - m - penW, (c.height - penH) / 2, penW, penH);
  ctx.strokeRect(m, (c.height - boxH) / 2, boxW, boxH);
  ctx.strokeRect(c.width - m - boxW, (c.height - boxH) / 2, boxW, boxH);

  // Penalty arcs
  ctx.beginPath();
  ctx.arc(m + 106, c.height / 2, 62, -0.78, 0.78);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c.width - m - 106, c.height / 2, 62, Math.PI - 0.78, Math.PI + 0.78);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createCricketOvalTexture() {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext("2d");

  ctx.clearRect(0, 0, c.width, c.height);
  const cx = c.width / 2;
  const cy = c.height / 2;
  const outerR = 498;

  // Clip to oval circle
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.clip();

  // Alternating mowed stripes across outfield
  const stripes = 16;
  const sw = c.width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#4ea845" : "#5bb952";
    ctx.fillRect(i * sw, 0, sw + 1, c.height);
  }

  // White 30-yard inner fielding circle
  ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
  ctx.lineWidth = 5;
  ctx.setLineDash([16, 12]);
  ctx.beginPath();
  ctx.arc(cx, cy, 260, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Crisp white boundary rope ring
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR - 18, 0, Math.PI * 2);
  ctx.stroke();

  // Central golden rolled-clay 22-yard cricket pitch strip
  const pitchW = 84;
  const pitchH = 410;
  ctx.fillStyle = "#e3cb96";
  ctx.fillRect(cx - pitchW / 2, cy - pitchH / 2, pitchW, pitchH);
  ctx.strokeStyle = "#cfb47c";
  ctx.lineWidth = 3;
  ctx.strokeRect(cx - pitchW / 2, cy - pitchH / 2, pitchW, pitchH);

  // White popping & bowling creases at both ends
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 5;
  for (const dir of [-1, 1]) {
    const stumpY = cy + dir * 182;
    const popY = cy + dir * 144;
    ctx.beginPath();
    ctx.moveTo(cx - 56, popY);
    ctx.lineTo(cx + 56, popY);
    ctx.moveTo(cx - 44, stumpY);
    ctx.lineTo(cx + 44, stumpY);
    // Return creases
    ctx.moveTo(cx - 44, popY);
    ctx.lineTo(cx - 44, stumpY + dir * 20);
    ctx.moveTo(cx + 44, popY);
    ctx.lineTo(cx + 44, stumpY + dir * 20);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createDynamicScoreboardMesh(title, accentHex) {
  const group = new THREE.Group();
  const s = 0.22;
  const pv = new Vox(1401);
  // Two sturdy dark steel support posts
  pv.box(-10, 0, -1, -8, 12, 1, "iron");
  pv.box(8, 0, -1, 10, 12, 1, "iron");
  pv.box(-12, 9, -1, 12, 18, 1, "charcoal");
  group.add(buildVoxelMesh(pv, { scale: s, castShadow: true, receiveShadow: true }));

  let canvas = null;
  let ctx = null;
  let tex = null;

  if (typeof document !== "undefined") {
    canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 192;
    ctx = canvas.getContext("2d");
    tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
  }

  const screenGeo = new THREE.PlaneGeometry(4.9, 1.82);
  const screenMat = new THREE.MeshBasicMaterial({
    map: tex || undefined,
    color: tex ? 0xffffff : 0x16221c,
  });
  const screenMesh = new THREE.Mesh(screenGeo, screenMat);
  screenMesh.position.set(0, 13.5 * s, 1.15 * s);
  group.add(screenMesh);

  function renderText(line1, line2) {
    if (!ctx || !tex) return;
    ctx.fillStyle = "#101916";
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 500, 180);

    ctx.fillStyle = accentHex;
    ctx.font = "700 24px -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(title.toUpperCase(), 256, 36);

    ctx.fillStyle = "#ffffff";
    ctx.font = "800 54px -apple-system, BlinkMacSystemFont, 'SF Pro Text', monospace";
    ctx.fillText(line1, 256, 104);

    ctx.fillStyle = "#a8d8c2";
    ctx.font = "600 24px -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif";
    ctx.fillText(line2, 256, 158);
    tex.needsUpdate = true;
  }

  return {
    group,
    renderText,
    dispose() {
      screenGeo.dispose();
      screenMat.dispose();
      if (tex) tex.dispose();
    },
  };
}

// ─── 3 Football Grounds Definitions ───────────────────────────────────────────
const FOOTBALL_GROUNDS = [
  {
    id: "football_1",
    name: "Emerald Football Ground",
    x: -140,
    z: 60,
    yaw: 0,
    accent: "#5ef28c",
    seed: 1501,
    teamA: "Emerald",
    teamB: "Sunlit",
    players: [
      { id: "npc_fb_1a", name: "Mateo", team: 0, homeX: -5.5, homeZ: -2.2, skin: "#eab586", hair: "#242024", top: "#df5246" },
      { id: "npc_fb_1b", name: "Zara", team: 0, homeX: -3.2, homeZ: 3.1, skin: "#8d5838", hair: "#181a20", top: "#df5246" },
      { id: "npc_fb_1c", name: "Kai", team: 1, homeX: 5.5, homeZ: 2.0, skin: "#f4cba6", hair: "#c9823b", top: "#4c82d4" },
      { id: "npc_fb_1d", name: "Nadia", team: 1, homeX: 3.2, homeZ: -3.1, skin: "#c27d4c", hair: "#242024", top: "#4c82d4" },
    ],
  },
  {
    id: "football_2",
    name: "Sunset Football Arena",
    x: -64,
    z: 124,
    yaw: 0.15,
    accent: "#ffb642",
    seed: 1543,
    teamA: "Sunset",
    teamB: "Wave",
    players: [
      { id: "npc_fb_2a", name: "Diego", team: 0, homeX: -5.2, homeZ: -2.5, skin: "#c27d4c", hair: "#181a20", top: "#ec8438" },
      { id: "npc_fb_2b", name: "Hana", team: 0, homeX: -2.8, homeZ: 2.8, skin: "#fae0cb", hair: "#242024", top: "#ec8438" },
      { id: "npc_fb_2c", name: "Sam", team: 1, homeX: 5.2, homeZ: 2.4, skin: "#eab586", hair: "#7a4b2a", top: "#47b0a3" },
      { id: "npc_fb_2d", name: "Priya", team: 1, homeX: 2.8, homeZ: -2.8, skin: "#9e5e36", hair: "#181a20", top: "#47b0a3" },
    ],
  },
  {
    id: "football_3",
    name: "Northside Football Pitch",
    x: -116,
    z: -76,
    yaw: -0.25,
    accent: "#6fb7f0",
    seed: 1587,
    teamA: "North",
    teamB: "Meadow",
    players: [
      { id: "npc_fb_3a", name: "Lucas", team: 0, homeX: -5.4, homeZ: -2.0, skin: "#f4cba6", hair: "#e8c468", top: "#f5b82e" },
      { id: "npc_fb_3b", name: "Elena", team: 0, homeX: -3.0, homeZ: 3.0, skin: "#eab586", hair: "#4a3121", top: "#f5b82e" },
      { id: "npc_fb_3c", name: "Tariq", team: 1, homeX: 5.4, homeZ: 2.1, skin: "#8d5838", hair: "#181a20", top: "#9370cf" },
      { id: "npc_fb_3d", name: "Chloe", team: 1, homeX: 3.0, homeZ: -3.0, skin: "#fae0cb", hair: "#c9823b", top: "#9370cf" },
    ],
  },
];

// ─── 4 Cricket Grounds Definitions ────────────────────────────────────────────
const CRICKET_GROUNDS = [
  {
    id: "cricket_1",
    name: "GeminIsland Cricket Oval",
    x: 100,
    z: 116,
    yaw: 0.2,
    accent: "#f6d55c",
    seed: 1701,
    teamName: "ISLAND XI",
    bowler: { id: "npc_cr_1a", name: "Arjun", skin: "#c27d4c", hair: "#181a20", cap: "#2f5696" },
    keeper: { id: "npc_cr_1b", name: "Ben", skin: "#f4cba6", hair: "#7a4b2a", cap: "#2f5696" },
    batter: { id: "npc_cr_1c", name: "Rohan", skin: "#9e5e36", hair: "#181a20", cap: "#df5246" },
    fielder: { id: "npc_cr_1d", name: "Meera", skin: "#c27d4c", hair: "#242024", cap: "#2f5696" },
  },
  {
    id: "cricket_2",
    name: "Westbay Cricket Ground",
    x: -124,
    z: -24,
    yaw: 0,
    accent: "#5ce6db",
    seed: 1733,
    teamName: "WESTBAY XI",
    bowler: { id: "npc_cr_2a", name: "Vikram", skin: "#9e5e36", hair: "#181a20", cap: "#2c7a4b" },
    keeper: { id: "npc_cr_2b", name: "Liam", skin: "#fae0cb", hair: "#c9823b", cap: "#2c7a4b" },
    batter: { id: "npc_cr_2c", name: "Ananya", skin: "#c27d4c", hair: "#181a20", cap: "#f5b82e" },
    fielder: { id: "npc_cr_2d", name: "Noah", skin: "#eab586", hair: "#4a3121", cap: "#2c7a4b" },
  },
  {
    id: "cricket_3",
    name: "Palmview Cricket Ground",
    x: -140,
    z: 20,
    yaw: -0.35,
    accent: "#ffb642",
    seed: 1777,
    teamName: "PALMVIEW XI",
    bowler: { id: "npc_cr_3a", name: "Kabir", skin: "#c27d4c", hair: "#242024", cap: "#df5246" },
    keeper: { id: "npc_cr_3b", name: "Owen", skin: "#f4cba6", hair: "#e8c468", cap: "#df5246" },
    batter: { id: "npc_cr_3c", name: "Sana", skin: "#eab586", hair: "#181a20", cap: "#4c82d4" },
    fielder: { id: "npc_cr_3d", name: "Dev", skin: "#8d5838", hair: "#181a20", cap: "#df5246" },
  },
  {
    id: "cricket_4",
    name: "Harbor Cricket Stadium",
    x: 136,
    z: 88,
    yaw: 0.55,
    accent: "#5ef28c",
    seed: 1811,
    teamName: "HARBOR XI",
    bowler: { id: "npc_cr_4a", name: "Farhan", skin: "#c27d4c", hair: "#181a20", cap: "#47b0a3" },
    keeper: { id: "npc_cr_4b", name: "Chloe", skin: "#fae0cb", hair: "#7a4b2a", cap: "#47b0a3" },
    batter: { id: "npc_cr_4c", name: "Aarav", skin: "#9e5e36", hair: "#181a20", cap: "#ec8438" },
    fielder: { id: "npc_cr_4d", name: "Maya K", skin: "#8d5838", hair: "#181a20", cap: "#47b0a3" },
  },
];

// ─── Voxel Builders for Goals, Floodlights, Balls, Stumps, Bats ───────────────

function buildGoalpostMesh(seed) {
  const v = new Vox(seed);
  // Goal mouth width along Z: -9..9 (~4.0m), height: 0..10 (~2.2m), depth along X: 0..5 (~1.1m)
  // Front crossbar & posts
  v.box(0, 0, -9, 1, 10, -8, "white");
  v.box(0, 0, 8, 1, 10, 9, "white");
  v.box(0, 9, -9, 1, 10, 9, "white");
  // Back frame
  v.box(5, 0, -9, 6, 9, -8, "silver");
  v.box(5, 0, 8, 6, 9, 9, "silver");
  v.box(5, 8, -9, 6, 9, 9, "silver");
  v.box(0, 0, -9, 6, 1, -8, "silver");
  v.box(0, 0, 8, 6, 1, 9, "silver");
  // Crisp voxel net lattice on back & sides
  for (let y = 1; y < 9; y += 2) {
    for (let z = -8; z <= 8; z += 2) {
      v.put(5, y, z, "white");
    }
  }
  for (let x = 1; x < 5; x += 2) {
    for (let y = 2; y < 9; y += 2) {
      v.put(x, y, -9, "white");
      v.put(x, y, 8, "white");
    }
    for (let z = -8; z <= 8; z += 3) {
      v.put(x, 9, z, "white");
    }
  }
  return buildVoxelMesh(v, { scale: 0.22, castShadow: true, receiveShadow: true });
}

function buildFloodlightMesh(seed) {
  const v = new Vox(seed);
  v.box(-1, 0, -1, 1, 2, 1, "concreteDark");
  v.box(0, 2, 0, 1, 24, 1, "steelDark");
  v.box(-2, 23, -1, 3, 27, 2, "charcoal");
  v.box(-2, 24, 2, 3, 26, 3, "warmGlow", 1.45);
  return buildVoxelMesh(v, { scale: 0.22, castShadow: true, receiveShadow: false });
}

function buildFootballBallMesh() {
  const v = new Vox(1901);
  v.sphere(0, 0, 0, 2.2, 2.2, 2.2, (x, y, z) => ((x + y + z) & 1) === 0 ? "white" : "charcoal");
  const mesh = buildVoxelMesh(v, { scale: 0.125, castShadow: true, receiveShadow: true });
  return mesh;
}

function buildCricketStumpsGroup(seed) {
  const grp = new THREE.Group();
  const s = 0.085;
  const stumps = [];
  for (const sx of [-2.4, 0, 2.4]) {
    const sv = new Vox(seed + Math.round(sx * 10));
    sv.box(0, 0, 0, 1, 10, 1, "woodLight");
    const m = buildVoxelMesh(sv, { scale: s, castShadow: true, receiveShadow: true });
    m.position.set(sx * s - s * 0.5, 0, -s * 0.5);
    grp.add(m);
    stumps.push({ mesh: m, baseX: m.position.x, baseZ: m.position.z });
  }
  const bv = new Vox(seed + 77);
  bv.box(-2, 0, 0, 3, 1, 1, "amber");
  const bails = buildVoxelMesh(bv, { scale: s, castShadow: false });
  bails.position.set(-s * 0.5, 10 * s, -s * 0.5);
  grp.add(bails);

  return { group: grp, stumps, bails, baseBailY: 10 * s };
}

function buildCricketBatMesh() {
  const v = new Vox(1945);
  // Rubber grip handle
  v.box(0, 0, 0, 1, 4, 1, "charcoal");
  // Willow blade
  v.box(-1, -7, 0, 2, 0, 1, "woodLight");
  return buildVoxelMesh(v, { scale: 0.11, castShadow: true, receiveShadow: true });
}

function buildCricketBallMesh() {
  const v = new Vox(1977);
  v.sphere(0, 0, 0, 1.35, 1.35, 1.35, "crimson");
  v.put(0, 1, 0, "white");
  return buildVoxelMesh(v, { scale: 0.085, castShadow: true, receiveShadow: false });
}

function buildPavilionBenchMesh(seed, accentHex) {
  const v = new Vox(seed);
  // Shaded team dugout / pavilion bench
  v.box(-8, 0, -2, 8, 1, 3, "concrete2");
  v.box(-7, 1, -1, 7, 3, 1, "wood");
  v.box(-8, 1, -2, -7, 10, -1, "woodDark");
  v.box(7, 1, -2, 8, 10, -1, "woodDark");
  v.box(-9, 10, -3, 9, 11, 4, accentHex);
  return buildVoxelMesh(v, { scale: 0.22, castShadow: true, receiveShadow: true });
}

export function createSportsSystem({ scene, onSportToast, onLocalSportEvent, onCoinsEarned }) {
  const rootGroup = new THREE.Group();
  rootGroup.name = "sports-system";
  scene.add(rootGroup);

  const sharedFootballTex = createFootballTurfTexture();
  const sharedCricketTex = createCricketOvalTexture();

  // Celebration confetti burst pool (zero per-frame GC)
  const MAX_SPARKS = 48;
  const sparkGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  const sparkColors = [0xf6d55c, 0x5ef28c, 0x5ce6db, 0xff7426, 0xec8db0, 0xffffff];
  const sparks = [];
  for (let i = 0; i < MAX_SPARKS; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: sparkColors[i % sparkColors.length] });
    const mesh = new THREE.Mesh(sparkGeo, mat);
    mesh.visible = false;
    mesh.raycast = () => {};
    rootGroup.add(mesh);
    sparks.push({ mesh, mat, active: false, age: 0, maxAge: 1.4, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 });
  }
  let sparkCursor = 0;

  function spawnCelebrationBurst(wx, wy, wz, count = 16) {
    for (let i = 0; i < count; i++) {
      const sp = sparks[sparkCursor];
      sparkCursor = (sparkCursor + 1) % MAX_SPARKS;
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 2.6 + Math.random() * 3.8;
      sp.active = true;
      sp.age = 0;
      sp.maxAge = 1.1 + Math.random() * 0.6;
      sp.x = wx;
      sp.y = wy;
      sp.z = wz;
      sp.vx = Math.cos(ang) * spd;
      sp.vy = 4.2 + Math.random() * 4.5;
      sp.vz = Math.sin(ang) * spd;
      sp.mesh.position.set(wx, wy, wz);
      sp.mesh.visible = true;
    }
  }

  // ─── 1. Build 3 Playable Football Grounds ───────────────────────────────────
  const footballs = FOOTBALL_GROUNDS.map((def) => {
    const grp = new THREE.Group();
    grp.name = `football-${def.id}`;
    grp.position.set(def.x, 0, def.z);
    grp.rotation.y = def.yaw;
    rootGroup.add(grp);

    const halfLen = 11.4; // 22.8m playable length along local X
    const halfWid = 7.2; // 14.4m playable width along local Z

    // Turf plane cleanly lifted above meadow grass with polygonOffset
    const turfGeo = new THREE.PlaneGeometry(24.4, 15.6);
    turfGeo.rotateX(-Math.PI / 2);
    const turfMat = new THREE.MeshStandardMaterial({
      map: sharedFootballTex || undefined,
      color: sharedFootballTex ? 0xffffff : 0x4ba844,
      roughness: 0.9,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const turfMesh = new THREE.Mesh(turfGeo, turfMat);
    turfMesh.position.y = 0.045;
    turfMesh.receiveShadow = true;
    grp.add(turfMesh);

    // Goalposts at x = -halfLen and x = +halfLen
    const goalLeft = buildGoalpostMesh(def.seed + 1);
    goalLeft.position.set(-halfLen, 0.04, 0);
    goalLeft.rotation.y = Math.PI;
    grp.add(goalLeft);

    const goalRight = buildGoalpostMesh(def.seed + 2);
    goalRight.position.set(halfLen, 0.04, 0);
    grp.add(goalRight);

    // 4 Corner Floodlights
    for (const [fx, fz] of [
      [-12.8, -8.4],
      [12.8, -8.4],
      [-12.8, 8.4],
      [12.8, 8.4],
    ]) {
      const fl = buildFloodlightMesh(def.seed + Math.round(fx + fz));
      fl.position.set(fx, 0, fz);
      fl.rotation.y = Math.atan2(-fx, -fz);
      grp.add(fl);
    }

    // Sideline team bench & live 3D Scoreboard
    const bench = buildPavilionBenchMesh(def.seed + 20, def.accent);
    bench.position.set(0, 0, -9.4);
    grp.add(bench);

    const scoreboard = createDynamicScoreboardMesh(def.name, def.accent);
    scoreboard.group.position.set(0, 0, 9.5);
    scoreboard.group.rotation.y = Math.PI;
    grp.add(scoreboard.group);
    scoreboard.renderText(`${def.teamA} 0 - 0 ${def.teamB}`, "WALK ON PITCH · SPACE TO KICK");

    // Physics soccer ball
    const ballMesh = buildFootballBallMesh();
    ballMesh.position.set(0, 0.34, 0);
    grp.add(ballMesh);

    // 4 animated NPC footballers
    const npcs = def.players.map((p, idx) => {
      const rig = buildCharacterAvatarRig(
        sanitizeAppearance({
          skin: p.skin,
          hairStyle: idx % 2 === 0 ? "short" : "ponytail",
          hairColor: p.hair,
          hatStyle: "none",
          eyeStyle: "happy",
          accessory: "none",
          topStyle: "striped",
          topColor: p.top,
          bottomStyle: "shorts",
          bottomColor: p.team === 0 ? "#fcfaf5" : "#262930",
          shoeColor: "#181a20",
        }),
        { isLocalPlayer: false, scale: 0.14, castShadow: true },
      );
      rig.root.position.set(p.homeX, 0.05, p.homeZ);
      grp.add(rig.root);

      const bubble = createSpeechBubbleSprite();
      if (bubble) {
        bubble.position.set(0, 2.5, 0);
        rig.root.add(bubble);
      }

      return {
        ...p,
        rig,
        bubble,
        lx: p.homeX,
        lz: p.homeZ,
        lyaw: p.team === 0 ? -Math.PI * 0.5 : Math.PI * 0.5,
        kickCooldown: idx * 0.4,
        phase: idx * 1.4,
      };
    });

    const cosY = Math.cos(def.yaw);
    const sinY = Math.sin(def.yaw);
    const toWorld = (lx, lz) => ({
      x: def.x + lx * cosY + lz * sinY,
      z: def.z - lx * sinY + lz * cosY,
    });
    const toLocal = (wx, wz) => {
      const dx = wx - def.x;
      const dz = wz - def.z;
      return {
        x: dx * cosY - dz * sinY,
        z: dx * sinY + dz * cosY,
      };
    };

    const sideSpawn = toWorld(0, -6.2);

    return {
      ...def,
      grp,
      turfGeo,
      turfMat,
      scoreboard,
      ballMesh,
      npcs,
      halfLen,
      halfWid,
      ballX: 0,
      ballY: 0.34,
      ballZ: 0,
      ballVx: 0,
      ballVy: 0,
      ballVz: 0,
      homeScore: 0,
      awayScore: 0,
      goalResetTimer: 0,
      lastPlayerTouchSec: -99,
      toWorld,
      toLocal,
      waypoint: {
        id: def.id,
        name: def.name,
        category: "Football Grounds",
        camTx: def.x,
        camTz: def.z,
        camAz: def.yaw + 0.55,
        camEl: 0.52,
        walkX: sideSpawn.x,
        walkZ: sideSpawn.z,
        walkYaw: wrapPi(def.yaw + Math.PI),
        walkPitch: -0.06,
      },
    };
  });

  // ─── 2. Build 4 Playable Cricket Grounds ────────────────────────────────────
  const crickets = CRICKET_GROUNDS.map((def) => {
    const grp = new THREE.Group();
    grp.name = `cricket-${def.id}`;
    grp.position.set(def.x, 0, def.z);
    grp.rotation.y = def.yaw;
    rootGroup.add(grp);

    const ovalRadius = 13.8;
    const stumpDistZ = 5.1; // Batter at z = +5.1, Bowler bowls from z = -5.1 toward +Z

    // Circular lush cricket oval
    const ovalGeo = new THREE.CircleGeometry(ovalRadius, 48);
    ovalGeo.rotateX(-Math.PI / 2);
    const ovalMat = new THREE.MeshStandardMaterial({
      map: sharedCricketTex || undefined,
      color: sharedCricketTex ? 0xffffff : 0x4ea845,
      roughness: 0.9,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const ovalMesh = new THREE.Mesh(ovalGeo, ovalMat);
    ovalMesh.position.y = 0.045;
    ovalMesh.receiveShadow = true;
    grp.add(ovalMesh);

    // Wooden Stumps & Bails at Batter end (+Z) and Bowler end (-Z)
    const batterStumps = buildCricketStumpsGroup(def.seed + 11);
    batterStumps.group.position.set(0, 0.05, stumpDistZ);
    grp.add(batterStumps.group);

    const bowlerStumps = buildCricketStumpsGroup(def.seed + 22);
    bowlerStumps.group.position.set(0, 0.05, -stumpDistZ);
    grp.add(bowlerStumps.group);

    // Subtle golden timing ring right in front of batting crease
    const ringGeo = new THREE.RingGeometry(0.45, 0.62, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffe29a,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    const timingRing = new THREE.Mesh(ringGeo, ringMat);
    timingRing.position.set(0, 0.075, stumpDistZ - 1.15);
    grp.add(timingRing);

    // White Sight Screen behind bowler end + Pavilion Bench + Live 3D Scoreboard
    const ssv = new Vox(def.seed + 30);
    ssv.box(-6, 0, 0, 6, 12, 1, "white");
    ssv.box(-6, 0, 0, -5, 12, 2, "slate");
    ssv.box(5, 0, 0, 6, 12, 2, "slate");
    const sightScreen = buildVoxelMesh(ssv, { scale: 0.22, castShadow: true });
    sightScreen.position.set(0, 0, -ovalRadius - 0.8);
    grp.add(sightScreen);

    const pavilion = buildPavilionBenchMesh(def.seed + 40, def.accent);
    pavilion.position.set(ovalRadius + 1.2, 0, 0);
    pavilion.rotation.y = -Math.PI * 0.5;
    grp.add(pavilion);

    const scoreboard = createDynamicScoreboardMesh(def.name, def.accent);
    scoreboard.group.position.set(-ovalRadius - 1.2, 0, 0);
    scoreboard.group.rotation.y = Math.PI * 0.5;
    grp.add(scoreboard.group);
    scoreboard.renderText(`${def.teamName}  0 / 0`, "OVERS 0.0 · [E] TO BAT");

    // Red voxel cricket ball
    const ballMesh = buildCricketBallMesh();
    ballMesh.position.set(0, 0.25, -stumpDistZ);
    grp.add(ballMesh);

    // Helper to build a crisp white-kit cricket athlete
    const makeCricketer = (spec, lx, lz, roleLabel, withBat = false) => {
      const rig = buildCharacterAvatarRig(
        sanitizeAppearance({
          skin: spec.skin,
          hairStyle: "short",
          hairColor: spec.hair,
          hatStyle: "cap",
          hatColor: spec.cap,
          eyeStyle: "happy",
          accessory: "none",
          topStyle: "tee",
          topColor: "#fcfaf5",
          bottomStyle: "cuffed",
          bottomColor: "#f2eadb",
          shoeColor: "#fcfaf5",
        }),
        { isLocalPlayer: false, scale: 0.14, castShadow: true },
      );
      rig.root.position.set(lx, 0.05, lz);
      grp.add(rig.root);

      let bat = null;
      if (withBat) {
        bat = buildCricketBatMesh();
        bat.position.set(-0.08, -0.35, 0.18);
        bat.rotation.x = 0.25;
        rig.rightArm.add(bat);
      }

      const bubble = createSpeechBubbleSprite();
      if (bubble) {
        bubble.position.set(0, 2.55, 0);
        rig.root.add(bubble);
      }

      return {
        id: spec.id,
        name: spec.name,
        role: `${roleLabel} at ${def.name}`,
        rig,
        bat,
        bubble,
        homeX: lx,
        homeZ: lz,
        lx,
        lz,
        lyaw: 0,
      };
    };

    const bowler = makeCricketer(def.bowler, 0.35, -stumpDistZ - 3.6, "Fast Bowler");
    const keeper = makeCricketer(def.keeper, 0, stumpDistZ + 2.4, "Wicketkeeper");
    const npcBatter = makeCricketer(def.batter, 0.45, stumpDistZ - 1.05, "Opening Batter", true);
    const fielder = makeCricketer(def.fielder, -7.8, -1.8, "Star Fielder");

    // Player's visual cricket bat mounted cleanly when human takes guard
    const playerBatPivot = new THREE.Group();
    const playerBat = buildCricketBatMesh();
    playerBat.position.set(0, -0.45, -0.45);
    playerBatPivot.add(playerBat);
    playerBatPivot.position.set(0.38, 1.05, stumpDistZ - 0.85);
    playerBatPivot.visible = false;
    grp.add(playerBatPivot);

    const cosY = Math.cos(def.yaw);
    const sinY = Math.sin(def.yaw);
    const toWorld = (lx, lz) => ({
      x: def.x + lx * cosY + lz * sinY,
      z: def.z - lx * sinY + lz * cosY,
    });

    const creaseWorld = toWorld(0, stumpDistZ - 0.85);
    const sideSpawn = toWorld(6.8, 5.2);

    return {
      ...def,
      grp,
      ovalGeo,
      ovalMat,
      ringGeo,
      ringMat,
      timingRing,
      scoreboard,
      batterStumps,
      bowlerStumps,
      ballMesh,
      bowler,
      keeper,
      npcBatter,
      fielder,
      playerBatPivot,
      ovalRadius,
      stumpDistZ,
      // Live match state
      runs: 0,
      wickets: 0,
      balls: 0,
      lastResultText: "READY",
      // Ball delivery state machine: "runup" | "bowled" | "hit" | "dead"
      phaseState: "runup",
      stateTimer: 1.4,
      deliverySpeed: 10.5,
      ballX: 0,
      ballY: 0.9,
      ballZ: -stumpDistZ,
      ballVx: 0,
      ballVy: 0,
      ballVz: 0,
      bounced: false,
      stumpsBroken: false,
      playerBatting: false,
      swingAnimTimer: 0,
      swingWindowUsed: false,
      toWorld,
      creaseWorld,
      waypoint: {
        id: def.id,
        name: def.name,
        category: "Cricket Grounds",
        camTx: def.x,
        camTz: def.z,
        camAz: def.yaw + 0.5,
        camEl: 0.48,
        walkX: sideSpawn.x,
        walkZ: sideSpawn.z,
        walkYaw: wrapPi(def.yaw + 0.85),
        walkPitch: -0.05,
      },
    };
  });

  let activeCricketId = null;

  function formatOvers(balls) {
    return `${Math.floor(balls / 6)}.${balls % 6}`;
  }

  function updateCricketScoreboard(cr) {
    cr.scoreboard.renderText(
      `${cr.teamName}  ${cr.runs} / ${cr.wickets}`,
      `OVERS ${formatOvers(cr.balls)} · ${cr.lastResultText}`,
    );
  }

  function updateFootballScoreboard(fb, subtitle = "WALK ON PITCH · SPACE TO KICK") {
    fb.scoreboard.renderText(`${fb.teamA} ${fb.homeScore} - ${fb.awayScore} ${fb.teamB}`, subtitle);
  }

  function resetCricketStumps(cr) {
    cr.stumpsBroken = false;
    for (const st of cr.batterStumps.stumps) {
      st.mesh.position.set(st.baseX, 0, st.baseZ);
      st.mesh.rotation.set(0, 0, 0);
    }
    cr.batterStumps.bails.position.y = cr.batterStumps.baseBailY;
    cr.batterStumps.bails.rotation.set(0, 0, 0);
  }

  function breakCricketStumps(cr) {
    cr.stumpsBroken = true;
    cr.batterStumps.stumps.forEach((st, idx) => {
      st.mesh.rotation.x = 0.8 + idx * 0.2;
      st.mesh.rotation.z = (idx - 1) * 0.55;
      st.mesh.position.z = st.baseZ + 0.45;
    });
    cr.batterStumps.bails.position.y = 0.08;
    cr.batterStumps.bails.rotation.z = 1.1;
  }

  function startNextDelivery(cr) {
    resetCricketStumps(cr);
    cr.phaseState = "runup";
    cr.stateTimer = cr.playerBatting ? 1.35 : 2.1;
    cr.bounced = false;
    cr.swingWindowUsed = false;
    cr.ballX = 0.35;
    cr.ballY = 1.0;
    cr.ballZ = -cr.stumpDistZ - 3.2;
    cr.ballVx = 0;
    cr.ballVy = 0;
    cr.ballVz = 0;
  }

  function releaseCricketDelivery(cr) {
    cr.phaseState = "bowled";
    cr.stateTimer = 0;
    cr.bounced = false;
    cr.swingWindowUsed = false;
    // Varied deliveries: pace, gentle swing, or flighted spin
    const variety = Math.random();
    cr.deliverySpeed = variety < 0.38 ? 11.4 : variety < 0.72 ? 9.4 : 7.8;
    cr.ballX = (Math.random() - 0.5) * 0.34;
    cr.ballY = 1.38;
    cr.ballZ = -cr.stumpDistZ + 0.2;
    cr.ballVx = -cr.ballX * 0.65; // Aim cleanly toward the stumps!
    cr.ballVy = variety < 0.72 ? -1.9 : 1.1;
    cr.ballVz = cr.deliverySpeed;
  }

  // ─── Player Cricket Batting Controls ────────────────────────────────────────

  function startBattingAt(cricketId) {
    const cr = crickets.find((c) => c.id === cricketId);
    if (!cr) return null;
    if (activeCricketId && activeCricketId !== cricketId) {
      leaveCricket();
    }
    activeCricketId = cr.id;
    cr.playerBatting = true;
    cr.npcBatter.rig.root.visible = false;
    cr.playerBatPivot.visible = true;
    cr.lastResultText = "PLAYING! SPACE TO SWING";
    updateCricketScoreboard(cr);
    startNextDelivery(cr);

    const stanceWorld = cr.toWorld(0, cr.stumpDistZ - 0.6);
    return {
      venueId: cr.id,
      venueName: cr.name,
      x: stanceWorld.x,
      z: stanceWorld.z,
      // Look straight down the pitch toward local -Z (bowler!) -> yaw = cr.yaw
      yaw: cr.yaw,
      pitch: -0.08,
    };
  }

  function leaveCricket() {
    if (!activeCricketId) return null;
    const cr = crickets.find((c) => c.id === activeCricketId);
    activeCricketId = null;
    if (!cr) return null;
    cr.playerBatting = false;
    cr.npcBatter.rig.root.visible = true;
    cr.playerBatPivot.visible = false;
    cr.lastResultText = "OVERS CONTINUE";
    updateCricketScoreboard(cr);
    const exitWorld = cr.toWorld(5.2, cr.stumpDistZ - 0.5);
    return { x: exitWorld.x, z: exitWorld.z, yaw: cr.yaw };
  }

  function swingCricketBat() {
    if (!activeCricketId) return false;
    const cr = crickets.find((c) => c.id === activeCricketId);
    if (!cr) return false;

    cr.swingAnimTimer = 0.38;
    if (cr.phaseState !== "bowled" || cr.swingWindowUsed) {
      playSportCue("bat_hit");
      return true;
    }

    const idealZ = cr.stumpDistZ - 1.15;
    const distZ = Math.abs(cr.ballZ - idealZ);

    if (distZ > 2.65) {
      // Swung too early — wait for the ball to get closer!
      return true;
    }

    cr.swingWindowUsed = true;
    cr.phaseState = "hit";
    cr.stateTimer = 2.4;
    cr.balls += 1;

    // Timing quality determines SIX, FOUR, or 1-3 runs!
    let runsScored = 1;
    let label = "1 RUN!";
    let loftVy = 4.2;
    let speedOut = 9.5;
    let coins = 5;

    if (distZ <= 0.62) {
      runsScored = 6;
      label = "MASSIVE SIX! +6";
      loftVy = 11.2;
      speedOut = 17.5;
      coins = 25;
      playSportCue("six");
    } else if (distZ <= 1.25) {
      runsScored = 4;
      label = "CRACKING FOUR! +4";
      loftVy = 5.4;
      speedOut = 14.5;
      coins = 15;
      playSportCue("four");
    } else if (distZ <= 1.85) {
      runsScored = 2;
      label = "2 RUNS!";
      loftVy = 4.8;
      speedOut = 10.5;
      coins = 8;
      playSportCue("bat_hit");
    } else {
      runsScored = 1;
      label = "QUICK SINGLE! +1";
      loftVy = 3.5;
      speedOut = 7.8;
      coins = 5;
      playSportCue("bat_hit");
    }

    const angle = (Math.random() - 0.5) * 1.45; // Drive straight/covers/mid-wicket toward -Z
    cr.ballVx = Math.sin(angle) * speedOut;
    cr.ballVz = -Math.cos(angle) * speedOut;
    cr.ballVy = loftVy;
    cr.runs += runsScored;
    cr.lastResultText = label;
    updateCricketScoreboard(cr);

    const burstWorld = cr.toWorld(cr.ballX, cr.ballZ);
    if (runsScored >= 4) {
      spawnCelebrationBurst(burstWorld.x, 1.4, burstWorld.z, runsScored === 6 ? 22 : 14);
    }

    onCoinsEarned?.(coins, `${cr.name}: ${label}`);
    onSportToast?.(`${cr.name} — ${label} (${cr.runs}/${cr.wickets})`);
    onLocalSportEvent?.({
      venueId: cr.id,
      kind: "cricket_hit",
      vx: cr.ballVx,
      vy: cr.ballVy,
      vz: cr.ballVz,
      runs: cr.runs,
      wickets: cr.wickets,
      balls: cr.balls,
      label,
    });
    return true;
  }

  // ─── Player Football Kick Control ───────────────────────────────────────────

  function kickNearestFootball(playerX, playerZ, playerYaw, power = 14.5) {
    let bestFb = null;
    let bestD = 3.8;
    for (const fb of footballs) {
      const bw = fb.toWorld(fb.ballX, fb.ballZ);
      const d = Math.hypot(bw.x - playerX, bw.z - playerZ);
      if (d < bestD) {
        bestD = d;
        bestFb = fb;
      }
    }
    if (!bestFb) return false;

    const fwdWorldX = -Math.sin(playerYaw);
    const fwdWorldZ = -Math.cos(playerYaw);
    const cosY = Math.cos(bestFb.yaw);
    const sinY = Math.sin(bestFb.yaw);
    // Transform world kick direction into pitch-local velocity
    const lvx = (fwdWorldX * cosY - fwdWorldZ * sinY) * power;
    const lvz = (fwdWorldX * sinY + fwdWorldZ * cosY) * power;

    bestFb.ballVx = lvx;
    bestFb.ballVz = lvz;
    bestFb.ballVy = 4.6 + Math.random() * 1.4;
    bestFb.lastPlayerTouchSec = performance.now() * 0.001;
    playSportCue("kick");

    onLocalSportEvent?.({
      venueId: bestFb.id,
      kind: "football_kick",
      x: bestFb.ballX,
      z: bestFb.ballZ,
      vx: bestFb.ballVx,
      vy: bestFb.ballVy,
      vz: bestFb.ballVz,
    });
    return true;
  }

  // ─── Queries for Engine Interaction, Places Menu & NPC Talk ─────────────────

  function getNearbySportAction(playerX, playerZ) {
    if (activeCricketId) {
      const cr = crickets.find((c) => c.id === activeCricketId);
      if (cr) {
        return {
          kind: "cricket_leave",
          venueId: cr.id,
          venueName: cr.name,
          label: `Leave ${cr.name}`,
          keyHint: "E",
        };
      }
    }

    // Check near any cricket ground batting crease
    for (const cr of crickets) {
      const dCrease = Math.hypot(playerX - cr.creaseWorld.x, playerZ - cr.creaseWorld.z);
      const dCenter = Math.hypot(playerX - cr.x, playerZ - cr.z);
      if (dCrease < 4.5 || dCenter < cr.ovalRadius - 0.5) {
        return {
          kind: "cricket_bat",
          venueId: cr.id,
          venueName: cr.name,
          label: `Play Cricket at ${cr.name}`,
          keyHint: "E",
        };
      }
    }

    // Check near any football ball
    for (const fb of footballs) {
      const bw = fb.toWorld(fb.ballX, fb.ballZ);
      const dBall = Math.hypot(playerX - bw.x, playerZ - bw.z);
      if (dBall < 3.4) {
        return {
          kind: "football_kick",
          venueId: fb.id,
          venueName: fb.name,
          label: `Kick Ball (${fb.name})`,
          keyHint: "E",
        };
      }
    }
    return null;
  }

  function getActiveFieldActivity(playerX, playerZ) {
    if (activeCricketId) {
      const cr = crickets.find((c) => c.id === activeCricketId);
      if (cr) {
        return {
          mode: "cricket",
          venueId: cr.id,
          venueName: cr.name,
          scoreText: `${cr.runs}/${cr.wickets} (${formatOvers(cr.balls)})`,
        };
      }
    }
    for (const fb of footballs) {
      const loc = fb.toLocal(playerX, playerZ);
      if (Math.abs(loc.x) <= fb.halfLen + 1.5 && Math.abs(loc.z) <= fb.halfWid + 1.5) {
        return {
          mode: "football",
          venueId: fb.id,
          venueName: fb.name,
          scoreText: `${fb.teamA} ${fb.homeScore} - ${fb.awayScore} ${fb.teamB}`,
        };
      }
    }
    return null;
  }

  function applyRemoteSportEvent(ev) {
    if (!ev || !ev.venueId) return;
    const fb = footballs.find((f) => f.id === ev.venueId);
    if (fb) {
      if (ev.kind === "football_kick") {
        if (typeof ev.x === "number") fb.ballX = ev.x;
        if (typeof ev.z === "number") fb.ballZ = ev.z;
        if (typeof ev.vx === "number") fb.ballVx = ev.vx;
        if (typeof ev.vy === "number") fb.ballVy = ev.vy;
        if (typeof ev.vz === "number") fb.ballVz = ev.vz;
      } else if (ev.kind === "football_goal") {
        if (typeof ev.homeScore === "number") fb.homeScore = ev.homeScore;
        if (typeof ev.awayScore === "number") fb.awayScore = ev.awayScore;
        updateFootballScoreboard(fb, "GOAL SCORED!");
      }
      return;
    }
    const cr = crickets.find((c) => c.id === ev.venueId);
    if (cr && ev.kind === "cricket_hit") {
      if (typeof ev.runs === "number") cr.runs = ev.runs;
      if (typeof ev.wickets === "number") cr.wickets = ev.wickets;
      if (typeof ev.balls === "number") cr.balls = ev.balls;
      if (typeof ev.label === "string") cr.lastResultText = ev.label;
      if (typeof ev.vx === "number" && typeof ev.vz === "number") {
        cr.phaseState = "hit";
        cr.stateTimer = 2.0;
        cr.ballVx = ev.vx;
        cr.ballVy = ev.vy ?? 5;
        cr.ballVz = ev.vz;
      }
      updateCricketScoreboard(cr);
    }
  }

  function getNpcPeople() {
    const people = [];
    for (const fb of footballs) {
      for (const npc of fb.npcs) {
        const w = fb.toWorld(npc.lx, npc.lz);
        people.push({
          id: npc.id,
          name: npc.name,
          role: `Football Player on ${npc.team === 0 ? fb.teamA : fb.teamB} Team`,
          location: fb.name,
          x: w.x,
          y: 0.05,
          z: w.z,
          kind: "footballer",
        });
      }
    }
    for (const cr of crickets) {
      for (const npc of [cr.bowler, cr.keeper, cr.npcBatter, cr.fielder]) {
        if (npc === cr.npcBatter && cr.playerBatting) continue;
        const w = cr.toWorld(npc.lx, npc.lz);
        people.push({
          id: npc.id,
          name: npc.name,
          role: npc.role,
          location: cr.name,
          x: w.x,
          y: 0.05,
          z: w.z,
          kind: "cricketer",
        });
      }
    }
    return people;
  }

  function showNpcSpeech(npcId, text, durationSec = 8.0) {
    for (const fb of footballs) {
      for (const npc of fb.npcs) {
        if (npc.id === npcId) {
          npc.bubble?.userData?.setText?.(text, durationSec);
          return true;
        }
      }
    }
    for (const cr of crickets) {
      for (const npc of [cr.bowler, cr.keeper, cr.npcBatter, cr.fielder]) {
        if (npc.id === npcId) {
          npc.bubble?.userData?.setText?.(text, durationSec);
          return true;
        }
      }
    }
    return false;
  }

  function getObstacleCircles() {
    const placementExclusions = [];
    for (const fb of footballs) {
      placementExclusions.push({ x: fb.x, z: fb.z, r: 15.2 });
    }
    for (const cr of crickets) {
      placementExclusions.push({ x: cr.x, z: cr.z, r: 15.4 });
    }
    return { walkObstacles: [], placementExclusions };
  }

  function getWaypoints() {
    return [...footballs.map((f) => f.waypoint), ...crickets.map((c) => c.waypoint)];
  }

  // ─── Frame Simulation Step ──────────────────────────────────────────────────

  function step(dt, t, playerPos = null) {
    const safeDt = Math.max(0.001, Math.min(0.06, dt));
    const nowSec = t;

    // A. Step 3 Football Grounds
    for (const fb of footballs) {
      if (fb.goalResetTimer > 0) {
        fb.goalResetTimer -= safeDt;
        if (fb.goalResetTimer <= 0) {
          fb.ballX = 0;
          fb.ballY = 0.34;
          fb.ballZ = 0;
          fb.ballVx = 0;
          fb.ballVy = 0;
          fb.ballVz = 0;
          updateFootballScoreboard(fb, "WALK ON PITCH · SPACE TO KICK");
        }
      } else {
        // Player gentle dribbling when walking into the soccer ball!
        if (playerPos && playerPos.active) {
          const pLoc = fb.toLocal(playerPos.x, playerPos.z);
          if (Math.abs(pLoc.x) <= fb.halfLen + 1.5 && Math.abs(pLoc.z) <= fb.halfWid + 1.5) {
            const dx = fb.ballX - pLoc.x;
            const dz = fb.ballZ - pLoc.z;
            const d = Math.hypot(dx, dz);
            if (d < 1.15 && d > 0.001 && fb.ballY < 1.1) {
              const pushSpeed = Math.max(4.6, (playerPos.speed || 4.0) * 1.35);
              fb.ballVx = (dx / d) * pushSpeed;
              fb.ballVz = (dz / d) * pushSpeed;
              fb.ballVy = Math.max(fb.ballVy, 0.9);
              fb.lastPlayerTouchSec = nowSec;
            }
          }
        }

        // Integrate soccer ball physics
        fb.ballVy -= 15.5 * safeDt;
        fb.ballX += fb.ballVx * safeDt;
        fb.ballY += fb.ballVy * safeDt;
        fb.ballZ += fb.ballVz * safeDt;

        if (fb.ballY <= 0.34) {
          fb.ballY = 0.34;
          if (Math.abs(fb.ballVy) > 1.3) {
            fb.ballVy = -fb.ballVy * 0.52;
          } else {
            fb.ballVy = 0;
          }
          const drag = Math.exp(-safeDt * 1.45);
          fb.ballVx *= drag;
          fb.ballVz *= drag;
        }

        // Goal check: x beyond ±halfLen and inside goal mouth |z| < 2.05
        if (Math.abs(fb.ballX) >= fb.halfLen && Math.abs(fb.ballZ) <= 2.05 && fb.ballY <= 2.35) {
          const scoredRight = fb.ballX > 0;
          if (scoredRight) fb.homeScore += 1;
          else fb.awayScore += 1;

          fb.goalResetTimer = 2.4;
          fb.ballVx *= 0.25;
          fb.ballVz *= 0.25;
          const scorer = scoredRight ? fb.teamA : fb.teamB;
          updateFootballScoreboard(fb, `GOAL FOR ${scorer.toUpperCase()}!`);
          const gw = fb.toWorld(fb.ballX, fb.ballZ);
          spawnCelebrationBurst(gw.x, 1.8, gw.z, 20);

          const playerNearby =
            playerPos && Math.hypot(playerPos.x - fb.x, playerPos.z - fb.z) < 28;
          if (playerNearby || nowSec - fb.lastPlayerTouchSec < 8.0) {
            playSportCue("goal");
            onCoinsEarned?.(15, `Goal at ${fb.name}!`);
            onSportToast?.(
              `GOAL! ${fb.name} — ${fb.teamA} ${fb.homeScore} - ${fb.awayScore} ${fb.teamB} (+15 coins)`,
            );
            onLocalSportEvent?.({
              venueId: fb.id,
              kind: "football_goal",
              homeScore: fb.homeScore,
              awayScore: fb.awayScore,
            });
          }
        } else {
          // Pitch touchline & endline soft bounce
          if (fb.ballX > fb.halfLen - 0.3) {
            fb.ballX = fb.halfLen - 0.3;
            fb.ballVx = -Math.abs(fb.ballVx) * 0.65;
          } else if (fb.ballX < -fb.halfLen + 0.3) {
            fb.ballX = -fb.halfLen + 0.3;
            fb.ballVx = Math.abs(fb.ballVx) * 0.65;
          }
          if (fb.ballZ > fb.halfWid - 0.3) {
            fb.ballZ = fb.halfWid - 0.3;
            fb.ballVz = -Math.abs(fb.ballVz) * 0.65;
          } else if (fb.ballZ < -fb.halfWid + 0.3) {
            fb.ballZ = -fb.halfWid + 0.3;
            fb.ballVz = Math.abs(fb.ballVz) * 0.65;
          }
        }
      }

      fb.ballMesh.position.set(fb.ballX, fb.ballY, fb.ballZ);
      fb.ballMesh.rotation.z -= fb.ballVx * safeDt * 1.9;
      fb.ballMesh.rotation.x += fb.ballVz * safeDt * 1.9;

      // Animate 4 NPC footballers chasing/passing/kicking lively!
      let closestIdx = -1;
      let closestDist = Infinity;
      for (let i = 0; i < fb.npcs.length; i++) {
        const n = fb.npcs[i];
        const d = Math.hypot(fb.ballX - n.lx, fb.ballZ - n.lz);
        if (d < closestDist) {
          closestDist = d;
          closestIdx = i;
        }
      }

      const humanDribbles = nowSec - fb.lastPlayerTouchSec < 1.8;

      for (let i = 0; i < fb.npcs.length; i++) {
        const n = fb.npcs[i];
        if (n.kickCooldown > 0) n.kickCooldown -= safeDt;

        // Closest NPC chases the ball; others hold formation with natural motion
        const isChaser = i === closestIdx && fb.goalResetTimer <= 0;
        const targetX = isChaser
          ? fb.ballX + (humanDribbles ? (n.team === 0 ? -2.2 : 2.2) : 0)
          : n.homeX + Math.sin(t * 0.9 + n.phase) * 2.2 + fb.ballX * 0.25;
        const targetZ = isChaser
          ? fb.ballZ
          : n.homeZ + Math.cos(t * 0.75 + n.phase) * 1.8 + fb.ballZ * 0.2;

        const dx = targetX - n.lx;
        const dz = targetZ - n.lz;
        const dist = Math.hypot(dx, dz);
        let speed = 0;
        if (dist > 0.35) {
          const maxSpd = isChaser ? 4.4 : 2.8;
          speed = Math.min(maxSpd, dist * 2.4);
          n.lx += (dx / dist) * speed * safeDt;
          n.lz += (dz / dist) * speed * safeDt;
          n.lx = Math.max(-fb.halfLen + 1.1, Math.min(fb.halfLen - 1.1, n.lx));
          n.lz = Math.max(-fb.halfWid + 1.0, Math.min(fb.halfWid - 1.0, n.lz));
          n.lyaw = lerpAngle(n.lyaw, Math.atan2(-dx, -dz), 1 - Math.exp(-safeDt * 9));
        }

        // NPC kicks toward opponent goal when close and human isn't currently dribbling
        if (!humanDribbles && fb.goalResetTimer <= 0 && n.kickCooldown <= 0) {
          const dBall = Math.hypot(fb.ballX - n.lx, fb.ballZ - n.lz);
          if (dBall < 0.95 && fb.ballY < 0.8) {
            const goalX = n.team === 0 ? fb.halfLen : -fb.halfLen;
            const goalZ = (Math.random() - 0.5) * 3.4;
            const kx = goalX - fb.ballX;
            const kz = goalZ - fb.ballZ;
            const kl = Math.hypot(kx, kz) || 1;
            const kPow = 8.2 + Math.random() * 4.2;
            fb.ballVx = (kx / kl) * kPow;
            fb.ballVz = (kz / kl) * kPow;
            fb.ballVy = 1.6 + Math.random() * 1.8;
            n.kickCooldown = 2.0;
          }
        }

        n.rig.root.position.set(n.lx, 0.05, n.lz);
        n.rig.applyPose({
          dt: safeDt,
          t: t + n.phase,
          yaw: n.lyaw,
          pitch: 0,
          speed,
          anim: fb.goalResetTimer > 0.4 ? "wave" : speed > 3.5 ? "run" : speed > 0.4 ? "walk" : "idle",
          waveTimer: fb.goalResetTimer > 0.4 ? 1.0 : 0,
          isFirstPerson: false,
        });
        n.bubble?.userData?.step?.(safeDt);
      }
    }

    // B. Step 4 Cricket Grounds
    for (const cr of crickets) {
      // Animate player's cricket bat swing when batting
      if (cr.playerBatting) {
        if (cr.swingAnimTimer > 0) {
          cr.swingAnimTimer = Math.max(0, cr.swingAnimTimer - safeDt);
          const u = 1 - cr.swingAnimTimer / 0.38;
          cr.playerBatPivot.rotation.x = Math.sin(u * Math.PI) * 1.55;
          cr.playerBatPivot.rotation.y = Math.sin(u * Math.PI) * 0.7;
        } else {
          cr.playerBatPivot.rotation.x = -0.15 + Math.sin(t * 3.2) * 0.05;
          cr.playerBatPivot.rotation.y = 0;
        }
        // Pulse subtle timing ring brighter when ball enters sweet spot!
        const sweet =
          cr.phaseState === "bowled" && Math.abs(cr.ballZ - (cr.stumpDistZ - 1.15)) < 2.0;
        cr.ringMat.color.setHex(sweet ? 0x5ef28c : 0xffe29a);
        cr.ringMat.opacity = sweet ? 0.92 : 0.45;
      } else {
        cr.ringMat.opacity = 0.25;
      }

      // Cricket delivery & ball physics state machine
      if (cr.phaseState === "runup") {
        cr.stateTimer -= safeDt;
        const frac = Math.max(0, Math.min(1, 1 - cr.stateTimer / (cr.playerBatting ? 1.35 : 2.1)));
        cr.bowler.lz = -cr.stumpDistZ - 3.6 + frac * 3.8;
        cr.ballX = cr.bowler.lx;
        cr.ballY = 1.05;
        cr.ballZ = cr.bowler.lz + 0.3;
        if (cr.stateTimer <= 0) {
          releaseCricketDelivery(cr);
        }
      } else if (cr.phaseState === "bowled") {
        cr.ballVy -= 11.5 * safeDt;
        cr.ballX += cr.ballVx * safeDt;
        cr.ballY += cr.ballVy * safeDt;
        cr.ballZ += cr.ballVz * safeDt;

        // Bounce once off the golden clay pitch!
        if (cr.ballY <= 0.14) {
          cr.ballY = 0.14;
          cr.ballVy = Math.max(2.6, Math.abs(cr.ballVy) * 0.62);
          cr.bounced = true;
        }

        // Autonomous NPC batter swings cleanly when no human is batting
        if (!cr.playerBatting && !cr.swingWindowUsed && cr.ballZ >= cr.stumpDistZ - 1.4) {
          cr.swingWindowUsed = true;
          if (Math.random() < 0.82) {
            cr.phaseState = "hit";
            cr.stateTimer = 2.2;
            const ang = (Math.random() - 0.5) * 1.4;
            const pwr = 8 + Math.random() * 7;
            cr.ballVx = Math.sin(ang) * pwr;
            cr.ballVz = -Math.cos(ang) * pwr;
            cr.ballVy = 4.0 + Math.random() * 4.5;
            cr.balls += 1;
            const rAdd = pwr > 13.5 ? 6 : pwr > 11.2 ? 4 : 1;
            cr.runs += rAdd;
            cr.lastResultText = rAdd >= 4 ? `${rAdd} RUNS!` : "1 RUN";
            updateCricketScoreboard(cr);
          }
        }

        // Check stumps collision (BOWLED!) or past wicketkeeper
        if (cr.ballZ >= cr.stumpDistZ - 0.1) {
          if (Math.abs(cr.ballX) < 0.42 && cr.ballY < 1.15 && !cr.stumpsBroken) {
            breakCricketStumps(cr);
            cr.phaseState = "dead";
            cr.stateTimer = 2.0;
            cr.balls += 1;
            cr.wickets = (cr.wickets + 1) % 10;
            cr.lastResultText = "BOWLED!";
            updateCricketScoreboard(cr);
            if (cr.playerBatting) {
              playSportCue("bowled");
              onSportToast?.(`${cr.name} — BOWLED! Clean through the gate (${cr.runs}/${cr.wickets})`);
            }
          } else if (cr.ballZ >= cr.stumpDistZ + 2.2) {
            cr.phaseState = "dead";
            cr.stateTimer = 1.4;
            cr.balls += 1;
            cr.lastResultText = "DOT BALL";
            updateCricketScoreboard(cr);
          }
        }
      } else if (cr.phaseState === "hit") {
        cr.stateTimer -= safeDt;
        cr.ballVy -= 13.5 * safeDt;
        cr.ballX += cr.ballVx * safeDt;
        cr.ballY += cr.ballVy * safeDt;
        cr.ballZ += cr.ballVz * safeDt;
        if (cr.ballY <= 0.14) {
          cr.ballY = 0.14;
          cr.ballVy = Math.abs(cr.ballVy) > 1.2 ? -cr.ballVy * 0.45 : 0;
          cr.ballVx *= Math.exp(-safeDt * 1.8);
          cr.ballVz *= Math.exp(-safeDt * 1.8);
        }
        if (cr.stateTimer <= 0) {
          startNextDelivery(cr);
        }
      } else {
        // "dead"
        cr.stateTimer -= safeDt;
        if (cr.stateTimer <= 0) {
          startNextDelivery(cr);
        }
      }

      cr.ballMesh.position.set(cr.ballX, Math.max(0.14, cr.ballY), cr.ballZ);

      // Animate Bowler, Keeper, NPC Batter, and Fielder
      cr.bowler.rig.root.position.set(cr.bowler.lx, 0.05, cr.bowler.lz);
      cr.bowler.rig.applyPose({
        dt: safeDt,
        t,
        yaw: Math.PI, // Facing +Z toward batter
        speed: cr.phaseState === "runup" ? 4.8 : 0,
        anim: cr.phaseState === "runup" ? "run" : "idle",
        isFirstPerson: false,
      });

      cr.keeper.rig.root.position.set(cr.keeper.lx, 0.05, cr.keeper.lz);
      cr.keeper.rig.applyPose({
        dt: safeDt,
        t: t + 0.5,
        yaw: 0, // Facing -Z toward pitch
        speed: 0,
        anim: "idle",
        isFirstPerson: false,
      });

      if (!cr.playerBatting) {
        cr.npcBatter.rig.root.position.set(cr.npcBatter.lx, 0.05, cr.npcBatter.lz);
        cr.npcBatter.rig.applyPose({
          dt: safeDt,
          t: t + 1.1,
          yaw: 0,
          speed: 0,
          anim: cr.phaseState === "hit" ? "wave" : "idle",
          waveTimer: cr.phaseState === "hit" ? 0.5 : 0,
          isFirstPerson: false,
        });
      }

      // Fielder tracks hit ball gently
      const fGoalX = cr.phaseState === "hit" ? Math.max(-11, Math.min(11, cr.ballX * 0.7)) : cr.fielder.homeX;
      const fGoalZ = cr.phaseState === "hit" ? Math.max(-11, Math.min(11, cr.ballZ * 0.7)) : cr.fielder.homeZ;
      const fdx = fGoalX - cr.fielder.lx;
      const fdz = fGoalZ - cr.fielder.lz;
      const fd = Math.hypot(fdx, fdz);
      let fSpd = 0;
      if (fd > 0.35) {
        fSpd = Math.min(4.0, fd * 2.2);
        cr.fielder.lx += (fdx / fd) * fSpd * safeDt;
        cr.fielder.lz += (fdz / fd) * fSpd * safeDt;
        cr.fielder.lyaw = lerpAngle(cr.fielder.lyaw, Math.atan2(-fdx, -fdz), 1 - Math.exp(-safeDt * 8));
      } else {
        cr.fielder.lyaw = lerpAngle(cr.fielder.lyaw, Math.atan2(cr.fielder.lx, cr.fielder.lz), 1 - Math.exp(-safeDt * 5));
      }
      cr.fielder.rig.root.position.set(cr.fielder.lx, 0.05, cr.fielder.lz);
      cr.fielder.rig.applyPose({
        dt: safeDt,
        t: t + 2.0,
        yaw: cr.fielder.lyaw,
        speed: fSpd,
        anim: fSpd > 2.8 ? "run" : fSpd > 0.3 ? "walk" : "idle",
        isFirstPerson: false,
      });

      cr.bowler.bubble?.userData?.step?.(safeDt);
      cr.keeper.bubble?.userData?.step?.(safeDt);
      cr.npcBatter.bubble?.userData?.step?.(safeDt);
      cr.fielder.bubble?.userData?.step?.(safeDt);
    }

    // C. Step celebration sparkles
    for (let i = 0; i < MAX_SPARKS; i++) {
      const sp = sparks[i];
      if (!sp.active) continue;
      sp.age += safeDt;
      if (sp.age >= sp.maxAge) {
        sp.active = false;
        sp.mesh.visible = false;
        continue;
      }
      sp.vy -= 11.5 * safeDt;
      sp.x += sp.vx * safeDt;
      sp.y = Math.max(0.1, sp.y + sp.vy * safeDt);
      sp.z += sp.vz * safeDt;
      sp.mesh.position.set(sp.x, sp.y, sp.z);
      sp.mesh.rotation.x += safeDt * 7;
      sp.mesh.rotation.y += safeDt * 5;
      const sScale = Math.max(0.1, 1 - sp.age / sp.maxAge);
      sp.mesh.scale.setScalar(sScale);
    }
  }

  function dispose() {
    sparkGeo.dispose();
    for (const sp of sparks) sp.mat.dispose();
    if (sharedFootballTex) sharedFootballTex.dispose();
    if (sharedCricketTex) sharedCricketTex.dispose();
    for (const fb of footballs) {
      fb.turfGeo.dispose();
      fb.turfMat.dispose();
      fb.scoreboard.dispose();
      for (const n of fb.npcs) {
        n.bubble?.userData?.dispose?.();
        n.rig.dispose();
      }
    }
    for (const cr of crickets) {
      cr.ovalGeo.dispose();
      cr.ovalMat.dispose();
      cr.ringGeo.dispose();
      cr.ringMat.dispose();
      cr.scoreboard.dispose();
      for (const n of [cr.bowler, cr.keeper, cr.npcBatter, cr.fielder]) {
        n.bubble?.userData?.dispose?.();
        n.rig.dispose();
      }
    }
    rootGroup.traverse((obj) => {
      if (obj.isMesh && obj.geometry) obj.geometry.dispose();
    });
    scene.remove(rootGroup);
  }

  return {
    group: rootGroup,
    footballs,
    crickets,
    isBattingCricket: () => Boolean(activeCricketId),
    getActiveCricketId: () => activeCricketId,
    startBattingAt,
    leaveCricket,
    swingCricketBat,
    kickNearestFootball,
    getNearbySportAction,
    getActiveFieldActivity,
    applyRemoteSportEvent,
    getNpcPeople,
    showNpcSpeech,
    getObstacleCircles,
    getWaypoints,
    step,
    dispose,
  };
}
