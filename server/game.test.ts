import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AUG_FX, LOOT, ITEMS, SKILL, pvePlanningMs, addItem, combine, TRAIT_FX, UNITS, activeTraits, interest, roundKind, streakGold, type Unit } from '../shared/game.ts';
import { simulate } from './combat.ts';
import { Game } from './game.ts';

const u = (def: string, star: number, slot: number, items: string[] = []): Unit => ({ uid: slot, def, star, slot, items });
const players = (humans: number, n = 8) =>
  Array.from({ length: n }, (_, i) => ({ id: i < humans ? i + 1 : null, name: `P${i}`, bot: i >= humans }));

test('a harc determinisztikus, és a mana ütésenként nő', () => {
  const a = { units: [u('soki', 1, 33), u('thommas', 1, 12)] };
  const b = { units: [u('thommas', 2, 12), u('soki', 1, 30)] };
  const r = simulate(a, b, 42);
  assert.deepEqual(r, simulate(a, b, 42));
  const first = r.events.find((e) => e.k === 'atk');
  assert.ok(first?.k === 'atk' && first.mana === 10);
});

test('Sóki 1/2/3 másodpercre kábít, a kábult egység nem cselekszik', () => {
  for (const star of [1, 2, 3]) {
    const { events } = simulate({ units: [u('soki', star, 33)] }, { units: [u('creep', 1, 12)], power: 3 }, 1);
    const stun = events.find((e) => e.k === 'stun')!;
    assert.ok(stun.k === 'stun' && stun.d === star * 1000);
    const acted = events.some((e) => 'u' in e && e.u === 1 && (e.k === 'atk' || e.k === 'move') && e.t >= stun.t && e.t < stun.t + stun.d);
    assert.equal(acted, false);
  }
});

test('Thommas 8 ütés után 1–3 aranyat ad', () => {
  const seen = new Set<number>();
  for (let seed = 0; seed < 40; seed++) {
    const { events } = simulate({ units: [u('thommas', 3, 12)] }, { units: [u('golem', 1, 12)], power: 4 }, seed);
    const i = events.findIndex((e) => e.k === 'gold');
    const g = events[i];
    if (g?.k !== 'gold') continue;
    assert.equal(events.slice(0, i).filter((e) => e.k === 'atk' && e.u === 0).length, 8);
    seen.add(g.n);
  }
  assert.deepEqual([...seen].sort(), [1, 2, 3]);
});

test('a két oldal esélye egyenlő', () => {
  const team = { units: [u('soki', 1, 33), u('thommas', 1, 12), u('thommas', 1, 10)] };
  let left = 0;
  for (let s = 0; s < 400; s++) if (simulate(team, team, s).winner === 0) left++;
  assert.ok(left > 150 && left < 250, `bal oldali győzelem: ${left}/400`);
});

test('kamat, streak és körök', () => {
  assert.deepEqual([9, 10, 50, 90].map(interest), [0, 1, 5, 5]);
  assert.deepEqual([2, 3, -4, 5, -6].map(streakGold), [0, 1, 1, 2, 3]);
  assert.deepEqual([[1, 1], [1, 4], [2, 1], [2, 4], [2, 7]].map(([s, r]) => roundKind(s, r)), ['carousel', 'pve', 'pvp', 'carousel', 'pve']);
});

test('teljes meccs lefut, mindenki külön helyezést kap', () => {
  for (const seed of [1, 2, 3]) {
    let now = 0;
    const g = new Game(players(0), seed, now);
    assert.equal(g.phase, 'carousel');
    while (!g.over && now < 3 * 3600_000) {
      g.tick((now += 100));
      for (const s of g.seats) {
        assert.equal(new Set(s.units.map((x) => x.slot)).size, s.units.length, 'két egység egy helyen');
        assert.ok(s.units.every((x) => x.slot >= 0 && x.slot < 37) && s.gold >= 0);
        assert.ok(s.units.filter((x) => x.slot >= 9).length <= s.level);
      }
    }
    assert.deepEqual(g.seats.map((s) => s.place).sort(), [1, 2, 3, 4, 5, 6, 7, 8]);
    console.log(`seed ${seed}: vége ${g.stage}-${g.round}, ${Math.round(now / 60000)} perc`);
  }
});

