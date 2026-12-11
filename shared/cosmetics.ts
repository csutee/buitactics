// Választható kinézetek: a kabala (a táblán sétáló játékosfigura) és az aréna (a saját tábla).
// Saját tervek a TFT hangulatában; a Riot kabaláit és térképeit nem másoljuk.

export const LEGENDS = [
  { id: 'roka', name: 'Róka' },
  { id: 'pingvin', name: 'Pingvin' },
  { id: 'sarkany', name: 'Sárkányfióka' },
  { id: 'gomba', name: 'Gombóc' },
  { id: 'nyuszi', name: 'Nyuszi' },
] as const;

export const ARENAS = [
  { id: 'neon', name: 'Bui Város', text: 'Neonfényes éjszakai város, fogaskerekekkel.', colors: ['#2a1255', '#7d4fae', '#e8543f'] },
  { id: 'jeg', name: 'Fagyos Csúcs', text: 'Jégkristályok és havas szirtek, hideg kék fényben.', colors: ['#b9d3ee', '#5f8fd0', '#e8d28a'] },
  { id: 'lava', name: 'Parázsvölgy', text: 'Vulkáni kőtábla izzó repedésekkel, parázsló égbolttal.', colors: ['#1a0906', '#6a2a1a', '#ff7a2e'] },
  { id: 'kert', name: 'Rózsakert', text: 'Napfényes kastélykert rózsabokrokkal és fakerítéssel.', colors: ['#8fc7e8', '#6f9e5a', '#c98f4a'] },
  { id: 'sivatag', name: 'Sivatagi Templom', text: 'Napperzselt homokkő sziget pálmafákkal és téglaúttal.', colors: ['#f2c27a', '#e08a3a', '#6a3f4a'] },
] as const;

export type LegendId = (typeof LEGENDS)[number]['id'];
export type ArenaId = (typeof ARENAS)[number]['id'];
export const isLegend = (x: unknown): x is LegendId => LEGENDS.some((l) => l.id === x);
export const isArena = (x: unknown): x is ArenaId => ARENAS.some((a) => a.id === x);
