import {
  AUG_FX, COLS, COMPLETED_IDS, ITEMS, MANA_PER_ATTACK, SKILL, STAR_AD, STAR_HP, STUN_MS, TRAITS, TRAIT_FX, UNITS, activeTraits,
  type Battle, type BattleEvent, type Fighter, type ThrowLook, type TraitBonus, type Unit,
} from '../shared/game.ts';

export type Rng = () => number;
/** mulberry32: azonos seed mindig azonos harcot ad. */
export function rng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CELLS = 56;
const STEP = 50;
const MOVE_MS = 350;
const OVERTIME = 30_000;
const LIMIT = 45_000;
const BASE_MR = 20;
const CRIT = 1.4;
const TANK_HP = 1600;

export function distance(a: number, b: number) {
  const cube = (c: number) => {
    const r = Math.floor(c / COLS);
    return [(c % COLS) - (r - (r & 1)) / 2, r];
  };
  const [q1, r1] = cube(a);
  const [q2, r2] = cube(b);
  return Math.max(Math.abs(q1 - q2), Math.abs(r1 - r2), Math.abs(q1 + r1 - q2 - r2));
}
const NEIGHBORS = Array.from({ length: CELLS }, (_, a) =>
  Array.from({ length: CELLS }, (_, b) => b).filter((b) => distance(a, b) === 1));

type Live = Fighter & {
  ad: number; baseAd: number; ap: number; speed: number; range: number; armor: number; mr: number; crit: number;
  omnivamp: number; amp: number; shield: number;
  ready: number; busy: number; stunned: number; hidden: number; target: Live | null;
  summoned: boolean; casts: number; goal: number;
  /** A saját, bekapcsolt jellegei. */
  traits: Set<string>; vowUsed: boolean; donations: number;
  /** A hatásos tárgyai (a Tolvajkesztyű helyett a két kisorsolt). */
  fx: Set<string>; used: Set<string>; stacks: Record<string, number>;
  burnUntil: number; burnDps: number; burnFrom: Live | null; woundUntil: number;
  armorShred: number; mrShred: number; hasteUntil: number; brambleReady: number; gargoyle: number;
};
export type Team = { units: Unit[]; power?: number; augments?: string[] };

function create(u: Unit, id: number, side: 0 | 1, cell: number, power: number, bonus: TraitBonus = {}, traits = new Set<string>(), worn = u.items): Live {
  const d = UNITS[u.def];
  type Key = 'hp' | 'hpPct' | 'ad' | 'speed' | 'armor' | 'mr' | 'ap' | 'mana' | 'crit' | 'omnivamp' | 'amp';
  const sum = (k: Key) => worn.reduce((n, it) => n + (ITEMS[it]?.[k] ?? 0), 0) + ((bonus as Record<string, number>)[k] ?? 0);
  const hp = Math.round((d.hp * STAR_HP[u.star] * power + sum('hp')) * (1 + sum('hpPct')));
  const fx = new Set(worn);
  const maxMana = d.mana ? Math.max(10, d.mana - (fx.has('bluebuff') ? 10 : 0)) : 0;
  const ad = d.ad * STAR_AD[u.star] * power * (1 + sum('ad'));
  return {
    id, def: u.def, star: u.star, items: [...u.items], side, cell,
    hp, maxHp: hp, mana: maxMana ? Math.min(maxMana, sum('mana')) : 0, maxMana,
    ad, baseAd: ad, ap: 1 + sum('ap'), speed: d.speed * (1 + sum('speed')),
    range: d.range, armor: d.armor + sum('armor'), mr: BASE_MR + sum('mr'), crit: 0.25 + sum('crit'),
    omnivamp: sum('omnivamp'), amp: sum('amp'), shield: 0,
    ready: 0, busy: 0, stunned: 0, hidden: 0, target: null, summoned: false, casts: 0, goal: -1,
    traits, vowUsed: false, donations: 0,
    fx, used: new Set(), stacks: {}, burnUntil: 0, burnDps: 0, burnFrom: null, woundUntil: 0,
    armorShred: 0, mrShred: 0, hasteUntil: 0, brambleReady: 0, gargoyle: 0,
  };
}

/** A bekapcsolt jellegek fokozata egy csapatban. */
export function traitTiers(team: Team) {
  return new Map(activeTraits(team.units.filter((u) => u.slot >= 9)).filter((t) => t.tier > 0).map((t) => [t.id, t.tier]));
}

/** Az egység jellegbónuszai: a csapatra szólók mindenkinek, a többi csak a jelleg egységeinek. */
function traitBonus(def: string, tiers: Map<string, number>) {
  const bonus: Required<TraitBonus> = { hp: 0, hpPct: 0, ad: 0, speed: 0, armor: 0, mana: 0, ap: 0, crit: 0 };
  const own = new Set<string>();
  for (const [id, tier] of tiers) {
    const { team, members } = TRAITS[id].tiers[tier - 1];
    const mine = UNITS[def].traits?.includes(id) ?? false;
    if (mine) own.add(id);
    for (const b of [team, mine ? members : undefined]) for (const [k, v] of Object.entries(b ?? {})) bonus[k as keyof TraitBonus] += v;
  }
  return { bonus, own };
}

