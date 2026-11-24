#!/usr/bin/env bash
# Runs ON the production VM. Copied there by .github/workflows/cd.yml.
# Usage: TAG=sha-abc1234 IMAGE_REPO=owner/repo ./deploy.sh
# Requires: docker, doppler CLI with a service token configured (DOPPLER_TOKEN env
# or `doppler configure set token`) scoped to the `prod` config of the `ocopify` project.
set -euo pipefail

cd "$(dirname "$0")"

: "${TAG:?TAG is required}"
: "${IMAGE_REPO:?IMAGE_REPO is required}"
export TAG IMAGE_REPO
export IMAGE_REGISTRY="${IMAGE_REGISTRY:-ghcr.io}"

# Tagged images from past deploys pile up (api is ~330 MB each) and the disk
# is shared with the postgres volume. `docker image prune` alone only removes dangling
# layers, so old tags are deleted explicitly. KEEP_IMAGES must stay >= 2: the
# rollback path below needs the previously deployed tag to still be local.
KEEP_IMAGES="${KEEP_IMAGES:-3}"

SERVICES=(api ai-worker)

prune_old_images() {
  local service
  for service in "${SERVICES[@]}"; do
    prune_service_images "$IMAGE_REGISTRY/$IMAGE_REPO/$service"
  done
  docker image prune -f >/dev/null
  docker builder prune -f >/dev/null 2>&1 || true
}

prune_service_images() {
  local repo_ref="$1"
  docker images --format '{{.Tag}} {{.CreatedAt}}' "$repo_ref" \
    | sort -rk2 \
    | awk -v keep="$KEEP_IMAGES" 'NR > keep {print $1}' \
    | while read -r old; do
        [ "$old" = "$TAG" ] && continue
        [ "$old" = "latest" ] && continue
        echo "    removing old image $repo_ref:$old"
        docker rmi "$repo_ref:$old" >/dev/null 2>&1 || true
      done
}

COMPOSE=(docker compose -f docker-compose.prod.yml --env-file .env.production)
STATE_FILE=".last-deployed-tag"
PREVIOUS_TAG="$(cat "$STATE_FILE" 2>/dev/null || true)"

# Secrets: pulled from Doppler into a root-only file, never stored in git.
umask 077
{
  # TUNNEL_* stays out of the api container; cloudflared reads .env.tunnel instead.
  # `$` -> `$$`: compose interpolates env files, so a literal `$` in a password would be blanked.
  doppler secrets download --no-file --format docker | grep -v '^TUNNEL_' | sed 's/\$/$$/g'
  printf 'IMAGE_REGISTRY=%s\nIMAGE_REPO=%s\nTAG=%s\n' "$IMAGE_REGISTRY" "$IMAGE_REPO" "$TAG"
} > .env.production.new
mv .env.production.new .env.production

# Tunnel credentials JSON is stored base64-encoded in Doppler (TUNNEL_CREDENTIALS_B64).
printf "TUNNEL_CRED_CONTENTS='%s'\n" "$(doppler secrets get TUNNEL_CREDENTIALS_B64 --plain | base64 -d | tr -d '\n')" > .env.tunnel.new
mv .env.tunnel.new .env.tunnel

echo "==> Pulling $IMAGE_REGISTRY/$IMAGE_REPO/{api,ai-worker}:$TAG"
"${COMPOSE[@]}" pull "${SERVICES[@]}" postgres redis alloy

# Migrations run with --no-deps, so the database must already be up and healthy.
# On the first run this also creates the roles (postgres/initdb/10-roles.sh).
echo "==> Starting postgres + redis"
"${COMPOSE[@]}" up -d --wait --wait-timeout 120 postgres redis

# Alloy's postgres exporter logs in as ocopify_monitor: pg_monitor only, no
# access to application tables (DR-0059). Idempotent, so it also covers a
# volume created before this role existed. The password goes through stdin,
# never the command line.
echo "==> Ensuring the monitoring role"
MONITOR_DB_PASSWORD="$(doppler secrets get MONITOR_DB_PASSWORD --plain)"
# Generated with `openssl rand -hex 24`; anything else could break out of the
# SQL string literal below.
if ! [[ "$MONITOR_DB_PASSWORD" =~ ^[A-Za-z0-9]{24,}$ ]]; then
  echo "!! MONITOR_DB_PASSWORD must be >= 24 letters or digits (openssl rand -hex 24)" >&2
  exit 1
fi
# shellcheck disable=SC2016 # $POSTGRES_DB expands inside the container.
{
  printf "\\set monitor_pw '%s'\n" "$MONITOR_DB_PASSWORD"
  cat <<'EOSQL'
SELECT 'CREATE ROLE ocopify_monitor'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ocopify_monitor') \gexec
ALTER ROLE ocopify_monitor WITH LOGIN NOBYPASSRLS CONNECTION LIMIT 3 PASSWORD :'monitor_pw';
GRANT pg_monitor TO ocopify_monitor;
EOSQL
} | "${COMPOSE[@]}" exec -T postgres sh -c 'psql -q -v ON_ERROR_STOP=1 -U postgres -d "$POSTGRES_DB"'
unset MONITOR_DB_PASSWORD

echo "==> Running migrations"
"${COMPOSE[@]}" run --rm --no-deps api node dist/core/database/migrate.js

echo "==> Starting the stack"
"${COMPOSE[@]}" up -d --no-build --remove-orphans

container_health() {
  docker inspect --format '{{.State.Health.Status}}' "$1" 2>/dev/null || echo starting
}

echo "==> Waiting for api + ai-worker health"
for _ in $(seq 1 30); do
  if [ "$(container_health ocopify-api)" = "healthy" ] \
    && [ "$(container_health ocopify-ai-worker)" = "healthy" ]; then
    echo "$TAG" > "$STATE_FILE"
    prune_old_images
    echo "==> Deploy OK: $TAG"
    exit 0
  fi
  sleep 5
done

echo "!! api or ai-worker not healthy after 150s" >&2
"${COMPOSE[@]}" logs --tail=80 "${SERVICES[@]}" >&2 || true

if [ -n "$PREVIOUS_TAG" ] && [ "$PREVIOUS_TAG" != "$TAG" ]; then
  echo "==> Rolling back to $PREVIOUS_TAG (DB migrations are NOT reverted)" >&2
  sed -i "s/^TAG=.*/TAG=$PREVIOUS_TAG/" .env.production
  TAG="$PREVIOUS_TAG" "${COMPOSE[@]}" up -d --no-build --remove-orphans
fi
exit 1
