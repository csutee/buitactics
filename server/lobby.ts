import { randomUUID } from 'node:crypto';
import type { Match, Mode, Player, User } from '../shared/types.ts';

/** Olyan hiba, amelynek a szövege megmutatható a játékosnak. */
export class UserError extends Error {}

export type Party = {
  id: string;
  members: User[]; // az első tag a vezető
  invited: Map<number, User>;
  queuedAt: number | null;
  mode: Mode;
};

/** Csapatok és várólista, memóriában. Nem tud hálózatról, így önmagában tesztelhető. */
export class Lobby {
  private parties = new Map<string, Party>();
  private partyOf = new Map<number, string>();
  private matches = new Map<number, Match>();
  readonly size: number;
  readonly botsAfter: number;

  constructor(size = 8, botsAfter = 20_000) {
    this.size = size;
    this.botsAfter = botsAfter;
  }

  party(user: User): Party {
    const existing = this.parties.get(this.partyOf.get(user.id) ?? '');
    if (existing) return existing;
    const party: Party = { id: randomUUID(), members: [user], invited: new Map(), queuedAt: null, mode: 'normal' };
    this.parties.set(party.id, party);
    this.partyOf.set(user.id, party.id);
    return party;
  }

  match(id: number) {
    return this.matches.get(id) ?? null;
  }

  private assertIdle(party: Party) {
    if (party.queuedAt !== null) throw new UserError('Várólista közben a csapat nem változhat.');
    if (party.members.some((m) => this.matches.has(m.id))) throw new UserError('A csapat egyik tagja még meccsben van.');
  }

  invite(from: User, to: User) {
    const party = this.party(from);
    this.assertIdle(party);
    if (party.members.some((m) => m.id === to.id)) throw new UserError('Már a csapatban van.');
    if (party.members.length + party.invited.size >= this.size) throw new UserError('A csapat megtelt.');
    party.invited.set(to.id, to);
  }

  invitesFor(id: number) {
    return [...this.parties.values()].filter((p) => p.invited.has(id));
  }

  decline(user: User, partyId: string) {
    this.parties.get(partyId)?.invited.delete(user.id);
  }

  join(user: User, partyId: string) {
    const party = this.parties.get(partyId);
    if (!party?.invited.has(user.id)) throw new UserError('Ez a meghívó már nem érvényes.');
    this.assertIdle(party);
    this.assertIdle(this.party(user));
    this.leaveParty(user);
    party.invited.delete(user.id);
    party.members.push(user);
    this.partyOf.set(user.id, party.id);
  }

  /** Kilépéskor a várakozás is megszakad, hogy a csapat ne induljon hiányosan. */
  leaveParty(user: User) {
    const party = this.parties.get(this.partyOf.get(user.id) ?? '');
    if (!party) return;
    party.queuedAt = null;
    party.members = party.members.filter((m) => m.id !== user.id);
    this.partyOf.delete(user.id);
    if (!party.members.length) this.parties.delete(party.id);
  }

  enqueue(user: User, now = Date.now(), mode: Mode = 'normal') {
    const party = this.party(user);
    if (party.members[0].id !== user.id) throw new UserError('Csak a csapatvezető indíthat keresést.');
    this.assertIdle(party);
    party.invited.clear();
    party.mode = mode;
    party.queuedAt = now;
  }

  dequeue(user: User) {
    this.party(user).queuedAt = null;
  }

  /** Várakozó csapatok; mód megadásával csak az abban keresők. */
  queued(mode?: Mode) {
    return [...this.parties.values()]
      .filter((p) => p.queuedAt !== null && (!mode || p.mode === mode))
      .sort((a, b) => a.queuedAt! - b.queuedAt!);
  }

  /** Érkezési sorrendben tölti a meccseket; csapatot nem vág ketté. */
  tick(now = Date.now()): Match[] {
    return [...this.fill('normal', now), ...this.fill('ranked', now)];
  }

  /** A normál és a rangsorolt keresők külön meccsekbe kerülnek. */
  private fill(mode: Mode, now: number): Match[] {
    const made: Match[] = [];
    for (;;) {
      const queue = this.queued(mode);
      if (!queue.length) return made;
      const picked: Party[] = [];
      let count = 0;
      for (const p of queue) {
        if (count + p.members.length > this.size) continue;
        picked.push(p);
        count += p.members.length;
      }
      if (count < this.size && now - queue[0].queuedAt! < this.botsAfter) return made;
      const players: Player[] = picked.flatMap((p) => p.members.map((m) => ({ ...m, bot: false })));
      for (let i = 1; players.length < this.size; i++) players.push({ id: null, name: `Bot ${i}`, bot: true });
      const match = { id: randomUUID(), startedAt: now, players, mode };
      for (const p of picked) {
        p.queuedAt = null;
        for (const m of p.members) this.matches.set(m.id, match);
      }
      made.push(match);
    }
  }

  /** Egyszemélyes gyakorlópálya azonnal, várólista nélkül. */
  sandbox(user: User, now = Date.now()): Match {
    const party = this.party(user);
    if (party.members.length > 1) throw new UserError('A gyakorlópálya egyszemélyes: előbb lépj ki a csapatból.');
    this.assertIdle(party);
    const match: Match = { id: randomUUID(), startedAt: now, players: [{ ...user, bot: false }], sandbox: true };
    this.matches.set(user.id, match);
    return match;
  }

  leaveMatch(user: User) {
    this.matches.delete(user.id);
  }

  disconnect(user: User) {
    // A meccsből nem lép ki: visszacsatlakozva folytathatja.
    this.leaveParty(user);
    for (const p of this.parties.values()) p.invited.delete(user.id);
  }
}
