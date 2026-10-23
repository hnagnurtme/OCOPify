#!/usr/bin/env bash
# Weekly disk housekeeping for the production VM (8 GB root volume).
# Installed by the VM migration; runs from a systemd timer.
set -euo pipefail

log() { echo "[$(date -Iseconds)] $*"; }

before="$(df --output=pcent / | tail -1 | tr -dc '0-9')"
log "disk before: ${before}%"

# Images still referenced by a running container are never touched by prune.
# 336h = 14 days, long enough that a rollback target survives.
docker image prune -af --filter 'until=336h' 2>&1 | tail -2
docker builder prune -af --filter 'until=336h' 2>&1 | tail -2
docker container prune -f --filter 'until=168h' 2>&1 | tail -1

# Compose writes container logs under the json-file driver; the daemon rotates
# them, but journald keeps its own copy of everything docker emits.
journalctl --vacuum-size=200M 2>&1 | tail -1

after="$(df --output=pcent / | tail -1 | tr -dc '0-9')"
log "disk after: ${after}%"

if [ "$after" -ge 85 ]; then
  log "WARNING: root volume at ${after}% after housekeeping. Grow the EBS volume."
fi