test('játékos műveletei: vétel, összevonás, lerakás, tárgy, eladás', () => {
  let now = 0;
  const g = new Game(players(1), 5, now);
  g.act(1, { type: 'walk', x: 0, z: 0 });
  while (g.phase === 'carousel') g.tick((now += 100));
  const s = g.seats[0];
  assert.equal(s.units.length, 1);
  assert.equal(s.units[0].items.length, 1);
  s.gold = 20;
  s.units = [];
  s.shop = ['soki', 'soki', 'soki', 'thommas', null];
  for (const i of [0, 1, 2, 3]) g.act(1, { type: 'buy', i });
  assert.deepEqual(s.units.map((x) => [x.def, x.star]), [['soki', 2], ['thommas', 1]]);
  const [soki, tom] = s.units;
  g.act(1, { type: 'move', uid: soki.uid, slot: 12 });
  assert.throws(() => g.act(1, { type: 'move', uid: tom.uid, slot: 13 }), /1 egység/);
  s.items = ['vest'];
  g.act(1, { type: 'item', i: 0, uid: soki.uid });
  assert.deepEqual(soki.items, ['vest']);
  while (g.phase === 'planning') g.tick((now += 100));
  assert.throws(() => g.act(1, { type: 'sell', uid: soki.uid }), /Harcoló/);
  while (g.round === 2) g.tick((now += 100));
  assert.equal(s.level, 2);
  const gold = s.gold;
  g.act(1, { type: 'sell', uid: soki.uid });
  assert.equal(s.gold, gold + 3);
  assert.ok(s.items.includes('vest'));
});

const run = (def: string, star: number, foes: Unit[], seed = 3, power = 3) =>
  simulate({ units: [u(def, star, 12)] }, { units: foes, power }, seed);

test("Karta'lib három ellenfélre dob sapkát, ami időben elosztva sebez", () => {
  const r = run('kartalib', 3, [u('golem', 1, 12), u('golem', 1, 13), u('golem', 1, 11), u('golem', 1, 14)], 3, 1);
  const first = r.events.find((e) => e.k === 'cast')!;
  const caps = r.events.filter((e) => e.k === 'throw' && e.t === first.t);
  assert.equal(new Set(caps.map((e) => e.k === 'throw' && e.v)).size, 3);
  const hits = r.events.filter((e) => e.k === 'hit');
  assert.ok(hits.length >= 8 && hits.every((e) => e.k === 'hit' && e.dmg <= SKILL.capDamage[3] / 8 + 1));
});

test('Csepszi gyógyul, közben nem üt, de üthetik', () => {
  const { events } = run('csepszi', 1, [u('creep', 1, 12), u('creep', 1, 13)]);
  const c = events.find((e) => e.k === 'cast')!;
  const during = events.filter((e) => e.t > c.t && e.t < c.t + 2000);
  assert.ok(during.some((e) => e.k === 'heal' && e.u === 0));
  assert.ok(!during.some((e) => e.k === 'atk' && e.u === 0));
  assert.ok(during.some((e) => e.k === 'atk' && e.v === 0));
});

test('Kevin tánc közben nem célozható, és sokat gyógyul', () => {
  const { events } = run('kevin', 3, [u('golem', 1, 12), u('golem', 1, 13), u('golem', 1, 11), u('golem', 1, 14)], 3, 1);
  const c = events.find((e) => e.k === 'cast')!;
  const during = events.filter((e) => e.t > c.t && e.t < c.t + 1500);
  assert.ok(!during.some((e) => e.k === 'atk'));
  assert.ok(during.some((e) => e.k === 'heal' && e.u === 0));
});

test('Szoboszlai lövése területre sebez', () => {
  const { events } = run('szoboszlai', 3, [u('golem', 1, 12), u('golem', 1, 13), u('golem', 1, 11), u('golem', 1, 14)], 3, 1);
  const h = events.find((e) => e.k === 'hit')!;
  assert.ok(events.filter((e) => e.k === 'hit' && e.t === h.t).length >= 2);
});

test('DESH nem üt, járkál, életerőt szív, és sebesülten gyorsabb', () => {
  const { events } = run('desh', 1, [u('golem', 1, 12), u('soki', 2, 30), u('soki', 2, 33)], 3, 1);
  const mine = events.filter((e) => 'u' in e && e.u === 0);
  assert.ok(!mine.some((e) => e.k === 'atk' || e.k === 'cast'));
  assert.ok(mine.some((e) => e.k === 'hit') && mine.some((e) => e.k === 'heal'));
  const steps = mine.flatMap((e) => (e.k === 'move' ? [e.d] : []));
  assert.ok(steps[0] >= 450 && Math.min(...steps) < 300, String(steps));
});

