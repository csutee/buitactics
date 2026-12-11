import * as THREE from 'three';
import { BENCH } from '../../shared/game.ts';
import type { ArenaId } from '../../shared/cosmetics.ts';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { rand, type Place } from './scenery-util.ts';

/** Modellezett arénák (client/src/arenas/<id>.glb): csak a címük töltődik be előre, maga a fájl akkor, amikor kell. */
const arenaFiles = import.meta.glob('./arenas/*.glb', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
/** A modell elhelyezése: méret és függőleges eltolás, hogy a kispadjai a játék kispadjaira (z = ±6) essenek. */
/** Modellezett arénán a kamatjelek talapzata, ami eltakarja a modell egyenetlen rácsos oszlopait:
 *  x, a talapzat közepe (z) és hossza oldalanként (bal: a sajátod), valamint a teteje (y). */
const TANK_ROWS: Record<string, { x: number; z: number; len: number }> = { '-1': { x: -5.8, z: 0.2, len: 6 }, '1': { x: 5.8, z: -1.15, len: 6.2 } };
const TANK_TOP = 0.62;
const ARENA_FIT: Partial<Record<ArenaId, { scale: number; y: number }>> = { sivatag: { scale: 9.6, y: -0.2 } };

/** Egy aréna színvilága. Az elrendezés minden arénában ugyanaz, mert az a játékhoz kell. */
export type Theme = {
  bg: string; fog: string; sky: string; ground: string; sun: string;
  abyss: [string, string[]]; floor: [string, string[]]; floorLine: string; floorShade: string; glyphs: string[]; glyphText: string;
  body: string; rim: string; rail: string; tie: string; bench: string; benchLine: string; cone: string;
  portal: string; portalArt: [string, string]; portalGlow: [string, string]; tankBase: string; tankOff: string;
  wall: string[]; roof: string[]; lamp: string[]; gear: [string, string]; stage: string; halo: string; gem: string; gemGlow: string;
  sign: [string, string]; signGlow: string; bush: string; flower: string; post: string; bulb: string; bulbGlow: string;
  hex: string; carousel: [string, string, string]; stone: [string, string[]];
  /** Modellezett aréna: a tábla körüli díszletet a modell adja, kódból csak a játékhoz kellő részek (hexák, portálok, kamatjelek) készülnek. */
  model?: ArenaId;
};

export const THEMES: Record<ArenaId, Theme> = {
  neon: {
    bg: '#241049', fog: '#3a1a63', sky: '#e9e2ff', ground: '#6a3a8c', sun: '#ffd9b8',
    abyss: ['#2a1255', ['#5a2394', '#321372', '#8a2d8f', '#1b0b40', '#2b3aa0', '#d2542f']],
    floor: ['#54439a', ['#6f55b8', '#3f3485', '#7d4fae', '#2f2c74', '#4d63b5', '#8c58b4']], floorLine: '#1d1440', floorShade: '#0d0626b0',
    glyphs: ['#ff4fb0', '#35ef7c', '#37c9f5', '#b55cff'], glyphText: '#d9b8ff',
    body: '#41245f', rim: '#e8543f', rail: '#f06a48', tie: '#a13a4a', bench: '#6a6ba8', benchLine: '#3c3a73', cone: '#ff7d55',
    portal: '#4b2a70', portalArt: ['#c45cff', '#ff4fd0'], portalGlow: ['#8a3dff', '#ff3dc0'], tankBase: '#5a2d63', tankOff: '#3a2a55',
    wall: ['#6a3b9e', '#4e3c9e', '#8a3f8f', '#57399a', '#7a3a8d', '#4a3590'], roof: ['#c93a78', '#e2554a', '#4b62cf', '#3f7fd9', '#d8487c', '#d5503f'],
    lamp: ['#ffc45c', '#5ce1ff', '#ff7ad0'], gear: ['#a5603f', '#8a4a56'], stage: '#3b2a78', halo: '#48d8ff', gem: '#ffd76a', gemGlow: '#ffb84a',
    sign: ['#1c2a86', '#6fe7ff'], signGlow: '#3d7bff', bush: '#2f6b72', flower: '#ff5fb5', post: '#2b1a45', bulb: '#ffd98a', bulbGlow: '#ffab45',
    hex: '#7fe6ff', carousel: ['#c98f4a', '#3b2f86', '#ffe08a'], stone: ['#b9b2c9', ['#ffffff', '#6e6590', '#d5c3e8', '#857aa5']],
  },
  jeg: {
    bg: '#9db8da', fog: '#c6d8ec', sky: '#ffffff', ground: '#7d97c4', sun: '#fff4e0',
    abyss: ['#a9c4e4', ['#ffffff', '#d6e6f6', '#7fa6d6', '#c3d8ee', '#5f86c0']],
    floor: ['#6f9fd8', ['#9cc4ee', '#4f7fc4', '#bfe0ff', '#3e6aae', '#e6f3ff']], floorLine: '#2c4f8a', floorShade: '#1b3a7090',
    glyphs: ['#e9fbff', '#8fe3ff', '#bfefff', '#ffffff'], glyphText: '#e6f6ff',
    body: '#3f5f94', rim: '#e8d28a', rail: '#f0dca0', tie: '#8aa6cf', bench: '#9fc2ea', benchLine: '#5d82b8', cone: '#e8f6ff',
    portal: '#3d5f98', portalArt: ['#8fe3ff', '#c9f1ff'], portalGlow: ['#5fd0ff', '#a6e8ff'], tankBase: '#5a78a8', tankOff: '#3b5480',
    wall: ['#e6f0fa', '#c9dcf0', '#b3cdea', '#dbe9f7', '#a8c4e6', '#d0e2f4'], roof: ['#7fb8ec', '#5f9ee0', '#a6d4f6', '#4f8fd6', '#8fc7f0', '#6aaee6'],
    lamp: ['#bff3ff', '#ffffff', '#9fe0ff'], gear: ['#c9dcf0', '#9ab8dc'], stage: '#5f86c0', halo: '#e8fbff', gem: '#bff3ff', gemGlow: '#8fe3ff',
    sign: ['#2d5a9a', '#e6faff'], signGlow: '#9fe0ff', bush: '#e9f3fb', flower: '#9fe0ff', post: '#5b6f8e', bulb: '#e6faff', bulbGlow: '#9fe0ff',
    hex: '#ffffff', carousel: ['#e8d28a', '#4f7fc4', '#ffffff'], stone: ['#dfe9f5', ['#ffffff', '#a9c2e2', '#c7dbf0', '#8aaad4']],
  },
  lava: {
    bg: '#1a0906', fog: '#3a120a', sky: '#ffcf9e', ground: '#4a1608', sun: '#ffb070',
    abyss: ['#2a0b06', ['#ff5a1f', '#8a1e0a', '#3a0f08', '#ffb02e', '#5a1a0c']],
    floor: ['#3d2622', ['#5a3a32', '#2a1a17', '#6a4036', '#1e1210', '#4a2e28']], floorLine: '#ff6a1f', floorShade: '#0a0302c0',
    glyphs: ['#ff8a2e', '#ffcf3e', '#ff4f1f', '#ffa040'], glyphText: '#ffb070',
    body: '#2a1612', rim: '#ff7a2e', rail: '#ffa040', tie: '#5a2a1a', bench: '#4a3230', benchLine: '#2a1a17', cone: '#ff9a3e',
    portal: '#3a1a12', portalArt: ['#ff6a1f', '#ffcf3e'], portalGlow: ['#ff5a1f', '#ffb02e'], tankBase: '#3a1e16', tankOff: '#2a1612',
    wall: ['#3a2420', '#2e1c18', '#4a2c24', '#33201b', '#402822', '#2a1a16'], roof: ['#ff6a1f', '#c9401a', '#ff8a2e', '#a8321a', '#ff5a1f', '#d8501f'],
    lamp: ['#ffb02e', '#ff6a1f', '#ffcf3e'], gear: ['#6a3a2a', '#4a2a20'], stage: '#2e1a16', halo: '#ff7a2e', gem: '#ffcf3e', gemGlow: '#ff8a2e',
    sign: ['#2a0e08', '#ff8a2e'], signGlow: '#ff5a1f', bush: '#2a1a16', flower: '#ff6a1f', post: '#1a0e0a', bulb: '#ffcf8a', bulbGlow: '#ff7a2e',
    hex: '#ffcf8a', carousel: ['#ff7a2e', '#2a1612', '#ffcf3e'], stone: ['#6a4a42', ['#8a6a60', '#3a2a26', '#a07a6a', '#2a1a17']],
  },
  kert: {
    bg: '#8fc7e8', fog: '#cfe8f3', sky: '#ffffff', ground: '#7a9e5a', sun: '#fff1cf',
    abyss: ['#6f9e5a', ['#8fbf6a', '#5a8a46', '#a6d47a', '#4f7a3e', '#ff9fc3', '#ffffff']],
    floor: ['#c9b48a', ['#d8c49a', '#b39e72', '#e6d6b0', '#a38c62', '#cdb88e']], floorLine: '#8a7450', floorShade: '#4a3a2030',
    glyphs: ['#e24f8a', '#4fae5a', '#f2b632', '#ff8fb5'], glyphText: '#8a5a3a',
    body: '#7a5a3a', rim: '#c98f4a', rail: '#d8a060', tie: '#8a6a44', bench: '#b38a5a', benchLine: '#7a5a3a', cone: '#e24f8a',
    portal: '#6a8a4a', portalArt: ['#e24f8a', '#ffd25a'], portalGlow: ['#ff8fb5', '#ffd25a'], tankBase: '#8a6a44', tankOff: '#6a5034',
    wall: ['#e6d8c0', '#d8c8aa', '#efe3cc', '#cdbb9a', '#e2d2b4', '#d4c2a2'], roof: ['#c84a3a', '#b8402e', '#d85a46', '#a8382a', '#e06a50', '#c04434'],
    lamp: ['#ffe9a8', '#fff6d8', '#ffd25a'], gear: ['#a8885a', '#8a6a44'], stage: '#8aa86a', halo: '#ffd25a', gem: '#ff8fb5', gemGlow: '#ffc3d8',
    sign: ['#4f7a3e', '#fff6d8'], signGlow: '#ffe9a8', bush: '#3f7a3a', flower: '#ff6fa8', post: '#5a4228', bulb: '#fff2c0', bulbGlow: '#ffd25a',
    hex: '#ffffff', carousel: ['#c98f4a', '#6a8a4a', '#fff2c0'], stone: ['#d8ccb4', ['#ffffff', '#a8987a', '#e6dcc6', '#8a7a5a']],
  },
  sivatag: {
    bg: '#f3cf8f', fog: '#f6dcae', sky: '#ffffff', ground: '#7a9e5a', sun: '#fff1cf',
    abyss: ['#e8b56a', ['#f2c27a', '#d89a52', '#f6d49a', '#c8843e', '#eac08a', '#fff0d0']],
    floor: ['#c9b48a', ['#d8c49a', '#b39e72', '#e6d6b0', '#a38c62', '#cdb88e']], floorLine: '#8a7450', floorShade: '#4a3a2030',
    glyphs: ['#e24f8a', '#4fae5a', '#f2b632', '#ff8fb5'], glyphText: '#8a5a3a',
    body: '#7a5a3a', rim: '#c98f4a', rail: '#d8a060', tie: '#8a6a44', bench: '#b38a5a', benchLine: '#7a5a3a', cone: '#e24f8a',
    portal: '#8a5a3e', portalArt: ['#e24f8a', '#ffd25a'], portalGlow: ['#ff8fb5', '#ffd25a'], tankBase: '#6a3f4a', tankOff: '#4a2e36',
    wall: ['#e6d8c0', '#d8c8aa', '#efe3cc', '#cdbb9a', '#e2d2b4', '#d4c2a2'], roof: ['#c84a3a', '#b8402e', '#d85a46', '#a8382a', '#e06a50', '#c04434'],
    lamp: ['#ffe9a8', '#fff6d8', '#ffd25a'], gear: ['#a8885a', '#8a6a44'], stage: '#8aa86a', halo: '#ffd25a', gem: '#ff8fb5', gemGlow: '#ffc3d8',
    sign: ['#4f7a3e', '#fff6d8'], signGlow: '#ffe9a8', bush: '#3f7a3a', flower: '#ff6fa8', post: '#5a4228', bulb: '#fff2c0', bulbGlow: '#ffd25a',
    hex: '#fff6d8', carousel: ['#c98f4a', '#8a5a3e', '#fff2c0'], stone: ['#d8ccb4', ['#ffffff', '#a8987a', '#e6dcc6', '#8a7a5a']],
    model: 'sivatag',
  },
};

/** Kézzel festett hatású textúra: sok áttetsző ecsetvonás egymáson. */
function painted(w: number, h: number, base: string, strokes: string[], count: number, draw?: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d')!;
  const r = rand(w + count);
  c.fillStyle = base;
  c.fillRect(0, 0, w, h);
  c.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    c.globalAlpha = 0.05 + r() * 0.13;
    c.strokeStyle = strokes[Math.floor(r() * strokes.length)];
    c.lineWidth = 6 + r() * (w / 14);
    const x = r() * w;
    const y = r() * h;
    const a = r() * 0.9 - 0.2;
    const len = 30 + r() * (w / 5);
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + len * 0.5, y + (r() - 0.5) * 60, x + Math.cos(a) * len, y + Math.sin(a) * len);
    c.stroke();
  }
  c.globalAlpha = 1;
  draw?.(c);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function neon(c: CanvasRenderingContext2D, color: string, width: number, path: () => void) {
  c.save();
  c.strokeStyle = color;
  c.shadowColor = color;
  c.shadowBlur = 22;
  c.lineWidth = width;
  c.lineJoin = 'round';
  c.beginPath();
  path();
  c.stroke();
  c.restore();
}

