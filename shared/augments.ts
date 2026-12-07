// Augmentek: a választott körökben 3 ajánlatból egyet kap a játékos, és a meccs végéig nála marad.
// A gazdasági hatások kódja a server/game.ts-ben, a harciaké a server/combat.ts-ben van; a számok itt.

export type AugmentDef = {
  name: string; icon: string; text: string;
  /** Kiről szól (arckép a kártyán). */
  hero: string;
  kind: 'econ' | 'combat';
};

export const AUGMENTS: Record<string, AugmentDef> = {
  // ---------- gazdaság ----------
  piramis: {
    name: 'Thommas üzleti ajánlata', icon: '🔺', hero: 'thommas', kind: 'econ',
    text: 'Most 4 aranyat kapsz, és minden kör elején további 2-t. Minden 5. körben viszont Thommas lelép a pénzed felével.',
  },
  doge: {
    name: 'Shiba Inu tőzsde', icon: '🐕', hero: 'aszabo', kind: 'econ',
    text: 'Hádész vigyáz a megtakarításodra: a kamat felső határa 5 helyett 8 arany. Minden kör elején 20% eséllyel rugpull jön, és abban a körben nincs kamat.',
  },
  donate: {
    name: 'Szánalmi donate', icon: '🥺', hero: 'kartalib', kind: 'econ',
    text: 'A chat megsajnál: minden elvesztett játékosok elleni harc után +2 arany.',
  },
  hazi: {
    name: 'Házi feladat', icon: '📚', hero: 'bui', kind: 'econ',
    text: 'Bui tanár úr minden kör elején 2 XP-t ad. Nem kérdezted.',
  },
  apuci: {
    name: 'Apuci bankkártyája', icon: '💳', hero: 'gmar', kind: 'econ',
    text: 'Most 15 aranyat kapsz. Apuci észreveszi, és letiltja a kártyát: a következő 3 körben nem kapsz kamatot.',
  },
  loot: {
    name: 'Loot council', icon: '📜', hero: 'borgi', kind: 'econ',
    text: 'A raid leader neked osztja a lootot: kapsz egy véletlen kész tárgyat. Senki más nem örül.',
  },
  mplusz: {
    name: 'Időre megy a kulcs', icon: '⏱️', hero: 'borgi', kind: 'econ',
    text: 'Ha egy játékosok elleni harcot 15 másodpercen belül megnyersz, a kulcs időben van: +2 arany.',
  },
  // ---------- harc ----------
  szundi: {
    name: 'Szundi gomb', icon: '⏰', hero: 'csepszi', kind: 'combat',
    text: 'A csapatod a harc első 2 másodpercét átalussza, de kipihenten ébred: +35% támadási sebesség és +20 páncél.',
  },
  kukasauto: {
    name: "Kukásautó '22", icon: '🚛', hero: 'desh', kind: 'combat',
    text: 'A harc 8. másodpercében DESH kukásautója végighajt az ellenfeleken: 150 sebzés mindenkinek, akit elér, és aki 20% életerő alatt van, azt elszállítja.',
  },
  piroslap: {
    name: 'Piros lap', icon: '🟥', hero: 'szoboszlai', kind: 'combat',
    text: 'A harc elején a bíró kiállítja az ellenfél legdrágább egységét 4 másodpercre. A tiédet is, 2-re, mert reklamált.',
  },
  kapitany: {
    name: 'Kapitányi karszalag', icon: '©️', hero: 'szoboszlai', kind: 'combat',
    text: 'A legtöbb tárggyal rendelkező egységed a csapatkapitány: +30% életerő, +20% sebzés és képességerő. A többiek +10 kezdő manát kapnak a lelkesedéstől.',
  },
  raadas: {
    name: 'Ráadás!', icon: '🎤', hero: 'kevin', kind: 'combat',
    text: 'Amikor egy egységed először 30% életerő alá kerül, ráadást ad: 1,5 másodpercre nem célozható, és életereje 25%-át visszatölti.',
  },
  lanykeres: {
    name: 'Lánykérés', icon: '🌹', hero: 'soki', kind: 'combat',
    text: 'Mindenki kap egy gyűrűt: harconként egyszer, 40% életerő alatt 250 életerőt gyógyul. A Házasok ezt a saját fogadalmukon felül kapják.',
  },
  energiaital: {
    name: 'Harmadik energiaital', icon: '🥤', hero: 'aqua', kind: 'combat',
    text: 'Görcsös kattintgatás: a csapatod +25% támadási sebességet kap, de remeg a kéz: −10% életerő.',
  },
  aimassist: {
    name: 'Aim Assist ON', icon: '🎮', hero: 'gmar', kind: 'combat',
    text: 'Kontroller a PC-n: minden egységed +20% kritikus esélyt kap, a távolságiak +1 hatótávot.',
  },
  paks2: {
    name: 'Paks II', icon: '☢️', hero: 'csepszi', kind: 'combat',
    text: 'Elkészült a bővítés: minden egységed sugároz, és másodpercenként 15 sebzést okoz a mellette álló ellenfeleknek.',
  },
  potvizsga: {
    name: 'Pótvizsga', icon: '✏️', hero: 'bui', kind: 'combat',
    text: 'Bui senkit nem enged át: az ellenfeleidre tett kábítások 50%-kal tovább tartanak.',
  },
  nitro: {
    name: 'Discord Nitro', icon: '🎧', hero: 'kartalib', kind: 'combat',
    text: 'Az egész csapat egész nap online: másodpercenként +2 mana mindenkinek.',
  },
};
export const AUGMENT_IDS = Object.keys(AUGMENTS);

/** Mely körök elején lehet augmentet választani: [szakasz, kör]. */
export const AUGMENT_ROUNDS: [number, number][] = [[2, 1]];
export const AUGMENT_CHOICES = 3;
/** Az augmentválasztó kör előkészülete ennyivel hosszabb. */
export const AUGMENT_EXTRA_MS = 15_000;

export const AUG_FX = {
  piramisNow: 4, piramisGold: 2, piramisEvery: 5,
  dogeCap: 8, dogeRugpull: 0.2,
  donateGold: 2,
  haziXp: 2,
  apuciGold: 15, apuciRounds: 3,
  mpluszMs: 15_000, mpluszGold: 2,
  szundiMs: 2000, szundiSpeed: 0.35, szundiArmor: 20,
  truckAt: 8000, truckDamage: 150, truckExecute: 0.2,
  redCardMs: 4000, redCardSelfMs: 2000,
  captainHp: 0.3, captainAd: 0.2, captainMana: 10,
  encoreBelow: 0.3, encoreMs: 1500, encoreHeal: 0.25,
  ringBelow: 0.4, ringHeal: 250,
  energySpeed: 0.25, energyHp: 0.1,
  aimCrit: 0.2,
  paksDamage: 15,
  examStun: 1.5,
  nitroMana: 2,
};
