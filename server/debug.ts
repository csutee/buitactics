// Fejlesztői parancssori eszköz: közvetlenül az adatbázist írja, a játékból nem érhető el.
// Használat:
//   npm run debug -- rank <játékosnév> <rang> [divízió] <LP>
//   npm run debug -- rank Csutee Arany II 55
//   npm run debug -- rank Csutee Mester 350
//   npm run debug -- reset <játékosnév>
import { DatabaseSync } from 'node:sqlite';
import { DIVISIONS, MASTER, NEW_RANK, PLACEMENT_GAMES, TIERS, applyLp, rankLabel, rankValue, type Rank } from '../shared/ranked.ts';

const ENGLISH = ['iron', 'bronze', 'silver', 'gold', 'platinum', 'emerald', 'diamond', 'master', 'grandmaster', 'challenger'];
const fail = (msg: string): never => {
  console.error(msg);
  console.error('Használat: npm run debug -- rank <név> <rang> [IV|III|II|I] <LP>   vagy   npm run debug -- reset <név>');
  console.error(`Rangok: ${TIERS.join(', ')}`);
  process.exit(1);
};

const [cmd, name, ...rest] = process.argv.slice(2);
if (!cmd || !name) fail('Hiányzó paraméter.');
const db = new DatabaseSync(process.env.DB_PATH ?? 'data/buitactics.db');
const user = db.prepare('SELECT id, name, mmr, games, bank FROM users WHERE key = ?').get(name.normalize('NFKC').toLowerCase()) as
  { id: number; name: string; mmr: number; games: number; bank: number } | undefined;
if (!user) fail(`Nincs ilyen játékos: ${name}`);
const u = user!;

let rank: Rank;
if (cmd === 'reset') {
  rank = { ...NEW_RANK };
} else if (cmd === 'rank') {
  const tierName = (rest[0] ?? '').toLowerCase();
  const tier = Math.max(TIERS.findIndex((t) => t.toLowerCase() === tierName), ENGLISH.indexOf(tierName));
  if (tier < 0) fail(`Ismeretlen rang: ${rest[0]}`);
  const hasDiv = tier < MASTER;
  const div = hasDiv ? DIVISIONS.indexOf((rest[1] ?? '').toUpperCase()) : 0;
  if (div < 0) fail(`Ismeretlen divízió: ${rest[1]} (IV, III, II vagy I)`);
  const lp = Number(rest[hasDiv ? 2 : 1]);
  if (!Number.isInteger(lp) || lp < 0 || (hasDiv && lp > 99)) fail(hasDiv ? 'Az LP 0 és 99 közötti egész legyen.' : 'Az LP nemnegatív egész legyen.');
  // Mester felett az LP dönti el a rangot (Mester / Nagymester / Kihívó)
  const base = { tier: Math.min(tier, MASTER), div, lp: 0, games: Math.max(PLACEMENT_GAMES, u.games), mmr: 0, bank: Math.max(u.bank, 14) };
  rank = applyLp(base, lp);
  // Az MMR a rangnak megfelelő legyen, hogy az LP-nyereség semleges maradjon
  rank.mmr = rankValue(rank);
} else {
  rank = fail(`Ismeretlen parancs: ${cmd}`);
}

db.prepare('UPDATE users SET tier = ?, div = ?, lp = ?, games = ?, mmr = ?, bank = ?, last_ranked = ? WHERE id = ?')
  .run(rank.tier, rank.div, rank.lp, rank.games, rank.mmr, rank.bank, rank.games ? Date.now() : 0, u.id);
db.close();
console.log(`${u.name}: ${rankLabel(rank)}, ${rank.lp} LP (MMR ${rank.mmr}). Frissítsd a böngészőt.`);
