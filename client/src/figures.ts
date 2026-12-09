import * as THREE from 'three';
import { LEGEND_BUILDERS, LEGEND_COLORS } from './legends.ts';
import { UNITS } from '../../shared/game.ts';
import { buildModel, buildProp, hasModel, playModel, type Anim, type ClipName } from './models.ts';
import { aqua, aszabo, ball, borgi, bui, car, controller, csepszi, desh, gmar, hades, kartalib, kevin, key, szoboszlai, thommas } from './heroes.ts';
import { Sculptor, box, cyl, face, lathe, sphere, torus, tube, type Model, type PartName } from './sculpt.ts';
/** Desh kukája ennyivel áll előtte (a figura saját egységében). */
const BIN_Z = 0.75;
/** Gmar képességénél ennyi idő alatt ül le, utána kontrollerrel játszik. */
const SIT_MS = 500;
/** Gmar a harc elején ennyi idő alatt veszi elő a fegyverét. */
const DRAW_MS = 900;

// Figurák összerakása és mozgatása. Saját GLB modellnél a makeFigure adott ágát kell lecserélni.

/** Repülő tárgyak modelljei. */
function projectile(kind: string): Model {
  const s = new Sculptor().part('body', [0, 0, 0]);
  if (kind === 'shot-cap') {
    s.add(new THREE.SphereGeometry(0.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#d8344b').add(sphere(0.17, 12), '#a51f35', [0, 0.01, 0.2], { scale: [0.95, 0.12, 0.95] });
  } else if (kind === 'shot-cash') {
    s.add(box(0.34, 0.12, 0.18), '#4fb667').add(box(0.08, 0.13, 0.19), '#fff3c4');
  } else if (kind === 'shot-paper') {
    // Röpdolgozat: A4-es lap sorokkal és piros javítással
    s.add(box(0.42, 0.015, 0.6), '#fbfbf6');
    for (let i = 0; i < 5; i++) s.add(box(0.3, 0.02, 0.022), '#9aa3b5', [0, 0.01, -0.2 + i * 0.09]);
    s.add(box(0.1, 0.025, 0.1), '#d6262f', [0.12, 0.012, -0.23]);
  } else if (kind === 'shot-key') {
    key(s, [0, 0, 0], 1.6, [-Math.PI / 2, 0, 0], true); // laposan fekszik, így vízszintesen pörög
  } else ball(s, [0, 0, 0], kind === 'shot-bigball' ? 0.34 : 0.15);
  return s.finish();
}

const BUILDERS: Record<string, () => Model> = { soki, thommas, kartalib, csepszi, aszabo, szoboszlai, desh, kevin, borgi, bui, gmar, aqua, car, hades, creep, golem };

function soki(): Model {
  const s = new Sculptor();
  const skin = '#ffd2b5', pink = '#ff5fa8', light = '#ffa6d0', hair = '#6b2148', green = '#3fae5c', gold = '#ffd05a';
  for (const [name, k] of [['legL', -1], ['legR', 1]] as const) {
    s.part(name, [k * 0.13, 0.75, 0]);
    s.limb([k * 0.13, 0.75, 0], [k * 0.13, 0.4, 0], 0.09, 0.065, skin);
    s.limb([k * 0.13, 0.42, 0], [k * 0.13, 0.12, 0], 0.085, 0.07, '#d93a86');
    s.add(torus(0.085, 0.02), gold, [k * 0.13, 0.43, 0], { rot: [Math.PI / 2, 0, 0] });
    s.add(sphere(0.095, 12), '#d93a86', [k * 0.13, 0.07, 0.05], { scale: [0.9, 0.7, 1.45] });
  }
  s.part('body', [0, 0.8, 0]);
  s.add(lathe([[0.17, 1.04], [0.22, 0.95], [0.33, 0.78], [0.44, 0.6]]), pink);
  // Szirmokból álló szoknya két rétegben
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    s.add(sphere(0.2, 12), i % 2 ? pink : '#f04795', [Math.sin(a) * 0.33, 0.66, Math.cos(a) * 0.33], { rot: [0.4 * Math.cos(a), 0, -0.4 * Math.sin(a)], scale: [0.85, 1.2, 0.85] });
    const b = a + Math.PI / 9;
    s.add(sphere(0.15, 10), light, [Math.sin(b) * 0.24, 0.85, Math.cos(b) * 0.24], { scale: [0.85, 1, 0.85] });
  }
  s.add(lathe([[0.15, 1.0], [0.16, 1.1], [0.215, 1.24], [0.2, 1.36], [0.09, 1.44]]), pink, [0, 0, 0], { scale: [1, 1, 0.82] });
  s.add(torus(0.165, 0.03), green, [0, 1.03, 0], { rot: [Math.PI / 2, 0, 0] });
  s.add(sphere(0.055, 12), gold, [0, 1.04, 0.17]);
  s.add(sphere(0.19, 14), skin, [0, 1.37, 0], { scale: [1, 0.45, 0.75] });
  s.add(cyl(0.06, 0.07, 0.16), skin, [0, 1.46, 0]);
  s.add(torus(0.07, 0.016), green, [0, 1.45, 0], { rot: [Math.PI / 2, 0, 0] });
  for (const k of [-1, 1]) s.add(sphere(0.12, 10), green, [k * 0.23, 1.38, 0], { rot: [0, 0, k * -0.6], scale: [1.15, 0.35, 0.7] });

  s.part('head', [0, 1.5, 0]);
  s.add(sphere(0.3, 24), skin, [0, 1.78, 0], { scale: [0.95, 1, 0.92] });
  s.add(sphere(0.12, 14), skin, [0, 1.58, 0.1], { scale: [1.1, 0.75, 1] });
  face(s, 1.75, 0.258, '#c23fa0', hair, false);
  s.add(sphere(0.02, 8), '#f5b596', [0, 1.68, 0.29]);
  s.add(tube([[-0.045, 1.625, 0.255], [0, 1.608, 0.268], [0.045, 1.625, 0.255]], 0.013, 0.013, 6), '#c7295f');
  for (const k of [-1, 1]) s.add(sphere(0.04, 10), '#ffa0a4', [k * 0.185, 1.665, 0.21], { scale: [1, 0.55, 0.3] });
  // Haj: sapka, frufru, hosszú tincsek
  s.add(sphere(0.335, 24), hair, [0, 1.84, -0.065], { scale: [1.0, 1, 0.95] });
  for (const [x0, x1, y1] of [[0.02, -0.14, 1.9], [0.02, -0.25, 1.83], [0.04, 0.13, 1.92], [0.04, 0.25, 1.82]])
    s.add(tube([[x0, 2.13, 0.06], [(x0 + x1) / 2, 2.06, 0.26], [x1, y1, 0.27]], 0.1, 0.02), x1 < 0 ? hair : '#7c2a56');
  for (const k of [-1, 1]) {
    s.add(tube([[k * 0.27, 1.9, 0.08], [k * 0.34, 1.62, 0.12], [k * 0.27, 1.35, 0.14], [k * 0.32, 1.14, 0.17]], 0.075, 0.012), hair);
    s.add(tube([[k * 0.17, 1.9, -0.24], [k * 0.32, 1.5, -0.33], [k * 0.24, 1.1, -0.36], [k * 0.4, 0.78, -0.44]], 0.15, 0.015), '#7c2a56');
  }
  s.add(tube([[0, 1.9, -0.27], [0, 1.45, -0.39], [0.07, 1.05, -0.37], [-0.03, 0.66, -0.52]], 0.18, 0.015), hair);
  // Virágkorona, egy nagy és két kisebb virággal
  const flower = (x: number, y: number, z: number, r: number, color: string) => {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      s.add(sphere(r * 0.58, 10), color, [x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72, z], { scale: [1, 1, 0.45], rot: [0, 0, a] });
    }
    s.add(sphere(r * 0.42, 10), gold, [x, y, z + r * 0.2]);
  };
  for (const k of [-1, 1]) s.add(sphere(0.14, 10), green, [-0.24 + k * 0.15, 2.09 - k * 0.05, 0.1], { rot: [0, 0, k * 0.5 + 0.7], scale: [1.3, 0.5, 0.35] });
  flower(-0.24, 2.09, 0.17, 0.17, pink);
  flower(0.06, 2.18, 0.14, 0.1, light);
  flower(0.27, 2.06, 0.13, 0.08, '#fff0f7');

  for (const [name, k] of [['armL', -1], ['armR', 1]] as const) {
    s.part(name, [k * 0.23, 1.34, 0]);
    s.limb([k * 0.23, 1.34, 0], [k * 0.36, 1.1, 0.02], 0.068, 0.055, skin);
    s.limb([k * 0.36, 1.1, 0.02], [k * 0.39, 0.88, 0.14], 0.055, 0.045, skin);
    s.limb([k * 0.368, 1.04, 0.05], [k * 0.388, 0.9, 0.13], 0.066, 0.06, light);
    s.add(sphere(0.062, 12), skin, [k * 0.395, 0.84, 0.17]);
    if (k < 0) continue;
    // Szív alakú bűbájgömb a kezében
    for (const j of [-1, 1]) s.add(sphere(0.085, 14), '#ff2f8e', [0.395 + j * 0.052, 1.02, 0.25], { rot: [0, 0, j * -0.6], scale: [0.85, 1.15, 0.8] });
    s.add(new THREE.ConeGeometry(0.115, 0.15, 14), '#ff2f8e', [0.395, 0.925, 0.25], { rot: [Math.PI, 0, 0], scale: [1, 1, 0.62] });
    s.add(sphere(0.025, 8), '#ffffff', [0.35, 1.06, 0.31]);
  }
  return s.finish();
}

