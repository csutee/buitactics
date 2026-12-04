import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import {
  ITEMS, MAX_LEVEL, ODDS, STAR_AD, STAR_HP, UNITS, XP_NEED, interest, roundKind, roundsIn, sellValue, streakGold,
  type GameAction, type GameView, type Unit,
} from '../../shared/game.ts';
import { Arena } from './Arena.ts';
import { feed } from './feed.ts';
import { portraits } from './portraits.ts';
import './game.css';

const PHASE = { carousel: 'Carousel', planning: 'Előkészület', combat: 'Harc', result: 'Eredmény' };
const ROUND_ICON = { carousel: '🎠', pve: '🐀', pvp: '⚔️' };

/** A nézett játékos egységeinek eddigi sebzése, a visszajátszás pillanatáig. */
function damageDealt(g: GameView, now: number) {
  const b = feed.battle;
  if (!b || b.id !== g.battleId) return [];
  const sums = b.fighters.filter((f) => f.side === g.battleSide && !f.summoned).map((f) => ({ id: f.id, def: f.def, sum: 0 }));
  const byId = new Map(sums.map((s) => [s.id, s]));
  for (const e of b.events) {
    if (b.startAt + e.t > now) break;
    if (e.k === 'spawn' && b.fighters[e.u].side === g.battleSide) {
      const dog = { id: e.u, def: b.fighters[e.u].def, sum: 0 };
      sums.push(dog);
      byId.set(e.u, dog);
    }
    const s = (e.k === 'atk' || e.k === 'hit') && byId.get(e.u);
    if (s) s.sum += e.dmg;
  }
  return sums.sort((x, y) => y.sum - x.sum);
}

