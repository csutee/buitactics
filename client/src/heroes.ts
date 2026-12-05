import * as THREE from 'three';
import { Sculptor, box, cyl, face, lathe, sphere, torus, tube, type Model, type V3 } from './sculpt.ts';

const GOLD = '#ffc53d', SILVER = '#dfe6ef', INK = '#17151d';
const flat: V3 = [Math.PI / 2, 0, 0];

type Look = {
  skin: string; top: string; pants: string; shoes: string;
  sleeve: 'none' | 'short' | 'long'; shorts?: boolean; socks?: string; bulk?: number; hidden?: boolean; brow: string; iris?: string; heavy?: boolean;
};

/** Közös emberalak: láb, törzs, fej, karok. A részleteket az egyes hősök teszik rá. */
function human(o: Look) {
  const s = new Sculptor();
  const b = o.bulk ?? 1;
  for (const [name, k] of [['legL', -1], ['legR', 1]] as const) {
    const x = k * 0.17 * b;
    s.part(name, [x, 0.74, 0]);
    s.limb([x, 0.72, 0], [x * 1.05, 0.42, 0], 0.15 * b, 0.125, o.pants);
    s.limb([x * 1.05, 0.42, 0], [x * 1.08, 0.15, 0], o.shorts ? 0.095 : 0.125, o.shorts ? 0.075 : 0.1, o.shorts ? o.socks ?? o.skin : o.pants);
    s.add(sphere(0.12, 14), o.shoes, [x * 1.08, 0.08, 0.07], { scale: [0.95, 0.7, 1.55] });
    s.add(box(0.16, 0.035, 0.29), o.shoes === INK ? '#ffffff' : '#cfcbd2', [x * 1.08, 0.015, 0.07]);
  }
  s.part('body', [0, 0.75, 0]);
  s.add(lathe([[0.02, 0.6], [0.28 * b, 0.64], [0.3 * b, 0.8]]), o.pants, [0, 0, 0], { scale: [1, 1, 0.78] });
  s.add(lathe([[0.3 * b, 0.76], [0.31 * b, 0.95], [0.35 * b, 1.18], [0.33 * b, 1.34], [0.2, 1.46], [0.08, 1.5]]), o.top, [0, 0, 0], { scale: [1, 1, 0.72] });
  s.add(cyl(0.1, 0.12, 0.17), o.skin, [0, 1.53, 0.01]);
  s.part('head', [0, 1.56, 0.02]);
  s.add(sphere(0.28, 24), o.skin, [0, 1.84, 0.02], { scale: [0.95, 1.04, 0.92] });
  s.add(sphere(0.18, 18), o.skin, [0, 1.67, 0.08], { scale: [1.12, 0.75, 0.98] });
  for (const k of [-1, 1]) s.add(sphere(0.06, 10), o.skin, [k * 0.27, 1.82, 0], { scale: [0.5, 1, 0.8] });
  if (!o.hidden) face(s, 1.845, 0.258, o.iris ?? '#5b4028', o.brow, o.heavy ?? false);
  s.add(sphere(0.04, 12), o.skin, [0, 1.765, 0.295], { scale: [0.95, 1, 1] });
  for (const [name, k] of [['armL', -1], ['armR', 1]] as const) {
    const x = k * 0.35 * b;
    s.part(name, [x, 1.33, 0]);
    const upper = o.sleeve === 'none' ? o.skin : o.top;
    const lower = o.sleeve === 'long' ? o.top : o.skin;
    s.limb([x, 1.32, 0], [x + k * 0.07, 1.14, 0.01], 0.12 * b, 0.11 * b, upper);
    s.limb([x + k * 0.07, 1.14, 0.01], [x + k * 0.1, 1.02, 0.03], 0.1 * b, 0.085 * b, lower);
    s.limb([x + k * 0.1, 1.02, 0.03], [x + k * 0.09, 0.8, 0.17], 0.088 * b, 0.07, lower);
    s.add(sphere(0.088, 14), o.skin, hand(k, b), { scale: [0.9, 1, 1.05] });
  }
  return s;
}
const hand = (k: number, b = 1): V3 => [k * (0.35 * b + 0.09), 0.73, 0.22];
const wrist = (k: number, b = 1): V3 => [k * (0.35 * b + 0.09), 0.81, 0.17];

function glasses(s: Sculptor, lens: string, frame: string, w = 0.1, h = 0.062) {
  s.part('head', [0, 0, 0]);
  for (const k of [-1, 1]) {
    s.add(sphere(1, 16), frame, [k * 0.115, 1.85, 0.262], { scale: [w + 0.016, h + 0.016, 0.04], rot: [0, k * 0.28, 0] });
    s.add(sphere(1, 16), lens, [k * 0.117, 1.85, 0.276], { scale: [w, h, 0.04], rot: [0, k * 0.28, 0] });
    s.add(box(0.035, 0.012, 0.01), '#ffffff', [k * 0.117 - 0.03, 1.873, 0.316], { rot: [0, k * 0.28, 0.5] });
    s.add(tube([[k * 0.205, 1.86, 0.2], [k * 0.275, 1.85, 0]], 0.016, 0.016, 6), frame);
  }
  s.add(box(0.07, 0.022, 0.025), frame, [0, 1.865, 0.29]);
}

function mouth(s: Sculptor, smile = 0) {
  s.part('head', [0, 0, 0]);
  s.add(tube([[-0.065, 1.655 + smile, 0.246], [0, 1.65, 0.262], [0.065, 1.655 + smile, 0.246]], 0.012, 0.012, 6), '#a04a48');
}