/** Az aréna padlója: kőlapok, repedések, neon graffitik. 1536 × 1536 képpont = 16 × 16 egység. */
function floorArt(c: CanvasRenderingContext2D, th: Theme) {
  const r = rand(7);
  c.strokeStyle = th.floorLine;
  c.globalAlpha = 0.55;
  c.lineWidth = 5;
  for (let i = -2; i < 9; i++) {
    c.beginPath();
    c.moveTo(i * 230, 0);
    c.lineTo(i * 230 + 330, 1536);
    c.moveTo(0, i * 220 + 60);
    c.lineTo(1536, i * 220 - 70);
    c.stroke();
  }
  c.lineWidth = 2.5;
  for (let i = 0; i < 45; i++) {
    let x = r() * 1536;
    let y = r() * 1536;
    c.beginPath();
    c.moveTo(x, y);
    for (let k = 0; k < 5; k++) c.lineTo((x += (r() - 0.5) * 70), (y += (r() - 0.5) * 70));
    c.stroke();
  }
  // Halvány korona középen
  c.globalAlpha = 0.28;
  c.fillStyle = th.floorLine;
  c.beginPath();
  c.moveTo(640, 560); c.lineTo(610, 400); c.lineTo(690, 470); c.lineTo(768, 370);
  c.lineTo(846, 470); c.lineTo(926, 400); c.lineTo(896, 560);
  c.fill();
  c.globalAlpha = 0.75;
  const [g1, g2, g3, g4] = th.glyphs;
  const rose = (x: number, y: number, s: number, color: string) => {
    neon(c, color, 5, () => {
      for (let a = 0; a < 15; a += 0.25) c.lineTo(x + Math.cos(a) * a * s * 0.07, y + Math.sin(a) * a * s * 0.06);
    });
    neon(c, g2, 5, () => {
      c.moveTo(x, y + s); c.quadraticCurveTo(x - s * 0.4, y + s * 1.8, x + s * 0.2, y + s * 2.4);
      c.moveTo(x - s * 0.1, y + s * 1.6); c.quadraticCurveTo(x + s * 0.9, y + s * 1.1, x + s, y + s * 1.7);
    });
  };
  rose(300, 400, 48, g1);
  rose(1190, 1010, 54, g1);
  neon(c, g2, 6, () => { c.moveTo(1180, 300); c.lineTo(1260, 250); c.lineTo(1330, 320); c.lineTo(1250, 420); c.closePath(); c.moveTo(1180, 300); c.lineTo(1330, 320); });
  neon(c, g2, 7, () => { c.moveTo(540, 1180); c.bezierCurveTo(700, 1060, 800, 1250, 960, 1120); c.lineTo(920, 1100); c.moveTo(960, 1120); c.lineTo(935, 1165); });
  neon(c, g3, 6, () => { c.moveTo(330, 1130); c.bezierCurveTo(250, 1010, 450, 980, 420, 1090); c.bezierCurveTo(400, 1150, 340, 1110, 375, 1075); });
  neon(c, g4, 6, () => { for (let i = 0; i < 11; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2; const q = i % 2 ? 24 : 58; c.lineTo(1010 + Math.cos(a) * q, 290 + Math.sin(a) * q); } });
  c.globalAlpha = 0.4;
  c.font = '800 130px Inter, sans-serif';
  c.lineWidth = 5;
  c.strokeStyle = th.glyphText;
  c.strokeText('BUI', 640, 800);
  // Sötétedő szélek, hogy a közép kiemelkedjen
  c.globalAlpha = 1;
  const g = c.createRadialGradient(768, 768, 350, 768, 768, 900);
  g.addColorStop(0, '#0000');
  g.addColorStop(1, th.floorShade);
  c.fillStyle = g;
  c.fillRect(0, 0, 1536, 1536);
}