test('Aszabokristof egyszer idéz kutyát, és megerősödik', () => {
  const r = run('aszabo', 1, [u('golem', 1, 12), u('golem', 1, 13)], 3, 1);
  const s = r.events.filter((e) => e.k === 'spawn');
  assert.equal(s.length, 1);
  assert.equal(r.fighters[s[0].u].def, 'hades');
  const b = r.events.find((e) => e.k === 'buff');
  assert.ok(b?.k === 'buff' && b.maxHp === 1200);
  assert.ok(r.events.some((e) => e.k === 'atk' && e.u === s[0].u));
  assert.ok(r.events.some((e) => e.k === 'throw' && e.look === 'bolt'));
});

test('Borgi 5 mp-ig pörgeti a kulcsát, és a körülötte állókat sebzi', () => {
  const r = run('borgi', 2, [u('golem', 1, 12), u('golem', 1, 13), u('golem', 1, 11)], 3, 1);
  const spin = r.events.find((e) => e.k === 'spin')!;
  assert.ok(spin?.k === 'spin' && spin.d === SKILL.keyMs);
  const hits = r.events.filter((e) => e.k === 'hit' && e.u === 0 && e.t > spin.t && e.t <= spin.t + spin.d);
  assert.ok(new Set(hits.map((e) => e.t)).size >= 5, 'több ütemben sebez');
  assert.ok(new Set(hits.map((e) => e.k === 'hit' && e.v)).size >= 2, 'több ellenfelet ér');
  assert.ok(!r.events.some((e) => e.k === 'atk' && e.u === 0 && e.t > spin.t && e.t < spin.t + spin.d), 'közben nem üt');
});

test('gyakorlópálya: szabad lerakás, harc indítása, a táblák megmaradnak', () => {
  const g = new Game([{ id: 1, name: 'P', bot: false }], 7, 0, true);
  assert.equal(g.phase, 'planning');
  g.tick(60_000);
  assert.equal(g.phase, 'planning', 'magától nem indul harc');
  assert.throws(() => g.act(1, { type: 'fight' }), /Mindkét oldalra/);
  g.act(1, { type: 'spawn', def: 'borgi', star: 3, enemy: false });
  g.act(1, { type: 'spawn', def: 'golem', star: 1, enemy: true });
  g.act(1, { type: 'spawn', def: 'creep', star: 2, enemy: true });
  assert.throws(() => g.act(1, { type: 'spawn', def: 'golem', star: 1, enemy: false }), /Ismeretlen/);
  const v = g.view(1, 60_000);
  assert.equal(v.units[0].star, 3);
  assert.ok(v.units[0].slot >= 9, 'egyből a táblára kerül');
  assert.equal(v.enemy.length, 2);
  // A tárgyak nem fogynak el; két Bicska Halálpengévé olvad
  g.act(1, { type: 'item', i: 0, uid: v.units[0].uid });
  g.act(1, { type: 'item', i: 0, uid: v.units[0].uid });
  assert.deepEqual(g.view(1, 60_000).units[0].items, ['deathblade']);
  assert.equal(g.view(1, 60_000).items.length, Object.keys(ITEMS).length);

  g.act(1, { type: 'fight' });
  assert.equal(g.phase, 'combat');
  assert.ok(g.watchedBattle(1));
  for (let t = 60_000; g.phase !== 'planning' || t === 60_000; t += 500) g.tick(t);
  const after = g.view(1, 0);
  assert.equal(after.units.length, 1);
  assert.equal(after.enemy.length, 2);
  assert.equal(after.players[0].hp, 100);
  g.act(1, { type: 'remove', uid: after.enemy[0].uid });
  g.act(1, { type: 'clear', enemy: false });
  assert.deepEqual([g.view(1, 0).enemy.length, g.view(1, 0).units.length], [1, 0]);
});

test('a gyakorlópálya műveletei rendes meccsben tiltottak', () => {
  const g = new Game(players(1, 2), 7, 0);
  assert.throws(() => g.act(1, { type: 'spawn', def: 'borgi', star: 3, enemy: false }), /gyakorlópályán/);
});

test('jellegek: csak a tábla különböző egységei számítanak', () => {
  const t = (units: Unit[]) => Object.fromEntries(activeTraits(units.filter((x) => x.slot >= 9)).map((x) => [x.id, [x.count, x.tier]]));
  assert.deepEqual(t([u('kevin', 1, 9), u('kevin', 2, 10)]).celeb, [1, 0], 'két Kevin egynek számít');
  assert.deepEqual(t([u('kevin', 1, 9), u('desh', 1, 10), u('kevin', 1, 2)]).rapsztar, [2, 1], 'a kispad nem számít');
  const all = t([u('kevin', 1, 9), u('desh', 1, 10), u('szoboszlai', 1, 11)]);
  assert.deepEqual(all.celeb, [3, 2]);
  assert.deepEqual(t([u('csepszi', 1, 9)]).paksi, [1, 1], 'a Paksi pacek egyedül is él');
});

