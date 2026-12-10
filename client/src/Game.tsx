import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import {
  AUGMENTS, COMPONENTS, ITEMS, SCALE_LABEL, abilityParts, abilityPlain, MAX_LEVEL, combine, MOBS, ODDS, SHOP_UNITS, TRAITS, activeTraits, STAR_AD, STAR_HP, UNITS, XP_NEED, interest, roundKind, roundsIn, sellValue, streakGold,
  type GameAction, type GameView, type Unit,
} from '../../shared/game.ts';
import { Arena } from './Arena.ts';
import { feed } from './feed.ts';
import './itemStyles.ts';
import { portraits } from './portraits.ts';
import './game.css';

/** Ennyi ideig kell egy alapanyagot a másikon tartani a tárgypadon, hogy összeolvadjanak. */
const FORGE_MS = 1500;

const PHASE = { carousel: 'Carousel', planning: 'Előkészület', combat: 'Harc', result: 'Eredmény' };
const ROUND_ICON = { carousel: '🎠', pve: '🐀', pvp: '⚔️' };

/** A nézett játékos egységeinek eddigi sebzése, a visszajátszás pillanatáig. */
export type StatMode = 'dealt' | 'taken' | 'heal';
export const STAT_LABEL: Record<StatMode, string> = { dealt: 'Okozott sebzés', taken: 'Elszenvedett sebzés', heal: 'Gyógyulás és pajzs' };

/** Egy oldal egységeinek eddigi okozott vagy elszenvedett sebzése, illetve kapott gyógyulása és pajzsa, a visszajátszás pillanatáig. */
function battleStats(g: GameView, now: number, side: number, mode: StatMode) {
  const b = feed.battle;
  if (!b || b.id !== g.battleId) return [];
  const sums = b.fighters.filter((f) => f.side === side && !f.summoned).map((f) => ({ id: f.id, def: f.def, sum: 0 }));
  const byId = new Map(sums.map((s) => [s.id, s]));
  for (const [i, e] of b.events.entries()) {
    if (b.startAt + e.t > now) break;
    if (e.k === 'spawn' && b.fighters[e.u].side === side) {
      // A megidézett kutya (Hádész) számai a gazdájáé: a megidézés utáni buff esemény őt jelöli
      const next = b.events[i + 1];
      const owner = next?.k === 'buff' ? byId.get(next.u) : undefined;
      const dog = owner ?? { id: e.u, def: b.fighters[e.u].def, sum: 0 };
      if (!owner) sums.push(dog);
      byId.set(e.u, dog);
    }
    const s = mode === 'dealt' ? (e.k === 'atk' || e.k === 'hit') && byId.get(e.u)
      : mode === 'taken' ? (e.k === 'atk' || e.k === 'hit') && byId.get(e.v)
      : (e.k === 'heal' || e.k === 'shield') && byId.get(e.u);
    if (s) s.sum += e.k === 'atk' || e.k === 'hit' ? e.dmg : e.k === 'heal' || e.k === 'shield' ? e.n : 0;
  }
  return sums.sort((x, y) => y.sum - x.sum);
}

function StatColumn({ title, mode, rows, faces }: { title: string; mode: StatMode; rows: { id: number; def: string; sum: number }[]; faces: Record<string, string> }) {
  const top = Math.max(1, ...rows.map((r) => r.sum));
  return (
    <section className={`stat ${mode}`}>
      <h3>{title}<small>{STAT_LABEL[mode]}</small></h3>
      {rows.map((d) => (
        <div key={d.id}>
          <img src={faces[d.def]} alt="" className={`c${UNITS[d.def].cost}`} />
          <span><b>{UNITS[d.def].name}</b>{Math.round(d.sum).toLocaleString('hu')}<i style={{ width: `${(100 * d.sum) / top}%` }} /></span>
        </div>
      ))}
    </section>
  );
}

/** Bronz, ezüst, arany, mint a TFT-ben; az egyfokozatú jelleg rögtön arany, az egyedi narancs. */
function traitLevel(id: string, tier: number) {
  const tiers = TRAITS[id].tiers;
  if (!tier) return 'off';
  if (tiers[0].count === 1) return 'unique';
  return ['bronze', 'silver', 'gold'].slice(-tiers.length)[tier - 1];
}

type Tip = { title: ReactNode; body: ReactNode; x: number; y: number; left: number };
type ShowTip = (tip: Omit<Tip, 'x' | 'y' | 'left'> | null) => (e: ReactPointerEvent) => void;

