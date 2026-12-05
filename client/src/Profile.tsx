import { useEffect, useState } from 'react';
import { SHOP_UNITS, UNITS } from '../../shared/game.ts';
import { ARENAS, LEGENDS } from '../../shared/cosmetics.ts';
import { DIVISIONS, MASTER, PLACEMENT_GAMES, TIERS } from '../../shared/ranked.ts';
import type { Profile as ProfileData, RankView } from '../../shared/types.ts';
import type { Act } from './main.tsx';
import { portraits } from './portraits.ts';

/** Választható profilképek: a hősök és a játékosfigurák. */
export const AVATARS = [...SHOP_UNITS, 'hades', ...Array.from({ length: 8 }, (_, i) => `runner${i}`)];
const TIER_COLORS = ['#7d7671', '#b0714a', '#a9bccb', '#e3b341', '#4ec3b0', '#33c172', '#6d9cff', '#b164f5', '#e8535a', '#f5cf55'];

export function AvatarImage({ avatar, name, className = '' }: { avatar: string; name: string; className?: string }) {
  const src = avatar ? portraits()[avatar] : undefined;
  return (
    <span className={`face ${className}`} aria-hidden="true">
      {src ? <img src={src} alt="" /> : [...name][0]?.toUpperCase()}
    </span>
  );
}

