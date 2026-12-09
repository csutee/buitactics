import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

// Saját 3D modellek: a client/src/models/<hős azonosítója>.glb fájlok. Elég bemásolni a fájlt, a build
// magától felveszi. Ahol nincs modell, a kódból épített figura marad (figures.ts).
// Ha a modellben vannak animációk, a nevük alapján használjuk őket (idle, run, attack, cast, stun, death, dance);
// ha nincsenek, a modell egészét mozgatjuk (lélegzés, előredőlés ütéskor).

const files = import.meta.glob('./models/*.glb', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
// Tárgyak (pl. Desh kukája): client/src/props/<név>.glb, mozdulatlanok, a figurához csatoljuk őket
const propFiles = import.meta.glob('./props/*.glb', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
/** Tárgyak magassága (a hősök 2.05 magasak) és forgatása, hogy a fogantyú a hős felé nézzen. */
/** outline: false, ha a sűrű, apró részletes hálón (pl. szőr) a körvonal foltokban átütne.
 *  double: a háló egy része fordított irányú (generált modell), ezért mindkét oldalát rajzoljuk, különben lyukas. */
const PROPS: Record<string, { height: number; turn: number; outline?: boolean; double?: boolean }> = {
  kuka: { height: 1.15, turn: -Math.PI / 2 },
  hades: { height: 1.1, turn: 0.67, outline: false },
};
const props = new Map<string, THREE.Object3D>();

async function loadProp(name: string, url: string) {
  const scene = (await new GLTFLoader().loadAsync(url)).scene;
  toon(scene, PROPS[name]?.outline === false);
  if (PROPS[name]?.double) scene.traverse((o) => { if (o instanceof THREE.Mesh) (o.material as THREE.Material).side = THREE.DoubleSide; });
  const box = new THREE.Box3().setFromObject(scene);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  scene.position.set(-center.x, -box.min.y, -center.z);
  const holder = new THREE.Group();
  holder.add(scene);
  holder.scale.setScalar((PROPS[name]?.height ?? 1) / Math.max(0.001, size.y));
  holder.rotation.y = PROPS[name]?.turn ?? 0;
  props.set(name, holder);
}

/** A tárgy egy példánya (a háló és az anyag közös), vagy null, ha nincs ilyen fájl. */
export function buildProp(name: string): THREE.Object3D | null {
  return props.get(name)?.clone(true) ?? null;
}

/** Ilyen magasra méretezzük a modelleket, hogy illeszkedjenek a táblához és a többi figurához. */
const HEIGHT = 2.05;
/** Modellenkénti forgatás (radián), ha a generált modell nem szemből néz. */
const TURN: Record<string, number> = {};
/** Modellenkénti méretszorzó: a magasságot az álló pózból mérjük, ami egy guggolós állásnál (Bui: Ninja Idle) túl kicsinek tűnik. */
const SCALE: Record<string, number> = { bui: 0.85 };
/** Modellenként egy klipből csak ez a szakasz játszódik a támadás idejében: [kezdet, vég, becsapódás hányada].
 *  Pl. a Mixamo "Punching Bag" sokáig készülődik és sokszor üt; Borginál egy jobb-bal kombó kell belőle. */
const SPAN: Record<string, Partial<Record<string, [number, number, number]>>> = {
  borgi: { attack: [1.0, 2.35, 0.33] },
  // Gmar a Sitting klipből csak a leülést játssza le (az elején és a végén mozdulatlan)
  gmar: { sit: [1.55, 2.75, 0] },
  // Aquának nincs saját álló animációja: a dobás első pillanata a mozdulatlan álló póz
  aqua: { idle: [0, 0.001, 0] },
};
/** A klip lejátszott szakaszának hossza (mp) és a becsapódás hányada, ha a modellnél meg van adva. */
export function spanOf(kind: string, clip: string) {
  const s = SPAN[kind]?.[clip];
  return s ? { seconds: s[1] - s[0], hit: s[2] } : null;
}

type Source = { scene: THREE.Object3D; clips: THREE.AnimationClip[]; skinned: boolean };
const sources = new Map<string, Source>();

const shades = new THREE.DataTexture(new Uint8Array([120, 175, 225, 255]), 4, 1, THREE.RedFormat);
shades.needsUpdate = true;
const outline = new THREE.MeshBasicMaterial({ color: '#1c0d26', side: THREE.BackSide });
outline.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normalize(normal) * 0.006;');
};
outline.userData.shared = true;

/** A modell anyagai a többi figurával egyező, rajzolt hatású árnyékolást kapnak. */
function toon(scene: THREE.Object3D, skinned: boolean) {
  const outlines: [THREE.Mesh, THREE.Mesh][] = [];
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const geo = o.geometry as THREE.BufferGeometry;
    if (!geo.attributes.normal) geo.computeVertexNormals();
    geo.userData.shared = true;
    const old = o.material as THREE.MeshStandardMaterial;
    const mat = new THREE.MeshToonMaterial({ map: old.map ?? null, color: old.map ? '#ffffff' : old.color, gradientMap: shades });
    if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
    mat.userData.shared = true;
    o.material = mat;
    o.castShadow = true;
    // Körvonal csak csontváz nélküli modellnél: a mozgó csontos hálóhoz külön kellene kötni
    if (!skinned) outlines.push([o, new THREE.Mesh(geo, outline)]);
  });
  for (const [mesh, line] of outlines) mesh.add(line);
}