/** Képességleírás TFT módra: csillagszintenkénti értékek (az aktuális kiemelve) és a skálázás forrása. */
function AbilityText({ text, star }: { text: string; star?: number }) {
  return (
    <>
      {abilityParts(text).map((p, i) => {
        if (typeof p === 'string') return <span key={i}>{p}</span>;
        return (
          <span key={i} className={`scale s-${p.by}`} title={SCALE_LABEL[p.by]}>
            {p.plus ? '+' : ''}
            {p.vals.slice(1).map((x, j) => <span key={j}>{j ? '/' : ''}<b className={star === j + 1 ? 'on' : ''}>{String(x).replace('.', ',')}</b></span>)}
            {p.pct ? '%' : ''} <small>({SCALE_LABEL[p.by]})</small>
          </span>
        );
      })}
    </>
  );
}

/** Hány csillagos lenne az egység a vásárlás után (0, ha nem olvad össze semmivel), mint a TFT boltjában. */
function buyStar(units: Unit[], def: string) {
  const ones = units.filter((u) => u.def === def && u.star === 1).length;
  if (ones < 2) return 0;
  return units.filter((u) => u.def === def && u.star === 2).length >= 2 ? 3 : 2;
}

/** A jelleg leírása, fokozatai (az elért kiemelve) és a hősei, mint a TFT-ben. */
function traitTip(id: string, count: number, tier: number, have: Set<string>) {
  const d = TRAITS[id];
  const heroes = SHOP_UNITS.filter((u) => UNITS[u].traits?.includes(id));
  return {
    title: <>{d.icon} {d.name} <small>{count} egység</small></>,
    body: (
      <>
        <p>{d.text}</p>
        <ul>{d.tiers.map((x, i) => <li key={x.count} className={i < tier ? 'on' : ''}>({x.count}) {i === tier - 1 ? 'aktív' : i < tier ? 'elérve' : `még ${x.count - count}`}</li>)}</ul>
        <p className="who">{heroes.map((u) => <span key={u} className={have.has(u) ? 'on' : ''}>{UNITS[u].name}</span>)}</p>
      </>
    ),
  };
}

function TraitList({ title, units, tip }: { title?: string; units: { def: string }[]; tip: ShowTip }) {
  const have = new Set(units.map((u) => u.def));
  const list = activeTraits(units);
  if (!list.length) return null;
  return (
    <>
      {title && <h4>{title}</h4>}
      {list.map((t) => {
        const d = TRAITS[t.id];
        return (
          <div key={t.id} className={`trait ${traitLevel(t.id, t.tier)}`} onPointerEnter={tip(traitTip(t.id, t.count, t.tier, have))} onPointerLeave={tip(null)}>
            <span className="hex">{d.icon}</span>
            {t.tier > 0 && <strong>{t.count}</strong>}
            <span><b>{d.name}</b><small>{t.tier > 0
              ? d.tiers.map((x, i) => <i key={x.count} className={i === t.tier - 1 ? 'on' : ''}>{x.count}</i>)
              : <i>{t.count} / {d.tiers[0].count}</i>}</small></span>
          </div>
        );
      })}
    </>
  );
}

/** Aranyérme ikon: a 🪙 emoji Windows 10-en üres négyzet, ezért CSS rajzolja. */
const Coin = () => <i className="coin-icon" aria-hidden="true" />;

/** A bolt kártyáján a hős jellegei ikonnal és névvel, egymás alatt. */
function CardTraits({ def }: { def: string }) {
  const traits = UNITS[def].traits ?? [];
  return traits.length ? <i className="ctraits">{traits.map((t) => <span key={t}>{TRAITS[t].icon} {TRAITS[t].name}</span>)}</i> : null;
}
const traitIcons = (def: string) => (UNITS[def].traits ?? []).map((t) => TRAITS[t].icon).join('');

