-- Metadata-only audit control plane. No customer documents or secrets belong here.
-- Brand-specific authorization below is deliberately independent in each database.
begin;
create schema if not exists connectx_assurance_private;
revoke all on schema connectx_assurance_private from public,anon,authenticated;
create table connectx_assurance_private.controls (
 id text primary key check(id ~ '^[A-Z]+-[0-9]{2}$'),
 title text not null, domain text not null, criteria text[] not null,
 cadence_days integer not null check(cadence_days between 1 and 730),
 suggested_owner text not null, owner_id uuid, version integer not null default 1,
 evidence_required text not null, updated_at timestamptz not null default now()
);
create table connectx_assurance_private.evidence (
 id uuid primary key, control_id text not null references connectx_assurance_private.controls(id),
 submitted_by uuid not null, kind text not null check(kind in ('ci','configuration','access_review','restore','policy','incident','vendor','penetration_test','operator')),
 title text not null check(length(title) between 3 and 160),
 sha256 text not null check(sha256 ~ '^[a-f0-9]{64}$'),
 locator text not null check(length(locator) between 10 and 1000),
 collected_at timestamptz not null, expires_at timestamptz not null,
 created_at timestamptz not null default now()
);
create index assurance_evidence_control_time on connectx_assurance_private.evidence(control_id,created_at desc);
create table connectx_assurance_private.reviews (
 id uuid primary key default gen_random_uuid(), evidence_id uuid not null unique references connectx_assurance_private.evidence(id),
 reviewer_id uuid not null, decision text not null check(decision in ('accepted','rejected')),
 note text not null check(length(note) between 3 and 1000), reviewed_at timestamptz not null default now()
);
create table connectx_assurance_private.events (
 id bigint generated always as identity primary key, actor_id uuid not null,
 action text not null, control_id text, evidence_id uuid, recorded_at timestamptz not null default now()
);
create index assurance_events_time on connectx_assurance_private.events(recorded_at desc);
alter table connectx_assurance_private.controls enable row level security;
alter table connectx_assurance_private.evidence enable row level security;
alter table connectx_assurance_private.reviews enable row level security;
alter table connectx_assurance_private.events enable row level security;
revoke all on all tables in schema connectx_assurance_private from public,anon,authenticated;
revoke all on all sequences in schema connectx_assurance_private from public,anon,authenticated;
create function connectx_assurance_private.immutable() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'Audit evidence and decisions are append-only' using errcode='42501'; end; $$;
create trigger assurance_evidence_immutable before update or delete on connectx_assurance_private.evidence for each row execute function connectx_assurance_private.immutable();
create trigger assurance_reviews_immutable before update or delete on connectx_assurance_private.reviews for each row execute function connectx_assurance_private.immutable();
create trigger assurance_events_immutable before update or delete on connectx_assurance_private.events for each row execute function connectx_assurance_private.immutable();
create function connectx_assurance_private.eligible_admin(p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from public.account_security s join public.member_admissions m on m.user_id=s.user_id
  where s.user_id=p_user and s.admin=true and s.banned=false and s.suspended=false and m.admitted_at is not null);
$$;
create function connectx_assurance_private.api(p_action text,p_control_id text default null,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); claims jsonb:=auth.jwt(); sid uuid;
 item connectx_assurance_private.controls%rowtype;
 proof connectx_assurance_private.evidence%rowtype;
 request_id uuid; who uuid; collected timestamptz; result jsonb; rows jsonb;
