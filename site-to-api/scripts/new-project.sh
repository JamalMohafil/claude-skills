#!/usr/bin/env bash
# Start a new project from the template: new-project.sh <folder> <app-name> <site-url> [port]
set -euo pipefail
target=${1:?usage: new-project.sh <folder> <app-name> <site-url> [port]}; app=${2:?app name}; site=${3:?site url}; port=${4:-3000}
[[ $app =~ ^[a-z][a-z0-9-]{1,30}$ ]] || { echo "app name: lowercase letters, digits and dashes, up to 31 (it becomes a Linux user)"; exit 1; }
[[ $site =~ ^https?://[A-Za-z0-9.:-]+/?$ ]] || { echo "site url: only the address, like https://www.example.com"; exit 1; }
[ ! -e "$target" ] || [ -z "$(ls -A "$target")" ] || { echo "$target is not empty"; exit 1; }
[[ $port =~ ^[0-9]{4,5}$ ]] || { echo "port: a number like 3000"; exit 1; }
here=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "$target"; cp -R "$here/assets/template/." "$target/"; cd "$target"
mv gitignore .gitignore; mv env.example .env.example
chmod +x deploy/deploy.sh deploy/install.sh deploy/login
grep -rlE '__APP__|__SITE_URL__|__PORT__' . | while IFS= read -r file; do
  sed "s|__APP__|$app|g; s|__SITE_URL__|${site%/}|g; s|__PORT__|$port|g" "$file" > "$file.new"; cat "$file.new" > "$file"; rm "$file.new"
done
(umask 077; sed "s|^API_KEY=.*|API_KEY=$(openssl rand -hex 32)|" .env.example > .env)
pnpm install --silent
pnpm --silent typecheck
echo "Ready: $target"
echo "Next: fill in SITE_USER, SITE_PASSWORD and SITE_TOTP_SECRET in .env, then src/site/adapter.ts"
