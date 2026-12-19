#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
image=postgres@sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325
id=$(docker run --rm --network none --tmpfs /var/lib/postgresql/data -d -e POSTGRES_HOST_AUTH_METHOD=trust "$image")
trap 'docker stop -t 1 "$id" >/dev/null' EXIT
for i in {1..60}; do
  docker exec "$id" pg_isready -h 127.0.0.1 -U postgres >/dev/null && break
  sleep 1
done
sql() { docker exec -i "$id" psql -Xq -v ON_ERROR_STOP=1 -U postgres "$@"; }
sql <<'SQL'
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create table auth.users(id uuid primary key,email text,raw_app_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create schema storage;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
SQL
for file in supabase/migrations/*.sql; do
  sql < "$file"
done
sql -c 'select count(*) as role_count from public.roles'
sql < staging/reset.sql
sql < staging/check.sql
# Pure unit tests have no database credentials. SQL integration checks use only docker exec.
env -i PATH="$PATH" NODE_ENV=test node --test test/*.test.js staging/*.test.js
