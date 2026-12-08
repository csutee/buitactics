// A játék összes hangolható száma és a szerver–kliens közös típusai.

export type UnitDef = {
  name: string;
  cost: number; // 0: szörny, nem kerül a boltba
  hp: number;
  ad: number;
  speed: number; // támadás/mp
  range: number; // hexa
  armor: number;
  mana: number; // 0: nincs képessége
  ability?: Ability;
  skill?: string; // a képesség neve
  text?: string;
  roams?: boolean; // nem támad, hanem járkál
  traits?: string[];
};
export type Ability = 'charm' | 'coin' | 'caps' | 'heal' | 'hades' | 'kick' | 'dance' | 'key' | 'quiz' | 'aim' | 'wave';

export const UNITS: Record<string, UnitDef> = {
  soki: {
    name: 'Sóki Virág', cost: 1, hp: 550, ad: 45, speed: 0.7, range: 4, armor: 20, mana: 60, ability: 'charm', skill: 'Bűbáj', traits: ['debrecen', 'hazas'],
    text: 'Bűbájt küld a legközelebbi ellenfélre, aki {stun} másodpercre elkábul.',
  },
  thommas: {
    name: 'Thommas Soprano', cost: 1, hp: 700, ad: 55, speed: 0.65, range: 1, armor: 40, mana: 80, ability: 'coin', skill: 'Érmefeldobás', traits: ['seemta', 'scammer'],
    text: 'Feldob egy érmét, és 1–3 aranyat ad a gazdájának.',
  },
  kartalib: {
    name: "Karta'lib", cost: 2, hp: 600, ad: 50, speed: 0.7, range: 4, armor: 25, mana: 60, ability: 'caps', skill: 'Sapkadobás', traits: ['koldus', 'discord'],
    text: 'Sapkát dob a 3 legközelebbi ellenfélre, ami 4 mp alatt {capDamage} sebzést okoz.',
  },
  szoboszlai: {
    name: 'Szoboszlai', cost: 2, hp: 550, ad: 50, speed: 0.75, range: 4, armor: 20, mana: 60, ability: 'kick', skill: 'Bombagól', traits: ['celeb', 'futballista', 'hazas'],
    text: 'Megerősített lövés: {kickDamage} sebzés a célpontnak és a mellette állóknak.',
  },
  kevin: {
    name: 'Kevin', cost: 2, hp: 700, ad: 55, speed: 0.7, range: 1, armor: 35, mana: 80, ability: 'dance', skill: 'Tánc és ének', traits: ['rapsztar', 'celeb'],
    text: 'Táncol és énekel: {danceMs} mp-ig nem célozható, és visszatölt {danceHeal} életerőt.',
  },
  csepszi: {
    name: 'Csepszi', cost: 3, hp: 1000, ad: 65, speed: 0.65, range: 1, armor: 50, mana: 70, ability: 'heal', skill: 'Pihenő', traits: ['maszo', 'a4', 'paksi', 'seemta'],
    text: '2 mp alatt {healAmount} életerőt gyógyul. Közben nem üt, de őt üthetik.',
  },
  desh: {
    name: 'DESH', cost: 3, hp: 900, ad: 0, speed: 0, range: 1, armor: 35, mana: 0, roams: true, skill: 'Kukatologatás', traits: ['rapsztar', 'celeb', 'suv'],
    text: 'Folyamatosan járkál a zöld kukával. Akin átmegy, annak {deshLeech} sebzést okoz, és a 60%-át visszagyógyítja. Minél kevesebb az életereje, annál gyorsabb.',
  },
  bui: {
    name: 'Bui', cost: 3, hp: 800, ad: 50, speed: 0.7, range: 3, armor: 30, mana: 70, ability: 'quiz', skill: 'Röpdolgozat', traits: ['debrecen', 'a4'],
    text: 'Az angoltanár röpdolgozatot oszt ki a 4 legközelebbi ellenfélnek: {quizDamage} sebzés, és aki 50% életerő alá kerül, megbukik és 1,5 mp-re elkábul.',
  },
  borgi: {
    name: 'Borgi', cost: 4, hp: 1050, ad: 70, speed: 0.7, range: 1, armor: 45, mana: 80, ability: 'key', skill: 'Mitikus kulcs', traits: ['hazas', 'raidleader'],
    text: '5 mp-ig maga körül pörgeti mitikus kulcsát: a körülötte állóknak összesen {keyDamage} sebzést okoz. Közben nem üt.',
  },
  aszabo: {
    name: 'Aszabokristof', cost: 5, hp: 900, ad: 65, speed: 0.8, range: 4, armor: 40, mana: 50, ability: 'hades', skill: 'Hádész', traits: ['koldus', 'casino'],
    text: 'Először megidézi Hádészt, a Shiba Inut, és {hadesBuff} sebzést és képességerőt, valamint {hadesHp} életerőt kap. Utána {boltDamage} sebzésű lövedéket küld.',
  },
  aqua: {
    name: 'Aqua', cost: 4, hp: 800, ad: 60, speed: 0.75, range: 4, armor: 30, mana: 70, ability: 'wave', skill: 'Hullám', traits: ['gorcs', 'gazdag'],
    text: 'Hatalmas hullámot küld a célpontja felé: a sávjában mindenkinek {waveDamage} sebzést okoz, 2 hexányit elsodorja és 1 mp-re elkábítja.',
  },
  gmar: {
    name: 'Gmar', cost: 5, hp: 1000, ad: 70, speed: 0.75, range: 3, armor: 45, mana: 80, ability: 'aim', skill: 'Aim Assist', traits: ['suv', 'gazdag'],
    text: 'Bekapcsolja a kontrolleren az aim assistet: célkeresztet rak az 5 legközelebbi ellenfélre, aztán sorban végiglő rajtuk, mindegyiknek {aimDamage} sebzéssel.',
  },
  hades: { name: 'Hádész', cost: 0, hp: 650, ad: 60, speed: 0.9, range: 1, armor: 30, mana: 0 },
  creep: { name: 'Pince Patkány', cost: 0, hp: 250, ad: 20, speed: 0.6, range: 1, armor: 10, mana: 0 },
  golem: { name: 'Várfal Gólem', cost: 0, hp: 1100, ad: 70, speed: 0.6, range: 1, armor: 35, mana: 0 },
};
/** Egy fokozat bónusza; az ad, speed, ap és hpPct szorzó (0,15 = +15%), a többi hozzáadódik. */
export type TraitBonus = { hp?: number; hpPct?: number; ad?: number; speed?: number; armor?: number; mana?: number; ap?: number; crit?: number };
export type TraitDef = {
  name: string; icon: string; text: string;
  /** members: csak a jelleg egységei kapják, team: az egész csapat. Növekvő count szerint. */
  tiers: { count: number; members?: TraitBonus; team?: TraitBonus }[];
};
/** Jellegek. A különleges hatások (pajzs, arany, kábítás, gyógyulás) számai a TRAIT_FX-ben, a kódjuk a combat.ts-ben. */
export const TRAITS: Record<string, TraitDef> = {
  debrecen: {
    name: 'Debrecen', icon: '🏛️', text: 'Egyetemi diploma: a tanult debreceniek +25% képességerőt és +20 kezdő manát kapnak.',
    tiers: [{ count: 2, members: { ap: 0.25, mana: 20 } }],
  },
  hazas: {
    name: 'Házas', icon: '💍', text: 'Elkötelezettség: a házasok +15/25% sebzést és képességerőt kapnak, és nem adják fel: harconként egyszer, 40% életerő alatt 300/450 életerőt gyógyulnak.',
    tiers: [{ count: 2, members: { ad: 0.15, ap: 0.15 } }, { count: 3, members: { ad: 0.25, ap: 0.25 } }],
  },
  a4: {
    name: 'A4-es lap követő', icon: '📄', text: 'Puskázás: saját gondolat nincs, ezért a harc elején lemásolják a csapat legerősebb egységének sebzését és páncélját, ha az nagyobb a sajátjuknál.',
    tiers: [{ count: 2 }],
  },
  koldus: { name: 'Koldus', icon: '🪙', text: 'Donate jött: minden képességhasználat +1 aranyat ad, harconként legfeljebb 3-at.', tiers: [{ count: 2 }] },
  rapsztar: {
    name: 'Rapsztár', icon: '👑', text: 'A legnagyobb királyok: +15% sebzés és +30% támadási sebesség, és minden ölés további +10% támadási sebességet ad.',
    tiers: [{ count: 2, members: { ad: 0.15, speed: 0.3 } }],
  },
  celeb: {
    name: 'Celeb', icon: '📸', text: 'Híresség: (2) a rajongók miatt a 2 legközelebbi ellenfél 1 mp-re elkábul a harc elején. (3) A celebek +20% életerőt is kapnak.',
    tiers: [{ count: 2 }, { count: 3, members: { hpPct: 0.2 } }],
  },
  seemta: {
    name: 'SeeMTA', icon: '🚗', text: 'Autókereskedés San Andreasban: +15 páncél, és a harc végén minden életben maradt SeeMTA-s elad egy kocsit 1 aranyért.',
    tiers: [{ count: 2, members: { armor: 15 } }],
  },
  paksi: {
    name: 'Paksi pacek', icon: '☢️', text: 'Egyedi – Sugárzás: +200 életerő, és másodpercenként 35 sebzést okoz minden 2 hexán belüli ellenfélnek. A képességerő növeli.',
    tiers: [{ count: 1, members: { hp: 200 } }],
  },
  // Egyelőre egy egységük van: akkor kapcsolnak be, ha egy második hős is megkapja őket.
  futballista: {
    name: 'Futballista', icon: '⚽', text: 'Sportemberek: +20% támadási sebesség és +15% életerő.',
    tiers: [{ count: 2, members: { speed: 0.2, hpPct: 0.15 } }],
  },
  maszo: {
    name: 'Mászó', icon: '🧗', text: 'Kalandvágy: +20 páncél, és a harc elején átmásznak az ellenfél hátsó sorába.',
    tiers: [{ count: 2, members: { armor: 20 } }],
  },
  casino: {
    name: 'Casino', icon: '🎰', text: 'Kriptohuszárok: minden támadásnál 15% eséllyel jackpot (háromszoros sebzés), de 10% eséllyel bebuknak (fél sebzés).',
    tiers: [{ count: 2 }],
  },
  scammer: {
    name: 'Scammer', icon: '🃏', text: 'Átverés: minden támadásuk 10 manát lop el a célponttól, és magának tartja.',
    tiers: [{ count: 2 }],
  },
  raidleader: {
    name: 'Raid leader', icon: '📯', text: 'Osztja az észt és a feladatokat: az egész csapat +10% sebzést, +10 páncélt és +10 kezdő manát kap.',
    tiers: [{ count: 2, team: { ad: 0.1, armor: 10, mana: 10 } }],
  },
  gazdag: {
    name: 'Gazdaggyerek', icon: '💸', text: 'Apuci pénze: (1) egyedül harc közben 15 másodpercenként 1 aranyat dob. (2) Behívják apukájukat, aki drága autójával végighajt az ellenfeleken: 350 sebzés és 1 mp kábulás mindenkinek, akit elüt.',
    tiers: [{ count: 1 }, { count: 2 }],
  },
  suv: {
    name: 'SUV', icon: '🚙', text: 'Nagy, nehéz terepjáró: +250 életerő és +25 páncél.',
    tiers: [{ count: 2, members: { hp: 250, armor: 25 } }],
  },
  gorcs: {
    name: 'Görcs', icon: '😖', text: 'Görcsös kattintgatás: +30% támadási sebesség és +15 kezdő mana.',
    tiers: [{ count: 2, members: { speed: 0.3, mana: 15 } }],
  },
  discord: {
    name: 'Discord', icon: '🎧', text: 'Egész nap online: a Discordosok harc közben másodpercenként +4 manát kapnak.',
    tiers: [{ count: 2 }],
  },
};
export const TRAIT_FX = {
  hazasHeal: [0, 300, 450], hazasBelow: 0.4,
  koldusMax: 3,
  rapsztarPerKill: 0.1,
  celebStunMs: 1000, celebTargets: 2,
  seemtaGold: 1,
  maszoMs: 600,
  casinoJackpot: 0.15, casinoBust: 0.1,
  scamMana: 10,
  discordMana: 4,
  gazdagGoldMs: 15_000,
  /** Apuci autója: ennyi ms-nál indul, és hexánként ennyi ms alatt halad (lassan, hogy látszódjon). */
  carAt: 5000, carStepMs: 320, carDamage: 350, carStunMs: 1000,
  radTickMs: 1000, radDamage: 35, radRange: 2,
};
export type ActiveTrait = { id: string; count: number; /** az elért fokozat, 0: még nincs */ tier: number };
/** A táblán lévő különböző egységek jellegei, mint a TFT-ben: két egyforma hős egynek számít. */
export function activeTraits(units: { def: string }[]): ActiveTrait[] {
  const counts = new Map<string, number>();
  for (const def of new Set(units.map((u) => u.def))) for (const t of UNITS[def]?.traits ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].map(([id, count]) => ({ id, count, tier: TRAITS[id].tiers.filter((x) => count >= x.count).length }))
    .sort((a, b) => b.tier - a.tier || b.count - a.count || TRAITS[a.id].name.localeCompare(TRAITS[b.id].name, 'hu'));
}

