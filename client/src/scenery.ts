import * as THREE from 'three';
import { BENCH } from '../../shared/game.ts';
import { rand, type Place } from './scenery-util.ts';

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
function floorArt(c: CanvasRenderingContext2D) {
  const r = rand(7);
  c.strokeStyle = '#1d1440';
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
  c.fillStyle = '#160c30';
  c.beginPath();
  c.moveTo(640, 560); c.lineTo(610, 400); c.lineTo(690, 470); c.lineTo(768, 370);
  c.lineTo(846, 470); c.lineTo(926, 400); c.lineTo(896, 560);
  c.fill();
  c.globalAlpha = 0.75;
  const rose = (x: number, y: number, s: number, color: string) => {
    neon(c, color, 5, () => {
      for (let a = 0; a < 15; a += 0.25) c.lineTo(x + Math.cos(a) * a * s * 0.07, y + Math.sin(a) * a * s * 0.06);
    });
    neon(c, '#31e88a', 5, () => {
      c.moveTo(x, y + s); c.quadraticCurveTo(x - s * 0.4, y + s * 1.8, x + s * 0.2, y + s * 2.4);
      c.moveTo(x - s * 0.1, y + s * 1.6); c.quadraticCurveTo(x + s * 0.9, y + s * 1.1, x + s, y + s * 1.7);
    });
  };
  rose(300, 400, 48, '#ff4fb0');
  rose(1190, 1010, 54, '#ff4fb0');
  neon(c, '#35ef7c', 6, () => { c.moveTo(1180, 300); c.lineTo(1260, 250); c.lineTo(1330, 320); c.lineTo(1250, 420); c.closePath(); c.moveTo(1180, 300); c.lineTo(1330, 320); });
  neon(c, '#35ef7c', 7, () => { c.moveTo(540, 1180); c.bezierCurveTo(700, 1060, 800, 1250, 960, 1120); c.lineTo(920, 1100); c.moveTo(960, 1120); c.lineTo(935, 1165); });
  neon(c, '#37c9f5', 6, () => { c.moveTo(330, 1130); c.bezierCurveTo(250, 1010, 450, 980, 420, 1090); c.bezierCurveTo(400, 1150, 340, 1110, 375, 1075); });
  neon(c, '#b55cff', 6, () => { for (let i = 0; i < 11; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2; const q = i % 2 ? 24 : 58; c.lineTo(1010 + Math.cos(a) * q, 290 + Math.sin(a) * q); } });
  c.globalAlpha = 0.4;
  c.font = '800 130px Inter, sans-serif';
  c.lineWidth = 5;
  c.strokeStyle = '#d9b8ff';
  c.strokeText('BUI', 640, 800);
  // Sötétedő szélek, hogy a közép kiemelkedjen
  c.globalAlpha = 1;
  const g = c.createRadialGradient(768, 768, 350, 768, 768, 900);
  g.addColorStop(0, '#0000');
  g.addColorStop(1, '#0d0626b0');
  c.fillStyle = g;
  c.fillRect(0, 0, 1536, 1536);
}