begin
 if u is null or claims->>'role' is distinct from 'authenticated' or claims->>'aal' is distinct from 'aal2'
  or not connectx_assurance_private.eligible_admin(u) then
  raise exception 'Active administrator and two-factor authentication required' using errcode='42501';
 end if;
 begin sid:=(claims->>'session_id')::uuid; exception when others then sid:=null; end;
 if sid is null or not exists(select 1 from auth.sessions s where s.id=sid and s.user_id=u) then
  raise exception 'Active administrator session required' using errcode='42501';
 end if;
 if coalesce((claims->>'exp')::numeric,0)<=extract(epoch from now()) then
  raise exception 'Session expired' using errcode='42501';
 end if;
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>8192 then
  raise exception 'Invalid request' using errcode='22023';
 end if;
 if p_action in ('list','export') then
  select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'title',c.title,'domain',c.domain,'criteria',c.criteria,
   'cadence_days',c.cadence_days,'suggested_owner',c.suggested_owner,'owner_id',c.owner_id,'version',c.version,
   'evidence_required',c.evidence_required,'review_state',case when exists(
    select 1 from connectx_assurance_private.evidence e join connectx_assurance_private.reviews r on r.evidence_id=e.id
    where e.control_id=c.id and r.decision='accepted' and e.expires_at>now()) then 'evidence_accepted' else 'needs_evidence' end) order by c.id),'[]'::jsonb)
   into rows from connectx_assurance_private.controls c;
  select jsonb_build_object('platform','ccx','schema',1,'checked_at',now(),'actor_id',u,'controls',rows,
   'evidence',coalesce((select jsonb_agg(to_jsonb(q)) from (select e.*,r.decision,r.reviewer_id,r.reviewed_at,r.note
     from connectx_assurance_private.evidence e left join connectx_assurance_private.reviews r on r.evidence_id=e.id order by e.created_at desc limit 500) q),'[]'::jsonb),
   'events',coalesce((select jsonb_agg(to_jsonb(q)) from (select * from connectx_assurance_private.events order by id desc limit 100) q),'[]'::jsonb),
   'evidence_limit',500,'event_limit',100,'certification',null) into result;
  insert into connectx_assurance_private.events(actor_id,action) values(u,'assurance_'||p_action);
  return result;
 end if;
 select * into item from connectx_assurance_private.controls where id=p_control_id for update;
 if not found then raise exception 'Unknown control' using errcode='22023'; end if;
 if p_action='assign_owner' then
  if coalesce((p_payload->>'expected_version')::integer,0)<>item.version then raise exception 'Control changed; reload before saving' using errcode='40001'; end if;
  who:=(p_payload->>'owner_id')::uuid;
  if who is null or not connectx_assurance_private.eligible_admin(who) then raise exception 'Owner must be an active platform administrator' using errcode='22023'; end if;
  update connectx_assurance_private.controls set owner_id=who,version=version+1,updated_at=now() where id=item.id;
  insert into connectx_assurance_private.events(actor_id,action,control_id) values(u,'assurance_owner_assigned',item.id);
  return jsonb_build_object('saved',true);
 elsif p_action='submit_evidence' then
  request_id:=(p_payload->>'request_id')::uuid;
  if request_id is null or p_payload->>'kind' not in ('ci','configuration','access_review','restore','policy','incident','vendor','penetration_test','operator')
   or length(trim(coalesce(p_payload->>'title',''))) not between 3 and 160
   or coalesce(p_payload->>'sha256','') !~ '^[a-f0-9]{64}$'
   or coalesce(p_payload->>'locator','') !~ '^https://(github\.com/PatentFiles/[A-Za-z0-9_.-]+/(actions/runs/[0-9]+|blob/[a-f0-9]{40}/[A-Za-z0-9_./-]+)|drive\.google\.com/file/d/[A-Za-z0-9_-]+(/view)?)$' then
   raise exception 'Provide an artifact digest and an approved credential-free evidence reference' using errcode='22023';
  end if;
  collected:=(p_payload->>'collected_at')::timestamptz;
  if collected is null or collected>now()+interval '5 minutes' or collected<timestamptz '2000-01-01' then raise exception 'Invalid evidence time' using errcode='22023'; end if;
  select * into proof from connectx_assurance_private.evidence where id=request_id;
  if found then
   if proof.submitted_by<>u or proof.control_id<>item.id or proof.sha256<>p_payload->>'sha256' or proof.locator<>p_payload->>'locator'
    or proof.title<>trim(p_payload->>'title') or proof.kind<>p_payload->>'kind' or proof.collected_at<>collected then
    raise exception 'Idempotency key reused with different evidence' using errcode='22023'; end if;
   return jsonb_build_object('saved',true,'id',proof.id,'replayed',true);
  end if;
  insert into connectx_assurance_private.evidence(id,control_id,submitted_by,kind,title,sha256,locator,collected_at,expires_at)
   values(request_id,item.id,u,p_payload->>'kind',trim(p_payload->>'title'),p_payload->>'sha256',p_payload->>'locator',collected,collected+make_interval(days=>item.cadence_days));
  insert into connectx_assurance_private.events(actor_id,action,control_id,evidence_id) values(u,'assurance_evidence_submitted',item.id,request_id);
  return jsonb_build_object('saved',true,'id',request_id);
 elsif p_action='review_evidence' then
  select * into proof from connectx_assurance_private.evidence where id=(p_payload->>'evidence_id')::uuid and control_id=item.id for update;
  if not found then raise exception 'Evidence not found' using errcode='22023'; end if;
  if proof.submitted_by=u then raise exception 'Evidence requires a different authorized reviewer' using errcode='42501'; end if;
  if p_payload->>'decision' not in ('accepted','rejected') or length(trim(coalesce(p_payload->>'note',''))) not between 3 and 1000 then
   raise exception 'Review decision and rationale required' using errcode='22023'; end if;
  if p_payload->>'decision'='accepted' and proof.expires_at<=now() then raise exception 'Evidence expired; submit a fresh artifact' using errcode='22023'; end if;
  insert into connectx_assurance_private.reviews(evidence_id,reviewer_id,decision,note) values(proof.id,u,p_payload->>'decision',trim(p_payload->>'note'));
  insert into connectx_assurance_private.events(actor_id,action,control_id,evidence_id) values(u,'assurance_evidence_reviewed',item.id,proof.id);
  return jsonb_build_object('saved',true);
 end if;
 raise exception 'Unsupported action' using errcode='22023';
