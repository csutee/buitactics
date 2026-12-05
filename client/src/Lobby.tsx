import { useEffect, useState, type FormEvent } from 'react';
import type { Friend, Mode, State } from '../../shared/types.ts';
import { AvatarImage, Profile, RankEmblem } from './Profile.tsx';
import type { Act } from './main.tsx';

type Props = { state: State; act: Act; skew: number };
type Nav = { profile: string | null; openProfile: (name: string | null) => void };

/** Másodpercenként frissülő szerveridő. */
function useNow(skew: number) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return Date.now() + skew;
}

function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function Home({ state, act, skew, profile, openProfile }: Props & Nav) {
  const [tab, setTab] = useState<'home' | 'news'>('home');
  const [mode, setMode] = useState<Mode>('normal');
  const { party, queue } = state;
  return (
    <main>
      <div className="top">
        <h1>Bui<br />Tactics</h1>
        <nav>
          <button aria-current={!profile && tab === 'home' ? 'page' : undefined} onClick={() => { openProfile(null); setTab('home'); }}>Áttekintés</button>
          <button aria-current={profile === state.me.name ? 'page' : undefined} onClick={() => openProfile(state.me.name)}>Profilom</button>
          <button aria-current={!profile && tab === 'news' ? 'page' : undefined} onClick={() => { openProfile(null); setTab('news'); }}>Újdonságok</button>
        </nav>
      </div>

      {profile ? <Profile key={profile} name={profile} act={act} onClose={() => openProfile(state.me.name)} /> : <>
      <section className="hero">
        {tab === 'news' ? (
          <>
            <h2>0.3-as verzió</h2>
            <p>Játszható meccs: carousel, körök, bolt, tárgyak és automata harc. Nyolc hős, saját képességekkel.</p>
          </>
        ) : (
          <>
            <h2>{party.members.length > 1 ? 'Együtt a lobbyban' : `Szia, ${state.me.name}!`}</h2>
            <p>{party.members.length > 1
              ? 'Ha a csapatvezető elindítja a keresést, ugyanabba a meccsbe kerültök.'
              : 'Hívd meg a barátaidat a listából, vagy indulj egyedül.'}</p>
          </>
        )}
        {state.invites.map((i) => (
          <div className="invite" key={i.partyId}>
            <span><b>{i.from}</b> meghívott a lobbyjába</span>
            <button className="white" onClick={() => act('party.join', { partyId: i.partyId })}>Csatlakozás</button>
            <button onClick={() => act('party.decline', { partyId: i.partyId })}>Elutasítás</button>
          </div>
        ))}
      </section>

      <div className="bottom">
        <div className="modes">
          {!state.queue && (
            <div className="mode" role="group" aria-label="Meccstípus">
              <button aria-pressed={mode === 'normal'} onClick={() => setMode('normal')}>Normál</button>
              <button aria-pressed={mode === 'ranked'} onClick={() => setMode('ranked')}>Rangsorolt</button>
            </div>
          )}
          <PlayButton state={state} act={act} skew={skew} mode={mode} />
          <button className="sandbox-launch" disabled={!!state.queue || party.members.length > 1}
            title={party.members.length > 1 ? 'Egyedül indítható: lépj ki a csapatból.' : 'Bármelyik egység és szörny kipróbálása, körök nélkül'}
            onClick={() => act('sandbox.start')}>
            <b>Gyakorlópálya</b><small>Egységek kipróbálása egyedül</small>
          </button>
        </div>
          <section className="party" aria-label="Lobby">
            <h3>
              Lobby <span>{party.members.length}/8</span>
              {party.members.length > 1 && <button onClick={() => act('party.leave')}>Kilépés</button>}
            </h3>
            <ul>
              {party.members.map((m) => (
                <li key={m.id}><b>{m.name}</b><small>{m.id === party.leader ? 'Vezető' : 'Tag'}</small></li>
              ))}
              {!queue && party.invited.map((m) => (
                <li key={m.id} className="waiting"><b>{m.name}</b><small>Meghívva</small></li>
              ))}
            </ul>
          </section>
      </div>
      </>}
    </main>
  );
}

function PlayButton({ state, act, skew, mode }: Props & { mode: Mode }) {
  const now = useNow(skew);
  const { queue: q } = state;
  if (q) {
    const left = Math.max(0, q.botsAt - now);
    const total = Math.max(1, q.botsAt - q.since);
    return (
      <button className="launch searching" onClick={() => act('queue.leave')}>
        <span className="bar"><i style={{ width: `${Math.min(100, 100 * (1 - left / total))}%` }} /></span>
        <span className="row"><b>{q.mode === 'ranked' ? 'Rangsorolt · ' : ''}{q.players}/{q.size} játékos</b><b>{clock(now - q.since)}</b></span>
        <small>Botokkal indul {Math.ceil(left / 1000)} mp múlva. Kattints a leállításhoz.</small>
      </button>
    );
  }
  const leader = state.party.leader === state.me.id;
  return (
    <button className="launch" disabled={!leader} onClick={() => act('queue.join', { mode })}>
      <b>{mode === 'ranked' ? 'Rangsorolt keresés' : 'Meccskeresés'}</b>{!leader && <small>A csapatvezető indíthatja</small>}
    </button>
  );
}

