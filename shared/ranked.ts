// Rangsorolt rendszer a TFT szabályai szerint (Riot TFT Ranked GYIK, 2026. március):
// - 100 LP-nél automatikus előléptetés, a maradék LP megmarad, nincs promóciós sorozat.
// - Top 4-gyel nem lehet LP-t veszíteni, 5. vagy rosszabb helyezéssel nem lehet nyerni.
// - Vas–Mester között rangszintet nem lehet visszaesni, csak divíziót, ha 0 LP-n áll és az MMR túl alacsony.
// - 5 besorolómeccs, egyenként legfeljebb 100 LP, veszteség nélkül; az első után ideiglenesen Vas II.
// - Mestertől nincs divízió; pontcsökkenés: 14 meccs tartalék, utána naponta 50/150/250 LP.
// A GYIK nem adja meg a helyezésenkénti LP-t és a Nagymester/Kihívó határt: ezek saját értékek.

export const TIERS = ['Vas', 'Bronz', 'Ezüst', 'Arany', 'Platina', 'Smaragd', 'Gyémánt', 'Mester', 'Nagymester', 'Kihívó'];
export const DIVISIONS = ['IV', 'III', 'II', 'I'];
export const MASTER = 7;
/** Mester feletti LP-határok. Az élő TFT-ben ezt a ranglista mérete dönti el. */
export const GRANDMASTER_LP = 400;
export const CHALLENGER_LP = 800;
export const PLACEMENT_GAMES = 5;
export const START_MMR = 1200;
const GAINS = [40, 30, 20, 10, -10, -20, -30, -40];
const PLACEMENT_GAINS = [100, 90, 80, 70, 55, 45, 35, 25];
const DECAY = [50, 150, 250];
const DEMOTE_LP = 75;

export type Rank = {
  tier: number; div: number; lp: number;
  /** Lejátszott rangsorolt meccsek; ennél kevesebbnél még besorolás folyik. */
  games: number; mmr: number;
  /** Mester felett: meccstartalék a pontcsökkenés ellen. */
  bank: number;
};
export const NEW_RANK: Rank = { tier: 0, div: 2, lp: 0, games: 0, mmr: START_MMR, bank: 0 };

/** A rang egyetlen számként: Vas IV 0 LP = 0, minden divízió 100, Mester 0 LP = 2800. */
export function rankValue(r: Pick<Rank, 'tier' | 'div' | 'lp'>) {
  return r.tier >= MASTER ? MASTER * 400 + r.lp : r.tier * 400 + r.div * 100 + r.lp;
}

export function rankLabel(r: Rank) {
  if (r.games === 0) return 'Rangsorolatlan';
  const name = r.tier >= MASTER ? TIERS[r.tier] : `${TIERS[r.tier]} ${DIVISIONS[r.div]}`;
  return r.games < PLACEMENT_GAMES ? `${name} (besorolás ${r.games}/${PLACEMENT_GAMES})` : name;
}

const masterTier = (lp: number) => (lp >= CHALLENGER_LP ? 9 : lp >= GRANDMASTER_LP ? 8 : MASTER);

/** LP hozzáadása előléptetéssel és divíziós lefokozással. */
export function applyLp(r: Rank, delta: number, mmr = r.mmr): Rank {
  const next = { ...r, lp: r.lp + delta };
  while (next.tier < MASTER && next.lp >= 100) {
    next.lp -= 100;
    if (++next.div > 3) { next.div = 0; next.tier++; }
  }
  if (next.tier >= MASTER) {
    next.lp = Math.max(0, next.lp);
    next.tier = masterTier(next.lp);
    next.div = 0;
    return next;
  }
  if (next.lp < 0) {
    // Csak divízión belül, és csak ha az MMR is alacsonyabb a rangnál
    const low = mmr < rankValue({ ...next, lp: 0 }) - 50;
    if (next.div > 0 && low) { next.div--; next.lp = DEMOTE_LP; } else next.lp = 0;
  }
  return next;
}

/** A helyezésért járó LP: alapérték, az MMR és a rang különbségével módosítva. */
export function lpFor(r: Rank, place: number) {
  const gap = (r.mmr - rankValue(r)) / 20;
  if (r.games < PLACEMENT_GAMES) return Math.round(Math.min(100, PLACEMENT_GAINS[place - 1] * (1 + Math.max(0, gap) / 50)));
  const raw = Math.round(GAINS[place - 1] + Math.max(-15, Math.min(15, gap)));
  return place <= 4 ? Math.max(0, raw) : Math.min(0, raw);
}

/** Az MMR a lobby átlagához képest várt helyezésből mozdul. */
export function mmrFor(r: Rank, place: number, lobbyMmr: number) {
  const expected = 4.5 - Math.max(-3.5, Math.min(3.5, (r.mmr - lobbyMmr) / 150));
  const k = r.games < 10 ? 80 : 40;
  return Math.round((k * (expected - place)) / 3.5);
}

/** Egy rangsorolt meccs elszámolása. */
export function settle(r: Rank, place: number, lobbyMmr: number): { rank: Rank; lp: number } {
  const lp = lpFor(r, place);
  const mmr = r.mmr + mmrFor(r, place, lobbyMmr);
  const rank = applyLp({ ...r, mmr, games: r.games + 1, bank: Math.min(14, r.bank + 1) }, lp, mmr);
  return { rank, lp };
}

/** Mester felett naponta fogy egy tartalék, ha az is elfogyott, az LP. Mesterből nem lehet visszaesni. */
export function decay(r: Rank, days: number): Rank {
  const next = { ...r };
  for (let i = 0; i < days && next.tier >= MASTER; i++) {
    if (next.bank > 0) next.bank--;
    else {
      next.lp = Math.max(0, next.lp - DECAY[next.tier - MASTER]);
      next.tier = masterTier(next.lp);
    }
  }
  return next;
}

/** Rangsorolt csapat: legfeljebb 3 fő, rangkorlátozással; Mestertől csak kettesben, 400 LP-n belül. */
export function partyAllowed(ranks: Rank[]): string | null {
  if (ranks.length > 3) return 'Rangsorolt meccsre legfeljebb 3 fős csapattal lehet menni.';
  const tierOf = (r: Rank) => (r.games < PLACEMENT_GAMES ? 0 : r.tier);
  const tiers = ranks.map(tierOf);
  const hi = Math.max(...tiers);
  const lo = Math.min(...tiers);
  if (hi >= MASTER) {
    const lps = ranks.map((r) => r.lp);
    if (ranks.length > 2 || lo < MASTER || Math.max(...lps) - Math.min(...lps) > 400)
      return 'Mestertől csak kettesben, egymástól legfeljebb 400 LP-re lehet rangsorolt meccsre menni.';
    return null;
  }
  const ok = lo <= 2 ? hi <= 3 : lo === 3 ? hi <= 4 : hi - lo <= 1;
  return ok ? null : 'A csapattagok rangja túl messze van egymástól a rangsorolt meccshez.';
}

/** Fiókszint: minden befejezett meccs ad tapasztalatot. */
export const xpNeed = (level: number) => 200 + level * 50;
export const xpFor = (place: number) => 60 + (8 - place) * 15;
