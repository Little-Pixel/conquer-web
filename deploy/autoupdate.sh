#!/usr/bin/env bash
# Lancé toutes les 5 minutes par conquer-autoupdate.timer : si GitHub a du nouveau code, on met à jour.
set -euo pipefail
export HOME="${HOME:-/root}"   # absent sous systemd : dotnet/NuGet en a besoin
SRC=/opt/conquer-repo
[ -d "$SRC/.git" ] || exit 0
git -C "$SRC" fetch -q origin main
# Rien de neuf ET la dernière mise à jour est allée au bout : rien à faire (sinon on réessaie).
[ "$(cat /opt/conquer/.deployed 2>/dev/null)" = "$(git -C "$SRC" rev-parse origin/main)" ] && exit 0
exec /usr/local/bin/conquer-update   # le verrou est pris par conquer-update lui-même
