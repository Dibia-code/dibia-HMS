#!/usr/bin/env bash
# Disposable Linux Docker integration. No network, published ports or hosted credentials.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
tmp=$(mktemp -d)
cleanup() {
  if [[ -n ${auth:-} ]]; then docker stop -t 1 "$auth" >/dev/null 2>&1 || true; fi
  if [[ -n ${db:-} ]]; then docker stop -t 1 "$db" >/dev/null 2>&1 || true; fi
  python3 -c 'import sys,shutil;shutil.rmtree(sys.argv[1])' "$tmp"
}
trap cleanup EXIT
openssl req -x509 -nodes -newkey rsa:2048 -days 1 -subj /CN=localhost -addext subjectAltName=IP:127.0.0.1 -keyout "$tmp/server.key" -out "$tmp/server.crt" 2>/dev/null
db=$(docker run --rm -e NO_PROXY=127.0.0.1,localhost -e no_proxy=127.0.0.1,localhost -d --network none --tmpfs /var/lib/postgresql/data -e POSTGRES_HOST_AUTH_METHOD=trust postgres@sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325)
for i in {1..45}; do docker exec "$db" pg_isready -h 127.0.0.1 -U postgres >/dev/null && break; sleep 1; done
sql(){ docker exec -i "$db" psql -qX -U postgres -v ON_ERROR_STOP=1; }
for f in server.crt server.key; do docker exec -i "$db" sh -c "cat > /var/lib/postgresql/data/$f" < "$tmp/$f"; done
docker exec "$db" sh -c 'cd "$PGDATA"; chown postgres:postgres server.crt server.key; chmod 600 server.key'
sql <<'SQL'
alter system set ssl='on';
select pg_reload_conf();
create role anon;
create role authenticated;
create role service_role;
create role supabase_auth_admin login;
create schema auth authorization supabase_auth_admin;
alter role supabase_auth_admin set search_path=auth;
create schema storage;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
SQL
export GOTRUE_JWT_SECRET=$(openssl rand -hex 40)
export GOTRUE_DB_DATABASE_URL="postgres://supabase_auth_admin@127.0.0.1:5432/postgres?sslmode=disable"
auth=$(docker run --rm -e NO_PROXY=127.0.0.1,localhost -e no_proxy=127.0.0.1,localhost -d --log-driver none --network "container:$db" -e GOTRUE_DB_DATABASE_URL -e GOTRUE_JWT_SECRET -e GOTRUE_DB_DRIVER=postgres -e API_EXTERNAL_URL=http://127.0.0.1:9999 -e GOTRUE_SITE_URL=http://127.0.0.1:4000 -e GOTRUE_API_HOST=127.0.0.1 -e GOTRUE_API_PORT=9999 -e GOTRUE_JWT_ADMIN_ROLES=service_role -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated -e GOTRUE_JWT_AUD=authenticated -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true supabase/gotrue@sha256:85c8323c05854ba911a8b2968c513e7e1b4cf7ebf75a30124ae923e7127cf01f)
for i in {1..15}; do docker exec "$db" wget -Y off -qO /dev/null http://127.0.0.1:9999/health && break; sleep 1; done
sql <<'SQL'
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
SQL
for file in supabase/migrations/*.sql; do sql < "$file"; done
# The ordinary staff API must reject the hosted training tenant. Use a disposable tenant ID here.
sed "s/dibia_training_v1/isolated_fixture_v1/g" staging/reset.sql | sql
docker run --rm -e NO_PROXY=127.0.0.1,localhost -e no_proxy=127.0.0.1,localhost --network "container:$db" -e GOTRUE_JWT_SECRET -v "$PWD/src:/app/src:ro" -v "$PWD/staging:/app/staging:ro" -v "$PWD/scripts:/app/scripts:ro" -v "$PWD/node_modules:/app/node_modules:ro" -v "$PWD/package.json:/app/package.json:ro" -e NODE_EXTRA_CA_CERTS=/app/certs/supabase-ca.crt -v "$tmp/server.key:/run/fixture.key:ro" -v "$tmp/server.crt:/app/certs/supabase-ca.crt:ro" -w /app node@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f node scripts/training-flow.js
