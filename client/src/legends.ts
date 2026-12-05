import * as THREE from 'three';
import { Sculptor, face, sphere, tube, type Model } from './sculpt.ts';

// Kabalák: a táblán sétáló játékosfigurák. A fő szín a játékos színe, így egy meccsen is
// megkülönböztethetők, ha többen ugyanazt választják.

const pale = (c: string, k = 0.6) => `#${new THREE.Color(c).lerp(new THREE.Color('#ffffff'), k).getHexString()}`;
const deep = (c: string, k = 0.45) => `#${new THREE.Color(c).lerp(new THREE.Color('#1a0d26'), k).getHexString()}`;

function smile(s: Sculptor, y: number, z: number, ink = '#2a1a3a') {
  s.add(tube([[-0.05, y, z - 0.005], [0, y - 0.015, z], [0.05, y, z - 0.005]], 0.011, 0.011, 6), ink);
}

/** Az eredeti róka. */
function roka(color: string): Model {
  const s = new Sculptor();
  s.part('body', [0, 0.2, 0]);
  s.add(sphere(0.42, 22), color, [0, 0.46, 0], { scale: [1, 0.95, 0.95] });
  s.add(sphere(0.3, 16), pale(color), [0, 0.36, 0.17], { scale: [1, 0.9, 0.85] });
  face(s, 0.56, 0.365, '#44306e', '#2a1a3a', false);
  s.add(sphere(0.03, 8), '#2a1a3a', [0, 0.49, 0.42]);
  smile(s, 0.43, 0.432);
  for (const k of [-1, 1]) {
    s.add(tube([[k * 0.22, 0.76, 0], [k * 0.31, 0.95, 0], [k * 0.34, 1.12, -0.04]], 0.13, 0.015), color);
    s.add(sphere(0.035, 8), '#ffb3b8', [k * 0.23, 0.47, 0.36], { scale: [1.2, 0.6, 0.4] });
  }
  s.add(tube([[0, 0.35, -0.36], [0, 0.45, -0.65], [0.1, 0.75, -0.68]], 0.08, 0.14), color).add(sphere(0.14, 12), pale(color), [0.1, 0.78, -0.68]);
  for (const [name, k] of [['legL', -1], ['legR', 1]] as const)
    s.part(name, [k * 0.17, 0.16, 0]).add(sphere(0.12, 12), color, [k * 0.17, 0.08, 0.05], { scale: [1, 0.7, 1.3] });
  return s.finish();
}

function pingvin(color: string): Model {
  const s = new Sculptor();
  const dark = deep(color, 0.7);
  s.part('body', [0, 0.2, 0]);
  s.add(sphere(0.4, 22), dark, [0, 0.5, 0], { scale: [0.95, 1.12, 0.9] });
  s.add(sphere(0.31, 18), '#f7f4ee', [0, 0.45, 0.13], { scale: [0.95, 1.08, 0.8] });
  face(s, 0.66, 0.3, '#2a1a3a', dark, false);
  s.add(new THREE.ConeGeometry(0.07, 0.16, 12), '#ffb23e', [0, 0.57, 0.38], { rot: [Math.PI / 2, 0, 0] });
  // Sapka a játékos színében
  s.add(sphere(0.3, 16), color, [0, 0.83, -0.02], { scale: [1, 0.55, 1] }).add(sphere(0.1, 12), pale(color, 0.8), [0, 1.0, -0.05]);
  for (const k of [-1, 1]) {
    s.add(sphere(0.035, 8), '#ffb3b8', [k * 0.18, 0.57, 0.3], { scale: [1.2, 0.6, 0.4] });
  }
  for (const [name, k] of [['armL', -1], ['armR', 1]] as const)
    s.part(name, [k * 0.35, 0.62, 0]).add(sphere(0.16, 12), dark, [k * 0.4, 0.45, 0], { scale: [0.35, 1, 0.7], rot: [0, 0, k * 0.25] });
  for (const [name, k] of [['legL', -1], ['legR', 1]] as const)
    s.part(name, [k * 0.15, 0.12, 0]).add(sphere(0.1, 12), '#ffb23e', [k * 0.15, 0.05, 0.08], { scale: [1.1, 0.45, 1.5] });
  return s.finish();
}

