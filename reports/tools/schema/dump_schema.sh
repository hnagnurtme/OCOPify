#!/bin/bash
# Rebuild reports/schema/ from the Drizzle migrations. Run from the repo root.
# Starts a throwaway Postgres 16 container, applies 00-roles.sql, every migration
# in the journal (one transaction each, as boilerplate_owner), 99-grants.sql,
# then dumps the catalog JSON and a schema-only SQL dump. Removes the container.
set -euo pipefail
C=ocop-schema-tmp
D=apps/api/src/core/database
docker run -d --rm --name $C -e POSTGRES_PASSWORD=tmp postgres:16-alpine >/dev/null
trap 'docker rm -f $C >/dev/null' EXIT
until docker exec $C pg_isready -U postgres >/dev/null 2>&1; do sleep 1; done
sleep 3  # initdb restarts the server once
until docker exec $C pg_isready -U postgres >/dev/null 2>&1; do sleep 1; done
P() { docker exec -i $C psql -q -1 -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
P < $D/sql/00-roles.sql >/dev/null
for tag in $(python3 -c "import json;[print(e['tag']) for e in json.load(open('apps/api/drizzle/meta/_journal.json'))['entries']]"); do
  (echo "SET ROLE boilerplate_owner;"; cat apps/api/drizzle/$tag.sql) | P >/dev/null
done
P < $D/sql/99-grants.sql >/dev/null
docker exec -i $C psql -U postgres -d postgres -tA < reports/tools/schema/catalog.sql > reports/schema/schema-catalog.json
docker exec $C pg_dump -U postgres -d postgres --schema-only --no-owner > reports/schema/schema.sql
echo "tables: $(python3 -c "import json;print(len(json.load(open('reports/schema/schema-catalog.json'))))")"
