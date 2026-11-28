#!/usr/bin/env bash
# Restore drill (docs/rules/10-infra-devops.md E1): proves the latest R2 backup
# restores. Runs ON the production instance, monthly, by hand.
#
# Usage: ./restore-db.sh [r2-object-key]   (default: newest dump in the bucket)
#
# It restores into a THROWAWAY postgres container and prints table and row
# counts. It never touches the production database. Restoring production for
# real is a manual runbook step: infra/terraform/README.md, "Restore".
set -euo pipefail

IMAGE="$(docker inspect --format '{{.Config.Image}}' "${PG_CONTAINER:-ocopify-postgres}")"
DRILL="ocopify-restore-drill"
WORKDIR="$(mktemp -d)"

cleanup() {
  docker rm -f "$DRILL" >/dev/null 2>&1 || true
  rm -rf "$WORKDIR"
}
trap cleanup EXIT

secret() { doppler secrets get "$1" --plain; }

BUCKET="$(secret R2_BACKUP_BUCKET)"
export RCLONE_CONFIG_R2_TYPE=s3
export RCLONE_CONFIG_R2_PROVIDER=Cloudflare
RCLONE_CONFIG_R2_ACCESS_KEY_ID="$(secret R2_BACKUP_ACCESS_KEY_ID)"
export RCLONE_CONFIG_R2_ACCESS_KEY_ID
RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="$(secret R2_BACKUP_SECRET_ACCESS_KEY)"
export RCLONE_CONFIG_R2_SECRET_ACCESS_KEY
# Separate variables from the media keys so the backup can get its own token,
# scoped to this bucket, without a code change. MVP: same account as media, and
# for now the same token (DR-0060).
R2_BACKUP_ACCOUNT_ID="$(secret R2_BACKUP_ACCOUNT_ID)"
export RCLONE_CONFIG_R2_ENDPOINT="https://${R2_BACKUP_ACCOUNT_ID}.r2.cloudflarestorage.com"
export RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true

key="${1:-}"
if [ -z "$key" ]; then
  # Keys are date-prefixed, so the lexically last one is the newest.
  key="$(rclone lsf --recursive --files-only "r2:$BUCKET" | sort | tail -1)"
fi
[ -n "$key" ] || { echo "!! No backup found in r2:$BUCKET" >&2; exit 1; }

echo "==> Downloading r2:$BUCKET/$key"
rclone copyto "r2:$BUCKET/$key" "$WORKDIR/backup.dump"

echo "==> Starting throwaway postgres ($IMAGE)"
docker run -d --name "$DRILL" \
  -e POSTGRES_PASSWORD="$(openssl rand -hex 16)" \
  -e POSTGRES_DB=drill \
  -v "$WORKDIR:/backup:ro" \
  "$IMAGE" >/dev/null
for _ in $(seq 1 30); do
  docker exec "$DRILL" pg_isready -U postgres -d drill >/dev/null 2>&1 && break
  sleep 2
done

echo "==> Creating the production roles"
# RLS policies name their role (CREATE POLICY ... TO boilerplate_app), which
# --no-acl does not strip, so the roles must exist. NOLOGIN: nothing connects
# as them here. Same names as infra/postgres/initdb/10-roles.sh.
docker exec "$DRILL" psql -U postgres -d drill -v ON_ERROR_STOP=1 -q -c "
  CREATE ROLE boilerplate_owner NOLOGIN;
  CREATE ROLE boilerplate_app NOLOGIN;
  CREATE ROLE boilerplate_readonly NOLOGIN;"

echo "==> Restoring"
# --no-owner/--no-acl: owners and grants are not needed to count rows.
docker exec "$DRILL" pg_restore -U postgres -d drill --no-owner --no-acl --exit-on-error /backup/backup.dump

echo "==> Result"
docker exec "$DRILL" psql -U postgres -d drill -v ON_ERROR_STOP=1 -c 'ANALYZE;' -c "
  SELECT count(*) AS tables FROM pg_stat_user_tables WHERE schemaname = 'public';" -c "
  SELECT relname AS table, n_live_tup AS rows
  FROM pg_stat_user_tables WHERE schemaname = 'public'
  ORDER BY n_live_tup DESC LIMIT 10;"

echo "==> Restore drill OK for $key. Record the date and result in the runbook."
