#!/usr/bin/env bash
# Sauvegarde du serveur Conquer : comptes et personnages (bases account_zf et zf), réglages du serveur.
# Le code est sur GitHub et le client 5187 se re-télécharge : seules ces données sont uniques.
# Usage (en root) :  bash /opt/conquer/deploy/backup.sh [--lien]
#   --lien : crée en plus un lien de téléchargement temporaire (adresse aléatoire, effacé au bout de 30 minutes).
# Contient les mots de passe des comptes et de la base : ne jamais publier ni committer l'archive.
set -euo pipefail
APP=/opt/conquer
[ "$(id -u)" = 0 ] || { echo "Lance ce script en root (sudo -i)."; exit 1; }

STAMP="$(date +%Y%m%d-%H%M)"
WORK="$(mktemp -d)"
OUT="/root/conquer-sauvegarde-$STAMP.tar.gz"
mkdir -p "$WORK/conquer"

echo "==> Bases de données (le serveur peut rester allumé)"
mariadb-dump --single-transaction --routines --databases account_zf zf | gzip -9 > "$WORK/conquer/bases.sql.gz"

echo "==> Réglages"
cp "$APP/server/Comet.Account.config" "$APP/server/Comet.Game.config" "$WORK/conquer/"
cp "$APP/rates.conf" "$WORK/conquer/" 2>/dev/null || true
cp /etc/systemd/system/conquer-bridge.service "$WORK/conquer/" 2>/dev/null || true
cat > "$WORK/conquer/INFO.txt" <<INFO
Sauvegarde du serveur Conquer du $(date '+%d/%m/%Y %H:%M').
Version du code : $(cat "$APP/web/public/version.json" 2>/dev/null || echo inconnue)
Restauration : installer le serveur (deploy/install.sh), puis  bash deploy/restore.sh <cette archive>
INFO

tar -C "$WORK" -czf "$OUT" conquer
chmod 600 "$OUT"
rm -rf "$WORK"
echo "==> Archive : $OUT ($(du -h "$OUT" | cut -f1))"

if [ "${1:-}" = "--lien" ]; then
  DIR="dl-$(openssl rand -hex 16)"
  PUB="$APP/web/public"
  mkdir -p "$PUB/$DIR" && cp "$OUT" "$PUB/$DIR/" && chown -R conquer:conquer "$PUB/$DIR"
  systemd-run --quiet --on-active=30min /bin/rm -rf "$PUB/$DIR" \
    || echo "  (effacement automatique impossible : supprime $PUB/$DIR à la main)"
  HOST="$(awk 'NR==1 {print $1}' /etc/caddy/Caddyfile)"
  echo "==> Lien valable 30 minutes : https://$HOST/$DIR/$(basename "$OUT")"
fi
