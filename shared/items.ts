// Tárgyak a TFT mintájára: 8 alapanyag, ezekből páronként 36 kész tárgy.
// A hatások egyszerűsítettek; a kódjuk a server/combat.ts-ben van, a kulcsuk a tárgy azonosítója.

export type ItemDef = {
  name: string; icon: string; text: string; color: [string, string];
  /** Ha kész tárgy: a két alapanyaga. */
  from?: [string, string];
  hp?: number; hpPct?: number; ad?: number; speed?: number; armor?: number; mr?: number;
  /** Képességerő: 0,1 = +10% képességsebzés és gyógyítás. */
  ap?: number; mana?: number; crit?: number; omnivamp?: number; amp?: number;
};
type Stats = Omit<ItemDef, 'name' | 'icon' | 'text' | 'color' | 'from'>;

export const COMPONENTS: Record<string, ItemDef> = {
  blade: { name: 'Bicska', icon: '🗡️', text: '+10% sebzés', color: ['#d9683c', '#4a140d'], ad: 0.1 },
  bow: { name: 'Csúzli', icon: '🏹', text: '+10% támadási sebesség', color: ['#c9a43a', '#453008'], speed: 0.1 },
  rod: { name: 'Varázspálca', icon: '🪄', text: '+10 képességerő', color: ['#a46cf0', '#2a0e58'], ap: 0.1 },
  tear: { name: 'Szódavíz', icon: '💧', text: '+15 kezdő mana', color: ['#4a9be8', '#0d2358'], mana: 15 },
  vest: { name: 'Bőrkabát', icon: '🧥', text: '+20 páncél', color: ['#a98056', '#35200f'], armor: 20 },
  cloak: { name: 'Esőkabát', icon: '🧣', text: '+20 varázsellenállás', color: ['#5cc7c2', '#0d3a3c'], mr: 20 },
  belt: { name: 'Derékszíj', icon: '🥋', text: '+150 életerő', color: ['#54b06a', '#0e3820'], hp: 150 },
  glove: { name: 'Bokszkesztyű', icon: '🥊', text: '+20% kritikus esély', color: ['#c654a0', '#43103c'], crit: 0.2 },
};

