#!/usr/bin/env bash
# Mise à jour du serveur Conquer depuis GitHub :  sudo conquer-update
# Récupère le dernier code, recompile le serveur avec nos modifications, redémarre tout.
# Ne touche ni à la base de données (personnages, objets) ni à /opt/conquer/rates.conf.
set -euo pipefail
[ "$(id -u)" = 0 ] || exec sudo "$0" "$@"
# Une seule mise à jour à la fois (manuelle ou automatique toutes les 5 minutes) : deux compilations en même temps
# se marchent dessus (« file is being used by another process »).
# Le verrou est tenu par flock lui-même (-o) : les processus laissés par dotnet (serveurs de compilation) ne le gardent pas.
if [ -z "${CONQUER_LOCKED:-}" ]; then
  rc=0; CONQUER_LOCKED=1 flock -n -o -E 75 /run/conquer-update.lock bash "$0" "$@" || rc=$?
  [ "$rc" = 75 ] && echo "Une mise à jour est déjà en cours : attends quelques minutes puis regarde /var/log/conquer-update.log."
  exit $(( rc == 75 ? 0 : rc ))
fi
export DOTNET_CLI_TELEMETRY_OPTOUT=1 MSBUILDDISABLENODEREUSE=1 DOTNET_CLI_USE_MSBUILD_SERVER=0
# Lancé par le minuteur systemd, HOME n'est pas défini : NuGet (dotnet publish) refuse alors de compiler.
export HOME="${HOME:-/root}" DOTNET_CLI_HOME="${DOTNET_CLI_HOME:-/root}"

APP=/opt/conquer
SRC=/opt/conquer-repo
REPO_URL=https://github.com/Little-Pixel/conquer-web
LOG=/var/log/conquer-update.log
exec > >(tee -a "$LOG") 2>&1
STEP="" WARN=""
say() { printf '\n\033[1;33m==> %s\033[0m\n' "$*"; STEP="$*"; }
warn() { printf '    ATTENTION : %s\n' "$*"; WARN="${WARN:+$WARN ; }$*"; }
# État de la dernière mise à jour, lisible depuis le panneau Admin (/update.json).
status() {
  printf '{"state":"%s","detail":"%s","commit":"%s","warnings":"%s","at":"%s"}\n' "$1" "${2//\"/\'}" \
    "$(git -C "$SRC" rev-parse --short HEAD 2>/dev/null)" "${WARN//\"/\'}" "$(date '+%d/%m %H:%M')" > "$APP/web/public/update.json" 2>/dev/null || true
}
trap 'status echec "étape : $STEP (ligne $LINENO)"' ERR

say "Récupération des dernières modifications"
if [ -d "$SRC/.git" ]; then git -C "$SRC" pull -q --ff-only; else git clone -q "$REPO_URL" "$SRC"; fi
git -C "$SRC" log -1 --format='    version : %h — %s'

status encours "copie des fichiers"
say "Copie du client web, de la passerelle et des outils"
cp -r "$SRC/tools" "$SRC/deploy" "$APP/"
cp -r "$SRC/bridge/." "$APP/bridge/"
cp -r "$SRC/web/public/." "$APP/web/public/"
install -m 755 "$SRC/deploy/update.sh" /usr/local/bin/conquer-update
git -C "$SRC" log -1 --date=format:'%d/%m/%Y %H:%M' --format='{"commit":"%h","date":"%cd"}' > "$APP/web/public/version.json"
install -m 755 "$SRC/deploy/autoupdate.sh" /usr/local/bin/conquer-autoupdate
cat > /etc/systemd/system/conquer-autoupdate.service <<UNIT
[Unit]
Description=Mise à jour automatique Conquer depuis GitHub
[Service]
Type=oneshot
ExecStart=/usr/local/bin/conquer-autoupdate
UNIT
cat > /etc/systemd/system/conquer-autoupdate.timer <<UNIT
[Unit]
Description=Vérifie GitHub toutes les 5 minutes
[Timer]
OnBootSec=2min
OnUnitActiveSec=5min
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable -q --now conquer-autoupdate.timer
[ -f "$APP/rates.conf" ] || install -m 644 "$SRC/deploy/server/rates.conf" "$APP/rates.conf"
# Nouveaux taux ajoutés depuis l'installation : on complète le fichier (les valeurs déjà réglées ne bougent pas).
grep -E '^[A-Z_]+ *=' "$SRC/deploy/server/rates.conf" | while IFS= read -r line; do
  key="${line%%[ =]*}"
  grep -qE "^$key *=" "$APP/rates.conf" || echo "$line" >> "$APP/rates.conf"