function portalArt(color: string, cross: boolean) {
  return painted(256, 256, '#2a1380', [color, '#6a3dff', '#2a1380'], 60, (c) => {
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
export function buildScenery(scene: THREE.Scene, cellPos: Place, slotPos: Place, size: number) {
  const stone = painted(256, 256, '#b9b2c9', ['#ffffff', '#6e6590', '#d5c3e8', '#857aa5'], 130);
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
      map: painted(1024, 1024, '#2a1255', ['#5a2394', '#321372', '#8a2d8f', '#1b0b40', '#2b3aa0', '#d2542f'], 480), fog: false,
    }));
  abyss.rotation.x = -Math.PI / 2;
  abyss.position.y = -6;
  scene.add(abyss);

  // Emelt aréna
  const shape = new THREE.Shape(octagon(7.3, 7.2, 1.9));
  const floorMap = painted(1536, 1536, '#54439a', ['#6f55b8', '#3f3485', '#7d4fae', '#2f2c74', '#4d63b5', '#8c58b4'], 520, floorArt);
  floorMap.repeat.set(1 / 16, 1 / 16);
  floorMap.offset.set(0.5, 0.5);
  const floor = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshLambertMaterial({ map: floorMap }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.06;
  floor.receiveShadow = true;
  scene.add(floor);
  const body = add(new THREE.ExtrudeGeometry(shape, { depth: 2.4, bevelEnabled: false }), '#41245f', 0, -2.5);
  body.rotation.x = -Math.PI / 2;
  const rim = new THREE.Shape(octagon(7.45, 7.35, 1.95));
  rim.holes.push(new THREE.Path(octagon(7.15, 7.05, 1.83)));
  add(new THREE.ExtrudeGeometry(rim, { depth: 0.22, bevelEnabled: false }), '#e8543f', 0, -0.08).rotation.x = -Math.PI / 2;

  // Íves sínek két sarokban
  for (const s of [-1, 1]) {
    const cx = s * 7.1;
    const cz = s * 4.95;
    for (const q of [3.1, 3.75]) {
      const arc = add(new THREE.TorusGeometry(q, 0.07, 5, 30, Math.PI / 2), '#f06a48', cx, 0, cz);
      arc.rotation.set(-Math.PI / 2, 0, s > 0 ? Math.PI / 2 : -Math.PI / 2);
    }
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) / 12) * (Math.PI / 2);
      const tie = add(box(0.85, 0.06, 0.14), '#a13a4a', cx - s * Math.cos(a) * 3.42, -0.03, cz - s * Math.sin(a) * 3.42);
      tie.rotation.y = -a;
    }
  }

  // Kispadok: mindkét oldalon fémsín, nyíl alakú véggel
  for (const s of [-1, 1]) {
    const z = s * 6;
    add(box(11.5, 0.16, 1.36), '#6a6ba8', 0, -0.08, z);
    for (const k of [-1, 1]) {
      add(box(11.7, 0.26, 0.13), '#e8543f', 0, -0.02, z + k * 0.72);
      const tip = add(cyl(0.83, 0.83, 0.2, 3), '#e8543f', k * 6.15, -0.06, z);
      tip.rotation.y = (k * Math.PI) / 2;
      tip.scale.z = 0.95;
    }
    for (let i = 0; i <= BENCH; i++) add(box(0.04, 0.02, 1.2), '#3c3a73', (i - BENCH / 2) * 1.25, 0.01, z);
    for (let i = 0; i < 6; i++) add(new THREE.ConeGeometry(0.2, 0.34, 3), '#ff7d55', (i - 2.5) * 2.05, 0, z + s * 0.93).rotation.x = (s * Math.PI) / 2;
  }

  // Portálok, ahol a játékosfigurák állnak
  const portals = [-1, 1].map((s) => {
    const x = s * 8.1;
    const z = -s * 3.9;
    add(cyl(1.5, 1.2, 2.2, 20), '#4b2a70', x, -1.2, z);
    const edge = add(new THREE.TorusGeometry(1.43, 0.13, 6, 32), '#ee5a45', x, -0.06, z);
    edge.rotation.x = Math.PI / 2;
    const top = new THREE.Mesh(new THREE.CircleGeometry(1.38, 32), new THREE.MeshBasicMaterial({ map: portalArt(s < 0 ? '#c45cff' : '#ff4fd0', s < 0) }));
    top.rotation.x = -Math.PI / 2;
    top.position.set(x, -0.03, z);
    scene.add(top);
    light(s < 0 ? '#8a3dff' : '#ff3dc0', x, 0.6, z - 1.2, 4.5);
    return top;
  });

  // Kamatoszlopok: balra a sajátod, minden 10 arany után egy kigyullad
  const tanks: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  const tankGlow: THREE.Sprite[] = [];
  for (const s of [-1, 1]) {
    add(box(1.7, 0.5, 5.3), '#5a2d63', s * 8.2, -0.35, s * 1.0).castShadow = true;
    for (let i = 0; i < 5; i++) {
      const z = s * (3.1 - i * 1.05);
      add(box(1.5, 0.12, 0.84), '#e8543f', s * 8.2, -0.06, z);
      const tank = lit(cyl(0.28, 0.28, 1.15, 10), '#3a2a55', s * 8.2, 0.12, z);
      tank.rotation.z = Math.PI / 2;
      if (s < 0) { tanks.push(tank); tankGlow.push(light('#46ff6a', s * 8.2, 0.3, z, 2)); }
    }
  }

  // Környezet: tornyok, fogaskerekek, neonok
  const gears: THREE.Group[] = [];
  const gear = (x: number, y: number, z: number, q: number, color: string) => {
    const g = new THREE.Group();
    add(cyl(q, q, 0.4, 20), color, 0, 0, 0, g);
    add(cyl(q * 0.5, q * 0.5, 0.5, 14), '#2b1545', 0, 0, 0, g);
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
    add(cyl(q * 1.12, q * 0.95, 0.4, 8), '#e0674a', x, h - 5, z);
    add(new THREE.ConeGeometry(q * 1.15, q * 2, 8), roof, x, h - 4.8 + q, z).castShadow = true;
    for (let i = 0; i < 3; i++) lit(box(0.32, 0.6, 0.1), lamp, x + (i - 1) * q * 0.5, h - 6.1, z + q * 0.94);
    light(lamp, x, h - 5.8, z + q + 0.2, 3);
  };
  tower(-13, -8, 8, 1.5, '#6a3b9e', '#c93a78', '#ffc45c');
  tower(-16.5, -3, 7, 1.8, '#4e3c9e', '#e2554a', '#5ce1ff');
  tower(-10.3, -11, 7, 1.2, '#8a3f8f', '#4b62cf', '#ffc45c');
  tower(12.5, -10, 8, 1.5, '#57399a', '#3f7fd9', '#ff7ad0');
  tower(17, -5, 7, 1.7, '#7a3a8d', '#d8487c', '#ffc45c');
  tower(-13.5, 6.5, 4.2, 1.5, '#4a3590', '#d5503f', '#ffc45c');
  // Várfal hátul
  for (let i = 0; i < 12; i++) add(box(1.6, 3 + (i % 2) * 0.6, 1.4), i % 3 ? '#57388a' : '#6b3c8c', (i - 5.5) * 1.65, -3 + (i % 2) * 0.3, -10.2);
  gear(11.8, -2.2, 3.8, 2.5, '#a5603f');
  gear(14.9, -2.8, 6.8, 1.7, '#8a4a56');
  gear(-12, -3, 1.6, 2, '#8a4a56');
  gear(10.6, -3.2, 8.6, 1.5, '#a5603f');
  // Kerek színpad a jobb oldalon
  add(cyl(2, 1.6, 1.6, 18), '#3b2a78', 12, -1.2, 0);
  const halo = lit(new THREE.TorusGeometry(2.02, 0.08, 6, 36), '#48d8ff', 12, -0.45, 0);
  halo.rotation.x = Math.PI / 2;
  add(cyl(0.5, 0.7, 1.4, 8), '#d8a24a', 12, 0.2, 0).castShadow = true;
  const gem = lit(new THREE.OctahedronGeometry(0.6), '#ffd76a', 12, 1.6, 0);
  light('#ffb84a', 12, 1.6, 0, 5);
  // Neon cégér a bal oldalon
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.2), new THREE.MeshBasicMaterial({
    map: painted(512, 256, '#1c2a86', ['#2d49c9', '#151d5c'], 60, (c) => {
      c.font = '800 130px Inter, sans-serif';
      c.textAlign = 'center';
      c.lineWidth = 9;
      c.strokeStyle = c.shadowColor = '#6fe7ff';
      c.shadowBlur = 26;
      c.strokeText('BUI', 256, 172);
    }),
  }));
  sign.position.set(-11.6, 0.6, -3.6);
  sign.rotation.set(-0.5, 0.45, 0.1);
  scene.add(sign);
  light('#3d7bff', -11.6, 0.8, -3.2, 7);
  // Rózsabokrok és lámpások
  const r = rand(21);
  for (let i = 0; i < 16; i++) {
    const s = i % 2 ? 1 : -1;
    const x = s * (9.8 + r() * 5);
    const z = -8 + i * 1.1 + r();
    add(new THREE.IcosahedronGeometry(0.6 + r() * 0.5, 1), '#2f6b72', x, -2.4, z);
    for (let k = 0; k < 4; k++) lit(new THREE.IcosahedronGeometry(0.13), '#ff5fb5', x + (r() - 0.5), -1.7 + r() * 0.3, z + (r() - 0.5));
  }
  for (const [x, z] of [[-9.6, 6.6], [9.4, 6.9], [-9.3, -7.4], [8.9, -7.8], [-14.5, 1.5], [15.6, 1.6]]) {
    add(cyl(0.08, 0.12, 3.4, 6), '#2b1a45', x, -1.6, z);
    lit(new THREE.IcosahedronGeometry(0.24, 1), '#ffd98a', x, 0.2, z);
    light('#ffab45', x, 0.2, z, 3.6);
  }

  // Hexák: csak egység mozgatásakor látszanak, mint a TFT-ben
  const hexes = new THREE.Group();
  const outline = new THREE.RingGeometry(size * 0.49, size * 0.545, 6, 1, Math.PI / 6);
  const fill = new THREE.CircleGeometry(size * 0.49, 6, Math.PI / 6);
  for (let c = 28; c < 56; c++) {
    const p = cellPos(c);
    for (const [geo, opacity] of [[outline, 0.85], [fill, 0.13]] as const) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#7fe6ff', transparent: true, opacity, depthWrite: false }));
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
  add(cyl(3.6, 3.75, 0.12, 48), '#c98f4a', 0, -0.02, 0, ring);
  add(cyl(2.05, 2.05, 0.14, 40), '#3b2f86', 0, 0, 0, ring);
  for (const q of [2.05, 3.62]) lit(new THREE.TorusGeometry(q, 0.06, 6, 48), '#ffe08a', 0, 0.06, 0, ring).rotation.x = Math.PI / 2;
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
        t.material.color.set(i < n ? '#5dff7a' : '#3a2a55');
        tankGlow[i].visible = i < n;
      });
    },
    animate(ms: number) {
      gears.forEach((g, i) => { g.rotation.y = (ms / 4000) * (i % 2 ? -1 : 1); });
      portals.forEach((p, i) => { p.rotation.z = (ms / 5000) * (i ? -1 : 1); });
      gem.rotation.y = ms / 900;
      gem.position.y = 1.6 + Math.sin(ms / 700) * 0.15;
    },
  };
}