export const SHOP_UNITS = Object.keys(UNITS).filter((k) => UNITS[k].cost > 0);
/** A gyakorlópályán az ellenfél oldalára lerakható szörnyek (a hősök mellett). */
export const MOBS = ['creep', 'golem', 'hades'];

export { AUGMENTS, AUGMENT_IDS, AUGMENT_ROUNDS, AUGMENT_CHOICES, AUGMENT_EXTRA_MS, AUG_FX, type AugmentDef } from './augments.ts';
export { ITEMS, COMPONENTS, COMPLETED, COMPONENT_IDS, COMPLETED_IDS, addItem, combine, type ItemDef } from './items.ts';

export const MANA_PER_ATTACK = 10;
/** Képességek számai; a tömbök indexe a csillagszám. */
export const SKILL = {
  capDamage: [0, 170, 255, 430], capTicks: 8, capTickMs: 500,
  kickDamage: [0, 190, 285, 480],
  healMs: 2000, healAmount: [0, 330, 520, 950],
  danceMs: [0, 1500, 1750, 2000], danceHeal: [0, 0.35, 0.45, 0.6],
  deshLeech: [0, 30, 46, 105], deshHeal: 0.6, deshStep: [150, 500], // ms/hexa kevés, illetve teli életerőnél
  quizDamage: [0, 170, 260, 520], quizTargets: 4, quizFail: 0.5, quizStunMs: 1500,
  keyMs: 5000, keyTickMs: 500, keyDamage: [0, 360, 540, 1600], // a teljes sebzés ellenfelenként
  waveDamage: [0, 280, 420, 1100], waveLength: 9, waveWidth: 0.8, waveStepMs: 220, waveCastMs: 900, wavePush: 2, wavePushMs: 450, waveStunMs: 1000,
  aimDamage: [0, 300, 450, 1600], aimTargets: 5, aimMarkMs: 1200, aimGapMs: 350, aimFlyMs: 150,
  hadesBuff: [0, 0.4, 0.6, 2], hadesHp: [0, 300, 500, 1500], boltDamage: [0, 220, 330, 1200],
};
/**
 * A képességleírások {kulcs} helyőrzői: csillagszintenkénti értékek, és hogy mi szerint skálázódnak.
 * ap: képességerővel szorzódik (alapból 100%), hp: a max. életerő százaléka, star: csak a csillagszinttől függ.
 * Az értékek ugyanazok, amikkel a harc számol (SKILL), így a leírás nem csúszhat el tőlük.
 */