done
(cd "$APP/bridge" && npm i --silent >/dev/null)
# Client 5611 (classes Moine et Pirate : modèles, animations, effets, objets, compétences), monté en « _overlay »
# du client 5187. Téléchargé une seule fois depuis archive.org (~550 Mo, ~2 Go une fois extrait).
CLIENT="$APP/build/client/App_Executables"
OVER="$APP/build/client5611"
overlay() {
  [ -f "$OVER/.ok" ] && return 0
  # Échec récent (disque plein, archive.org indisponible…) : on ne retente qu'une fois par jour.
  [ -n "$(find "$OVER.failed" -mmin -1440 2>/dev/null)" ] && return 2
  say "Client 5611 pour les classes Moine et Pirate (une seule fois, quelques minutes)"
  # (dans un « if », set -e ne s'applique pas : chaque étape s'arrête explicitement en cas d'échec)
  command -v innoextract >/dev/null || apt-get install -y -q innoextract >/dev/null || return 1
  rm -rf "$OVER"; mkdir -p "$OVER" || return 1
  curl -fsSL --retry 3 -o "$OVER/setup.exe" https://archive.org/download/conquer-online-v5611/Conquer_v5611.exe || return 1
  echo "42b3871a05aac2f352fff74ef732427a  $OVER/setup.exe" | md5sum -c --quiet || return 1
  innoextract -s -d "$OVER/out" "$OVER/setup.exe" >/dev/null || return 1
  rm -f "$OVER/setup.exe"; touch "$OVER/.ok"
}
rc=0; overlay || rc=$?
if [ "$rc" = 0 ]; then
  ln -sfn "$OVER/out/app" "$CLIENT/_overlay"
  python3 "$APP/tools/export_classes.py" "$CLIENT" | mariadb zf || warn "classes Moine/Pirate : base non mise à jour"
  [ -f "$APP/web/public/sound/gunfirebombardmenthit.wav" ] || python3 "$APP/tools/export_sound.py" "$CLIENT" "$APP/web/public" >/dev/null || warn "sons du client 5611 non copiés"
else
  warn "client 5611 indisponible : pas de Moine ni de Pirate"
  [ "$rc" = 2 ] || { rm -rf "$OVER"; touch "$OVER.failed"; }
fi
python3 "$APP/tools/export_ui.py" "$APP/build/client/App_Executables" "$APP/web/public" || warn "export_ui a échoué (voir /var/log/conquer-update.log)"
# Écran de création de personnage d'origine (images du Flash characterInAndOut.swf du client récent).
[ -f "$APP/web/public/ui/create/create.json" ] || python3 "$APP/tools/export_create.py" "$APP/build/client/App_Executables" "$APP/web/public" || warn "export_create a échoué"
python3 "$APP/tools/export_db.py" "$APP/web/public" -uroot || warn "export_db a échoué (voir /var/log/conquer-update.log)"
python3 "$APP/tools/export_c3.py" "$APP/build/client/App_Executables" "$APP/web/public" effects || warn "effets a échoué (voir /var/log/conquer-update.log)"
python3 "$APP/tools/export_c3.py" "$APP/build/client/App_Executables" "$APP/web/public" catalogs || warn "catalogues a échoué (voir /var/log/conquer-update.log)"
# Icônes Moine/Pirate/Ninja à refaire (v3 : entrées préfixées par la couleur dans ItemMinIcon.Ani).
ICON_V=3
if [ "$(cat "$APP/web/public/icon/.version" 2>/dev/null)" != "$ICON_V" ]; then
  mkdir -p "$APP/web/public/icon"
  rm -f "$APP"/web/public/icon/{123,135,136,139,143,144,145,601,610,611,612}???.webp
  echo "$ICON_V" > "$APP/web/public/icon/.version"
fi
# Icônes au sol : lues dans ani/MapItemIcon.Ani (DragonBall, Météore et l'équipement n'en avaient pas).
MAPICON_V=2
if [ "$(cat "$APP/web/public/mapicon/.version" 2>/dev/null)" != "$MAPICON_V" ]; then
  rm -rf "$APP/web/public/mapicon"; mkdir -p "$APP/web/public/mapicon"; echo "$MAPICON_V" > "$APP/web/public/mapicon/.version"
fi
# Modèles d'effets convertis à la demande : on vide le cache quand leur format change (particules…).
EFF_V=5
if [ "$(cat "$APP/web/public/c3/eff/.version" 2>/dev/null)" != "$EFF_V" ]; then
  rm -rf "$APP/web/public/c3/eff"; mkdir -p "$APP/web/public/c3/eff"; echo "$EFF_V" > "$APP/web/public/c3/eff/.version"