const CLIPS = { idle: /idle|stand/i, run: /run|walk/i, attack: /attack|punch|slash|hit/i, cast: /cast|throw/i, spell: /spell|heal/i, stun: /stun|dizzy/i, death: /death|dying|die/i, dance: /dance/i, sit: /^sit/i, game: /gaming|game/i };

async function load(kind: string, url: string) {
  const gltf = await new GLTFLoader().loadAsync(url);
  const scene = gltf.scene;
  let skinned = false;
  scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned = true; });
  toon(scene, skinned);
  // Méretezés: a talp a földön, középre igazítva, egységes magasságra.
  // Animált modellnél az állóanimáció pózából mérünk: a Mixamo a csípőt a saját nullpontjához képest
  // emeli, így az alapháló szerinti talppont a levegőben lenne.
  const idle = gltf.animations.find((c) => CLIPS.idle.test(c.name)) ?? gltf.animations[0];
  let posed: THREE.AnimationMixer | null = null;
  if (skinned && idle) {
    posed = new THREE.AnimationMixer(scene);
    posed.clipAction(idle).play();
    posed.update(0);
  }
  scene.updateMatrixWorld(true);
  // Pontos mérés: csúcsonként, a csontok aktuális állásával és a teljes transzformációval
  const box = new THREE.Box3().setFromObject(scene, true);
  posed?.stopAllAction();
  const size = box.getSize(new THREE.Vector3());
  const k = (HEIGHT / Math.max(0.001, size.y)) * (SCALE[kind] ?? 1);
  const root = new THREE.Group();
  const center = box.getCenter(new THREE.Vector3());
  scene.position.set(-center.x, -box.min.y, -center.z);
  const holder = new THREE.Group();
  holder.add(scene);
  holder.scale.setScalar(k);
  holder.rotation.y = TURN[kind] ?? 0;
  root.add(holder);
  // Helyben futás: a csípőcsont vízszintes elmozdulását kivesszük, a helyváltoztatást a játék intézi.
  // A függőleges tengelyt az álló animációból mérjük (futásnál az előrehaladás nagyobb lehet a csípőmagasságnál).
  const hipsTrack = idle?.tracks.find((t) => /hips/i.test(t.name) && t.name.endsWith('.position'));
  const sums = [0, 1, 2].map((a) => { let s = 0; const v = hipsTrack?.values ?? []; for (let i = a; i < v.length; i += 3) s += Math.abs(v[i]); return s; });
  const upAxis = sums.indexOf(Math.max(...sums));
  for (const clip of gltf.animations) for (const track of clip.tracks) {
    if (!/hips/i.test(track.name) || !track.name.endsWith('.position')) continue;
    // A csontváz saját tengelyei modellenként mások (a Mixamo csípője Z-felfelé áll): a függőleges az a
    // tengely, amelyiken a csípő átlagosan a legmesszebb van a nullától (a csípőmagasság). A másik kettőt
    // az első kulcskocka értékén rögzítjük, a fel-le ringás megmarad.
    const v = track.values;
    const up = upAxis;
    for (let i = 3; i < v.length; i += 3) for (let a = 0; a < 3; a++) if (a !== up) v[i + a] = v[a];
  }
  sources.set(kind, { scene: root, clips: gltf.animations, skinned });
}