/** [azonosító, alapanyag 1, alapanyag 2, név, ikon, saját hatás leírása, statisztikák] */
const RECIPES: [string, string, string, string, string, string, Stats][] = [
  ['deathblade', 'blade', 'blade', 'Halálpenge', '⚔️', '+8% sebzésnövelés.', { ad: 0.55, amp: 0.08 }],
  ['giantslayer', 'blade', 'bow', 'Óriásölő', '🪓', '+25% sebzés a 1600 életerőnél többel bíró ellenfelek ellen.', { ad: 0.25, ap: 0.1, speed: 0.1 }],
  ['gunblade', 'blade', 'rod', 'Pengepisztoly', '🔫', 'Az okozott sebzés 20%-ával gyógyítja a legsebesültebb szövetségest.', { ad: 0.2, ap: 0.2, omnivamp: 0.15 }],
  ['shojin', 'blade', 'tear', 'Shojin lándzsája', '🔱', 'Minden támadás +5 manát ad.', { ad: 0.15, ap: 0.15, mana: 15 }],
  ['edgeofnight', 'blade', 'vest', 'Éjszaka pereme', '🌙', '60% életerő alatt egyszer 0,5 mp-re eltűnik, levetkőzi a kábítást és +15% támadási sebességet kap.', { ad: 0.1, armor: 20 }],
  ['bloodthirster', 'blade', 'cloak', 'Vérszomjazó', '🩸', '20% életszívás. 40% életerő alatt egyszer a maximum 25%-ának megfelelő pajzsot kap.', { ad: 0.15, ap: 0.15, mr: 20, omnivamp: 0.2 }],
  ['sterak', 'blade', 'belt', 'Sterak mércéje', '💪', '60% életerő alatt egyszer a maximum 40%-ának megfelelő pajzsot és +35% sebzést kap.', { ad: 0.15, hp: 200 }],
  ['infinity', 'blade', 'glove', 'Végtelen él', '💎', 'A képességek is lehetnek kritikusak.', { ad: 0.35, crit: 0.35 }],
  ['redbuff', 'bow', 'bow', 'Vörös áldás', '🔥', 'A támadások 5 mp-re égetnek (a célpont max. életerejének 1%-a másodpercenként) és 33%-kal gyengítik a gyógyulását.', { speed: 0.45, amp: 0.06 }],
  ['guinsoo', 'bow', 'rod', 'Dühpenge', '🌀', 'Minden támadás után +5% támadási sebesség, a harc végéig.', { ap: 0.1, speed: 0.1 }],
  ['voidstaff', 'bow', 'tear', 'Ürességpálca', '🔮', 'A képességsebzés 3 mp-re 30%-kal csökkenti a célpont varázsellenállását.', { speed: 0.1, ap: 0.15, mana: 15 }],
  ['titans', 'bow', 'vest', 'Titán eltökéltsége', '🗿', 'Minden ütés (adott vagy kapott) +2% sebzést és képességerőt ad, legfeljebb 25-ször; teljesen feltöltve +20 páncélt és varázsellenállást is.', { speed: 0.1, armor: 20 }],
  ['kraken', 'bow', 'cloak', 'Kraken haragja', '🐙', 'Minden támadás +3% sebzést ad, legfeljebb 15-ször.', { speed: 0.1, ad: 0.1, mr: 20 }],
  ['nashor', 'bow', 'belt', 'Nashor foga', '🦷', 'Képességhasználat után 5 mp-ig +60% támadási sebesség.', { speed: 0.1, hp: 150, ap: 0.1 }],
  ['lastwhisper', 'bow', 'glove', 'Utolsó suttogás', '🎯', 'A támadások 3 mp-re 30%-kal csökkentik a célpont páncélját.', { speed: 0.2, crit: 0.2, ad: 0.15 }],
  ['rabadon', 'rod', 'rod', 'Rabadon kalapja', '🎩', '+15% sebzésnövelés.', { ap: 0.5, amp: 0.15 }],
  ['archangel', 'rod', 'tear', 'Arkangyal botja', '😇', 'Harc közben 5 másodpercenként +20 képességerő.', { ap: 0.2, mana: 15 }],
  ['crownguard', 'rod', 'vest', 'Koronaőr', '👑', 'A harc elején 8 mp-ig tartó, a max. életerő 25%-ának megfelelő pajzs; lejártakor +35 képességerő.', { ap: 0.2, armor: 20, hp: 100 }],
  ['ionic', 'rod', 'cloak', 'Ionikus szikra', '⚡', 'A 2 hexán belüli ellenfelek varázsellenállása felére csökken, és ha képességet használnak, a maximális manájuk 160%-át kapják sebzésként.', { ap: 0.15, hp: 150, mr: 25 }],
  ['morello', 'rod', 'belt', 'Morellonomicon', '📕', 'A képességsebzés 10 mp-re éget (1%/mp) és 33%-kal gyengíti a gyógyulást.', { ap: 0.25, speed: 0.1, hp: 150 }],
  ['jeweled', 'rod', 'glove', 'Ékköves kesztyű', '💍', 'A képességek is lehetnek kritikusak.', { ap: 0.35, crit: 0.35 }],
  ['bluebuff', 'tear', 'tear', 'Kék áldás', '💙', '−10 maximális mana.', { mana: 20, ap: 0.2, ad: 0.2 }],
  ['protectorsvow', 'tear', 'vest', 'Védelmező fogadalma', '🛡️', '40% életerő alatt egyszer 25%-os pajzs, valamint +20 páncél és varázsellenállás.', { mana: 30, armor: 20 }],
  ['adaptive', 'tear', 'cloak', 'Alkalmazkodó sisak', '⛑️', 'Hátsó sorban másodpercenként +2 mana, első sorban +25 páncél és varázsellenállás.', { mana: 15, mr: 20, ap: 0.15 }],
  ['spiritvisage', 'tear', 'belt', 'Szellemarc', '👻', '2 másodpercenként a hiányzó életereje 6%-át gyógyítja.', { hp: 150, mana: 15 }],
  ['handofjustice', 'tear', 'glove', 'Igazság keze', '⚖️', '+15% sebzésnövelés és 15% életszívás.', { mana: 15, crit: 0.2, amp: 0.15, omnivamp: 0.15 }],
  ['bramble', 'vest', 'vest', 'Tövismellény', '🌵', 'Ha megütik, 2 másodpercenként 100 sebzést okoz a mellette állóknak; a kritikus találatok nem sebzik extrán.', { armor: 65, hpPct: 0.07 }],
  ['gargoyle', 'vest', 'cloak', 'Vízköpő kőlap', '🦇', 'Minden őt célzó ellenfél után +10 páncél és varázsellenállás.', { armor: 30, mr: 30, hp: 100 }],
  ['sunfire', 'vest', 'belt', 'Napkő köpeny', '☀️', '2 másodpercenként a legközelebbi, 2 hexán belüli ellenfelet égeti és gyengíti a gyógyulását.', { armor: 20, hp: 250 }],
  ['steadfast', 'vest', 'glove', 'Rendíthetetlen szív', '❤️', '15% sebzéscsökkentés, 50% életerő alatt 8%.', { armor: 20, crit: 0.2, hp: 200 }],
  ['dragonclaw', 'cloak', 'cloak', 'Sárkánykarom', '🐉', '2 másodpercenként a max. életerő 2,5%-át gyógyítja.', { mr: 65, hpPct: 0.09 }],
  ['evenshroud', 'cloak', 'belt', 'Kiegyenlítő lepel', '🌫️', 'A harc első 10 mp-ében a 2 hexán belüli ellenfelek páncélja és varázsellenállása 30%-kal kisebb.', { mr: 20, hp: 150 }],
  ['quicksilver', 'cloak', 'glove', 'Higanyezüst', '🪞', 'Az első 14 mp-ben nem kábítható, és 2 másodpercenként +3% támadási sebességet kap.', { mr: 20, crit: 0.2, speed: 0.1 }],
  ['warmog', 'belt', 'belt', 'Warmog páncélja', '🫀', '+12% életerő.', { hp: 600, hpPct: 0.12 }],
  ['striker', 'belt', 'glove', 'Ütőcséphadaró', '🔨', '+8% sebzésnövelés, és minden ölés további +5%-ot ad.', { hp: 150, crit: 0.2, amp: 0.08 }],
  ['thief', 'glove', 'glove', 'Tolvajkesztyű', '🧤', 'Minden harcban két véletlen kész tárgyként működik. Nem kombinálható tovább.', { crit: 0.2 }],
];

