-- Keep operational roles inside the workspaces they actually operate.
-- Hospital administrators retain the full permission set; these changes only
-- remove accidental cross-department access introduced by earlier migrations.

delete from public.role_permissions
where role = 'cashier'
  and permission in ('patients.manage', 'queue.view', 'queue.manage', 'pos.sell', 'pos.refund', 'inventory.view');

delete from public.role_permissions
where role = 'pharmacy_cashier'
  and permission in ('pharmacy.dispense', 'inventory.manage', 'billing.collect', 'billing.view', 'queue.view');

delete from public.role_permissions
where role = 'dispenser'
  and permission in ('inventory.manage', 'pos.sell');

delete from public.role_permissions
where role = 'accountant'
  and permission = 'subscription.manage';

delete from public.role_permissions
where role = 'branch_manager'
  and permission = 'branches.manage';

-- Sales and dispensing both decrement a batch/product as one atomic domain
-- operation. Keep read access broad enough for the pharmacy work queue, but
-- allow only the role-specific operation permissions to write those records.
drop policy if exists products_access on public.products;
create policy products_access on public.products for all to authenticated
using (private.current_user_can(hospital_id, 'inventory.view'))
with check (
  private.current_user_can(hospital_id, 'inventory.manage')
  or private.current_user_can(hospital_id, 'pos.sell')
  or private.current_user_can(hospital_id, 'pharmacy.dispense')
);

drop policy if exists batches_access on public.batches;
create policy batches_access on public.batches for all to authenticated
using (private.current_user_can(hospital_id, 'inventory.view'))
with check (
  private.current_user_can(hospital_id, 'inventory.manage')
  or private.current_user_can(hospital_id, 'pos.sell')
  or private.current_user_can(hospital_id, 'pharmacy.dispense')
);

drop policy if exists visits_access on public.visits;
create policy visits_access on public.visits for all to authenticated
using (
  private.current_user_can(hospital_id, 'patients.manage')
  or private.current_user_can(hospital_id, 'queue.view')
  or private.current_user_can(hospital_id, 'billing.view')
  or private.current_user_can(hospital_id, 'pharmacy.dispense')
)
with check (
  private.current_user_can(hospital_id, 'queue.manage')
  or private.current_user_can(hospital_id, 'patients.manage')
  or private.current_user_can(hospital_id, 'billing.edit')
  or private.current_user_can(hospital_id, 'pharmacy.dispense')
);

drop policy if exists stock_movements_access on public.stock_movements;
create policy stock_movements_access on public.stock_movements for all to authenticated
using (
  private.current_user_can(hospital_id, 'inventory.view')
  or private.current_user_can(hospital_id, 'pharmacy.dispense')
)
with check (
  private.current_user_can(hospital_id, 'inventory.manage')
  or private.current_user_can(hospital_id, 'pos.sell')
  or private.current_user_can(hospital_id, 'pharmacy.dispense')
);