test('jellegbónusz: a Celeb (3) több életerőt ad, és a harc elején kábít', () => {
  const foe = { units: [u('golem', 1, 12), u('golem', 1, 13)] };
  const one = simulate({ units: [u('kevin', 1, 12)] }, foe, 1);
  const three = simulate({ units: [u('kevin', 1, 12), u('desh', 1, 13), u('szoboszlai', 1, 30)] }, foe, 1);
  assert.ok(three.fighters[0].maxHp > one.fighters[0].maxHp);
  const stuns = three.events.filter((e) => e.k === 'stun' && e.t === 0);
  assert.equal(stuns.length, TRAIT_FX.celebTargets);
  assert.ok(!one.events.some((e) => e.k === 'stun'));
});

test('Koldus: képességenként arany, harconként legfeljebb 3', () => {
  const r = simulate({ units: [u('kartalib', 3, 30), u('aszabo', 3, 31)] }, { units: [u('golem', 1, 12), u('golem', 1, 13)], power: 4 }, 2);
  const casts = (id: number) => r.events.filter((e) => e.k === 'cast' && e.u === id).length;
  const gold = (id: number) => r.events.filter((e) => e.k === 'gold' && e.u === id).length;
  assert.ok(casts(0) > 0);
  assert.equal(gold(0), Math.min(TRAIT_FX.koldusMax, casts(0)));
  const solo = simulate({ units: [u('kartalib', 3, 30)] }, { units: [u('golem', 1, 12)], power: 4 }, 2);
  assert.ok(!solo.events.some((e) => e.k === 'gold'), 'egy Koldus még nem elég');
});

test('Házas: 40% alatt egyszer visszagyógyul', () => {
  const r = simulate({ units: [u('soki', 1, 12), u('borgi', 1, 13)] }, { units: [u('golem', 2, 12), u('golem', 2, 13)], power: 2 }, 4);
  const big = r.events.filter((e) => e.k === 'heal' && e.n > 100);
  assert.ok(big.length >= 1 && new Set(big.map((e) => e.u)).size === big.length, 'egységenként legfeljebb egyszer');
});

test('Paksi pacek: Csepszi másodpercenként sugároz a 2 hexán belüli ellenfelekre', () => {
  const r = simulate({ units: [u('csepszi', 1, 12)] }, { units: [u('golem', 1, 12), u('golem', 1, 24)] }, 5);
  const rad = r.events.filter((e) => e.k === 'hit' && e.u === 0 && e.t % TRAIT_FX.radTickMs === 0);
  assert.ok(rad.length >= 3);
  assert.ok(rad.every((e) => e.k === 'hit' && e.dmg === Math.round((TRAIT_FX.radDamage * 100) / 120) || e.k === 'hit' && e.hp === 0));
});

test('SeeMTA: a túlélők a harc végén kocsit adnak el', () => {
  const r = simulate({ units: [u('thommas', 3, 12), u('csepszi', 3, 13)] }, { units: [u('creep', 1, 12)] }, 4);
  assert.equal(r.winner, 0);
  const sold = r.events.filter((e) => e.k === 'gold' && e.t === r.duration);
  assert.equal(sold.length, r.fighters.filter((f) => f.side === 0).length);
});

/** Egy jelleget ideiglenesen egy másik hősnek is ad, mert most még csak egy hősnek van. */
function borrow(def: string, trait: string, run: () => void) {
  const before = UNITS[def].traits;
  UNITS[def].traits = [trait];
  try { run(); } finally { UNITS[def].traits = before; }
}
const firstHit = (r: ReturnType<typeof simulate>, id: number) =>
  r.events.find((e) => e.k === 'atk' && e.u === id && !e.crit) as { dmg: number } | undefined;

test('A4-es lap követő lemásolja a csapat legerősebbjének sebzését', () => {
  const team = { units: [u('soki', 1, 33), u('csepszi', 1, 12), u('borgi', 3, 13)] };
  const foe = { units: [u('golem', 1, 12), u('golem', 1, 13)], power: 3 };
  const plain = firstHit(simulate(team, foe, 1), 0)!.dmg;
  borrow('soki', 'a4', () => {
    const copied = firstHit(simulate(team, foe, 1), 0)!.dmg;
    assert.ok(copied > plain * 2, `${copied} > 2 × ${plain}`);
  });
});

