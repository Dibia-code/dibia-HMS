-- Explicit, expiring facility delegation. Never synced to workstations.
create table private.scan_grants (
 id uuid primary key, hospital_id text not null, branch_id text not null,
 operator_kind text not null default 'platform' check(operator_kind in ('platform','staff')),
 approved_by text not null, operator_id text not null,
 expires_at timestamptz not null default (now()+interval '1 hour'),
 revoked_at timestamptz
);
alter table private.scan_grants enable row level security;
revoke all on private.scan_grants from public, anon, authenticated;