fi
say "Recompilation du serveur de jeu (2-3 minutes)"
# Sources Comet remises à neuf avant chaque application des correctifs : patch_server part toujours de l'original
# (un correctif modifié après coup s'était réappliqué sur la copie déjà corrigée → définitions en double, échec).
# (safe.directory : le dossier appartient à l'utilisateur conquer, git refusait d'y travailler en root.)
CGIT=(git -c safe.directory='*' -C "$APP/server-src")
if ! { [ -d "$APP/server-src/.git" ] && "${CGIT[@]}" checkout -q -- . && "${CGIT[@]}" clean -fdq -e bin -e obj; }; then
  warn "sources Comet re-téléchargées"
  rm -rf "$APP/server-src"
  git clone -q --depth 1 https://gitlab.com/felipevendramini/comet.git "$APP/server-src"
fi
python3 "$APP/deploy/patch_server.py" "$APP/server-src"
KEEP="$(mktemp -d)"; cp "$APP"/server/*.config "$KEEP/"
STAGE="$(mktemp -d)"
cd "$APP/server-src"
# Compilation à part : le serveur en marche verrouille ses fichiers (.dll, .pdb), on ne les remplace qu'une fois arrêté.
dotnet publish src/Comet.Account -c Release -o "$STAGE" -nologo -v q -p:UseSharedCompilation=false
dotnet publish src/Comet.Game -c Release -o "$STAGE" -nologo -v q -p:UseSharedCompilation=false
dotnet build-server shutdown >/dev/null 2>&1 || true
systemctl stop conquer-game conquer-account || true
cp -a "$STAGE/." "$APP/server/"
cp "$KEEP"/*.config "$APP/server/"; rm -rf "$KEEP" "$STAGE"
chown -R conquer:conquer "$APP"

say "Corrections de la base de données"
mariadb zf < "$APP/deploy/sql/fixes.sql"
# Les données du client (boutiques, sorts…) doivent refléter ces corrections : nouvel export (l'émeraude ajoutée à la
# boutique CPs n'apparaissait qu'à la mise à jour suivante).
python3 "$APP/tools/export_db.py" "$APP/web/public" -uroot || warn "export_db (après corrections) a échoué"
chown -R conquer:conquer "$APP/web/public/data" 2>/dev/null || true

say "Redémarrage"
ADMINS="$(mariadb -N -e "SELECT GROUP_CONCAT(Username) FROM account_zf.account WHERE AuthorityID>=3" 2>/dev/null || true)"
mkdir -p /etc/systemd/system/conquer-bridge.service.d
printf '[Service]\nEnvironment=ADMIN_USERS=%s RATES_FILE=%s/rates.conf\n' "${ADMINS//NULL/}" "$APP" \
  > /etc/systemd/system/conquer-bridge.service.d/admin.conf
# Horaires des événements (Dis City, tournoi PK, boss…) : le serveur lit l'heure locale → heure de Paris.
for s in conquer-game conquer-bridge; do
  mkdir -p /etc/systemd/system/$s.service.d
  printf '[Service]\nEnvironment=TZ=Europe/Paris\n' > /etc/systemd/system/$s.service.d/tz.conf
done
systemctl daemon-reload
systemctl restart conquer-account
sleep 3
systemctl restart conquer-game conquer-bridge
sleep 5
for s in conquer-account conquer-game conquer-bridge; do
  printf '    %-16s %s\n' "$s" "$(systemctl is-active "$s")"
done
git -C "$SRC" rev-parse HEAD > "$APP/.deployed"
status ok "serveur recompilé et redémarré"
# Cartes : ré-export complet quand le format change (une seule fois, 10 à 30 minutes).
MAPS_V=4
if [ "$(cat "$APP/web/public/maps/.version" 2>/dev/null)" != "$MAPS_V" ]; then
  say "Mise à jour des cartes (une seule fois, 10 à 30 minutes)"
  CLIENT="$APP/build/client/App_Executables"
  MAPS=$(python3 -c "import sys; sys.path.insert(0,'$APP/tools'); from coassets import Client, game_map_catalog; print(' '.join(str(k) for k in sorted(game_map_catalog(Client('$CLIENT')))))")
  for m in $MAPS; do python3 "$APP/tools/export_map.py" "$CLIENT" "$APP/web/public" "$m" >/dev/null 2>&1 || echo "  carte $m ignorée"; done
  echo "$MAPS_V" > "$APP/web/public/maps/.version"
  chown -R conquer:conquer "$APP/web/public/maps"
fi

say "Mise à jour terminée"
