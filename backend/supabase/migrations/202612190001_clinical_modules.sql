-- Staff API only. The tenant and visit together must identify the same patient.
alter table public.visits add constraint visits_tenant_id_patient_unique unique (hospital_id,id,patient_id);

create table public.diagnostic_services (
  id text primary key,
  hospital_id text not null references public.tenants(id) on delete cascade,
  attributes jsonb not null default '{}',
  is_deleted boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.diagnostic_orders (
  id text primary key,
  hospital_id text not null references public.tenants(id) on delete cascade,
  branch_id text not null,
  visit_id text not null,
  patient_id text not null,
  attributes jsonb not null,
  is_deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  foreign key(hospital_id,branch_id) references public.branches(hospital_id,id),
  foreign key(hospital_id,visit_id,patient_id) references public.visits(hospital_id,id,patient_id)
);

create table public.surgeries (
  id text primary key,
  hospital_id text not null references public.tenants(id) on delete cascade,
  branch_id text not null,
  visit_id text not null,
  patient_id text not null,
  attributes jsonb not null,
  is_deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  foreign key(hospital_id,branch_id) references public.branches(hospital_id,id),
  foreign key(hospital_id,visit_id,patient_id) references public.visits(hospital_id,id,patient_id)
);

create index diagnostic_services_hospital on public.diagnostic_services(hospital_id,id);
create index diagnostic_orders_visit on public.diagnostic_orders(hospital_id,visit_id,patient_id);
create index surgeries_visit on public.surgeries(hospital_id,visit_id,patient_id);
alter table public.diagnostic_services enable row level security;
alter table public.diagnostic_orders enable row level security;
alter table public.surgeries enable row level security;
revoke all on public.diagnostic_services,public.diagnostic_orders,public.surgeries from anon,authenticated,public;