function spawn(team: Team, side: 0 | 1, firstId: number, tiers: Map<string, number>, rand: Rng): Live[] {
  const loot = COMPLETED_IDS.filter((x) => x !== 'thief');
  return team.units.filter((u) => u.slot >= 9).map((u, i) => {
    const own = u.slot - 9 + 4 * COLS;
    const t = traitBonus(u.def, tiers);
    // Tolvajkesztyű: minden harcban két véletlen kész tárgy
    const worn = u.items.flatMap((it) => (it === 'thief' ? ['thief', loot[Math.floor(rand() * loot.length)], loot[Math.floor(rand() * loot.length)]] : [it]));
    return create(u, firstId + i, side, side ? CELLS - 1 - own : own, team.power ?? 1, t.bonus, t.own, worn);
  });
}

const snapshot = ({ id, def, star, items, side, cell, hp, maxHp, mana, maxMana }: Live): Fighter =>
  ({ id, def, star, items, side, cell, hp, maxHp, mana, maxMana });

/** Lejátssza a teljes harcot, és eseménylistát ad; a kliens csak visszajátssza. */
export function simulate(a: Team, b: Team, seed: number): Omit<Battle, 'id' | 'startAt'> {
  const rand = rng(seed);
  const tiers = [traitTiers(a), traitTiers(b)];
  const left = spawn(a, 0, 0, tiers[0], rand);
  const all = [...left, ...spawn(b, 1, left.length, tiers[1], rand)];
  const augs = [new Set(a.augments ?? []), new Set(b.augments ?? [])];
  const has = (side: number, id: string) => augs[side].has(id);
  const events: BattleEvent[] = [];
  const proc = (u: Live, id: string) => events.push({ t, k: 'aug', u: u.id, id });
  let t = 0;
  // Az augmentek alapértékei még a kezdőállapot előtt, hogy a kliens a valódi életerőt lássa.
  for (const u of all) {
    const side = u.side;
    if (has(side, 'energiaital')) {
      u.speed *= 1 + AUG_FX.energySpeed;
      u.hp = u.maxHp = Math.round(u.maxHp * (1 - AUG_FX.energyHp));
    }
    if (has(side, 'szundi')) { u.speed *= 1 + AUG_FX.szundiSpeed; u.armor += AUG_FX.szundiArmor; }
    if (has(side, 'aimassist')) { u.crit += AUG_FX.aimCrit; if (u.range > 1) u.range++; }
  }
  for (const side of [0, 1] as const) {
    if (!has(side, 'kapitany')) continue;
    const team = all.filter((u) => u.side === side);
    const captain = [...team].sort((x, y) => y.items.length - x.items.length || UNITS[y.def].cost - UNITS[x.def].cost || y.star - x.star)[0];
    for (const u of team) {
      if (u !== captain) { if (u.maxMana) u.mana = Math.min(u.maxMana, u.mana + AUG_FX.captainMana); continue; }
      u.hp = u.maxHp = Math.round(u.maxHp * (1 + AUG_FX.captainHp));
      u.ad *= 1 + AUG_FX.captainAd;
      u.baseAd *= 1 + AUG_FX.captainAd;
      u.ap += AUG_FX.captainAd;
    }
  }
  const fighters = all.map(snapshot);
  // Véletlen cselekvési sorrend, hogy egyik oldal se kapjon állandó előnyt.
  const order = all.map((u) => [rand(), u] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  let pending: { at: number; run: () => void }[] = [];
  // DESH átjár a többieken, ezért nem foglal helyet.
  const occupied = new Set(all.filter((u) => !UNITS[u.def].roams).map((u) => u.cell));

  const alive = (side: number) => all.filter((u) => u.side === side && u.hp > 0).length;
  const later = (ms: number, run: () => void) => pending.push({ at: t + ms, run });
  const canHit = (e: Live) => e.hp > 0 && e.hidden <= t;
  /** Elérhető ellenfelek, a legközelebbivel kezdve. */
  const enemies = (u: Live) => order.filter((e) => e.side !== u.side && canHit(e))
    .sort((x, y) => distance(u.cell, x.cell) - distance(u.cell, y.cell));
  const allies = (u: Live) => order.filter((e) => e.side === u.side && e.hp > 0);

  function die(v: Live) {
    if (!UNITS[v.def].roams) occupied.delete(v.cell);
    events.push({ t, k: 'die', u: v.id });
  }
  function stun(v: Live, ms: number) {
    // Higanyezüst: az első 14 mp-ben nem kábítható
    if (v.fx.has('quicksilver') && t < 14_000) return;
    // Pótvizsga: az ellenfél augmentje meghosszabbítja
    if (has(1 - v.side, 'potvizsga')) ms = Math.round((ms * AUG_FX.examStun) / STEP) * STEP;
    v.stunned = Math.max(v.stunned, t + ms);
    events.push({ t, k: 'stun', u: v.id, d: ms });
  }
  function shield(v: Live, n: number) {
    v.shield += Math.round(n);
    events.push({ t, k: 'shield', u: v.id, n: Math.round(n) });
  }
  function heal(u: Live, amount: number) {
    if (u.hp <= 0) return;
    const n = Math.min(u.maxHp - u.hp, Math.round(amount * (u.woundUntil > t ? 0.67 : 1)));
    if (n <= 0) return;
    u.hp += n;
    events.push({ t, k: 'heal', u: u.id, hp: u.hp, n });
  }
  function burn(from: Live, v: Live, ms: number) {
    v.burnUntil = Math.max(v.burnUntil, t + ms);
    v.burnDps = Math.max(v.burnDps, v.maxHp * 0.01);
    v.burnFrom = from;
    v.woundUntil = Math.max(v.woundUntil, t + ms);
  }
  function titan(x: Live) {
    if (!x.fx.has('titans') || (x.stacks.titans ?? 0) >= 25) return;
    x.stacks.titans = (x.stacks.titans ?? 0) + 1;
    x.ad += x.baseAd * 0.02;
    x.ap += 0.02;
    if (x.stacks.titans === 25) { x.armor += 20; x.mr += 20; }
  }

  /** Egyszeri, életerőhöz kötött tárgyhatások és jellegek, sebződés után. */
  function wounded(u: Live, v: Live) {
    if (v.hp <= 0) {
      die(v);
      if (u.traits.has('rapsztar')) u.speed += UNITS[u.def].speed * TRAIT_FX.rapsztarPerKill;
      if (u.fx.has('striker')) u.amp += 0.05;
      return;
    }
    const once = (item: string, below: number, run: () => void) => {
      if (v.fx.has(item) && !v.used.has(item) && v.hp < v.maxHp * below) { v.used.add(item); run(); }
    };
    once('edgeofnight', 0.6, () => { v.hidden = t + 500; v.stunned = 0; v.speed *= 1.15; v.target = null; });
    once('sterak', 0.6, () => { shield(v, v.maxHp * 0.4); v.ad *= 1.35; });
    once('bloodthirster', 0.4, () => shield(v, v.maxHp * 0.25));
    once('protectorsvow', 0.4, () => { shield(v, v.maxHp * 0.25); v.armor += 20; v.mr += 20; });
    if (v.traits.has('hazas') && !v.vowUsed && v.hp < v.maxHp * TRAIT_FX.hazasBelow) {
      v.vowUsed = true;
      heal(v, TRAIT_FX.hazasHeal[tiers[v.side].get('hazas')!]);
    }
    const augOnce = (id: string, below: number, run: () => void) => {
      if (has(v.side, id) && !v.used.has(id) && v.hp > 0 && v.hp < v.maxHp * below) { v.used.add(id); proc(v, id); run(); }
    };
    augOnce('lanykeres', AUG_FX.ringBelow, () => heal(v, AUG_FX.ringHeal));
    augOnce('raadas', AUG_FX.encoreBelow, () => {
      v.hidden = t + AUG_FX.encoreMs;
      v.target = null;
      heal(v, v.maxHp * AUG_FX.encoreHeal);
    });
    // Tövismellény: megütve visszaszúr a mellette állóknak
    if (v.fx.has('bramble') && v.brambleReady <= t) {
      v.brambleReady = t + 2000;
      for (const e of enemies(v)) if (distance(e.cell, v.cell) <= 1) hit(v, e, 100, false);
    }
  }

  /** A sebzés útja: erősítés, ellenállás, pajzs, életerő. Visszaadja a ténylegesen okozott sebzést. */
  function deal(u: Live, v: Live, raw: number, magic: boolean, crit: boolean) {
    let amount = raw * (1 + u.amp);
    if (u.fx.has('giantslayer') && v.maxHp > TANK_HP) amount *= 1.25;
    if (crit && v.fx.has('bramble')) amount /= CRIT;
    const resist = magic ? v.mr * (v.mrShred > t ? 0.5 : 1) : v.armor * (v.armorShred > t ? 0.7 : 1);
    amount *= 100 / (100 + Math.max(0, resist));
    if (v.fx.has('steadfast')) amount *= v.hp > v.maxHp / 2 ? 0.85 : 0.92;
    let dmg = Math.max(1, Math.round(amount));
    const absorbed = Math.min(v.shield, dmg);
    v.shield -= absorbed;
    dmg = Math.min(v.hp, dmg - absorbed);
    v.hp -= dmg;
    const dealt = dmg + absorbed;
    if (u.omnivamp) heal(u, dealt * u.omnivamp);
    if (u.fx.has('gunblade')) {
      const low = allies(u).sort((x, y) => x.hp / x.maxHp - y.hp / y.maxHp)[0];
      if (low) heal(low, dealt * 0.2);
    }
    titan(u);
    titan(v);
    return dealt;
  }

  /** Képességsebzés: a varázsellenállás csökkenti. A Végtelen él és az Ékköves kesztyű kritikussá teheti. */
  function hit(u: Live, v: Live, amount: number, magic = true) {
    if (v.hp <= 0) return 0;
    const crit = magic && (u.fx.has('infinity') || u.fx.has('jeweled')) && rand() < u.crit;
    const dmg = deal(u, v, amount * (crit ? CRIT : 1), magic, crit);
    events.push({ t, k: 'hit', u: u.id, v: v.id, hp: v.hp, dmg });
    if (magic && u.fx.has('voidstaff')) v.mrShred = Math.max(v.mrShred, t + 3000);
    if (magic && u.fx.has('morello')) burn(u, v, 10_000);
    wounded(u, v);
    return dmg;
  }

  /** Az első lépés a legrövidebb úton egy olyan cella felé, ahonnan a célpont elérhető. */
  function stepToward(u: Live, target: Live) {
    const from = new Map<number, number>([[u.cell, -1]]);
    const queue = [u.cell];
    for (let i = 0; i < queue.length; i++) {
      let c = queue[i];
      if (c !== u.cell && distance(c, target.cell) <= u.range) {
        while (from.get(c) !== u.cell) c = from.get(c)!;
        return c;
      }
      // A két oldal tükrözött sorrendben néz körül, különben az egyik előnyben lenne.
      for (const n of u.side ? NEIGHBORS[c].toReversed() : NEIGHBORS[c]) {
        if (from.has(n) || occupied.has(n)) continue;
        from.set(n, c);
        queue.push(n);
      }
    }
    return null;
  }

  /** DESH: folyamatosan járkál, és akin átmegy a kukával, attól életerőt szív. */
  function roam(u: Live) {
    if (u.goal < 0 || u.goal === u.cell) {
      const others = enemies(u).filter((e) => e.cell !== u.cell);
      u.goal = others.length ? others[Math.floor(rand() * others.length)].cell : NEIGHBORS[u.cell][Math.floor(rand() * NEIGHBORS[u.cell].length)];
    }
    const near = Math.min(...NEIGHBORS[u.cell].map((c) => distance(c, u.goal)));
    const options = NEIGHBORS[u.cell].filter((c) => distance(c, u.goal) === near);
    u.cell = options[Math.floor(rand() * options.length)];
    const d = Math.round((SKILL.deshStep[0] + (SKILL.deshStep[1] - SKILL.deshStep[0]) * (u.hp / u.maxHp)) / STEP) * STEP;
    u.busy = t + d;
    events.push({ t, k: 'move', u: u.id, cell: u.cell, d });
    later(d, () => {
      if (u.hp <= 0) return;
      for (const e of enemies(u).filter((x) => x.cell === u.cell)) heal(u, hit(u, e, SKILL.deshLeech[u.star] * u.ap) * SKILL.deshHeal);
    });
  }

  /** Hexa közepe sík koordinátában (sorok eltolva), a hullám sávjához. */
  const point = (c: number) => {
    const r = Math.floor(c / COLS);
    return [(c % COLS) + (r % 2 ? 0.5 : 0), r * 0.87] as const;
  };
  /** Aqua hulláma: a célpont felé egy sávban végigsöpör, mindenkit megsebez és hátralök. */
  function wave(u: Live, target: Live) {
    const [ox, oy] = point(u.cell);
    const [tx, ty] = point(target.cell);
    const len = Math.hypot(tx - ox, ty - oy) || 1;
    const dx = (tx - ox) / len, dy = (ty - oy) / len;
    events.push({ t, k: 'wave', u: u.id, cell: u.cell, to: target.cell, d: SKILL.waveLength * SKILL.waveStepMs });
    for (const e of enemies(u)) {
      const [ex, ey] = point(e.cell);
      const along = (ex - ox) * dx + (ey - oy) * dy;
      const side = Math.abs((ex - ox) * dy - (ey - oy) * dx);
      if (along <= 0 || along > SKILL.waveLength || side > SKILL.waveWidth) continue;
      later(Math.round((along * SKILL.waveStepMs) / STEP) * STEP, () => {
        if (!canHit(e)) return;
        hit(u, e, SKILL.waveDamage[u.star] * u.ap);
        if (e.hp <= 0) return;
        // Elsodorja: a hullám irányába lép, amíg van szabad hely
        const roams = UNITS[e.def].roams;
        let cell = e.cell;
        for (let i = 0; i < SKILL.wavePush; i++) {
          const [cx, cy] = point(cell);
          const next = NEIGHBORS[cell].filter((c) => roams || !occupied.has(c))
            .map((c) => [c, (point(c)[0] - cx) * dx + (point(c)[1] - cy) * dy] as const).sort((a, b) => b[1] - a[1])[0];
          if (!next || next[1] < 0.4) break;
          cell = next[0];
        }
        if (cell !== e.cell) {
          if (!roams) { occupied.delete(e.cell); occupied.add(cell); }
          e.cell = cell;
          events.push({ t, k: 'move', u: e.id, cell, d: SKILL.wavePushMs });
        }
        stun(e, SKILL.waveStunMs);
      });
    }
  }

  function cast(u: Live, target: Live) {
    const s = u.star;
    const ability = UNITS[u.def].ability!;
    u.mana = 0;
    u.casts++;
    if (u.traits.has('koldus') && u.donations < TRAIT_FX.koldusMax) {
      u.donations++;
      events.push({ t, k: 'gold', u: u.id, n: 1 });
    }
    // Aim Assist: a megjelölt célpontok előre megvannak, mert a lövések ideje a számuktól függ.
    const marked = ability === 'aim' ? enemies(u).slice(0, SKILL.aimTargets) : [];
    const d = ability === 'heal' ? SKILL.healMs : ability === 'dance' ? SKILL.danceMs[s] : ability === 'key' ? SKILL.keyMs
      : ability === 'aim' ? SKILL.aimMarkMs + marked.length * SKILL.aimGapMs : ability === 'wave' ? SKILL.waveCastMs : 400;
    u.busy = t + d;
    events.push({ t, k: 'cast', u: u.id, d, ability });
    if (u.fx.has('nashor')) u.hasteUntil = t + 5000;
    // Ionikus szikra: a közelében varázsolni fáj
    for (const e of enemies(u)) if (e.fx.has('ionic') && distance(e.cell, u.cell) <= 2) hit(e, u, u.maxMana * 1.6);
    if (u.hp <= 0) return;
    const throwAt = (v: Live, look: ThrowLook, land: () => void, fly = 250 + distance(u.cell, v.cell) * 130) => {
      events.push({ t, k: 'throw', u: u.id, v: v.id, d: fly, look });
      later(fly, land);
    };
    if (ability === 'charm') {
      const v = enemies(u)[0];
      if (v) throwAt(v, 'charm', () => { if (canHit(v)) stun(v, STUN_MS[s]); });
    } else if (ability === 'coin') {
      events.push({ t, k: 'gold', u: u.id, n: 1 + Math.floor(rand() * 3) });
    } else if (ability === 'caps') {
      for (const v of enemies(u).slice(0, 3)) throwAt(v, 'cap', () => {
        if (!canHit(v)) return;
        events.push({ t, k: 'dot', u: v.id, d: SKILL.capTicks * SKILL.capTickMs });
        for (let i = 1; i <= SKILL.capTicks; i++) later(i * SKILL.capTickMs, () => hit(u, v, (SKILL.capDamage[s] * u.ap) / SKILL.capTicks));
      });
    } else if (ability === 'kick') {
      throwAt(target, 'bigball', () => {
        const at = target.cell;
        for (const e of enemies(u)) if (distance(e.cell, at) <= 1) hit(u, e, SKILL.kickDamage[s] * u.ap);
      });
    } else if (ability === 'heal') {
      // Gyógyulás közben foglalt, tehát nem üt, de őt üthetik.
      for (let i = 1; i <= 4; i++) later((i * SKILL.healMs) / 4, () => heal(u, (SKILL.healAmount[s] * u.ap) / 4));
    } else if (ability === 'dance') {
      u.hidden = t + d;
      for (let i = 1; i <= 4; i++) later((i * d) / 4, () => heal(u, (u.maxHp * SKILL.danceHeal[s]) / 4));
    } else if (ability === 'quiz') {
      // Röpdolgozat: aki a sebzés után a határ alá kerül, megbukik és elkábul.
      for (const v of enemies(u).slice(0, SKILL.quizTargets)) throwAt(v, 'paper', () => {
        if (!canHit(v)) return;
        hit(u, v, SKILL.quizDamage[s] * u.ap);
        if (v.hp <= 0 || v.hp >= v.maxHp * SKILL.quizFail) return;
        stun(v, SKILL.quizStunMs);
      });
    } else if (ability === 'key') {
      // Borgi 5 mp-ig maga körül pörgeti a kulcsot: közben nem üt és nem lép, de a mellette állókat sebzi.
      const ticks = SKILL.keyMs / SKILL.keyTickMs;
      events.push({ t, k: 'spin', u: u.id, cell: u.cell, d: SKILL.keyMs });
      for (let i = 1; i <= ticks; i++) later(i * SKILL.keyTickMs, () => {
        if (u.hp <= 0) return;
        for (const e of enemies(u)) if (distance(e.cell, u.cell) <= 1) hit(u, e, (SKILL.keyDamage[s] * u.ap) / ticks);
      });
    } else if (ability === 'aim') {
      // Aim Assist: jelölőt rak az ellenfelekre, aztán sorban végiglő rajtuk.
      for (const v of marked) events.push({ t, k: 'mark', u: u.id, v: v.id, d: d });
      marked.forEach((v, i) => later(SKILL.aimMarkMs + i * SKILL.aimGapMs, () => {
        if (u.hp <= 0 || !canHit(v)) return;
        throwAt(v, 'aim', () => { if (canHit(v)) hit(u, v, SKILL.aimDamage[s] * u.ap); }, SKILL.aimFlyMs);
      }));
    } else if (ability === 'wave') {
      wave(u, target);
    } else if (u.casts === 1) {
      const free = Array.from({ length: CELLS }, (_, c) => c).filter((c) => !occupied.has(c))
        .sort((x, y) => distance(u.cell, x) - distance(u.cell, y) || distance(target.cell, x) - distance(target.cell, y));
      const dog = create({ uid: -1, def: 'hades', star: s, items: [], slot: 9 }, all.length, u.side, free[0], 1);
      dog.summoned = true;
      dog.busy = t + 500;
      occupied.add(dog.cell);
      all.push(dog);
      order.push(dog);
      fighters.push({ ...snapshot(dog), summoned: true });
      u.ad *= 1 + SKILL.hadesBuff[s];
      u.ap *= 1 + SKILL.hadesBuff[s];
      u.hp += SKILL.hadesHp[s];
      u.maxHp += SKILL.hadesHp[s];
      events.push({ t, k: 'spawn', u: dog.id }, { t, k: 'buff', u: u.id, hp: u.hp, maxHp: u.maxHp });
    } else {
      throwAt(target, 'bolt', () => { if (canHit(target)) hit(u, target, SKILL.boltDamage[s] * u.ap); });
    }
  }

  /** Másodpercenkénti tárgyhatások. */
  function everySecond() {
    for (const u of order) {
      if (u.hp <= 0) continue;
      if (u.burnUntil >= t && u.burnFrom) hit(u.burnFrom, u, u.burnDps, false);
      if (u.hp <= 0) continue;
      const even = t % 2000 === 0;
      if (u.fx.has('archangel') && t % 5000 === 0) u.ap += 0.2;
      if (u.fx.has('spiritvisage') && even) heal(u, (u.maxHp - u.hp) * 0.06);
      if (u.fx.has('dragonclaw') && even) heal(u, u.maxHp * 0.025);
      if (u.fx.has('adaptive') && u.range > 1 && u.maxMana) u.mana = Math.min(u.maxMana, u.mana + 2);
      if (u.fx.has('quicksilver') && even && t <= 14_000) u.speed *= 1.03;
      if (u.fx.has('crownguard') && t === 8000) { u.shield = 0; u.ap += 0.35; }
      if (u.fx.has('sunfire') && even) {
        const e = enemies(u).find((x) => distance(x.cell, u.cell) <= 2);
        if (e) burn(u, e, 3000);
      }
      if (u.fx.has('gargoyle')) {
        const n = order.filter((e) => e.side !== u.side && e.hp > 0 && e.target === u).length;
        u.armor += (n - u.gargoyle) * 10;
        u.mr += (n - u.gargoyle) * 10;
        u.gargoyle = n;
      }
      // Ionikus szikra és Kiegyenlítő lepel: a közeli ellenfelek gyengébbek
      const aura = u.fx.has('ionic') || (u.fx.has('evenshroud') && t <= 10_000);
      if (aura) for (const e of enemies(u)) if (distance(e.cell, u.cell) <= 2) {
        e.mrShred = Math.max(e.mrShred, t + 1100);
        if (u.fx.has('evenshroud')) e.armorShred = Math.max(e.armorShred, t + 1100);
      }
    }
  }

  // Harc eleji tárgyhatások
  for (const u of all) {
    if (u.fx.has('crownguard')) shield(u, u.maxHp * 0.25);
    if (u.fx.has('adaptive') && u.range <= 1) { u.armor += 25; u.mr += 25; }
  }

  // Celeb: a harc elején a rajongók miatt a legközelebbi ellenfelek elkábulnak.
  for (const side of [0, 1] as const) {
    const celeb = tiers[side].has('celeb') && order.find((u) => u.side === side && u.traits.has('celeb'));
    if (!celeb) continue;
    for (const v of enemies(celeb).slice(0, TRAIT_FX.celebTargets)) stun(v, TRAIT_FX.celebStunMs);
  }

  // Piros lap: a bíró mindkét csapat legdrágább egységét kiállítja egy időre.
  const priciest = (side: number) => order.filter((u) => u.side === side && u.hp > 0)
    .sort((x, y) => UNITS[y.def].cost - UNITS[x.def].cost || y.star - x.star)[0];
  for (const side of [0, 1] as const) {
    if (!has(side, 'piroslap')) continue;
    for (const [v, ms] of [[priciest(1 - side), AUG_FX.redCardMs], [priciest(side), AUG_FX.redCardSelfMs]] as const) {
      if (!v) continue;
      proc(v, 'piroslap');
      stun(v, ms);
    }
  }
  // Szundi gomb: a csapat átalussza a harc elejét.
  for (const u of all) if (has(u.side, 'szundi')) {
    u.busy = Math.max(u.busy, AUG_FX.szundiMs);
    events.push({ t, k: 'stun', u: u.id, d: AUG_FX.szundiMs });
  }
  for (const side of [0, 1] as const) {
    const first = has(side, 'szundi') && all.find((u) => u.side === side);
    if (first) proc(first, 'szundi');
  }

  // A4-es lap követő: lemásolja a csapat legerősebbjét.
  for (const u of all) {
    if (!u.traits.has('a4')) continue;
    const best = all.filter((x) => x.side === u.side && x !== u).sort((x, y) => y.ad - x.ad)[0];
    if (best) { u.ad = Math.max(u.ad, best.ad); u.baseAd = Math.max(u.baseAd, u.ad); u.armor = Math.max(u.armor, best.armor); }
  }
  // Mászó: a harc elején átmászik az ellenfél leghátsó egysége mellé.
  for (const u of order) {
    if (!u.traits.has('maszo')) continue;
    const far = enemies(u).at(-1);
    const spot = far && NEIGHBORS[far.cell].filter((c) => !occupied.has(c)).sort((x, y) => distance(u.cell, y) - distance(u.cell, x))[0];
    if (spot === undefined) continue;
    occupied.delete(u.cell);
    occupied.add(spot);
    u.cell = spot;
    u.busy = Math.max(u.busy, TRAIT_FX.maszoMs);
    events.push({ t, k: 'move', u: u.id, cell: spot, d: TRAIT_FX.maszoMs });
  }

  /** Gazdaggyerek (2): apuci autója a pálya széléről sorra elüti az ellenfeleket, aztán kihajt. */
  function daddy(side: 0 | 1) {
    const kid = order.find((u) => u.side === side && u.traits.has('gazdag'));
    if (kid) drive(kid, undefined, (e) => {
      hit(kid, e, TRAIT_FX.carDamage);
      if (e.hp > 0) stun(e, TRAIT_FX.carStunMs);
    });
  }
  /** Kukásautó '22: aki a sebzés után is a határ alatt van, azt elszállítja. */
  function truck(side: 0 | 1) {
    const owner = order.find((u) => u.side === side && u.hp > 0 && !u.summoned);
    if (owner) drive(owner, 'truck', (e) => {
      hit(owner, e, AUG_FX.truckDamage);
      if (e.hp <= 0 || e.hp >= e.maxHp * AUG_FX.truckExecute) return;
      events.push({ t, k: 'hit', u: owner.id, v: e.id, hp: 0, dmg: e.hp });
      e.hp = 0;
      e.shield = 0;
      wounded(owner, e);
    });
  }
  /** Egy jármű a pálya széléről sorra végigmegy az ellenfeleken, aztán kihajt; mindenkit egyszer ér el. */
  function drive(kid: Live, look: 'truck' | undefined, run: (e: Live) => void) {
    const side = kid.side;
    const targets = order.filter((e) => e.side !== side && canHit(e));
    if (!targets.length) return;
    const col = (c: number) => c % COLS;
    const row = (c: number) => Math.floor(c / COLS);
    const first = targets.sort((x, y) => Math.min(col(x.cell), 6 - col(x.cell)) - Math.min(col(y.cell), 6 - col(y.cell)))[0];
    let cur = row(first.cell) * COLS + (col(first.cell) < 3 ? 0 : COLS - 1);
    const path = [cur];
    const walk = (goal: number) => {
      while (cur !== goal) {
        const near = Math.min(...NEIGHBORS[cur].map((c) => distance(c, goal)));
        cur = NEIGHBORS[cur].find((c) => distance(c, goal) === near)!;
        path.push(cur);
      }
    };
    const left = new Set(targets.map((e) => e.cell));
    while (left.size) {
      const next = [...left].sort((a, b) => distance(cur, a) - distance(cur, b))[0];
      walk(next);
      left.delete(next);
    }
    // Kihajt a legközelebbi oldalszélen.
    walk(row(cur) * COLS + (col(cur) < 3 ? 0 : COLS - 1));
    const step = TRAIT_FX.carStepMs;
    events.push({ t, k: 'car', u: kid.id, side, path, step, ...(look ? { look } : {}) });
    const runOver = new Set<Live>();
    // A kliens két hexányi pályán kívüli úttal kezd, ezért az első cellához 2 lépés kell.
    path.forEach((cell, i) => later((i + 2) * step, () => {
      for (const e of enemies(kid)) {
        if (runOver.has(e) || distance(e.cell, cell) > 1) continue;
        runOver.add(e);
        run(e);
      }
    }));
  }

  for (; t < LIMIT && alive(0) && alive(1); t += STEP) {
    if (t === TRAIT_FX.carAt) for (const side of [0, 1] as const) if ((tiers[side].get('gazdag') ?? 0) >= 2) daddy(side);
    if (t === AUG_FX.truckAt) for (const side of [0, 1] as const) if (has(side, 'kukasauto')) truck(side);
    // Gazdaggyerek (1): egyedül időnként aranyat dob.
    if (t > 0 && t % TRAIT_FX.gazdagGoldMs === 0) for (const u of order) {
      if (u.hp > 0 && u.traits.has('gazdag') && tiers[u.side].get('gazdag') === 1) events.push({ t, k: 'gold', u: u.id, n: 1 });
    }
    // Discord: másodpercenként mana
    if (t > 0 && t % 1000 === 0) for (const u of order) if (u.hp > 0 && u.maxMana && u.traits.has('discord')) u.mana = Math.min(u.maxMana, u.mana + TRAIT_FX.discordMana);
    // Discord Nitro: az egész csapatnak
    if (t > 0 && t % 1000 === 0) for (const u of order) if (u.hp > 0 && u.maxMana && has(u.side, 'nitro')) u.mana = Math.min(u.maxMana, u.mana + AUG_FX.nitroMana);
    // Paks II: mindenki sugároz a szomszédos ellenfelekre
    if (t > 0 && t % TRAIT_FX.radTickMs === 0) for (const u of order) {
      if (u.hp <= 0 || !has(u.side, 'paks2')) continue;
      for (const e of enemies(u)) if (distance(u.cell, e.cell) <= 1) hit(u, e, AUG_FX.paksDamage);
    }
    // Paksi pacek: sugárzás a közelben állókra
    if (t > 0 && t % TRAIT_FX.radTickMs === 0) for (const u of order) {
      if (u.hp <= 0 || !u.traits.has('paksi')) continue;
      for (const e of enemies(u)) if (distance(u.cell, e.cell) <= TRAIT_FX.radRange) hit(u, e, TRAIT_FX.radDamage * u.ap);
    }
    if (t > 0 && t % 1000 === 0) everySecond();
    const due = pending.filter((p) => p.at <= t);
    pending = pending.filter((p) => p.at > t);
    for (const p of due) p.run();
    const rage = t >= OVERTIME ? 1 + Math.floor((t - OVERTIME) / 1000 + 1) * 0.1 : 1;
    for (const u of [...order]) {
      if (u.hp <= 0 || u.stunned > t || u.busy > t) continue;
      if (UNITS[u.def].roams) { roam(u); continue; }
      if (!u.target || !canHit(u.target) || distance(u.cell, u.target.cell) > u.range) u.target = enemies(u)[0] ?? null;
      const target = u.target;
      if (!target) continue;
      if (u.maxMana && u.mana >= u.maxMana) { cast(u, target); continue; }
      if (distance(u.cell, target.cell) > u.range) {
        const next = stepToward(u, target);
        if (next === null) continue;
        occupied.delete(u.cell);
        occupied.add(next);
        u.cell = next;
        u.busy = t + MOVE_MS;
        events.push({ t, k: 'move', u: u.id, cell: next, d: MOVE_MS });
        continue;
      }
      if (u.ready > t) continue;
      u.ready = t + 1000 / (u.speed * rage * (u.hasteUntil > t ? 1.6 : 1));
      const crit = rand() < u.crit;
      // Casino: jackpot vagy bebukás
      const luck = u.traits.has('casino') ? rand() : 1;
      const bet = luck < TRAIT_FX.casinoJackpot ? 3 : luck < TRAIT_FX.casinoJackpot + TRAIT_FX.casinoBust ? 0.5 : 1;
      if (u.traits.has('scammer') && target.maxMana) {
        const stolen = Math.min(target.mana, TRAIT_FX.scamMana);
        target.mana -= stolen;
        if (u.maxMana) u.mana = Math.min(u.maxMana, u.mana + stolen);
      }
      const dmg = deal(u, target, u.ad * rage * (crit ? CRIT : 1) * bet, false, crit);
      if (u.maxMana) u.mana = Math.min(u.maxMana, u.mana + MANA_PER_ATTACK + (u.fx.has('shojin') ? 5 : 0));
      // Támadáskor ható tárgyak
      if (u.fx.has('guinsoo')) u.speed *= 1.05;
      if (u.fx.has('kraken') && (u.stacks.kraken ?? 0) < 15) { u.stacks.kraken = (u.stacks.kraken ?? 0) + 1; u.ad += u.baseAd * 0.03; }
      if (u.fx.has('redbuff')) burn(u, target, 5000);
      if (u.fx.has('lastwhisper')) target.armorShred = Math.max(target.armorShred, t + 3000);
      events.push({ t, k: 'atk', u: u.id, v: target.id, hp: target.hp, mana: u.mana, crit, dmg });
      wounded(u, target);
    }
  }
  // SeeMTA: a túlélők a harc végén eladnak egy-egy kocsit.
  for (const u of order) if (u.hp > 0 && u.traits.has('seemta')) events.push({ t, k: 'gold', u: u.id, n: TRAIT_FX.seemtaGold });
  const [l, r] = [alive(0), alive(1)];
  const winner = l && !r ? 0 : r && !l ? 1 : null;
  // Az idézett kutya harcol, de a vesztes játékost nem sebzi.
  const count = (side: number) => all.filter((u) => u.side === side && u.hp > 0 && !u.summoned).length;
  return { fighters, events, duration: t, winner, survivors: winner === null ? Math.max(count(0), count(1)) : count(winner) };
}
