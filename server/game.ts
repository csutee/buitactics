import {
  BENCH, COLS, ITEMS, MAX_LEVEL, ODDS, PLANNING_MS, POOL, ROWS, SHOP_UNITS, STAGE_DAMAGE, UNITS, XP_NEED,
  LOOT, WALK_MS, cellXZ, pvePlanningMs, type Orb,
  MOBS, activeTraits, COMPONENT_IDS, COMPLETED_IDS, AUGMENT_CHOICES, AUGMENT_EXTRA_MS, AUGMENT_IDS, AUGMENT_ROUNDS, AUG_FX, addItem, combine, interest, roundKind, roundsIn, sellValue, streakGold,
  type Battle, type CarouselView, type GameAction, type GameView, type Unit,
} from '../shared/game.ts';
import type { Player } from '../shared/types.ts';
import { rng, simulate, type Rng, type Team } from './combat.ts';
import { UserError } from './lobby.ts';

/** A kabala alaphelye a saját táblán: a bal alsó portál. */
const HOME: [number, number] = [-8.1, 3.9];
const LEGEND_IDS = ['roka', 'pingvin', 'sarkany', 'gomba', 'nyuszi'];
const ARENA_IDS = ['neon', 'jeg', 'lava', 'kert'];

type Seat = {
  idx: number; userId: number | null; name: string; bot: boolean;
  hp: number; gold: number; level: number; xp: number; streak: number; place: number | null;
  units: Unit[]; items: string[]; shop: (string | null)[]; locked: boolean;
  /** A tábla a kieséskor (vagy a győzelemkor), a meccstörténethez. */
  final: Unit[];
  watching: number; lastOpponent: number;
  battle: Battle | null; side: 0 | 1; opponent: string | null; paid: number;
  outcome: { won: boolean; damage: number } | null;
  enemy: Unit[];
  legend: string; arena: string; pos: [number, number];
  /** Melyik játékos tábláján zajlik a harca (gazda), és ha ő a gazda, ki jött át hozzá. */
  host: number; guest: number | null; // csak a gyakorlópályán
  /** Választott augmentek; a nyitott ajánlat, amíg nem választott; és az augmentek számlálói. */
  augments: string[]; augOffer: string[] | null; augRerolled: boolean; aug: Record<string, number>;
  /** A kabala útja a pos-ig: honnan és mikor indult, és meddig tart. */
  walk: { x: number; z: number; at: number; ms: number };
  /** Zsákmányorbok a saját táblán; granted: a jutalom már megérkezett. */
  orbs: (Orb & { granted: boolean })[];
};
/** Egy szörny zsákmánya. */
type Loot = { kind: 'gold'; n: number } | { kind: 'item'; item: string };
type Walker = { seat: Seat; x: number; z: number; tx: number; tz: number; freeAt: number; aim: number; done: boolean };
type Offer = { def: string; item: string; taken: number | null; x: number; z: number };

const RING = 2.8;
/** Ami a carouselen és a szörnyekből jár: csak alapanyag. */
const ITEM_IDS = COMPONENT_IDS;

/** Egy teljes meccs. Az időt mindig kívülről kapja, így tesztben felgyorsítható. */
export class Game {
  readonly seats: Seat[];
  stage = 1;
  round = 0;
  phase: GameView['phase'] = 'planning';
  startedAt = 0;
  endsAt = 0;
  over = false;
  /** Nő, valahányszor a klienseknek új állapotot kell kapniuk. */
  version = 0;
  private rand: Rng;
  private nextId = 1;
  private pool = new Map(SHOP_UNITS.map((d) => [d, POOL[UNITS[d].cost]]));
  private walkers: Walker[] = [];
  private offers: Offer[] = [];
  private lastTick = 0;
  /** Gyakorlópálya: egy játékos, bármilyen egység és tárgy, a harcot ő indítja, és a táblák megmaradnak. */
  readonly sandbox: boolean;

  constructor(players: Player[], seed: number, now: number, sandbox = false) {
    this.rand = rng(seed);
    this.sandbox = sandbox;
    this.seats = players.map((p, idx) => ({
      idx, userId: p.id, name: p.name, bot: p.bot, hp: 100, gold: 0, level: 1, xp: 0, streak: 0, place: null,
      units: [], final: [], items: [], shop: [null, null, null, null, null], locked: false, watching: idx, lastOpponent: -1,
      battle: null, side: 0, opponent: null, paid: 0, outcome: null, enemy: [], legend: p.legend ?? LEGEND_IDS[idx % LEGEND_IDS.length], arena: p.arena ?? ARENA_IDS[idx % ARENA_IDS.length], pos: [...HOME] as [number, number], host: idx, guest: null,
      augments: [], augOffer: null, augRerolled: false, aug: {},
      walk: { x: HOME[0], z: HOME[1], at: 0, ms: 1 }, orbs: [],
    }));
    if (!sandbox) {
      this.nextRound(now);
      return;
    }
    const s = this.seats[0];
    Object.assign(s, { level: MAX_LEVEL, items: Object.keys(ITEMS) });
    this.round = 1;
    this.setPhase('planning', now, 0);
  }

