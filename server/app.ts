import { randomInt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import type { GameAction, GameMessage } from '../shared/game.ts';
import { isArena, isLegend } from '../shared/cosmetics.ts';
import { partyAllowed } from '../shared/ranked.ts';
import type { Mode, State, User } from '../shared/types.ts';
import { SESSION_DAYS, Store } from './db.ts';
import { Game } from './game.ts';
import { Lobby, UserError } from './lobby.ts';

type Options = {
  db: string;
  matchSize?: number;
  botsAfter?: number;
  graceMs?: number;
  authPerMinute?: number;
  /** Proxy (Caddy) mögött: a kliens IP-je az X-Forwarded-For fejlécből jön. Csak akkor kapcsold be, ha a port kívülről nem érhető el. */
  trustProxy?: boolean;
  secureCookie?: boolean;
  staticDir?: string;
};
type Body = Record<string, unknown>;

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff', '.glb': 'model/gltf-binary',
};

export function createApp(o: Options) {
  const store = new Store(o.db);
  const lobby = new Lobby(o.matchSize, o.botsAfter);
  const online = new Map<number, { user: User; sockets: Set<WebSocket> }>();
  const leaving = new Map<number, NodeJS.Timeout>();
  const attempts = new Map<string, number>();
  const tokens = new WeakMap<WebSocket, string>();

  const token = (req: IncomingMessage) => /(?:^|;\s*)sid=([\w-]+)/.exec(req.headers.cookie ?? '')?.[1] ?? '';

  function stateFor(me: User): State {
    const rel = store.relations(me.id);
    const party = lobby.party(me);
    const queue = lobby.queued();
    return {
      me: { ...me, ...store.badge(me.id), rank: store.rankView(me.id) },
      ...rel,
      friends: rel.friends.map((plain) => {
        const f = { ...plain, ...store.badge(plain.id) };
        if (!online.has(f.id)) return { ...f, online: false, matchSince: null, queueSince: null, partyWith: [] };
        const theirs = lobby.party(f);
        return {
          ...f,
          online: true,
          matchSince: lobby.match(f.id)?.startedAt ?? null,
          queueSince: theirs.queuedAt,
          partyWith: theirs.members.filter((m) => m.id !== f.id).map((m) => m.name),
        };
      }),
      party: { leader: party.members[0].id, members: party.members, invited: [...party.invited.values()] },
      invites: lobby.invitesFor(me.id).map((p) => ({ partyId: p.id, from: p.members[0].name })),
      queue: party.queuedAt === null ? null : {
        since: party.queuedAt,
        players: lobby.queued(party.mode).reduce((n, p) => n + p.members.length, 0),
        mode: party.mode,
        size: lobby.size,
        botsAt: lobby.queued(party.mode)[0].queuedAt! + lobby.botsAfter,
      },
      match: lobby.match(me.id),
      now: Date.now(),
    };
  }

  // Kis léptéknél egyszerűbb mindenkinek friss állapotot küldeni, mint az érintetteket követni.
  function broadcast() {
    for (const { user, sockets } of online.values()) {
      const msg = JSON.stringify(stateFor(user));
      for (const ws of sockets) ws.send(msg);
    }
  }

  type Running = { game: Game; users: number[]; sent: number; seenAt: number; mode: Mode | null; mmr: number; recorded: Set<number> };
  const games = new Map<string, Running>();
  const battleSent = new WeakMap<WebSocket, number>();

  function startMatches() {
    const made = lobby.tick();
    for (const m of made) {
      const now = Date.now();
      const users = m.players.flatMap((p) => (p.id === null ? [] : [p.id]));
      // A rangsorolt LP a valódi játékosok átlag-MMR-jéhez mér; a botok nem számítanak.
      const mmr = users.reduce((n, u) => n + store.mmr(u), 0) / Math.max(1, users.length);
      // A játékosok a saját kabalájukkal és arénájukkal érkeznek
      const players = m.players.map((p) => (p.id === null ? p : { ...p, ...store.cosmetics(p.id) }));
      games.set(m.id, { game: new Game(players, randomInt(2 ** 31), now), users, sent: -1, seenAt: now, mode: m.mode ?? 'normal', mmr, recorded: new Set() });
    }
    return made.length > 0;
  }

  const inMatch = (id: number, matchId: string) => lobby.match(id)?.id === matchId;

  function sendGame(ws: WebSocket, game: Game, userId: number, now: number) {
    const msg: GameMessage = { game: game.view(userId, now) };
    // A harc eseménylistája nagy, ezért kapcsolatonként csak egyszer megy ki.
    const battle = game.watchedBattle(userId);
    if (battle && battleSent.get(ws) !== battle.id) {
      battleSent.set(ws, battle.id);
      msg.battle = battle;
    }
    ws.send(JSON.stringify(msg));
  }

  /** Helyezés rögzítése, amint egy valódi játékos kiesik vagy nyer (a gyakorlópálya nem számít). */
  function recordResults(id: string, r: Running) {
    let any = false;
    if (r.mode) for (const s of r.game.seats) {
      if (s.userId === null || s.place === null || r.recorded.has(s.userId)) continue;
      r.recorded.add(s.userId);
      store.record(s.userId, id, r.mode, s.place, s.final.map(({ def, star, items }) => ({ def, star, items })), r.mmr);
      any = true;
    }
    return any;
  }

  function tickGames() {
    const now = Date.now();
    let ended = false;
    for (const [id, r] of games) {
      // Előbb rögzítünk: a feladó játékos már kilépett, de a helyezése jár neki
      if (recordResults(id, r)) ended = true;
      const users = r.users.filter((u) => inMatch(u, id));
      if (users.some((u) => online.has(u))) r.seenAt = now;
      if (!users.length || now - r.seenAt > 60_000) {
        for (const u of users) lobby.leaveMatch({ id: u, name: '' });
        games.delete(id);
        ended = true;
        continue;
      }
      r.game.tick(now);
      if (recordResults(id, r)) ended = true;
      const carousel = r.game.carousel();
      const car = carousel && JSON.stringify({ carousel } satisfies GameMessage);
      for (const u of users) {
        for (const ws of online.get(u)?.sockets ?? []) {
          if (r.game.version !== r.sent) sendGame(ws, r.game, u, now);
          if (car) ws.send(car);
        }
      }
      r.sent = r.game.version;
    }
    if (ended) broadcast();
  }

  const actions: Record<string, (me: User, b: Body) => void> = {
    'friend.request': (me, b) => store.requestFriend(me, String(b.name ?? '').trim()),
    'friend.accept': (me, b) => {
      if (!store.acceptFriend(me.id, Number(b.id) || 0)) throw new UserError('Ez a jelölés már nem él.');
    },
    'friend.remove': (me, b) => store.removeFriend(me.id, Number(b.id) || 0),
    'party.invite': (me, b) => {
      const friend = store.relations(me.id).friends.find((f) => f.id === b.id);
      if (!friend) throw new UserError('Csak barátot hívhatsz meg.');
      if (!online.has(friend.id)) throw new UserError('A barátod most nincs online.');
      lobby.invite(me, friend);
    },
    'party.join': (me, b) => lobby.join(me, String(b.partyId)),
    'party.decline': (me, b) => lobby.decline(me, String(b.partyId)),
    'party.leave': (me) => lobby.leaveParty(me),
    'queue.join': (me, b) => {
      if (!online.has(me.id)) throw new UserError('Nincs élő kapcsolat a szerverrel.');
      const mode: Mode = b.mode === 'ranked' ? 'ranked' : 'normal';
      if (mode === 'ranked') {
        const problem = partyAllowed(lobby.party(me).members.map((m) => store.rank(m.id)));
        if (problem) throw new UserError(problem);
      }
      lobby.enqueue(me, Date.now(), mode);
      startMatches();
    },
    'queue.leave': (me) => lobby.dequeue(me),
    'sandbox.start': (me) => {
      const m = lobby.sandbox(me);
      const now = Date.now();
      games.set(m.id, { game: new Game(m.players.map((p) => ({ ...p, ...store.cosmetics(me.id) })), randomInt(2 ** 31), now, true), users: [me.id], sent: -1, seenAt: now, mode: null, mmr: 0, recorded: new Set() });
    },
    'profile.cosmetics': (me, b) => {
      if (!isLegend(b.legend) || !isArena(b.arena)) throw new UserError('Ismeretlen kabala vagy aréna.');
      store.setCosmetics(me.id, b.legend, b.arena);
    },
    'profile.avatar': (me, b) => {
      const avatar = String(b.avatar ?? '');
      if (!/^[a-z0-9]{0,24}$/.test(avatar)) throw new UserError('Ismeretlen profilkép.');
      store.setAvatar(me.id, avatar);
    },
    'match.leave': (me) => {
      games.get(lobby.match(me.id)?.id ?? '')?.game.leave(me.id);
      lobby.leaveMatch(me);
    },
  };

  function send(res: ServerResponse, code: number, body: unknown) {
    res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body));
  }

  function setCookie(res: ServerResponse, value: string, age: number) {
    const secure = o.secureCookie ? '; Secure' : '';
    res.setHeader('set-cookie', `sid=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${secure}`);
  }

  async function readBody(req: IncomingMessage): Promise<Body> {
    // A kötelező JSON típus a sima HTML-űrlapos CSRF-et is kizárja.
    if (!req.headers['content-type']?.startsWith('application/json')) throw new UserError('JSON kérés szükséges.');
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const c of req) {
      size += c.length;
      if (size > 10_000) throw new UserError('Túl nagy kérés.');
      chunks.push(c);
    }
    try {
      const v = JSON.parse(Buffer.concat(chunks).toString());
      if (v && typeof v === 'object') return v;
    } catch { /* lent közös hibát adunk */ }
    throw new UserError('Hibás kérés.');
  }

  async function api(req: IncomingMessage, res: ServerResponse, path: string) {
    if (req.method === 'GET' && path === 'me') {
      const me = store.session(token(req));
      return send(res, 200, me ? stateFor(me) : null);
    }
    if (req.method === 'GET' && path.startsWith('profile')) {
      const me = store.session(token(req));
      if (!me) return send(res, 401, { error: 'Jelentkezz be újra.' });
      const name = new URL(req.url ?? '', 'http://x').searchParams.get('name') ?? me.name;
      const target = store.byName(name);
      // Csak a saját és a barátok profilja nyitható meg
      const allowed = target && (target.id === me.id || store.relations(me.id).friends.some((f) => f.id === target.id));
      if (!allowed) return send(res, 404, { error: 'Csak a barátaid profilját nézheted meg.' });
      return send(res, 200, store.profile(target.id, target.id === me.id));
    }
    if (req.method !== 'POST') return send(res, 404, { error: 'Nincs ilyen végpont.' });
    const b = await readBody(req);

    if (path === 'register' || path === 'login') {
      const forwarded = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
      const ip = (o.trustProxy && forwarded) || req.socket.remoteAddress || '';
      const n = (attempts.get(ip) ?? 0) + 1;
      attempts.set(ip, n);
      if (n > (o.authPerMinute ?? 30)) return send(res, 429, { error: 'Túl sok próbálkozás. Várj egy percet.' });
      const user = await store[path](String(b.name ?? '').trim(), String(b.password ?? ''));
      setCookie(res, store.createSession(user.id), SESSION_DAYS * 86400);
      return send(res, 200, stateFor(user));
    }

    const me = store.session(token(req));
    if (!me) return send(res, 401, { error: 'Jelentkezz be újra.' });
    if (path === 'logout') {
      store.endSession(token(req));
      setCookie(res, '', 0);
      for (const ws of online.get(me.id)?.sockets ?? []) if (tokens.get(ws) === token(req)) ws.close(4001);
      return send(res, 200, null);
    }
    if (path === 'game') {
      const r = games.get(lobby.match(me.id)?.id ?? '');
      if (!r) throw new UserError('Ez a meccs már véget ért.');
      r.game.act(me.id, b as GameAction);
      return send(res, 200, null);
    }
    if (!Object.hasOwn(actions, path)) return send(res, 404, { error: 'Nincs ilyen művelet.' });
    actions[path](me, b);
    broadcast();
    send(res, 200, stateFor(me));
  }

  async function serveStatic(res: ServerResponse, path: string) {
    const root = resolve(o.staticDir ?? 'client/dist');
    const file = resolve(join(root, path === '/' ? 'index.html' : path));
    try {
      if (!file.startsWith(root + sep)) throw new Error('mappán kívüli útvonal');
      const data = await readFile(file);
      const type = MIME[extname(file)] ?? 'application/octet-stream';
      res.writeHead(200, { 'content-type': type, 'x-content-type-options': 'nosniff' }).end(data);
    } catch {
      send(res, 404, { error: 'Nincs ilyen fájl.' });
    }
  }

  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent((req.url ?? '/').split('?')[0]);
      if (path.startsWith('/api/')) await api(req, res, path.slice(5));
      else await serveStatic(res, path);
    } catch (e) {
      if (e instanceof UserError) return send(res, 400, { error: e.message });
      if (e instanceof URIError) return send(res, 400, { error: 'Hibás cím.' });
      console.error(e);
      if (!res.headersSent) send(res, 500, { error: 'Szerverhiba történt.' });
    }
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  server.on('upgrade', (req, socket, head) => {
    const me = store.session(token(req));
    const origin = req.headers.origin;
    const sameOrigin = !origin || (URL.canParse(origin) && new URL(origin).host === req.headers.host);
    if (req.url !== '/ws' || !me || !sameOrigin) return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => {
      tokens.set(ws, token(req));
      clearTimeout(leaving.get(me.id));
      leaving.delete(me.id);
      const entry = online.get(me.id) ?? { user: me, sockets: new Set<WebSocket>() };
      online.set(me.id, entry);
      entry.sockets.add(ws);
      ws.on('error', () => ws.terminate());
      ws.on('close', () => {
        entry.sockets.delete(ws);
        if (entry.sockets.size) return;
        online.delete(me.id);
        // Türelmi idő: egy oldalfrissítés ne dobja ki a játékost a csapatból.
        leaving.set(me.id, setTimeout(() => {
          leaving.delete(me.id);
          lobby.disconnect(me);
          broadcast();
        }, o.graceMs ?? 10_000));
        broadcast();
      });
      broadcast();
      const running = games.get(lobby.match(me.id)?.id ?? '');
      if (running) sendGame(ws, running.game, me.id, Date.now());
    });
  });

  const timers = [
    setInterval(() => { if (startMatches()) broadcast(); }, 500),
    setInterval(tickGames, 100),
    setInterval(() => attempts.clear(), 60_000),
  ];

  return {
    server,
    async close() {
      timers.forEach((t) => clearInterval(t));
      await Promise.all([...wss.clients].map((ws) => new Promise((r) => { ws.once('close', r); ws.terminate(); })));
      leaving.forEach((t) => clearTimeout(t));
      await new Promise((r) => { server.close(r); server.closeAllConnections(); });
      store.close();
    },
  };
}
