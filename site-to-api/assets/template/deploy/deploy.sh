#!/usr/bin/env bash
# Build and ship to the server: deploy/deploy.sh root@SERVER   (extra ssh options via SSH_OPTS)
set -euo pipefail
host=${1:?usage: deploy/deploy.sh root@SERVER}
cd "$(dirname "$0")/.."
pnpm --silent build
stage=$(mktemp -d); trap 'rm -rf "$stage"' EXIT
cp -R dist package.json pnpm-lock.yaml "$stage/"
# package.json and the lockfile only: the server never needs the source or .env
(cd "$stage" && pnpm install --prod --frozen-lockfile --node-linker=hoisted --silent)
COPYFILE_DISABLE=1 tar --no-xattrs -czf - -C "$stage" . | ssh ${SSH_OPTS:-} "$host" '
  set -e; app=/opt/__APP__; rm -rf $app.new; mkdir $app.new
  tar -xzf - -C $app.new --no-same-owner; chown -R root:root $app.new; chmod -R a+rX,go-w $app.new
  rm -rf $app.old; [ ! -e $app ] || mv $app $app.old; mv $app.new $app; systemctl restart __APP__
  port=$(sed -n "s/^PORT=//p" /etc/__APP__.env)
  for _ in $(seq 20); do curl -sf -m 2 http://127.0.0.1:${port:-3000}/health >/dev/null && { echo "deployed, healthy"; exit 0; }; sleep 0.5; done
  echo "new version is not healthy, going back to the old one if there is one"; [ -e $app.old ] && { rm -rf $app; mv $app.old $app; systemctl restart __APP__; }; journalctl -u __APP__ -n 15 --no-pager -o cat; exit 1'
