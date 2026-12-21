#!/usr/bin/env bash
# Private host, file storage, new destination directory per snapshot.
set -euo pipefail
umask 077
cd "${SITE_DIR:?}/stack/docker"
dest="${BACKUP_MOUNT:?}/$(date -u +%Y%m%dT%H%M%SZ)"
mountpoint -q "$BACKUP_MOUNT"
[[ ${RECIPIENT:?} =~ ^[0-9A-F]{40}$ ]]
mkdir "$dest"
encrypt_snapshot(){ gpg --batch --encrypt --recipient "$RECIPIENT" --output "$dest/$1.gpg"; }
docker exec -u postgres supabase-db pg_dump -Fc postgres | encrypt_snapshot database
docker exec -u postgres supabase-db pg_dumpall --globals-only --no-role-passwords | encrypt_snapshot globals
tar -C volumes -cf - storage | encrypt_snapshot files
(cd "$dest" && sha256sum *.gpg > COMPLETE)