test('Mászó a harc elején az ellenfél hátsó sorába ugrik', () => {
  borrow('kevin', 'maszo', () => {
    const r = simulate({ units: [u('csepszi', 1, 30), u('kevin', 1, 31)] }, { units: [u('golem', 1, 12), u('soki', 1, 33)] }, 1);
    const jumps = r.events.filter((e) => e.k === 'move' && e.t === 0 && e.d === TRAIT_FX.maszoMs);
    assert.equal(jumps.length, 2);
    for (const j of jumps) assert.ok(j.k === 'move' && j.cell < 28, 'az ellenfél térfelére');
  });
});

test('Scammer manát lop, a Discord magától is töltődik', () => {
  borrow('csepszi', 'scammer', () => {
    const r = simulate({ units: [u('thommas', 3, 12), u('csepszi', 3, 13)] }, { units: [u('kevin', 1, 12)] }, 1);
    // Kevin 0 manáról sosem jut el a képességéig, ha minden ütésnél lopnak tőle.
    assert.ok(!r.events.some((e) => e.k === 'cast' && e.u === 2));
  });
  borrow('soki', 'discord', () => {
    const r = simulate({ units: [u('kartalib', 1, 30), u('soki', 1, 31)] }, { units: [u('golem', 1, 12)], power: 3 }, 1);
    const atk = r.events.find((e) => e.k === 'atk' && e.u === 0 && e.t > 2000);
    assert.ok(atk?.k === 'atk' && atk.mana > 10 * r.events.filter((e) => e.k === 'atk' && e.u === 0 && e.t <= atk.t).length);
  });
});

test('Bui röpdolgozata 4 ellenfélnek szól, és aki 50% alá kerül, elkábul', () => {
  const foes = [u('creep', 1, 12), u('creep', 1, 13), u('creep', 1, 11), u('creep', 1, 14), u('golem', 1, 10)];
  const r = run('bui', 2, foes, 3, 1);
  const cast = r.events.find((e) => e.k === 'cast' && e.u === 0)!;
  const papers = r.events.filter((e) => e.k === 'throw' && e.t === cast.t);
  assert.equal(papers.length, SKILL.quizTargets);
  assert.ok(papers.every((e) => e.k === 'throw' && e.look === 'paper'));
  assert.ok(r.events.some((e) => e.k === 'stun' && e.d === SKILL.quizStunMs));
});

test('Bui bekapcsolja a Debrecen és az A4-es lap követő jellegét', () => {
  const t = Object.fromEntries(activeTraits([u('bui', 1, 9), u('soki', 1, 10), u('csepszi', 1, 11)]).map((x) => [x.id, x.tier]));
  assert.equal(t.debrecen, 1);
  assert.equal(t.a4, 1);
});

test('tárgyak: 8 alapanyag, minden pár egy kész tárgy, összeolvadás felrakáskor', () => {
  const parts = ['blade', 'bow', 'rod', 'tear', 'vest', 'cloak', 'belt', 'glove'];
  const made = new Set(parts.flatMap((a) => parts.map((b) => combine(a, b))));
  assert.equal(made.size, 36);
  assert.ok(!made.has(null));
  const items: string[] = [];
  addItem(items, 'blade');
  addItem(items, 'vest');
  assert.deepEqual(items, ['edgeofnight']);
  addItem(items, 'warmog');
  addItem(items, 'rabadon');
  assert.equal(addItem(items, 'bow'), false, 'tele van, és nincs magányos alapanyag');
});

test('harc közben is felrakható tárgy, de csak a következő harcban hat', () => {
  let now = 0;
  const g = new Game(players(1), 5, now);
  while (g.phase === 'carousel') g.tick((now += 100));
  const s = g.seats[0];
  s.units = [{ uid: 99, def: 'thommas', star: 1, items: [], slot: 12 }];
  while (g.phase === 'planning') g.tick((now += 100));
  s.items = ['blade', 'blade'];
  g.act(1, { type: 'item', i: 0, uid: 99 });
  g.act(1, { type: 'item', i: 0, uid: 99 });
  assert.deepEqual(s.units[0].items, ['deathblade']);
  assert.deepEqual(s.battle!.fighters[0].items, [], 'a futó harc nem változik');
});

const fx = (items: string[], foes: Unit[], seed = 3, power = 1) => simulate({ units: [u('thommas', 2, 12, items)] }, { units: foes, power }, seed);

