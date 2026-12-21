#!/usr/bin/env bash
# Run as postgres on the secondary with the matching PG17 binaries.
set -euo pipefail
umask 077
test -s "${PGPASSFILE:?}"
test -s "${PGSSLROOTCERT:?}"
test ! -e "${REPLICA_DIR:?}"
[[ ${PRIMARY_HOST:?} =~ ^[a-z0-9.-]+$ && $PRIMARY_HOST != *supabase.* ]]
export PGSSLMODE=verify-full
pg_basebackup --dbname="host=$PRIMARY_HOST user=dibia_replication sslmode=verify-full sslrootcert=$PGSSLROOTCERT passfile=$PGPASSFILE" -D "$REPLICA_DIR" -Xs -R --checkpoint=fast
pg_ctl -D "$REPLICA_DIR" -l "$REPLICA_DIR/replica.log" -w start
