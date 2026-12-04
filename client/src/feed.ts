import type { Battle, CarouselView, GameMessage, GameView } from '../../shared/game.ts';

/** A meccs élő adatai. React-állapoton kívül él, mert a carousel másodpercenként tízszer frissül. */
export const feed = {
  game: null as GameView | null,
  battle: null as Battle | null,
  carousel: null as CarouselView | null,
  skew: 0,
  listeners: new Set<(kind: 'game' | 'carousel') => void>(),

  push(m: GameMessage) {
    if (m.battle) feed.battle = m.battle;
    if (m.game) {
      feed.game = m.game;
      feed.skew = m.game.now - Date.now();
      if (m.game.phase !== 'carousel') feed.carousel = null;
    }
    if (m.carousel) feed.carousel = m.carousel;
    for (const f of feed.listeners) f(m.game ? 'game' : 'carousel');
  },
  clear() { feed.game = feed.battle = feed.carousel = null; },
};