test('tárgyhatások: pajzs, égetés, varázsellenállás', () => {
  const crown = fx(['crownguard'], [u('creep', 1, 12)]);
  assert.ok(crown.events.some((e) => e.k === 'shield' && e.u === 0 && e.t === 0));
  const red = fx(['redbuff'], [u('golem', 1, 12)]);
  assert.ok(red.events.some((e) => e.k === 'hit' && e.u === 0 && e.t % 1000 === 0), 'égetés');
  const quiet = simulate({ units: [u('kartalib', 1, 33)] }, { units: [u('golem', 1, 12)] }, 3);
  const caped = simulate({ units: [u('kartalib', 1, 33)] }, { units: [u('golem', 1, 12, ['dragonclaw'])] }, 3);
  const cap = (r: typeof quiet) => r.events.find((e) => e.k === 'hit' && e.u === 0);
  assert.ok(cap(caped)!.k === 'hit' && cap(quiet)!.k === 'hit' && (cap(caped) as { dmg: number }).dmg < (cap(quiet) as { dmg: number }).dmg);
});

test('Tolvajkesztyű determinisztikusan sorsol', () => {
  const a = fx(['thief'], [u('golem', 1, 12)], 9);
  assert.deepEqual(a, fx(['thief'], [u('golem', 1, 12)], 9));
});

test('összevonáskor az alapanyagok is összeolvadnak', () => {
  let now = 0;
  const g = new Game(players(1), 5, now);
  while (g.phase === 'carousel') g.tick((now += 100));
  const s = g.seats[0];
  s.gold = 10;
  s.items = [];
  s.units = [{ uid: 1, def: 'soki', star: 1, items: ['glove'], slot: 0 }, { uid: 2, def: 'soki', star: 1, items: ['glove'], slot: 1 }];
  s.shop = ['soki', null, null, null, null];
  g.act(1, { type: 'buy', i: 0 });
  assert.deepEqual(s.units.map((x) => [x.star, x.items]), [[2, ['thief']]]);
});

test('két alapanyag a tárgypadon összeolvad, kész tárggyal nem', () => {
  let now = 0;
  const g = new Game(players(1), 5, now);
  while (g.phase === 'carousel') g.tick((now += 100));
  const s = g.seats[0];
  s.items = ['blade', 'belt', 'rod'];
  g.act(1, { type: 'forge', i: 0, j: 2 });
  assert.deepEqual(s.items, ['belt', 'gunblade']);
  assert.throws(() => g.act(1, { type: 'forge', i: 0, j: 1 }), /nem kombinálhatók/);
  assert.throws(() => g.act(1, { type: 'forge', i: 0, j: 0 }), /nem kombinálhatók/);
  assert.deepEqual(s.items, ['belt', 'gunblade']);
});

test('PvP-ben a vendég a gazda tábláján harcol; átnézéskor a másik tárgyai látszanak', () => {
  let now = 0;
  const g = new Game([{ id: 1, name: 'A', bot: false, legend: 'pingvin', arena: 'jeg' }, { id: 2, name: 'B', bot: false }, ...players(0, 6).map((p, i) => ({ ...p, name: 'Bot' + i }))], 7, now);
  while (!(g.kind === 'pvp' && g.phase === 'combat')) g.tick((now += 100));
  const v = g.view(1, now);
  const me = g.seats[0];
  assert.equal(v.players[0].legend, 'pingvin');
  assert.equal(v.players[0].arena, 'jeg');
  if (me.side === 0) {
    assert.equal(v.board, 0);
    assert.equal(v.guest, me.guest);
  } else {
    assert.equal(v.board, me.host);
    assert.equal(v.guest, 0);
  }
  g.seats[1].items = ['blade', 'tear'];
  g.act(1, { type: 'watch', idx: 1 });
  assert.deepEqual(g.view(1, now).items, ['blade', 'tear']);
  g.act(1, { type: 'walk', x: 99, z: 2 });
  assert.deepEqual(g.view(2, now).players[0].pos, [8.8, 2], 'a kabala helye a többieknek is látszik, a tábla szélén belül');
});

test('augment: 2-1-kor 3 ajánlat, egyszeri újrasorsolás, választás; aki nem választ, annak a sors dönt', () => {
  let now = 0;
  const g = new Game(players(2), 7, now);
  while (!(g.stage === 2 && g.round === 1 && g.phase === 'planning')) {
    assert.ok(g.seats.every((s) => !s.augOffer && !s.augments.length), 'túl korán jött az augment');
    g.tick((now += 100));
  }
  const [me, other] = g.seats;
  assert.equal(me.augOffer?.length, 3);
  assert.equal(new Set(me.augOffer).size, 3);
  // A botok azonnal választanak
  assert.ok(g.seats.slice(2).every((s) => s.augments.length === 1 && !s.augOffer));
  const first = [...me.augOffer!];
  g.act(1, { type: 'augmentReroll' });
  assert.ok(me.augOffer!.every((x) => !first.includes(x)), 'az újrasorsolás új ajánlatot ad');
  assert.throws(() => g.act(1, { type: 'augmentReroll' }), /Már újrasorsoltad/);
  const pick = me.augOffer![1];
  g.act(1, { type: 'augment', i: 1 });
  assert.deepEqual(me.augments, [pick]);
  assert.equal(g.view(1, now).augmentOffer, null);
  assert.deepEqual(g.view(2, now).players[0].augments, [pick]);
  assert.throws(() => g.act(1, { type: 'augment', i: 0 }), /nincs augment/);
  while (g.phase === 'planning') g.tick((now += 100));
  assert.equal(other.augments.length, 1);
  assert.equal(other.augOffer, null);
});