/** Bajusz és szakáll; a full a teljes arcszakáll. */
function beard(s: Sculptor, color: string, full: boolean, thick = 1) {
  s.part('head', [0, 0, 0]);
  for (const k of [-1, 1]) {
    s.add(tube([[0, 1.708, 0.268], [k * 0.05, 1.705, 0.262], [k * 0.095, 1.68, 0.24]], 0.02 * thick, 0.014 * thick, 8), color);
    s.add(tube([[k * 0.095, 1.685, 0.24], [k * 0.095, 1.62, 0.23], [k * 0.05, 1.575, 0.225]], 0.015 * thick, 0.022 * thick, 8), color);
    if (full) s.add(tube([[k * 0.262, 1.86, 0.02], [k * 0.235, 1.7, 0.09], [k * 0.15, 1.585, 0.17], [0, 1.555, 0.2]], 0.032, 0.05, 8), color);
  }
  s.add(sphere(0.06, 12), color, [0, 1.575, 0.215], { scale: [1.05, 0.75, 0.75] });
}

function cap(s: Sculptor, color: string, brim: string, back = false) {
  const z = back ? -1 : 1;
  s.part('head', [0, 0, 0]);
  s.add(new THREE.SphereGeometry(0.305, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), color, [0, 1.93, 0], { scale: [0.98, 0.95, 1] });
  s.add(cyl(0.302, 0.302, 0.045, 26), color, [0, 1.93, 0], { scale: [0.98, 1, 1] });
  s.add(sphere(0.25, 18), brim, [0, 1.925, 0.25 * z], { scale: [0.95, 0.09, 0.95], rot: [0.12 * z, 0, 0] });
  s.add(sphere(0.025, 8), brim, [0, 2.222, 0]);
}

function watch(s: Sculptor, k: number, strap: string, dial: string, b = 1) {
  s.part(k < 0 ? 'armL' : 'armR', [0, 0, 0]);
  const [x, y, z] = wrist(k, b);
  s.add(torus(0.078, 0.024), strap, [x, y, z], { rot: [1.05, 0, 0] });
  s.add(cyl(0.045, 0.045, 0.03, 14), dial, [x + k * 0.085, y, z], { rot: [0, 0, Math.PI / 2] });
}

function chain(s: Sculptor, color: string, low: number, r: number, out = 0) {
  s.part('body', [0, 0, 0]);
  const curve = new THREE.CatmullRomCurve3([[-0.13, 1.5, 0.02], [-0.15, 1.4, 0.2 + out], [0, low, 0.268 + out], [0.15, 1.4, 0.2 + out], [0.13, 1.5, 0.02]].map((p) => new THREE.Vector3(...p)));
  for (const p of curve.getSpacedPoints(26)) s.add(sphere(r, 8), color, [p.x, p.y, p.z]);
}

function tattoo(s: Sculptor, k: number, from: number, b = 1) {
  s.part(k < 0 ? 'armL' : 'armR', [0, 0, 0]);
  const x = k * (0.35 * b + 0.09);
  for (let i = 0; i < 7; i++) {
    const y = from - (i * (from - 0.84)) / 6;
    const z = y > 1.02 ? 0.02 : 0.03 + (1.02 - y) * 0.63;
    s.add(torus((y > 1.1 ? 0.107 : 0.083) * b, 0.011), i % 2 ? '#553329' : '#3d2a2c', [x - (y > 1.15 ? k * 0.035 : 0), y, z], { rot: [Math.PI / 2 + (i % 2 ? 0.5 : -0.45), 0.3 * k, 0] });
  }
}

export function thommas(): Model {
  const skin = '#d9a27c', b = 1.14;
  const s = human({ skin, top: '#f3efdf', pants: '#25252b', shoes: '#f2f0ee', sleeve: 'none', bulk: b, hidden: true, brow: '#2b1c18' });
  // Atléta: a vállak és a mellkas teteje bőr, két pánttal
  s.part('body', [0, 0, 0]);
  s.add(lathe([[0.352 * b, 1.27], [0.335 * b, 1.36], [0.21, 1.475], [0.09, 1.51]]), skin, [0, 0, 0], { scale: [1.01, 1, 0.735] });
  for (const k of [-1, 1]) s.add(tube([[k * 0.23, 1.24, 0.255], [k * 0.2, 1.4, 0.2], [k * 0.19, 1.48, 0.0], [k * 0.2, 1.4, -0.2], [k * 0.23, 1.24, -0.255]], 0.055, 0.055, 8), '#f3efdf');
  chain(s, GOLD, 1.1, 0.021, 0.05);
  s.part('head', [0, 0, 0]);
  s.add(sphere(0.11, 12), '#f1c7a4', [-0.1, 2.06, 0.1], { scale: [0.7, 0.3, 0.5], rot: [0.4, 0, 0.4] });
  beard(s, '#2b1c18', false, 1.25);
  mouth(s, -0.008);
  glasses(s, '#b9cbd4', SILVER, 0.102, 0.072);
  tattoo(s, 1, 1.27, b);
  watch(s, 1, GOLD, '#fff3cf', b);
  s.part('armR', [0, 0, 0]);
  const [x, y, z] = hand(1, b);
  s.add(cyl(0.1, 0.1, 0.03, 22), GOLD, [x, y + 0.06, z + 0.13], { rot: flat });
  s.add(cyl(0.07, 0.07, 0.04, 22), '#e8a11e', [x, y + 0.06, z + 0.13], { rot: flat });
  return s.finish();
}

