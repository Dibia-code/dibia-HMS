insert into public.tenants(id,slug,name) values ('control','control','Control');
insert into auth.users(id,email,raw_app_meta_data)
select gen_random_uuid(),code||'@staff.example.com',jsonb_build_object('dibia_sample_role',code)
from public.roles where code <> 'platform_super_admin';
select private.reset_training_hospital();
update public.patients set first_name='Changed' where hospital_id='dibia_training_v1';
select private.reset_training_hospital();
do $$
begin
  assert (select count(*) from public.staff where hospital_id='dibia_training_v1') = (select count(*) from public.roles where code <> 'platform_super_admin');
  assert (select count(*) from public.patients where hospital_id='dibia_training_v1' and first_name='Training') = 12;
  assert exists(select from public.tenants where id='control');
  assert not has_function_privilege('authenticated','private.reset_training_hospital()','execute');
end $$;
