-- Record the DOB declared at account creation separately from mutable Auth metadata.
-- No client-facing SELECT/UPDATE policy: only the service role and signup trigger access it.
-- Accounts without a declaration cannot begin a NEW identity-verification attempt.
create table if not exists public.ccx_signup_birth_declarations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  date_of_birth date not null,
  recorded_at timestamptz not null default now()
);
alter table public.ccx_signup_birth_declarations enable row level security;
revoke all on public.ccx_signup_birth_declarations from public, anon, authenticated;
grant select, insert on public.ccx_signup_birth_declarations to service_role;

create or replace function public.ccx_capture_signup_birth_declaration()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  declared text;
  birthday date;
begin
  declared := new.raw_user_meta_data ->> 'declared_date_of_birth';
  -- Accounts created by older signup flows or external provisions must
  -- complete a separate verified remediation, never silently get a DOB.
  if declared is null then return new; end if;
  if declared !~ '^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$' then
    raise exception 'Invalid signup date of birth';
  end if;
  begin
    birthday := declared::date;
  exception when others then
    raise exception 'Invalid signup date of birth';
  end;
  -- Strict formatting disallows the database normalizing an invalid date.
  if to_char(birthday, 'YYYY-MM-DD') <> declared then
    raise exception 'Invalid signup date of birth';
  end if;
  if birthday > (now() at time zone 'UTC')::date
     or birthday < ((now() at time zone 'UTC')::date - interval '120 years')::date
     or (now() at time zone 'UTC')::date <= (birthday + interval '18 years')::date then
    raise exception 'Account registration requires an adult date of birth';
  end if;
  insert into public.ccx_signup_birth_declarations (user_id, date_of_birth)
  values (new.id, birthday)
  on conflict (user_id) do nothing;
  return new;
end;
$$;
drop trigger if exists ccx_capture_signup_birth_declaration on auth.users;
create trigger ccx_capture_signup_birth_declaration
after insert on auth.users
for each row execute function public.ccx_capture_signup_birth_declaration();