export function kartalib(): Model {
  const s = human({ skin: '#efc0a0', top: '#24252d', pants: '#1c1d24', shoes: '#f1eff0', sleeve: 'long', hidden: true, brow: '#4a3324' });
  s.part('body', [0, 0, 0]);
  s.add(torus(0.17, 0.075), '#30313c', [0, 1.47, -0.03], { rot: [Math.PI / 2 + 0.25, 0, 0], scale: [1.15, 1, 1] });
  s.add(sphere(0.2, 14), '#30313c', [0, 1.38, -0.22], { scale: [1.1, 1, 0.6] });
  s.add(box(0.34, 0.16, 0.05), '#30313c', [0, 0.93, 0.225]);
  for (const k of [-1, 1]) s.add(tube([[k * 0.07, 1.42, 0.2], [k * 0.08, 1.2, 0.27]], 0.012, 0.012, 6), '#f4f4f4');
  s.add(box(0.12, 0.035, 0.02), '#f4f4f4', [0.14, 1.2, 0.25]);
  cap(s, '#1b1b21', '#101015');
  s.add(sphere(0.06, 14), '#f0a68b', [0, 2.07, 0.268], { scale: [1.25, 0.9, 0.35], rot: [-0.45, 0, 0] });
  mouth(s, 0.003);
  glasses(s, '#15131c', SILVER, 0.105, 0.058);
  // Kristályok a kereten
  for (const k of [-1, 1]) for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    s.add(sphere(0.013, 6), i % 3 ? '#ffffff' : '#bfe6ff', [k * 0.115 + Math.cos(a) * 0.112, 1.85 + Math.sin(a) * 0.069, 0.29 - Math.abs(k * 0.115 + Math.cos(a) * 0.112) * 0.12]);
  }
  watch(s, 1, SILVER, INK);
  s.part('armR', [0, 0, 0]);
  const [x, y, z] = hand(1);
  s.add(new THREE.SphereGeometry(0.16, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#d8344b', [x, y, z + 0.14]);
  s.add(sphere(0.13, 12), '#a51f35', [x, y + 0.01, z + 0.29], { scale: [0.95, 0.12, 0.95] });
  return s.finish();
}

export function csepszi(): Model {
  const b = 1.16;
  const s = human({ skin: '#e8a583', top: '#fbfaf7', pants: '#565b5c', shoes: '#fffdf8', sleeve: 'short', shorts: true, bulk: b, brow: '#4d3524', iris: '#5d6f55' });
  cap(s, '#d9cbb8', '#c4b39c');
  s.add(box(0.1, 0.05, 0.02), '#8b7963', [0, 2.06, 0.275], { rot: [-0.45, 0, 0] });
  s.add(sphere(0.285, 18), '#4d3524', [0, 1.86, -0.035], { scale: [0.98, 0.85, 0.9] });
  mouth(s, 0.025);
  for (const k of [-1, 1]) s.add(sphere(0.04, 10), '#f08d78', [k * 0.17, 1.735, 0.215], { scale: [1, 0.6, 0.4] });
  s.part('body', [0, 0, 0]);
  s.add(torus(0.13, 0.018), '#e4e1db', [0, 1.485, 0.01], { rot: flat });
  for (const k of [-1, 1]) s.add(tube([[k * 0.1, 0.92, 0.262], [k * 0.22, 0.98, 0.225]], 0.008, 0.008, 6), '#d8d5cf');
  watch(s, 1, INK, '#3b4650', b);
  s.part('armL', [0, 0, 0]);
  s.add(torus(0.076, 0.02), '#d92b3a', wrist(-1, b), { rot: [1.05, 0, 0] });
  return s.finish();
}

export function aszabo(): Model {
  const s = human({ skin: '#e5b394', top: '#1f1e24', pants: '#3a3f55', shoes: '#f1eff0', sleeve: 'short', brow: '#4f3826', iris: '#6a7a80', heavy: true });
  s.part('head', [0, 0, 0]);
  s.add(sphere(0.285, 22), '#7d5a3e', [0, 1.91, -0.035], { scale: [0.96, 0.93, 0.95] });
  beard(s, '#6b4b34', false, 0.8);
  mouth(s);
  // Nagy fehér fejhallgató mikrofonnal
  s.add(new THREE.TorusGeometry(0.315, 0.042, 10, 28, Math.PI), '#f7f5f2', [0, 1.87, -0.01], { scale: [1, 1.03, 1.6] });
  for (const k of [-1, 1]) {
    s.add(cyl(0.135, 0.135, 0.1, 20), '#f7f5f2', [k * 0.325, 1.83, 0], { rot: [0, 0, Math.PI / 2] });
    s.add(cyl(0.085, 0.085, 0.11, 18), '#d1a77f', [k * 0.327, 1.83, 0], { rot: [0, 0, Math.PI / 2] });
  }
  s.add(tube([[-0.34, 1.76, 0.06], [-0.28, 1.63, 0.23], [-0.13, 1.62, 0.31]], 0.013, 0.013, 6), INK);
  s.add(sphere(0.032, 10), INK, [-0.12, 1.62, 0.315]);
  // Sárga minta a pólón
  s.part('body', [0, 0, 0]);
  for (let i = 0; i < 5; i++) s.add(box(0.028, 0.13, 0.02), '#f0c62f', [(i - 2) * 0.064, 1.22, 0.255 - Math.abs(i - 2) * 0.008], { rot: [0, 0, i % 2 ? 0.25 : -0.2] });
  s.add(box(0.26, 0.022, 0.02), '#f0c62f', [0, 1.115, 0.25]);
  // Lebegő varázsgömb a kezében
  s.part('armR', [0, 0, 0]);
  const [x, y, z] = hand(1);
  s.add(sphere(0.115, 16), '#9b5cff', [x, y + 0.13, z + 0.1]);
  s.add(sphere(0.05, 10), '#f1e3ff', [x - 0.03, y + 0.17, z + 0.18]);
  s.add(torus(0.17, 0.014), '#d8b5ff', [x, y + 0.13, z + 0.1], { rot: [1.1, 0.4, 0] });
  return s.finish();
}

export function szoboszlai(): Model {
  const hair = '#2c201c', red = '#c9202f';
  const s = human({ skin: '#dba886', top: red, pants: '#fbfaf8', shoes: '#37d3a0', sleeve: 'short', shorts: true, socks: '#23894d', bulk: 0.97, brow: hair, iris: '#6b4b2e', heavy: true });
  s.part('head', [0, 0, 0]);
  // Hátrasimított félhosszú haj pánttal
  s.add(sphere(0.295, 22), hair, [0, 1.915, -0.05], { scale: [0.98, 0.98, 0.98] });
  for (const x of [-0.2, -0.1, 0, 0.1, 0.2]) {
    s.add(tube([[x * 0.75, 2.07, 0.18], [x * 1.1, 2.2, -0.02], [x * 1.25, 2.06, -0.26]], 0.05, 0.06, 8), x % 0.2 ? '#3a2a24' : hair);
    s.add(tube([[x, 1.95, -0.26], [x * 1.15, 1.7, -0.29], [x * 1.4, 1.5, -0.3]], 0.085, 0.025, 8), hair);
  }
  for (const k of [-1, 1]) s.add(tube([[k * 0.26, 1.95, -0.06], [k * 0.3, 1.75, -0.12], [k * 0.29, 1.56, -0.12]], 0.06, 0.02, 8), hair);
  s.add(torus(0.292, 0.02), INK, [0, 2.0, -0.01], { rot: [Math.PI / 2 - 0.35, 0, 0] });
  beard(s, '#6f4f3e', true, 0.6);
  mouth(s);
  // Mez: fehér csíkok a vállon, 10-es szám
  s.part('body', [0, 0, 0]);
  for (const k of [-1, 1]) for (const z of [-0.04, 0, 0.04]) s.add(tube([[k * 0.14, 1.5, z], [k * 0.27, 1.425, z], [k * 0.36, 1.37, z]], 0.011, 0.011, 6), '#ffffff');
  s.add(torus(0.125, 0.02), '#ffffff', [0, 1.485, 0.01], { rot: flat });
  for (const side of [1, -1]) {
    s.add(box(0.045, 0.2, 0.03), '#ffffff', [-0.085 * side, 1.16, 0.245 * side]);
    s.add(torus(0.07, 0.022), '#ffffff', [0.065 * side, 1.16, 0.248 * side], { scale: [0.85, 1.15, 1] });
  }
  s.part('armR', [0, 0, 0]);
  s.add(cyl(0.122, 0.118, 0.1, 18), '#a6e62e', [0.408, 1.16, 0.005], { rot: [0, 0, 0.35] });
  tattoo(s, 1, 1.03, 0.97);
  s.part('prop', [0.33, 0.15, 0.38]);
  ball(s, [0.33, 0.15, 0.38], 0.15);
  return s.finish();
}

export function ball(s: Sculptor, at: V3, r: number) {
  s.add(sphere(r, 20), '#ffffff', at);
  const ico = new THREE.IcosahedronGeometry(1, 0).attributes.position;
  const seen = new Set<string>();
  for (let i = 0; i < ico.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(ico, i).normalize();
    const key = v.toArray().map((n) => n.toFixed(2)).join();
    if (seen.has(key)) continue;
    seen.add(key);
    s.add(sphere(r * 0.3, 8), '#22202b', [at[0] + v.x * r * 0.8, at[1] + v.y * r * 0.8, at[2] + v.z * r * 0.8]);
  }
}

export function desh(): Model {
  const skin = '#cf9670', hair = '#211714', b = 1.07;
  const s = human({ skin, top: skin, pants: '#202630', shoes: '#f1eff0', sleeve: 'none', bulk: b, hidden: true, brow: hair });
  s.part('body', [0, 0, 0]);
  // Izomzat
  for (const k of [-1, 1]) {
    s.add(sphere(0.16, 16), '#d9a27d', [k * 0.145, 1.25, 0.16], { scale: [1.05, 0.78, 0.65] });
    s.add(sphere(0.018, 8), '#94604a', [k * 0.17, 1.22, 0.265]);
    for (const y of [1.06, 0.96]) s.add(sphere(0.075, 10), '#d9a27d', [k * 0.07, y, 0.2], { scale: [1, 0.65, 0.5] });
  }
  s.add(torus(0.315 * b, 0.028), '#e9e9ef', [0, 0.79, 0], { rot: flat, scale: [1, 0.76, 1] });
  s.add(tube([[-0.23, 1.385, 0.185], [-0.1, 1.372, 0.232]], 0.008, 0.008, 6), '#3a2a2c');
  chain(s, SILVER, 1.2, 0.015);
  s.add(box(0.1, 0.055, 0.03), SILVER, [0, 1.165, 0.28]);
  // Lecsúszott kék-fekete dzseki a hátán és a karján
  s.add(new THREE.CylinderGeometry(0.43, 0.46, 0.4, 20, 1, true, Math.PI * 0.6, Math.PI * 0.8), '#1c2230', [0, 0.95, 0], { scale: [1, 1, 0.85] });
  for (const [name, k] of [['armL', -1], ['armR', 1]] as const) {
    s.part(name, [0, 0, 0]);
    const x = k * (0.35 * b + 0.09);
    s.add(sphere(0.145, 14), '#1c2230', [x, 1.05, 0.02], { scale: [1, 0.75, 1] });
    s.add(sphere(0.14, 14), '#2396cf', [x, 0.95, 0.07], { scale: [1, 0.75, 1] });
    s.add(sphere(0.128, 14), k > 0 ? '#1c2230' : '#e58a37', [x, 0.865, 0.125], { scale: [1, 0.7, 1] });
    s.add(torus(0.085, 0.02), '#f4f4f4', [x, 0.8, 0.175], { rot: [1.05, 0, 0] });
  }
  s.part('head', [0, 0, 0]);
  s.add(sphere(0.283, 22), hair, [0, 1.91, -0.04], { scale: [0.95, 0.92, 0.95] });
  for (const x of [-0.16, -0.08, 0, 0.08, 0.16]) s.add(tube([[x, 2.07, 0.19], [x * 1.05, 2.18, 0.08], [x * 1.1, 2.17, -0.1]], 0.055, 0.04, 8), hair);
  beard(s, hair, true, 1);
  mouth(s);
  glasses(s, '#0e0d13', '#0e0d13', 0.115, 0.042);
  for (const k of [-1, 1]) s.add(torus(0.028, 0.008), SILVER, [k * 0.29, 1.745, 0.02]);
  // A zöld kuka
  const z = 0.98;
  s.part('prop', [0, 0.1, z]);
  s.add(new THREE.CylinderGeometry(0.43, 0.33, 0.82, 4, 1), '#2c9a4b', [0, 0.54, z], { rot: [0, Math.PI / 4, 0] });
  s.add(box(0.68, 0.07, 0.68), '#227a3b', [0, 0.97, z]);
  s.add(box(0.58, 0.06, 0.56), '#35b359', [0, 1.02, z + 0.02], { rot: [0.05, 0, 0] });
  s.add(tube([[-0.28, 0.94, z - 0.43], [0.28, 0.94, z - 0.43]], 0.03, 0.03, 8), '#1c6330');
  for (const k of [-1, 1]) {
    s.add(box(0.05, 0.05, 0.13), '#1c6330', [k * 0.26, 0.94, z - 0.37]);
    s.add(cyl(0.1, 0.1, 0.06, 16), INK, [k * 0.27, 0.1, z - 0.24], { rot: [0, 0, Math.PI / 2] });
  }
  s.add(box(0.2, 0.14, 0.02), '#eafff0', [0, 0.66, z + 0.272], { rot: [-0.09, 0, 0] });
  return s.finish();
}

export function kevin(): Model {
  const s = human({ skin: '#f0be98', top: '#7b3fd1', pants: '#26213a', shoes: '#f3cf57', sleeve: 'long', brow: '#8a6224', iris: '#3c86c9' });
  const hair = '#f0c455';
  s.part('body', [0, 0, 0]);
  s.add(sphere(0.2, 16), '#ffffff', [0, 1.2, 0.13], { scale: [0.62, 1.15, 0.65] });
  for (const k of [-1, 1]) {
    s.add(tube([[k * 0.1, 1.47, 0.12], [k * 0.15, 1.27, 0.245], [k * 0.05, 0.98, 0.25]], 0.055, 0.025, 8), '#ffd24d');
    s.add(sphere(0.12, 12), '#ffd24d', [k * 0.36, 1.4, 0], { scale: [1.05, 0.4, 0.9] });
  }
  chain(s, GOLD, 1.23, 0.017);
  s.part('head', [0, 0, 0]);
  s.add(sphere(0.288, 22), hair, [0, 1.91, -0.05], { scale: [0.97, 0.95, 0.95] });
  for (const x of [-0.18, -0.09, 0, 0.09, 0.18]) s.add(tube([[x, 2.05, 0.2], [x * 0.95 + 0.05, 2.2 - x * x * 2, 0.2], [x * 0.8 + 0.1, 2.2 - x * x * 2, 0.0], [x * 0.7, 2.08, -0.2]], 0.075, 0.03, 8), x === 0 || Math.abs(x) > 0.1 ? hair : '#ffd977');
  mouth(s, 0.028);
  // Mikrofon az egyik, pénzköteg a másik kezében
  s.part('armL', [0, 0, 0]);
  const [lx, ly, lz] = hand(-1);
  s.add(tube([[lx, ly, lz], [lx, ly + 0.13, lz + 0.18]], 0.028, 0.036, 8), INK).add(sphere(0.066, 14), SILVER, [lx, ly + 0.17, lz + 0.23]);
  s.part('armR', [0, 0, 0]);
  const [x, y, z] = hand(1);
  for (let i = 0; i < 3; i++) s.add(box(0.28, 0.035, 0.15), i % 2 ? '#8fdc93' : '#4fb667', [x, y + 0.04 + i * 0.037, z + 0.12], { rot: [0, i * 0.12, 0] });
  s.add(box(0.07, 0.12, 0.16), '#fff3c4', [x, y + 0.08, z + 0.12]);
  return s.finish();
}

/** Bui, az angoltanár, a lobbykép alapján: izmos, kék-sötétkék csíkos póló, napszemüveg, tüskés fekete haj. */
export function bui(): Model {
  const skin = '#e0a588', light = '#4d9fd6', navy = '#1d2f7d', hair = '#1a0f22', b = 1.2;
  const s = human({ skin, top: light, pants: '#272b40', shoes: '#f1eff0', sleeve: 'short', bulk: b, brow: hair, hidden: true });
  // Vízszintes sötétkék csíkok a pólón; a sugár a törzs alakját követi
  s.part('body', [0, 0, 0]);
  for (const [y, r] of [[0.86, 0.31], [1.02, 0.325], [1.18, 0.352], [1.31, 0.338]] as const)
    s.add(cyl(r * b + 0.012, r * b + 0.012, 0.07, 26, ), navy, [0, y, 0], { scale: [1, 1, 0.73] });
  s.add(torus(0.13, 0.026), navy, [0, 1.485, 0.01], { rot: flat });
  // Rózsaszín és kék szegély az oldalán, mint a képen
  s.add(box(0.02, 0.5, 0.02), '#ffb5d6', [0.36 * b, 1.05, 0.05]);
  s.add(box(0.02, 0.5, 0.02), '#59c8ff', [-0.36 * b, 1.05, 0.05]);
  for (const [name, k] of [['armL', -1], ['armR', 1]] as const) {
    s.part(name, [0, 0, 0]);
    const x = k * 0.35 * b;
    // Csíkos ujj és nagy bicepsz
    s.add(cyl(0.135 * b, 0.13 * b, 0.07, 18), navy, [x + k * 0.05, 1.2, 0.005], { rot: [0, 0, k * 0.35] });
    s.add(sphere(0.1, 12), '#e8b394', [x + k * 0.09, 1.08, 0.08], { scale: [1, 1.2, 0.9] });
  }
  // Rövid, felálló fekete haj tüskés frufruval; a fülek látszanak
  s.part('head', [0, 0, 0]);
  s.add(new THREE.SphereGeometry(0.29, 22, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, [0, 1.87, -0.02], { scale: [1, 1.05, 1] });
  for (let i = 0; i < 6; i++) {
    const x = -0.19 + i * 0.076;
    s.add(new THREE.ConeGeometry(0.06, 0.15, 8), i % 2 ? '#54243f' : hair, [x, 2.06, 0.18], { rot: [1.1, 0, x * 1.2] });
  }
  glasses(s, '#3a1560', '#0c0718', 0.112, 0.06);
  s.add(box(0.36, 0.025, 0.03), '#0c0718', [0, 1.885, 0.27]);
  // Féloldalas mosoly
  s.add(tube([[-0.06, 1.66, 0.25], [0.01, 1.652, 0.263], [0.07, 1.672, 0.248]], 0.013, 0.013, 6), '#692040');
  // A4-es lap a bal kezében
  s.part('armL', [0, 0, 0]);
  const [x, y, z] = hand(-1, b);
  s.add(box(0.24, 0.33, 0.012), '#fbfbf6', [x, y + 0.12, z + 0.08], { rot: [-0.3, 0.3, 0] });
  for (let i = 0; i < 4; i++) s.add(box(0.16, 0.012, 0.014), '#9aa3b5', [x, y + 0.2 - i * 0.05, z + 0.087 - i * 0.015], { rot: [-0.3, 0.3, 0] });
  return s.finish();
}

/** Borgi: kövér, mikulásos alak, vörös hajjal és szakállal, kopaszodó fejtetővel. */
export function borgi(): Model {
  const skin = '#f2c1a0', red = '#c8202c', fur = '#f7f3ec', hair = '#c4521e', b = 1.32;
  const s = human({ skin, top: red, pants: red, shoes: INK, sleeve: 'long', bulk: b, brow: hair, iris: '#4f7a3a' });
  // Nagy pocak prémszegéllyel, öv aranycsattal
  s.part('body', [0, 0, 0]);
  s.add(sphere(0.44, 22), red, [0, 1.06, 0.12], { scale: [1, 0.95, 0.85] });
  s.add(torus(0.4 * b, 0.07), fur, [0, 0.8, 0], { rot: flat, scale: [1, 0.78, 1] });
  s.add(torus(0.43, 0.05), INK, [0, 0.98, 0.04], { rot: flat, scale: [1, 0.92, 1] });
  s.add(box(0.16, 0.13, 0.04), GOLD, [0, 0.98, 0.43]).add(box(0.09, 0.06, 0.045), INK, [0, 0.98, 0.432]);
  s.add(box(0.07, 0.42, 0.03), fur, [0, 1.25, 0.37], { rot: [-0.35, 0, 0] });
  s.add(torus(0.13, 0.04), fur, [0, 1.485, 0.01], { rot: flat });
  for (const [name, k] of [['armL', -1], ['armR', 1]] as const) {
    s.part(name, [0, 0, 0]);
    s.add(torus(0.085, 0.035), fur, wrist(k, b), { rot: [1.05, 0, 0] });
  }
  for (const [name, k] of [['legL', -1], ['legR', 1]] as const) {
    s.part(name, [0, 0, 0]);
    s.add(cyl(0.14, 0.14, 0.12, 16), fur, [k * 0.17 * b * 1.08, 0.24, 0]);
  }
  // Kopasz fejtető: csak oldalt és hátul van haj, felül pár átfésült szál
  s.part('head', [0, 0, 0]);
  for (const k of [-1, 1]) {
    s.add(tube([[k * 0.25, 1.95, 0.08], [k * 0.29, 1.84, -0.08], [k * 0.2, 1.8, -0.24], [0, 1.79, -0.29]], 0.07, 0.085, 8), hair);
    s.add(sphere(0.06, 10), '#f6a08c', [k * 0.17, 1.73, 0.22], { scale: [1, 0.6, 0.4] });
  }
  for (const x of [-0.06, 0.03]) s.add(tube([[x - 0.12, 2.06, 0.05], [x, 2.11, 0.0], [x + 0.13, 2.06, -0.08]], 0.012, 0.01, 6), hair);
  s.add(sphere(0.05, 12), '#e9837a', [0, 1.77, 0.3]);
  beard(s, hair, true, 1.4);
  s.add(sphere(0.16, 16), hair, [0, 1.56, 0.17], { scale: [1.15, 0.9, 0.7] });
  mouth(s, 0.02);
  // Az óriáskulcs a kezében
  s.part('armR', [0, 0, 0]);
  const [x, y, z] = hand(1, b);
  key(s, [x, y + 0.25, z + 0.05], 0.8, [0, 0, Math.PI / 2]);
  return s.finish();
}

/** Óriási aranykulcs; a hossza a scale-lel arányos, a tengelye forgatás nélkül vízszintes. */
export function key(s: Sculptor, at: V3, scale = 1, rot: V3 = [0, 0, 0], mythic = false) {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot));
  const p = (x: number, y: number): V3 => {
    const v = new THREE.Vector3(x * scale, y * scale, 0).applyMatrix4(m);
    return [at[0] + v.x, at[1] + v.y, at[2] + v.z];
  };
  const turn = (o: V3): V3 => {
    const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...o))));
    return [e.x, e.y, e.z];
  };
  s.add(torus(0.2 * scale, 0.06 * scale), GOLD, p(-0.42, 0), { rot: turn([0, 0, 0]) });
  s.add(sphere(0.07 * scale, 10), '#e8a11e', p(-0.2, 0));
  s.add(cyl(0.045 * scale, 0.045 * scale, 0.75 * scale, 12), GOLD, p(0.17, 0), { rot: turn([0, 0, Math.PI / 2]) });
  for (const [x, h] of [[0.4, 0.17], [0.5, 0.12]]) s.add(box(0.07 * scale, h * scale, 0.06 * scale), GOLD, p(x, -h / 2));
  // Mitikus kulcs: lila kő a fogantyúban, drágakövek a szár mentén
  s.add(sphere(0.11 * scale, 14), '#a34dff', p(-0.42, 0), { scale: [1, 1, 0.55] });
  s.add(sphere(0.035 * scale, 8), '#f3e2ff', p(-0.45, 0.04));
  if (mythic) for (const x of [0, 0.15, 0.3]) s.add(sphere(0.04 * scale, 8), '#5ce1ff', p(x, 0));
}

