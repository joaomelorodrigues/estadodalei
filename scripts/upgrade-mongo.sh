#!/usr/bin/env bash
#
# Move the local MongoDB data to the version in docker-compose.yml (for example 4.4 -> 9.0).
# A new major version cannot open old data files, so the script:
#   1. dumps the database with the old version;
#   2. keeps a copy of the old volume (<volume>-backup-<date>) and the dump (.archive/);
#   3. starts the new version on an empty volume and restores the dump;
#   4. compares the document counts before and after.
#
# Usage: scripts/upgrade-mongo.sh [old image, default mongo:4.4]
# On the server, use a dump and restore instead (see DEPLOYMENT.md).

set -euo pipefail

OLD_IMAGE="${1:-mongo:4.4}"
PROJECT=estadodalei
DB=estadodalei
VOLUME="${PROJECT}_mongo-data"
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_VOLUME="${VOLUME}-backup-${STAMP}"
TMP_CONTAINER="${PROJECT}-mongo-upgrade"

cd "$(dirname "$0")/.."
mkdir -p .archive
DUMP=".archive/mongo-${STAMP}.archive.gz"

shell() { # run JS in a container with whichever shell its image has (mongo 4.4 has no mongosh)
  docker exec -e JS="$2" "$1" sh -c 'if command -v mongosh >/dev/null; then mongosh --quiet "$0" --eval "$JS"; else mongo --quiet "$0" --eval "$JS"; fi' "$DB"
}
COUNTS='db.getCollectionNames().sort().forEach(function(c){print(c+"="+db.getCollection(c).countDocuments({}))})'

docker volume inspect "$VOLUME" >/dev/null 2>&1 || { echo "No volume $VOLUME: nothing to upgrade."; exit 0; }

USERS="$(docker ps -aq --filter volume="$VOLUME")"
if [[ -n "$USERS" ]]; then
  echo "→ Removing the containers that use $VOLUME (the volume stays)"
  docker rm -f $USERS >/dev/null
fi

echo "→ Dumping with $OLD_IMAGE"
docker run -d --name "$TMP_CONTAINER" -v "$VOLUME":/data/db "$OLD_IMAGE" >/dev/null
trap 'docker rm -f "$TMP_CONTAINER" >/dev/null 2>&1 || true' EXIT
for _ in $(seq 1 30); do shell "$TMP_CONTAINER" 'db.adminCommand({ping:1}).ok' >/dev/null 2>&1 && break; sleep 2; done
BEFORE="$(shell "$TMP_CONTAINER" "$COUNTS")"
docker exec "$TMP_CONTAINER" mongodump --quiet --db "$DB" --gzip --archive > "$DUMP"
docker rm -f "$TMP_CONTAINER" >/dev/null
echo "  $DUMP ($(du -h "$DUMP" | cut -f1))"

echo "→ Copying the old volume to $BACKUP_VOLUME"
docker volume create "$BACKUP_VOLUME" >/dev/null
docker run --rm -v "$VOLUME":/from:ro -v "$BACKUP_VOLUME":/to alpine cp -a /from/. /to/
docker volume rm "$VOLUME" >/dev/null

echo "→ Starting the new version and restoring"
docker compose up -d --wait mongo
docker exec -i "${PROJECT}-mongo" mongorestore --quiet --gzip --archive < "$DUMP"
AFTER="$(shell "${PROJECT}-mongo" "$COUNTS")"

if [[ "$BEFORE" != "$AFTER" ]]; then
  echo "Document counts differ. Before:" >&2; echo "$BEFORE" >&2
  echo "After:" >&2; echo "$AFTER" >&2
  echo "The old data is still in $BACKUP_VOLUME and $DUMP." >&2
  exit 1
fi
echo "$AFTER" | sed 's/^/  /'
echo "✓ Upgraded. Old data kept in $BACKUP_VOLUME and $DUMP. Delete them when you no longer need them."