function creep(): Model {
  const s = new Sculptor();
  const fur = '#7d7096', belly = '#b9a9c4', skin = '#f09db0';
  s.part('body', [0, 0.3, 0]);
  s.add(sphere(0.4, 20), fur, [0, 0.42, -0.08], { scale: [0.88, 0.86, 1.2] });
  s.add(sphere(0.3, 16), belly, [0, 0.33, 0.06], { scale: [0.85, 0.8, 1.05] });
  s.add(tube([[0, 0.3, -0.5], [0.12, 0.2, -0.8], [-0.1, 0.35, -1.05], [0.06, 0.55, -1.2]], 0.06, 0.012), skin);
  for (let i = 0; i < 4; i++) s.add(new THREE.ConeGeometry(0.07, 0.2, 8), '#5b4e74', [0, 0.78 - i * 0.05, 0.1 - i * 0.18], { rot: [-0.6, 0, 0] });
  for (const k of [-1, 1]) for (const z of [0.2, -0.3]) s.add(sphere(0.1, 10), skin, [k * 0.24, 0.07, z], { scale: [0.9, 0.6, 1.4] });
  s.part('head', [0, 0.55, 0.3]);
  s.add(sphere(0.26, 18), fur, [0, 0.62, 0.42]);
  s.add(sphere(0.16, 14), belly, [0, 0.55, 0.62], { scale: [0.9, 0.75, 1.2] });
  s.add(sphere(0.055, 10), skin, [0, 0.59, 0.81]);
  for (const k of [-1, 1]) {
    s.add(sphere(0.16, 14), fur, [k * 0.22, 0.85, 0.34], { scale: [1, 1, 0.35] });
    s.add(sphere(0.11, 12), skin, [k * 0.22, 0.85, 0.375], { scale: [1, 1, 0.35] });
    s.add(sphere(0.055, 10), '#ffdf4d', [k * 0.11, 0.69, 0.63]);
    s.add(sphere(0.025, 8), '#2a0a12', [k * 0.11, 0.69, 0.68]);
    s.add(box(0.045, 0.1, 0.02), '#fffbe8', [k * 0.026, 0.44, 0.75]);
  }
  return s.finish();
}