export type Scale = 'ap' | 'hp' | 'star';
export const ABILITY_VALUES: Record<string, { vals: number[]; by: Scale; pct?: boolean; plus?: boolean }> = {
  stun: { vals: [0, 1, 2, 3], by: 'star' },
  capDamage: { vals: SKILL.capDamage, by: 'ap' },
  kickDamage: { vals: SKILL.kickDamage, by: 'ap' },
  danceMs: { vals: SKILL.danceMs.map((x) => x / 1000), by: 'star' },
  danceHeal: { vals: SKILL.danceHeal.map((x) => x * 100), by: 'hp', pct: true },
  healAmount: { vals: SKILL.healAmount, by: 'ap' },
  deshLeech: { vals: SKILL.deshLeech, by: 'ap' },
  quizDamage: { vals: SKILL.quizDamage, by: 'ap' },
  keyDamage: { vals: SKILL.keyDamage, by: 'ap' },
  hadesBuff: { vals: SKILL.hadesBuff.map((x) => x * 100), by: 'star', pct: true, plus: true },
  hadesHp: { vals: SKILL.hadesHp, by: 'star', plus: true },
  boltDamage: { vals: SKILL.boltDamage, by: 'ap' },
  waveDamage: { vals: SKILL.waveDamage, by: 'ap' },
  aimDamage: { vals: SKILL.aimDamage, by: 'ap' },
};
export const SCALE_LABEL: Record<Scale, string> = { ap: '🪄 100% képességerő', hp: '❤️ max. életerő', star: '⭐ csillagszint' };
export type AbilityPart = string | { vals: number[]; by: Scale; pct?: boolean; plus?: boolean };
/** A leírás szövegrészekre és értékekre bontva (a kliens kiemeli az aktuális csillagszintet). */
export function abilityParts(text: string): AbilityPart[] {
  return text.split(/(\{\w+\})/).filter(Boolean).map((p) => (/^\{\w+\}$/.test(p) ? ABILITY_VALUES[p.slice(1, -1)] : p));
}
/** Egy érték csillagszintenként, pl. "+40/60/200%". */
export const formatValues = (v: { vals: number[]; pct?: boolean; plus?: boolean }) =>
  `${v.plus ? '+' : ''}${v.vals.slice(1).map((x) => String(x).replace('.', ',')).join('/')}${v.pct ? '%' : ''}`;
