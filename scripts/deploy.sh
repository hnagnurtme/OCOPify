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

# The VM has an 8 GB disk and each api image is ~330 MB, so tagged images from
# past deploys fill it up. `docker image prune` alone only removes dangling
# layers, so old tags are deleted explicitly. KEEP_IMAGES must stay >= 2: the
# rollback path below needs the previously deployed tag to still be local.
KEEP_IMAGES="${KEEP_IMAGES:-3}"

prune_old_images() {
  local repo_ref="$IMAGE_REGISTRY/$IMAGE_REPO/api"
  docker images --format '{{.Tag}} {{.CreatedAt}}' "$repo_ref" \
    | sort -rk2 \
    | awk -v keep="$KEEP_IMAGES" 'NR > keep {print $1}' \
    | while read -r old; do
        [ "$old" = "$TAG" ] && continue
        [ "$old" = "latest" ] && continue
        echo "    removing old image $repo_ref:$old"
        docker rmi "$repo_ref:$old" >/dev/null 2>&1 || true
      done
  docker image prune -f >/dev/null
  docker builder prune -f >/dev/null 2>&1 || true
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

echo "==> Pulling $IMAGE_REGISTRY/$IMAGE_REPO/api:$TAG"
"${COMPOSE[@]}" pull api

echo "==> Running migrations"
"${COMPOSE[@]}" run --rm --no-deps api node dist/core/database/migrate.js

echo "==> Starting api + cloudflared"
"${COMPOSE[@]}" up -d --no-build --remove-orphans

echo "==> Waiting for api health"
for _ in $(seq 1 30); do
  status="$(docker inspect --format '{{.State.Health.Status}}' ocopify-api 2>/dev/null || echo starting)"
  if [ "$status" = "healthy" ]; then
    echo "$TAG" > "$STATE_FILE"
    prune_old_images
    echo "==> Deploy OK: $TAG"
    exit 0
  fi
  sleep 5
done

echo "!! api not healthy after 150s" >&2
"${COMPOSE[@]}" logs --tail=80 api >&2 || true

if [ -n "$PREVIOUS_TAG" ] && [ "$PREVIOUS_TAG" != "$TAG" ]; then
  echo "==> Rolling back to $PREVIOUS_TAG (DB migrations are NOT reverted)" >&2
  sed -i "s/^TAG=.*/TAG=$PREVIOUS_TAG/" .env.production
  TAG="$PREVIOUS_TAG" "${COMPOSE[@]}" up -d --no-build --remove-orphans
fi
exit 1
