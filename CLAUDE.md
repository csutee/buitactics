# BuiTactics

3D auto-battler (TFT-szerű) böngészőben. A felület és a kommentek nyelve magyar.

- `npm run dev`: szerver (3001) + Vite (5173). `npm test`, `npm run build` (típusellenőrzéssel).
- `npm run debug -- rank <név> <rang> [divízió] <LP>` / `reset <név>`: rang beállítása teszteléshez (közvetlenül a DB-t írja, a játékból nem érhető el).
- `tools/mixamo-merge.py`: Mixamo FBX-animációk összefűzése egy GLB-be Blenderrel (használat a fájl elején); `tools/rig-from.py`: egy animált modell csontváza és animációi egy csontváz nélküli modellre; `tools/prop-reduce.py`: mozdulatlan tárgy (`client/src/props/`) csökkentése és színátsütése.
- `npm start`: a lefordított klienst is a játékszerver adja ki. Env: `SERVER_PORT`, `HOST`, `MATCH_SIZE`,
  `BOTS_AFTER_SECONDS`, `COOKIE_SECURE=1` (HTTPS mögött kötelező), `TRUST_PROXY=1` (csak proxy mögött).
- Éles futtatás: `Dockerfile`, `deploy/` (Compose + Caddy), `.github/workflows/deploy.yml` (main push: teszt, GHCR image, kitelepítés SSH-n). Útmutató: `deploy/README.md`.

## Felépítés
- `shared/types.ts`: a szerver és a kliens közös állapottípusa.
- `server/lobby.ts`: csapat és matchmaking, hálózat nélkül. `server/db.ts`: SQLite (`data/`, nincs gitben).
- `server/app.ts`: a parancsok `POST /api/<művelet>` hívások; a `/ws` csak teljes állapotot küld a kliensnek.
- `client/public/hero.svg`: a lobby statikus háttere (hivatkozás: `style.css` `.art`). `main.tsx`: kapcsolat és belépés, `Lobby.tsx`: lobby és barátlista, `Profile.tsx`: profil, rangjelvények, meccstörténet.
- `shared/cosmetics.ts`: választható kabalák és arénák; az arénák színvilága a `scenery.ts` `THEMES`-ében.
- `shared/augments.ts`: augmentek (szövegek, számok, választókörök); a gazdasági hatások a `server/game.ts`-ben, a harciak a `combat.ts`-ben.
- `shared/ranked.ts`: rangsorolt szabályok (LP, MMR, előléptetés, pontcsökkenés), tiszta függvények.
- `shared/game.ts`: hősök, tárgyak és minden hangolható szám. `server/combat.ts`: harcszimuláció, eseménylistát ad.
  `server/game.ts`: körök, bolt, carousel, botok; az időt kívülről kapja.
- `client/src/Game.tsx`: meccs HUD, `Arena.ts`: Three.js tábla és harc-visszajátszás, `scenery.ts`: a pálya és környezete, `sculpt.ts`: modellező készlet, `heroes.ts`: hősmodellek, `figures.ts`: összerakás és animáció, `legends.ts`: kabalák, `models.ts`: saját GLB modellek betöltése (`client/src/models/<hős>.glb`, animációk név szerint), `portraits.ts`: ezekből készült arcképek, `feed.ts`: élő meccsadat.

## Szabályok
- A szervert a Node közvetlenül futtatja: csak törölhető TS szintaxis (nincs enum, paraméter-property), `.ts` végű importok.
- A harcszimuláció legyen grafikától független, determinisztikus (seedelt), és a szerveren fusson.
- Csapat és meccs memóriában él, szerver-újraindításkor elvész.
