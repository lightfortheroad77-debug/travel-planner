-- One-time update for existing databases: committed cost vs amount actually paid.
-- Run once in the Supabase SQL Editor. Safe to run again.
-- Existing expenses are left as "paid in full" (paid_original = null).
alter table public.expenses add column if not exists paid_original numeric(15,2);
alter table public.expenses drop constraint if exists expenses_paid_original_check;
alter table public.expenses add constraint expenses_paid_original_check
  check (paid_original is null or (paid_original >= 0 and paid_original <= amount_original));
alter table public.expenses add column if not exists paid_base numeric(15,2)
  generated always as (round(coalesce(paid_original, amount_original) * rate_to_base, 2)) stored;
notify pgrst, 'reload schema';
