#!/usr/bin/env bash
# Met le serveur Conquer en sommeil pour libérer le VPS (à faire APRÈS avoir récupéré une sauvegarde) :
# services arrêtés et désactivés, mises à jour automatiques coupées. Rien n'est effacé.
# Usage (en root) :  bash /opt/conquer/deploy/stop.sh          → arrêt
#                    bash /opt/conquer/deploy/stop.sh --suppr  → arrêt + suppression de /opt/conquer et des bases
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Lance ce script en root (sudo -i)."; exit 1; }
systemctl disable --now conquer-autoupdate.timer conquer-bridge conquer-game conquer-account 2>/dev/null || true
echo "Serveur Conquer arrêté (relance : systemctl enable --now conquer-account conquer-game conquer-bridge conquer-autoupdate.timer)."
if [ "${1:-}" = "--suppr" ]; then
  read -rp "Effacer définitivement /opt/conquer et les bases account_zf / zf ? Tape EFFACER : " OK
  [ "$OK" = "EFFACER" ] || exit 0
  mariadb -e "DROP DATABASE IF EXISTS account_zf; DROP DATABASE IF EXISTS zf; DROP USER IF EXISTS 'conquer'@'localhost';"
  rm -rf /opt/conquer /etc/systemd/system/conquer-*.service /etc/systemd/system/conquer-autoupdate.* /usr/local/bin/conquer-update /usr/local/bin/conquer-autoupdate
  systemctl daemon-reload
  echo "Fichiers et bases du serveur Conquer effacés. Caddy (/etc/caddy/Caddyfile) sert encore l'ancienne adresse : à adapter pour ton nouvel usage."
fi