export function Social({ state, act, skew, openProfile }: Props & Pick<Nav, 'openProfile'>) {
  const now = useNow(skew);
  const [tab, setTab] = useState<'friends' | 'requests'>('friends');
  const [open, setOpen] = useState(true);
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');

  const myParty = new Set(state.party.members.map((m) => m.id));
  const groupOf = (f: Friend) => (!f.online ? 3 : myParty.has(f.id) ? 0 : f.matchSince ? 1 : 2);
  const shown = state.friends.filter((f) => f.name.toLowerCase().includes(search.trim().toLowerCase()));
  const groups = ['Veled a lobbyban', 'Játékban', 'Online', 'Offline']
    .map((title, i) => ({ title, list: shown.filter((f) => groupOf(f) === i) }))
    .filter((g) => g.list.length);

  const status = (f: Friend): [string, string] => {
    if (!f.online) return ['off', 'Offline'];
    if (f.matchSince) return ['game', `Meccsben ${clock(now - f.matchSince)}`];
    if (f.queueSince) return ['queue', `Meccset keres ${clock(now - f.queueSince)}`];
    if (myParty.has(f.id)) return ['lobby', 'A lobbydban'];
    if (f.partyWith.length) return ['lobby', `Lobbyban: ${f.partyWith.join(', ')}`];
    return ['on', 'Online'];
  };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (await act('friend.request', { name })) setName('');
  };

  if (!open) {
    return (
      <button className="reopen" onClick={() => setOpen(true)}>
        Barátok{state.incoming.length > 0 && <em>{state.incoming.length}</em>}
      </button>
    );
  }
  const myStatus = state.match ? 'game' : state.queue ? 'queue' : 'on';
  return (
    <aside>
      <div className="me">
        <button className="me-open" title="Profilom" onClick={() => openProfile(state.me.name)}>
          <Avatar name={state.me.name} avatar={state.me.avatar} status={myStatus} />
          <span><b>{state.me.name}</b><small>{state.me.rank.games ? state.me.rank.label : `${state.me.level}. szint`}</small></span>
          {state.me.rank.games > 0 && <RankEmblem tier={state.me.rank.tier} size={30} />}
        </button>
        <button onClick={() => act('logout')}>Kijelentkezés</button>
        <button aria-label="Barátlista elrejtése" onClick={() => setOpen(false)}>⇥</button>
      </div>
      <div className="tabs">
        <button aria-pressed={tab === 'friends'} onClick={() => setTab('friends')}>Barátok</button>
        <button aria-pressed={tab === 'requests'} onClick={() => setTab('requests')}>
          Jelölések{state.incoming.length > 0 && <em>{state.incoming.length}</em>}
        </button>
      </div>

      {tab === 'friends' ? (
        <>
          <input type="search" aria-label="Barát keresése" placeholder="Keresés" value={search} onChange={(e) => setSearch(e.target.value)} />
          <div className="list">
            {groups.map((g) => (
              <section key={g.title}>
                <h3>{g.title} <span>{g.list.length}</span></h3>
                <ul>
                  {g.list.map((f) => {
                    const [kind, text] = status(f);
                    const invited = state.party.invited.some((m) => m.id === f.id);
                    return (
                      <li key={f.id} className={kind}>
                        <button className="friend-open" title={`${f.name} profilja`} onClick={() => openProfile(f.name)}>
                          <Avatar name={f.name} avatar={f.avatar} status={kind} />
                          <span><b>{f.name}</b><small title={text}>{text}</small></span>
                        </button>
                        {f.online && !f.matchSince && !myParty.has(f.id) && !state.match && !state.queue && (
                          <button disabled={invited} onClick={() => act('party.invite', { id: f.id })}>{invited ? 'Meghívva' : 'Meghívás'}</button>
                        )}
                        <button className="x" aria-label={`${f.name} törlése a barátok közül`}
                          onClick={() => confirm(`Törlöd ${f.name} játékost a barátaid közül?`) && act('friend.remove', { id: f.id })}>×</button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
            {!groups.length && <p>{state.friends.length ? 'Nincs ilyen nevű barátod.' : 'Még nincs barátod. A Jelölések fülön adhatsz hozzá.'}</p>}
          </div>
        </>
      ) : (
        <>
          <form onSubmit={add}>
            <input aria-label="Barát játékosneve" placeholder="Játékosnév" required maxLength={16} autoComplete="off"
              value={name} onChange={(e) => setName(e.target.value)} />
            <button className="white">Bejelölés</button>
          </form>
          <div className="list">
            <ul>
              {state.incoming.map((u) => (
                <li key={u.id}>
                  <span><b>{u.name}</b><small>Bejelölt téged</small></span>
                  <button className="white" onClick={() => act('friend.accept', { id: u.id })}>Elfogad</button>
                  <button className="x" aria-label={`${u.name} elutasítása`} onClick={() => act('friend.remove', { id: u.id })}>×</button>
                </li>
              ))}
              {state.outgoing.map((u) => (
                <li key={u.id}>
                  <span><b>{u.name}</b><small>Még nem válaszolt</small></span>
                  <button onClick={() => act('friend.remove', { id: u.id })}>Visszavonás</button>
                </li>
              ))}
            </ul>
            {!state.incoming.length && !state.outgoing.length && <p>Nincs függő jelölés.</p>}
          </div>
        </>
      )}
    </aside>
  );
}

function Avatar({ name, status, avatar = '' }: { name: string; status: string; avatar?: string }) {
  return <span className={`avatar ${status}`} aria-hidden="true"><AvatarImage avatar={avatar} name={name} /><i /></span>;
}