function sarkany(color: string): Model {
  const s = new Sculptor();
  const belly = pale(color, 0.7);
  s.part('body', [0, 0.2, 0]);
  s.add(sphere(0.36, 20), color, [0, 0.42, 0], { scale: [1, 0.95, 1.05] });
  s.add(sphere(0.25, 16), belly, [0, 0.36, 0.15], { scale: [1, 1, 0.8] });
  s.add(tube([[0, 0.3, -0.3], [0.05, 0.25, -0.6], [-0.1, 0.4, -0.78], [0.05, 0.55, -0.85]], 0.13, 0.02), color);
  for (let i = 0; i < 3; i++) s.add(new THREE.ConeGeometry(0.06, 0.15, 6), deep(color), [0, 0.78 - i * 0.12, -0.12 - i * 0.12], { rot: [-0.7, 0, 0] });
  for (const k of [-1, 1]) {
    // Kis szárnyak
    s.add(new THREE.ConeGeometry(0.22, 0.42, 3), deep(color, 0.25), [k * 0.36, 0.62, -0.1], { rot: [0.3, 0, k * -1.1], scale: [1, 1, 0.25] });
  }
  s.part('head', [0, 0.65, 0.05]);
  s.add(sphere(0.3, 20), color, [0, 0.82, 0.06]);
  s.add(sphere(0.17, 14), belly, [0, 0.72, 0.28], { scale: [1.1, 0.75, 0.9] });
  face(s, 0.86, 0.32, '#e9a21b', deep(color), false);
  for (const k of [-1, 1]) {
    s.add(new THREE.ConeGeometry(0.06, 0.2, 8), '#fff2d6', [k * 0.13, 1.1, 0.0], { rot: [-0.4, 0, k * -0.3] });
    s.add(sphere(0.022, 8), deep(color), [k * 0.05, 0.75, 0.42]);
  }
  for (const [name, k] of [['legL', -1], ['legR', 1]] as const)
    s.part(name, [k * 0.17, 0.14, 0]).add(sphere(0.12, 12), color, [k * 0.17, 0.07, 0.05], { scale: [1, 0.7, 1.3] });
  return s.finish();
}

function gomba(color: string): Model {
  const s = new Sculptor();
  s.part('body', [0, 0.2, 0]);
  s.add(sphere(0.27, 18), '#f4e7d2', [0, 0.38, 0], { scale: [1, 1.05, 0.95] });
  face(s, 0.42, 0.24, '#3b2a20', '#5a3d2a', false);
  smile(s, 0.31, 0.255);
  for (const k of [-1, 1]) s.add(sphere(0.035, 8), '#ffa9a2', [k * 0.16, 0.34, 0.21], { scale: [1.2, 0.6, 0.4] });
  s.part('head', [0, 0.55, 0]);
  // A gombakalap a játékos színében, fehér pöttyökkel
  s.add(new THREE.SphereGeometry(0.48, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), color, [0, 0.56, 0], { scale: [1, 0.72, 1] });
  s.add(new THREE.CylinderGeometry(0.47, 0.47, 0.05, 24), deep(color, 0.3), [0, 0.56, 0]);
  for (const [x, y, z] of [[0.18, 0.84, 0.12], [-0.22, 0.8, 0.05], [0.02, 0.9, -0.15], [0.3, 0.7, -0.2], [-0.3, 0.68, 0.28], [0.32, 0.66, 0.28]])
    s.add(sphere(0.07, 10), '#fffaf0', [x, y, z], { scale: [1, 0.5, 1] });
  for (const [name, k] of [['legL', -1], ['legR', 1]] as const)
    s.part(name, [k * 0.11, 0.12, 0]).add(sphere(0.09, 12), '#e6d3b6', [k * 0.11, 0.06, 0.04], { scale: [1, 0.7, 1.3] });
  return s.finish();
}

function nyuszi(color: string): Model {
  const s = new Sculptor();
  const fur = pale(color, 0.55);
  s.part('body', [0, 0.2, 0]);
  s.add(sphere(0.34, 20), fur, [0, 0.4, 0], { scale: [1, 1, 0.95] });
  s.add(sphere(0.2, 14), '#ffffff', [0, 0.34, 0.16], { scale: [1, 1, 0.7] });
  s.add(sphere(0.12, 12), '#ffffff', [0, 0.38, -0.34]);
  s.part('head', [0, 0.65, 0]);
  s.add(sphere(0.3, 20), fur, [0, 0.82, 0.04]);
  face(s, 0.86, 0.3, '#3a2050', deep(color), false);
  s.add(sphere(0.035, 8), '#ff8fa8', [0, 0.78, 0.33]);
  smile(s, 0.73, 0.32);
  for (const k of [-1, 1]) {
    s.add(tube([[k * 0.1, 1.05, 0], [k * 0.15, 1.32, -0.02], [k * 0.12, 1.55, -0.08]], 0.08, 0.05), fur);
    s.add(tube([[k * 0.1, 1.1, 0.04], [k * 0.15, 1.32, 0.02], [k * 0.12, 1.5, -0.03]], 0.04, 0.025), color);
    s.add(sphere(0.035, 8), '#ffb3b8', [k * 0.18, 0.78, 0.27], { scale: [1.2, 0.6, 0.4] });
  }
  for (const [name, k] of [['legL', -1], ['legR', 1]] as const)
    s.part(name, [k * 0.15, 0.14, 0]).add(sphere(0.12, 12), fur, [k * 0.15, 0.06, 0.08], { scale: [0.9, 0.6, 1.5] });
  return s.finish();
}

export const LEGEND_BUILDERS: Record<string, (color: string) => Model> = { roka, pingvin, sarkany, gomba, nyuszi };
export const LEGEND_COLORS = ['#f2ae1c', '#32b4e0', '#e2549c', '#24b47e', '#ff7a45', '#9a7bff', '#d8d3de', '#c83d3d'];
