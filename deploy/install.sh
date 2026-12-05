#!/usr/bin/env bash
# Installation du serveur privé Conquer 5187 + client navigateur sur Ubuntu 24.04.
# Usage (en root) :  bash install.sh
set -euo pipefail

APP=/opt/conquer
REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
LOG=/var/log/conquer-install.log
exec > >(tee -a "$LOG") 2>&1

say() { printf '\n\033[1;33m==> %s\033[0m\n' "$*"; }

[ "$(id -u)" = 0 ] || { echo "Lance ce script en root (sudo -i)."; exit 1; }

# ---------------------------------------------------------------- questions
read -rp "Nom de ton compte de jeu (lettres/chiffres, 4-15) : " GAME_USER
while true; do
  read -rsp "Mot de passe du compte (lettres/chiffres, 6-15) : " GAME_PASS; echo
  [[ "$GAME_PASS" =~ ^[A-Za-z0-9]{6,15}$ ]] && break
  echo "Lettres et chiffres uniquement, 6 à 15 caractères."
done
DB_PASS="$(openssl rand -hex 12)"
REALM_USER="u$(openssl rand -hex 7)"
REALM_PASS="$(openssl rand -hex 8)"
PUBLIC_IP="$(curl -4fsS https://api.ipify.org || hostname -I | awk '{print $1}')"
HOST="${PUBLIC_IP//./-}.sslip.io"

# ---------------------------------------------------------------- paquets
say "Installation des paquets (dotnet, mariadb, node, python, caddy)"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q dotnet-sdk-8.0 mariadb-server nodejs npm python3-pil python3-pefile unshield git curl ufw caddy
mkdir -p "$APP"
cp -r "$REPO_DIR"/{bridge,web,tools,deploy} "$APP/"
git -C "$REPO_DIR" log -1 --date=format:'%d/%m/%Y %H:%M' --format='{"commit":"%h","date":"%cd"}' > "$APP/web/public/version.json" 2>/dev/null || true
id conquer &>/dev/null || useradd --system --home "$APP" --shell /usr/sbin/nologin conquer

# ---------------------------------------------------------------- client 5187
say "Téléchargement et assemblage du client officiel 5187 (archive.org, ~2 Go, plusieurs minutes)"
cd "$APP/deploy" && npm i --silent node-unrar-js@2 >/dev/null
python3 "$APP/deploy/build_client.py" "$APP/build" "$APP/deploy/unrar-sfx.mjs"
CLIENT="$APP/build/client/App_Executables"

# ---------------------------------------------------------------- serveur World Conquer
say "Récupération et compilation du serveur World Conquer (Comet 5187)"
if [ ! -d "$APP/server-src" ]; then
  git clone -q --depth 1 https://gitlab.com/felipevendramini/comet.git "$APP/server-src"
fi
cd "$APP/server-src"
grep -rl "net5.0" --include=*.csproj . | xargs -r sed -i 's/net5.0/net8.0/'
sed -i 's/Environment\.TickCount\b/Environment.TickCount64/g' src/Comet.Core/TimeOut*.cs
python3 "$APP/deploy/patch_server.py" "$APP/server-src" || echo "  (taux réglables non appliqués — à refaire avec conquer-update)"
dotnet publish src/Comet.Account -c Release -o "$APP/server" -nologo -v q
dotnet publish src/Comet.Game -c Release -o "$APP/server" -nologo -v q
ln -sfn "$CLIENT/ini" "$APP/server/ini"
ln -sfn "$CLIENT/map" "$APP/server/map"

cat > "$APP/server/Comet.Account.config" <<EOF
{ "Database": { "Hostname": "localhost", "Schema": "account_zf", "Username": "conquer", "Password": "$DB_PASS" },
  "Network": { "IPAddress": "127.0.0.1", "Port": 9958, "MaxConn": 50 },
  "RealmNetwork": { "IPAddress": "127.0.0.1", "Port": 9865, "MaxConn": 10 } }
EOF
cat > "$APP/server/Comet.Game.config" <<EOF
{ "Database": { "Hostname": "localhost", "Schema": "zf", "Username": "conquer", "Password": "$DB_PASS" },
  "GameNetwork": { "IPAddress": "127.0.0.1", "Port": 5816, "MaxConn": 50, "ServerIdentity": 1, "ServerName": "Pixel",
                   "Username": "$REALM_USER", "Password": "$REALM_PASS" },
  "RpcNetwork": { "IPAddress": "127.0.0.1", "Port": 9865 },
  "Authentication": { "StrictAuthPass": false } }
EOF

# ---------------------------------------------------------------- base de données
say "Création de la base de données"
systemctl enable --now mariadb
if ! mariadb -e "use zf" 2>/dev/null; then
  mariadb < sql/account_zf.sql
  mariadb < sql/conquer.sql