export function Game({ onLeave, onError }: { onLeave: () => void; onError: (e: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const arena = useRef<Arena | null>(null);
  const [, refresh] = useState(0);
  const [picked, setSelected] = useState<Unit | null>(null);
  const [dragged, setDragged] = useState<Unit | null>(null);
  const [item, setItem] = useState<{ i: number; x: number; y: number } | null>(null);
  const [broken, setBroken] = useState(false);

  // A szerver friss adatát mutatjuk: az egység közben szintet léphetett vagy eltűnhetett.
  const selected = picked && picked.uid > 0 ? feed.game?.units.find((u) => u.uid === picked.uid) ?? null : picked;

  const act = async (a: GameAction) => {
    try {
      const r = await fetch('/api/game', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(a) });
      if (!r.ok) onError((await r.json()).error);
    } catch {
      onError('A szerver nem érhető el.');
    }
  };

  useEffect(() => {
    let a: Arena;
    try {
      a = new Arena(host.current!, {
        move: (uid, slot) => act({ type: 'move', uid, slot }),
        sell: (uid) => act({ type: 'sell', uid }),
        walk: (x, z) => act({ type: 'walk', x, z }),
        inspect: setSelected,
        dragging: setDragged,
      });
    } catch {
      setBroken(true);
      return;
    }
    arena.current = a;
    const update = () => {
      if (feed.game) a.setView(feed.game, feed.battle);
      if (feed.carousel) a.setCarousel(feed.carousel);
    };
    const onFeed = (kind: 'game' | 'carousel') => {
      if (kind === 'carousel') a.setCarousel(feed.carousel!);
      else { update(); refresh((n) => n + 1); }
    };
    feed.listeners.add(onFeed);
    update();
    refresh((n) => n + 1);
    const timer = setInterval(() => refresh((n) => n + 1), 250);
    return () => { clearInterval(timer); feed.listeners.delete(onFeed); a.destroy(); arena.current = null; };
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'd') act({ type: 'reroll' });
      if (k === 'f') act({ type: 'xp' });
      if (k === 'e' && selected && selected.uid > 0) { act({ type: 'sell', uid: selected.uid }); setSelected(null); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [selected]);

  const g = feed.game;
  const me = g?.players[g.me];
  const left = g ? Math.max(0, g.endsAt - Date.now() - feed.skew) : 0;

  const dragItem = (i: number) => (e: ReactPointerEvent) => {
    e.preventDefault();
    setItem({ i, x: e.clientX, y: e.clientY });
    const move = (ev: PointerEvent) => setItem({ i, x: ev.clientX, y: ev.clientY });
    const stop = (ev: PointerEvent) => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', stop);
      removeEventListener('pointercancel', stop);
      setItem(null);
      const u = ev.type === 'pointerup' ? arena.current?.unitAt(ev.clientX, ev.clientY) : null;
      if (u) act({ type: 'item', i, uid: u.uid });
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', stop);
    addEventListener('pointercancel', stop);
  };

  const board = g?.units.filter((u) => u.slot >= 9).length ?? 0;
  const faces = portraits();
  const damage = g ? damageDealt(g, Date.now() + feed.skew) : [];
  const info = selected && UNITS[selected.def];
  return (
    <div className="game">
      <div className="arena" ref={host} />
      {broken && <p className="center">A játékhoz WebGL kell, de ez a böngésző nem támogatja.</p>}
      {g && me && (
        <>
          <div className="round">
            <div className="steps">
              <b>{g.stage}-{g.round}</b>
              {Array.from({ length: roundsIn(g.stage) }, (_, i) => (
                <span key={i} className={i + 1 === g.round ? 'now' : i + 1 < g.round ? 'past' : ''}>{ROUND_ICON[roundKind(g.stage, i + 1)]}</span>
              ))}
              <b>{Math.ceil(left / 1000)}</b>
            </div>
            <div className="time"><i style={{ width: `${(100 * left) / Math.max(1, g.endsAt - g.startedAt)}%` }} /></div>
            <p>{PHASE[g.phase]}{g.opponent && `: ${g.players[g.watching].name} – ${g.opponent}`}</p>
            {g.phase === 'carousel' && <p>Kattints a padlóra, és fuss neki annak a hősnek, akit szeretnél.</p>}
            {g.watching !== g.me && <button onClick={() => act({ type: 'watch', idx: g.me })}>Vissza a saját tábládra</button>}
          </div>

          {g.outcome && (
            <div className={`center ${g.outcome.won ? 'won' : 'lost'}`}>
              {g.outcome.won ? 'Győzelem' : `Vereség, −${g.outcome.damage} életerő`}
            </div>
          )}

          <ol className="ranking">
            {[...g.players].sort((a, b) => (a.place ?? 0) - (b.place ?? 0) || b.hp - a.hp).map((p) => (
              <li key={p.idx}>
                <button className={`${p.idx === g.me ? 'mine' : ''} ${p.place && p.place > 1 ? 'dead' : ''} ${p.idx === g.watching ? 'watched' : ''}`}
                  onClick={() => act({ type: 'watch', idx: p.idx })} title="Tábla megnézése">
                  <span><b>{p.name}</b><small>{p.place ? `${p.place}. hely` : `${p.level}. szint`}</small></span>
                  <strong>{p.hp}</strong>
                  <em className={`r${p.idx}`} style={{ '--life': `${p.hp}%` } as CSSProperties}>{[...p.name][0].toUpperCase()}</em>
                </button>
              </li>
            ))}
          </ol>

          <div className="items" aria-label="Tárgyak">
            {Array.from({ length: Math.max(10, g.items.length) }, (_, i) => g.items[i] ? (
              <button key={i} className={`tile t-${g.items[i]}`} title={`${ITEMS[g.items[i]].name}: ${ITEMS[g.items[i]].text}. Húzd egy egységre.`}
                aria-label={`${ITEMS[g.items[i]].name}: ${ITEMS[g.items[i]].text}`} onPointerDown={dragItem(i)}>{ITEMS[g.items[i]].icon}</button>
            ) : <i key={i} />)}
          </div>
          {damage.length > 0 && (
            <div className="damage">
              <h3>{g.players[g.watching].name}<small>Okozott sebzés</small></h3>
              {damage.map((d) => (
                <div key={d.id}>
                  <img src={faces[d.def]} alt="" className={`c${UNITS[d.def].cost}`} />
                  <span><b>{UNITS[d.def].name}</b>{d.sum.toLocaleString('hu')}<i style={{ width: `${(100 * d.sum) / Math.max(1, damage[0].sum)}%` }} /></span>
                </div>
              ))}
            </div>
          )}
          {item && g.items[item.i] && (
            <div className={`ghost tile t-${g.items[item.i]}`} style={{ left: item.x, top: item.y }}>{ITEMS[g.items[item.i]].icon}</div>
          )}

          {selected && info && (
            <div className="info">
              <h3 className={`k${info.cost}`}>{info.name} {'★'.repeat(selected.star)}</h3>
              <p>{Math.round(info.hp * STAR_HP[selected.star])} életerő, {Math.round(info.ad * STAR_AD[selected.star])} sebzés, {info.armor} páncél</p>
              <p>{info.roams ? 'Nem támad' : `${info.speed} támadás/mp, ${info.range} hexa hatótáv`}{info.mana > 0 && `, ${info.mana} mana`}</p>
              {info.text && <p><b>{info.skill}:</b> {info.text}</p>}
              {selected.items.map((it, i) => <p key={i}><span className={`tile t-${it}`}>{ITEMS[it].icon}</span> {ITEMS[it].name}: {ITEMS[it].text}</p>)}
              {selected.uid > 0 && g.watching === g.me && <small>Eladás: {sellValue(selected.def, selected.star)} arany (E)</small>}
            </div>
          )}

          {me.place === null && !g.over && g.phase !== 'carousel' && (
            <div className="hud">
              <div className="status">
                <div className="lvl">
                  <b>{me.level}. szint</b><span>{me.level < MAX_LEVEL ? `${g.xp}/${XP_NEED[me.level]}` : 'Max'}</span>
                  <i style={{ width: `${me.level < MAX_LEVEL ? (100 * g.xp) / XP_NEED[me.level] : 100}%` }} />
                </div>
                <span className="odds" title="Esély költség szerint">{ODDS[me.level].map((o, i) => <small key={i} className={`k${i + 1}`}>◆ {o}%</small>)}</span>
                <b className="gold" title={`Kamat: +${interest(g.gold)}`}>🪙 {g.gold}</b>
                <span className="streak" title={`Szériaarany: +${streakGold(me.streak)}`}>{me.streak < 0 ? '❄️' : '🔥'} {Math.abs(me.streak)}</span>
                {g.watching === g.me && <span className="count">Tábla {board}/{me.level}</span>}
                <button aria-pressed={g.locked} aria-label="Bolt zárolása" title="Bolt zárolása" onClick={() => act({ type: 'lock' })}>{g.locked ? '🔒' : '🔓'}</button>
              </div>
              <div className="shopbar">
                {dragged ? <div className="sell">Eladás {sellValue(dragged.def, dragged.star)} aranyért</div> : (
                  <>
                    <div className="buttons">
                      <button className="buyxp" disabled={g.gold < 4 || me.level >= MAX_LEVEL} onClick={() => act({ type: 'xp' })}><span>XP vétel<small>🪙 4</small></span><b>▲</b></button>
                      <button className="reroll" disabled={g.gold < 2} onClick={() => act({ type: 'reroll' })}><span>Frissítés<small>🪙 2</small></span><b>↻</b></button>
                    </div>
                    {g.shop.map((d, i) => d ? (
                      <button key={i} className={`card c${UNITS[d].cost}`} disabled={g.gold < UNITS[d].cost} title={UNITS[d].text}
                        onClick={() => act({ type: 'buy', i })}>
                        {faces[d] && <img src={faces[d]} alt="" draggable={false} />}
                        <small>{UNITS[d].skill}</small>
                        <span><b>{UNITS[d].name}</b><b>🪙 {UNITS[d].cost}</b></span>
                      </button>
                    ) : <div key={i} className="card empty" />)}
                  </>
                )}
              </div>
            </div>
          )}

          {me.place !== null && (
            <div className="finish">
              <h2>{me.place}. hely</h2>
              <p>{me.place === 1 ? 'Megnyerted a meccset!' : g.over ? 'A meccs véget ért.' : 'Kiestél, de jobb oldalt tovább nézheted a többieket.'}</p>
              <button className="white" onClick={onLeave}>Vissza a lobbyba</button>
            </div>
          )}
          {me.place === null && (
            <button className="quit" onClick={() => confirm('Feladod a meccset? Nem térhetsz vissza.') && onLeave()}>Feladás</button>
          )}
        </>
      )}
    </div>
  );
}