/** Sima szöveg (pl. a böngésző title-jéhez). */
export const abilityPlain = (text: string) =>
  abilityParts(text).map((p) => (typeof p === 'string' ? p : `${formatValues(p)} (${SCALE_LABEL[p.by].replace(/^\S+ /u, '')})`)).join('');
export const STAR_HP = [0, 1, 1.8, 3.24];
export const STAR_AD = [0, 1, 1.5, 2.25];
export const STUN_MS = [0, 1000, 2000, 3000];
export const BENCH = 9;
export const COLS = 7;
export const ROWS = 4; // egy játékos térfele
export const MAX_LEVEL = 10;
/** XP_NEED[szint]: ennyi XP kell a következő szinthez. */
export const XP_NEED = [0, 2, 2, 6, 10, 20, 36, 60, 68, 68];
export const STAGE_DAMAGE = [0, 0, 2, 5, 7, 9, 11, 17, 150];
export const PLANNING_MS = 30_000;
/** A szörnyes körök előtt nincs mit sokat tervezni: az 1. szakaszban 5, a 2-7-től 10 mp. */
export const pvePlanningMs = (stage: number) => (stage <= 1 ? 5000 : 10_000);

/** Hexa mérete és a cella közepe a tábla síkjában (x, z), az A oldal nézetéből. A kliens is ezt rajzolja. */
export const HEX = 1.45;
export const cellXZ = (cell: number): [number, number] => {
  const r = Math.floor(cell / COLS);
  return [((cell % COLS) - 3 + (r % 2 ? 0.25 : -0.25)) * HEX, (r - 3.5) * HEX * 0.87];
};
/** A kabala ennyi ms alatt tesz meg egy egységnyi utat. */
export const WALK_MS = 170;
/** Szörnyek zsákmánya: orbok, amiket a kabalával kell felvenni. */
export const LOOT = {
  /** Ilyen közel kell elmenni az orb mellett. */
  pickRadius: 0.8,
  /** A szörny halála után ennyivel jelenik meg az orb. */
  dropMs: 700,
  /** A tárgy ennyi ideig repül a tárgypadra; utána kerül oda. */
  flyMs: 1100,
  /** A tárgyat nem vivő kis szörnyek aranya. */
  creepGold: 1,
};
export type Orb = {
  id: number; kind: 'gold' | 'item'; item?: string; n?: number;
  /** Hol fekszik a gazda tábláján, és mikor jelenik meg (szerveridő). */
  x: number; z: number; at: number;
  /** Mikor vették fel; null, ha még ott van. */
  taken: number | null;
};
/** Bolt esélyei szintenként, 1–5 költségű egységekre. A hiányzó költségek esélye a meglévőkre oszlik. */
export const ODDS = [
  [], [100, 0, 0, 0, 0], [100, 0, 0, 0, 0], [75, 25, 0, 0, 0], [55, 30, 15, 0, 0], [45, 33, 20, 2, 0],
  [30, 40, 25, 5, 0], [19, 30, 40, 10, 1], [17, 24, 32, 24, 3], [15, 18, 25, 30, 12], [5, 10, 20, 40, 25],
];
/** A TFT-ben 30/25/18/10/9, de ott jóval több a hős. Amíg kevés van, bővebb készlet kell 8 játékosnak. */
export const POOL = [0, 80, 50, 36, 20, 12];

