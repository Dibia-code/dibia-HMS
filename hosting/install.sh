#!/usr/bin/env bash
# Dedicated clean Linux host only. Never consumes the caller's database environment.
set -euo pipefail
umask 077
export DIBIA_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export SITE_DIR="$(realpath -e "${1:?provide a protected site directory}")"
cd "$SITE_DIR"
test -s db.crt && test -s db.key && test -s backend.env && test -s db-ca.crt && test -s supabase.env || exit 1
for f in backend.env supabase.env; do
  test "$(stat -c %a "$f")" = 600 || exit 1
  if grep -Eq 'supabase\.(co|com)|dibia-hms-db|dibia-staging|luzrddnmoswktblalasm' "$f"; then exit 1; fi
done
grep -Eq '^DATABASE_URL=postgres(ql)?://[^/]+@db:5432/postgres$' backend.env
test ! -e stack || exit 1
test "$(cat "$SITE_DIR/purpose")" = "fresh-development"
if docker inspect supabase-db >/dev/null 2>&1; then exit 1; fi
mkdir stack
git -C stack init -q
git -C stack fetch --filter=blob:none --depth 1 https://github.com/supabase/supabase.git 45229fd2d227f31fde9c4debccfdcf351ee85279
git -C stack checkout -q FETCH_HEAD -- docker
cd stack/docker
compose=(docker compose -p dibia_ng --env-file "$SITE_DIR/supabase.env" -f docker-compose.yml -f "$DIBIA_ROOT/hosting/overlay.yml")
"${compose[@]}" config --quiet
"${compose[@]}" up -d --wait --wait-timeout 300 db auth rest storage api-gw
# Apply schema only on a newly provisioned development server.
test "$(cat "$SITE_DIR/purpose")" = "fresh-development"
for file in "$DIBIA_ROOT"/backend/supabase/migrations/*.sql; do
  docker exec -i -u postgres supabase-db psql -Xq -v ON_ERROR_STOP=1 -d postgres < "$file" >/dev/null
done
"${compose[@]}" up -d --build dibia
curl -fsS --retry 12 --retry-connrefused --retry-delay 5 http://127.0.0.1:4000/health/ready >/dev/null