/** Saját rajzolású rangjelvény: a TFT színeit és fokozatait követi, de nem a Riot grafikája. */
export function RankEmblem({ tier, size = 120, unranked = false }: { tier: number; size?: number; unranked?: boolean }) {
  const c = unranked ? '#5a5f66' : TIER_COLORS[tier];
  const dark = '#0c1418';
  return (
    <svg className="emblem" width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <linearGradient id={`g${tier}${unranked}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity=".55" />
          <stop offset=".45" stopColor={c} />
          <stop offset="1" stopColor={dark} stopOpacity=".9" />
        </linearGradient>
      </defs>
      {/* Szárnyak: Ezüsttől egy, Platinától két pár */}
      {!unranked && tier >= 2 && <path d="M30 44 L4 30 L14 58 L2 66 L28 72 Z M90 44 L116 30 L106 58 L118 66 L92 72 Z" fill={c} stroke={dark} strokeWidth="2" opacity=".9" />}
      {!unranked && tier >= 4 && <path d="M34 66 L10 84 L32 86 L28 100 L46 84 Z M86 66 L110 84 L88 86 L92 100 L74 84 Z" fill={c} stroke={dark} strokeWidth="2" opacity=".75" />}
      {/* Korona Mestertől */}
      {!unranked && tier >= MASTER && <path d="M38 22 L46 4 L54 18 L60 0 L66 18 L74 4 L82 22 Z" fill={tier === 9 ? '#9fdcff' : c} stroke={dark} strokeWidth="2" />}
      <path d="M60 14 L94 28 L90 72 L60 108 L30 72 L26 28 Z" fill={`url(#g${tier}${unranked})`} stroke={dark} strokeWidth="3" />
      <path d="M60 24 L84 34 L81 68 L60 94 L39 68 L36 34 Z" fill="none" stroke="#ffffff" strokeOpacity=".35" strokeWidth="2" />
      <path d="M60 40 L72 56 L60 74 L48 56 Z" fill={unranked ? '#30363c' : '#ffffff'} fillOpacity={unranked ? 1 : 0.85} stroke={dark} strokeWidth="2" />
      {!unranked && tier >= 6 && <circle cx="60" cy="56" r="5" fill={c} />}
    </svg>
  );
}

const rankName = (r: RankView) => (r.games === 0 ? 'Rangsorolatlan' : r.tier >= MASTER ? TIERS[r.tier] : `${TIERS[r.tier]} ${DIVISIONS[r.div]}`);

function ago(ms: number) {
  const m = Math.floor((Date.now() - ms) / 60000);
  if (m < 60) return `${Math.max(1, m)} perce`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h} órája` : `${Math.floor(h / 24)} napja`;
}

export function Profile({ name, act, onClose }: { name: string; act: Act; onClose: () => void }) {
  const [data, setData] = useState<ProfileData | null>(null);
  const [error, setError] = useState('');
  const [picking, setPicking] = useState(false);

  const load = () => {
    fetch(`/api/profile?name=${encodeURIComponent(name)}`)
      .then(async (r) => (r.ok ? setData(await r.json()) : setError((await r.json()).error)))
      .catch(() => setError('A szerver nem érhető el.'));
  };
  useEffect(load, [name]);

  if (error) return <section className="profile"><p className="p-error">{error}</p><button onClick={onClose}>Vissza</button></section>;
  if (!data) return <section className="profile"><p>Betöltés…</p></section>;
  const r = data.rank;
  const placed = r.games >= PLACEMENT_GAMES;
  const faces = portraits();

  return (
    <section className="profile" aria-label={`${data.name} profilja`}>
      <div className="p-card" style={{ '--tier': r.games ? TIER_COLORS[r.tier] : '#5a5f66' } as React.CSSProperties}>
        <div className="p-avatar">
          <AvatarImage avatar={data.avatar} name={data.name} />
          <span className="p-level">{data.level}</span>
        </div>
        <h2>{data.name}</h2>
        <small>{data.level}. szint · {data.xp}/{data.need} XP</small>
        <i className="p-xp"><i style={{ width: `${(100 * data.xp) / data.need}%` }} /></i>
        {data.self && <button onClick={() => setPicking(true)}>Profilkép cseréje</button>}
        {!data.self && <button onClick={onClose}>Vissza a saját profilomhoz</button>}
      </div>

      <div className="p-main">
        <div className="p-tiles">
          <div className="p-tile rank">
            <h4>Rangsorolt</h4>
            <b>{rankName(r)}</b>
            <RankEmblem tier={r.tier} unranked={r.games === 0} />
            {r.games === 0 ? <small>Még nem játszott rangsorolt meccset</small>
              : !placed ? <small>Besorolás: {r.games}/{PLACEMENT_GAMES} meccs</small>
              : r.tier >= MASTER ? <small>{r.lp} LP</small>
              : <><i className="p-lp"><i style={{ width: `${r.lp}%` }} /></i><small>{r.lp} / 100 LP</small></>}
          </div>
          <div className="p-tile"><h4>Szint</h4><b className="big">{data.level}</b></div>
          <div className="p-tile"><h4>Meccsek</h4><b className="big">{data.stats.games}</b></div>
          <div className="p-tile"><h4>Top 4</h4><b className="big">{data.stats.games ? Math.round((100 * data.stats.top4) / data.stats.games) : 0}%</b><small>{data.stats.wins} győzelem</small></div>
          <div className="p-tile"><h4>Átlagos helyezés</h4><b className="big">{data.stats.avgPlace || '–'}</b></div>
        </div>

        <h3>Kabala és aréna</h3>
        <div className="p-cosmetics">
          <div className="p-legends" role="group" aria-label="Kabala">
            {LEGENDS.map((l) => (
              <button key={l.id} aria-pressed={data.legend === l.id} disabled={!data.self} title={l.name}
                onClick={async () => { if (await act('profile.cosmetics', { legend: l.id, arena: data.arena })) load(); }}>
                {faces[`legend:${l.id}:1`] && <img src={faces[`legend:${l.id}:1`]} alt="" />}
                <small>{l.name}</small>
              </button>
            ))}
          </div>
          <div className="p-arenas" role="group" aria-label="Aréna">
            {ARENAS.map((a) => (
              <button key={a.id} aria-pressed={data.arena === a.id} disabled={!data.self} title={a.text}
                style={{ background: `linear-gradient(135deg, ${a.colors[0]}, ${a.colors[1]} 60%, ${a.colors[2]})` }}
                onClick={async () => { if (await act('profile.cosmetics', { legend: data.legend, arena: a.id })) load(); }}>
                <b>{a.name}</b><small>{a.text}</small>
              </button>
            ))}
          </div>
        </div>

        <h3>Meccstörténet</h3>
        <ol className="p-history">
          {data.history.map((h) => (
            <li key={h.id} className={`place${h.place}`}>
              <strong>{h.place}.</strong>
              <span className="meta">
                <b>{h.mode === 'ranked' ? 'Rangsorolt' : 'Normál'}</b>
                <small>{ago(h.created)}{h.rank ? ` · ${h.rank}` : ''}</small>
              </span>
              {h.lp !== null && <em className={h.lp >= 0 ? 'up' : 'down'}>{h.lp >= 0 ? '+' : ''}{h.lp} LP</em>}
              <span className="comp">
                {h.units.map((u, i) => (
                  <span key={i} className={`c${UNITS[u.def]?.cost || 1}`} title={`${UNITS[u.def]?.name ?? u.def} ${'★'.repeat(u.star)}`}>
                    {faces[u.def] && <img src={faces[u.def]} alt="" />}
                    <i>{'★'.repeat(u.star)}</i>
                  </span>
                ))}
              </span>
            </li>
          ))}
          {!data.history.length && <p>Még nincs lejátszott meccs.</p>}
        </ol>
      </div>

      {picking && (
        <div className="p-picker" role="dialog" aria-label="Profilkép választása">
          <h3>Válassz profilképet</h3>
          <div>
            {AVATARS.map((a) => (
              <button key={a} aria-pressed={data.avatar === a} title={UNITS[a]?.name ?? 'Kabala'}
                onClick={async () => { if (await act('profile.avatar', { avatar: a })) { setPicking(false); load(); } }}>
                <AvatarImage avatar={a} name="?" />
              </button>
            ))}
          </div>
          <button onClick={() => setPicking(false)}>Mégse</button>
        </div>
      )}
    </section>
  );
}