  private int(n: number) { return Math.floor(this.rand() * n); }
  private pick<T>(list: T[]) { return list[this.int(list.length)]; }
  private shuffle<T>(list: T[]) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }
  private alive() { return this.seats.filter((s) => s.place === null); }
  get kind() { return roundKind(this.stage, this.round); }

  // ---------- körök ----------

  private setPhase(phase: GameView['phase'], now: number, ms: number) {
    this.phase = phase;
    this.startedAt = now;
    this.endsAt = now + ms;
    this.version++;
  }

  private nextRound(now: number) {
    this.round++;
    if (this.round > roundsIn(this.stage)) { this.stage++; this.round = 1; }
    for (const s of this.seats) { s.battle = null; s.outcome = null; s.opponent = null; }
    if (this.kind === 'carousel') return this.startCarousel(now);
    const augmentRound = AUGMENT_ROUNDS.some(([st, r]) => st === this.stage && r === this.round);
    for (const s of this.alive()) {
      this.merge(s);
      const base = this.stage === 1 ? [0, 0, 2, 2, 3][this.round] : this.stage === 2 && this.round === 1 ? 4 : 5;
      s.gold += base + this.interest(s) + (this.stage > 1 ? streakGold(s.streak) : 0);
      this.roundAugments(s);
      if (augmentRound) this.offerAugments(s);
      if (!s.locked) this.roll(s);
      s.locked = false;
      if (s.bot) this.playBot(s);
    }
    const ms = this.kind === 'pve' ? pvePlanningMs(this.stage) : PLANNING_MS + (augmentRound ? AUGMENT_EXTRA_MS : 0);
    this.setPhase('planning', now, ms);
  }

  // ---------- augmentek ----------

  private interest(s: Seat) {
    if ((s.aug.apuci ?? 0) > 0) { s.aug.apuci--; return 0; }
    if (!s.augments.includes('doge')) return interest(s.gold);
    return this.rand() < AUG_FX.dogeRugpull ? 0 : Math.min(AUG_FX.dogeCap, Math.floor(s.gold / 10));
  }

  /** Kör eleji augmenthatások, a kör aranya után. */
  private roundAugments(s: Seat) {
    if (s.augments.includes('hazi')) this.addXp(s, AUG_FX.haziXp);
    if (s.augments.includes('piramis')) {
      s.gold += AUG_FX.piramisGold;
      s.aug.piramis = (s.aug.piramis ?? 0) + 1;
      if (s.aug.piramis % AUG_FX.piramisEvery === 0) s.gold -= Math.floor(s.gold / 2);
    }
  }

  /** Három különböző, még nem birtokolt augment; az újrasorsolás a mostaniakat is kihagyja. */
  private offerAugments(s: Seat) {
    const left = AUGMENT_IDS.filter((x) => !s.augments.includes(x) && !s.augOffer?.includes(x));
    if (!left.length) return;
    s.augOffer = this.shuffle(left).slice(0, AUGMENT_CHOICES);
    if (s.bot) this.pickAugment(s, this.int(s.augOffer.length));
  }

  private pickAugment(s: Seat, i: number) {
    const id = s.augOffer?.[i];
    if (!id) throw new UserError('Nincs ilyen augment.');
    s.augOffer = null;
    s.augments.push(id);
    if (id === 'piramis') s.gold += AUG_FX.piramisNow;
    if (id === 'apuci') { s.gold += AUG_FX.apuciGold; s.aug.apuci = AUG_FX.apuciRounds; }
    if (id === 'loot') s.items.push(this.pick(COMPLETED_IDS.filter((x) => x !== 'thief')));
  }

  tick(now: number) {
    if (this.over) return;
    if (this.phase === 'carousel') this.moveCarousel(now);
    if (this.phase === 'combat') this.payCoins(now);
    if (!this.sandbox) this.collectOrbs(now);
    this.lastTick = now;
    if (now < this.endsAt) return;
    if (this.sandbox) {
      // Nincs következő kör: a harc után visszaáll az előkészület, és a táblák ugyanazok maradnak.
      if (this.phase === 'combat') {
        const s = this.seats[0];
        s.outcome = { won: s.battle!.winner === 0, damage: 0 };
        this.setPhase('result', now, 2500);
      } else if (this.phase === 'result') {
        Object.assign(this.seats[0], { battle: null, outcome: null, opponent: null });
        this.setPhase('planning', now, 0);
      }
      return;
    }
    if (this.phase === 'carousel') { this.endCarousel(); this.nextRound(now); }
    else if (this.phase === 'planning') this.startCombat(now);
    else if (this.phase === 'combat') this.endCombat(now);
    else this.nextRound(now);
  }

  private startCombat(now: number) {
    const alive = this.alive();
    // Aki nem választott időben, annak a sors választ.
    for (const s of alive) if (s.augOffer) this.pickAugment(s, this.int(s.augOffer.length));
    // A korábbi körből ottfelejtett orbok maguktól begyűlnek, hogy a zsákmány ne vesszen el.
    for (const s of alive) for (const o of s.orbs) if (o.taken === null && o.at <= now) o.taken = now;
    for (const s of alive) this.fillBoard(s);
    const fight = (a: Seat, b: Team, name: string) => {
      const battle: Battle = { id: this.nextId++, startAt: now + 1000, ...simulate(a, b, this.int(2 ** 31)) };
      Object.assign(a, { battle, side: 0, opponent: name, paid: 0, host: a.idx, guest: null });
      return battle;
    };
    if (this.kind === 'pve') {
      for (const s of alive) {
        const mobs = this.monsters();
        this.dropLoot(s, fight(s, mobs, 'Szörnyek'), this.loot(mobs.units.length));
      }
    } else {
      // Néhány keverésből azt választjuk, amelyikben a legkevesebb az ismételt ellenfél.
      let order = alive;
      let best = Infinity;
      for (let i = 0; i < 20 && best > 0; i++) {
        const o = this.shuffle(alive);
        let repeats = 0;
        for (let k = 0; k + 1 < o.length; k += 2) if (o[k].lastOpponent === o[k + 1].idx) repeats++;
        if (repeats < best) { best = repeats; order = o; }
      }
      for (let k = 0; k < order.length; k += 2) {
        const a = order[k];
        const b = order[k + 1];
        if (b) {
          const battle = fight(a, b, b.name);
          // A vendég átsétál a gazda táblájára, mint a TFT-ben
          Object.assign(b, { battle, side: 1, opponent: a.name, paid: 0, host: a.idx, guest: null });
          a.guest = b.idx;
          a.lastOpponent = b.idx;
          b.lastOpponent = a.idx;
        } else {
          const ghost = this.pick(alive.filter((s) => s !== a));
          fight(a, ghost, `${ghost.name} (szellem)`);
          a.lastOpponent = ghost.idx;
        }
      }
    }
    this.setPhase('combat', now, 1500 + Math.max(...alive.map((s) => s.battle!.duration)));
  }

  private monsters(): Team {
    const boss = this.round === 7;
    const count = boss ? Math.min(7, this.stage + 1) : this.round;
    const units = Array.from({ length: count }, (_, i): Unit => ({
      uid: -i - 1, def: boss ? 'golem' : 'creep', star: 1, items: [],
      slot: 9 + (i % 2) * COLS + Math.floor((COLS - count) / 2) + i,
    }));
    return { units, power: boss ? 0.5 + this.stage * 0.25 : 1 };
  }

  /** Szörnyenként egy zsákmány. Kis szörnyeknél egy tárgy és a többinek arany; a gólemeknél két tárgy, és a többiek osztoznak a szakasz aranyán. */
  private loot(count: number): Loot[] {
    const boss = this.round === 7;
    const items = Math.min(count, boss ? 2 : 1);
    const order = this.shuffle(Array.from({ length: count }, (_, i) => i));
    const rest = count - items;
    const loot: Loot[] = [];
    order.forEach((mob, k) => {
      if (k < items) loot[mob] = { kind: 'item', item: this.pick(ITEM_IDS) };
      else {
        const n = boss ? Math.floor(this.stage / rest) + (k - items < this.stage % rest ? 1 : 0) : LOOT.creepGold;
        if (n > 0) loot[mob] = { kind: 'gold', n };
      }
    });
    return loot;
  }

  /** A szörny ott hagyja a zsákmányát, ahol a visszajátszásban meghal. */
  private dropLoot(s: Seat, b: Battle, loot: Loot[]) {
    const mobs = b.fighters.filter((f) => f.side === 1 && !f.summoned);
    const cell = new Map(mobs.map((f) => [f.id, f.cell]));
    for (const e of b.events) {
      if (e.k === 'move' && cell.has(e.u)) cell.set(e.u, e.cell);
      if (e.k !== 'die' || !cell.has(e.u)) continue;
      const l = loot[mobs.findIndex((f) => f.id === e.u)];
      if (!l) continue;
      const [x, z] = cellXZ(cell.get(e.u)!);
      s.orbs.push({ id: this.nextId++, ...l, x, z, at: b.startAt + e.t + LOOT.dropMs, taken: null, granted: false });
    }
  }

  /** A kabala pillanatnyi helye a saját tábláján. */
  private walkPos(s: Seat, t: number): [number, number] {
    const k = Math.min(1, Math.max(0, (t - s.walk.at) / s.walk.ms));
    return [s.walk.x + (s.pos[0] - s.walk.x) * k, s.walk.z + (s.pos[1] - s.walk.z) * k];
  }

  /**
   * Az orbot az veszi fel, akinek a kabalája az utolsó tick óta elhaladt mellette (a botokét rögtön).
   * Az arany azonnal jár, a tárgy a berepülés végén kerül a tárgypadra.
   */
  private collectOrbs(now: number) {
    for (const s of this.alive()) {
      if (!s.orbs.length) continue;
      // Vendégként a másik táblán áll, ott nem érheti el a sajátjait.
      const away = (this.phase === 'combat' || this.phase === 'result') && s.host !== s.idx;
      const [ax, az] = this.walkPos(s, this.lastTick);
      const [bx, bz] = this.walkPos(s, now);
      for (const o of s.orbs) {
        if (o.taken === null && o.at <= now && (s.bot || (!away && segmentDistance(o.x, o.z, ax, az, bx, bz) <= LOOT.pickRadius))) {
          o.taken = now;
          this.version++;
        }
        if (o.taken === null || o.granted || now < o.taken + (o.kind === 'item' ? LOOT.flyMs : 0)) continue;
        o.granted = true;
        if (o.kind === 'item') s.items.push(o.item!);
        else s.gold += o.n!;
        this.version++;
      }
      // A felvett orbok még egy ideig a listában maradnak, hogy a kliens lejátszhassa az animációt.
      s.orbs = s.orbs.filter((o) => !o.granted || now < o.taken! + LOOT.flyMs + 2000);
    }
  }

  /** Thommas érméi a visszajátszással egy időben érkeznek. */
  private payCoins(now: number) {
    for (const s of this.alive()) {
      const b = s.battle;
      if (!b) continue;
      for (; s.paid < b.events.length && b.startAt + b.events[s.paid].t <= now; s.paid++) {
        const e = b.events[s.paid];
        if (e.k !== 'gold' || b.fighters[e.u].side !== s.side) continue;
        s.gold += e.n;
        this.version++;
      }
    }
  }

  private endCombat(now: number) {
    this.payCoins(Infinity);
    const alive = this.alive();
    for (const s of alive) {
      const b = s.battle!;
      const won = b.winner === s.side;
      const damage = won ? 0 : Math.max(1, STAGE_DAMAGE[Math.min(8, this.stage)] + b.survivors);
      s.outcome = { won, damage };
      s.hp = Math.max(0, s.hp - damage);
      if (this.kind === 'pvp') {
        s.streak = won ? Math.max(1, s.streak + 1) : Math.min(-1, s.streak - 1);
        if (won) s.gold++;
        if (!won && s.augments.includes('donate')) s.gold += AUG_FX.donateGold;
        if (won && s.augments.includes('mplusz') && b.duration <= AUG_FX.mpluszMs) s.gold += AUG_FX.mpluszGold;
      }
      // A szörnyek zsákmánya orbokban esik, a harc közben (dropLoot).
      this.addXp(s, 2);
    }
    // Egyszerre kiesőknél a kör előtti több életerő ér jobb helyezést.
    const before = (s: Seat) => s.hp + s.outcome!.damage;
    const dead = alive.filter((s) => s.hp <= 0).sort((a, b) => before(a) - before(b));
    for (const s of dead) this.eliminate(s);
    if (!this.over) this.setPhase('result', now, 3000);
  }

  private eliminate(s: Seat) {
    if (s.place !== null || this.over) return;
    s.place = this.alive().length;
    s.hp = 0;
    s.final = s.units.filter((u) => u.slot >= BENCH);
    for (const u of s.units) this.giveBack(u);
    for (const d of s.shop) if (d) this.pool.set(d, this.pool.get(d)! + 1);
    s.units = [];
    s.shop = s.shop.map(() => null);
    s.augOffer = null;
    s.orbs = [];
    const rest = this.alive();
    if (rest.length === 1) { rest[0].place = 1; rest[0].final = rest[0].units.filter((u) => u.slot >= BENCH); }
    if (rest.length <= 1) this.over = true;
    this.version++;
  }

  /** Feladás: a játékos kilépett a meccsből. */
  leave(userId: number) {
    const s = this.seats.find((x) => x.userId === userId);
    if (s) this.eliminate(s);
  }

  // ---------- gyakorlópálya ----------

  private sandboxAct(s: Seat, a: GameAction) {
    if (a.type === 'fight') {
      if (this.fighting()) return;
      if (!this.onBoard(s).length || !s.enemy.length) throw new UserError('Mindkét oldalra tegyél legalább egy egységet.');
      const battle: Battle = { id: this.nextId++, startAt: this.lastTick + 1000, ...simulate(s, { units: s.enemy }, this.int(2 ** 31)) };
      Object.assign(s, { battle, side: 0, opponent: 'Gyakorló ellenfél', paid: 0 });
      this.setPhase('combat', this.lastTick, 1500 + battle.duration);
      return;
    }
    if (this.fighting()) throw new UserError('Harc közben a tábla nem változtatható.');
    if (a.type === 'spawn') {
      if (!UNITS[a.def] || (!a.enemy && UNITS[a.def].cost === 0) || (a.enemy && UNITS[a.def].cost === 0 && !MOBS.includes(a.def)))
        throw new UserError('Ismeretlen egység.');
      const star = Math.min(3, Math.max(1, Math.floor(a.star) || 1));
      if (a.enemy) {
        const u: Unit = { uid: -this.nextId++, def: a.def, star, items: [], slot: -1 };
        const slot = this.goodSlot(s.enemy, u);
        if (slot < 0) throw new UserError('Megtelt az ellenfél oldala.');
        s.enemy.push({ ...u, slot });
        return;
      }
      const u: Unit = { uid: this.nextId++, def: a.def, star, items: [], slot: -1 };
      const board = this.onBoard(s).length < s.level ? this.goodSlot(s.units, u) : -1;
      u.slot = board >= 0 ? board : this.freeBench(s);
      if (u.slot < 0) throw new UserError('Nincs több hely: a tábla és a kispad is tele van.');
      s.units.push(u);
    } else if (a.type === 'remove') {
      s.enemy = s.enemy.filter((u) => u.uid !== a.uid);
      s.units = s.units.filter((u) => u.uid !== a.uid);
    } else if (a.type === 'clear') {
      if (a.enemy) s.enemy = [];
      else s.units = [];
    }
  }

  // ---------- carousel ----------

  private startCarousel(now: number) {
    const order = this.alive().sort((a, b) => a.hp - b.hp);
    const n = order.length + 1;
    // Az első carouselen csak olcsó hősök vannak, a 4. szakasztól bármelyik jöhet.
    const choices = SHOP_UNITS.filter((d) => this.stage > 3 || UNITS[d].cost <= this.stage);
    this.offers = Array.from({ length: n }, () => ({
      def: this.pick(choices), item: this.pick(ITEM_IDS), taken: null, x: 0, z: 0,
    }));
    // Az első carouselen mindenki egyszerre indul, később kettesével, a legkevesebb életerővel kezdve.
    const wave = (i: number) => (this.stage === 1 ? 0 : Math.floor(i / 2));
    this.walkers = order.map((seat, i) => {
      const a = (seat.idx / this.seats.length) * Math.PI * 2;
      const x = Math.sin(a) * 5.4;
      const z = Math.cos(a) * 5.4;
      return { seat, x, z, tx: x, tz: z, freeAt: now + 5000 + wave(i) * 4000, aim: this.int(n), done: false };
    });
    for (const s of this.seats) s.watching = s.idx;
    this.lastTick = now;
    this.setPhase('carousel', now, 5000 + wave(order.length - 1) * 4000 + 12_000);
    this.placeOffers(now);
  }

  private placeOffers(now: number) {
    this.offers.forEach((o, i) => {
      const a = (i / this.offers.length) * Math.PI * 2 + ((now - this.startedAt) / 1000) * 0.45;
      o.x = Math.sin(a) * RING;
      o.z = Math.cos(a) * RING;
    });
  }

  private moveCarousel(now: number) {
    const dt = Math.min(0.25, (now - this.lastTick) / 1000);
    this.placeOffers(now);
    for (const w of this.walkers) {
      if (w.done || now < w.freeAt) continue;
      if (w.seat.bot) {
        if (this.offers[w.aim].taken !== null) w.aim = this.offers.findIndex((o) => o.taken === null);
        w.tx = this.offers[w.aim].x;
        w.tz = this.offers[w.aim].z;
      }
      const dx = w.tx - w.x;
      const dz = w.tz - w.z;
      const d = Math.hypot(dx, dz);
      const step = Math.min(d, 3 * dt);
      if (d > 0.01) { w.x += (dx / d) * step; w.z += (dz / d) * step; }
      const hit = this.offers.find((o) => o.taken === null && Math.hypot(o.x - w.x, o.z - w.z) < 0.6);
      if (hit) { hit.taken = w.seat.idx; w.done = true; }
    }
    if (this.walkers.every((w) => w.done)) this.endsAt = Math.min(this.endsAt, now + 1500);
  }

  private endCarousel() {
    for (const w of this.walkers) {
      if (w.seat.place !== null) continue;
      let o = this.offers.find((x) => x.taken === w.seat.idx);
      if (!o) {
        o = this.pick(this.offers.filter((x) => x.taken === null));
        o.taken = w.seat.idx;
      }
      const slot = this.freeBench(w.seat);
      if (slot < 0) {
        w.seat.gold += UNITS[o.def].cost;
        w.seat.items.push(o.item);
      } else {
        w.seat.units.push({ uid: this.nextId++, def: o.def, star: 1, items: [o.item], slot });
        this.merge(w.seat);
      }
    }
    this.walkers = [];
  }

  carousel(): CarouselView | null {
    if (this.phase !== 'carousel') return null;
    return {
      units: this.offers,
      players: this.walkers.map((w) => ({ idx: w.seat.idx, x: w.x, z: w.z, free: this.lastTick >= w.freeAt })),
    };
  }

  // ---------- gazdaság és egységek ----------

  private roll(s: Seat) {
    for (const d of s.shop) if (d) this.pool.set(d, this.pool.get(d)! + 1);
    s.shop = s.shop.map(() => {
      const weights = SHOP_UNITS.map((d) => {
        const cost = UNITS[d].cost;
        const same = SHOP_UNITS.filter((x) => UNITS[x].cost === cost).reduce((n, x) => n + this.pool.get(x)!, 0);
        return same ? (ODDS[s.level][cost - 1] * this.pool.get(d)!) / same : 0;
      });
      let r = this.rand() * weights.reduce((a, b) => a + b, 0);
      const i = weights.findIndex((w) => w > 0 && (r -= w) < 0);
      if (i < 0) return null;
      const d = SHOP_UNITS[i];
      this.pool.set(d, this.pool.get(d)! - 1);
      return d;
    });
  }

  private giveBack(u: Unit) { this.pool.set(u.def, this.pool.get(u.def)! + 3 ** (u.star - 1)); }
  private freeBench(s: Seat) {
    for (let i = 0; i < BENCH; i++) if (!s.units.some((u) => u.slot === i)) return i;
    return -1;
  }
  private fighting() { return this.phase === 'combat' || this.phase === 'result'; }
  private onBoard(s: Seat) { return s.units.filter((u) => u.slot >= BENCH); }

  private addXp(s: Seat, n: number) {
    if (s.level >= MAX_LEVEL) return;
    s.xp += n;
    while (s.level < MAX_LEVEL && s.xp >= XP_NEED[s.level]) s.xp -= XP_NEED[s.level++];
    if (s.level >= MAX_LEVEL) s.xp = 0;
  }

  /** Három egyforma egység összevonása. Harc közben csak a kispadon lévőké. */
  private merge(s: Seat) {
    for (;;) {
      const usable = s.units.filter((u) => u.star < 3 && (!this.fighting() || u.slot < BENCH || this.endsAt <= this.lastTick));
      const first = usable.find((u) => usable.filter((x) => x.def === u.def && x.star === u.star).length >= 3);
      if (!first) return;
      const three = usable.filter((x) => x.def === first.def && x.star === first.star).sort((a, b) => b.slot - a.slot).slice(0, 3);
      // A tárgyak ugyanúgy kerülnek fel, mint kézzel: az alapanyagok összeolvadnak, a fölösleg a tárgyak közé megy.
      const items: string[] = [];
      for (const it of three.flatMap((u) => u.items)) if (!addItem(items, it)) s.items.push(it);
      s.units = s.units.filter((u) => !three.includes(u));
      s.units.push({ uid: three[0].uid, def: first.def, star: first.star + 1, items, slot: three[0].slot });
    }
  }

  private buy(s: Seat, i: number) {
    const def = s.shop[i];
    if (!def) return;
    const { cost } = UNITS[def];
    if (s.gold < cost) throw new UserError('Nincs elég aranyad.');
    const slot = this.freeBench(s);
    const pair = s.units.filter((u) => u.def === def && u.star === 1 && (!this.fighting() || u.slot < BENCH)).length >= 2;
    if (slot < 0 && !pair) throw new UserError('Tele van a kispad.');
    s.gold -= cost;
    s.shop[i] = null;
    s.units.push({ uid: this.nextId++, def, star: 1, items: [], slot });
    this.merge(s);
  }

  private move(s: Seat, u: Unit, slot: number) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= BENCH + ROWS * COLS) return;
    if (this.fighting() && (u.slot >= BENCH || slot >= BENCH)) throw new UserError('Harc közben a tábla nem változtatható.');
    const other = s.units.find((x) => x.slot === slot);
    if (!other && slot >= BENCH && u.slot < BENCH && this.onBoard(s).length >= s.level)
      throw new UserError(`${s.level}. szinten ${s.level} egység lehet a táblán.`);
    if (other) other.slot = u.slot;
    u.slot = slot;
  }

  private sell(s: Seat, u: Unit) {
    if (this.fighting() && u.slot >= BENCH) throw new UserError('Harcoló egységet nem adhatsz el.');
    if (this.sandbox) { s.units = s.units.filter((x) => x !== u); return; }
    s.gold += sellValue(u.def, u.star);
    s.items.push(...u.items);
    s.units = s.units.filter((x) => x !== u);
    this.giveBack(u);
  }

  private equip(s: Seat, i: number, u: Unit) {
    if (!s.items[i]) return;
    // Harc közben is felrakható, de csak a következő harcban hat, mert a mostani már le van játszva.
    if (!addItem(u.items, s.items[i])) throw new UserError('Egy egységnél legfeljebb 3 tárgy lehet.');
    // A gyakorlópályán a tárgyak nem fogynak el.
    if (!this.sandbox) s.items.splice(i, 1);
  }

  /** Két alapanyag a tárgypadon: a j. helyén elkészül belőlük a kész tárgy. */
  private forge(s: Seat, i: number, j: number) {
    const made = i !== j && s.items[i] && s.items[j] ? combine(s.items[i], s.items[j]) : null;
    if (!made) throw new UserError('Ezek nem kombinálhatók.');
    // A gyakorlópályán minden tárgy megvan, és nem is fogy el.
    if (this.sandbox) return;
    s.items[j] = made;
    s.items.splice(i, 1);
  }

  /** Ahogy a TFT-ben: az üres helyekre a kör végén beugranak a kispadosok. */
  private fillBoard(s: Seat) {
    const bench = s.units.filter((u) => u.slot < BENCH).sort((a, b) => b.star - a.star);
    for (const u of bench.slice(0, Math.max(0, s.level - this.onBoard(s).length))) {
      const slot = this.goodSlot(s.units, u);
      if (slot >= 0) u.slot = slot;
    }
  }

  /** A tábla első szabad helye: közelharcos elöl, távolsági hátul. -1, ha tele van. */
  private goodSlot(units: Unit[], u: Unit) {
    const rows = UNITS[u.def].range > 1 ? [3, 2, 1, 0] : [0, 1, 2, 3];
    for (const r of rows) for (const c of [3, 2, 4, 1, 5, 0, 6]) {
      const slot = BENCH + r * COLS + c;
      if (!units.some((x) => x.slot === slot)) return slot;
    }
    return -1;
  }

  private playBot(s: Seat) {
    const buyAll = () => s.shop.forEach((d, i) => {
      if (d && s.gold >= UNITS[d].cost && (this.freeBench(s) >= 0)) this.buy(s, i);
    });
    buyAll();
    const reserve = this.stage < 3 ? 10 : s.hp < 40 ? 0 : 30;
    while (s.gold >= reserve + 4 && s.level < Math.min(MAX_LEVEL, this.stage + 3)) { s.gold -= 4; this.addXp(s, 4); }
    while (s.gold >= reserve + 4 && this.freeBench(s) >= 0) { s.gold -= 2; this.roll(s); buyAll(); }
    // A legerősebb egységek kerülnek a táblára; a többletet a kispad végéről eladja.
    // Azonos csillagnál az a jobb, amelyik több jellegben osztozik a többiekkel.
    const shared = new Map(activeTraits(s.units).map((t) => [t.id, t.count]));
    const synergy = (u: Unit) => (UNITS[u.def].traits ?? []).reduce((n, t) => n + (shared.get(t) ?? 0) - 1, 0);
    const strong = [...s.units].sort((a, b) => b.star - a.star || synergy(b) - synergy(a) || b.items.length - a.items.length);
    s.units = strong.slice(0, s.level + BENCH - 2);
    for (const u of strong.slice(s.level + BENCH - 2)) { s.gold += sellValue(u.def, u.star); s.items.push(...u.items); this.giveBack(u); }
    s.units.forEach((u) => { u.slot = -1; });
    s.units.forEach((u, i) => { u.slot = i < s.level ? this.goodSlot(s.units, u) : i - s.level; });
    for (const u of s.units) while (s.items.length && addItem(u.items, s.items.at(-1)!)) s.items.pop();
  }

  act(userId: number, a: GameAction) {
    const s = this.seats.find((x) => x.userId === userId);
    if (!s) throw new UserError('Nem vagy ebben a meccsben.');
    if (a.type === 'watch') {
      if (this.phase !== 'carousel' && this.seats[a.idx]) s.watching = a.idx;
      this.version++;
      return;
    }
    if (s.place !== null || this.over) throw new UserError('Már kiestél, csak nézheted a meccset.');
    if (a.type === 'walk') {
      if (!Number.isFinite(a.x) || !Number.isFinite(a.z)) return;
      const w = this.walkers.find((x) => x.seat === s);
      if (!w) {
        // Carouselen kívül: a kabala sétál a saját tábláján, a többiek is látják. Az útját az orbok miatt követjük.
        const [x, z] = this.walkPos(s, this.lastTick);
        s.pos = [Math.max(-8.8, Math.min(8.8, a.x)), Math.max(-7, Math.min(7, a.z))];
        s.walk = { x, z, at: this.lastTick, ms: Math.max(1, Math.hypot(s.pos[0] - x, s.pos[1] - z) * WALK_MS) };
        this.version++;
        return;
      }
      const k = Math.min(1, 6 / (Math.hypot(a.x, a.z) || 1));
      w.tx = a.x * k;
      w.tz = a.z * k;
      return;
    }
    const sandboxOnly = a.type === 'spawn' || a.type === 'remove' || a.type === 'clear' || a.type === 'fight';
    if (sandboxOnly && !this.sandbox) throw new UserError('Ez csak a gyakorlópályán érhető el.');
    if (this.phase === 'carousel') throw new UserError('Előbb válassz a carouselről.');
    if (a.type === 'augment' || a.type === 'augmentReroll') {
      if (!s.augOffer) throw new UserError('Most nincs augmentválasztás.');
      if (a.type === 'augment') this.pickAugment(s, a.i);
      else if (s.augRerolled) throw new UserError('Már újrasorsoltad az augmenteket.');
      else { s.augRerolled = true; this.offerAugments(s); }
      this.version++;
      return;
    }
    if (this.sandbox) {
      if (a.type === 'buy' || a.type === 'reroll' || a.type === 'xp' || a.type === 'lock') return;
      if (sandboxOnly) {
        this.sandboxAct(s, a);
        this.version++;
        return;
      }
    }
    const unit = 'uid' in a ? s.units.find((u) => u.uid === a.uid) : undefined;
    if (a.type === 'buy') this.buy(s, a.i);
    else if (a.type === 'lock') s.locked = !s.locked;
    else if (a.type === 'reroll') {
      if (s.gold < 2) throw new UserError('Nincs elég aranyad.');
      s.gold -= 2;
      this.roll(s);
    } else if (a.type === 'xp') {
      if (s.level >= MAX_LEVEL) throw new UserError('Elérted a legmagasabb szintet.');
      if (s.gold < 4) throw new UserError('Nincs elég aranyad.');
      s.gold -= 4;
      this.addXp(s, 4);
    } else if (a.type === 'forge') this.forge(s, a.i, a.j);
    else if (!unit) return;
    else if (a.type === 'move') this.move(s, unit, a.slot);
    else if (a.type === 'sell') this.sell(s, unit);
    else if (a.type === 'item') this.equip(s, a.i, unit);
    this.version++;
  }

  // ---------- nézet ----------

  watchedBattle(userId: number) {
    const s = this.seats.find((x) => x.userId === userId);
    return s && this.fighting() ? this.seats[s.watching].battle : null;
  }

  view(userId: number, now: number): GameView {
    const s = this.seats.find((x) => x.userId === userId)!;
    const w = this.seats[s.watching];
    const battle = this.fighting() ? w.battle : null;
    return {
      stage: this.stage, round: this.round, kind: this.kind, phase: this.phase,
      startedAt: this.startedAt, endsAt: this.endsAt, now, me: s.idx,
      // Átnézéskor a másik játékos tárgyai látszanak, mint a TFT-ben
      gold: s.gold, xp: s.xp, shop: s.shop, locked: s.locked, items: w.items,
      augmentOffer: s.augOffer, augmentRerolled: s.augRerolled,
      players: this.seats.map(({ idx, name, bot, hp, level, streak, place, legend, arena, pos, augments }) => ({ idx, name, bot, hp, level, streak, place, legend, arena, pos, augments })),
      watching: s.watching, units: w.units,
      battleId: battle?.id ?? null, battleSide: w.side, opponent: battle ? w.opponent : null,
      outcome: this.phase === 'result' ? w.outcome : null,
      over: this.over,
      // Szörnyes körben a szörnyek már tervezéskor a táblán állnak.
      sandbox: this.sandbox, enemy: this.sandbox ? s.enemy : this.kind === 'pve' && this.phase === 'planning' ? this.monsters().units : [],
      board: battle ? w.host : w.idx,
      guest: battle ? (w.host === w.idx ? w.guest : w.idx) : null,
      otherBench: battle ? this.otherBench(w) : [],
      // Hogy mi van a tárgyorbban, csak felvételkor derül ki.
      orbs: this.seats[battle ? w.host : w.idx].orbs.map(({ granted: _, item, ...o }) => (o.taken === null ? o : { ...o, item })),
    };
  }

  /** A harc másik résztvevőjének kispadja (szellem ellen nincs). */
  private otherBench(w: Seat) {
    const other = w.host === w.idx ? (w.guest === null ? null : this.seats[w.guest]) : this.seats[w.host];
    return other ? other.units.filter((u) => u.slot < BENCH) : [];
  }
}

/** A (px, pz) pont távolsága az (ax, az)–(bx, bz) szakasztól. */
function segmentDistance(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az;
  const len = dx * dx + dz * dz;
  const k = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len)) : 0;
  return Math.hypot(px - (ax + dx * k), pz - (az + dz * k));
}
