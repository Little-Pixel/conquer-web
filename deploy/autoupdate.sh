#!/usr/bin/env bash
# Lancé toutes les 5 minutes par conquer-autoupdate.timer : si GitHub a du nouveau code, on met à jour.
set -euo pipefail
SRC=/opt/conquer-repo
[ -d "$SRC/.git" ] || exit 0
git -C "$SRC" fetch -q origin main
[ "$(git -C "$SRC" rev-parse HEAD)" = "$(git -C "$SRC" rev-parse origin/main)" ] && exit 0
exec flock -n /run/conquer-update.lock /usr/local/bin/conquer-update