function golem(): Model {
  const s = new Sculptor();
  const rock = '#8f86a8', darkRock = '#685f86', moss = '#5dab62', glow = '#ffc04a';
  const stone = (r: number) => new THREE.DodecahedronGeometry(r, 0);
  for (const [name, k] of [['legL', -1], ['legR', 1]] as const)
    s.part(name, [k * 0.28, 0.7, 0]).add(stone(0.27), darkRock, [k * 0.28, 0.52, 0]).add(stone(0.29), rock, [k * 0.3, 0.2, 0.05], { scale: [1, 0.75, 1.2] });
  s.part('body', [0, 0.8, 0]);
  s.add(stone(0.62), rock, [0, 1.2, 0], { scale: [1.1, 0.95, 0.8] }).add(stone(0.4), darkRock, [0, 0.8, 0]);
  s.add(sphere(0.15, 12), glow, [0, 1.2, 0.46], { scale: [1, 1.3, 0.5] });
  for (const k of [-1, 1]) s.add(sphere(0.3, 12), moss, [k * 0.5, 1.62, -0.05], { scale: [1.1, 0.4, 1] });
  s.part('head', [0, 1.6, 0.1]).add(stone(0.3), rock, [0, 1.86, 0.12]).add(box(0.46, 0.1, 0.14), darkRock, [0, 1.96, 0.35]);
  for (const k of [-1, 1]) s.add(sphere(0.055, 10), glow, [k * 0.12, 1.86, 0.38]);
  s.add(sphere(0.23, 12), moss, [0, 2.08, 0.06], { scale: [1.1, 0.4, 1] });
  for (const [name, k] of [['armL', -1], ['armR', 1]] as const)
    s.part(name, [k * 0.68, 1.45, 0]).add(stone(0.29), darkRock, [k * 0.76, 1.36, 0]).add(stone(0.22), rock, [k * 0.86, 0.98, 0.05]).add(stone(0.34), rock, [k * 0.88, 0.6, 0.12]);
  return s.finish();
}

