-- Install only in the authorized London training tenant or an isolated local fixture. No auth identities or other tenants are reset.
create or replace function private.reset_training_hospital() returns void
language plpgsql security invoker set search_path = '' as $$
declare
  h constant text := 'dibia_training_v1';
  b constant text := 'dibia_training_branch';
  r record;
  n integer := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended(h,0));
  if exists(select from public.tenants where id=h and slug <> 'dibia-training') then
    raise exception 'Unexpected tenant';
  end if;
  delete from public.ward_events where hospital_id=h;
  delete from public.ward_credentials where hospital_id=h;
  delete from public.feedback_reports where hospital_id=h;
  delete from public.feedback_messages where sender_hospital_id=h and recipient_hospital_id=h;
  delete from public.tenants where id=h and slug='dibia-training';
  insert into public.tenants(id,slug,name,status) values(h,'dibia-training','TEST Training Hospital','active');
  insert into public.branches(id,hospital_id,name,is_main) values(b,h,'Training Clinic',true);
  for r in select u.id,u.email,roles.code,roles.name from auth.users u join public.roles roles
    on roles.code=u.raw_app_meta_data->>'dibia_sample_role'
    where roles.code <> 'platform_super_admin' and u.email=roles.code||'@staff.example.com'
  loop
    insert into public.profiles(id,hospital_id,branch_id,email,name,roles) values(r.id,h,b,r.email,'Training '||r.name,array[r.code]);
    insert into public.profile_roles(id,user_id,hospital_id,role) values(h||r.code,r.id,h,r.code);
    insert into public.staff(id,hospital_id,branch_id,auth_user_id,name,email) values(h||r.code,h,b,r.id,'Training '||r.name,r.email);
    insert into public.staff_roles(id,hospital_id,staff_id,role) values(h||r.code,h,h||r.code,r.code);
    n:=n+1;
  end loop;
  if n<>(select count(*) from public.roles where code <> 'platform_super_admin') or n not in (19,20) then raise exception 'Incomplete training roster'; end if;
  insert into public.module_entitlements(hospital_id,module_code,source,status,starts_at) select h,code,'training','entitled',now() from public.modules;
  insert into public.tenant_modules(hospital_id,module_code,status,activated_at) select h,code,'enabled',now() from public.modules;
  insert into public.patients(id,hospital_id,branch_id,dibia_id,first_name,last_name,date_of_birth,sex)
    select h||i,h,b,'TEST-'||i,'Training','Sample '||i,date '2025-01-01'-i*1700,
    case when i%2=0 then 'female' else 'male' end from generate_series(1,12) i;
end $$;
revoke all on function private.reset_training_hospital() from public, anon, authenticated;