end;
$$;
create function public.connectx_assurance_admin(p_action text,p_control_id text default null,p_payload jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select connectx_assurance_private.api(p_action,p_control_id,p_payload);
$$;
revoke all on all functions in schema connectx_assurance_private from public,anon,authenticated;
revoke all on function public.connectx_assurance_admin(text,text,jsonb) from public,anon;
grant usage on schema connectx_assurance_private to authenticated;
grant execute on function connectx_assurance_private.api(text,text,jsonb) to authenticated;
grant execute on function public.connectx_assurance_admin(text,text,jsonb) to authenticated;
insert into connectx_assurance_private.controls(id,title,domain,criteria,cadence_days,suggested_owner,evidence_required) values
('GOV-01','Operating entity, system scope and policy approval','Governance',array['CC1','CC2'],365,'Executive owner','Approved legal-entity and service-scope record; named control owners; signed policy versions.'),
('GOV-02','Risk register and treatment decisions','Governance',array['CC3','CC4'],90,'Security owner','Dated risk assessment with likelihood, impact, mitigation, residual risk and accountable acceptance.'),
('IAM-01','Privileged MFA and session revocation','Access',array['CC6'],90,'Security owner','Independent administrator/member denial tests; AAL2 enforcement; revoked sessions and suspended staff rejected.'),
('IAM-02','Least privilege and access recertification','Access',array['CC6'],90,'Operations owner','Joiner/mover/leaver records; production and vendor-access inventory; independently reviewed access list.'),
('DATA-01','Data inventory, purposes and cross-platform isolation','Privacy',array['CC2','C1','P3'],90,'Privacy owner','Current data-flow inventory, sensitive-data classification, purpose and processor records for each platform.'),
('DATA-02','Versioned notices and sensitive-data consent','Privacy',array['P1','P2','P3'],90,'Privacy owner','Exact notice versions and acceptance evidence; separate biometric notice/release; withdrawal path and non-coercive choices.'),
('DATA-03','Retention, deletion and scoped legal holds','Privacy',array['C1','P4'],90,'Privacy owner','Per-class retention approvals; successful deletion job evidence; legal-hold authorization/expiry; backup deletion-replay tests.'),
('DATA-04','Consumer rights and privacy preference handling','Privacy',array['P5','P6','P8'],90,'Privacy owner','Proportionate rights-request verification, response deadlines, appeals, opt-out/GPC behavior where applicable and outcome evidence.'),
('APP-01','Reviewed changes and traceable production releases','Engineering',array['CC8'],30,'Engineering owner','Reviewed PR, commit-bound test receipt, deployment revision, approval and rollback evidence.'),
('APP-02','Dependency, secret and software-license controls','Engineering',array['CC7','CC8'],30,'Engineering owner','Lockfile, component inventory/SBOM, scanner output, remediation and third-party license review.'),
('APP-03','Authorization and private-storage boundaries','Engineering',array['CC6','CC7'],90,'Security owner','Real-account cross-user/cross-brand denial tests, RLS/grants inventory and expiring private-object access tests.'),
('OPS-01','Monitoring, incident response and escalation','Operations',array['CC7'],90,'Operations owner','Alert delivery, named on-call coverage, incident exercise, breach assessment and retained incident timeline.'),
('OPS-02','Independent penetration testing and remediation','Operations',array['CC4','CC7'],365,'Security owner','Independent scope and report, tracked findings, retest and justified residual-risk acceptance.'),
('REC-01','Encrypted backups and independently recoverable keys','Recovery',array['A1','C1'],30,'Operations owner','Actual encrypted snapshot IDs, monitored completion, separate key escrow, restricted access and integrity results.'),
('REC-02','Isolated database and private-object restoration','Recovery',array['A1'],90,'Operations owner','Full restore evidence: database, object bytes, Auth, permissions, deletion replay, disabled external side effects, application checks and measured RPO/RTO.'),
('VND-01','Vendor due diligence and service agreements','Governance',array['CC9','P6'],365,'Executive owner','Vendor inventory, approved contracts/DPAs, security reports, subprocessor and payment-merchant approval records.'),
('PAY-01','Payment and signature reconciliation','Commerce',array['PI1','CC6'],90,'Finance operations owner','Provider-backed success/failure/replay/refund/cancellation tests; signed PDF/certificate integrity and ledger reconciliation.'),
('SAFE-01','Age, identity and impersonation controls','Safety',array['CC6','CC7'],90,'Safety owner','Underage, mismatch, spoof, duplicate, expired-ID and manual-review tests; privacy-preserving evidence handling.'),
('SAFE-02','Reports, takedowns, appeals and required escalation','Safety',array['CC7','P8'],90,'Safety owner','Staffed public reporting; actual enforcement and appeal tests; copyright/NCII deadlines; escalation and legally scoped preservation.'),
('EMAIL-01','Promotional consent and unsubscribe suppression','Commerce',array['P2','P6'],90,'Privacy owner','Approved sender identity/postal address; consent-source records; opt-out and suppression tests; transactional/promotional classification.'),
('BCP-01','Capacity, reliability and continuity exercises','Operations',array['A1'],90,'Operations owner','Approved availability objectives, bounded load/soak results, failure drills, capacity alerts and supplier dependency plan.'),
('EXIT-01','Acquisition diligence and intellectual-property chain','Governance',array['CC1','CC9'],365,'Executive owner','Entity/cap-table records, contributor IP assignments, material contracts, open-source licenses, incident history and controlled buyer data-room access.');
commit;