const shades = new THREE.DataTexture(new Uint8Array([105, 165, 220, 255]), 4, 1, THREE.RedFormat);
shades.needsUpdate = true;
const skinMaterial = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: shades, side: THREE.DoubleSide });
const outlineMaterial = new THREE.MeshBasicMaterial({ color: '#1c0d26', side: THREE.BackSide });
outlineMaterial.onBeforeCompile = (shader) => {
  shader.vertexShader = `attribute float edge;\n${shader.vertexShader}`
    .replace('#include <begin_vertex>', 'vec3 transformed = position + normalize(normal) * (edge * 0.026 - 0.012);');
};
skinMaterial.userData.shared = outlineMaterial.userData.shared = true;

const models = new Map<string, Model>();
function modelOf(kind: string) {
  let m = models.get(kind);
  if (!m) {
    // legend:<fajta>:<játékos sorszáma> – a szín a játékosé; a régi runnerN a róka
    const [, legend, n] = kind.startsWith('legend:') ? kind.split(':') : kind.startsWith('runner') ? ['', 'roka', kind.slice(6)] : [];
    m = legend ? (LEGEND_BUILDERS[legend] ?? LEGEND_BUILDERS.roka)(LEGEND_COLORS[Number(n) % LEGEND_COLORS.length])
      : kind.startsWith('shot-') ? projectile(kind) : (BUILDERS[kind] ?? creep)();
    models.set(kind, m);
  }
  return m;
}

