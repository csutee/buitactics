import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { WebSocket } from 'ws';
import type { GameView } from '../shared/game.ts';
import type { State } from '../shared/types.ts';
import { createApp } from './app.ts';
import { Lobby } from './lobby.ts';

const app = createApp({ db: ':memory:', matchSize: 4, botsAfter: 300, graceMs: 100, authPerMinute: 100 });
let base = '';
before(async () => {
  await new Promise<void>((r) => app.server.listen(0, '127.0.0.1', r));
  base = `127.0.0.1:${(app.server.address() as AddressInfo).port}`;
});
after(() => app.close());

async function post(path: string, body: object = {}, cookie = '') {
  const r = await fetch(`http://${base}/api/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify(body),
  });
  return { status: r.status, data: (await r.json()) as any, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '' };
}

async function player(name: string) {
  const { data, cookie } = await post('register', { name, password: 'teszt-jelszo' });
  const ws = new WebSocket(`ws://${base}/ws`, { headers: { cookie } });
  const p = { id: data.me.id as number, ws, state: data as State, game: null as GameView | null, do: (a: string, b = {}) => post(a, b, cookie) };
  ws.on('message', (m) => {
    const d = JSON.parse(String(m));
    if (d.me) p.state = d;
    if (d.game) p.game = d.game;
  });
  await new Promise((r) => ws.once('message', r));
  return p;
}

async function until(f: () => unknown) {
  for (let i = 0; i < 150; i++) {
    if (f()) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  assert.fail('Nem állt elő a várt állapot');
}

test('regisztráció és belépés', async () => {
  assert.equal((await post('register', { name: 'Őrült_1', password: 'teszt-jelszo' })).status, 200);
  assert.equal((await post('register', { name: 'őrült_1', password: 'teszt-jelszo' })).status, 400);
  assert.equal((await post('register', { name: 'rovid', password: '123' })).status, 400);
  assert.equal((await post('login', { name: 'Őrült_1', password: 'rossz-jelszo' })).status, 400);
  const { cookie } = await post('login', { name: 'ŐRÜLT_1', password: 'teszt-jelszo' });
  assert.equal((await post('logout', {}, cookie)).status, 200);
  assert.equal((await post('queue.join', {}, cookie)).status, 401);
});

test('barátság, csapat, meccs, lecsatlakozás', async () => {
  const a = await player('Anna');
  const b = await player('Bela');
  assert.equal((await a.do('party.invite', { id: b.id })).status, 400);
  await a.do('friend.request', { name: 'bela' });
  assert.equal((await a.do('friend.accept', { id: b.id })).status, 400, 'saját kérést nem fogadhat el');
  await until(() => b.state.incoming.length === 1);
  await b.do('friend.accept', { id: a.id });
  await until(() => a.state.friends[0]?.online);
  await a.do('party.invite', { id: b.id });
  await until(() => b.state.invites.length === 1);
  await b.do('party.join', { partyId: b.state.invites[0].partyId });
  assert.equal((await b.do('queue.join')).status, 400, 'csak a vezető indíthat');
  await a.do('queue.join');
  await until(() => a.state.match && b.state.match);
  assert.equal(a.state.match!.id, b.state.match!.id);
  assert.deepEqual(a.state.match!.players.map((p) => p.bot), [false, false, true, true]);
  await until(() => a.state.friends[0].matchSince);
  assert.equal(a.state.friends[0].matchSince, a.state.match!.startedAt);
  assert.deepEqual(a.state.friends[0].partyWith, ['Anna']);
  await until(() => a.game && b.game);
  assert.equal(a.game!.phase, 'carousel');
  assert.notEqual(a.game!.me, b.game!.me);
  assert.equal((await a.do('game', { type: 'walk', x: 1, z: 1 })).status, 200);
  assert.equal((await a.do('game', { type: 'reroll' })).status, 400);
  await b.do('match.leave');
  await until(() => a.game!.players[b.game!.me].place === 4);
  b.ws.close();
  await until(() => a.state.party.members.length === 1 && !a.state.friends[0].online);
});

test('idegen origin nem nyithat websocketet', async () => {
  const { cookie } = await post('register', { name: 'Cili', password: 'teszt-jelszo' });
  const ws = new WebSocket(`ws://${base}/ws`, { headers: { cookie }, origin: 'http://gonosz.example' });
  await new Promise((r) => ws.once('error', r));
});

test('a várólista nem vág ketté csapatot', () => {
  const l = new Lobby(4, 1000);
  const u = (id: number) => ({ id, name: `u${id}` });
  const group = (ids: number[], t: number) => {
    for (const id of ids.slice(1)) {
      l.invite(u(ids[0]), u(id));
      l.join(u(id), l.party(u(ids[0])).id);
    }
    l.enqueue(u(ids[0]), t);
  };
  group([1, 2, 3], 0);
  group([4, 5], 1);
  assert.equal(l.tick(2).length, 0);
  group([6], 2);
  const [m] = l.tick(3);
  assert.deepEqual(m.players.map((p) => p.id), [1, 2, 3, 6]);
  assert.equal(l.match(4), null);
  assert.equal(l.tick(1001)[0].players.filter((p) => p.bot).length, 2);
});

test('rangsorolt meccs: helyezés, LP, meccstörténet; profil csak barátnak', async () => {
  const a = await player('Ranked_A');
  const b = await player('Ranked_B');
  assert.equal((await a.do('queue.join', { mode: 'ranked' })).status, 200);
  await until(() => a.game);
  await a.do('match.leave');
  const { cookie } = await post('login', { name: 'Ranked_A', password: 'teszt-jelszo' });
  let prof: any = null;
  for (let i = 0; i < 100 && !prof?.history?.length; i++) {
    prof = await (await fetch(`http://${base}/api/profile`, { headers: { cookie } })).json();
    await new Promise((r) => setTimeout(r, 30));
  }
  assert.equal(prof.history.length, 1);
  assert.equal(prof.history[0].mode, 'ranked');
  assert.equal(prof.history[0].place, 4, 'feladás: utolsó hely a 4 fős meccsben');
  assert.ok(prof.history[0].lp > 0, 'besorolómeccsen nincs LP-veszteség');
  assert.equal(prof.rank.games, 1);
  assert.equal(prof.level, 1);
  assert.ok(prof.xp > 0);
  // Nem barát profilja nem nyitható meg
  const other = await fetch(`http://${base}/api/profile?name=Ranked_B`, { headers: { cookie } });
  assert.equal(other.status, 404);
  assert.equal((await a.do('profile.avatar', { avatar: 'soki' })).status, 200);
  assert.equal((await a.do('profile.avatar', { avatar: '../x' })).status, 400);
  b.ws.close();
  a.ws.close();
});
