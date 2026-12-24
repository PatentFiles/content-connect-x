-- Copyright compliance case actions. Database-enforced access restrictions and reviewed
-- repeat-infringer handling; never remove content on an unreviewed public allegation.
-- Apply only after the trust intake, MFA triage and media-gateway foundations.
create table if not exists public.ccx_copyright_media_holds (
  media_id uuid primary key references public.member_media_assets(id) on delete restrict,
  case_id uuid not null references public.ccx_trust_requests(id),
  owner_id uuid not null references auth.users(id),
  previous_status text not null check(previous_status in ('approved','pending','hidden','rejected')),
  state text not null default 'active' check(state in ('active','court_action','restored')),
  removed_at timestamptz not null default now(),
  counter_received_at timestamptz,
  claimant_notified_at timestamptz,
  eligible_restore_at timestamptz,
  court_action_at timestamptz,
  restored_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists ccx_copyright_media_holds_case_idx on public.ccx_copyright_media_holds(case_id);
create table if not exists public.ccx_copyright_strikes (
  case_id uuid primary key references public.ccx_trust_requests(id),
  media_id uuid not null references public.member_media_assets(id),
  owner_id uuid not null references auth.users(id),
  confirmed_at timestamptz not null default now(),
  confirmed_by uuid not null references auth.users(id),
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id),
  reason text not null check(length(reason) between 10 and 2000)
);
create index if not exists ccx_copyright_strikes_owner_idx on public.ccx_copyright_strikes(owner_id) where revoked_at is null;
create table if not exists public.ccx_copyright_audit (
  id bigint generated always as identity primary key,
  case_id uuid not null references public.ccx_trust_requests(id),
  media_id uuid references public.member_media_assets(id),
  actor_id uuid not null references auth.users(id),
  action text not null,
  note text not null,
  occurred_at timestamptz not null default now()
);
create index if not exists ccx_copyright_audit_case_idx on public.ccx_copyright_audit(case_id,occurred_at);
alter table public.ccx_copyright_media_holds enable row level security;
alter table public.ccx_copyright_strikes enable row level security;
alter table public.ccx_copyright_audit enable row level security;
revoke all on public.ccx_copyright_media_holds,public.ccx_copyright_strikes,public.ccx_copyright_audit from public,anon,authenticated;
grant select,insert,update on public.ccx_copyright_media_holds to service_role;
grant select,insert,update on public.ccx_copyright_strikes to service_role;
grant select,insert on public.ccx_copyright_audit to service_role;

-- Even an asset owner or another privileged media action cannot republish an active hold.
create or replace function ccx_workspace_private.ccx_copyright_block_republication()
returns trigger language plpgsql set search_path='' as $$
begin
 if new.status='approved' and exists(
  select 1 from public.ccx_copyright_media_holds h
  where h.media_id=new.id and h.state in ('active','court_action')
 ) then raise exception 'Copyright hold prevents publication' using errcode='42501'; end if;
 return new;
end $$;
drop trigger if exists ccx_copyright_publication_guard on public.member_media_assets;
create trigger ccx_copyright_publication_guard before insert or update of status
 on public.member_media_assets for each row
 execute function ccx_workspace_private.ccx_copyright_block_republication();
revoke all on function ccx_workspace_private.ccx_copyright_block_republication() from public,anon,authenticated;

-- An append-only audit trail prevents revising historic takedown decisions.
create or replace function ccx_workspace_private.ccx_copyright_audit_immutable()
returns trigger language plpgsql set search_path='' as $$
begin raise exception 'Copyright audit history is immutable'; end $$;
create trigger ccx_copyright_audit_immutable before update or delete on public.ccx_copyright_audit
for each row execute function ccx_workspace_private.ccx_copyright_audit_immutable();
revoke all on function ccx_workspace_private.ccx_copyright_audit_immutable() from public,anon,authenticated;

