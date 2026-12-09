# Kitelepítés VPS-re

A `main` ágra pusholáskor a GitHub Actions lefuttatja a teszteket, elkészíti a Docker image-et
(`ghcr.io/csutee/buitactics`), majd SSH-n át frissíti a VPS-t. Az alábbi beállítást csak egyszer kell elvégezni.

## 1. Domain

Kell egy domain, ami a VPS IP-címére mutat (A rekord), mert a Caddy ehhez kér HTTPS-tanúsítványt.
Ha még nincs saját, ingyenesen használható a `<IP-cím>.sslip.io` forma (például `51.75.10.20.sslip.io`),
ez magától a megadott IP-re mutat.

## 2. A VPS előkészítése (Ubuntu vagy Debian)

Rootként vagy sudóval:

```sh
# Docker és Compose
curl -fsSL https://get.docker.com | sh

# Külön felhasználó a kitelepítéshez, Docker-joggal
adduser --disabled-password --gecos "" deploy
usermod -aG docker deploy

# Tűzfal: csak SSH és web
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable
```

## 3. SSH-kulcs a GitHubnak

A saját gépeden hozz létre egy új, csak erre használt kulcsot (jelszó nélkül, mert a GitHub használja):

```sh
ssh-keygen -t ed25519 -f buitactics_deploy -C "github-deploy" -N ""
```

A nyilvános felét tedd fel a VPS-re a `deploy` felhasználóhoz:

```sh
# a VPS-en, rootként
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
echo "<a buitactics_deploy.pub tartalma>" >> /home/deploy/.ssh/authorized_keys
chown deploy:deploy /home/deploy/.ssh/authorized_keys && chmod 600 /home/deploy/.ssh/authorized_keys
```

## 4. A mappa és a domain a VPS-en

```sh
# a deploy felhasználóként
mkdir -p ~/buitactics
echo "DOMAIN=jatek.example.hu" > ~/buitactics/.env
```

### Naplónéző jelszava

A HTTP-forgalom és a szerver naplója böngészőből nézhető és kereshető a `https://<domain>/logs/` címen (Dozzle).
Jelszóval védett; a jelszó csak hash-ként kerül a szerverre. A VPS-en:

```sh
docker run --rm caddy:2-alpine caddy hash-password --plaintext 'választott-jelszó'
# a kiírt hash egyszeres idézőjelek közé kerül (a $ jelek miatt):
echo "LOGS_USER=admin" >> ~/buitactics/.env
echo "LOGS_HASH='<a kiírt hash>'" >> ~/buitactics/.env
```

Enélkül a kitelepítés hibával leáll (a futó oldal érintetlen marad).
A napló konténerenként legfeljebb 100 MB, utána a legrégebbi rész törlődik. A Caddy a sütiket és az
Authorization fejlécet kitakarja, de az IP-címek benne vannak.

## 5. GitHub titkok

A GitHubon: **Settings → Environments → New environment**, a neve legyen `production`.
Ezen belül az **Environment secrets** alá ezek kellenek:

| Név | Tartalom |
|---|---|
| `VPS_HOST` | a VPS IP-címe vagy domainje |
| `VPS_USER` | `deploy` |
| `VPS_SSH_KEY` | a `buitactics_deploy` privát kulcs teljes tartalma |
| `VPS_KNOWN_HOSTS` | a saját gépeden: `ssh-keyscan <VPS IP-címe>` kimenete |

Utána a privát kulcsot a saját gépedről törölheted, a GitHubon megmarad.

## 6. Első kitelepítés

GitHubon: **Actions → Teszt és kitelepítés → Run workflow**, vagy egyszerűen pusholj a `main`-re.
Pár perc múlva a játék elérhető a `https://<domain>` címen.

## Hasznos parancsok a VPS-en

```sh
cd ~/buitactics
docker compose ps          # mi fut
docker compose logs -f app # a játékszerver naplója
docker compose restart app # újraindítás

# Rang beállítása teszteléshez (lásd a fő README-t)
docker compose exec app node server/debug.ts rank <név> Arany II 55

# Az adatbázis mentése
docker compose cp app:/app/data/buitactics.db ./mentes-$(date +%F).db
```

Frissítéskor a futó meccsek elvesznek (a memóriában vannak), a fiókok és a ranglista megmaradnak.