function portalArt(color: string, cross: boolean, base: string) {
  return painted(256, 256, base, [color, base, color], 60, (c) => {
    c.translate(128, 128);
    for (const q of [112, 88]) neon(c, color, 7, () => c.arc(0, 0, q, 0, 7));
    if (cross) neon(c, '#ffd5ff', 9, () => { c.moveTo(-55, -55); c.lineTo(55, 55); c.moveTo(55, -55); c.lineTo(-55, 55); });
    else neon(c, '#ffd5ff', 8, () => { for (let a = 0; a < 16; a += 0.2) c.lineTo(Math.cos(a) * a * 4.6, Math.sin(a) * a * 4.6); });
  });
}

function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d')!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, '#ffffffff');
  g.addColorStop(0.2, '#ffffff90');
  g.addColorStop(1, '#ffffff00');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

function octagon(w: number, h: number, cut: number) {
  return [[-w + cut, -h], [w - cut, -h], [w, -h + cut], [w, h - cut], [w - cut, h], [-w + cut, h], [-w, h - cut], [-w, -h + cut]]
    .map(([x, y]) => new THREE.Vector2(x, y));
}

/** Felépíti a pályát. A visszaadott részeket az Arena kapcsolgatja. */
/** A modellezett aréna betöltése a háttérben; amíg tölt, csak a játékhoz kellő részek látszanak. */
const arenaCache = new Map<ArenaId, Promise<THREE.Object3D>>();
function arenaModel(id: ArenaId, url: string) {
  let p = arenaCache.get(id);
  if (!p) {
    p = new GLTFLoader().loadAsync(url).then((gltf) => {
      gltf.scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const old = o.material as THREE.MeshStandardMaterial;
        // A többi díszlettel egyező, matt fényezés; háló és anyag közös, arénaváltáskor sem dobjuk el
        o.material = new THREE.MeshLambertMaterial({ map: old.map });
        o.material.userData.shared = true;
        o.geometry.userData.shared = true;
        o.receiveShadow = true;
      });
      return gltf.scene;
    });
    arenaCache.set(id, p);
  }
  return p;
}