test('gazdasági augmentek: Thommas ajánlata, apuci kártyája, házi feladat', () => {
  let now = 0;
  const g = new Game(players(1), 9, now);
  while (!(g.stage === 2 && g.round === 1 && g.phase === 'planning')) g.tick((now += 100));
  const s = g.seats[0];
  s.augOffer = ['apuci', 'piramis', 'hazi'];
  const gold = s.gold;
  g.act(1, { type: 'augment', i: 0 });
  assert.equal(s.gold, gold + AUG_FX.apuciGold);
  s.augments.push('piramis', 'hazi');
  s.orbs = [];
  // A következő körökben nincs kamat, de jár a piramis aranya és a házi XP.
  s.gold = 50;
  s.streak = 0;
  const level = s.level, xp = s.xp;
  while (g.round === 1) g.tick((now += 100));
  assert.equal(s.gold, 50 + 5 + AUG_FX.piramisGold + (s.outcome?.won ? 1 : 0));
  assert.ok(s.level > level || s.xp >= xp + AUG_FX.haziXp);
});

const team = (units: Unit[], augments: string[] = []) => ({ units, augments });

test('Szundi gomb: a harc elején alszik, aztán gyorsabban üt', () => {
  const { events } = simulate(team([u('thommas', 1, 12)], ['szundi']), team([u('thommas', 1, 12)]), 4);
  assert.ok(!events.some((e) => e.k === 'atk' && e.u === 0 && e.t < AUG_FX.szundiMs));
  assert.ok(events.some((e) => e.k === 'aug' && e.id === 'szundi'));
});

test('Piros lap: a legdrágább ellenfél 4, a saját legdrágább 2 mp-re kiáll', () => {
  const { events } = simulate(team([u('thommas', 1, 12), u('borgi', 1, 13)], ['piroslap']), team([u('soki', 1, 12), u('aszabo', 1, 30)]), 4);
  const stuns = events.filter((e) => e.k === 'stun' && e.t === 0).map((e) => e.k === 'stun' && [e.u, e.d]);
  assert.deepEqual(stuns, [[3, AUG_FX.redCardMs], [1, AUG_FX.redCardSelfMs]]);
});

test("Kukásautó '22: 8 mp-nél végighajt, és a gyengéket elszállítja", () => {
  const { events } = simulate(team([u('csepszi', 2, 12)], ['kukasauto']), team([u('golem', 1, 12), u('golem', 1, 30)]), 4);
  const car = events.find((e) => e.k === 'car');
  assert.ok(car?.k === 'car' && car.look === 'truck' && car.t === AUG_FX.truckAt);
  assert.ok(events.some((e) => e.k === 'hit' && e.u === 0 && e.t > AUG_FX.truckAt && e.dmg > 0));
});

test('Ráadás és Lánykérés: egyszer, alacsony életerőnél', () => {
  const { events } = simulate(team([u('thommas', 1, 12)], ['raadas', 'lanykeres']), team([u('golem', 1, 12)]), 4);
  assert.equal(events.filter((e) => e.k === 'aug' && e.id === 'raadas').length, 1);
  assert.equal(events.filter((e) => e.k === 'aug' && e.id === 'lanykeres').length, 1);
});

test('Pótvizsga: az ellenfélre tett kábítás 50%-kal hosszabb', () => {
  const base = simulate(team([u('soki', 1, 33)]), team([u('creep', 1, 12)], []), 1).events.find((e) => e.k === 'stun')!;
  const exam = simulate(team([u('soki', 1, 33)], ['potvizsga']), team([u('creep', 1, 12)], []), 1).events.find((e) => e.k === 'stun')!;
  assert.ok(base.k === 'stun' && exam.k === 'stun' && exam.d === base.d * AUG_FX.examStun);
});