export const sellValue = (def: string, star: number) => {
  const { cost } = UNITS[def];
  return star === 1 ? cost : cost * 3 ** (star - 1) - (cost > 1 ? 1 : 0);
};
export const interest = (gold: number) => Math.min(5, Math.floor(gold / 10));
export const streakGold = (streak: number) => {
  const n = Math.abs(streak);
  return n >= 6 ? 3 : n === 5 ? 2 : n >= 3 ? 1 : 0;
};

export type RoundKind = 'carousel' | 'pve' | 'pvp';
export function roundKind(stage: number, round: number): RoundKind {
  if (stage === 1) return round === 1 ? 'carousel' : 'pve';
  return round === 4 ? 'carousel' : round === 7 ? 'pve' : 'pvp';
}
export const roundsIn = (stage: number) => (stage === 1 ? 4 : 7);

/** 0–8: kispad. 9-től: tábla, (slot - 9) = sor * 7 + oszlop, ahol a 0. sor az első vonal. */
export type Unit = { uid: number; def: string; star: number; items: string[]; slot: number };

export type Fighter = {
  id: number; def: string; star: number; items: string[]; side: 0 | 1; cell: number;
  hp: number; maxHp: number; mana: number; maxMana: number;
  summoned?: boolean; // csak a 'spawn' eseménytől látszik
};
export type ThrowLook = 'charm' | 'cap' | 'bigball' | 'bolt' | 'paper' | 'aim';
export type BattleEvent =
  | { t: number; k: 'move'; u: number; cell: number; d: number }
  | { t: number; k: 'atk'; u: number; v: number; hp: number; mana: number; crit: boolean; dmg: number }
  | { t: number; k: 'cast'; u: number; d: number; ability: Ability }
  | { t: number; k: 'throw'; u: number; v: number; d: number; look: ThrowLook }
  /** Aim Assist célkereszt az ellenfélen */
  | { t: number; k: 'mark'; u: number; v: number; d: number }
  /** Aqua hulláma: a cellától a célpont felé söpör végig d ms alatt */
  | { t: number; k: 'wave'; u: number; cell: number; to: number; d: number }
  /** Apuci autója: a pálya szélétől a cellákon át halad, hexánként step ms alatt, aztán kimegy. */
  | { t: number; k: 'car'; u: number; side: 0 | 1; path: number[]; step: number; look?: 'truck' }
  /** Egy augment hatása bekapcsolt ennél az egységnél (csak a felirathoz). */
  | { t: number; k: 'aug'; u: number; id: string }
  | { t: number; k: 'spin'; u: number; cell: number; d: number }
  | { t: number; k: 'hit'; u: number; v: number; hp: number; dmg: number }
  | { t: number; k: 'heal'; u: number; hp: number; n: number }
  | { t: number; k: 'shield'; u: number; n: number }
  | { t: number; k: 'dot'; u: number; d: number }
  | { t: number; k: 'spawn'; u: number }
  | { t: number; k: 'buff'; u: number; hp: number; maxHp: number }
  | { t: number; k: 'stun'; u: number; d: number }
  | { t: number; k: 'gold'; u: number; n: number }
  | { t: number; k: 'die'; u: number };
