-- No marketing sends by default. An adult eligibility/opt-in evidence record,
-- physical postal address, approved sender and controlled reviewer activation
-- are required before the separate worker can transmit any promotion.
create table if not exists public.platform_marketing_settings(
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 legal_entity text not null default '',
 postal_address text not null default '',
 sender_email text not null default '',
 updated_at timestamptz not null default now(),
 check(not enabled or(length(trim(legal_entity))>=2 and length(trim(postal_address))>=8 and
  sender_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'))
);
insert into public.platform_marketing_settings(singleton)values(true)on conflict do nothing;
create table if not exists public.platform_marketing_contacts(
 id uuid primary key default gen_random_uuid(),
 email text not null unique check(email=lower(trim(email)) and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
 source text not null check(length(trim(source)) between 10 and 300),
 consent_version text not null check(length(trim(consent_version)) between 3 and 100),
 adult_eligibility_confirmed boolean not null default false,
 opted_in_at timestamptz not null,
 unsubscribe_token uuid not null default gen_random_uuid() unique,
 suppressed_at timestamptz,
 created_at timestamptz not null default now()
);
create table if not exists public.platform_marketing_campaigns(
 id uuid primary key default gen_random_uuid(),
 subject text not null check(length(trim(subject)) between 3 and 150),
 body_text text not null check(length(trim(body_text)) between 10 and 5000),
 status text not null default 'draft' check(status in('draft','approved','paused','completed')),
 reviewed_by uuid references auth.users(id),
 approved_at timestamptz,
 created_at timestamptz not null default now()
);
create table if not exists public.platform_marketing_deliveries(
 id uuid primary key default gen_random_uuid(),
 campaign_id uuid not null references public.platform_marketing_campaigns(id),
 contact_id uuid not null references public.platform_marketing_contacts(id),
 status text not null default 'queued' check(status in('queued','retry','sending','sent','skipped','failed')),
 attempts integer not null default 0 check(attempts between 0 and 10),
 remote_id text,
 last_attempt_at timestamptz,
 sent_at timestamptz,
 unique(campaign_id,contact_id)
);
create index if not exists platform_marketing_delivery_status_idx on public.platform_marketing_deliveries(status,last_attempt_at);
create table if not exists public.platform_marketing_events(
 id bigint generated always as identity primary key,
 actor_id uuid references auth.users(id),
 action text not null,
 target_id uuid,
 created_at timestamptz not null default now()
);
do $m$ declare t text;begin
 foreach t in array array['platform_marketing_settings','platform_marketing_contacts','platform_marketing_campaigns','platform_marketing_deliveries','platform_marketing_events'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select,insert,update on public.%I to service_role',t);
 end loop;
end $m$;

create or replace function public.platform_marketing_unsubscribe(p_token uuid)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare target_contact uuid;
begin
 if p_token is null then raise exception 'Token required' using errcode='22023';end if;
 update public.platform_marketing_contacts set suppressed_at=coalesce(suppressed_at,now())
  where unsubscribe_token=p_token returning id into target_contact;
 if target_contact is null then return jsonb_build_object('received',true);end if;
 update public.platform_marketing_deliveries set status='skipped'
 where contact_id=target_contact and status in('queued','retry','sending');
 insert into public.platform_marketing_events(action,target_id)values('unsubscribed',target_contact);
 return jsonb_build_object('received',true);
end $fn$;
revoke all on function public.platform_marketing_unsubscribe(uuid) from public,anon,authenticated;
grant execute on function public.platform_marketing_unsubscribe(uuid) to service_role;

-- The worker claims only messages approved by an MFA-authenticated administrator
-- and within a currently active, fully configured business sender.
create or replace function public.platform_marketing_claim(p_limit integer default 8)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare batch jsonb;
begin
 if not exists(select 1 from public.platform_marketing_settings
  where singleton and enabled and length(trim(postal_address))>=8)
 then return '[]'::jsonb;end if;
 -- The claim and lease happen in the same database transaction. Concurrent
 -- workers cannot send the same delivery. Expired leases can be reclaimed,
 -- using the provider's per-delivery idempotency key.
 with eligible as (
  select d.id
  from public.platform_marketing_deliveries d
  join public.platform_marketing_campaigns c on c.id=d.campaign_id and c.status='approved'
  join public.platform_marketing_contacts k on k.id=d.contact_id and k.suppressed_at is null
   and k.adult_eligibility_confirmed
  where ((d.status in('queued','retry')
    and (d.last_attempt_at is null or d.last_attempt_at<now()-interval '10 minutes'))
    or (d.status='sending' and d.last_attempt_at<now()-interval '20 minutes'))
  order by d.last_attempt_at nulls first,d.id
  limit least(greatest(coalesce(p_limit,8),1),8)
  for update of d skip locked
 ), claimed as (
  update public.platform_marketing_deliveries d
  set status='sending',attempts=d.attempts+1,last_attempt_at=now()
  from eligible e where d.id=e.id returning d.id,d.campaign_id,d.contact_id,d.attempts
 )
 select coalesce(jsonb_agg(to_jsonb(rows)),'[]'::jsonb) into batch from(
  select d.id,d.campaign_id,d.contact_id,d.attempts,c.subject,c.body_text,
   k.email,k.unsubscribe_token,s.legal_entity,s.postal_address,s.sender_email
  from claimed d
  join public.platform_marketing_campaigns c on c.id=d.campaign_id
  join public.platform_marketing_contacts k on k.id=d.contact_id
  cross join public.platform_marketing_settings s
  where k.suppressed_at is null and c.status='approved' and s.enabled
 )rows;
 return batch;
end $fn$;
revoke all on function public.platform_marketing_claim(integer) from public,anon,authenticated;
grant execute on function public.platform_marketing_claim(integer) to service_role;

create or replace function public.platform_marketing_finish(
 p_delivery uuid,p_outcome text,p_remote text default null
)returns jsonb language plpgsql security definer set search_path='' as $fn$
declare item public.platform_marketing_deliveries;
begin
 if p_outcome not in('sent','retry','failed','skipped') then raise exception 'Invalid outcome';end if;
 select * into item from public.platform_marketing_deliveries where id=p_delivery for update;
 if not found then raise exception 'Unknown campaign delivery';end if;
 if item.status in('sent','skipped','failed') then return jsonb_build_object('status',item.status);end if;
 -- Recheck suppression at finalization. A queued contact cannot be sent after opting out.
 if exists(select 1 from public.platform_marketing_contacts where id=item.contact_id and suppressed_at is not null)
 then p_outcome:='skipped';end if;
 update public.platform_marketing_deliveries
 set status=case when p_outcome='retry' and attempts>=5 then 'failed' else p_outcome end,
 last_attempt_at=now(),
 remote_id=case when p_outcome='sent' then left(coalesce(p_remote,''),120) else remote_id end,
 sent_at=case when p_outcome='sent' then now() else sent_at end
 where id=p_delivery;
 insert into public.platform_marketing_events(action,target_id)
 values('delivery_'||p_outcome,p_delivery);
 return jsonb_build_object('status',p_outcome);
end $fn$;
revoke all on function public.platform_marketing_finish(uuid,text,text) from public,anon,authenticated;
grant execute on function public.platform_marketing_finish(uuid,text,text) to service_role;

create or replace function public.platform_marketing_admin(
 p_action text,p_payload jsonb default '{}'::jsonb
) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare u uuid:=auth.uid();item uuid; e text;row_count integer;
begin
 if u is null or coalesce(auth.jwt()->>'aal','')<>'aal2' or not (
  exists(select 1 from public.account_security s where s.user_id=u and s.admin and not s.banned and not s.suspended)
 ) then raise exception 'MFA administrator required' using errcode='42501';end if;
 if p_action='status' then
  return (select jsonb_build_object('enabled',s.enabled,'has_postal_address',length(trim(s.postal_address))>=8,
    'has_sender',length(trim(s.sender_email))>=5,
    'consented_contacts',(select count(*) from public.platform_marketing_contacts where suppressed_at is null and adult_eligibility_confirmed),
    'suppressed_contacts',(select count(*) from public.platform_marketing_contacts where suppressed_at is not null),
    'queued',(select count(*) from public.platform_marketing_deliveries where status in('queued','retry')))
   from public.platform_marketing_settings s where singleton);
 elsif p_action='configure' then
  update public.platform_marketing_settings
   set legal_entity=left(coalesce(p_payload->>'legal_entity',''),200),
       postal_address=left(coalesce(p_payload->>'postal_address',''),500),
       sender_email=lower(trim(left(coalesce(p_payload->>'sender_email',''),254))),
       enabled=false,updated_at=now()
   where singleton;
  -- Enabling requires a separate deliberate action after business verification.
 elsif p_action='enable' then
  if p_payload->>'provider_approved'<>'true' or p_payload->>'postal_address_verified'<>'true'
  then raise exception 'Approved sender and physical business address must be confirmed';end if;
  update public.platform_marketing_settings set enabled=true,updated_at=now() where singleton;
 elsif p_action='disable' then
  update public.platform_marketing_settings set enabled=false,updated_at=now() where singleton;
 elsif p_action='add_contact' then
  if p_payload->>'documented_opt_in'<>'true' or p_payload->>'adult_verified'<>'true'
  then raise exception 'Documented permission and age eligibility are mandatory';end if;
  e:=lower(trim(coalesce(p_payload->>'email','')));
  if e !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Invalid email';end if;
  insert into public.platform_marketing_contacts(email,source,consent_version,opted_in_at,adult_eligibility_confirmed)
   values(e,left(coalesce(p_payload->>'source',''),300),left(coalesce(p_payload->>'consent_version',''),100),
     now(),true)
   on conflict(email) do nothing;
  -- Never re-subscribe a suppressed address through another import.
 elsif p_action='create_campaign' then
  insert into public.platform_marketing_campaigns(subject,body_text)
   values(left(coalesce(p_payload->>'subject',''),150),left(coalesce(p_payload->>'body_text',''),5000))
   returning id into item;
 elsif p_action='approve_campaign' then
  item:=(p_payload->>'campaign_id')::uuid;
  update public.platform_marketing_campaigns
   set status='approved',reviewed_by=u,approved_at=now()
   where id=item and status='draft';
  if not found then raise exception 'Only draft campaigns may be approved';end if;
  insert into public.platform_marketing_deliveries(campaign_id,contact_id)
   select item,id from public.platform_marketing_contacts
   where suppressed_at is null and adult_eligibility_confirmed
   on conflict do nothing;
 elsif p_action='pause_campaign' then
  item:=(p_payload->>'campaign_id')::uuid;
  update public.platform_marketing_campaigns set status='paused' where id=item;
 else raise exception 'Invalid marketing action';end if;
 insert into public.platform_marketing_events(actor_id,action,target_id)values(u,p_action,item);
 return jsonb_build_object('ok',true,'campaign_id',item);
end $fn$;
revoke all on function public.platform_marketing_admin(text,jsonb) from public,anon;
grant execute on function public.platform_marketing_admin(text,jsonb) to authenticated;
notify pgrst,'reload schema';