export function makeFigure(kind: string, star = 1) {
  const g = new THREE.Group();
  const rig: Partial<Record<PartName, THREE.Group>> = {};
  // Saját 3D modell, ha van; animáció nélkül az egész modell a „test”, így lélegzik és előredől
  const custom = buildModel(kind);
  // Hádész (Shiba Inu) mozdulatlan modell: a test egészét mozgatjuk kódból
  const dog = !custom && kind === 'hades' ? buildProp('hades') : null;
  if (custom) {
    g.add(custom.root);
    rig.body = custom.root;
    // Desh a zöld kukát tolja maga előtt
    const bin = kind === 'desh' ? buildProp('kuka') : null;
    if (bin) {
      bin.position.z = BIN_Z;
      bin.name = 'kuka';
      g.add(bin);
    }
    // Gmar kontrollere: csak a képesség alatt látszik, a két keze között
    if (kind === 'gmar' && custom.anim?.actions.game) {
      const s = new Sculptor().part('body', [0, 0, 0]);
      controller(s, [0, 0, 0], 0.55);
      const pad = new THREE.Mesh(s.finish().get('body')!.geo, skinMaterial);
      pad.name = 'pad';
      pad.visible = false;
      g.add(pad);
    }
  } else if (dog) {
    const body = new THREE.Group();
    body.add(dog);
    g.add(body);
    rig.body = body;
  } else for (const [name, { pivot, geo }] of modelOf(kind)) {
    const joint = new THREE.Group();
    joint.position.set(...pivot);
    const mesh = new THREE.Mesh(geo, skinMaterial);
    mesh.castShadow = true;
    joint.add(mesh, new THREE.Mesh(geo, outlineMaterial));
    g.add(joint);
    rig[name] = joint;
  }
  if (star > 1) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.035, 8, 36), new THREE.MeshBasicMaterial({ color: star === 3 ? '#ffd24a' : '#cfe0ee' }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.04;
    ring.name = 'starRing';
    g.add(ring);
  }
  g.userData = { rig, kind, phase: g.id * 1.3, anim: custom?.anim ?? null };
  // Gmar magasabb a többieknél
  g.scale.setScalar([1, 0.9, 1.05, 1.25][star] * (kind === 'gmar' && !hasModel(kind) ? 1.3 : 1));
  return g;
}

export type Pose = { moving: boolean; /** 0–1 között, különben nincs */ attack: number; cast: number; stunned: boolean; dancing?: boolean; resting?: boolean; spinning?: boolean; dying?: boolean; /** Gmar képessége óta eltelt idő (ms), amíg tart. */ gaming?: number; /** Harcban az indulása óta eltelt idő (ms); harcon kívül nincs. */ armed?: number; /** A halál hányadánál tart (0–1); a modell halálanimációja ehhez igazodik. */ dyingP?: number };