/** A cellák az A oldal nézetéből: 8 sor × 7 oszlop, A a 4–7. sorban. B nézete: 55 - cella. */
export type Battle = {
  id: number; startAt: number; fighters: Fighter[]; events: BattleEvent[];
  duration: number; winner: 0 | 1 | null; survivors: number;
};

export type PlayerView = {
  idx: number; name: string; bot: boolean; hp: number; level: number; streak: number; place: number | null;
  legend: string; arena: string;
  augments: string[];
  /** A kabala helye a saját tábláján (x, z). */
  pos: [number, number];
};
export type GameView = {
  stage: number; round: number; kind: RoundKind; phase: 'carousel' | 'planning' | 'combat' | 'result';
  startedAt: number; endsAt: number; now: number; me: number;
  gold: number; xp: number; shop: (string | null)[]; locked: boolean; items: string[];
  /** A saját augmentajánlat, amíg nem választottunk; és hogy a sorsolást elhasználtuk-e már. */
  augmentOffer: string[] | null; augmentRerolled: boolean;
  players: PlayerView[];
  watching: number; units: Unit[];
  battleId: number | null; battleSide: 0 | 1; opponent: string | null;
  outcome: { won: boolean; damage: number } | null;
  over: boolean;
  /** Az ellenfél táblája (saját nézőpontjából, mint a units), harc nélkül is látszik:
   *  a gyakorlópályán, és a szörnyes körök tervezésekor a szörnyek. */
  sandbox: boolean; enemy: Unit[];
  /** Kinek a tábláján vagyunk: harcban a gazdáé, különben a nézett játékosé. */
  board: number;
  /** Harcban a vendég (aki átjött a gazda táblájára), különben null. */
  guest: number | null;
  /** Harcban a másik fél kispadja (szellemnél üres). */
  otherBench: Unit[];
  /** A nézett tábla zsákmányorbjai. */
  orbs: Orb[];
};
export type CarouselView = {
  units: { def: string; item: string; taken: number | null; x: number; z: number }[];
  players: { idx: number; x: number; z: number; free: boolean }[];
};
export type GameMessage = { game?: GameView; battle?: Battle; carousel?: CarouselView };
export type GameAction =
  | { type: 'buy'; i: number } | { type: 'reroll' } | { type: 'xp' } | { type: 'lock' }
  | { type: 'move'; uid: number; slot: number } | { type: 'sell'; uid: number }
  | { type: 'item'; i: number; uid: number } | { type: 'forge'; i: number; j: number } | { type: 'watch'; idx: number }
  | { type: 'walk'; x: number; z: number }
  | { type: 'augment'; i: number } | { type: 'augmentReroll' }
  // Csak a gyakorlópályán:
  | { type: 'spawn'; def: string; star: number; enemy: boolean } | { type: 'remove'; uid: number }
  | { type: 'clear'; enemy: boolean } | { type: 'fight' };
