-- API-only, separate from staff snapshots, patient attributes and offline sync.
create table public.care_members (
 subject text primary key, number text not null unique, display_name text not null,
 created_at timestamptz not null default now()
);
create table public.care_links (
 id uuid primary key, subject text not null references public.care_members(subject),
 code_hash text unique, claim_until timestamptz not null,
 kind text not null check(kind in ('self','guardian')),
 hospital_id text, patient_id text, approved_by text, evidence_ref text,
 approved_at timestamptz, accepted_at timestamptz, expires_at timestamptz, revoked_at timestamptz,
 check (accepted_at is null or approved_at is not null),
 check (approved_at is null or (hospital_id is not null and patient_id is not null and approved_by is not null and evidence_ref is not null))
);
create unique index one_self_per_record on public.care_links(hospital_id,patient_id)
 where kind='self' and accepted_at is not null and revoked_at is null;
create index care_by_subject on public.care_links(subject);
create table public.care_history (
 id bigint generated always as identity primary key, actor text not null,
 link_id uuid references public.care_links(id), event text not null, occurred_at timestamptz not null default now()
);
alter table public.care_members enable row level security;
alter table public.care_links enable row level security;
alter table public.care_history enable row level security;
revoke all on public.care_members,public.care_links,public.care_history from public,anon,authenticated;
