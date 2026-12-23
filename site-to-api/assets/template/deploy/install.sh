#!/usr/bin/env bash
# First install on a server, then deploys: deploy/install.sh root@SERVER   (extra ssh options via SSH_OPTS)
# Needs Node 22.12+ on the server and a filled-in .env here. Never replaces settings already on the server.
set -euo pipefail
host=${1:?usage: deploy/install.sh root@SERVER}
cd "$(dirname "$0")/.."
stage=$(mktemp -d); trap 'rm -rf "$stage"' EXIT
grep -v '^DATA_DIR=' .env > "$stage/env"; echo 'DATA_DIR=/var/lib/__APP__' >> "$stage/env"
cp deploy/service deploy/login "$stage/"
COPYFILE_DISABLE=1 tar --no-xattrs -czf - -C "$stage" . | ssh ${SSH_OPTS:-} "$host" '
  set -e; umask 077
  node -e "const [a,b]=process.versions.node.split(\".\").map(Number); process.exit(a>22||(a===22&&b>=12)?0:1)" || { echo "Install Node 22.12 or newer first"; exit 1; }
  up=$(mktemp -d); trap "rm -rf $up" EXIT; tar -xzf - -C $up --no-same-owner
  id __APP__ >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin __APP__
  if [ -e /etc/__APP__.env ]; then echo "keeping the settings already in /etc/__APP__.env"; else install -m 600 $up/env /etc/__APP__.env; fi
  install -m 644 $up/service /etc/systemd/system/__APP__.service
  install -m 700 $up/login /usr/local/bin/__APP__-login
  systemctl daemon-reload; systemctl enable __APP__ 2>/dev/null'
exec deploy/deploy.sh "$host"