fi
mariadb <<EOF
CREATE USER IF NOT EXISTS 'conquer'@'localhost' IDENTIFIED BY '$DB_PASS';
ALTER USER 'conquer'@'localhost' IDENTIFIED BY '$DB_PASS';
GRANT ALL ON account_zf.* TO 'conquer'@'localhost';
GRANT ALL ON zf.* TO 'conquer'@'localhost';
INSERT IGNORE INTO account_zf.account_authority (AuthorityID,AuthorityName) VALUES (1,'Player'),(2,'Moderator'),(3,'Administrator');
INSERT IGNORE INTO account_zf.account_status (StatusID,StatusName) VALUES (1,'Activated'),(2,'Locked'),(3,'Banned');
DELETE FROM account_zf.realm;
INSERT INTO account_zf.realm (Name,AuthorityID,GameIPAddress,RpcIPAddress,GamePort,RpcPort,Status,Username,Password)
  VALUES ('Pixel',1,'127.0.0.1','127.0.0.1',5816,9865,1,'$REALM_USER','$REALM_PASS');
DELETE FROM account_zf.account WHERE Username='$GAME_USER';
INSERT INTO account_zf.account (AccountID,Username,Password,AuthorityID,StatusID) VALUES (100,'$GAME_USER','$GAME_PASS',3,1);
FLUSH PRIVILEGES;
EOF
mariadb zf < "$APP/deploy/sql/fixes.sql"

# ---------------------------------------------------------------- assets web
say "Conversion des cartes, données et sons pour le navigateur (10 à 30 minutes)"
PUB="$APP/web/public"
cd "$APP/web" && npm i --silent three@0.170 >/dev/null && mkdir -p public/vendor && cp node_modules/three/build/three.module.js public/vendor/
python3 "$APP/tools/export_c3.py" "$CLIENT" "$PUB" catalogs
python3 "$APP/tools/export_c3.py" "$CLIENT" "$PUB" effects
python3 "$APP/tools/export_db.py" "$PUB" -uroot
python3 "$APP/tools/export_sound.py" "$CLIENT" "$PUB"
python3 "$APP/tools/export_ui.py" "$CLIENT" "$PUB"
python3 "$APP/tools/export_create.py" "$CLIENT" "$PUB" || true
MAPS=$(python3 -c "import sys; sys.path.insert(0,'$APP/tools'); from coassets import Client, game_map_catalog; print(' '.join(str(k) for k in sorted(game_map_catalog(Client('$CLIENT')))))")
for m in $MAPS; do python3 "$APP/tools/export_map.py" "$CLIENT" "$PUB" "$m" || echo "  carte $m ignorée"; done
echo 4 > "$PUB/maps/.version"
cd "$APP/bridge" && npm i --silent >/dev/null
install -m 644 "$APP/deploy/server/rates.conf" "$APP/rates.conf"
install -m 755 "$APP/deploy/update.sh" /usr/local/bin/conquer-update
chown -R conquer:conquer "$APP"

# ---------------------------------------------------------------- services
say "Services systemd"
cat > /etc/systemd/system/conquer-account.service <<EOF
[Unit]
Description=Conquer account server
After=mariadb.service
[Service]
User=conquer
WorkingDirectory=$APP/server
ExecStart=/usr/bin/dotnet Comet.Account.dll
Restart=always
[Install]
WantedBy=multi-user.target
EOF
cat > /etc/systemd/system/conquer-game.service <<EOF
[Unit]
Description=Conquer game server
After=conquer-account.service
[Service]
User=conquer
WorkingDirectory=$APP/server
ExecStart=/usr/bin/dotnet Comet.Game.dll
Restart=always
[Install]
WantedBy=multi-user.target
EOF
cat > /etc/systemd/system/conquer-bridge.service <<EOF
[Unit]
Description=Conquer web bridge
After=conquer-game.service
[Service]
User=conquer
WorkingDirectory=$APP/bridge
Environment=BRIDGE_PORT=8080 STATIC_DIR=$PUB CLIENT_DIR=$CLIENT REALM=Pixel ADMIN_USERS=$GAME_USER RATES_FILE=$APP/rates.conf
ExecStart=/usr/bin/node src/server.js
Restart=always
[Install]
WantedBy=multi-user.target
EOF
cat > /etc/caddy/Caddyfile <<EOF
$HOST {
  encode gzip
  reverse_proxy 127.0.0.1:8080
}
EOF
systemctl daemon-reload
systemctl enable --now conquer-account conquer-game conquer-bridge
systemctl restart caddy

# ---------------------------------------------------------------- pare-feu
ufw allow OpenSSH >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null
ufw --force enable >/dev/null

say "Terminé !"
echo "Ouvre :  https://$HOST"
echo "Compte :  $GAME_USER (le mot de passe que tu viens de choisir)"
echo "Journal : $LOG"
