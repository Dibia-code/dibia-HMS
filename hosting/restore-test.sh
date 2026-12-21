#!/usr/bin/env bash
# Run on a clean, isolated recovery host with an encrypted temporary volume.
set -euo pipefail
umask 077
test -d "${BACKUP_MOUNT:?}"
test -d "${RESTORE_TMP:?}"
test -s "${RECOVERY_ENV:?}"
test "$(stat -c %a "$RECOVERY_ENV")" = 600
[[ ${RECOVERY_IMAGE:?} == supabase/postgres@sha256:* ]]
latest=$(find "$BACKUP_MOUNT" -mindepth 2 -maxdepth 2 -name COMPLETE -type f | sort | tail -1)
test -n "$latest"
cd "$(dirname "$latest")"
sha256sum -c COMPLETE >/dev/null
start=$(date +%s)
tmp=$(mktemp -d "$RESTORE_TMP/restore.XXXXXXXX")
cleanup_restore(){
  if [[ -n ${db:-} ]]; then docker stop -t 2 "$db" >/dev/null || true; fi
  python3 -c 'import shutil,sys;shutil.rmtree(sys.argv[1])' "$tmp"
}
trap cleanup_restore EXIT
db=$(docker run --rm --network none --env-file "$RECOVERY_ENV" -d -v "$tmp:/var/lib/postgresql/data" "$RECOVERY_IMAGE")
for i in {1..90}; do
  docker exec "$db" pg_isready -h 127.0.0.1 -U postgres >/dev/null && break
  sleep 1
done
docker exec -u postgres "$db" createdb -T template0 restored
gpg --batch --decrypt database.gpg | docker exec -i -u postgres "$db" pg_restore -e --no-owner --no-acl -d restored
gpg --batch --decrypt files.gpg | tar -tf - >/dev/null
gpg --batch --decrypt globals.gpg >/dev/null
docker exec -u postgres "$db" psql -d restored -Atqc 'select count(*) from public.patients' >/dev/null
printf '%s source=%s elapsed_seconds=%d\n' "$(date -u +%FT%TZ)" "$(basename "$PWD")" "$(( $(date +%s)-start ))" >> "${RESTORE_LOG:?}"
