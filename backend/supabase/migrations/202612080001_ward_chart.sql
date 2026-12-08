-- Clinical chart events are only accessible through the authenticated ward API.
create table public.ward_credentials (
  hospital_id text not null references public.tenants(id),
  staff_id uuid not null references public.profiles(id),
  verified_by uuid not null references public.profiles(id),
  verified_at timestamptz not null default now(),
  expires_at timestamptz not null,
  reference text not null,
  primary key (hospital_id, staff_id)
);

-- An admission with signed ward records must keep its original patient identity.
alter table public.visits add constraint visits_ward_patient_key unique (hospital_id, id, patient_id);

create table public.ward_events (
  hospital_id text not null,
  visit_id text not null,
  patient_id text not null,
  event_id uuid not null,
  sequence bigint generated always as identity,
  occurrence text,
  event jsonb not null,
  primary key (hospital_id, visit_id, event_id),
  unique (hospital_id, visit_id, occurrence),
  foreign key (hospital_id, visit_id, patient_id) references public.visits(hospital_id, id, patient_id)
);
create index ward_events_visit_sequence on public.ward_events(hospital_id, visit_id, sequence);
alter table public.ward_credentials enable row level security;
alter table public.ward_events enable row level security;
revoke all on public.ward_credentials, public.ward_events from anon, authenticated;