/** Állás, séta, támadás, képesség és kábultság a testrészek forgatásával. */
export function animateFigure(g: THREE.Group, ms: number, { moving, attack, cast, stunned, dancing, resting, spinning, dying, dyingP, gaming, armed }: Pose) {
  const { rig, kind, phase, anim } = g.userData as { rig: Partial<Record<PartName, THREE.Group>>; kind: string; phase: number; anim: Anim | null };
  // Animált modell: a saját animációi közül választunk
  if (anim) {
    // Távolsági hős (pl. varázsló) sima támadása is varázslás, nem ütés
    const ranged = (UNITS[kind]?.range ?? 1) > 1;
    const sitting = gaming !== undefined && !!anim.actions.game && !dying && !stunned;
    // Gmar harcon kívül telefonál, a harc elején előveszi a fegyverét
    const phone = kind === 'gmar' && !!anim.actions.dance;
    let want: ClipName = sitting ? (gaming! < SIT_MS && anim.actions.sit ? 'sit' : 'game') : dying ? 'death' : dancing ? 'dance' : stunned ? 'stun' : cast > 0 && cast < 1 ? (anim.actions.spell ? 'spell' : 'cast') : attack > 0 && attack < 1 ? (ranged ? 'cast' : 'attack') : moving ? 'run' : 'idle';
    // A halálklip végén hosszan fekszik: a mozdulat 85%-át sűrítjük a halál idejébe
    // A képesség (spell) mozdulata a varázslás rövid idejébe sűrítve, szinte azonnal lefut
    const drawing = phone && armed !== undefined && armed < DRAW_MS && (want === 'idle' || want === 'run');
    if (phone && armed === undefined && (want === 'idle' || want === 'run')) want = 'dance';
    if (drawing) want = 'cast';
    const progress = want === 'idle' && anim.spans.idle ? 0 : drawing ? armed! / DRAW_MS : want === 'sit' ? gaming! / SIT_MS : want === 'spell' ? cast : want === 'death' && dyingP !== undefined ? Math.min(1, dyingP) * 0.85
      : want === 'attack' || (want === 'cast' && !(cast > 0 && cast < 1)) ? attack : undefined;
    playModel(anim, ms, want, progress);
    const pad = g.getObjectByName('pad');
    if (pad) {
      pad.visible = want === 'game';
      if (pad.visible) holdBetweenHands(g, pad);
    }
    // Desh halálakor a kuka is ráborul: előrebillen felé, és utánacsúszik
    const bin = g.getObjectByName('kuka');
    if (bin) {
      const fall = dying ? Math.min(1, (dyingP ?? 1) * 1.6) : 0;
      const ease = fall * fall * (3 - 2 * fall);
      bin.rotation.x = -ease * Math.PI / 2;
      bin.position.z = BIN_Z - ease * 0.55;
    }
    return;
  }
  const t = ms / 1000 + phase;
  const swing = moving && !stunned ? Math.sin(t * 13) : 0;
  const breath = stunned ? 0 : Math.sin(t * 2.4);
  const hit = attack > 0 && attack < 1 ? Math.sin(attack * Math.PI) : 0;
  const spell = cast > 0 && cast < 1 ? Math.sin(cast * Math.PI) : 0;
  const { body, head, armL, armR, legL, legR, prop } = rig;
  legL?.rotation.set(swing * 0.7, 0, 0);
  legR?.rotation.set(-swing * 0.7, 0, 0);
  if (body) {
    body.scale.set(1 + breath * 0.008, 1 + breath * 0.014, 1 + breath * 0.008);
    body.rotation.set(hit * 0.16 + (moving ? 0.08 : 0), kind === 'soki' ? 0 : hit * -0.35, 0);
  }
  head?.rotation.set(stunned ? 0.35 : hit * 0.12 - spell * 0.25, stunned ? 0 : Math.sin(t * 0.7) * 0.12, stunned ? Math.sin(t * 5) * 0.25 : breath * 0.02);
  armL?.rotation.set(stunned ? 0 : swing * -0.6 - spell * (kind === 'soki' ? 1.9 : 0.3), 0, -0.04 - breath * 0.03);
  // Sóki előrenyújtja a szívét, Thommas és a gólem üt; képességnél magasba lendül a kar.
  armR?.rotation.set(stunned ? 0 : swing * 0.6 - hit * 1.7 - spell * 2.3, hit * -0.25, 0.04 + breath * 0.03);
  if (kind === 'desh' && armL && armR) {
    // Két kézzel tolja a kukát
    armL.rotation.set(-0.45 + swing * 0.04, 0.2, 0);
    armR.rotation.set(-0.45 - swing * 0.04, -0.2, 0);
    prop?.rotation.set(0, 0, swing * 0.03);
  }
  // Aqua körül kering a víz
  if (kind === 'aqua' && prop) prop.rotation.set(0, t * 1.6, 0);
  if (kind === 'szoboszlai' && !stunned) {
    legR?.rotation.set(-swing * 0.7 - (hit + spell) * 1.3, 0, 0);
    armR?.rotation.set(swing * 0.6 + hit * 0.7, 0, 0.1 + hit * 0.5);
    armL?.rotation.set(swing * -0.6 - hit * 0.7, 0, -0.1 - hit * 0.5);
    if (prop) prop.visible = !hit && !spell;
  }
  if (kind === 'hades' && body && !rig.head) {
    // A kutya futáskor szökdécsel, támadáskor előreugrik és harap
    const hop = moving && !stunned ? Math.abs(Math.sin(t * 9)) : 0;
    body.position.set(0, hop * 0.18 + hit * 0.12, hit * 0.35);
    body.rotation.set(hop * 0.12 - hit * 0.2 + (stunned ? 0 : 0), stunned ? Math.sin(t * 5) * 0.2 : 0, stunned ? 0.15 : 0);
    if (dancing) body.rotation.set(-0.25 * Math.abs(Math.sin(t * 11)), Math.sin(t * 11) * 0.5, 0);
  }
  if (dancing) {
    const beat = Math.sin(t * 11);
    body?.rotation.set(0, beat * 0.45, beat * 0.12);
    head?.rotation.set(-0.15, beat * -0.3, beat * 0.15);
    armL?.rotation.set(-1.75, 0.35, -0.1);
    armR?.rotation.set(-2.5 + beat * 0.6, 0, 0.35);
    legL?.rotation.set(Math.max(0, beat) * -0.8, 0, 0);
    legR?.rotation.set(Math.max(0, -beat) * -0.8, 0, 0);
  }
  if (spinning) {
    // Kinyújtott karral pörgeti a kulcsot; az egész alakot az Arena forgatja.
    armR?.rotation.set(-1.4, 0, 1.2);
    armL?.rotation.set(-0.4, 0, -0.9);
  }
  if (kind === 'bui' && spell && !stunned) {
    // Képességnél kitárt karral befeszít, mint a lobbyképen
    armL?.rotation.set(-0.3, 0, -1.6 * spell);
    armR?.rotation.set(-0.3, 0, 1.6 * spell);
  }
  if (resting) {
    legL?.rotation.set(-0.25, 0, -0.1);
    legR?.rotation.set(0.15, 0, 0.1);
    armL?.rotation.set(-1.1, 0.5, 0);
    armR?.rotation.set(-1.1, -0.5, 0);
    head?.rotation.set(-0.3 + breath * 0.05, 0, 0);
  }
}

