-- Record affirmative acceptance of the EXACT server-priced checkout terms.
-- This is distinct from CCBill's hosted checkout confirmation, which is also required.
create table if not exists public.ccx_membership_checkout_acceptances (
  checkout_nonce uuid primary key,
  user_id uuid not null references auth.users(id),
  plan_code text not null,
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null default 'USD' check (currency = 'USD'),
  period_days integer not null check (period_days in (30, 180, 365)),
  billing_mode text not null check (billing_mode in ('recurring','prepaid')),
  terms_version text not null,
  accepted_at timestamptz not null default now()
);
create index if not exists ccx_membership_checkout_acceptances_user_idx
  on public.ccx_membership_checkout_acceptances(user_id, accepted_at desc);
alter table public.ccx_membership_checkout_acceptances enable row level security;
revoke all on public.ccx_membership_checkout_acceptances from public, anon, authenticated;
grant select, insert on public.ccx_membership_checkout_acceptances to service_role;
