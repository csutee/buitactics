import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { promisify } from 'node:util';
import { NEW_RANK, decay, rankLabel, settle, xpFor, xpNeed, type Rank } from '../shared/ranked.ts';
import type { Badge, HistoryRow, Mode, Profile, RankView, User } from '../shared/types.ts';
import { UserError } from './lobby.ts';

const kdf = promisify(scrypt) as (password: string, salt: Uint8Array, length: number) => Promise<Buffer>;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const keyOf = (name: string) => name.normalize('NFKC').toLowerCase();
export const SESSION_DAYS = 30;

export class Store {
  private db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY, name TEXT NOT NULL, key TEXT NOT NULL UNIQUE,
        salt BLOB NOT NULL, hash BLOB NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS friends (
        a INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        b INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        accepted INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (a, b));
      CREATE TABLE IF NOT EXISTS results (
        id INTEGER PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        match TEXT NOT NULL, mode TEXT NOT NULL, place INTEGER NOT NULL, lp INTEGER, rank TEXT,
        units TEXT NOT NULL, created INTEGER NOT NULL, UNIQUE (user, match));
      CREATE INDEX IF NOT EXISTS results_user ON results (user, created);`);
    // Régebbi adatbázis bővítése: a hiányzó oszlopok pótlása
    const have = new Set((this.db.prepare('PRAGMA table_info(users)').all() as { name: string }[]).map((c) => c.name));
    const columns: [string, string][] = [
      ['avatar', "TEXT NOT NULL DEFAULT ''"], ['level', 'INTEGER NOT NULL DEFAULT 1'], ['xp', 'INTEGER NOT NULL DEFAULT 0'],
      ['tier', `INTEGER NOT NULL DEFAULT ${NEW_RANK.tier}`], ['div', `INTEGER NOT NULL DEFAULT ${NEW_RANK.div}`],
      ['lp', 'INTEGER NOT NULL DEFAULT 0'], ['games', 'INTEGER NOT NULL DEFAULT 0'], ['mmr', `INTEGER NOT NULL DEFAULT ${NEW_RANK.mmr}`],
      ['bank', 'INTEGER NOT NULL DEFAULT 0'], ['last_ranked', 'INTEGER NOT NULL DEFAULT 0'],
      ['legend', "TEXT NOT NULL DEFAULT 'roka'"], ['arena', "TEXT NOT NULL DEFAULT 'neon'"],
    ];
    for (const [name, type] of columns) if (!have.has(name)) this.db.exec(`ALTER TABLE users ADD COLUMN ${name} ${type}`);
    this.db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
  }

  close() {
    this.db.close();
  }

  async register(rawName: string, password: string): Promise<User> {
    const name = rawName.normalize('NFKC');
    if (!/^[\p{L}\p{N}_]{3,16}$/u.test(name)) throw new UserError('A név 3–16 betű, szám vagy aláhúzás lehet.');
    if (password.length < 8 || password.length > 128) throw new UserError('A jelszó 8–128 karakter legyen.');
    if (this.byName(name)) throw new UserError('Ez a név már foglalt.');
    const salt = randomBytes(16);
    const hash = await kdf(password, salt, 64);
    const r = this.db
      .prepare('INSERT OR IGNORE INTO users (name, key, salt, hash, created) VALUES (?, ?, ?, ?, ?)')
      .run(name, keyOf(name), salt, hash, Date.now());
    if (!r.changes) throw new UserError('Ez a név már foglalt.');
    return { id: Number(r.lastInsertRowid), name };
  }

  async login(name: string, password: string): Promise<User> {
    const row = this.db.prepare('SELECT id, name, salt, hash FROM users WHERE key = ?').get(keyOf(name)) as
      { id: number; name: string; salt: Uint8Array; hash: Uint8Array } | undefined;
    // Ismeretlen névnél is számolunk, hogy a válaszidő ne árulja el, létezik-e a fiók.
    const hash = await kdf(password.slice(0, 129), row?.salt ?? new Uint8Array(16), 64);
    if (!row || !timingSafeEqual(hash, row.hash)) throw new UserError('Hibás név vagy jelszó.');
    return { id: row.id, name: row.name };
  }

  createSession(user: number): string {
    const token = randomBytes(32).toString('base64url');
    this.db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(sha(token), user, Date.now() + SESSION_DAYS * 864e5);
    return token;
  }

  session(token: string): User | undefined {
    const row = this.db
      .prepare('SELECT u.id, u.name FROM sessions s JOIN users u ON u.id = s.user WHERE s.token = ? AND s.expires > ?')
      .get(sha(token), Date.now()) as User | undefined;
    return row && { id: row.id, name: row.name };
  }

  endSession(token: string) {
    this.db.prepare('DELETE FROM sessions WHERE token = ?').run(sha(token));
  }

  byName(name: string) {
    return this.db.prepare('SELECT id, name FROM users WHERE key = ?').get(keyOf(name)) as User | undefined;
  }

  relations(id: number) {
    const rows = this.db.prepare(`
      SELECT u.id, u.name, f.accepted, f.a = ? AS mine FROM friends f
      JOIN users u ON u.id = CASE WHEN f.a = ? THEN f.b ELSE f.a END
      WHERE f.a = ? OR f.b = ? ORDER BY u.key`).all(id, id, id, id) as (User & { accepted: number; mine: number })[];
    const pick = (f: (r: (typeof rows)[number]) => unknown) => rows.filter(f).map((r) => ({ id: r.id, name: r.name }));
    return {
      friends: pick((r) => r.accepted),
      incoming: pick((r) => !r.accepted && !r.mine),
      outgoing: pick((r) => !r.accepted && r.mine),
    };
  }

  // ---------- profil és rangsor ----------

  /** A rang, a Mester feletti pontcsökkenést is elszámolva. */
  rank(id: number, now = Date.now()): Rank {
    const r = this.db.prepare('SELECT tier, div, lp, games, mmr, bank, last_ranked FROM users WHERE id = ?').get(id) as Rank & { last_ranked: number };
    const days = r.last_ranked ? Math.floor((now - r.last_ranked) / 864e5) : 0;
    if (days < 1 || r.tier < 7) return r;
    const next = decay(r, days);
    this.db.prepare('UPDATE users SET lp = ?, tier = ?, bank = ?, last_ranked = ? WHERE id = ?')
      .run(next.lp, next.tier, next.bank, r.last_ranked + days * 864e5, id);
    return next;
  }

  rankView(id: number): RankView {
    const r = this.rank(id);
    return { tier: r.tier, div: r.div, lp: r.lp, games: r.games, label: rankLabel(r) };
  }

  badge(id: number): Badge {
    return this.db.prepare('SELECT avatar, level FROM users WHERE id = ?').get(id) as Badge;
  }

  cosmetics(id: number) {
    return this.db.prepare('SELECT legend, arena FROM users WHERE id = ?').get(id) as { legend: string; arena: string };
  }

  setCosmetics(id: number, legend: string, arena: string) {
    this.db.prepare('UPDATE users SET legend = ?, arena = ? WHERE id = ?').run(legend, arena, id);
  }

  setAvatar(id: number, avatar: string) {
    this.db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(avatar, id);
  }

  /** Egy befejezett meccs: tapasztalat, rangsoroltnál LP és MMR. Ugyanarra a meccsre csak egyszer. */
  record(id: number, match: string, mode: Mode, place: number, units: HistoryRow['units'], lobbyMmr: number, now = Date.now()) {
    if (this.db.prepare('SELECT 1 FROM results WHERE user = ? AND match = ?').get(id, match)) return;
    const u = this.db.prepare('SELECT level, xp FROM users WHERE id = ?').get(id) as { level: number; xp: number };
    let { level, xp } = u;
    xp += xpFor(place);
    while (xp >= xpNeed(level)) xp -= xpNeed(level++);
    let lp: number | null = null;
    let label: string | null = null;
    if (mode === 'ranked') {
      const s = settle(this.rank(id, now), place, lobbyMmr);
      lp = s.lp;
      label = rankLabel(s.rank);
      this.db.prepare('UPDATE users SET tier = ?, div = ?, lp = ?, games = ?, mmr = ?, bank = ?, last_ranked = ? WHERE id = ?')
        .run(s.rank.tier, s.rank.div, s.rank.lp, s.rank.games, s.rank.mmr, s.rank.bank, now, id);
    }
    this.db.prepare('UPDATE users SET level = ?, xp = ? WHERE id = ?').run(level, xp, id);
    this.db.prepare('INSERT INTO results (user, match, mode, place, lp, rank, units, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, match, mode, place, lp, label, JSON.stringify(units), now);
  }

  mmr(id: number) {
    return (this.db.prepare('SELECT mmr FROM users WHERE id = ?').get(id) as { mmr: number }).mmr;
  }

  profile(id: number, self: boolean): Profile {
    const u = this.db.prepare('SELECT id, name, avatar, level, xp, legend, arena FROM users WHERE id = ?').get(id) as
      { id: number; name: string; avatar: string; level: number; xp: number; legend: string; arena: string };
    const history = (this.db.prepare('SELECT id, mode, place, lp, rank, units, created FROM results WHERE user = ? ORDER BY created DESC LIMIT 20')
      .all(id) as (Omit<HistoryRow, 'units'> & { units: string })[]).map((r) => ({ ...r, units: JSON.parse(r.units) }));
    const s = this.db.prepare('SELECT COUNT(*) AS games, SUM(place <= 4) AS top4, SUM(place = 1) AS wins, AVG(place) AS avg FROM results WHERE user = ?')
      .get(id) as { games: number; top4: number | null; wins: number | null; avg: number | null };
    return {
      ...u, self, need: xpNeed(u.level), rank: this.rankView(id), history,
      stats: { games: s.games, top4: s.top4 ?? 0, wins: s.wins ?? 0, avgPlace: s.avg ? Math.round(s.avg * 10) / 10 : 0 },
    };
  }

  requestFriend(me: User, name: string) {
    const other = this.byName(name);
    if (!other) throw new UserError('Nincs ilyen nevű játékos.');
    if (other.id === me.id) throw new UserError('Saját magadat nem jelölheted be.');
    if (this.relations(me.id).friends.some((f) => f.id === other.id)) throw new UserError('Már barátok vagytok.');
    // Ha a másik már bejelölt minket, a kérés elfogadásnak számít.
    if (!this.acceptFriend(me.id, other.id))
      this.db.prepare('INSERT OR IGNORE INTO friends (a, b) VALUES (?, ?)').run(me.id, other.id);
  }

  acceptFriend(me: number, from: number) {
    return this.db.prepare('UPDATE friends SET accepted = 1 WHERE a = ? AND b = ?').run(from, me).changes > 0;
  }

  removeFriend(me: number, other: number) {
    this.db.prepare('DELETE FROM friends WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)').run(me, other, other, me);
  }
}
