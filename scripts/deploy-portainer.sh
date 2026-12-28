#!/usr/bin/env bash
#
# Publica o estadodalei.pt no NAS através da API do Portainer, como a stack
# "estadodalei" (MongoDB 4.4 + aplicação). Usa docker-compose.nas.yml
#
# Uso:
#   pnpm run deploy                 (ou: scripts/deploy-portainer.sh)
#   CHECK_ONLY=1 pnpm run deploy    só verifica token e portas; não muda nada
#
# O token do Portainer vem de $PORTAINER_TOKEN ou de ~/.portainer-token.
# Os segredos vêm de .env.production (fora do git):
#   HEARTBEAT_URL, ADMIN_TOKEN, POSTHOG_KEY, POSTHOG_HOST
#
# Cada definição abaixo pode ser substituída por uma variável de ambiente com o mesmo nome.

set -euo pipefail

# ── Definições do site ─────────────────────────────────────────────
STACK="${STACK:-estadodalei}"
IMAGE="${IMAGE:-estadodalei:latest}"
MONGO_IMAGE="${MONGO_IMAGE:-mongo:4.4}"
PORTAINER_URL="${PORTAINER_URL:-https://10.8.0.1:42791}"
HOST_PORT="${HOST_PORT:-20003}"
MONGO_PORT="${MONGO_PORT:-20100}"
# ───────────────────────────────────────────────────────────────────────────

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
if [[ -f .env.production ]]; then
  set -a; source .env.production; set +a
fi

if [[ -z "${PORTAINER_TOKEN:-}" && -r "$HOME/.portainer-token" ]]; then
  PORTAINER_TOKEN="$(<"$HOME/.portainer-token")"
fi
: "${PORTAINER_TOKEN:?Define PORTAINER_TOKEN ou guarda-o em ~/.portainer-token (Portainer → My account → Access tokens)}"
command -v jq >/dev/null || { echo "Falta o jq (brew install jq)" >&2; exit 1; }

if [[ "$MONGO_IMAGE" != mongo:4.4 && "$MONGO_IMAGE" != mongo:4.4.* ]]; then
  echo "No NAS o MongoDB tem de ser 4.4 (CPU sem AVX). Recusado: ${MONGO_IMAGE}" >&2
  exit 1
fi

valid_port() { [[ "$1" =~ ^[0-9]+$ ]] && (( $1 >= 1 && $1 <= 65535 )); }
if ! valid_port "$HOST_PORT" || ! valid_port "$MONGO_PORT"; then
  echo "HOST_PORT e MONGO_PORT têm de ser portas entre 1 e 65535" >&2
  exit 1
fi

COMPOSE_FILE="$ROOT/docker-compose.nas.yml"
[[ -f "$COMPOSE_FILE" ]] || { echo "Falta ${COMPOSE_FILE}" >&2; exit 1; }
grep -q "image: ${IMAGE}$" "$COMPOSE_FILE" || { echo "O serviço app do docker-compose.nas.yml não usa a imagem ${IMAGE}" >&2; exit 1; }
grep -q 'mongo:4.4' "$COMPOSE_FILE" || { echo "O docker-compose.nas.yml tem de usar mongo:4.4" >&2; exit 1; }
if grep -E '^[[:space:]]*image:' "$COMPOSE_FILE" | grep -Eq 'mongo:([5-9]|[1-9][0-9])'; then
  echo "O docker-compose.nas.yml não pode levar MongoDB 5 ou mais recente" >&2
  exit 1
fi

api() {
  curl -sSk -H "X-API-Key: ${PORTAINER_TOKEN}" "$@"
}

if [[ -z "${PORTAINER_ENDPOINT_ID:-}" ]]; then
  PORTAINER_ENDPOINT_ID="$(api "${PORTAINER_URL}/api/endpoints" | jq -r 'first(.[] | select(.Type == 1 or .Type == 2) | .Id)')"
  [[ -n "$PORTAINER_ENDPOINT_ID" && "$PORTAINER_ENDPOINT_ID" != "null" ]] || { echo "Nenhum ambiente Docker encontrado no Portainer" >&2; exit 1; }
fi
DOCKER="${PORTAINER_URL}/api/endpoints/${PORTAINER_ENDPOINT_ID}/docker"

