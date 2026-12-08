import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/800.css';
import { lazy, Suspense, useCallback, useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import type { State } from '../../shared/types.ts';
import { feed } from './feed.ts';
import { modelsReady } from './models.ts';
import { Home, Social } from './Lobby.tsx';
import './style.css';

// A 3D motor csak meccsben kell, a lobby nélküle gyorsabban indul.
const Game = lazy(() => import('./Game.tsx').then((m) => ({ default: m.Game })));

export type Act = (path: string, body?: object) => Promise<boolean>;

function App() {
  const [state, setState] = useState<State | null>();
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(true);
  const [skew, setSkew] = useState(0);
  // A saját 3D modellek betöltése után újrarajzolunk, hogy a portrék is frissüljenek
  const [, setModels] = useState(0);
  useEffect(() => { modelsReady.then(() => setModels((n) => n + 1)); }, []);
  /** A megnyitott profil (saját vagy egy barát neve), vagy null a lobbyhoz. */
  const [profile, setProfile] = useState<string | null>(null);

  const accept = useCallback((s: State | null) => {
    if (s) setSkew(s.now - Date.now());
    if (!s?.match) feed.clear();
    setState(s);
  }, []);

  const act: Act = useCallback(async (path, body = {}) => {
    setError('');
    try {
      const r = await fetch(`/api/${path}`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
      });
      const data = await r.json();
      if (r.ok) accept(data);
      else {
        setError(data.error);
        if (r.status === 401) accept(null);
      }
      return r.ok;
    } catch {
      setError('A szerver nem érhető el.');
      return false;
    }
  }, [accept]);

  const myId = state?.me.id;
  useEffect(() => {
    let ws: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout>;
    let done = false;
    // Minden (újra)kapcsolódás előtt ellenőrizzük, él-e még a munkamenet.
    const connect = async () => {
      try {
        const r = await fetch('/api/me');
        if (!r.ok) throw new Error();
        const s: State | null = await r.json();
        if (done) return;
        accept(s);
        setConnected(true);
        if (!s) return;
        if (s.me.id !== myId) return; // az effekt az új azonosítóval újraindul
        ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
        ws.onmessage = (e) => { 
          if (done) return;
          const m = JSON.parse(e.data);
          if (m.me) accept(m);
          else feed.push(m);
        };
        ws.onclose = () => {
          if (done) return;
          setConnected(false);
          retry = setTimeout(connect, 1500);
        };
      } catch {
        if (done) return;
        setConnected(false);
        retry = setTimeout(connect, 1500);
      }
    };
    connect();
    return () => { done = true; clearTimeout(retry); ws?.close(); };
  }, [myId, accept]);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(''), 6000);
    return () => clearTimeout(t);
  }, [error]);

  return (
    <>
      <div className="art" />
            <div className="shade" />
      {state?.match ? (
        <Suspense><Game key={state.match.id} onLeave={() => act('match.leave')} onError={setError} /></Suspense>
      ) : <div className={state ? 'shell' : 'shell guest'}>
        {state
          ? <><Home state={state} act={act} skew={skew} profile={profile} openProfile={setProfile} /><Social state={state} act={act} skew={skew} openProfile={setProfile} /></>
          : <main><h1>Bui<br />Tactics</h1>{state === null && <Auth act={act} />}</main>}
      </div>}
      <div className={state?.match ? 'notices in-game' : 'notices'} role="alert">
        {!connected && <p>Megszakadt a kapcsolat, újracsatlakozás…</p>}
        {error && <p>{error}</p>}
      </div>
    </>
  );
}

function Auth({ act }: { act: Act }) {
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    await act(mode, { name: f.get('name'), password: f.get('password') });
    setBusy(false);
  };
  const reg = mode === 'register';
  return (
    <form className="panel auth" onSubmit={submit}>
      <h2>{reg ? 'Új játékos' : 'Belépés'}</h2>
      <label>Játékosnév<input name="name" required minLength={3} maxLength={16} autoComplete="username" autoFocus /></label>
      <label>Jelszó
        <input name="password" type="password" required minLength={8} maxLength={128}
          autoComplete={reg ? 'new-password' : 'current-password'} />
      </label>
      {reg && <small>Legalább 8 karakter. Jelszó-visszaállítás még nincs, jegyezd meg.</small>}
      <button className="primary" disabled={busy}>{reg ? 'Regisztráció' : 'Belépés'}</button>
      <button type="button" className="link" onClick={() => setMode(reg ? 'login' : 'register')}>
        {reg ? 'Van már fiókom' : 'Még nincs fiókom'}
      </button>
    </form>
  );
}

// A verziószámot a kitelepítés adja (GitHub Actions futásszám); helyben 'dev'
const VERSION = import.meta.env.VITE_VERSION || 'dev';
createRoot(document.getElementById('root')!).render(<><App /><div className="version">{VERSION}</div></>);