export function Game({ onLeave, onError }: { onLeave: () => void; onError: (e: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const arena = useRef<Arena | null>(null);
  const [, refresh] = useState(0);
  const [picked, setSelected] = useState<Unit | null>(null);
  const [dragged, setDragged] = useState<Unit | null>(null);
  const [item, setItem] = useState<{ i: number; x: number; y: number } | null>(null);
  // A tárgypadon épp összeolvasztás alatt álló pár: i-t tartják j fölött.
  const [forge, setForge] = useState<{ i: number; j: number } | null>(null);
  const [broken, setBroken] = useState(false);
  const [tip, setTip] = useState<Tip | null>(null);
  // A buborék az elem jobb oldalán jelenik meg; null elrejti.
  const showTip: ShowTip = (t) => (e) => {
    if (!t) return setTip(null);
    const r = e.currentTarget.getBoundingClientRect();
    setTip({ ...t, x: r.right + 8, y: r.top, left: r.left });
  };
  // Ha jobbra vagy lent kilógna, az elem bal oldalára kerül, illetve feljebb csúszik.
  const tipBox = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = tipBox.current;
    if (!el || !tip) return;
    const { width, height } = el.getBoundingClientRect();
    const x = tip.x + width > innerWidth - 8 ? tip.left - width - 8 : tip.x;
    el.style.left = `${Math.max(8, x)}px`;
    el.style.top = `${Math.max(8, Math.min(tip.y, innerHeight - height - 8))}px`;
  }, [tip]);
  const [spawn, setSpawn] = useState<{ star: number; enemy: boolean }>({ star: 1, enemy: false });
  // Az augmentválasztó elrejthető, hogy a táblát is lássuk, mint a TFT-ben.
  const [augHidden, setAugHidden] = useState(false);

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
        // A felvett tárgy a tárgypad első üres helyére repül.
        lootTarget: () => {
          const el = document.querySelector('.items > i') ?? document.querySelector('.items > :last-child');
          const r = el?.getBoundingClientRect();
          return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
        },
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
      if (feed.game?.sandbox) return;
      const k = e.key.toLowerCase();
      // Szóköz: vissza a saját táblára. Az alapértelmezést elnyeljük, különben a fókuszban lévő gombot is megnyomná.
      if (k === ' ' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        const g = feed.game;
        if (g && g.watching !== g.me) act({ type: 'watch', idx: g.me });
      }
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
  // Ha nő az arany, a számláló felvillan; a kulcs váltása indítja újra az animációt.
  const lastGold = useRef<number | null>(null);
  const [goldBump, setGoldBump] = useState(0);
  useEffect(() => {
    if (g?.gold === undefined) return;
    if (lastGold.current !== null && g.gold > lastGold.current) setGoldBump(Date.now());
    lastGold.current = g.gold;
  }, [g?.gold]);

  const dragItem = (i: number) => (e: ReactPointerEvent) => {
    // Átnézéskor a másik játékos tárgyai látszanak, de nem a mieink
    if (feed.game && feed.game.watching !== feed.game.me) return;
    e.preventDefault();
    setTip(null);
    setItem({ i, x: e.clientX, y: e.clientY });
    const items = feed.game?.items ?? [];
    let target = -1;
    let timer = 0;
    // Másik alapanyag fölött tartva FORGE_MS után összeolvadnak; elmozdulva vagy elengedve megszakad.
    const hover = (x: number, y: number) => {
      const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-slot]');
      const j = el ? Number(el.dataset.slot) : -1;
      const ok = j !== i && j >= 0 && !!COMPONENTS[items[i]] && !!COMPONENTS[items[j]];
      const next = ok ? j : -1;
      if (next === target) return;
      clearTimeout(timer);
      target = next;
      setForge(ok ? { i, j } : null);
      if (ok) timer = window.setTimeout(() => { end(); act({ type: 'forge', i, j }); }, FORGE_MS);
    };
    const move = (ev: PointerEvent) => { setItem({ i, x: ev.clientX, y: ev.clientY }); hover(ev.clientX, ev.clientY); };
    const end = () => {
      clearTimeout(timer);
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', stop);
      removeEventListener('pointercancel', stop);
      setItem(null);
      setForge(null);
    };
    const stop = (ev: PointerEvent) => {
      end();
      const u = ev.type === 'pointerup' ? arena.current?.unitAt(ev.clientX, ev.clientY) : null;
      if (u) act({ type: 'item', i, uid: u.uid });
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', stop);
    addEventListener('pointercancel', stop);
  };

  const board = g?.units.filter((u) => u.slot >= 9).length ?? 0;
  const faces = portraits();
  const [statMode, setStatMode] = useState<StatMode>('dealt');
  const [statFoe, setStatFoe] = useState(false);
  const statNow = Date.now() + feed.skew;
  const damage = g ? battleStats(g, statNow, g.battleSide, statMode) : [];
  const foeStats = g && statFoe ? battleStats(g, statNow, 1 - g.battleSide, statMode) : [];
  const info = selected && UNITS[selected.def];
  const sandbox = !!g?.sandbox;
  const planning = g?.phase === 'planning';
  // Saját oldalra csak hős, az ellenfélére hős vagy szörny.
  const roster = spawn.enemy ? [...MOBS, ...SHOP_UNITS] : SHOP_UNITS;
  const offer = g && me && me.place === null && g.phase === 'planning' ? g.augmentOffer : null;
  useEffect(() => { if (!offer) setAugHidden(false); }, [!offer]);
  const augTip = (id: string) => showTip({ title: <>{AUGMENTS[id].icon} {AUGMENTS[id].name}</>, body: <><p>{AUGMENTS[id].text}</p><p className="hint">{UNITS[AUGMENTS[id].hero]?.name}</p></> });
  return (
    <div className={dragged || item ? 'game grabbing' : 'game'}>
      <div className="arena" ref={host} />
      {broken && <p className="center">A játékhoz WebGL kell, de ez a böngésző nem támogatja.</p>}
      {g && me && (
        <>
          {sandbox ? (
            <div className="round sandbox-bar">
              <p><b>Gyakorlópálya</b> · {PHASE[g.phase]}</p>
              <div className="sandbox-actions">
                <button className="fight" disabled={!planning} onClick={() => act({ type: 'fight' })}>⚔️ Harc!</button>
                <button disabled={!planning} onClick={() => act({ type: 'clear', enemy: false })}>Saját tábla ürítése</button>
                <button disabled={!planning} onClick={() => act({ type: 'clear', enemy: true })}>Ellenfél ürítése</button>
              </div>
              {planning && <p>Rakj egységeket mindkét oldalra lent, a tárgyakat húzd rájuk, majd indítsd a harcot.</p>}
            </div>
          ) : <div className="round">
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
            {g.watching !== g.me && <button onClick={() => act({ type: 'watch', idx: g.me })} title="Szóköz">Vissza a saját tábládra</button>}
          </div>}

          {offer && (augHidden ? (
            <button className="aug-reopen" onClick={() => setAugHidden(false)}>🎁 Augment választása</button>
          ) : (
            <div className="aug-pick" role="dialog" aria-label="Augment választása">
              <h2>Válassz egy augmentet</h2>
              <div className="cards">
                {offer.map((id, i) => {
                  const a = AUGMENTS[id];
                  return (
                    <button key={id} className={`aug-card ${a.kind}`} onClick={() => { setTip(null); act({ type: 'augment', i }); }}>
                      <span className="face">{faces[a.hero] && <img src={faces[a.hero]} alt="" />}<i>{a.icon}</i></span>
                      <b>{a.name}</b>
                      <small>{UNITS[a.hero]?.name} · {a.kind === 'econ' ? 'Gazdaság' : 'Harc'}</small>
                      <p>{a.text}</p>
                    </button>
                  );
                })}
              </div>
              <div className="aug-actions">
                <button disabled={g.augmentRerolled} onClick={() => act({ type: 'augmentReroll' })}>↻ Újrasorsolás{g.augmentRerolled ? ' (elhasználva)' : ''}</button>
                <button onClick={() => setAugHidden(true)}>Tábla megtekintése</button>
              </div>
              <p className="hint">Ha nem választasz a harc kezdetéig, a sors dönt helyetted.</p>
            </div>
          ))}

          {g.outcome && (
            <div className={`center ${g.outcome.won ? 'won' : 'lost'}`}>
              {g.outcome.won ? 'Győzelem' : sandbox ? 'Vereség' : `Vereség, −${g.outcome.damage} életerő`}
            </div>
          )}

          {!sandbox && <ol className="ranking">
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
          </ol>}

          <div className="traits" aria-label="Jellegek">
            {g.players[g.watching].augments.length > 0 && (
              <div className="aug-owned" aria-label="Augmentek">
                {g.players[g.watching].augments.map((id) => AUGMENTS[id] && (
                  <span key={id} className="hex" onPointerEnter={augTip(id)} onPointerLeave={showTip(null)} aria-label={AUGMENTS[id].name}>{AUGMENTS[id].icon}</span>
                ))}
              </div>
            )}
            <TraitList units={g.units.filter((u) => u.slot >= 9)} tip={showTip} />
            {sandbox && <TraitList title="Ellenfél" units={g.enemy} tip={showTip} />}
          </div>

          <div className="items" aria-label="Tárgyak">
            {Array.from({ length: Math.max(10, g.items.length) }, (_, i) => g.items[i] ? (
              <button key={i} data-slot={i} className={`tile t-${g.items[i]}${forge?.j === i ? ' forging' : ''}`} onPointerEnter={showTip({ title: <>{ITEMS[g.items[i]].icon} {ITEMS[g.items[i]].name}</>, body: <><p>{ITEMS[g.items[i]].text}</p><p className="hint">{COMPONENTS[g.items[i]] ? 'Húzd egy egységre, vagy tartsd egy másik alapanyagon az összeolvasztáshoz.' : 'Húzd egy egységre.'}</p></> })}
                onPointerLeave={showTip(null)}
                aria-label={`${ITEMS[g.items[i]].name}: ${ITEMS[g.items[i]].text}`} onPointerDown={dragItem(i)}>{ITEMS[g.items[i]].icon}</button>
            ) : <i key={i} />)}
          </div>
          {damage.length > 0 && !selected && (
            <div className={statFoe ? 'damage both' : 'damage'}>
              <button className="foe-toggle" onClick={() => setStatFoe(!statFoe)} title={statFoe ? 'Ellenfél elrejtése' : 'Ellenfél mutatása'}>{statFoe ? '›' : '‹'}</button>
              {statFoe && <StatColumn title={g.opponent || 'Ellenfél'} mode={statMode} rows={foeStats} faces={faces} />}
              <StatColumn title={g.players[g.watching].name} mode={statMode} rows={damage} faces={faces} />
              <nav>
                {(['dealt', 'taken', 'heal'] as const).map((m) => (
                  <button key={m} className={m === statMode ? 'on' : ''} onClick={() => setStatMode(m)} title={STAT_LABEL[m]}>{{ dealt: '⚔️', taken: '🛡️', heal: '💚' }[m]}</button>
                ))}
              </nav>
            </div>
          )}
          {tip && !item && (
            <div ref={tipBox} className="tip" style={{ left: tip.x, top: tip.y }} role="tooltip">
              <h4>{tip.title}</h4>
              {tip.body}
            </div>
          )}
          {item && g.items[item.i] && (
            <div className={`ghost tile t-${g.items[item.i]}`} style={{ left: item.x, top: item.y }}>{ITEMS[g.items[item.i]].icon}</div>
          )}
          {item && forge && (() => {
            const made = combine(g.items[forge.i], g.items[forge.j]);
            return made && (
              <div className="castbar" style={{ left: item.x, top: item.y + 34 }} role="progressbar" aria-label={`Összeolvasztás: ${ITEMS[made].name}`}>
                <span>{ITEMS[made].icon} {ITEMS[made].name}</span>
                <i key={`${forge.i}-${forge.j}`} style={{ animationDuration: `${FORGE_MS}ms` }} />
              </div>
            );
          })()}

          {selected && info && (() => {
            const live = arena.current?.inspectedStats();
            const maxHp = live?.maxHp ?? Math.round(info.hp * STAR_HP[selected.star]);
            const hp = live?.hp ?? maxHp;
            const mana = live?.mana ?? 0;
            // A panel minden eleme a játék saját buborékját mutatja, nem a böngésző lassú title-jét.
            const hint = (title: ReactNode, body: ReactNode) => ({ onPointerEnter: showTip({ title, body }), onPointerLeave: showTip(null) });
            return (
              <aside className={`unit-panel c${info.cost || 1}`} aria-label={`${info.name} adatai`}>
                <button className="close" aria-label="Bezárás" onClick={() => { setSelected(null); setTip(null); }}>×</button>
                <div className="banner">
                  {faces[selected.def] && <img src={faces[selected.def]} alt="" />}
                  <ul>{(info.traits ?? []).map((t) => <li key={t} {...hint(<>{TRAITS[t].icon} {TRAITS[t].name}</>, <p>{TRAITS[t].text}</p>)}><span>{TRAITS[t].icon}</span>{TRAITS[t].name}</li>)}</ul>
                </div>
                <div className="title" {...hint(info.name, <><p>{(info.traits ?? []).map((t) => TRAITS[t].name).join(' · ') || 'Nincs jellege'}</p><p className="hint">{info.cost > 0 ? `Ár: ${info.cost} arany · ` : ''}{selected.star} csillag</p></>)}>
                  <b>{info.name}</b>
                  <span className="stars">{'★'.repeat(selected.star)}</span>
                  {info.cost > 0 && <span className="cost"><Coin />{info.cost}</span>}
                </div>
                <div className="bar hp"><i style={{ width: `${(100 * hp) / maxHp}%` }} /><span>{hp} / {maxHp}</span></div>
                <div className="bar mana"><i style={{ width: `${info.mana ? (100 * mana) / info.mana : 0}%` }} /><span>{info.mana ? `${mana} / ${info.mana}` : 'Nincs mana'}</span></div>
                <div className="row">
                  <div className="skill" {...hint(<>✦ {info.skill ?? 'Alaptámadás'}</>, <p>{info.text ? <AbilityText text={info.text} star={selected.star} /> : 'Nincs képessége, csak alaptámadással harcol.'}</p>)}><span>✦</span><small>{info.skill ?? 'Alaptámadás'}</small></div>
                  <div className="fact" {...hint(info.range > 1 ? 'Hátsó sor' : 'Első sor', <p>{info.range > 1 ? 'Távolsági egység: a hátsó sorokba érdemes tenni.' : 'Közelharcos: az első sorokba érdemes tenni.'}</p>)}><b>{info.range > 1 ? '◎' : '⬢'}</b><small>{info.range > 1 ? 'Hátsó sor' : 'Első sor'}</small></div>
                  <div className="fact" {...hint('Hatótáv', <p>{info.range} hexányi távolságból támad.</p>)}><b>➶</b><small>{info.range} hexa</small></div>
                </div>
                <div className="slots">
                  {[0, 1, 2].map((i) => {
                    const it = selected.items[i];
                    return it ? <span key={i} className={`tile t-${it}`} {...hint(<>{ITEMS[it].icon} {ITEMS[it].name}</>, <p>{ITEMS[it].text}</p>)}>{ITEMS[it].icon}</span> : <span key={i} />;
                  })}
                </div>
                {info.text && <p className="desc"><b>{info.skill}:</b> <AbilityText text={info.text} star={selected.star} /></p>}
                <div className="stats">
                  <span {...hint('Sebzés', <p>Egy alaptámadás sebzése.</p>)}>🗡️<b>{Math.round(info.ad * STAR_AD[selected.star])}</b></span>
                  <span {...hint('Támadási sebesség', <p>Támadások másodpercenként.</p>)}>🏹<b>{info.roams ? '–' : info.speed}</b></span>
                  <span {...hint('Páncél', <p>Csökkenti az elszenvedett fizikai sebzést.</p>)}>🛡️<b>{info.armor}</b></span>
                  <span {...hint('Kritikus esély', <p>Ennyi eséllyel üt kritikusat.</p>)}>🎯<b>25%</b></span>
                </div>
                {!sandbox && selected.uid > 0 && g.watching === g.me && <small className="sell-hint">Eladás: {sellValue(selected.def, selected.star)} arany (E)</small>}
                {sandbox && planning && (selected.uid > 0 || g.enemy.some((u) => u.uid === selected.uid)) && (
                  <button className="remove" onClick={() => { act({ type: 'remove', uid: selected.uid }); setSelected(null); }}>Eltávolítás</button>
                )}
              </aside>
            );
          })()}

          {sandbox && me.place === null && (
            <div className="hud">
              <div className="status">
                <span className="side" role="group" aria-label="Melyik oldalra">
                  <button aria-pressed={!spawn.enemy} onClick={() => setSpawn({ ...spawn, enemy: false })}>Saját oldal</button>
                  <button aria-pressed={spawn.enemy} onClick={() => setSpawn({ ...spawn, enemy: true })}>Ellenfél</button>
                </span>
                <span className="stars" role="group" aria-label="Csillag">
                  {[1, 2, 3].map((n) => <button key={n} aria-pressed={spawn.star === n} onClick={() => setSpawn({ ...spawn, star: n })}>{'★'.repeat(n)}</button>)}
                </span>
                {g.watching === g.me && <span className="count">Tábla {board}/{me.level} · Ellenfél {g.enemy.length}</span>}
              </div>
              <div className="shopbar picker">
                {dragged ? <div className="sell">Eltávolítás</div> : roster.map((d) => (
                  <button key={d} className={`card c${UNITS[d].cost || 1}${UNITS[d].cost ? '' : ' mob'}`} disabled={!planning} title={UNITS[d].text ? abilityPlain(UNITS[d].text) : UNITS[d].name}
                    onClick={() => act({ type: 'spawn', def: d, star: spawn.star, enemy: spawn.enemy })}>
                    {faces[d] && <img src={faces[d]} alt="" draggable={false} />}
                    {traitIcons(d) && <i className="ctraits" title={(UNITS[d].traits ?? []).map((t) => TRAITS[t].name).join(', ')}>{traitIcons(d)}</i>}
                    <small>{UNITS[d].skill ?? 'Szörny'}</small>
                    <span><b>{UNITS[d].name}</b><b>{UNITS[d].cost ? <><Coin />{UNITS[d].cost}</> : '👾'}</b></span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {!sandbox && me.place === null && !g.over && g.phase !== 'carousel' && (
            <div className="hud">
              <div className="status">
                <div className="lvl">
                  <b>{me.level}. szint</b><span>{me.level < MAX_LEVEL ? `${g.xp}/${XP_NEED[me.level]}` : 'Max'}</span>
                  <i style={{ width: `${me.level < MAX_LEVEL ? (100 * g.xp) / XP_NEED[me.level] : 100}%` }} />
                </div>
                <span className="odds" title="Esély költség szerint">{ODDS[me.level].map((o, i) => <small key={i} className={`k${i + 1}`}>◆ {o}%</small>)}</span>
                <b key={goldBump} className={`gold${goldBump ? ' bump' : ''}`} title={`Kamat: +${interest(g.gold)}`}><Coin />{g.gold}</b>
                <span className="streak" title={`Szériaarany: +${streakGold(me.streak)}`}>{me.streak < 0 ? '❄️' : '🔥'} {Math.abs(me.streak)}</span>
                {g.watching === g.me && <span className="count">Tábla {board}/{me.level}</span>}
                <button aria-pressed={g.locked} aria-label="Bolt zárolása" title="Bolt zárolása" onClick={() => act({ type: 'lock' })}>{g.locked ? '🔒' : '🔓'}</button>
              </div>
              <div className="shopbar">
                {dragged ? <div className="sell">Eladás {sellValue(dragged.def, dragged.star)} aranyért</div> : (
                  <>
                    <div className="buttons">
                      <button className="buyxp" disabled={g.gold < 4 || me.level >= MAX_LEVEL} onClick={() => act({ type: 'xp' })}><span>XP vétel<small><Coin />4</small></span><b>▲</b></button>
                      <button className="reroll" disabled={g.gold < 2} onClick={() => act({ type: 'reroll' })}><span>Frissítés<small><Coin />2</small></span><b>↻</b></button>
                    </div>
                    {g.shop.map((d, i) => d ? (
                      <button key={i} className={`card c${UNITS[d].cost}${buyStar(g.units, d) ? ` up up${buyStar(g.units, d)}` : ''}`} disabled={g.gold < UNITS[d].cost} title={UNITS[d].text ? abilityPlain(UNITS[d].text) : UNITS[d].name}
                        onClick={() => act({ type: 'buy', i })}>
                        {faces[d] && <img src={faces[d]} alt="" draggable={false} />}
                        {buyStar(g.units, d) > 0 && <em className="upstar" aria-label={`Vásárlás után ${buyStar(g.units, d)} csillagos`}>{'★'.repeat(buyStar(g.units, d))}</em>}
                        <CardTraits def={d} />
                        <span><b>{UNITS[d].name}</b><b><Coin />{UNITS[d].cost}</b></span>
                      </button>
                    ) : <div key={i} className="card empty" />)}
                  </>
                )}
              </div>
            </div>
          )}

          {!sandbox && me.place !== null && (
            <div className="finish">
              <h2>{me.place}. hely</h2>
              <p>{me.place === 1 ? 'Megnyerted a meccset!' : g.over ? 'A meccs véget ért.' : 'Kiestél, de jobb oldalt tovább nézheted a többieket.'}</p>
              <button className="white" onClick={onLeave}>Vissza a lobbyba</button>
            </div>
          )}
          {me.place === null && (
            <button className="quit" onClick={() => (sandbox || confirm('Feladod a meccset? Nem térhetsz vissza.')) && onLeave()}>{sandbox ? 'Kilépés' : 'Feladás'}</button>
          )}
        </>
      )}
    </div>
  );
}
