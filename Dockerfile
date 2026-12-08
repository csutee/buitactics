# 1. lépés: a kliens lefordítása (Vite) és a típusellenőrzés
FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# A kitelepítés adja át (pl. v1.42); a Vite beleégeti a kliensbe
ARG VERSION=dev
RUN VITE_VERSION=$VERSION npm run build

# 2. lépés: csak ami futáshoz kell: a szerver forrása (a Node közvetlenül futtatja), a kész kliens és a futásidejű csomagok
FROM node:26-alpine
ENV NODE_ENV=production HOST=0.0.0.0 SERVER_PORT=3001
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/shared ./shared
COPY --from=build /app/server ./server
COPY --from=build /app/client/dist ./client/dist
# Az adatbázis egy kötetre kerül, hogy frissítés után is megmaradjon
RUN mkdir data && chown node:node data
USER node
VOLUME /app/data
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:3001/api/me > /dev/null || exit 1
CMD ["node", "server/index.ts"]
