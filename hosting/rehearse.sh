#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../backend"
image=postgres@sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325
id=$(docker run --rm --network none --tmpfs /var/lib/postgresql/data -d -e POSTGRES_HOST_AUTH_METHOD=trust "$image" -c max_connections=160)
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
tmp=$(mktemp -d)
cleanup_rehearsal(){
  docker stop -t 1 "$id" >/dev/null || true
  gpgconf --homedir "$tmp" --kill all || true
  python3 -c 'import sys,shutil;shutil.rmtree(sys.argv[1])' "$tmp"
}
trap cleanup_rehearsal EXIT
pg(){ docker exec -i -u postgres "$id" "$@"; }
pg pg_basebackup -c fast -h 127.0.0.1 -p 5432 -D /tmp/mirror -Xs -R
pg pg_ctl -D /tmp/mirror -l /tmp/mirror.log -o "-p 5544 -c max_connections=160" -w start
start=$(date +%s%3N)
sql -c 'create table public.replay_probe as select generate_series(1,1000) as id'
for i in {1..60}; do
  if [[ $(sql -p 5544 -Atc "select to_regclass('public.replay_probe') is not null") == t ]]; then break; fi
  sleep 1
done
[[ $(sql -p 5544 -Atc 'select count(*) from public.replay_probe') == 1000 ]]
echo "Mirror visible after $(( $(date +%s%3N)-start )) ms"
pg sh -c 'echo "SELECT count(*) FROM public.patients;" >/tmp/reads'
pg pgbench -n -c 100 -j 4 -T 10 -f /tmp/reads postgres
export GNUPGHOME="$tmp"
gpg --batch --pinentry-mode loopback --passphrase '' --quick-gen-key 'Disposable Rehearsal' rsa3072 encr 1d 2>/dev/null
pg pg_dump -Fc postgres | gpg --batch --encrypt --recipient 'Disposable Rehearsal' --output "$tmp/snapshot.gpg"
start=$(date +%s%3N)
pg createdb restored
gpg --batch --decrypt "$tmp/snapshot.gpg" 2>/dev/null | pg pg_restore -e -d restored
echo "Restore took $(( $(date +%s%3N)-start )) ms"
for db in postgres restored; do
  sql -d "$db" -Atc "select format('select %L, count(*),md5(coalesce(string_agg(to_jsonb(t)::text, chr(10) order by to_jsonb(t)::text),'''')) from %I.%I t;',schemaname||'.'||tablename,schemaname,tablename) from pg_tables where schemaname not in ('pg_catalog','information_schema') order by 1" | sql -d "$db" -At > "$tmp/$db"
done
test -s "$tmp/postgres"
cmp "$tmp/postgres" "$tmp/restored"
echo "PASS $(wc -l < "$tmp/restored") tables matched in local restore"