port_owner() {
  api "${DOCKER}/containers/json?all=1" | jq -r --argjson port "$1" --arg stack "$STACK" \
    'first(.[] | select(.Labels["com.docker.compose.project"] != $stack) | select(any(.Ports[]?; .PublicPort == $port)) | .Names[0]) // empty'
}
MONGO_OWNER="$(port_owner "$MONGO_PORT")"
if [[ -n "$MONGO_OWNER" ]]; then
  echo "A porta do MongoDB já é usada pelo contentor ${MONGO_OWNER#/}. Define outra com MONGO_PORT." >&2
  exit 1
fi
PORT_OWNER="$(port_owner "$HOST_PORT")"
if [[ -n "$PORT_OWNER" ]]; then
  echo "A porta do site já é usada pelo contentor ${PORT_OWNER#/}. Define outra com HOST_PORT." >&2
  exit 1
fi

STACK_ID="$(api "${PORTAINER_URL}/api/stacks" | jq -r --arg name "$STACK" --argjson ep "$PORTAINER_ENDPOINT_ID" \
  'first(.[] | select(.Name == $name and .EndpointId == $ep) | .Id) // empty')"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "→ A empacotar o código"
TAR_NO_META=(--no-xattrs)
tar --version 2>/dev/null | grep -q bsdtar && TAR_NO_META+=(--no-mac-metadata --no-acls --no-fflags)
COPYFILE_DISABLE=1 tar -C "$ROOT" -czf "$TMP/context.tar.gz" "${TAR_NO_META[@]}" \
  --exclude=node_modules --exclude=dist --exclude=.astro --exclude=.archive --exclude=.data \
  --exclude=.git --exclude=apps/video --exclude=logs \
  --exclude=.env --exclude='.env.*' --exclude='*.log' --exclude=.DS_Store --exclude=.claude \
  .
echo "  contexto de $(du -h "$TMP/context.tar.gz" | cut -f1)"