const tint = (a: string, b: string) => (b === a ? COMPONENTS[a].color : [COMPONENTS[a].color[0], COMPONENTS[b].color[1]]) as [string, string];
export const COMPLETED: Record<string, ItemDef> = Object.fromEntries(RECIPES.map(([id, a, b, name, icon, text, stats]) => {
  const parts = [a, b].map((x) => COMPONENTS[x].text).join(', ');
  return [id, { name, icon, text: `${text} (${parts})`, color: tint(a, b), from: [a, b], ...stats }];
}));
export const ITEMS: Record<string, ItemDef> = { ...COMPONENTS, ...COMPLETED };
export const COMPONENT_IDS = Object.keys(COMPONENTS);
export const COMPLETED_IDS = Object.keys(COMPLETED);

/** Két alapanyagból készülő tárgy, ha van ilyen recept. */
export function combine(a: string, b: string) {
  return RECIPES.find(([, x, y]) => (x === a && y === b) || (x === b && y === a))?.[0] ?? null;
}

/** Felteszi a tárgyat; az alapanyag a már fent lévő magányos alapanyaggal összeolvad. false, ha nincs hely. */
export function addItem(items: string[], it: string) {
  const loose = COMPONENTS[it] ? items.findIndex((x) => COMPONENTS[x]) : -1;
  if (loose >= 0) {
    items[loose] = combine(items[loose], it)!;
    return true;
  }
  if (items.length >= 3) return false;
  items.push(it);
  return true;
}
