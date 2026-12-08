-- VAT tax classes on price-list items (zero_rated | exempt | standard).
--
-- Nigeria Tax Act 2025 (in force from 1 January 2026) zero-rates medical services and
-- medical/pharmaceutical products. Existing products default to zero_rated; products in
-- clearly retail categories default to standard. These are defaults only: each
-- facility's accountant confirms the classification and can change it in Inventory.
-- Same rules as hms-app/src/lib/tax.js (defaultProductTaxClass).
--
-- NOT YET APPLIED to any live database. Review before running.

begin;

update public.products
set attributes = attributes || jsonb_build_object(
      'taxClass',
      case
        when coalesce(category, '') ~* '(cosmetic|toiletr|beverage|drink|snack|food|confection|stationery|retail|household|beauty|perfume|fragrance|souvenir|gift)'
          then 'standard'
        else 'zero_rated'
      end
    ),
    updated_at = now()
where not (attributes ? 'taxClass');

-- The single global rate becomes the standard rate; per-line classes decide what it applies to.
-- Keep each hospital's existing rate, enabled flag and display mode.
update public.hospital_settings
set value = jsonb_set(value, '{vat,appliesTo}', '"standard_rated_only"'::jsonb, true),
    updated_at = now()
where value ? 'vat';

commit;
