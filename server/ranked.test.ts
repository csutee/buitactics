import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NEW_RANK, applyLp, decay, lpFor, partyAllowed, settle, type Rank } from '../shared/ranked.ts';

const at = (tier: number, div: number, lp: number, extra: Partial<Rank> = {}): Rank =>
  ({ tier, div, lp, games: 20, mmr: tier * 400 + div * 100 + lp, bank: 0, ...extra });

test('100 LP-nél előléptetés, a maradék megmarad, Ezüst I után Arany IV', () => {
  assert.deepEqual(applyLp(at(0, 1, 90), 30), { ...at(0, 2, 20), mmr: at(0, 1, 90).mmr });
  const r = applyLp(at(2, 3, 95), 25);
  assert.equal(r.tier, 3);
  assert.equal(r.div, 0);
  assert.equal(r.lp, 20);
});

test('top 4 nem veszít, 5–8 nem nyer', () => {
  const weak = at(3, 2, 50, { mmr: 500 });
  const strong = at(3, 2, 50, { mmr: 3000 });
  for (let p = 1; p <= 4; p++) assert.ok(lpFor(weak, p) >= 0);
  for (let p = 5; p <= 8; p++) assert.ok(lpFor(strong, p) <= 0);
  assert.ok(lpFor(strong, 1) > lpFor(weak, 1), 'magasabb MMR több LP-t ad');
});

test('rangszintet nem lehet visszaesni, divíziót igen, ha az MMR alacsony', () => {
  assert.equal(applyLp(at(3, 0, 5, { mmr: 900 }), -30).tier, 3, 'Arany IV-ből nem esik Ezüstbe');
  assert.equal(applyLp(at(3, 0, 5, { mmr: 900 }), -30).lp, 0);
  const down = applyLp(at(3, 2, 5, { mmr: 900 }), -30);
  assert.deepEqual([down.tier, down.div, down.lp], [3, 1, 75]);
  const kept = applyLp(at(3, 2, 5, { mmr: 1500 }), -30);
  assert.deepEqual([kept.div, kept.lp], [2, 0], 'jó MMR-rel nincs lefokozás');
});

test('besorolás: Vas II-ről indul, nem veszít, legfeljebb 100 LP', () => {
  let r = NEW_RANK;
  for (const place of [8, 8, 8, 8, 8]) {
    const s = settle(r, place, 1200);
    assert.ok(s.lp > 0 && s.lp <= 100);
    r = s.rank;
  }
  assert.equal(r.games, 5);
  assert.ok(r.tier >= 0);
});

test('Mester felett: LP-határok, pontcsökkenés tartalékkal, Mesterből nem esik ki', () => {
  const m = applyLp(at(6, 3, 90), 20);
  assert.deepEqual([m.tier, m.lp], [7, 10]);
  assert.equal(applyLp(at(7, 0, 390), 20).tier, 8);
  assert.equal(applyLp(at(8, 0, 410), -20).tier, 7, 'Nagymesterből vissza lehet esni');
  const idle = decay(at(9, 0, 900, { bank: 2 }), 3);
  assert.deepEqual([idle.bank, idle.lp, idle.tier], [0, 650, 8]);
  assert.equal(decay(at(7, 0, 30), 5).tier, 7);
});

test('csapatkorlátok', () => {
  assert.equal(partyAllowed([at(1, 0, 0), at(3, 3, 0)]), null);
  assert.ok(partyAllowed([at(1, 0, 0), at(4, 0, 0)]));
  assert.equal(partyAllowed([at(5, 0, 0), at(6, 0, 0)]), null);
  assert.ok(partyAllowed([at(4, 0, 0), at(6, 0, 0)]));
  assert.ok(partyAllowed([at(7, 0, 0), at(7, 0, 500)]));
  assert.ok(partyAllowed([at(1, 0, 0), at(1, 0, 0), at(1, 0, 0), at(1, 0, 0)]));
});
