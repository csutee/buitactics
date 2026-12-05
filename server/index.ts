import { mkdirSync } from 'node:fs';
import { createApp } from './app.ts';

const env = process.env;
mkdirSync('data', { recursive: true });
// Nem PORT: azt a fejlesztői előnézet a Vite-nak szánja.
const port = Number(env.SERVER_PORT ?? 3001);
createApp({
  db: 'data/buitactics.db',
  matchSize: Number(env.MATCH_SIZE ?? 8),
  botsAfter: Number(env.BOTS_AFTER_SECONDS ?? 20) * 1000,
  secureCookie: env.COOKIE_SECURE === '1',
  trustProxy: env.TRUST_PROXY === '1',
  staticDir: 'client/dist',
}).server.listen(port, env.HOST ?? '127.0.0.1', () => console.log(`BuiTactics szerver: http://localhost:${port}`));
