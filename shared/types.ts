export type User = { id: number; name: string };
export type Mode = 'normal' | 'ranked';
/** Ami a barátlistán és a fejlécben látszik egy játékosról. */
export type Badge = { avatar: string; level: number };
export type RankView = { tier: number; div: number; lp: number; games: number; label: string };
export type HistoryRow = {
  id: number; mode: Mode; place: number; lp: number | null; created: number;
  rank: string | null; units: { def: string; star: number; items: string[] }[];
};
export type Profile = {
  id: number; name: string; avatar: string; level: number; xp: number; need: number; self: boolean;
  legend: string; arena: string;
  rank: RankView;
  stats: { games: number; top4: number; wins: number; avgPlace: number };
  history: HistoryRow[];
};
export type Friend = User & Badge & {
  online: boolean;
  /** Szerveridő szerinti kezdet, ha a barát meccsben van, illetve meccset keres. */
  matchSince: number | null;
  queueSince: number | null;
  /** A barát csapatának többi tagja. */
  partyWith: string[];
};
export type Player = { id: number | null; name: string; bot: boolean; legend?: string; arena?: string };
/** sandbox: egyszemélyes gyakorlópálya, kör és életerő nélkül. */
export type Match = { id: string; startedAt: number; players: Player[]; sandbox?: boolean; mode?: Mode };
export type State = {
  me: User & Badge & { rank: RankView };
  friends: Friend[];
  incoming: User[];
  outgoing: User[];
  party: { leader: number; members: User[]; invited: User[] };
  invites: { partyId: string; from: string }[];
  queue: { since: number; players: number; size: number; botsAt: number; mode: Mode } | null;
  match: Match | null;
  /** Szerveridő, hogy a kliens órája ne számítson. */
  now: number;
};