/** Hádész, a Shiba Inu. */
export function hades(): Model {
  const s = new Sculptor();
  const fur = '#e0934a', cream = '#fff0d8';
  for (const [name, k] of [['legL', 1], ['legR', -1]] as const) {
    s.part(name, [0, 0.4, 0]);
    for (const [x, z] of [[-0.15 * k, 0.24], [0.15 * k, -0.28]]) {
      s.limb([x, 0.4, z], [x, 0.12, z], 0.1, 0.065, fur);
      s.add(sphere(0.08, 10), cream, [x, 0.06, z + 0.03], { scale: [1, 0.75, 1.25] });
    }
  }
  s.part('body', [0, 0.45, 0]);
  s.add(sphere(0.3, 20), fur, [0, 0.52, -0.04], { scale: [0.88, 0.88, 1.5] });
  s.add(sphere(0.24, 16), cream, [0, 0.46, 0.2], { scale: [0.9, 1, 0.95] });
  s.add(tube([[0, 0.65, -0.42], [0.02, 0.9, -0.52], [0.04, 1.0, -0.3], [0.05, 0.85, -0.2]], 0.11, 0.07), fur).add(sphere(0.085, 12), cream, [0.05, 0.85, -0.2]);
  s.add(torus(0.21, 0.035), '#d42436', [0, 0.69, 0.27], { rot: [1.1, 0, 0] }).add(sphere(0.045, 10), GOLD, [0, 0.57, 0.46]);
  s.part('head', [0, 0.78, 0.3]);
  s.add(sphere(0.27, 22), fur, [0, 0.95, 0.36], { scale: [1.06, 0.95, 0.95] });
  s.add(sphere(0.15, 16), cream, [0, 0.86, 0.56], { scale: [1.0, 0.8, 1] }).add(sphere(0.045, 10), INK, [0, 0.91, 0.71]);
  s.add(tube([[-0.07, 0.835, 0.67], [0, 0.82, 0.71], [0.07, 0.835, 0.67]], 0.011, 0.011, 6), INK);
  for (const k of [-1, 1]) {
    s.add(sphere(0.115, 12), cream, [k * 0.17, 0.88, 0.49], { scale: [0.9, 0.85, 0.75] });
    s.add(sphere(0.036, 10), INK, [k * 0.105, 1.0, 0.605]).add(sphere(0.012, 6), '#ffffff', [k * 0.105 + 0.012, 1.015, 0.638]);
    s.add(sphere(0.035, 8), cream, [k * 0.1, 1.085, 0.565]);
    s.add(new THREE.ConeGeometry(0.1, 0.22, 10), fur, [k * 0.18, 1.2, 0.32], { rot: [0, 0, k * -0.2], scale: [1, 1, 0.6] });
    s.add(new THREE.ConeGeometry(0.055, 0.14, 8), '#f3b59a', [k * 0.178, 1.185, 0.37], { rot: [0, 0, k * -0.2], scale: [1, 1, 0.5] });
  }
  return s.finish();
}