/** A modellezett aréna betöltése a háttérben; amíg tölt, csak a játékhoz kellő részek látszanak. */
function loadArena(scene: THREE.Object3D, id: ArenaId) {
  const url = arenaFiles[`./arenas/${id}.glb`];
  const fit = ARENA_FIT[id];
  if (!url || !fit) return;
  arenaModel(id, url).then((src) => {
    // Ha közben másik arénára váltottunk, a régi (már kivett) jelenetbe nem tesszük be
    if (!scene.parent) return;
    const m = src.clone(true);
    m.scale.setScalar(fit.scale);
    m.position.y = fit.y;
    scene.add(m);
  }).catch(() => {});
}

export function buildScenery(scene: THREE.Object3D, cellPos: Place, slotPos: Place, size: number, th: Theme = THEMES.neon) {
  const stone = painted(256, 256, th.stone[0], th.stone[1], 130);
  stone.wrapS = stone.wrapT = THREE.RepeatWrapping;
  const glow = glowTexture();
  const add = (geo: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0, parent: THREE.Object3D = scene) => {
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, map: stone, flatShading: true }));
    m.position.set(x, y, z);
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const lit = (geo: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0, parent: THREE.Object3D = scene) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color }));
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const light = (color: string, x: number, y: number, z: number, scale: number) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    // Világos égbolton a ragyogás kifehérítené a képet, ott halványabb
    s.material.opacity = new THREE.Color(th.bg).getHSL({ h: 0, s: 0, l: 0 }).l > 0.5 ? 0.35 : 1;
    s.position.set(x, y, z);
    s.scale.setScalar(scale);
    scene.add(s);
    return s;
  };
  const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
  const cyl = (a: number, b: number, h: number, n = 8) => new THREE.CylinderGeometry(a, b, h, n);

  // Mélyben lévő festett város
  const abyss = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 70),
    new THREE.MeshBasicMaterial({
      map: painted(1024, 1024, th.abyss[0], th.abyss[1], 480), fog: false,
    }));
  abyss.rotation.x = -Math.PI / 2;
  abyss.position.y = -6;
  scene.add(abyss);

  const gears: THREE.Group[] = [];
  let gem: THREE.Object3D | null = null;
  if (th.model) loadArena(scene, th.model);
  else {
  // Emelt aréna
  const shape = new THREE.Shape(octagon(7.3, 7.2, 1.9));
  const floorMap = painted(1536, 1536, th.floor[0], th.floor[1], 520, (c) => floorArt(c, th));
  floorMap.repeat.set(1 / 16, 1 / 16);
  floorMap.offset.set(0.5, 0.5);
  const floor = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshLambertMaterial({ map: floorMap }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.06;
  floor.receiveShadow = true;
  scene.add(floor);
  const body = add(new THREE.ExtrudeGeometry(shape, { depth: 2.4, bevelEnabled: false }), th.body, 0, -2.5);
  body.rotation.x = -Math.PI / 2;
  const rim = new THREE.Shape(octagon(7.45, 7.35, 1.95));
  rim.holes.push(new THREE.Path(octagon(7.15, 7.05, 1.83)));
  add(new THREE.ExtrudeGeometry(rim, { depth: 0.22, bevelEnabled: false }), th.rim, 0, -0.08).rotation.x = -Math.PI / 2;

  // Íves sínek két sarokban
  for (const s of [-1, 1]) {
    const cx = s * 7.1;
    const cz = s * 4.95;
    for (const q of [3.1, 3.75]) {
      const arc = add(new THREE.TorusGeometry(q, 0.07, 5, 30, Math.PI / 2), th.rail, cx, 0, cz);
      arc.rotation.set(-Math.PI / 2, 0, s > 0 ? Math.PI / 2 : -Math.PI / 2);
    }
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) / 12) * (Math.PI / 2);
      const tie = add(box(0.85, 0.06, 0.14), th.tie, cx - s * Math.cos(a) * 3.42, -0.03, cz - s * Math.sin(a) * 3.42);
      tie.rotation.y = -a;
    }
  }

  // Kispadok: mindkét oldalon fémsín, nyíl alakú véggel
  for (const s of [-1, 1]) {
    const z = s * 6;
    add(box(11.5, 0.16, 1.36), th.bench, 0, -0.08, z);
    for (const k of [-1, 1]) {
      add(box(11.7, 0.26, 0.13), th.rim, 0, -0.02, z + k * 0.72);
      const tip = add(cyl(0.83, 0.83, 0.2, 3), th.rim, k * 6.15, -0.06, z);
      tip.rotation.y = (k * Math.PI) / 2;
      tip.scale.z = 0.95;
    }
    for (let i = 0; i <= BENCH; i++) add(box(0.04, 0.02, 1.2), th.benchLine, (i - BENCH / 2) * 1.25, 0.01, z);
    for (let i = 0; i < 6; i++) add(new THREE.ConeGeometry(0.2, 0.34, 3), th.cone, (i - 2.5) * 2.05, 0, z + s * 0.93).rotation.x = (s * Math.PI) / 2;
  }

  }

  // Portálok, ahol a játékosfigurák állnak
  const portals = [-1, 1].map((s) => {
    const x = s * 8.1;
    const z = -s * 3.9;
    add(cyl(1.5, 1.2, 2.2, 20), th.portal, x, -1.2, z);
    const edge = add(new THREE.TorusGeometry(1.43, 0.13, 6, 32), th.rim, x, -0.06, z);
    edge.rotation.x = Math.PI / 2;
    const top = new THREE.Mesh(new THREE.CircleGeometry(1.38, 32), new THREE.MeshBasicMaterial({ map: portalArt(th.portalArt[s < 0 ? 0 : 1], s < 0, th.portal) }));
    top.rotation.x = -Math.PI / 2;
    top.position.set(x, -0.03, z);
    scene.add(top);
    light(th.portalGlow[s < 0 ? 0 : 1], x, 0.6, z - 1.2, 4.5);
    return top;
  });

  // Kamatoszlopok: balra a sajátod, minden 10 arany után egy kigyullad
  const tanks: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  const tankGlow: THREE.Sprite[] = [];
  for (const s of [-1, 1]) {
    // Modellezett arénán saját talapzat fedi a modell rácsos oszlopát, öt egyforma rekesszel
    const row = th.model ? TANK_ROWS[s] : { x: s * 8.2, z: s * 1.0, len: 5.3 };
    const tx = row.x, top = th.model ? TANK_TOP : -0.1, ty = top + 0.22;
    const step = row.len / 5.05;
    add(box(th.model ? 1.3 : 1.7, 0.8, row.len), th.tankBase, tx, top - 0.4, row.z).castShadow = true;
    for (let i = 0; i < 5; i++) {
      const z = row.z + s * (2 - i) * step;
      add(box(th.model ? 1.15 : 1.5, 0.12, step * 0.8), th.rim, tx, top + 0.04, z);
      const tank = lit(cyl(0.28, 0.28, 1.15, 10), th.tankOff, tx, ty, z);
      tank.rotation.z = Math.PI / 2;
      if (s < 0) { tanks.push(tank); tankGlow.push(light('#46ff6a', tx, ty + 0.18, z, 2)); }
    }
  }

  // Környezet: tornyok, fogaskerekek, neonok
  if (!th.model) {
  const gear = (x: number, y: number, z: number, q: number, color: string) => {
    const g = new THREE.Group();
    add(cyl(q, q, 0.4, 20), color, 0, 0, 0, g);
    add(cyl(q * 0.5, q * 0.5, 0.5, 14), th.post, 0, 0, 0, g);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      add(box(q * 0.35, 0.4, q * 0.3), color, Math.cos(a) * q * 1.1, 0, Math.sin(a) * q * 1.1, g).rotation.y = -a;
    }
    g.position.set(x, y, z);
    scene.add(g);
    gears.push(g);
  };
  const tower = (x: number, z: number, h: number, q: number, wall: string, roof: string, lamp: string) => {
    add(cyl(q * 0.85, q, h, 8), wall, x, h / 2 - 5, z).castShadow = true;
    add(cyl(q * 1.12, q * 0.95, 0.4, 8), th.rim, x, h - 5, z);
    add(new THREE.ConeGeometry(q * 1.15, q * 2, 8), roof, x, h - 4.8 + q, z).castShadow = true;
    for (let i = 0; i < 3; i++) lit(box(0.32, 0.6, 0.1), lamp, x + (i - 1) * q * 0.5, h - 6.1, z + q * 0.94);
    light(lamp, x, h - 5.8, z + q + 0.2, 3);
  };
  const towers: [number, number, number, number][] = [[-13, -8, 8, 1.5], [-16.5, -3, 7, 1.8], [-10.3, -11, 7, 1.2], [12.5, -10, 8, 1.5], [17, -5, 7, 1.7], [-13.5, 6.5, 4.2, 1.5]];
  towers.forEach(([x, z, h, q], i) => tower(x, z, h, q, th.wall[i], th.roof[i], th.lamp[[0, 1, 0, 2, 0, 0][i]]));
  // Várfal hátul
  for (let i = 0; i < 12; i++) add(box(1.6, 3 + (i % 2) * 0.6, 1.4), i % 3 ? th.wall[0] : th.wall[2], (i - 5.5) * 1.65, -3 + (i % 2) * 0.3, -10.2);
  gear(11.8, -2.2, 3.8, 2.5, th.gear[0]);
  gear(14.9, -2.8, 6.8, 1.7, th.gear[1]);
  gear(-12, -3, 1.6, 2, th.gear[1]);
  gear(10.6, -3.2, 8.6, 1.5, th.gear[0]);
  // Kerek színpad a jobb oldalon
  add(cyl(2, 1.6, 1.6, 18), th.stage, 12, -1.2, 0);
  const halo = lit(new THREE.TorusGeometry(2.02, 0.08, 6, 36), th.halo, 12, -0.45, 0);
  halo.rotation.x = Math.PI / 2;
  add(cyl(0.5, 0.7, 1.4, 8), th.rail, 12, 0.2, 0).castShadow = true;
  gem = lit(new THREE.OctahedronGeometry(0.6), th.gem, 12, 1.6, 0);
  light(th.gemGlow, 12, 1.6, 0, 5);
  // Neon cégér a bal oldalon
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.2), new THREE.MeshBasicMaterial({
    map: painted(512, 256, th.sign[0], [th.signGlow, th.sign[0]], 60, (c) => {
      c.font = '800 130px Inter, sans-serif';
      c.textAlign = 'center';
      c.lineWidth = 9;
      c.strokeStyle = c.shadowColor = th.sign[1];
      c.shadowBlur = 26;
      c.strokeText('BUI', 256, 172);
    }),
  }));
  sign.position.set(-11.6, 0.6, -3.6);
  sign.rotation.set(-0.5, 0.45, 0.1);
  scene.add(sign);
  light(th.signGlow, -11.6, 0.8, -3.2, 7);
  // Rózsabokrok és lámpások
  const r = rand(21);
  for (let i = 0; i < 16; i++) {
    const s = i % 2 ? 1 : -1;
    const x = s * (9.8 + r() * 5);
    const z = -8 + i * 1.1 + r();
    add(new THREE.IcosahedronGeometry(0.6 + r() * 0.5, 1), th.bush, x, -2.4, z);
    for (let k = 0; k < 4; k++) lit(new THREE.IcosahedronGeometry(0.13), th.flower, x + (r() - 0.5), -1.7 + r() * 0.3, z + (r() - 0.5));
  }
  for (const [x, z] of [[-9.6, 6.6], [9.4, 6.9], [-9.3, -7.4], [8.9, -7.8], [-14.5, 1.5], [15.6, 1.6]]) {
    add(cyl(0.08, 0.12, 3.4, 6), th.post, x, -1.6, z);
    lit(new THREE.IcosahedronGeometry(0.24, 1), th.bulb, x, 0.2, z);
    light(th.bulbGlow, x, 0.2, z, 3.6);
  }

  // Témához illő díszletek: jégkristályok, parázsló sziklák, illetve virágzó fák
  const deco = rand(5);
  for (let i = 0; i < 14; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (9.5 + deco() * 7);
    const z = -9 + deco() * 18;
    if (th === THEMES.jeg) {
      const h = 1.2 + deco() * 2.2;
      add(new THREE.ConeGeometry(0.35 + deco() * 0.3, h, 5), i % 3 ? '#e6f6ff' : '#9fd8ff', x, -2 + h / 2, z).rotation.z = (deco() - 0.5) * 0.4;
    } else if (th === THEMES.lava) {
      add(new THREE.DodecahedronGeometry(0.5 + deco() * 0.6, 0), '#2a1612', x, -2.3, z);
      if (i % 2) light('#ff6a1f', x, -1.6, z, 2.6);
    } else if (th === THEMES.kert) {
      add(cyl(0.12, 0.18, 1.6, 6), '#6a4a2a', x, -1.6, z);
      add(new THREE.IcosahedronGeometry(0.9 + deco() * 0.4, 1), i % 3 ? '#4f8f4a' : '#ffb3cf', x, -0.5, z);
    }
  }

  }

  // Hexák: csak egység mozgatásakor látszanak, mint a TFT-ben
  const hexes = new THREE.Group();
  const outline = new THREE.RingGeometry(size * 0.49, size * 0.545, 6, 1, Math.PI / 6);
  const fill = new THREE.CircleGeometry(size * 0.49, 6, Math.PI / 6);
  for (let c = 28; c < 56; c++) {
    const p = cellPos(c);
    for (const [geo, opacity] of [[outline, 0.85], [fill, 0.13]] as const) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: th.hex, transparent: true, opacity, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(p.x, 0.015, p.z);
      hexes.add(m);
    }
  }
  hexes.visible = false;
  scene.add(hexes);
  const marker = new THREE.Mesh(new THREE.CircleGeometry(size * 0.5, 6, Math.PI / 6), new THREE.MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0.6, depthWrite: false }));
  marker.rotation.x = -Math.PI / 2;
  marker.visible = false;
  scene.add(marker);
  // A kispad cellái téglalapok, ott a jelölő is az.
  const benchMarker = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.1), marker.material);
  benchMarker.rotation.x = -Math.PI / 2;
  benchMarker.visible = false;
  scene.add(benchMarker);

  // Carousel gyűrűje
  const ring = new THREE.Group();
  add(cyl(3.6, 3.75, 0.12, 48), th.carousel[0], 0, -0.02, 0, ring);
  add(cyl(2.05, 2.05, 0.14, 40), th.carousel[1], 0, 0, 0, ring);
  for (const q of [2.05, 3.62]) lit(new THREE.TorusGeometry(q, 0.06, 6, 48), th.carousel[2], 0, 0.06, 0, ring).rotation.x = Math.PI / 2;
  ring.visible = false;
  scene.add(ring);

  return {
    hexes, marker, ring,
    showMarker(slot: number | null) {
      const m = slot !== null && slot < BENCH ? benchMarker : marker;
      marker.visible = benchMarker.visible = false;
      m.visible = slot !== null;
      if (slot !== null) m.position.copy(slotPos(slot)).setY(0.03);
    },
    setInterest(n: number) {
      tanks.forEach((t, i) => {
        t.material.color.set(i < n ? '#5dff7a' : th.tankOff);
        tankGlow[i].visible = i < n;
      });
    },
    animate(ms: number) {
      gears.forEach((g, i) => { g.rotation.y = (ms / 4000) * (i % 2 ? -1 : 1); });
      portals.forEach((p, i) => { p.rotation.z = (ms / 5000) * (i ? -1 : 1); });
      if (gem) {
        gem.rotation.y = ms / 900;
        gem.position.y = 1.6 + Math.sin(ms / 700) * 0.15;
      }
    },
  };
}
