#!/bin/sh
# Runs once, when the postgres volume is empty (docker-entrypoint-initdb.d).
#
# apps/api/src/core/database/sql/00-roles.sql creates the three roles with fixed
# development passwords when they are missing, and migrate.ts only resyncs the
# app password outside production. Creating the roles here first, with the
# passwords from Doppler, means 00-roles.sql finds them and leaves them alone.
# Everything else (grants, schema owner, extensions) stays in 00-roles.sql.
set -eu

: "${OWNER_DB_PASSWORD:?OWNER_DB_PASSWORD is required}"
: "${APP_DB_PASSWORD:?APP_DB_PASSWORD is required}"
: "${READONLY_DB_PASSWORD:?READONLY_DB_PASSWORD is required}"

psql -v ON_ERROR_STOP=1 \
  --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v owner_pw="$OWNER_DB_PASSWORD" \
  -v app_pw="$APP_DB_PASSWORD" \
  -v ro_pw="$READONLY_DB_PASSWORD" <<'EOSQL'
CREATE ROLE boilerplate_owner LOGIN NOBYPASSRLS PASSWORD :'owner_pw';
CREATE ROLE boilerplate_app LOGIN NOBYPASSRLS PASSWORD :'app_pw';
CREATE ROLE boilerplate_readonly LOGIN NOBYPASSRLS PASSWORD :'ro_pw';
EOSQL