/** Kontroller: két markolat, gombok, analóg karok. A közepe az at pont, laposan fekszik. */
export function controller(s: Sculptor, at: V3, scale = 1) {
  const [x, y, z] = at;
  const c = (dx: number, dy: number, dz: number): V3 => [x + dx * scale, y + dy * scale, z + dz * scale];
  s.add(box(0.36 * scale, 0.07 * scale, 0.15 * scale), '#2b2d36', c(0, 0, 0));
  for (const k of [-1, 1]) {
    s.add(sphere(0.1 * scale, 12), '#2b2d36', c(k * 0.17, 0, 0.06), { scale: [0.85, 0.5, 1.2] });
    s.add(cyl(0.03 * scale, 0.03 * scale, 0.04 * scale, 10), INK, c(k * 0.08, 0.05, 0.03));
  }
  for (const [dx, dz, col] of [[0.14, -0.03, '#4fd06b'], [0.18, 0.01, '#e84a4a'], [0.1, 0.01, '#4a8ee8'], [0.14, 0.05, '#f0d24a']] as const)
    s.add(sphere(0.018 * scale, 8), col, c(dx, 0.045, dz));
  s.add(box(0.08 * scale, 0.02 * scale, 0.025 * scale), '#9aa3b5', c(-0.14, 0.045, 0.01));
  s.add(box(0.025 * scale, 0.02 * scale, 0.08 * scale), '#9aa3b5', c(-0.14, 0.045, 0.01));
}