-- Dedicated authenticated staff workflow. No public report can invoke a takedown.
-- NOTE: Restoration requires claimant notification to be attested and the statutory
-- 10 BUSINESS day minimum. Business days here exclude weekends; counsel must account
-- for applicable holidays and determine legal validity / jurisdiction before action.
create or replace function ccx_workspace_private.ccx_copyright_case_action(
 p_case uuid,p_action text,p_media uuid default null,p_note text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid();
 item public.ccx_trust_requests;
 asset public.member_media_assets;
 hold_row public.ccx_copyright_media_holds;
 active_strikes integer;
 date_cursor date;
 business_days integer;
 eligible_date date;
begin
 if u is null or coalesce(auth.jwt()->>'aal','')<>'aal2'
   or not exists(select 1 from public.account_security s where s.user_id=u and s.admin and not s.banned and not s.suspended)
 then raise exception 'MFA-authenticated administrator required' using errcode='42501'; end if;
 if p_action not in ('takedown','counter_verified','claimant_notified','court_action','restore','confirm_strike','reverse_strike','dismiss')
   or p_note is null or length(trim(p_note))<20 or length(p_note)>2000
 then raise exception 'Action and detailed review note required' using errcode='22023'; end if;
 select * into item from public.ccx_trust_requests where id=p_case for update;
 if not found or item.kind<>'copyright' then raise exception 'Copyright case unavailable' using errcode='22023'; end if;
 if item.assigned_reviewer_id is distinct from u
 then raise exception 'Claim this case before taking action' using errcode='42501'; end if;
 if p_action='dismiss' then
   if exists(select 1 from public.ccx_copyright_media_holds where case_id=p_case and state<>'restored')
    then raise exception 'Cannot dismiss an active copyright hold'; end if;
   update public.ccx_trust_requests set status='resolved',reviewed_at=now(),resolution_note=left(trim(p_note),2000) where id=p_case;
   insert into public.ccx_copyright_audit(case_id,actor_id,action,note) values(p_case,u,p_action,p_note);
   return jsonb_build_object('ok',true,'status','dismissed');
 end if;
 if p_action='takedown' then
   if p_media is null then raise exception 'Select exact media to restrict'; end if;
   select * into asset from public.member_media_assets where id=p_media for update;
   if not found then raise exception 'Media not found'; end if;
   if exists(select 1 from public.ccx_copyright_media_holds where media_id=p_media and state<>'restored')
    then raise exception 'Media already subject to copyright hold'; end if;
   if exists(select 1 from public.ccx_copyright_media_holds where media_id=p_media)
    then raise exception 'Previously restored media requires independent escalation'; end if;
   insert into public.ccx_copyright_media_holds(media_id,case_id,owner_id,previous_status)
     values(asset.id,p_case,asset.owner_id,asset.status);
   update public.member_media_assets set status='hidden' where id=p_media;
   -- Reposted copies stop displaying immediately. Never delete the original
   -- evidence or overwrite external-party rights records.
   update public.community_posts set hidden_at=now()
     where id in (select post_id from public.ccx_gallery_reposts where media_id=p_media)
       and hidden_at is null;
   update public.ccx_trust_requests set status='action_required' where id=p_case;
   insert into public.ccx_copyright_audit(case_id,media_id,actor_id,action,note)
   values(p_case,p_media,u,p_action,p_note);
   return jsonb_build_object('ok',true,'status','hidden','owner_id',asset.owner_id);
 end if;
 select * into hold_row from public.ccx_copyright_media_holds where case_id=p_case for update;
 if not found then raise exception 'Take down and document the affected media first'; end if;
 if p_media is not null and p_media<>hold_row.media_id then raise exception 'Case media mismatch'; end if;
 if p_action='counter_verified' then
   if hold_row.state<>'active' or hold_row.counter_received_at is not null
    then raise exception 'Counter-notice already recorded or restricted'; end if;
   -- Calculate the date after ten weekdays, excluding weekends. Staff must
   -- account for federal holidays in any final deadline determination.
   date_cursor:=(now() at time zone 'UTC')::date;
   business_days:=0;
   while business_days<10 loop
    date_cursor:=date_cursor+1;
    if extract(isodow from date_cursor)<6 then business_days:=business_days+1; end if;
   end loop;
   update public.ccx_copyright_media_holds set counter_received_at=now(),
     eligible_restore_at=date_cursor::timestamptz,updated_at=now() where media_id=hold_row.media_id;
 elsif p_action='claimant_notified' then
   if hold_row.counter_received_at is null then raise exception 'Verified counter-notice required first'; end if;
   update public.ccx_copyright_media_holds set claimant_notified_at=now(),updated_at=now() where media_id=hold_row.media_id;
 elsif p_action='court_action' then
   update public.ccx_copyright_media_holds set state='court_action',court_action_at=now(),updated_at=now() where media_id=hold_row.media_id;
 elsif p_action='restore' then
   if hold_row.state<>'active' or hold_row.counter_received_at is null
      or hold_row.claimant_notified_at is null
      or now()<hold_row.eligible_restore_at then
    raise exception 'Restoration requires verified counter-notice, claimant notification, elapsed waiting period and no court action'; end if;
   update public.ccx_copyright_media_holds set state='restored',restored_at=now(),updated_at=now() where media_id=hold_row.media_id;
   update public.member_media_assets set status=case when hold_row.previous_status='approved' then 'approved' else hold_row.previous_status end
     where id=hold_row.media_id;
   update public.ccx_trust_requests set status='resolved',reviewed_at=now(),resolution_note=left(trim(p_note),2000) where id=p_case;
 elsif p_action='confirm_strike' then
   if hold_row.state='restored' then raise exception 'Restored case cannot create a strike'; end if;
   insert into public.ccx_copyright_strikes(case_id,media_id,owner_id,confirmed_by,reason)
     values(p_case,hold_row.media_id,hold_row.owner_id,u,trim(p_note))
     on conflict(case_id) do nothing;
   select count(*) into active_strikes from public.ccx_copyright_strikes
     where owner_id=hold_row.owner_id and revoked_at is null;
   if active_strikes>=3 then
     -- Confirmed strikes are distinct, staff-adjudicated cases, not mere reports.
     -- Restrict the account pending final termination/appeal review.
     update public.account_security set suspended=true where user_id=hold_row.owner_id;
   end if;
 elsif p_action='reverse_strike' then
   update public.ccx_copyright_strikes set revoked_at=now(),revoked_by=u
     where case_id=p_case and revoked_at is null;
 end if;
 insert into public.ccx_copyright_audit(case_id,media_id,actor_id,action,note)
 values(p_case,hold_row.media_id,u,p_action,trim(p_note));
 return jsonb_build_object('ok',true,'action',p_action,'media_id',hold_row.media_id,'confirmed_strikes',active_strikes);
end $$;
revoke all on function ccx_workspace_private.ccx_copyright_case_action(uuid,text,uuid,text)
 from public,anon;
grant execute on function ccx_workspace_private.ccx_copyright_case_action(uuid,text,uuid,text) to authenticated;
create or replace function public.ccx_copyright_case_action(
 p_case uuid,p_action text,p_media uuid default null,p_note text default null
) returns jsonb language sql security invoker set search_path='' as $$
 select ccx_workspace_private.ccx_copyright_case_action(p_case,p_action,p_media,p_note);
$$;
revoke all on function public.ccx_copyright_case_action(uuid,text,uuid,text) from public,anon;
grant execute on function public.ccx_copyright_case_action(uuid,text,uuid,text) to authenticated;
-- Safe staff-only summary; never expose complainant identifiers or evidence to public.
create or replace function ccx_workspace_private.ccx_copyright_case_status(p_case uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();item public.ccx_trust_requests;h public.ccx_copyright_media_holds;strikes integer:=0;
begin
 if u is null or coalesce(auth.jwt()->>'aal','')<>'aal2'
 or not exists(select 1 from public.account_security where user_id=u and admin and not banned and not suspended)
 then raise exception 'Administrator MFA required' using errcode='42501';end if;
 select * into item from public.ccx_trust_requests where id=p_case;
 if not found or item.kind<>'copyright' then raise exception 'Case unavailable';end if;
 select * into h from public.ccx_copyright_media_holds where case_id=p_case limit 1;
 if h.media_id is not null then
 select count(*) into strikes from public.ccx_copyright_strikes
 where owner_id=h.owner_id and revoked_at is null;
 end if;
 insert into public.ccx_trust_request_events(request_id,actor_id,action)
 values(p_case,u,'copyright_status_viewed');
 return jsonb_build_object('hold',case when h.media_id is null then null else jsonb_build_object(
 'media_id',h.media_id,'state',h.state,'removed_at',h.removed_at,'counter_received_at',h.counter_received_at,
 'claimant_notified_at',h.claimant_notified_at,'eligible_restore_at',h.eligible_restore_at,
 'court_action_at',h.court_action_at,'restored_at',h.restored_at)end,
 'strikes',strikes,'assigned_to_me',item.assigned_reviewer_id=u);
end $$;
revoke all on function ccx_workspace_private.ccx_copyright_case_status(uuid) from public,anon;
grant execute on function ccx_workspace_private.ccx_copyright_case_status(uuid) to authenticated;
create or replace function public.ccx_copyright_case_status(p_case uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select ccx_workspace_private.ccx_copyright_case_status(p_case);
$$;
revoke all on function public.ccx_copyright_case_status(uuid) from public,anon;
grant execute on function public.ccx_copyright_case_status(uuid) to authenticated;

notify pgrst,'reload schema';
