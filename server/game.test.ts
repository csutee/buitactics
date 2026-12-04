import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SKILL, interest, roundKind, streakGold, type Unit } from '../shared/game.ts';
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