/** Számítógépes egér kábellel. */
export function mouse(s: Sculptor, at: V3, scale = 1, cable = true) {
  const [x, y, z] = at;
  s.add(sphere(0.1 * scale, 14), '#e9ecf2', [x, y, z], { scale: [0.75, 0.45, 1.15] });
  s.add(box(0.008 * scale, 0.02 * scale, 0.08 * scale), '#8b93a3', [x, y + 0.04 * scale, z - 0.05 * scale]);
  s.add(sphere(0.018 * scale, 8), '#3fd2ff', [x, y + 0.04 * scale, z - 0.06 * scale]);
  if (cable) s.add(tube([[x, y, z - 0.11 * scale], [x + 0.05 * scale, y + 0.02, z - 0.25 * scale], [x - 0.04 * scale, y + 0.05, z - 0.4 * scale]], 0.012 * scale, 0.012 * scale, 6), INK);
}

/** Gmar: magas, kapucnis gamer, fejhallgatóval és kontrollerrel. */
export function gmar(): Model {
  const skin = '#e8b590', hair = '#3a2418', hoodie = '#2f3f5c';
  // Vékony alkat; a magasságot a figures.ts adja nagyobb méretezéssel
  const s = human({ skin, top: hoodie, pants: '#1c1f28', shoes: '#f1eff0', sleeve: 'long', bulk: 0.78, brow: hair, iris: '#4b6b3a' });
  s.part('body', [0, 0, 0]);
  // Kapucni hátul és zseb elöl, zsinórokkal
  s.add(sphere(0.2, 16), '#263450', [0, 1.5, -0.17], { scale: [1.2, 0.6, 0.8] });
  s.add(box(0.28, 0.14, 0.04), '#263450', [0, 1.0, 0.2], { rot: [-0.15, 0, 0] });
  for (const k of [-1, 1]) s.add(tube([[k * 0.07, 1.48, 0.13], [k * 0.08, 1.3, 0.25]], 0.012, 0.012, 6), '#e9e9ef');
  s.add(box(0.18, 0.08, 0.02), '#ff4fa8', [0, 1.28, 0.21], { rot: [-0.2, 0, 0] });
  s.part('head', [0, 0, 0]);
  s.add(sphere(0.29, 22), hair, [0, 1.93, -0.03], { scale: [0.97, 0.8, 0.97] });
  s.add(tube([[-0.2, 2.03, 0.17], [0, 2.08, 0.22], [0.2, 2.03, 0.17]], 0.06, 0.05, 8), hair);
  // Fejhallgató
  s.add(tube([[-0.3, 1.86, 0], [-0.25, 2.12, 0], [0, 2.22, 0], [0.25, 2.12, 0], [0.3, 1.86, 0]], 0.03, 0.03, 8), INK);
  for (const k of [-1, 1]) {
    s.add(cyl(0.1, 0.1, 0.08, 16), INK, [k * 0.3, 1.84, 0], { rot: [0, 0, Math.PI / 2] });
    s.add(cyl(0.065, 0.065, 0.085, 14), '#3fd2ff', [k * 0.305, 1.84, 0], { rot: [0, 0, Math.PI / 2] });
  }
  s.add(tube([[-0.31, 1.78, 0.05], [-0.2, 1.68, 0.2], [-0.08, 1.67, 0.26]], 0.012, 0.012, 6), INK).add(sphere(0.025, 8), INK, [-0.08, 1.67, 0.26]);
  mouth(s, -0.01);
  s.part('armR', [0, 0, 0]);
  const [x, y, z] = hand(1, 0.78);
  controller(s, [x - 0.08, y + 0.02, z + 0.08], 0.9);
  return s.finish();
}