if [[ "${CHECK_ONLY:-}" == "1" ]]; then
  echo "✓ Verificação OK: Portainer acessível (ambiente ${PORTAINER_ENDPOINT_ID}) e as portas estão livres."
  echo "  Stack ${STACK}: $([[ -n "$STACK_ID" ]] && echo "existe (id ${STACK_ID}), vai ser atualizada" || echo 'ainda não existe, vai ser criada')"
  echo "  Compose: docker-compose.nas.yml (MongoDB ${MONGO_IMAGE})"
  echo "  HEARTBEAT_URL $([[ -n "${HEARTBEAT_URL:-}" ]] && echo definido || echo 'não definido (sem alertas por email)')"
  echo "  POSTHOG_KEY $([[ -n "${POSTHOG_KEY:-}" ]] && echo "definido (${POSTHOG_HOST:-https://eu.i.posthog.com})" || echo 'não definido (sem estatísticas de visitas)')"
  exit 0
fi

echo "→ A construir a imagem ${IMAGE} (na primeira vez demora vários minutos)"
BUILD_LOG="$TMP/build.log"
api -N -X POST -H "Content-Type: application/x-tar" \
  --data-binary @"$TMP/context.tar.gz" \
  "${DOCKER}/build?t=${IMAGE}&pull=1&rm=1&forcerm=1" > "$BUILD_LOG" &
BUILD_PID=$!
while kill -0 "$BUILD_PID" 2>/dev/null; do
  sleep 10
  STEP="$(grep -o '"stream":"Step [0-9]*/[0-9]*' "$BUILD_LOG" | tail -1 | sed 's/.*Step //' || true)"
  if [[ -n "$STEP" ]]; then printf '\r  passo %s ' "$STEP"; fi
done
wait "$BUILD_PID"
echo
if grep -q '"errorDetail"' "$BUILD_LOG" || ! grep -q "Successfully tagged ${IMAGE}" "$BUILD_LOG"; then
  echo "A construção falhou. Últimas linhas:" >&2
  jq -rj '.stream // .error // empty' "$BUILD_LOG" 2>/dev/null | tail -30 >&2 || tail -c 3000 "$BUILD_LOG" >&2
  exit 1
fi
IMAGE_ID="$(api "${DOCKER}/images/${IMAGE}/json" | jq -r '.Id')"

STACK_ENV="$(jq -n \
  --arg mongo "$MONGO_IMAGE" --arg mongoport "$MONGO_PORT" --arg port "$HOST_PORT" \
  --arg heartbeat "${HEARTBEAT_URL:-}" --arg admin "${ADMIN_TOKEN:-}" \
  --arg phkey "${POSTHOG_KEY:-}" --arg phhost "${POSTHOG_HOST:-https://eu.i.posthog.com}" '[
  {name: "MONGO_IMAGE", value: $mongo},
  {name: "MONGO_PORT", value: $mongoport},
  {name: "SITE_PORT", value: $port},
  {name: "SITE_BIND", value: "0.0.0.0"},
  {name: "HEARTBEAT_URL", value: $heartbeat},
  {name: "ADMIN_TOKEN", value: $admin},
  {name: "POSTHOG_KEY", value: $phkey},
  {name: "POSTHOG_HOST", value: $phhost}
]')"

stack_request() {
  local res
  res="$(api -X "$1" -H "Content-Type: application/json" "$2" -d @-)"
  if ! jq -e '.Id' >/dev/null 2>&1 <<<"$res"; then
    echo "O Portainer recusou a stack: $(jq -r '.details // .message // .' <<<"$res" 2>/dev/null || echo "$res")" >&2
    exit 1
  fi
  jq -r '.Id' <<<"$res"
}

deploy_stack() {
  if [[ -z "$STACK_ID" ]]; then
    echo "→ A criar a stack ${STACK}"
    STACK_ID="$(jq -n --arg name "$STACK" --rawfile file "$COMPOSE_FILE" --argjson env "$STACK_ENV" \
      '{name: $name, stackFileContent: $file, env: $env}' |
      stack_request POST "${PORTAINER_URL}/api/stacks/create/standalone/string?endpointId=${PORTAINER_ENDPOINT_ID}")"
  else
    echo "→ A atualizar a stack ${STACK} (id ${STACK_ID})"
    jq -n --rawfile file "$COMPOSE_FILE" --argjson env "$STACK_ENV" \
      '{stackFileContent: $file, env: $env, prune: true, pullImage: false}' |
      stack_request PUT "${PORTAINER_URL}/api/stacks/${STACK_ID}?endpointId=${PORTAINER_ENDPOINT_ID}" >/dev/null
  fi
  wait_stack
}

wait_stack() {
  local deadline=$((SECONDS + 600)) st=""
  while (( SECONDS < deadline )); do
    st="$(api "${PORTAINER_URL}/api/stacks/${STACK_ID}" | jq -r '.Status // empty' || true)"
    [[ -n "$st" && "$st" != "3" ]] && break
    sleep 3
  done
  [[ "$st" == "1" ]] || { echo "O Portainer não acabou de aplicar a stack (estado '${st}'). Ver a stack ${STACK} no Portainer." >&2; exit 1; }
}

app_container() {
  local filters
  filters="$(jq -rn --arg p "$STACK" '{label: ["com.docker.compose.project=\($p)", "com.docker.compose.service=app"]} | @uri')"
  api "${DOCKER}/containers/json?all=1&filters=${filters}" | jq -r 'first(.[].Id) // empty'
}

deploy_stack
APP="$(app_container)"
if [[ -n "$APP" && "$(api "${DOCKER}/containers/${APP}/json" | jq -r '.Image')" != "$IMAGE_ID" ]]; then
  echo "→ A aplicação ainda usa a imagem anterior; a recriá-la"
  api -X DELETE "${DOCKER}/containers/${APP}?force=true" -o /dev/null
  deploy_stack
  APP="$(app_container)"
fi
[[ -n "$APP" ]] || { echo "A stack foi aplicada mas o contentor da aplicação não aparece. Ver a stack ${STACK} no Portainer." >&2; exit 1; }

echo "→ A remover imagens antigas sem etiqueta"
api -X POST "${DOCKER}/images/prune?filters=%7B%22dangling%22%3A%5B%22true%22%5D%7D" -o /dev/null || true

echo "→ À espera do site"
deadline=$((SECONDS + 240)); status=""
while (( SECONDS < deadline )); do
  APP="$(app_container || true)"
  status=""
  [[ -n "$APP" ]] && status="$(api "${DOCKER}/containers/${APP}/json" | jq -r '.State.Health.Status // .State.Status' || true)"
  [[ "$status" == "healthy" ]] && break
  sleep 5
done
if [[ "$status" == "healthy" ]]; then
  echo "✓ Publicado. A stack ${STACK} está a servir."
  echo "  Se a base de dados estava vazia, a primeira sincronização com a AR já começou (alguns minutos)."
else
  echo "A aplicação arrancou mas está '${status}' ao fim de 4 min. Ver os registos no Portainer: stack ${STACK} → app → Logs." >&2
  exit 1
fi
