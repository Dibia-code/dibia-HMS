# Nigeria deployment and move rehearsal

Planning only. No infrastructure has been purchased. Use synthetic data until the owner verifies residency, backups, restore, consent and sign-off. No live credentials are needed for development.

## Three separate locations

| Role | Candidate location | Initial quote request |
|---|---|---|
| Primary | Lagos | 8 vCPU, 32 GB RAM, 500 GB mirrored NVMe, additional encrypted object storage |
| Warm replica | Abuja | Same capacity, independent power, provider and private network |
| Backups and recovery | Kano | 2 TB immutable encrypted storage, temporary isolated restore compute sized like primary |

These are sizing assumptions. Ask for monthly NGN including tax, setup, bandwidth between cities, internet egress, backup reads, spare capacity, DDoS protection, on-call support, power, remote hands, replacement times and annual increases. Obtain written locations for data, keys, logs, management access, support and subcontractors. Confirm legal and commercial terms. Do not commission without approval. If considering AWS Lagos Local Zone, EBS snapshots go abroad to the parent region. RDS and S3 are unavailable locally. Use separate Nigerian backup storage.

## Clean development install

1. Use dedicated Linux hosts with Docker Compose 2.24.4 or newer, Git and curl. Use distinct site directories for each facility or region. Record facility scope, primary host, mirror host, backup mount, physical locations and key fingerprint in protected host configuration. Permit private replication only. Terminate public TLS at a managed reverse proxy. Restrict gateway access to required routes and deny Studio, administrative and metadata endpoints.
2. Outside Git prepare a mode 0700 directory with mode 0600 files named supabase.env and backend.env. Use the upstream Docker configuration at revision 45229fd2d227f31fde9c4debccfdcf351ee85279. Generate independent credentials for the new environment. Set the API gateway and Auth URLs to its HTTPS origin. Configure DATABASE_URL for the local db service on 5432, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY, JWT_SECRET, FRONTEND_ORIGINS and console administrator details. Never reuse hosted settings. Provide db-ca.crt and a matching db.crt with DNS name db and db.key readable only by the PostgreSQL service. Put fresh-development in the file named purpose.
3. Run `hosting/install.sh /etc/dibia/site` once on a fresh development host. It fetches pinned upstream compose resources, binds gateway and backend only to loopback and applies the HMS migrations to a fresh local database. Keep public traffic blocked. Verify readiness, restricted Storage access, Auth, tenant boundaries and local data durability. Inspect any partial install manually before retrying. This is not a production migration command.
4. Provide a dedicated replication role, TLS, WAL retention, a private listener and an HBA rule limited to the replica. Use the same PostgreSQL and extension versions. On the secondary set PRIMARY_HOST, PGSSLROOTCERT, PGPASSFILE and REPLICA_DIR and run hosting/mirror.sh as postgres. Alert when replay lag approaches 60 seconds. Keep a separate mirror of object files and protected configuration. Database replication alone does not cover Storage objects. Fence the old writer before promoting any replica.
5. On the primary set SITE_DIR, BACKUP_MOUNT and RECIPIENT. Pin the validated GPG public key. Use a consistent write freeze for database and file capture. Mount the third location privately with protected retention. On the recovery host configure BACKUP_MOUNT, RECOVERY_ENV, RECOVERY_IMAGE pinned by digest, RESTORE_TMP on an encrypted volume and RESTORE_LOG. Hold the decryption key there separately from the backup mount. Review hosting/cron.example and install the corresponding job on each host. Monitor failures. The monthly script restores a disposable database and checks readability of file and role archives. Independently test full object restoration, keys, grants, auth and application login before relying on backups.

## Owner-led move

1. Rehearse first with an owner-approved synthetic development snapshot. Record source versions, schema, extensions, row counts and per-table digests, sequences, Auth identities, storage paths, bucket policies, object digests and RLS. No automated tests may use the hosted development or staging database.
2. Prepare a blank compatible destination. Rehearse offline using a consistent encrypted export. Restore roles and extensions, application tables, Auth identities and Storage metadata. Transfer object bytes separately. Preserve IDs. Rotate credentials and revoke old sessions. Reconcile all counts and hashes. Test staff sign-in, signed file access, dispensing, billing and rollback using fictional data.
3. Only the owner schedules the real Oregon move after approval. Keep the old environment intact. Drain sync queues, freeze writes and capture a final encrypted export. Repeat reconciliation before routing any traffic. If discrepancies appear, keep traffic on the old service and investigate.
4. After explicit go, switch one writer and monitor health, queue age and errors. During a read-only validation window revert routing if necessary. After writes resume, freeze both sides and reconcile new records before reverting. Keep the rollback copy under controlled retention until legal disposal approval.

## Evidence and remaining gates

Run `hosting/rehearse.sh` with Docker, PostgreSQL 17 image, GnuPG and Python 3. A network-isolated fixture with two PostgreSQL processes reported 309 ms to see the probe, 582 ms for database restore and 67 matching tables. A ten-second count query test with 100 clients recorded 361,854 transactions, zero failures and 2.732 ms mean latency. This measured local SQL only. The Compose overlay parsed against the pinned upstream file. Full-stack deployment, multi-site lag, actual file recovery, the 100-user application test and a hosted development export comparison remain open. No live database was accessed.
