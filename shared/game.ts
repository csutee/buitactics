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
};
export type Ability = 'charm' | 'coin' | 'caps' | 'heal' | 'hades' | 'kick' | 'dance';

export const UNITS: Record<string, UnitDef> = {
  soki: {
    name: 'Sóki Virág', cost: 1, hp: 550, ad: 45, speed: 0.7, range: 4, armor: 20, mana: 60, ability: 'charm', skill: 'Bűbáj',
    text: 'Bűbájt küld a legközelebbi ellenfélre, aki 1/2/3 másodpercre elkábul.',
  },
  thommas: {
    name: 'Thommas Soprano', cost: 1, hp: 700, ad: 55, speed: 0.65, range: 1, armor: 40, mana: 80, ability: 'coin', skill: 'Érmefeldobás',
    text: 'Feldob egy érmét, és 1–3 aranyat ad a gazdájának.',
  },
  kartalib: {
    name: "Karta'lib", cost: 2, hp: 600, ad: 50, speed: 0.7, range: 4, armor: 25, mana: 60, ability: 'caps', skill: 'Sapkadobás',
    text: 'Sapkát dob a 3 legközelebbi ellenfélre, ami 4 mp alatt 170/255/430 sebzést okoz.',
  },
  szoboszlai: {
    name: 'Szoboszlai', cost: 2, hp: 550, ad: 50, speed: 0.75, range: 4, armor: 20, mana: 60, ability: 'kick', skill: 'Bombagól',
    text: 'Megerősített lövés: 190/285/480 sebzés a célpontnak és a mellette állóknak.',
  },
  kevin: {
    name: 'Kevin', cost: 2, hp: 700, ad: 55, speed: 0.7, range: 1, armor: 35, mana: 80, ability: 'dance', skill: 'Tánc és ének',
    text: 'Táncol és énekel: 1,5/1,75/2 mp-ig nem célozható, és visszatölti életereje 35/45/60%-át.',
  },
  csepszi: {
    name: 'Csepszi', cost: 3, hp: 1000, ad: 65, speed: 0.65, range: 1, armor: 50, mana: 70, ability: 'heal', skill: 'Pihenő',
    text: '2 mp alatt 330/520/950 életerőt gyógyul. Közben nem üt, de őt üthetik.',
  },
  desh: {
    name: 'DESH', cost: 3, hp: 900, ad: 0, speed: 0, range: 1, armor: 35, mana: 0, roams: true, skill: 'Kukatologatás',
    text: 'Folyamatosan járkál a zöld kukával. Akin átmegy, annak 30/46/105-öt sebez, és a 60%-át visszagyógyítja. Minél kevesebb az életereje, annál gyorsabb.',
  },
  aszabo: {
    name: 'Aszabokristof', cost: 5, hp: 900, ad: 65, speed: 0.8, range: 4, armor: 40, mana: 50, ability: 'hades', skill: 'Hádész',
    text: 'Először megidézi Hádészt, a Shiba Inut, és +40/60/200% sebzést és képességerőt, valamint 300/500/1500 életerőt kap. Utána 220/330/1200 sebzésű lövedéket küld.',
  },
  hades: { name: 'Hádész', cost: 0, hp: 650, ad: 60, speed: 0.9, range: 1, armor: 30, mana: 0 },
  creep: { name: 'Pince Patkány', cost: 0, hp: 250, ad: 20, speed: 0.6, range: 1, armor: 10, mana: 0 },
  golem: { name: 'Várfal Gólem', cost: 0, hp: 1100, ad: 70, speed: 0.6, range: 1, armor: 35, mana: 0 },
};
export const SHOP_UNITS = Object.keys(UNITS).filter((k) => UNITS[k].cost > 0);

export type ItemDef = {
  name: string; icon: string; text: string;
  hp?: number; ad?: number; speed?: number; armor?: number; mana?: number; crit?: number;
};
export const ITEMS: Record<string, ItemDef> = {
  blade: { name: 'Bicska', icon: '🗡️', text: '+15% sebzés', ad: 0.15 },
  bow: { name: 'Csúzli', icon: '🏹', text: '+15% támadási sebesség', speed: 0.15 },
  tear: { name: 'Szódavíz', icon: '💧', text: '+15 kezdő mana', mana: 15 },
  vest: { name: 'Bőrkabát', icon: '🧥', text: '+20 páncél', armor: 20 },
  belt: { name: 'Derékszíj', icon: '🥋', text: '+150 életerő', hp: 150 },
  glove: { name: 'Bokszkesztyű', icon: '🥊', text: '+20% kritikus esély', crit: 0.2 },
};

export const MANA_PER_ATTACK = 10;
/** Képességek számai; a tömbök indexe a csillagszám. */
export const SKILL = {
  capDamage: [0, 170, 255, 430], capTicks: 8, capTickMs: 500,
  kickDamage: [0, 190, 285, 480],
  healMs: 2000, healAmount: [0, 330, 520, 950],
  danceMs: [0, 1500, 1750, 2000], danceHeal: [0, 0.35, 0.45, 0.6],
  deshLeech: [0, 30, 46, 105], deshHeal: 0.6, deshStep: [150, 500], // ms/hexa kevés, illetve teli életerőnél
  hadesBuff: [0, 0.4, 0.6, 2], hadesHp: [0, 300, 500, 1500], boltDamage: [0, 220, 330, 1200],
};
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
export type BattleEvent =
  | { t: number; k: 'move'; u: number; cell: number; d: number }
  | { t: number; k: 'atk'; u: number; v: number; hp: number; mana: number; crit: boolean; dmg: number }
  | { t: number; k: 'cast'; u: number; d: number; ability: Ability }
  | { t: number; k: 'throw'; u: number; v: number; d: number; look: 'charm' | 'cap' | 'bigball' | 'bolt' }
  | { t: number; k: 'hit'; u: number; v: number; hp: number; dmg: number }
  | { t: number; k: 'heal'; u: number; hp: number; n: number }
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
};
export type GameView = {
  stage: number; round: number; kind: RoundKind; phase: 'carousel' | 'planning' | 'combat' | 'result';
  startedAt: number; endsAt: number; now: number; me: number;
  gold: number; xp: number; shop: (string | null)[]; locked: boolean; items: string[];
  players: PlayerView[];
  watching: number; units: Unit[];
  battleId: number | null; battleSide: 0 | 1; opponent: string | null;
  outcome: { won: boolean; damage: number } | null;
  over: boolean;
};
export type CarouselView = {
  units: { def: string; item: string; taken: number | null; x: number; z: number }[];
  players: { idx: number; x: number; z: number; free: boolean }[];
};
export type GameMessage = { game?: GameView; battle?: Battle; carousel?: CarouselView };
export type GameAction =
  | { type: 'buy'; i: number } | { type: 'reroll' } | { type: 'xp' } | { type: 'lock' }
  | { type: 'move'; uid: number; slot: number } | { type: 'sell'; uid: number }
  | { type: 'item'; i: number; uid: number } | { type: 'watch'; idx: number }
  | { type: 'walk'; x: number; z: number };