export function dispose(root: THREE.Object3D) {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Sprite)) return;
    if (!o.geometry.userData.shared) o.geometry.dispose();
    const m = o.material as THREE.MeshBasicMaterial;
    if (m.userData.shared) return;
    m.map?.dispose();
    m.dispose();
  });
}

/** Animált modell jobb kezének helye a világban (a lövedékek innen indulnak); csontváz nélkül null. */
/** A tárgyat a modell két keze közé teszi, a két kezet összekötő iránnyal párhuzamosan. */
function holdBetweenHands(g: THREE.Group, obj: THREE.Object3D) {
  let hands = g.userData.hands as [THREE.Object3D, THREE.Object3D] | undefined;
  if (!hands) {
    let l: THREE.Object3D | undefined, r: THREE.Object3D | undefined;
    g.traverse((o) => { if (/LeftHand$/i.test(o.name)) l = o; if (/RightHand$/i.test(o.name)) r = o; });
    if (!l || !r) return;
    hands = [l, r];
    g.userData.hands = hands;
  }
  g.updateMatrixWorld(true);
  const a = g.worldToLocal(hands[0].getWorldPosition(new THREE.Vector3()));
  const b = g.worldToLocal(hands[1].getWorldPosition(new THREE.Vector3()));
  obj.position.copy(a).add(b).multiplyScalar(0.5);
  const side = b.sub(a).setY(0).normalize();
  obj.rotation.set(0, Math.atan2(side.z, -side.x), 0);
}

export function handPosition(g: THREE.Object3D): THREE.Vector3 | null {
  let hand = g.userData.hand as THREE.Object3D | null | undefined;
  if (hand === undefined) {
    hand = null;
    g.traverse((o) => { if (!hand && /RightHand$/i.test(o.name)) hand = o; });
    g.userData.hand = hand;
  }
  if (!hand) return null;
  g.updateMatrixWorld(true);
  return hand.getWorldPosition(new THREE.Vector3());
}
