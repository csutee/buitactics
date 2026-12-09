import * as THREE from 'three';
import { LEGENDS } from '../../shared/cosmetics.ts';
import { MOBS, SHOP_UNITS, UNITS } from '../../shared/game.ts';
import { animateFigure, dispose, makeFigure } from './figures.ts';
import { hasModel } from './models.ts';

let cache: Record<string, string> | null = null;
// A saját modellek betöltése után a portrék is az új modellből készülnek
addEventListener('models-ready', () => { cache = null; });

// Kézzel készült képek (client/src/splash/<hős>.webp vagy .png): ezeknél a 3D-s arckép helyett ez látszik mindenhol.
// A kép a portrék méretére (320×200) vágva, a SPLASH-ben megadott sávból: [bal, felső, szélesség] a kép arányában.
const splashFiles = import.meta.glob('./splash/*.{webp,png}', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const SPLASH: Record<string, [number, number, number]> = { desh: [0.28, 0, 0.63], csepszi: [0.24, 0, 0.6], gmar: [0.26, 0, 0.4], bui: [0.24, 0, 0.5], borgi: [0.22, 0, 0.62], aszabo: [0.25, 0, 0.5], aqua: [0.22, 0, 0.6] };
const splashImages = new Map<string, HTMLImageElement>();
for (const [path, url] of Object.entries(splashFiles)) {
  const img = new Image();
  img.onload = () => { cache = null; dispatchEvent(new Event('portraits-ready')); };
  img.src = url;
  splashImages.set(path.split('/').pop()!.replace(/\.(webp|png)$/, ''), img);
}

function splash(def: string): string | null {
  const img = splashImages.get(def);
  if (!img?.complete || !img.naturalWidth) return null;
  const [x, y, w] = SPLASH[def] ?? [0, 0, 1];
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 200;
  const sw = w * img.naturalWidth;
  canvas.getContext('2d')!.drawImage(img, x * img.naturalWidth, y * img.naturalHeight, sw, sw / 1.6, 0, 0, 320, 200);
  return canvas.toDataURL();
}

/** A hősök 3D modelljéből készült arcképek a bolthoz és a sebzéspanelhez. Új modellnél maguktól frissülnek. */
export function portraits(): Record<string, string> {
  if (cache) return cache;
  cache = {};
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch {
    return cache;
  }
  renderer.setSize(320, 200);
  const camera = new THREE.PerspectiveCamera(30, 1.6, 0.1, 20);
  camera.position.set(0.5, 1.75, 3.1);
  camera.lookAt(0, 1.45, 0);
  for (const def of [...SHOP_UNITS, ...MOBS, ...Array.from({ length: 8 }, (_, i) => `runner${i}`), ...LEGENDS.map((l) => `legend:${l.id}:1`)]) {
    const art = splash(def);
    if (art) { cache[def] = art; continue; }
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight('#ffffff', '#5a3a80', 2.4));
    const key = new THREE.DirectionalLight('#ffe0b8', 2.8);
    key.position.set(2, 3, 3);
    const rim = new THREE.DirectionalLight('#7fd0ff', 3);
    rim.position.set(-3, 2, -2);
    scene.add(key, rim);
    const figure = makeFigure(def);
    figure.rotation.y = 0.25;
    figure.scale.setScalar(def.startsWith('runner') || def.startsWith('legend:') ? 2.6 : UNITS[def].cost === 0 ? 1.5 : UNITS[def].range > 1 ? 1 : 0.95);
    // A saját modell valósághű arányú (kisebb fej), ezért közelebbről, a mellkastól felfelé
    if (hasModel(def)) { figure.scale.multiplyScalar(1.5); figure.position.y = -1.3; }
    scene.add(figure);
    // Animált modell: álló póz (különben alap T-póz, a csípő a nullponton), és ne vágja ki a kamera
    // Több lépésben: az állóanimáció 0,15 mp alatt úszik be, egy kockánál még T-pózban állna
    for (let ms = 0; ms <= 400; ms += 100) animateFigure(figure, ms, { moving: false, attack: -1, cast: -1, stunned: false });
    figure.traverse((o) => { o.frustumCulled = false; });
    scene.updateMatrixWorld(true);
    // Saját modell: a fejtető a kép felső részére kerüljön, a valódi (pózolt) magasság alapján
    if (hasModel(def)) { figure.position.y += 2.15 - new THREE.Box3().setFromObject(figure, true).max.y; scene.updateMatrixWorld(true); }
    renderer.render(scene, camera);
    cache[def] = renderer.domElement.toDataURL();
    dispose(scene);
  }
  renderer.dispose();
  renderer.forceContextLoss();
  return cache;
}
