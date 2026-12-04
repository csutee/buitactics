export type User = { id: number; name: string };
export type Friend = User & {
  online: boolean;
  /** Szerveridő szerinti kezdet, ha a barát meccsben van, illetve meccset keres. */
  matchSince: number | null;
  queueSince: number | null;
  /** A barát csapatának többi tagja. */
  partyWith: string[];
};
export type Player = { id: number | null; name: string; bot: boolean };
/** sandbox: egyszemélyes gyakorlópálya, kör és életerő nélkül. */
export type Match = { id: string; startedAt: number; players: Player[]; sandbox?: boolean };
export type State = {
  me: User;
  friends: Friend[];
  incoming: User[];
  outgoing: User[];
  party: { leader: number; members: User[]; invited: User[] };
  invites: { partyId: string; from: string }[];
  queue: { since: number; players: number; size: number; botsAt: number } | null;
  match: Match | null;
  /** Szerveridő, hogy a kliens órája ne számítson. */
  now: number;
};
