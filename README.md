# BuiTactics

Böngészőben futó, 3D-s auto-battler a Teamfight Tactics mintájára: barátlista, közös lobby, matchmaking, carousel, körök, bolt, tárgyak és automata harc, saját hősökkel.

## Indítás

Node.js 24 vagy újabb kell.

```
npm install
npm run dev
```

Utána: http://localhost:5173. Ha 20 másodpercig nincs elég játékos, a meccs botokkal indul.

## Parancsok

- `npm run dev`: játékszerver (3001) és Vite fejlesztői szerver (5173)
- `npm test`: szerver- és harctesztek
- `npm run build`: típusellenőrzés és a kliens lefordítása
- `npm run debug -- rank <név> <rang> [divízió] <LP>`: rang beállítása teszteléshez, pl. `npm run debug -- rank Csutee Arany II 55` (`reset <név>` visszaállítja)
- `npm start`: a lefordított klienst is a játékszerver adja ki

## Felépítés

- `shared/game.ts`: hősök, tárgyak és minden hangolható szám
- `server/`: fiókok (SQLite), lobby és matchmaking, körök és gazdaság, determinisztikus harcszimuláció
- `client/`: React felület és Three.js aréna, kódból épített modellekkel

A hősök és a grafika saját készítésű; a játék nem kapcsolódik a Riot Games-hez.