/** Aqua: brokkolihaj, kockás ing, kezében egér, és víz kering körülötte. */
export function aqua(): Model {
  const skin = '#f2c3a2', hair = '#4a2c1c';
  const s = human({ skin, top: '#2fa3a8', pants: '#2a2f45', shoes: '#ffffff', sleeve: 'short', brow: hair, iris: '#2f7fd0' });
  s.part('body', [0, 0, 0]);
  s.add(box(0.12, 0.08, 0.02), '#ffffff', [0, 1.2, 0.25], { rot: [-0.1, 0, 0] });
  s.add(sphere(0.035, 8), '#3fd2ff', [0, 1.2, 0.265]);
  // Brokkolihaj: rövidre nyírt oldal, felül dús göndör kupac
  s.part('head', [0, 0, 0]);
  s.add(sphere(0.285, 22), hair, [0, 1.86, -0.04], { scale: [0.98, 0.85, 0.96] });
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, r = 0.06 + (i % 5) * 0.045;
    s.add(sphere(0.085 + (i % 3) * 0.015, 10), i % 4 ? hair : '#5d3a26', [Math.cos(a) * r, 2.08 + (i % 4) * 0.035 - r * 0.25, Math.sin(a) * r * 0.9 + 0.02]);
  }
  for (const x of [-0.17, -0.06, 0.06, 0.17]) s.add(sphere(0.075, 10), hair, [x, 2.0, 0.19]);
  mouth(s, 0.01);
  s.part('armR', [0, 0, 0]);
  const [x, y, z] = hand(1);
  mouse(s, [x, y + 0.02, z + 0.1], 1);
  // Körülötte keringő víz: hullámzó gyűrű, cseppek és buborékok (a figures.ts forgatja)
  s.part('prop', [0, 0, 0]);
  const ring = new THREE.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a) * 0.62, 0.55 + Math.sin(a * 3) * 0.12, Math.sin(a) * 0.62);
  }), true);
  for (const p of ring.getSpacedPoints(60)) s.add(sphere(0.045, 8), '#4fc3ff', [p.x, p.y, p.z]);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05;
    s.add(sphere(0.07, 10), i % 2 ? '#9fe6ff' : '#2a8fe0', [Math.cos(a) * 0.72, 1.0 + (i % 3) * 0.25, Math.sin(a) * 0.72], { scale: [0.8, 1.15, 0.8] });
  }
  return s.finish();
}