let ready = false;
export const modelsReady: Promise<void> = Promise.allSettled(
  [
    ...Object.entries(files).map(([path, url]) => load(path.split('/').pop()!.replace(/\.glb$/, ''), url)),
    ...Object.entries(propFiles).map(([path, url]) => loadProp(path.split('/').pop()!.replace(/\.glb$/, ''), url)),
  ],
).then((results) => {
  for (const r of results) if (r.status === 'rejected') console.warn('Nem sikerült betölteni egy modellt:', r.reason);
  ready = true;
  dispatchEvent(new Event('models-ready'));
});

export const modelsLoaded = () => ready;
/** Van-e a hősnek saját halálanimációja (akkor nem dől el kódból). */
export const hasDeath = (kind: string) => sources.get(kind)?.clips.some((c) => CLIPS.death.test(c.name)) ?? false;
/** Van-e saját modell ehhez a hőshöz. */
export const hasModel = (kind: string) => sources.has(kind);

export type ClipName = keyof typeof CLIPS;
export type Anim = { mixer: THREE.AnimationMixer; actions: Partial<Record<ClipName, THREE.AnimationAction>>; current: ClipName | null; last: number; spans: Partial<Record<string, [number, number, number]>> };

/** A modell egy példánya, vagy null, ha ehhez a hőshöz nincs (még) modell. */
export function buildModel(kind: string): { root: THREE.Group; anim: Anim | null } | null {
  const src = sources.get(kind);
  if (!src) return null;
  const root = (src.skinned ? cloneSkinned(src.scene) : src.scene.clone(true)) as THREE.Group;
  if (!src.clips.length) return { root, anim: null };
  const mixer = new THREE.AnimationMixer(root);
  const actions: Anim['actions'] = {};
  for (const [name, re] of Object.entries(CLIPS) as [ClipName, RegExp][]) {
    const clip = src.clips.find((c) => re.test(c.name));
    if (!clip) continue;
    const action = mixer.clipAction(clip);
    if (name === 'death') { action.setLoop(THREE.LoopOnce, 1); action.clampWhenFinished = true; }
    actions[name] = action;
  }
  return { root, anim: { mixer, actions, current: null, last: 0, spans: SPAN[kind] ?? {} } };
}

/** Animált modellnél a játék állapotából választott animáció, lágy átmenettel. */
/** progress (0–1) megadásakor a klip nem a saját tempójában fut, hanem ehhez igazodik: így egy támadás teljes mozdulata belefér a támadás idejébe. */
export function playModel(anim: Anim, ms: number, want: ClipName, progress?: number) {
  const dt = anim.last ? Math.min(0.1, (ms - anim.last) / 1000) : 0;
  anim.last = ms;
  const name = anim.actions[want] ? want : anim.actions.idle ? 'idle' : (Object.keys(anim.actions)[0] as ClipName | undefined);
  if (name && name !== anim.current) {
    const next = anim.actions[name]!;
    next.reset().fadeIn(0.15).play();
    if (anim.current) anim.actions[anim.current]?.fadeOut(0.15);
    anim.current = name;
  }
  const act = name ? anim.actions[name] : undefined;
  if (act) {
    act.timeScale = progress === undefined ? 1 : 0;
    if (progress !== undefined) {
      const [a, b] = anim.spans[name!] ?? [0, act.getClip().duration];
      act.time = a + Math.min(0.999, Math.max(0, progress)) * (b - a);
    }
  }
  anim.mixer.update(dt);
}
