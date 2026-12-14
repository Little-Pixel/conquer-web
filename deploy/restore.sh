#!/usr/bin/env bash
# Restaure une sauvegarde faite par backup.sh sur un serveur déjà installé avec install.sh.
# Usage (en root) :  bash /opt/conquer/deploy/restore.sh /root/conquer-sauvegarde-AAAAMMJJ-HHMM.tar.gz
# Remplace TOUS les comptes et personnages du serveur par ceux de la sauvegarde.
set -euo pipefail
APP=/opt/conquer
[ "$(id -u)" = 0 ] || { echo "Lance ce script en root (sudo -i)."; exit 1; }
ARCH="${1:?Usage : restore.sh ARCHIVE}"
WORK="$(mktemp -d)"
tar -C "$WORK" -xzf "$ARCH"
S="$WORK/conquer"
[ -f "$S/bases.sql.gz" ] || { echo "Archive invalide (bases.sql.gz absent)."; exit 1; }
read -rp "Remplacer tous les comptes et personnages de ce serveur par la sauvegarde ? (oui/non) " OK
[ "$OK" = "oui" ] || exit 0

echo "==> Arrêt des serveurs"
systemctl stop conquer-bridge conquer-game conquer-account

echo "==> Bases de données"
mariadb -e "DROP DATABASE IF EXISTS account_zf; DROP DATABASE IF EXISTS zf;"
gunzip -c "$S/bases.sql.gz" | mariadb

echo "==> Réglages (mot de passe de la base et identifiants du royaume d'origine)"
cp "$S/Comet.Account.config" "$S/Comet.Game.config" "$APP/server/"
[ -f "$S/rates.conf" ] && cp "$S/rates.conf" "$APP/rates.conf"
DB_PASS="$(python3 -c "import json,sys; print(json.load(open(sys.argv[1]))['Database']['Password'])" "$APP/server/Comet.Game.config")"
mariadb <<SQL
CREATE USER IF NOT EXISTS 'conquer'@'localhost' IDENTIFIED BY '$DB_PASS';
ALTER USER 'conquer'@'localhost' IDENTIFIED BY '$DB_PASS';
GRANT ALL ON account_zf.* TO 'conquer'@'localhost';
GRANT ALL ON zf.* TO 'conquer'@'localhost';
FLUSH PRIVILEGES;
SQL
mariadb zf < "$APP/deploy/sql/fixes.sql"
chown -R conquer:conquer "$APP"
rm -rf "$WORK"

echo "==> Redémarrage"
systemctl start conquer-account conquer-game conquer-bridge
echo "Terminé : comptes et personnages restaurés."
