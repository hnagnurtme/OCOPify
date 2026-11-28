#!/usr/bin/env bash
# Runs ON the production instance, daily, from infra/systemd/ocopify-backup.timer.
# Streams a custom-format pg_dump of the production database to Cloudflare R2.
# Retention (14 days) is an R2 lifecycle rule on the bucket, not this script.
#
# Requires: docker, rclone, doppler CLI configured like deploy.sh, and these
# Doppler secrets: R2_BACKUP_BUCKET, R2_BACKUP_ACCESS_KEY_ID,
# R2_BACKUP_SECRET_ACCESS_KEY, R2_BACKUP_ACCOUNT_ID. Optional: BACKUP_HEALTHCHECK_URL,
# pinged only after a successful upload so a missed backup raises an alert.
#
# docs/rules/10-infra-devops.md E1; RPO 24h accepted for the MVP in DR-0058.
set -euo pipefail

CONTAINER="${PG_CONTAINER:-ocopify-postgres}"
DB_NAME="${POSTGRES_DB:-ocopify}"

secret() { doppler secrets get "$1" --plain; }
optional_secret() { doppler secrets get "$1" --plain 2>/dev/null || true; }

BUCKET="$(secret R2_BACKUP_BUCKET)"
HEALTHCHECK_URL="$(optional_secret BACKUP_HEALTHCHECK_URL)"

# rclone remote "r2" defined entirely through env vars: no config file on disk.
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
# The token is scoped to one bucket and cannot list or create buckets.
export RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
key="$(date -u +%Y/%m/%d)/${DB_NAME}-${stamp}.dump"

echo "==> Dumping $DB_NAME to r2:$BUCKET/$key"
docker exec "$CONTAINER" pg_dump -U postgres -d "$DB_NAME" --format=custom --compress=6 \
  | rclone rcat "r2:$BUCKET/$key"

size="$(rclone size --json "r2:$BUCKET/$key" | sed -n 's/.*"bytes":\([0-9]*\).*/\1/p')"
if [ -z "$size" ] || [ "$size" -lt 1024 ]; then
  echo "!! Uploaded dump is missing or smaller than 1 KiB (${size:-0} bytes)" >&2
  exit 1
fi
echo "==> Backup OK: $key ($size bytes)"

if [ -n "$HEALTHCHECK_URL" ]; then
  curl -fsS --max-time 10 --retry 3 "$HEALTHCHECK_URL" >/dev/null
fi
