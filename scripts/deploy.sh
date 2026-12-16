#!/usr/bin/env bash
#
# Deploy this site to the Cyango production EC2 as its own docker compose stack.
#
# Usage:
#   npm run deploy                  (or pnpm run deploy, or scripts/deploy.sh)
#   scripts/deploy.sh mongo         only the given services (for example the database)
#
# What it does:
#   1. sends the source (git-tracked files plus new, not ignored files) to ~/<REMOTE_DIR> on the server;
#   2. sends .env.production, if it exists, as ~/<REMOTE_DIR>/.env (compose reads it);
#   3. builds the image on the server, so the Mac's CPU architecture does not matter;
#   4. starts the stack with docker-compose.yml + docker-compose.ec2.yml and waits until it is healthy;
#   5. checks the website through the network of Nginx Proxy Manager.
#
# The server comes from the Cyango deploy-targets.env, or from DEPLOY_HOST, DEPLOY_USER and DEPLOY_SSH_KEY.

set -euo pipefail

# ── Site settings (the only part that differs between projects) ──────────────
SITE=estadodalei                  # compose project name; containers are <SITE>-website and <SITE>-mongo
WEBSITE_PORT=4000  # port the website container listens on
REMOTE_DIR=estadodalei  # folder on the server (~/<repo>, like the Cyango services)
# ──────────────────────────────────────────────────────────────────────────────

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

DEPLOY_TARGETS="${DEPLOY_TARGETS:-$HOME/Documents/Development/cyango-context/cyango-platform/infra/infrastructure/EC2Instance/deploy-targets.env}"
if [[ -z "${DEPLOY_HOST:-}" && -r "$DEPLOY_TARGETS" ]]; then
  DEPLOY_HOST="$(sed -n 's/^EC2_PRODUCTION_HOST=//p' "$DEPLOY_TARGETS")"
  DEPLOY_USER="${DEPLOY_USER:-$(sed -n 's/^EC2_PRODUCTION_USER=//p' "$DEPLOY_TARGETS")}"
  DEPLOY_SSH_KEY="${DEPLOY_SSH_KEY:-$(dirname "$DEPLOY_TARGETS")/production-cyango-ssh-key.pem}"
fi
: "${DEPLOY_HOST:?Set DEPLOY_HOST, or DEPLOY_TARGETS to the Cyango deploy-targets.env}"
: "${DEPLOY_USER:=ubuntu}"
: "${DEPLOY_SSH_KEY:?Set DEPLOY_SSH_KEY}"

SSH=(ssh -i "$DEPLOY_SSH_KEY" -o ConnectTimeout=15 "$DEPLOY_USER@$DEPLOY_HOST")
COMPOSE="docker compose -f docker-compose.yml -f docker-compose.ec2.yml"
SERVICES="$*"
MIN_FREE_GB=3

echo "→ Checking the server (${DEPLOY_HOST})"
FREE_GB="$("${SSH[@]}" "df -BG --output=avail / | tail -1 | tr -dc 0-9")"
if (( FREE_GB < MIN_FREE_GB )); then
  echo "Only ${FREE_GB} GB free on the server. Free some space first." >&2
  exit 1
fi

if [[ ! "$REMOTE_DIR" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]]; then
  echo "REMOTE_DIR must be one folder name, not '${REMOTE_DIR}'" >&2
  exit 1
fi

echo "→ Sending the source to ~/${REMOTE_DIR}"
# Never clear a folder that is not a site stack (for example a Cyango service folder).
"${SSH[@]}" "if [ -e ${REMOTE_DIR} ] && [ ! -f ${REMOTE_DIR}/docker-compose.ec2.yml ]; then echo '~/${REMOTE_DIR} exists and is not a site stack' >&2; exit 1; fi"
"${SSH[@]}" "mkdir -p ${REMOTE_DIR} && find ${REMOTE_DIR} -mindepth 1 -maxdepth 1 ! -name .env -exec rm -rf {} +"
git ls-files -z --cached --others --exclude-standard \
  | while IFS= read -r -d '' f; do [[ -e "$f" ]] && printf '%s\0' "$f"; done \
  | COPYFILE_DISABLE=1 tar --null --no-xattrs -T - -czf - \
  | "${SSH[@]}" "tar -xzf - -C ${REMOTE_DIR} 2>/dev/null"
if [[ -f .env.production ]]; then
  "${SSH[@]}" "umask 077 && cat > ${REMOTE_DIR}/.env" < .env.production
fi

echo "→ Building and starting the stack ${SITE}${SERVICES:+ (${SERVICES})}"
"${SSH[@]}" "cd ${REMOTE_DIR} && ${COMPOSE} build --pull ${SERVICES} && ${COMPOSE} up -d --wait --remove-orphans ${SERVICES} && docker image prune -f >/dev/null"

if [[ -z "$SERVICES" || " $SERVICES " == *" website "* ]]; then
  echo "→ Checking ${SITE}-website through Nginx Proxy Manager"
  CODE="$("${SSH[@]}" "docker exec cyango-proxy-manager curl -s -o /dev/null -w '%{http_code}' http://${SITE}-website:${WEBSITE_PORT}/" || true)"
  if [[ "$CODE" != "200" ]]; then
    echo "${SITE}-website answered ${CODE:-nothing}, not 200" >&2
    exit 1
  fi
  echo "  200"
fi
echo "✓ ${SITE} deployed"