/** Apuci drága kabriója, sofőrrel; az orra a +z irányba néz. */
export function car(): Model {
  const s = new Sculptor().part('body', [0, 0, 0]);
  const paint = '#c8102e', dark = '#121218';
  s.add(box(1.0, 0.32, 2.1), paint, [0, 0.38, 0]);
  s.add(box(0.98, 0.1, 0.6), paint, [0, 0.55, 0.7], { rot: [0.08, 0, 0] });
  // Kabrió: szélvédő és bőrülések
  s.add(box(0.9, 0.3, 0.04), '#9fd8ff', [0, 0.7, 0.38], { rot: [-0.45, 0, 0] });
  for (const k of [-1, 1]) s.add(box(0.34, 0.4, 0.1), '#e8dcc0', [k * 0.2, 0.7, -0.25]);
  for (const k of [-1, 1]) {
    s.add(box(0.2, 0.08, 0.02), '#fff6c4', [k * 0.33, 0.45, 1.06]);
    s.add(box(0.2, 0.07, 0.02), '#ff3030', [k * 0.33, 0.45, -1.06]);
    for (const zz of [-0.65, 0.65]) {
      s.add(cyl(0.2, 0.2, 0.14, 18), dark, [k * 0.5, 0.2, zz], { rot: [0, 0, Math.PI / 2] });
      s.add(cyl(0.11, 0.11, 0.15, 12), SILVER, [k * 0.5, 0.2, zz], { rot: [0, 0, Math.PI / 2] });
    }
  }
  s.add(box(0.5, 0.12, 0.03), SILVER, [0, 0.32, 1.06]);
  s.add(sphere(0.06, 10), GOLD, [0, 0.58, 1.0]);
  // Apuci a volánnál: napszemüveg, ősz halánték
  s.add(sphere(0.17, 16), '#e9b996', [-0.2, 0.98, 0.05]);
  s.add(sphere(0.17, 16), '#8d8d96', [-0.2, 1.03, 0.0], { scale: [1.02, 0.7, 1.02] });
  s.add(box(0.24, 0.05, 0.03), dark, [-0.2, 1.0, 0.2]);
  s.add(torus(0.12, 0.02), dark, [-0.2, 0.82, 0.3], { rot: [0.9, 0, 0] });
  return s.finish();
}
