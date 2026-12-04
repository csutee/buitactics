import {
  COLS, ITEMS, MANA_PER_ATTACK, SKILL, STAR_AD, STAR_HP, STUN_MS, TRAITS, TRAIT_FX, UNITS, activeTraits,
  type Battle, type BattleEvent, type Fighter, type TraitBonus, type Unit,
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
  ad: number; ap: number; speed: number; range: number; armor: number; crit: number;
  ready: number; busy: number; stunned: number; hidden: number; target: Live | null;
  summoned: boolean; casts: number; goal: number;
  /** A saját, bekapcsolt jellegei. */
  traits: Set<string>; vowUsed: boolean; donations: number;
};
export type Team = { units: Unit[]; power?: number };

function create(u: Unit, id: number, side: 0 | 1, cell: number, power: number, bonus: TraitBonus = {}, traits = new Set<string>()): Live {
  const d = UNITS[u.def];
  const sum = (k: 'hp' | 'ad' | 'speed' | 'armor' | 'mana' | 'crit') => u.items.reduce((n, it) => n + (ITEMS[it][k] ?? 0), 0) + (bonus[k] ?? 0);
  const hp = Math.round((d.hp * STAR_HP[u.star] * power + sum('hp')) * (1 + (bonus.hpPct ?? 0)));
  return {
    id, def: u.def, star: u.star, items: u.items, side, cell,
    hp, maxHp: hp, mana: d.mana ? Math.min(d.mana, sum('mana')) : 0, maxMana: d.mana,
    ad: d.ad * STAR_AD[u.star] * power * (1 + sum('ad')), ap: 1 + (bonus.ap ?? 0), speed: d.speed * (1 + sum('speed')),
    range: d.range, armor: d.armor + sum('armor'), crit: 0.25 + sum('crit'),
    ready: 0, busy: 0, stunned: 0, hidden: 0, target: null, summoned: false, casts: 0, goal: -1,
    traits, vowUsed: false, donations: 0,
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

function spawn(team: Team, side: 0 | 1, firstId: number, tiers: Map<string, number>): Live[] {
  return team.units.filter((u) => u.slot >= 9).map((u, i) => {
    const own = u.slot - 9 + 4 * COLS;
    const t = traitBonus(u.def, tiers);
    return create(u, firstId + i, side, side ? CELLS - 1 - own : own, team.power ?? 1, t.bonus, t.own);
  });
}

const snapshot = ({ id, def, star, items, side, cell, hp, maxHp, mana, maxMana }: Live): Fighter =>
  ({ id, def, star, items, side, cell, hp, maxHp, mana, maxMana });

/** Lejátssza a teljes harcot, és eseménylistát ad; a kliens csak visszajátssza. */
export function simulate(a: Team, b: Team, seed: number): Omit<Battle, 'id' | 'startAt'> {
  const rand = rng(seed);
  const tiers = [traitTiers(a), traitTiers(b)];
  const left = spawn(a, 0, 0, tiers[0]);
  const all = [...left, ...spawn(b, 1, left.length, tiers[1])];
  const fighters = all.map(snapshot);
  // Véletlen cselekvési sorrend, hogy egyik oldal se kapjon állandó előnyt.
  const order = all.map((u) => [rand(), u] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  const events: BattleEvent[] = [];
  let pending: { at: number; run: () => void }[] = [];
  // DESH átjár a többieken, ezért nem foglal helyet.
  const occupied = new Set(all.filter((u) => !UNITS[u.def].roams).map((u) => u.cell));
  let t = 0;

  const alive = (side: number) => all.filter((u) => u.side === side && u.hp > 0).length;
  const later = (ms: number, run: () => void) => pending.push({ at: t + ms, run });
  const canHit = (e: Live) => e.hp > 0 && e.hidden <= t;
  /** Elérhető ellenfelek, a legközelebbivel kezdve. */
  const enemies = (u: Live) => order.filter((e) => e.side !== u.side && canHit(e))
    .sort((x, y) => distance(u.cell, x.cell) - distance(u.cell, y.cell));

  function die(v: Live) {
    if (!UNITS[v.def].roams) occupied.delete(v.cell);
    events.push({ t, k: 'die', u: v.id });
  }
  /** Sebzés utáni jellegek: Rapsztár öléskor gyorsul, a Házas egyszer visszagyógyul. */
  function damaged(u: Live, v: Live) {
    if (v.hp <= 0) {
      die(v);
      if (u.traits.has('rapsztar')) u.speed += UNITS[u.def].speed * TRAIT_FX.rapsztarPerKill;
    } else if (v.traits.has('hazas') && !v.vowUsed && v.hp < v.maxHp * TRAIT_FX.hazasBelow) {
      v.vowUsed = true;
      heal(v, TRAIT_FX.hazasHeal[tiers[v.side].get('hazas')!]);
    }
  }
  /** Képességsebzés: páncél nem csökkenti. */
  function hit(u: Live, v: Live, amount: number) {
    if (v.hp <= 0) return 0;
    const dmg = Math.min(v.hp, Math.max(1, Math.round(amount)));
    v.hp -= dmg;
    events.push({ t, k: 'hit', u: u.id, v: v.id, hp: v.hp, dmg });
    damaged(u, v);
    return dmg;
  }
  function heal(u: Live, amount: number) {
    if (u.hp <= 0) return;
    const n = Math.min(u.maxHp - u.hp, Math.round(amount));
    if (n <= 0) return;
    u.hp += n;
    events.push({ t, k: 'heal', u: u.id, hp: u.hp, n });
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

  function cast(u: Live, target: Live) {
    const s = u.star;
    const ability = UNITS[u.def].ability!;
    u.mana = 0;
    u.casts++;
    if (u.traits.has('koldus') && u.donations < TRAIT_FX.koldusMax) {
      u.donations++;
      events.push({ t, k: 'gold', u: u.id, n: 1 });
    }
    const d = ability === 'heal' ? SKILL.healMs : ability === 'dance' ? SKILL.danceMs[s] : ability === 'key' ? SKILL.keyMs : 400;
    u.busy = t + d;
    events.push({ t, k: 'cast', u: u.id, d, ability });
    const throwAt = (v: Live, look: 'charm' | 'cap' | 'bigball' | 'bolt' | 'paper', land: () => void) => {
      const fly = 150 + distance(u.cell, v.cell) * 90;
      events.push({ t, k: 'throw', u: u.id, v: v.id, d: fly, look });
      later(fly, land);
    };
    if (ability === 'charm') {
      const v = enemies(u)[0];
      throwAt(v, 'charm', () => {
        if (!canHit(v)) return;
        v.stunned = Math.max(v.stunned, t + STUN_MS[s]);
        events.push({ t, k: 'stun', u: v.id, d: STUN_MS[s] });
      });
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
        v.stunned = Math.max(v.stunned, t + SKILL.quizStunMs);
        events.push({ t, k: 'stun', u: v.id, d: SKILL.quizStunMs });
      });
    } else if (ability === 'key') {
      // Borgi 5 mp-ig maga körül pörgeti a kulcsot: közben nem üt és nem lép, de a mellette állókat sebzi.
      const ticks = SKILL.keyMs / SKILL.keyTickMs;
      events.push({ t, k: 'spin', u: u.id, cell: u.cell, d: SKILL.keyMs });
      for (let i = 1; i <= ticks; i++) later(i * SKILL.keyTickMs, () => {
        if (u.hp <= 0) return;
        for (const e of enemies(u)) if (distance(e.cell, u.cell) <= 1) hit(u, e, (SKILL.keyDamage[s] * u.ap) / ticks);
      });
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

  // Celeb: a harc elején a rajongók miatt a legközelebbi ellenfelek elkábulnak.
  for (const side of [0, 1] as const) {
    const celeb = tiers[side].has('celeb') && order.find((u) => u.side === side && u.traits.has('celeb'));
    if (!celeb) continue;
    for (const v of enemies(celeb).slice(0, TRAIT_FX.celebTargets)) {
      v.stunned = Math.max(v.stunned, TRAIT_FX.celebStunMs);
      events.push({ t, k: 'stun', u: v.id, d: TRAIT_FX.celebStunMs });
    }
  }

  // A4-es lap követő: lemásolja a csapat legerősebbjét.
  for (const u of all) {
    if (!u.traits.has('a4')) continue;
    const best = all.filter((x) => x.side === u.side && x !== u).sort((x, y) => y.ad - x.ad)[0];
    if (best) { u.ad = Math.max(u.ad, best.ad); u.armor = Math.max(u.armor, best.armor); }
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
    u.busy = TRAIT_FX.maszoMs;
    events.push({ t, k: 'move', u: u.id, cell: spot, d: TRAIT_FX.maszoMs });
  }

  for (; t < LIMIT && alive(0) && alive(1); t += STEP) {
    // Discord: másodpercenként mana
    if (t > 0 && t % 1000 === 0) for (const u of order) if (u.hp > 0 && u.maxMana && u.traits.has('discord')) u.mana = Math.min(u.maxMana, u.mana + TRAIT_FX.discordMana);
    // Paksi pacek: sugárzás a közelben állókra
    if (t > 0 && t % TRAIT_FX.radTickMs === 0) for (const u of order) {
      if (u.hp <= 0 || !u.traits.has('paksi')) continue;
      for (const e of enemies(u)) if (distance(u.cell, e.cell) <= TRAIT_FX.radRange) hit(u, e, TRAIT_FX.radDamage * u.ap);
    }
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
      u.ready = t + 1000 / (u.speed * rage);
      const crit = rand() < u.crit;
      // Casino: jackpot vagy bebukás
      const luck = u.traits.has('casino') ? rand() : 1;
      const bet = luck < TRAIT_FX.casinoJackpot ? 3 : luck < TRAIT_FX.casinoJackpot + TRAIT_FX.casinoBust ? 0.5 : 1;
      const dmg = Math.max(1, Math.round((u.ad * rage * (crit ? 1.4 : 1) * bet * 100) / (100 + target.armor)));
      if (u.traits.has('scammer') && target.maxMana) {
        const stolen = Math.min(target.mana, TRAIT_FX.scamMana);
        target.mana -= stolen;
        if (u.maxMana) u.mana = Math.min(u.maxMana, u.mana + stolen);
      }
      target.hp = Math.max(0, target.hp - dmg);
      if (u.maxMana) u.mana = Math.min(u.maxMana, u.mana + MANA_PER_ATTACK);
      events.push({ t, k: 'atk', u: u.id, v: target.id, hp: target.hp, mana: u.mana, crit, dmg });
      damaged(u, target);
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
