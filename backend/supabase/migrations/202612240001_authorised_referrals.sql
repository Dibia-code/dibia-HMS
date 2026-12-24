-- Private, empty by default. Each agreement binds one named professional at each branch.
create table private.referral_routes (
 id uuid primary key, sender text not null, origin text not null, clinician uuid not null,
 recipient text not null, destination text not null, receiver uuid not null,
 specialty text not null check(specialty in ('doctor','laboratory_technician','pharmacist')),
 approval_ref text not null check(length(trim(approval_ref))>0),
 valid_until timestamptz not null, active boolean not null default false,
 check(sender<>recipient and clinician<>receiver),
 foreign key(sender,origin) references public.branches(hospital_id,id),
 foreign key(recipient,destination) references public.branches(hospital_id,id)
);
create table private.referral_letters (
 id uuid primary key, route uuid not null references private.referral_routes(id),
 sender text not null, origin text not null, source_ref text not null,
 recipient text not null, destination text not null, clinician uuid not null, receiver uuid not null,
 specialty text not null, handoff uuid not null, consent_ref text not null, letter jsonb not null,
 status text not null check(status in ('sent','accepted','declined','withdrawn','completed')),
 created_at timestamptz not null default now(), expires_at timestamptz not null,
 unique(sender,origin,source_ref)
);
create table private.referral_events (
 sequence bigint generated always as identity primary key,
 referral uuid not null references private.referral_letters(id), actor uuid not null,
 hospital_id text not null, branch_id text not null, action text not null,
 occurred_at timestamptz not null default now()
);
alter table private.referral_routes enable row level security;
alter table private.referral_letters enable row level security;
alter table private.referral_events enable row level security;
revoke all on private.referral_routes,private.referral_letters,private.referral_events from public,anon,authenticated;
