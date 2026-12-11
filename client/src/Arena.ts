import * as THREE from 'three';
import {
  AUGMENTS, BENCH, HEX, ITEMS, LOOT, SKILL, STAR_HP, UNITS, WALK_MS, cellXZ, interest,
  type Battle, type Orb, type BattleEvent, type CarouselView, type GameView, type PlayerView, type Unit,
} from '../../shared/game.ts';
import { animateFigure, dispose, handPosition, makeFigure } from './figures.ts';
import { THEMES, buildScenery } from './scenery.ts';
import { hasDeath, hasModel, spanOf } from './models.ts';
import type { ArenaId } from '../../shared/cosmetics.ts';

const SIZE = HEX;
type Handlers = {
  move: (uid: number, slot: number) => void;
  sell: (uid: number) => void;
  walk: (x: number, z: number) => void;
  inspect: (unit: Unit | null) => void;
  dragging: (unit: Unit | null) => void;
  /** Hová repüljön a felvett tárgy (képernyőpont), ha van tárgypad. */
  lootTarget?: () => { x: number; y: number } | null;
};
type Entity = {
  key: string; look: string; group: THREE.Group; tag: HTMLDivElement; unit: Unit | null;
  from: THREE.Vector3; to: THREE.Vector3; moveAt: number; moveMs: number;
  /** Elengedés utáni csúszás: nincs járásanimáció és fordulás. */
  slide?: boolean;
  /** A csúszás végén a földet érés pillanata (összenyomódáshoz) és az alap méret. */
  landAt?: number; baseScale?: number;
  hitAt: number; lastHit?: number; swing: number; cheerAt?: number; portalScale?: number; castAt: number; status: string; statusUntil: number; ability: string; abilityUntil: number; lunge: THREE.Vector3 | null; stunUntil: number; dyingAt: number; lag: number; dropAt: number;
  hp: number; maxHp: number; mana: number; maxMana: number; enemy: boolean;
};
type Item = {
  key: string; def: string; star: number; items: string[]; pos: THREE.Vector3; unit: Unit | null; enemy: boolean;
  hp: number; maxHp: number; mana: number; maxMana: number; label?: string; level?: number; life?: number;
};
type Spin = { mesh: THREE.Object3D; owner: Entity; at: number; ms: number };
type Mark = { mesh: THREE.Object3D; owner: Entity; at: number; until: number };
type Wave = { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; from: THREE.Vector3; dir: THREE.Vector3; at: number; ms: number; length: number };
type Car = { mesh: THREE.Object3D; points: THREE.Vector3[]; at: number; step: number };
type Shot = { mesh: THREE.Object3D; from: Entity; to: Entity; at: number; ms: number; start?: THREE.Vector3 };
/** Zsákmányorb a táblán; picked: a felvétel effektjei már elindultak. */
type OrbMesh = { orb: Orb; mesh: THREE.Group; spin: THREE.Object3D; picked: boolean };
/** Rajzolt textúrák és a rájuk épülő sprite-anyagok, egyszer elkészítve; a dispose nem bántja őket. */
const SPRITE_DRAW: Record<string, (c: CanvasRenderingContext2D, n: number) => void> = {
  glow: (c, n) => {
    const g = c.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    g.addColorStop(0, '#ffffffee');
    g.addColorStop(0.3, '#ffffff66');
    g.addColorStop(1, '#ffffff00');
    c.fillStyle = g;
    c.fillRect(0, 0, n, n);
  },
  star: (c, n) => {
    // Négyágú csillám: két keskeny, elhalványuló sugár és egy fényes közép
    c.translate(n / 2, n / 2);
    for (const r of [0, Math.PI / 2]) {
      c.save();
      c.rotate(r);
      const g = c.createLinearGradient(-n / 2, 0, n / 2, 0);
      g.addColorStop(0, '#fff0');
      g.addColorStop(0.5, '#fff');
      g.addColorStop(1, '#fff0');
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(0, 0, n / 2, n / 22, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    const g = c.createRadialGradient(0, 0, 0, 0, 0, n / 6);
    g.addColorStop(0, '#fff');
    g.addColorStop(1, '#fff0');
    c.fillStyle = g;
    c.fillRect(-n / 2, -n / 2, n, n);
  },
  question: (c, n) => {
    c.font = `900 ${n * 0.8}px Inter, Arial, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    // Csak fehér, enyhe árnyékkal, hogy a kék gömbön is olvasható legyen.
    c.shadowColor = '#0006';
    c.shadowBlur = n * 0.06;
    c.fillStyle = '#ffffff';
    c.fillText('?', n / 2, n * 0.54);
  },
};
const spriteMaterials = new Map<string, THREE.SpriteMaterial>();
function sprite(kind: string, color: string, scale: number) {
  const key = `${kind}/${color}`;
  let material = spriteMaterials.get(key);
  if (!material) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    SPRITE_DRAW[kind](canvas.getContext('2d')!, 128);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    material = new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, blending: kind === 'question' ? THREE.NormalBlending : THREE.AdditiveBlending });
    material.userData.shared = true;
    spriteMaterials.set(key, material);
  }
  const s = new THREE.Sprite(material);
  s.geometry.userData.shared = true;
  s.scale.setScalar(scale);
  return s;
}
/** Az orb lebegési magassága, és a felvétel animációjának hossza. */
const ORB_Y = 0.55;
const COIN_PICK_MS = 700;
const ORB_BLUE = '#3aa8ff';
const ITEM_PICK_MS = 220;

const cellPos = (cell: number) => {
  const [x, z] = cellXZ(cell);
  return new THREE.Vector3(x, 0, z);
};
/** A vendég kispadja a tábla túloldalán, tükrözve. */
const benchPos = (slot: number, top: boolean) => new THREE.Vector3((top ? -1 : 1) * (slot - 4) * 1.25, 0, top ? -6 : 6);
/** Ha a nézett játékos vendégként harcol, a kispadja felül van; ezt a húzás és a jelölők is követik. */
const side = { top: false };
/** Álló egység iránya: a sajátjaink a kamerától el (felfelé), az ellenfél felénk (lefelé) néz; vendégként a kamera a túloldalon áll. */
const restFacing = (enemy: boolean) => (enemy === side.top ? Math.PI : 0);
const slotPos = (slot: number) => (slot < BENCH ? benchPos(slot, side.top) : cellPos(slot - BENCH + 28));
/** Az életerőcsík beosztása: ennyi életerőnként egy vonás. */
const HP_TICK = 300;
/** Lerakás: csúszás a hexára, földet érés rugózása, és a gyűrű szétfutása (ms). */
const DROP_MS = 70;
const LAND_MS = 180;
const PULSE_MS = 420;
// Tempó, a TFT-hez igazítva: lassabb, súlyosabb ütések, látható repülés, és csak becsapódáskor fogy az életerő.
const SWING_MS = 560;
/** A kabala ugrásának hossza egység felvételekor/lerakásakor. */
const CHEER_MS = 650;
/** Portál a táblák között: ennyi ideig szívja be az egységeket, majd ennyi ideig dobja ki őket a másik táblán. */
const PORTAL_IN = 650;
const PORTAL_OUT = 750;
const IMPACT = 0.45; // az ütés hányadánál csapódik be
/** Saját modellű távolsági hős: a dobás/varázslás mozdulata hosszabb, a támadási időköz nagyobb részét kitölti. */
function swingMs(def: string) {
  const u = UNITS[def];
  return u && u.range > 1 && hasModel(def) ? Math.min(1200, Math.max(SWING_MS, 800 / u.speed)) : SWING_MS;
}
/** A lövedék a mozdulat ennyiedénél indul (saját modellnél a dobás elengedése). */
const release = (def: string) => (swingMs(def) > SWING_MS ? 0.45 : 0.3);
const SHOT_MS = 380;
const DEATH_DELAY = 250;
const FALL_MS = 700;
const DEATH_ANIM_MS = 1500;
/** Tervezéskor a teljes életerő: alapérték csillag szerint, plusz a tárgyakból. A jellegek csak harcban számítanak. */
function fullHp(u: Unit) {
  const add = (k: 'hp' | 'hpPct') => u.items.reduce((n, it) => n + (ITEMS[it]?.[k] ?? 0), 0);
  const hp = Math.round((UNITS[u.def].hp * STAR_HP[u.star] + add('hp')) * (1 + add('hpPct')));
  return { hp, maxHp: hp };
}
/** A csík előtti csillagjel, mint a TFT-ben: 1 csillag bézs nyílhegy, 2 csillag ezüst, 3 csillag arany rombusz. */
export function starBadge(star: number) {
  if (star <= 1) return '<svg class="rank s1" viewBox="0 0 10 10" aria-label="1 csillag"><polygon points="9.5,1 4.5,1 0.5,5 4.5,9 9.5,9 6.5,5"/></svg>';
  return `<svg class="rank s${star}" viewBox="0 0 14 14" aria-label="${star} csillag"><polygon points="7,0.6 13.4,7 7,13.4 0.6,7"/><polygon class="hole" points="7,4 10,7 7,10 4,7"/><rect class="nub" x="10.6" y="3.2" width="1.6" height="1.6"/><rect class="nub" x="10.6" y="9.2" width="1.6" height="1.6"/></svg>`;
}
/** Aranyérme ikon (a 🪙 emoji Windows 10-en üres négyzet). */
const COIN_HTML = '<i class="coin-icon"></i>';
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const itemTiles = (items: string[]) => items.map((it) => `<span class="tile t-${it}">${ITEMS[it].icon}</span>`).join('');

export class Arena {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(40, 1, 0.1, 90);
  private entities = new Map<string, Entity>();
  private shots: Shot[] = [];
  private spins: Spin[] = [];
  private cars: Car[] = [];
  private marks: Mark[] = [];
  private waves: Wave[] = [];
  /** Lerakáskor a hexán szétfutó, halványuló gyűrű. */
  private portal: { at: number; mesh: THREE.Group } | null = null;
  private pulses: { mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; at: number }[] = [];
  private orbs = new Map<number, OrbMesh>();
  private map: ReturnType<typeof buildScenery>;
  /** A pálya (aréna) gyökere és fényei: a tábla gazdájának arénája szerint épül újra. */
  private root = new THREE.Group();
  private arena: ArenaId = 'neon';
  private hemi!: THREE.HemisphereLight;
  private sun!: THREE.DirectionalLight;
  private boardOf = -1;
  private observer: ResizeObserver;
  private view: GameView | null = null;
  private battle: Battle | null = null;
  private played = 0;
  private skew = 0;
  private drag: { entity: Entity; x: number; y: number; moved: boolean; dx: number; dz: number; h: number } | null = null;
  private ray = new THREE.Raycaster();
  private inspected: Entity | null = null;

  /** A kijelölt egység pillanatnyi életereje és manája harc közben; tervezéskor null. */
  inspectedStats() {
    const e = this.inspected;
    if (!e || !this.entities.has(e.key) || !e.key.startsWith('b')) return null;
    return { hp: Math.round(e.hp), maxHp: Math.round(e.maxHp), mana: Math.round(e.mana) };
  }

  private host: HTMLElement;
  private on: Handlers;

  constructor(host: HTMLElement, on: Handlers) {
    this.host = host;
    this.on = on;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    host.prepend(this.renderer.domElement);
    const { scene } = this;
    scene.background = new THREE.Color('#241049');
    scene.fog = new THREE.Fog('#3a1a63', 24, 55);
    this.hemi = new THREE.HemisphereLight('#e9e2ff', '#6a3a8c', 2.5);
    scene.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight('#ffd9b8', 2.7));
    sun.position.set(-7, 12, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 12, bottom: -12 });
    scene.add(sun);

    scene.add(this.root);
    this.map = buildScenery(this.root, cellPos, slotPos, SIZE);

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.down);
    el.addEventListener('pointermove', this.moving);
    el.addEventListener('pointerup', this.up);
    el.addEventListener('pointercancel', () => this.endDrag());
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    this.renderer.setAnimationLoop(() => this.frame());
    addEventListener('models-ready', this.reload);
  }

  /** Ha a saját modellek a játék indulása után töltődnek be, a figurák újraépülnek; a harc onnan folytatódik. */
  private reload = () => {
    if (!this.view) return;
    const battle = this.battle;
    this.sync([]);
    this.battle = null;
    this.setView(this.view, battle);
  };

  destroy() {
    removeEventListener('models-ready', this.reload);
    this.renderer.setAnimationLoop(null);
    this.observer.disconnect();
    this.sync([]);
    this.syncOrbs([]);
    dispose(this.scene);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    // Széles képernyőn közelebb: a tábla és a kispad töltse ki a képet a bolt fölött
    const d = Math.max(1.32, 1.75 / this.camera.aspect);
    // Vendégként a kamera a tábla túloldalán áll: mindenki a saját oldaláról látja a harcot, mint a TFT-ben
    const k = side.top ? -1 : 1;
    this.camera.position.set(0, 13.5 * d, 12.5 * d * k);
    this.camera.lookAt(0, 0, 2.0 * k);
    Object.assign(this.scene.fog!, { near: 21 * d, far: 48 * d });
    this.camera.updateProjectionMatrix();
  }

  private now() { return Date.now() + this.skew; }

  /** Másik aréna: a pálya újraépül a gazda kinézetével. */
  private setArena(id: ArenaId) {
    if (id === this.arena || !THEMES[id]) return;
    this.arena = id;
    const th = THEMES[id];
    const visible = { ring: this.map.ring.visible };
    this.scene.remove(this.root);
    dispose(this.root);
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.map = buildScenery(this.root, cellPos, slotPos, SIZE, th);
    this.map.ring.visible = visible.ring;
    (this.scene.background as THREE.Color).set(th.bg);
    this.scene.fog!.color.set(th.fog);
    this.hemi.color.set(th.sky);
    this.hemi.groundColor.set(th.ground);
    this.sun.color.set(th.sun);
  }

  // ---------- szerverállapot ----------

  setView(view: GameView, battle: Battle | null) {
    this.skew = view.now - Date.now();
    this.view = view;
    const fight = view.battleId !== null && battle?.id === view.battleId ? battle : null;
    const carousel = view.phase === 'carousel';
    const host = view.players[view.board];
    if (host) this.setArena(host.arena as ArenaId);
    // Átkelés a másik táblára: kék portál nyílik a tábla közepén, beszippantja a csapatot és átdobja (mint a TFT-ben).
    // Más táblájának megnézésekor (felderítés) csak rövid felvillanás.
    if (this.boardOf !== -1 && this.boardOf !== view.board) {
      if (view.watching === view.me && !carousel) this.openPortal(this.now());
      else {
        this.host.classList.remove('warp');
        void this.host.offsetWidth;
        this.host.classList.add('warp');
      }
    }
    this.boardOf = view.board;
    const flip = fight !== null && view.battleSide === 1;
    if (flip !== side.top) {
      side.top = flip;
      this.resize();
      for (const e of this.entities.values()) if (e.unit && e.hp > 0) e.group.rotation.y = restFacing(e.enemy);
    }
    this.map.ring.visible = carousel;
    this.map.setInterest(interest(view.gold));
    if (carousel) { this.battle = null; this.clearSpins(); this.syncOrbs([]); return; }
    this.syncOrbs(view.orbs);

    const list: Item[] = view.units
      .filter((u) => u.slot < BENCH || !fight)
      .map((u) => ({ key: `u${u.uid}`, def: u.def, star: u.star, items: u.items, pos: slotPos(u.slot), unit: u, enemy: false, ...fullHp(u), mana: 0, maxMana: 0 }));
    // Gyakorlópálya: az ellenfél táblája harc nélkül is látszik, tükrözve a túlsó térfélre.
    if (!fight) for (const u of view.enemy) list.push({
      key: `e${u.uid}`, def: u.def, star: u.star, items: u.items, pos: cellPos(55 - (u.slot - BENCH + 28)),
      unit: u, enemy: true, ...fullHp(u), mana: 0, maxMana: 0,
    });
    if (fight) {
      for (const f of fight.fighters) {
        // A harc mindig a gazda nézőpontjából látszik: a vendég egységei felül vannak, mint a TFT-ben
        const cell = f.cell;
        const pos = cellPos(cell);
        // A saját harcos a kezdőmezője alapján a táblás egységünk: harc közben is lehet rá tárgyat húzni.
        const own = f.side === view.battleSide && view.watching === view.me && !f.summoned
          ? view.units.find((u) => u.slot >= BENCH && u.def === f.def && slotPos(u.slot).distanceTo(pos) < 0.01) : undefined;
        list.push({
          // A saját harcos a most viselt tárgyait mutatja: a harc közben felrakott is rögtön látszik.
          key: `b${fight.id}-${f.id}`, def: f.def, star: f.star, items: own?.items ?? f.items, pos,
          unit: own ?? { uid: -1, def: f.def, star: f.star, items: f.items, slot: -1 }, enemy: f.side !== view.battleSide,
          hp: f.hp, maxHp: f.maxHp, mana: f.mana, maxMana: f.maxMana,
        });
      }
    }
    // A másik fél kispadja a tábla túloldalán; ezekhez nem lehet nyúlni
    for (const u of view.otherBench) list.push({
      key: `o${u.uid}`, def: u.def, star: u.star, items: u.items, pos: benchPos(u.slot, !side.top),
      unit: { ...u, uid: -1 - u.uid }, enemy: true, ...fullHp(u), mana: 0, maxMana: 0,
    });
    const legend = (p: PlayerView | undefined, pos: THREE.Vector3) => p && list.push({
      key: `p${p.idx}`, def: `legend:${p.legend}:${p.idx}`, star: 1, items: [], pos, unit: null, enemy: false,
      hp: 0, maxHp: 0, mana: 0, maxMana: 0, label: p.name, level: p.level, life: p.hp,
    });
    // A gazda a saját táblája helyén áll, a vendég a túloldali portálnál, tükrözve
    if (host) legend(host, new THREE.Vector3(host.pos[0], 0, host.pos[1]));
    const guest = view.guest === null ? undefined : view.players[view.guest];
    if (guest) legend(guest, new THREE.Vector3(-guest.pos[0], 0, -guest.pos[1]));
    const restart = fight?.id !== this.battle?.id;
    this.battle = fight;
    this.sync(list);
    if (restart) {
      this.played = 0;
      this.clearSpins();
      // Az idézett egységek csak a 'spawn' eseménynél jelennek meg.
      for (const f of fight?.fighters ?? []) if (f.summoned) this.show(this.entities.get(`b${fight!.id}-${f.id}`), false);
    }
  }

  setCarousel(c: CarouselView) {
    if (!this.view || this.view.phase !== 'carousel') return;
    const base = { star: 1, unit: null, enemy: false, hp: 0, maxHp: 0, mana: 0, maxMana: 0 };
    this.sync([
      ...c.units.map((u, i) => {
        const owner = c.players.find((p) => p.idx === u.taken);
        // A kiválasztott hős a gazdája mögé kerül.
        const pos = owner ? new THREE.Vector3(owner.x * 1.25, 0, owner.z * 1.25) : new THREE.Vector3(u.x, 0, u.z);
        return { ...base, key: `c${i}`, def: u.def, items: [u.item], pos };
      }),
      ...c.players.map((p) => ({
        ...base, key: `p${p.idx}`, def: `legend:${this.view!.players[p.idx].legend}:${p.idx}`, items: [] as string[], pos: new THREE.Vector3(p.x, 0, p.z),
        label: this.view!.players[p.idx].name, enemy: !p.free,
      })),
    ], 110);
  }

  private sync(list: Item[], glide = 0) {
    const keep = new Set(list.map((x) => x.key));
    for (const [key, e] of this.entities) if (!keep.has(key)) this.remove(e);
    for (const x of list) {
      // Harcosnál a tárgyak nem részei a kinézetnek: harc közben felrakott tárgytól ne épüljön újra
      // (az elrontaná a visszajátszott állást), a tárgysor lent helyben frissül.
      const fighter = x.key.startsWith('b');
      const look = `${x.def}/${x.star}/${fighter ? '' : x.items}/${x.enemy}/${x.level}/${x.life}`;
      let e = this.entities.get(x.key);
      if (e && e.look !== look) { this.remove(e); e = undefined; }
      if (!e) {
        const group = makeFigure(x.def, x.star);
        group.position.copy(x.pos);
        // Paksi pacek: zöld sugárzó gyűrű harc közben, nagyjából 2 hexa sugarú
        if (x.key.startsWith('b') && UNITS[x.def]?.traits?.includes('paksi')) {
          const aura = new THREE.Mesh(new THREE.RingGeometry(0.4, SIZE * 2.1, 40),
            new THREE.MeshBasicMaterial({ color: '#7dff3a', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
          aura.rotation.x = -Math.PI / 2;
          aura.position.y = 0.04;
          aura.name = 'aura';
          group.add(aura);
        }
        if (x.def in UNITS && x.hp) group.rotation.y = restFacing(x.enemy);
        this.scene.add(group);
        const tag = document.createElement('div');
        tag.className = `unit-tag${x.enemy ? ' enemy' : ''}`;
        tag.innerHTML = x.label ? `<b>${x.level ? `<s>${x.level}</s>` : ''}${esc(x.label)}</b>${x.life === undefined ? '' : `<i class="hp life"><i style="width:${x.life}%"></i></i>`}` :
          // Mint a TFT-ben: fölül a csík, alatta a tárgyak
          (x.unit ? `<div class="hpbar">${starBadge(x.star)}<span class="meter"><i class="hp"><i></i></i>${x.maxMana ? '<i class="mana"><i></i></i>' : ''}</span></div>` : '') +
          `<span class="worn">${itemTiles(x.items)}</span>`;
        this.host.append(tag);
        e = {
          key: x.key, look, group, tag, unit: x.unit, from: x.pos.clone(), to: x.pos.clone(), moveAt: 0, moveMs: 1,
          hitAt: 0, swing: SWING_MS, castAt: 0, status: '', statusUntil: 0, ability: '', abilityUntil: 0, lunge: null, stunUntil: 0, dyingAt: 0, lag: 1, dropAt: 0, hp: x.hp, maxHp: x.maxHp, mana: x.mana, maxMana: x.maxMana, enemy: x.enemy,
        };
        this.entities.set(x.key, e);
      }
      e.unit = x.unit;
      if (fighter) {
        const row = e.tag.querySelector<HTMLElement>(':scope > .worn');
        const html = itemTiles(x.items);
        if (row && row.innerHTML !== html) row.innerHTML = html;
      }
      // Tervezéskor a tárgyak változtathatják a maximumot; harcban az események vezetik.
      if (x.unit && x.unit.uid !== -1 && !x.key.startsWith('b')) { e.hp = x.hp; e.maxHp = x.maxHp; }
      // A harcosok helyét csak a visszajátszott események mozgatják. Ha itt is a kezdőmezőre küldenénk őket,
      // minden szerverfrissítéskor (pl. aranyváltozáskor) visszaugranának oda.
      // A kabalák sétálnak az új helyükre, a többi egység azonnal ott van
      const walk = x.key.startsWith('p') && !glide ? Math.max(1, e.to.distanceTo(x.pos) * WALK_MS) : glide || 1;
      if (!fighter && (glide || x.unit?.slot !== -1)) this.glide(e, x.pos, walk, this.now());
    }
  }

  private remove(e: Entity) {
    if (this.drag?.entity === e) this.endDrag();
    this.shots = this.shots.filter((s) => {
      if (s.from !== e && s.to !== e) return true;
      this.scene.remove(s.mesh);
      dispose(s.mesh);
      return false;
    });
    this.scene.remove(e.group);
    dispose(e.group);
    e.tag.remove();
    this.entities.delete(e.key);
  }

  private glide(e: Entity, to: THREE.Vector3, ms: number, at: number) {
    if (e.to.distanceToSquared(to) < 1e-6) return;
    e.from.copy(e.group.position).setY(0);
    e.to.copy(to);
    e.moveAt = at;
    e.moveMs = ms;
    e.slide = false;
    if (ms > 1) e.group.rotation.y = Math.atan2(to.x - e.from.x, to.z - e.from.z);
  }

  // ---------- harc visszajátszása ----------

  private apply(ev: BattleEvent, at: number, fresh: boolean) {
    const get = (id: number) => this.entities.get(`b${this.battle!.id}-${id}`);
    const u = get(ev.u);
    if (!u) return;
    if (ev.k === 'car') {
      this.drive(ev.path.map((c) => cellPos(c)), at, ev.step, ev.side === this.view!.battleSide, ev.look);
      return;
    }
    if (ev.k === 'move') {
      this.glide(u, cellPos(ev.cell), fresh ? ev.d : 1, at);
    } else if (ev.k === 'die') {
      u.dyingAt = at + DEATH_DELAY;
      this.later(at + DEATH_DELAY, () => this.setHp(u, 0));
      // Saját halálanimációnál tovább látszik, hogy végigmenjen
      const fall = hasDeath(this.battle!.fighters[ev.u].def) ? DEATH_ANIM_MS : FALL_MS;
      this.later(at + DEATH_DELAY + fall, () => { if (u.dyingAt) this.show(u, false); });
    } else if (ev.k === 'stun') {
      u.stunUntil = Math.max(u.stunUntil, at + ev.d);
    } else if (ev.k === 'cast') {
      u.mana = 0;
      u.castAt = at;
      u.ability = ev.ability;
      u.abilityUntil = at + ev.d;
      if (ev.ability === 'dance') this.say(u, '🎤 Énekel', at + ev.d);
      if (ev.ability === 'heal') this.say(u, '💚 Pihen', at + ev.d);
      if (ev.ability === 'aim') this.say(u, '🎮 Aim Assist', at + ev.d);
      if (ev.ability === 'wave') this.say(u, '🌊 Hullám', at + ev.d);
    } else if (ev.k === 'spawn') {
      this.show(u, true);
      if (fresh) this.float(u, '🐕 Hádész!', 'coin');
    } else if (ev.k === 'buff') {
      u.hp = ev.hp;
      u.maxHp = ev.maxHp;
      if (fresh) this.float(u, '⬆ Erősebb', 'heal');
    } else if (ev.k === 'spin') {
      // Később csatlakozva is látszik, amíg pörög.
      if (this.now() >= at + ev.d) return;
      const mesh = makeFigure('shot-key');
      this.scene.add(mesh);
      this.spins.push({ mesh, owner: u, at, ms: ev.d });
      this.say(u, '🗝️ Pörget', at + ev.d);
    } else if (ev.k === 'wave') {
      if (!fresh) return;
      const side = (c: number) => cellPos(c);
      const from = side(ev.cell);
      const dir = side(ev.to).sub(from).setY(0).normalize();
      this.splash(from, dir, at, ev.d, SKILL.waveLength * SIZE * 0.95);
    } else if (ev.k === 'mark') {
      const v = get(ev.v);
      if (!v || this.now() >= at + ev.d) return;
      this.mark(v, at, at + ev.d);
    } else if (ev.k === 'dot') {
      this.say(u, '🧢 Sapkás', at + ev.d);
    } else if (ev.k === 'shield') {
      if (fresh) this.float(u, `🛡 ${ev.n}`, 'shield');
    } else if (ev.k === 'heal') {
      this.setHp(u, ev.hp);
      if (fresh) this.float(u, `+${ev.n}`, 'heal');
    } else if (ev.k === 'hit') {
      const v = get(ev.v);
      if (!v) return;
      this.setHp(v, ev.hp);
      if (fresh) this.float(v, String(ev.dmg), 'magic');
    } else if (ev.k === 'aug') {
      const a = AUGMENTS[ev.id];
      if (fresh && a) this.float(u, `${a.icon} ${a.name}`, 'coin');
    } else if (ev.k === 'gold') {
      if (fresh) { this.float(u, `${COIN_HTML}+${ev.n}`, 'coin', true); this.coin(u, at); }
    } else {
      const v = get(ev.v);
      if (!v) return;
      const aim = v.to.clone().sub(u.to);
      u.group.rotation.y = Math.atan2(aim.x, aim.z);
      if (ev.k === 'throw') {
        if (!fresh) return;
        if (ev.look === 'aim') {
          this.shoot(u, v, at, ev.d, '#ff3b3b', 0.1);
          // A lövés leveszi a célkeresztet
          this.later(at + ev.d, () => this.marks.forEach((m) => { if (m.owner === v) m.until = Math.min(m.until, at + ev.d); }));
          return;
        }
        if (ev.look === 'charm') this.shoot(u, v, at, ev.d, '#ff4fa8', 0.3);
        else if (ev.look === 'bolt') this.shoot(u, v, at, ev.d, '#a45cff', 0.32);
        else this.toss(u, v, at, ev.d, `shot-${ev.look}`);
        return;
      }
      u.mana = ev.mana;
      const { def } = this.battle!.fighters[ev.u];
      const ranged = UNITS[def].range > 1;
      // Saját modell kijelölt ütésszakasszal (pl. Borgi jobb-bal kombója): a mozdulat a két támadás közti időt
      // tölti ki, így nagyobb támadási sebességnél gyorsabb; a saját tempójánál lassabb sosem lesz.
      const combo = ranged ? null : spanOf(def, 'attack');
      const swing = combo ? Math.max(300, Math.min(((u.lastHit ? at - u.lastHit : 1000 / UNITS[def].speed)) * 0.9, combo.seconds * 1000)) : swingMs(def);
      const impact = at + (ranged ? swing * release(def) + SHOT_MS : combo ? swing * combo.hit : SWING_MS * IMPACT);
      const hp = ev.hp;
      this.later(impact, () => {
        this.setHp(v, Math.min(v.hp, hp));
        if (fresh && ev.crit) this.float(v, String(ev.dmg), 'crit');
      });
      if (!fresh) return;
      u.hitAt = at;
      u.lastHit = at;
      u.swing = swing;
      u.lunge = ranged ? null : aim.normalize();
      // A lövedék a lendítés után indul
      const fire = at + u.swing * release(def);
      if (def === 'soki') this.shoot(u, v, fire, SHOT_MS, '#ffc2e2', 0.12);
      if (def === 'aszabo') this.shoot(u, v, fire, SHOT_MS, '#c79bff', 0.14);
      if (def === 'kartalib') this.toss(u, v, fire, SHOT_MS, 'shot-cap');
      if (def === 'szoboszlai') this.toss(u, v, fire, SHOT_MS, 'shot-ball');
      if (def === 'kevin') this.toss(u, v, fire, SHOT_MS, 'shot-cash');
      if (def === 'bui') this.shoot(u, v, fire, SHOT_MS, '#ffffff', 0.07); // kréta
      if (def === 'aqua') this.shoot(u, v, fire, SHOT_MS, '#4fc3ff', 0.12); // vízcsepp
      if (def === 'gmar') this.shoot(u, v, fire, SHOT_MS, '#3fd2ff', 0.1);
    }
  }

  private show(e: Entity | undefined, visible: boolean) {
    if (!e) return;
    if (visible) { e.dyingAt = 0; e.group.rotation.x = 0; e.tag.style.opacity = ''; }
    e.group.visible = visible;
    e.tag.style.display = visible ? '' : 'none';
  }

  private say(e: Entity, text: string, until: number) {
    e.status = text;
    e.statusUntil = until;
  }

  private shoot(from: Entity, to: Entity, at: number, ms: number, color: string, size: number) {
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 1), new THREE.MeshBasicMaterial({ color }));
    this.scene.add(mesh);
    this.shots.push({ mesh, from, to, at, ms });
  }

  private toss(from: Entity, to: Entity, at: number, ms: number, kind: string) {
    const mesh = makeFigure(kind);
    this.scene.add(mesh);
    this.shots.push({ mesh, from, to, at, ms });
  }

  /** Apuci autója: a pálya széléről érkezik, végighajt a cellákon, és kihajt. */
  private drive(cells: THREE.Vector3[], at: number, step: number, ours: boolean, look?: 'truck') {
    if (this.now() >= at + (cells.length + 4) * step) return;
    const out = (p: THREE.Vector3, n: number) => p.clone().setX(p.x + Math.sign(p.x || 1) * SIZE * n);
    const first = cells[0], last = cells[cells.length - 1];
    const points = [out(first, 3), out(first, 1.5), ...cells, out(last, 1.5), out(last, 3)];
    const mesh = makeFigure('car');
    mesh.scale.setScalar(1.15);
    mesh.visible = false;
    this.scene.add(mesh);
    this.cars.push({ mesh, points, at, step });
    const text = look === 'truck' ? (ours ? "🚛 Kukásautó '22!" : '🚛 Jön az ellenfél kukásautója!') : ours ? '🚗 Megjött apuci!' : '🚗 Az ellenfél apucija!';
    this.later(at, () => this.flash(text));
  }

  /** Aim Assist: piros célkereszt a megjelölt ellenfél lábánál és feje fölött. */
  private mark(owner: Entity, at: number, until: number) {
    const red = new THREE.MeshBasicMaterial({ color: '#ff3b3b', transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.65, 36), red);
    ring.rotation.x = -Math.PI / 2;
    g.add(ring);
    for (let i = 0; i < 4; i++) {
      const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.35), red);
      tick.rotation.x = -Math.PI / 2;
      tick.rotation.z = (i * Math.PI) / 2;
      tick.position.set(Math.sin((i * Math.PI) / 2) * 0.75, 0, Math.cos((i * Math.PI) / 2) * 0.75);
      g.add(tick);
    }
    g.visible = false;
    this.scene.add(g);
    this.marks.push({ mesh: g, owner, at, until });
  }

  /** Aqua hulláma: széles, habos vízfal, ami a sávban végigsöpör. */
  private splash(from: THREE.Vector3, dir: THREE.Vector3, at: number, ms: number, length: number) {
    const geo = new THREE.CylinderGeometry(0.9, 0.9, SIZE * 1.6, 20, 1, false, 0, Math.PI);
    geo.rotateZ(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#3fb6ff', transparent: true, opacity: 0, depthWrite: false }));
    const foam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, SIZE * 1.7, 12).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#e8fbff' }));
    foam.position.set(0, 0.85, 0.1);
    mesh.add(foam);
    mesh.rotation.y = Math.atan2(dir.x, dir.z);
    this.scene.add(mesh);
    this.waves.push({ mesh, from: from.clone(), dir, at, ms, length });
  }

  // ---------- zsákmányorbok ----------

  private syncOrbs(list: Orb[]) {
    const keep = new Set(list.map((o) => o.id));
    for (const [id, m] of this.orbs) {
      if (keep.has(id)) continue;
      this.scene.remove(m.mesh);
      dispose(m.mesh);
      this.orbs.delete(id);
    }
    for (const orb of list) {
      const m = this.orbs.get(orb.id);
      if (m) { m.orb = orb; continue; }
      const { mesh, spin } = this.orbMesh(orb);
      mesh.position.set(orb.x, 0, orb.z);
      mesh.visible = false;
      this.scene.add(mesh);
      // Ami már régen felvett, annak az effektjei sem indulnak el újra (pl. később csatlakozva).
      this.orbs.set(orb.id, { orb, mesh, spin, picked: orb.taken !== null && this.now() - orb.taken > 600 });
    }
  }

  /**
   * Arany: izzó, lassan pörgő érme ragyogással és csillámokkal.
   * Tárgy: rejtélyes kék gömb nagy kérdőjellel és fénycsóvával; hogy mi van benne, csak felvételkor derül ki.
   */
  private orbMesh(orb: Orb) {
    const mesh = new THREE.Group();
    const spin = new THREE.Group();
    spin.position.y = ORB_Y;
    mesh.add(spin);
    const gold = orb.kind === 'gold';
    // A tárgyorb minden része ugyanaz a kék: nem árulja el, mi van benne.
    const color = gold ? '#ffc93a' : ORB_BLUE;
    if (gold) {
      // Fényvisszaverő környezet nincs, ezért a csillogást a saját izzás adja, nem a fémesség.
      const shiny = (c: string, glow: string) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.3, roughness: 0.22, emissive: glow, emissiveIntensity: 1 });
      const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.08, 36), shiny('#ffd84a', '#ff9d00'));
      const face = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.1, 36), shiny('#fff0a0', '#ffc21a'));
      for (const m of [coin, face]) { m.rotation.x = Math.PI / 2; m.castShadow = true; spin.add(m); }
    } else {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.36, 32, 20),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8, roughness: 0.3, transparent: true, opacity: 0.9, depthWrite: false }));
      ball.castShadow = true;
      // A gömb nem ír mélységet, így a kérdőjel rajta látszik, de az előtte álló egységek eltakarják.
      const mark = sprite('question', '#ffffff', 0.62);
      mark.renderOrder = 10;
      spin.add(ball, mark);
      // Fénycsóva felfelé, hogy messziről is látszódjon
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.32, 3.2, 20, 1, true),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.y = 1.6;
      beam.name = 'beam';
      mesh.add(beam);
    }
    const glow = sprite('glow', color, gold ? 1.7 : 2.1);
    glow.name = 'glow';
    spin.add(glow);
    // Csillámok az orb körül, eltérő ütemben villannak fel
    for (let i = 0; i < (gold ? 6 : 4); i++) {
      const star = sprite('star', gold ? '#fff4c2' : color, 0);
      const a = (i / (gold ? 6 : 4)) * Math.PI * 2;
      star.position.set(Math.cos(a) * 0.48, Math.sin(a * 1.7) * 0.3, Math.sin(a) * 0.48);
      star.name = 'star';
      star.userData.phase = i * 1.9;
      spin.add(star);
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.5, 40),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    ring.name = 'ring';
    mesh.add(ring);
    return { mesh, spin };
  }

  private animateOrb(m: OrbMesh, now: number, dt: number) {
    const { orb, mesh, spin } = m;
    if (now < orb.at) { mesh.visible = false; return; }
    if (orb.taken !== null && now >= orb.taken) {
      if (!m.picked) { m.picked = true; this.pickup(m); }
      const k = (now - orb.taken) / (orb.kind === 'gold' ? COIN_PICK_MS : ITEM_PICK_MS);
      mesh.visible = k < 1;
      if (k >= 1) return;
      mesh.getObjectByName('beam')?.scale.set(1 - k, 1, 1 - k);
      if (orb.kind === 'gold') {
        // Felpörög és felemelkedik, a végén összezsugorodik
        spin.rotation.y += dt * 22;
        spin.position.y = ORB_Y + k * 1.6;
        spin.scale.setScalar(k < 0.7 ? 1 + k * 0.4 : (1.28 * (1 - k)) / 0.3);
      } else spin.scale.setScalar(1 + k * 0.6 - k * k * 1.6);
      return;
    }
    mesh.visible = true;
    // Kipottyan a szörnyből: leesik és kettőt pattan, aztán lebeg
    const age = now - orb.at;
    const drop = age < 650 ? Math.abs(Math.cos((age / 650) * Math.PI * 1.5)) * (1 - age / 650) * 1.3 : 0;
    spin.position.y = ORB_Y + drop + Math.sin(now / 380) * 0.07;
    spin.rotation.y += dt * (orb.kind === 'gold' ? 1.6 : 0.6);
    const glow = spin.getObjectByName('glow');
    const base = orb.kind === 'gold' ? 1.7 : 2.1;
    glow?.scale.setScalar(base * (1 + Math.sin(now / 240) * 0.12));
    for (const star of spin.children) {
      if (star.name !== 'star') continue;
      // Rövid felvillanás, aztán szünet
      const v = Math.sin(now / 210 + star.userData.phase);
      star.scale.setScalar(v > 0.55 ? ((v - 0.55) / 0.45) * 0.42 : 0);
    }
    mesh.getObjectByName('ring')?.scale.setScalar(1 + Math.sin(now / 300) * 0.1);
  }

  /** A felvétel effektjei: az aranynál csillogó felirat, a tárgy pedig berepül a tárgypadra. */
  private pickup(m: OrbMesh) {
    const { orb } = m;
    const from = this.screen(m.mesh.position.clone().setY(ORB_Y));
    if (orb.kind === 'gold') {
      const pop = document.createElement('div');
      pop.className = 'loot-gold';
      pop.innerHTML = `+${orb.n} ${COIN_HTML}`;
      pop.style.left = `${from.x}px`;
      pop.style.top = `${from.y}px`;
      pop.onanimationend = () => pop.remove();
      document.body.append(pop);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.4, 32),
        new THREE.MeshBasicMaterial({ color: '#ffd24a', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.copy(m.mesh.position).setY(0.06);
      this.scene.add(ring);
      this.pulses.push({ mesh: ring, at: this.now() });
      return;
    }
    const to = this.on.lootTarget?.();
    if (!to || !orb.item || !ITEMS[orb.item]) return;
    const el = document.createElement('div');
    el.className = `loot-fly tile t-${orb.item}`;
    el.textContent = ITEMS[orb.item].icon;
    document.body.append(el);
    // Ív a tárgypad felé (másodfokú Bézier-görbe), útközben megnő, a végén visszakicsinyedik.
    const ctrl = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 160 };
    const frames = Array.from({ length: 13 }, (_, i) => {
      const t = i / 12;
      const x = (1 - t) ** 2 * from.x + 2 * (1 - t) * t * ctrl.x + t * t * to.x;
      const y = (1 - t) ** 2 * from.y + 2 * (1 - t) * t * ctrl.y + t * t * to.y;
      const scale = 0.5 + Math.sin(t * Math.PI) * 0.9 + t * 0.5;
      return { transform: `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${scale})`, opacity: t < 0.1 ? 0.5 + t * 5 : 1 };
    });
    const left = LOOT.flyMs - (this.now() - (orb.taken ?? this.now()));
    el.animate(frames, { duration: Math.max(300, left), easing: 'ease-in-out', fill: 'forwards' }).onfinish = () => el.remove();
  }

  /** Világkoordináta a képernyőn (az ablakhoz képest). */
  private screen(v: THREE.Vector3) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const p = v.clone().project(this.camera);
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  }

  /** Rövid felirat a pálya közepén. */
  private flash(text: string) {
    const s = document.createElement('div');
    s.className = 'arena-flash';
    s.textContent = text;
    s.onanimationend = () => s.remove();
    this.host.append(s);
  }

  private clearSpins() {
    for (const s of [...this.spins, ...this.cars, ...this.marks, ...this.waves]) { this.scene.remove(s.mesh); dispose(s.mesh); }
    this.marks = [];
    this.waves = [];
    this.spins = [];
    this.cars = [];
  }

  private coin(u: Entity, at: number) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 14), new THREE.MeshBasicMaterial({ color: '#ffd24a' }));
    this.scene.add(mesh);
    this.shots.push({ mesh, from: u, to: u, at, ms: 900 });
  }

  private float(e: Entity, text: string, kind: string, html = false) {
    const s = document.createElement('em');
    s.className = kind;
    if (html) s.innerHTML = text;
    else s.textContent = text;
    s.onanimationend = () => s.remove();
    e.tag.append(s);
  }

  private lastFrame = 0;
  private delayed: { at: number; run: () => void }[] = [];
  private later(at: number, run: () => void) { this.delayed.push({ at, run }); }

  /** Életerő-változás: a régi érték fehéren, késleltetve fogy utána, mint a TFT-ben. */
  private setHp(e: Entity, hp: number) {
    if (hp < e.hp) e.dropAt = this.now();
    e.hp = hp;
  }

  /** Kék örvény a tábla közepén; a saját egységek mozgását a frame() intézi. */
  private openPortal(now: number) {
    this.closePortal();
    const g = new THREE.Group();
    g.position.set(0, 0.06, 0);
    const mat = (color: string, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.5, 48), mat('#0b4fbf', 0.85));
    disc.name = 'disc';
    g.add(disc);
    // Spirálkarok: elforgatott, egyre kisebb gyűrűdarabok
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Mesh(new THREE.RingGeometry(0.35 + i * 0.28, 0.5 + i * 0.28, 40, 1, i * 1.7, Math.PI * 1.2), mat(i % 2 ? '#7fe3ff' : '#3aa8ff', 0.75));
      arm.position.y = 0.01 * (i + 1);
      arm.name = 'arm';
      g.add(arm);
    }
    const rim = new THREE.Mesh(new THREE.RingGeometry(1.45, 1.62, 56), mat('#bff3ff', 0.9));
    rim.position.y = 0.05;
    g.add(rim);
    const light = new THREE.PointLight('#4fb8ff', 0, 9);
    light.position.y = 1;
    light.name = 'light';
    g.add(light);
    g.rotation.x = -Math.PI / 2;
    g.scale.setScalar(0.01);
    this.scene.add(g);
    this.portal = { at: now, mesh: g };
  }

  private closePortal() {
    if (!this.portal) return;
    this.scene.remove(this.portal.mesh);
    dispose(this.portal.mesh);
    this.portal = null;
    for (const e of this.entities.values()) if (e.portalScale !== undefined) { e.group.scale.setScalar(e.portalScale); e.portalScale = undefined; }
  }

  /** A portál állapota: 0–1 között nyílik és forog, a végén bezárul. A saját egységeket be-, majd kiszippantja. */
  private animatePortal(now: number) {
    const p = this.portal;
    if (!p) return;
    const t = now - p.at;
    const total = PORTAL_IN + PORTAL_OUT;
    if (t >= total + 250) return this.closePortal();
    const open = Math.min(1, t / 250) * Math.min(1, Math.max(0, (total + 250 - t) / 300));
    p.mesh.scale.setScalar(Math.max(0.01, open * (1 + Math.sin(now / 90) * 0.04)));
    p.mesh.rotation.z = -now / 260;
    (p.mesh.getObjectByName('light') as THREE.PointLight).intensity = open * 30;
  }

  /** A portálon áthaladó saját egység helye és mérete (beszippantás, majd ívben kidobás). */
  private throughPortal(e: Entity, now: number) {
    const p = this.portal;
    if (!p || e.enemy || !(e.key === `p${this.view?.me}` || e.key.startsWith('u') || (e.key.startsWith('b') && !e.enemy))) return;
    const t = now - p.at;
    if (t >= PORTAL_IN + PORTAL_OUT) {
      if (e.portalScale !== undefined) { e.group.scale.setScalar(e.portalScale); e.portalScale = undefined; }
      return;
    }
    e.portalScale ??= e.group.scale.x;
    const home = e.group.position.clone();
    const center = new THREE.Vector3(0, 0, 0);
    if (t < PORTAL_IN) {
      // Beszippantás: spirálban a közép felé, közben zsugorodik
      const k = t / PORTAL_IN;
      const ease = k * k;
      const pos = home.clone().lerp(center, ease);
      const ang = ease * 2.4;
      const x = pos.x * Math.cos(ang) - pos.z * Math.sin(ang), z = pos.x * Math.sin(ang) + pos.z * Math.cos(ang);
      e.group.position.set(x, pos.y + Math.sin(k * Math.PI) * 0.4, z);
      e.group.scale.setScalar(e.portalScale * Math.max(0.02, 1 - ease));
    } else {
      // Kidobás: a középből magas ívben a helyére, közben visszanő
      const k = (t - PORTAL_IN) / PORTAL_OUT;
      const pos = center.clone().lerp(home, 1 - (1 - k) * (1 - k));
      e.group.position.set(pos.x, pos.y + Math.sin(k * Math.PI) * 2.4, pos.z);
      e.group.scale.setScalar(e.portalScale * Math.min(1, 0.15 + k * 1.2));
    }
  }

  /** A harc végén a győztes csapat életben maradt egységei táncolnak, mint a TFT-ben. */
  private celebrates(e: Entity, now: number) {
    const b = this.battle;
    if (!b || b.winner === null || now < b.startAt + b.duration || e.dyingAt || e.hp <= 0) return false;
    const prefix = `b${b.id}-`;
    if (!e.key.startsWith(prefix)) return false;
    return b.fighters[Number(e.key.slice(prefix.length))]?.side === b.winner;
  }

  private frame() {
    const now = this.now();
    const dt = Math.min(0.1, (now - (this.lastFrame || now)) / 1000);
    this.lastFrame = now;
    if (this.delayed.length) {
      const due = this.delayed.filter((d) => d.at <= now);
      this.delayed = this.delayed.filter((d) => d.at > now);
      for (const d of due) d.run();
    }
    this.map.animate(performance.now());
    this.animatePortal(now);
    const b = this.battle;
    if (b) {
      for (; this.played < b.events.length && b.startAt + b.events[this.played].t <= now; this.played++) {
        const at = b.startAt + b.events[this.played].t;
        this.apply(b.events[this.played], at, now - at < 500);
      }
    }
    const { clientWidth: w, clientHeight: h } = this.host;
    const v = new THREE.Vector3();
    for (const e of this.entities.values()) {
      if (this.drag?.entity !== e) {
        const t = Math.min(1, Math.max(0, (now - e.moveAt) / e.moveMs));
        e.group.position.lerpVectors(e.from, e.to, t);
        if (e.slide && e.landAt !== undefined && e.baseScale !== undefined) {
          // Kis ív a levegőben, aztán földet érve összenyomódik és visszarugózik.
          e.group.position.y += Math.sin(t * Math.PI) * 0.15;
          const k = (now - e.landAt) / LAND_MS;
          const s = k >= 0 && k < 1 ? Math.sin(k * Math.PI) * (1 - k) * 0.1 : 0;
          e.group.scale.set(e.baseScale * (1 + s * 0.5), e.baseScale * (1 - s), e.baseScale * (1 + s * 0.5));
          if (k >= 1) e.landAt = undefined;
        }
        this.throughPortal(e, now);
        // Kabala: kis ugrás egy pördüléssel, földet éréskor összenyomódik
        if (e.cheerAt !== undefined) {
          const k = (now - e.cheerAt) / CHEER_MS;
          if (k >= 1) { e.cheerAt = undefined; e.group.rotation.z = 0; }
          else if (k >= 0) {
            e.group.position.y += Math.sin(Math.min(1, k / 0.8) * Math.PI) * 0.55;
            e.group.rotation.z = Math.sin(k * Math.PI * 2) * 0.18;
            const sq = k > 0.8 ? Math.sin(((k - 0.8) / 0.2) * Math.PI) * 0.12 : 0;
            const b = e.baseScale ?? e.group.scale.x;
            e.baseScale = b;
            e.group.scale.set(b * (1 + sq * 0.5), b * (1 - sq), b * (1 + sq * 0.5));
          }
        }
        const p = (now - e.hitAt) / SWING_MS;
        if (e.lunge && p >= 0 && p < 1) {
          const push = p < IMPACT ? -0.1 * Math.sin((p / IMPACT) * Math.PI / 2) : -0.1 + 0.42 * Math.sin(((p - IMPACT) / (1 - IMPACT)) * Math.PI) + 0.1 * ((p - IMPACT) / (1 - IMPACT));
          e.group.position.addScaledVector(e.lunge, push);
        }
        // Halál: eldől és lesüllyed
        if (e.dyingAt && now >= e.dyingAt) {
          if (e.group.userData.anim && hasDeath(e.group.userData.kind)) {
            // A modell saját halálanimációja fut; a végén halványul el
            e.tag.style.opacity = String(Math.max(0, 1 - (now - e.dyingAt) / 400));
          } else {
            const f = Math.min(1, (now - e.dyingAt) / FALL_MS);
            e.group.rotation.x = -f * f * 1.45;
            e.group.position.y -= f * 0.25;
            e.tag.style.opacity = String(1 - f);
          }
        }
        if (e.ability === 'key' && now < e.abilityUntil) e.group.rotation.y = -(now - e.castAt) / 160 * 1 + Math.PI / 2;
        if (now < e.stunUntil) e.group.rotation.z = Math.sin(now / 60) * 0.1;
        else if (e.cheerAt === undefined) e.group.rotation.z = 0;
      }
      // A csillaggyűrű (2★/3★) csak a carouselen látszik
      const starRing = e.group.getObjectByName('starRing');
      if (starRing) starRing.visible = this.view?.phase === 'carousel';
      const aura = e.group.getObjectByName('aura') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | undefined;
      if (aura) {
        aura.visible = e.hp > 0;
        aura.material.opacity = 0.1 + 0.1 * (0.5 + 0.5 * Math.sin(now / 160));
      }
      animateFigure(e.group, now % 1e7, {
        moving: !e.slide && e.moveMs > 1 && now - e.moveAt < e.moveMs + 60,
        attack: (now - e.hitAt) / e.swing, cast: (now - e.castAt) / 700, stunned: now < e.stunUntil,
        dying: !!e.dyingAt && now >= e.dyingAt, dyingP: e.dyingAt ? (now - e.dyingAt) / DEATH_ANIM_MS : undefined,
        dancing: (e.ability === 'dance' && now < e.abilityUntil) || this.celebrates(e, now), spinning: e.ability === 'key' && now < e.abilityUntil, resting: e.ability === 'heal' && now < e.abilityUntil,
        armed: b && e.key.startsWith('b') ? now - b.startAt : undefined,
        gaming: e.ability === 'aim' && now < e.abilityUntil && !e.dyingAt ? now - e.castAt : undefined,
      });
      v.copy(e.group.position).setY(e.group.position.y + 2.6 * e.group.scale.y * (e.key.startsWith('p') ? 0.55 : 1)).project(this.camera);
      e.tag.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%, -100%)`;
      const status = now < e.stunUntil ? '💫 Elkábult' : now < e.statusUntil ? e.status : '';
      if (e.tag.dataset.status !== status) e.tag.dataset.status = status;
      if (e.maxHp) {
        const life = e.hp / e.maxHp;
        if (life >= e.lag) e.lag = life;
        else if (now - e.dropAt > 350) e.lag = Math.max(life, e.lag - dt * 0.8);
        e.tag.style.setProperty('--hp', String(life));
        e.tag.style.setProperty('--lag', String(e.lag));
        e.tag.style.setProperty('--tick', `${(100 * HP_TICK) / e.maxHp}%`);
      }
      if (e.maxMana) e.tag.style.setProperty('--mana', String(e.mana / e.maxMana));
    }
    this.shots = this.shots.filter((s) => {
      const p = (now - s.at) / s.ms;
      if (p >= 1) {
        this.scene.remove(s.mesh);
        dispose(s.mesh);
        return false;
      }
      s.mesh.visible = p >= 0;
      // Animált modellnél a lövedék a dobó kézből indul (az indulás pillanatában mért helyről)
      if (p >= 0 && s.from !== s.to && !s.start) s.start = handPosition(s.from.group) ?? undefined;
      if (s.start) s.mesh.position.lerpVectors(s.start, s.to.group.position.clone().setY(1.1), p);
      else {
        s.mesh.position.lerpVectors(s.from.group.position, s.to.group.position, Math.max(0, p));
        s.mesh.position.y = s.from === s.to ? 2 + Math.sin(p * Math.PI) * 1.6 : 1.1;
      }
      if (s.from === s.to) s.mesh.rotation.x = p * 25;
      else if (s.mesh instanceof THREE.Group) s.mesh.rotation.set(p * 9, p * 6, 0);
      return true;
    });
    for (const m of this.orbs.values()) this.animateOrb(m, now, dt);
    this.pulses = this.pulses.filter((r) => {
      const p = (now - r.at) / PULSE_MS;
      if (p >= 1) {
        this.scene.remove(r.mesh);
        dispose(r.mesh);
        return false;
      }
      const q = Math.max(0, p);
      r.mesh.scale.setScalar(1 + q * 1.1);
      r.mesh.material.opacity = p < 0 ? 0 : 0.9 * (1 - q) * (1 - q);
      return true;
    });
    this.marks = this.marks.filter((m) => {
      if (now >= m.until || m.owner.hp <= 0) {
        this.scene.remove(m.mesh);
        dispose(m.mesh);
        return false;
      }
      // Ráközelít, mint egy célzás, aztán lassan forog
      const p = Math.min(1, (now - m.at) / 400);
      m.mesh.visible = p >= 0;
      m.mesh.position.copy(m.owner.group.position).setY(0.08);
      m.mesh.scale.setScalar(2.2 - 1.2 * p);
      m.mesh.rotation.y = now / 500;
      return true;
    });
    this.waves = this.waves.filter((w) => {
      const p = (now - w.at) / w.ms;
      if (p >= 1) {
        this.scene.remove(w.mesh);
        dispose(w.mesh);
        return false;
      }
      w.mesh.visible = p >= 0;
      const q = Math.max(0, p);
      w.mesh.position.copy(w.from).addScaledVector(w.dir, q * w.length).setY(0);
      // Feltornyosul, végigsöpör, a végén elapad
      const rise = Math.min(1, q * 6) * (1 - Math.max(0, (q - 0.8) / 0.2));
      w.mesh.scale.set(1, 0.3 + rise * (1 + Math.sin(now / 90) * 0.06), 0.6 + rise * 0.6);
      w.mesh.material.opacity = 0.75 * rise;
      return true;
    });
    this.cars = this.cars.filter((c) => {
      const f = (now - c.at) / c.step;
      if (f >= c.points.length - 1) {
        this.scene.remove(c.mesh);
        dispose(c.mesh);
        return false;
      }
      c.mesh.visible = f >= 0;
      const i = Math.max(0, Math.floor(f));
      const a = c.points[i], b = c.points[i + 1];
      c.mesh.position.lerpVectors(a, b, Math.max(0, f - i)).setY(Math.abs(Math.sin(now / 70)) * 0.04);
      // Simán fordul a következő cella felé
      const want = Math.atan2(b.x - a.x, b.z - a.z);
      const d = Math.atan2(Math.sin(want - c.mesh.rotation.y), Math.cos(want - c.mesh.rotation.y));
      c.mesh.rotation.y += f < 1 ? d : d * Math.min(1, dt * 8);
      return true;
    });
    this.spins = this.spins.filter((s) => {
      const p = (now - s.at) / s.ms;
      if (p >= 1 || s.owner.hp <= 0) {
        this.scene.remove(s.mesh);
        dispose(s.mesh);
        return false;
      }
      // Borgi körül kering és közben pörög, kicsit billegve.
      const a = (now - s.at) / 160;
      s.mesh.position.copy(s.owner.group.position).add(new THREE.Vector3(Math.cos(a) * 0.95, 1.0 + Math.sin(now / 150) * 0.08, Math.sin(a) * 0.95));
      s.mesh.rotation.set(Math.sin(now / 180) * 0.15, -a * 2.5, 0);
      return true;
    });
    this.renderer.render(this.scene, this.camera);
  }

  // ---------- egér és érintés ----------

  private aim(x: number, y: number) {
    const r = this.host.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), this.camera);
  }
  private ground(x: number, y: number) {
    this.aim(x, y);
    return this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
  }
  private slotAt(x: number, y: number) {
    const p = this.ground(x, y);
    if (!p) return null;
    for (let s = 0; s < BENCH + 28; s++) if (slotPos(s).distanceTo(p) < SIZE * 0.5) return s;
    return null;
  }
  private entityAt(x: number, y: number) {
    this.aim(x, y);
    let best: Entity | null = null;
    let near = Infinity;
    for (const e of this.entities.values()) {
      if (!e.unit || !e.group.visible) continue;
      const hit = this.ray.intersectObject(e.group, true)[0];
      if (hit && hit.distance < near) { near = hit.distance; best = e; }
    }
    if (best) return best;
    const slot = this.slotAt(x, y);
    return [...this.entities.values()].find((e) => slot !== null && e.unit?.slot === slot) ?? null;
  }
  /** A saját egység a képernyő adott pontján, tárgyak ráhúzásához. */
  unitAt(x: number, y: number) {
    const u = this.entityAt(x, y)?.unit;
    return u && u.uid > 0 ? u : null;
  }

  private down = (ev: PointerEvent) => {
    if (!this.view) return;
    if (this.view.phase === 'carousel') {
      const p = this.ground(ev.clientX, ev.clientY);
      if (p) this.on.walk(p.x, p.z);
      return;
    }
    if (ev.button === 2) {
      const p = this.ground(ev.clientX, ev.clientY);
      const own = this.entities.get(`p${this.view.me}`);
      const away = this.view.guest === this.view.me;
      if (!p || !own || (this.view.board !== this.view.me && !away)) return;
      const spot = new THREE.Vector3(THREE.MathUtils.clamp(p.x, -8.4, 8.4), 0, THREE.MathUtils.clamp(p.z, -6.8, 6.8));
      // A szerver a saját táblád szerint tárolja; vendégként tükrözve
      this.on.walk(away ? -spot.x : spot.x, away ? -spot.z : spot.z);
      // Visszajelzés a kattintás helyén: két kör fut ki egymás után, mint egy hullám.
      for (const [delay, r] of [[0, 0.22], [110, 0.14]]) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.06, 32),
          new THREE.MeshBasicMaterial({ color: '#7fe6ff', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2;
        ring.position.copy(spot).setY(0.06);
        this.scene.add(ring);
        this.pulses.push({ mesh: ring, at: this.now() + delay });
      }
      this.glide(own, spot, spot.distanceTo(own.group.position) * WALK_MS, this.now());
      return;
    }
    const entity = this.entityAt(ev.clientX, ev.clientY);
    this.inspected = entity?.unit ? entity : null;
    this.on.inspect(entity?.unit ?? null);
    const locked = this.view.phase !== 'planning' && (entity?.unit?.slot ?? 0) >= BENCH;
    if (!entity?.unit || entity.unit.uid < 0 || ev.button !== 0 || locked || this.view.watching !== this.view.me) return;
    // A megfogási pont és a hős talppontja közti eltolás: húzáskor a hős nem ugrik a kurzorhoz.
    const p = this.ground(ev.clientX, ev.clientY);
    const pos = entity.group.position;
    this.cheer(this.now());
    this.drag = { entity, x: ev.clientX, y: ev.clientY, moved: false, dx: p ? pos.x - p.x : 0, dz: p ? pos.z - p.z : 0, h: pos.y };
    this.renderer.domElement.setPointerCapture(ev.pointerId);
    this.map.hexes.visible = this.view.phase === 'planning';
    this.map.showMarker(this.dropSlot(ev.clientX, ev.clientY));
  };

  private moving = (ev: PointerEvent) => {
    const d = this.drag;
    if (!d) return;
    if (!d.moved) {
      if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 6) return;
      d.moved = true;
      this.on.dragging(d.entity.unit);
    }
    const p = this.ground(ev.clientX, ev.clientY);
    if (p) d.entity.group.position.set(p.x + d.dx, d.h, p.z + d.dz);
    this.map.showMarker(this.dropSlot(ev.clientX, ev.clientY));
  };

  /**
   * Ahová a húzott egység letehető, a szerver szabályai szerint: harc közben csak a kispadra,
   * és kispadról üres táblamezőre csak addig, amíg a táblán a szintnél kevesebb egység áll.
   */
  private dropSlot(x: number, y: number) {
    const slot = this.slotAt(x, y);
    const v = this.view;
    if (slot === null || slot < BENCH || !v) return slot;
    if (v.phase !== 'planning') return null;
    const from = this.drag?.entity.unit?.slot ?? 0;
    const taken = v.units.some((u) => u.slot === slot);
    const full = v.units.filter((u) => u.slot >= BENCH).length >= (v.players[v.me]?.level ?? Infinity);
    return from < BENCH && !taken && full ? null : slot;
  }

  private up = (ev: PointerEvent) => {
    const d = this.drag;
    const unit = d?.entity.unit;
    // A célhely a húzás lezárása előtt: a szabály a húzott egység helyétől függ.
    const slot = this.dropSlot(ev.clientX, ev.clientY);
    this.endDrag();
    if (!d?.moved || !unit) return;
    if (document.elementsFromPoint(ev.clientX, ev.clientY).some((e) => e.classList.contains('shopbar'))) return this.on.sell(unit.uid);
    // Az elengedés helyéről csúszik a célhelyre (vagy vissza), nem ugrik előbb a régi helyére.
    const target = slot !== null && slot !== unit.slot ? slot : unit.slot;
    d.entity.to.set(NaN, 0, NaN);
    const facing = d.entity.group.rotation.y;
    const now = this.now();
    this.glide(d.entity, slotPos(target), DROP_MS, now);
    d.entity.group.rotation.y = facing;
    d.entity.slide = true;
    d.entity.landAt = now + DROP_MS;
    d.entity.baseScale ??= d.entity.group.scale.x;
    // A kispadon négyzetes, a táblán hatszögletű a felvillanás, a cella alakja szerint.
    const ring = new THREE.Mesh(target < BENCH
      ? new THREE.RingGeometry(SIZE * 0.3, SIZE * 0.42, 4, 1, Math.PI / 4)
      : new THREE.RingGeometry(SIZE * 0.3, SIZE * 0.42, 6, 1, Math.PI / 6),
      new THREE.MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(slotPos(target)).setY(0.05);
    this.scene.add(ring);
    this.pulses.push({ mesh: ring, at: now + DROP_MS });
    if (target !== unit.slot) this.on.move(unit.uid, target);
    this.cheer(now);
  };

  /** A saját kabala örömében felugrik és megpördül, amikor egységet rakunk le (mint a TFT-ben). */
  private cheer(now: number) {
    const me = this.entities.get(`p${this.view?.me}`);
    if (me && !(me.cheerAt && now - me.cheerAt < CHEER_MS)) me.cheerAt = now;
  }

  private endDrag() {
    if (this.drag?.moved) this.on.dragging(null);
    this.drag = null;
    this.map.hexes.visible = false;
    this.map.showMarker(null);
  }
}