test('Harmadik energiaital és Kapitányi karszalag a kezdő életerőt módosítja', () => {
  const plain = simulate(team([u('thommas', 1, 12), u('soki', 1, 30, ['vest'])]), team([u('creep', 1, 12)]), 1).fighters;
  const energy = simulate(team([u('thommas', 1, 12), u('soki', 1, 30, ['vest'])], ['energiaital']), team([u('creep', 1, 12)]), 1).fighters;
  const capt = simulate(team([u('thommas', 1, 12), u('soki', 1, 30, ['vest'])], ['kapitany']), team([u('creep', 1, 12)]), 1).fighters;
  assert.equal(energy[0].maxHp, Math.round(plain[0].maxHp * (1 - AUG_FX.energyHp)));
  assert.equal(capt[1].maxHp, Math.round(plain[1].maxHp * (1 + AUG_FX.captainHp)));
  assert.equal(capt[0].maxHp, plain[0].maxHp);
  assert.equal(capt[0].mana, AUG_FX.captainMana);
});

test('szörnyes kör: rövid tervezés, a szörnyek már tervezéskor a táblán állnak', () => {
  let now = 0;
  const g = new Game(players(1), 11, now);
  while (g.phase === 'carousel') g.tick((now += 100));
  assert.equal(g.kind, 'pve');
  assert.equal(g.endsAt - g.startedAt, pvePlanningMs(1));
  assert.equal(pvePlanningMs(1), 5000);
  assert.equal(pvePlanningMs(2), 10_000);
  assert.equal(pvePlanningMs(3), 10_000);
  const v = g.view(1, now);
  assert.equal(v.enemy.length, 2);
  assert.ok(v.enemy.every((x) => x.def === 'creep'));
  while (g.phase === 'planning') g.tick((now += 100));
  assert.equal(g.view(1, now).enemy.length, 0, 'harcban már a visszajátszás mutatja őket');
});

test('zsákmányorb: szörnyenként esik, a kabalával kell felvenni, a tárgy a berepülés után jön', () => {
  let now = 0;
  const g = new Game(players(1), 12, now);
  while (g.phase === 'carousel') g.tick((now += 100));
  const s = g.seats[0];
  // Erős csapat, hogy biztosan mindkét szörny meghaljon
  s.units = [{ uid: 900, def: 'borgi', star: 3, items: [], slot: 12 }];
  s.items = [];
  while (g.phase === 'planning') g.tick((now += 100));
  assert.equal(s.orbs.length, 2, 'két szörny, két orb');
  assert.deepEqual(s.orbs.map((o) => o.kind).sort(), ['gold', 'item']);
  while (g.phase !== 'result') g.tick((now += 100));
  // A kör ne érjen véget séta közben, különben a következő kör aranya is beleszámítana.
  g.endsAt = now + 60_000;
  const gold = s.gold;
  // Magától nem kerül sehova
  for (let i = 0; i < 10; i++) g.tick((now += 100));
  assert.ok(s.orbs.every((o) => o.taken === null));
  assert.equal(s.items.length, 0);
  // Átsétál mindkét orbon
  for (const o of s.orbs) {
    g.act(1, { type: 'walk', x: o.x, z: o.z });
    for (let i = 0; i < 40 && o.taken === null; i++) g.tick((now += 100));
    assert.notEqual(o.taken, null, 'felvette');
  }
  const item = s.orbs.find((o) => o.kind === 'item')!;
  assert.equal(s.gold, gold + LOOT.creepGold);
  // A tárgy a repülés végén érkezik
  if (now < item.taken! + LOOT.flyMs) assert.equal(s.items.length, 0);
  while (now < item.taken! + LOOT.flyMs) g.tick((now += 100));
  g.tick((now += 100));
  assert.deepEqual(s.items, [item.item]);
  assert.equal(g.view(1, now).orbs.length, 2);
});

test('zsákmányorb: ami ottmarad, a következő harc elején magától begyűlik; a botok rögtön felveszik', () => {
  let now = 0;
  const g = new Game(players(1), 13, now);
  while (g.phase === 'carousel') g.tick((now += 100));
  const s = g.seats[0];
  s.units = [{ uid: 900, def: 'borgi', star: 3, items: [], slot: 12 }];
  const phase = () => g.phase;
  while (phase() === 'planning') g.tick((now += 100));
  while (phase() !== 'planning') g.tick((now += 100));
  const bot = g.seats[1];
  assert.ok(bot.orbs.every((o) => o.taken !== null), 'a bot felvette');
  assert.ok(s.orbs.some((o) => o.taken === null));
  const items = s.items.length;
  while (phase() === 'planning') g.tick((now += 100));
  for (let i = 0; i < 15; i++) g.tick((now += 100));
  assert.ok(s.items.length > items, 'begyűlt');
});
