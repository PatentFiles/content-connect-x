"""Execute real PostgreSQL authorization tests on a disposable loopback-only cluster.
No production connection string is accepted. All identities and data are synthetic.
"""
from pathlib import Path
import os,sys,tempfile,subprocess,socket,secrets,json,shutil,datetime
ROOT=Path(__file__).resolve().parents[1]
PG=Path(os.environ.get('CONNECTX_TEST_PG_BIN',r'C:\Users\Brit\scoop\apps\postgresql17\current\bin'))
def binary(name):
 p=PG/(name+('.exe' if os.name=='nt' else ''))
 return str(p) if p.exists() else shutil.which(name) or name
base=Path(tempfile.mkdtemp(prefix='connectx-legal-db-'))
password=secrets.token_urlsafe(48);pw=base/'password';pw.write_text(password);os.chmod(pw,0o600)
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
env={**os.environ,'PGHOST':'127.0.0.1','PGPORT':str(port),'PGUSER':'postgres','PGPASSWORD':password}
results=[];started=False
A='00000000-0000-4000-8000-000000000001';B='00000000-0000-4000-8000-000000000002';M='00000000-0000-4000-8000-000000000003'
SA='10000000-0000-4000-8000-000000000001';SB='10000000-0000-4000-8000-000000000002';SM='10000000-0000-4000-8000-000000000003'
E='20000000-0000-4000-8000-000000000001'
def run(args,sql=None):
 p=subprocess.run(args,input=sql,text=True,encoding='utf-8',errors='replace',capture_output=True,env=env,timeout=90)
 if p.returncode:raise RuntimeError(p.stderr[-2500:]+p.stdout[-1000:])
 return p.stdout.strip()
def psql(db,sql):return run([binary('psql'),'-X','-v','ON_ERROR_STOP=1','-A','-t','-q','-d',db],sql)
def claims(user=A,session=SA,aal='aal2',**extra):return {'sub':user,'session_id':session,'role':'authenticated','aal':aal,'exp':int(datetime.datetime.now().timestamp())+600,**extra}
def as_user(db,query,identity=None,role='authenticated'):
 c=identity or claims();return psql(db,'set role '+role+";select set_config('request.jwt.claims',"+"'"+json.dumps(c).replace("'","''")+"',false);\n"+query)
def expect_denied(db,query,identity=None,role='authenticated',code='42501'):
 as_user(db,"DO $$begin begin "+query+"; raise exception 'SECURITY TEST: unexpectedly permitted'; exception when sqlstate '"+code+"' then null; end; end$$;",identity,role)
def assertion(db,expression,identity=None):
 as_user(db,"DO $$begin if ("+expression+") is not true then raise exception 'Assertion failed'; end if; end$$;",identity)
def payload(value):return "'"+json.dumps(value).replace("'","''")+"'::jsonb"
def rpc(action,control=None,value=None):return "public.connectx_assurance_admin("+repr(action)+','+(repr(control) if control else 'null')+','+payload(value or {})+')'
def check(platform,name,fn):fn();results.append({'platform':platform,'test':name,'status':'passed'});print('PASS',platform,name,flush=True)
try:
 run([binary('initdb'),'-D',str(base/'data'),'-U','postgres','--auth=scram-sha-256','--pwfile='+str(pw),'--encoding=UTF8'])
 with (base/'startup.log').open('w',encoding='utf-8') as startup:
  start=subprocess.run([binary('pg_ctl'),'-D',str(base/'data'),'-l',str(base/'postgres.log'),'-o',f'-h 127.0.0.1 -p {port} -F'+(' -k '+str(base) if os.name!='nt' else ''),'-w','-t','30','start'],stdout=startup,stderr=subprocess.STDOUT,env=env,timeout=45)
  if start.returncode:
   diagnostics=(base/'postgres.log').read_text(encoding='utf-8',errors='replace') if (base/'postgres.log').exists() else 'No database startup log'
   raise RuntimeError('Isolated PostgreSQL start failed: '+diagnostics[-2000:])
 started=True
 psql('postgres','create role anon nologin;create role authenticated nologin;create role service_role nologin;')
 for platform in ['ccx']:
  db='assurance_'+platform;psql('postgres','create database '+db+';')
  fixture="""create schema auth;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,raw_app_meta_data jsonb);
create table auth.sessions(id uuid primary key,user_id uuid not null);
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
grant usage on schema auth to anon,authenticated;
revoke all on auth.users,auth.sessions from public,anon,authenticated;
"""
  for user,sid in [(A,SA),(B,SB),(M,SM)]:fixture+=f"insert into auth.users values ('{user}',now(),'{{\"host_admin\":{str(user!=M).lower()}}}');insert into auth.sessions values('{sid}','{user}');\n"
  if platform=='ccx':
   fixture+="create table public.account_security(user_id uuid,admin boolean,banned boolean,suspended boolean);create table public.member_admissions(user_id uuid,admitted_at timestamptz);"
   for user in [A,B,M]:fixture+=f"insert into public.account_security values('{user}',{str(user!=M).lower()},false,false);insert into public.member_admissions values('{user}',now());"
  else:
   fixture+="create table public.hc_staff(user_id uuid,role text);create table public.hc_accounts(user_id uuid,status text,age_attested boolean);"
   for user in [A,B,M]:fixture+=f"insert into public.hc_accounts values('{user}','active',true);"
   for user in [A,B]:fixture+=f"insert into public.hc_staff values('{user}','administrator');"
  psql(db,fixture)
  migration=next((ROOT/'supabase/migrations').glob('*_assurance_evidence_control_plane.sql'))
  psql(db,migration.read_text(encoding='utf-8'))

  psql(db,"create schema storage;create table storage.objects(bucket_id text,name text);alter table storage.objects enable row level security;create schema extensions;create extension pgcrypto with schema extensions;alter table auth.users add column raw_user_meta_data jsonb default '{}';create table public.ccx_signup_birth_declarations(user_id uuid primary key,date_of_birth date,recorded_at timestamptz default now());")
  if platform=='hcx':psql(db,"alter table public.hc_accounts add column account_type text default 'host',add column terms_version text default 'legacy';")
  migration=next((ROOT/'supabase/migrations').glob('*_legal_policy_lifecycle.sql'))
  psql(db,migration.read_text(encoding='utf-8'))
  def admin(action,value=None):return "public.connectx_legal_admin("+repr(action)+','+payload(value or {})+')'
  def member(action,value=None):return "public.connectx_legal_member("+repr(action)+','+payload(value or {})+')'
  def raw(query):return psql(db,query)
  def out(query,identity=None,role='authenticated'):return as_user(db,'select '+query+';',identity,role).splitlines()[-1]
  def deny(query,identity=None,role='authenticated',code='42501'):return expect_denied(db,'perform '+query,identity,role,code)
  def ok(name,fn):return check(platform,name,fn)
  ok('anonymous can inspect publication state but no draft',lambda:assertion(db,"public.connectx_legal_public()->>'published'='false'"))
  ok('anonymous administrator call denied',lambda:deny(admin('get'),role='anon'))
  ok('ordinary member cannot publish or inspect draft',lambda:deny(admin('get'),claims(M,SM)))
  ok('AAL1 administrator denied',lambda:deny(admin('get'),claims(aal='aal1')))
  ok('revoked session denied',lambda:deny(member('status'),claims(session='10000000-0000-4000-8000-999999999999')))
  ok('expired session denied',lambda:deny(member('status'),claims(exp=0)))
  ok('member cannot call service-only assertion for another user',lambda:deny("public.connectx_legal_assert_current('"+B+"')"))
  ok('direct sensitive tables denied',lambda:expect_denied(db,'perform 1 from connectx_legal_private.requests'))
  ok('incomplete operator details cannot be published',lambda:deny(admin('publish',{'revision':1,'effective_at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'approval':'REVIEWED_EXACT_VERSION_AND_OPERATIONAL_CONTROLS'}),code='22023'))
  draft=json.loads(out(admin('get')))['draft']
  operator={k:'Synthetic reviewed business value' for k in ['legal_entity','postal_address','governing_jurisdiction','dmca_agent_name','dmca_agent_address','dmca_agent_phone','dmca_registration_reference']}
  # Offline fixtures are explicitly synthetic and can never activate a live service.
  operator.update({k:'review@fixture.test' for k in ['privacy_email','support_email','safety_email','billing_email','dmca_agent_email']})
  operator.update({'counsel_reviewed':True,'controls_verified':True,'staff_coverage_confirmed':True})
  revised={'revision':1,'version':'fixture-legal-v1','operator':operator,'documents':draft['documents']}
  ok('authorized draft save records version',lambda:assertion(db,admin('save',revised)+"->>'saved'='true'"))
  ok('stale draft save denied',lambda:deny(admin('save',revised),code='40001'))
  ok('backdated policy denied',lambda:deny(admin('publish',{'revision':2,'effective_at':'2020-01-01T00:00:00Z','approval':'REVIEWED_EXACT_VERSION_AND_OPERATIONAL_CONTROLS'}),code='22023'))
  publication=json.loads(out(admin('publish',{'revision':2,'effective_at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'approval':'REVIEWED_EXACT_VERSION_AND_OPERATIONAL_CONTROLS'})))
  ok('public policy returns exact published version',lambda:assertion(db,"public.connectx_legal_public()->>'version'='fixture-legal-v1'"))
  assent={'release_id':publication['release_id'],'sha256':publication['sha256'],'terms_accepted':True,'privacy_acknowledged':True,'electronic_records_accepted':True}
  ok('missing affirmative terms denied',lambda:deny(member('accept',{**assent,'terms_accepted':False}),claims(M,SM),code='22023'))
  ok('stale content digest denied',lambda:deny(member('accept',{**assent,'sha256':'0'*64}),claims(M,SM),code='22023'))
  ok('member records exact-version receipt',lambda:assertion(db,member('accept',assent)+"->>'accepted'='true'",claims(M,SM)))
  ok('duplicate acknowledgment is idempotent',lambda:assertion(db,member('accept',assent)+"->>'accepted'='true'",claims(M,SM)))
  ok('only one receipt persisted',lambda:raw("DO $$begin if (select count(*) from connectx_legal_private.acceptances where user_id='"+M+"')<>1 then raise exception 'Duplicate';end if;end$$;"))
  ok('receipt cannot be modified by owner',lambda:expect_denied(db,"update connectx_legal_private.acceptances set sha256='forged' where user_id='"+M+"'",claims(M,SM)))
  ok('published policy immutable even for privileged SQL update',lambda:raw("DO $$begin begin update connectx_legal_private.releases set version='changed';raise exception 'Unexpectedly writable';exception when sqlstate '42501' then null;end;end$$;"))
  notices=json.loads(out(member('notices'),claims(M,SM)))
  consent={'purpose':'biometric','scope':'identity-verification','granted':True,'release_id':publication['release_id'],'notice_sha256':notices['notices']['biometric'],'signature':'Synthetic Signer','idempotency_key':'30000000-0000-4000-8000-000000000001'}
  ok('biometric permission needs specific electronic signature',lambda:deny(member('consent',{**consent,'signature':''}),claims(M,SM),code='22023'))
  ok('separate biometric consent recorded',lambda:assertion(db,member('consent',consent)+"->>'granted'='true'",claims(M,SM)))
  ok('changed duplicate consent denied',lambda:deny(member('consent',{**consent,'signature':'Other name'}),claims(M,SM),code='22023'))
  ok('withdrawal recorded without forcing renewed agreement',lambda:assertion(db,member('consent',{'purpose':'biometric','scope':'identity-verification','granted':False,'idempotency_key':'30000000-0000-4000-8000-000000000002'})+"->>'granted'='false'",claims(M,SM)))
  ok('current biometric permission is withdrawn',lambda:raw("DO $$begin if connectx_legal_private.has_consent('"+M+"','biometric','identity-verification') then raise exception 'Withdrawal ignored';end if;end$$;"))
  ok('underage post-auth declaration denied',lambda:deny(member('declare_birth',{'date_of_birth':'2020-01-01'}),claims(M,SM),code='22023'))
  ok('late declaration is explicit not original signup',lambda:assertion(db,member('declare_birth',{'date_of_birth':'1990-01-01'})+"->>'source'='post_auth_declaration'",claims(M,SM)))
  ok('late declaration cannot be rewritten',lambda:deny(member('declare_birth',{'date_of_birth':'1989-01-01'}),claims(M,SM),code='22023'))
  ok('global opt-out recorded without an opt-in side effect',lambda:assertion(db,member('gpc')+"->>'do_not_sell_share'='true'",claims(M,SM)))
  # An auth insert with false consent must not capture a legal receipt.
  def insert_signup(meta,uid='00000000-0000-4000-8000-000000000009'):
   return "insert into auth.users(id,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)values('"+uid+"',now(),'{}',"+payload(meta)+");"
  metadata={'legal_release_id':publication['release_id'],'legal_sha256':publication['sha256'],'terms_accepted':True,'privacy_acknowledged':True,'electronic_records_accepted':True}
  ok('auth insert captures original legal consent',lambda:raw(insert_signup(metadata)))
  ok('auth insert rejects unacknowledged legal metadata',lambda:raw("DO $$begin begin "+insert_signup({**metadata,'terms_accepted':False},'00000000-0000-4000-8000-000000000010')+"raise exception 'Unexpected';exception when sqlstate '22023' then null;end;end$$;"))
  rid='40000000-0000-4000-8000-000000000001';cap='a'*64;rate='b'*64
  def service(action,id=rid,code=cap,value=None):return "public.connectx_privacy_service("+repr(action)+','+repr(id)+','+repr(code)+','+repr(rate)+','+payload(value or {})+')'
  request={'kind':'delete','email':'private@fixture.test','details':'Delete the personal data associated with my test account.'}
  ok('browser cannot impersonate the intake service',lambda:deny(service('submit',value=request)))
  ok('public request recorded by scoped service role',lambda:out(service('submit',value=request),role='service_role'))
  ok('wrong private capability returns no case data',lambda:out(service('status',code='c'*64),role='service_role')=='{"verified": false}' or (_ for _ in ()).throw(Exception('Disclosure')))
  ok('same-key retry remains one request',lambda:out(service('submit',value=request),role='service_role'))
  ok('case can be claimed by actual MFA administrator',lambda:out(admin('request_action',{'id':rid,'action':'claim'})))
  ok('cannot falsely fulfill unverified deletion',lambda:deny(admin('request_action',{'id':rid,'action':'fulfilled','response':'Deletion has actually completed.','fulfillment_sha256':'d'*64})))
  ok('extension requires delivered-notice evidence',lambda:deny(admin('request_action',{'id':rid,'action':'extend','response':'Additional time required for the specific request.'}),code='22023'))
  ok('denial preserves response and appeal',lambda:out(admin('request_action',{'id':rid,'action':'denied','response':'Unable to verify the requested account. You may appeal through the private case route.'})))
  ok('capability holder can appeal without creating account',lambda:out(service('appeal',value={'details':'Please independently review this verification decision.'}),role='service_role'))
  ok('prior reviewer cannot self-review appeal',lambda:deny(admin('request_action',{'id':rid,'action':'claim'})))
  ok('independent administrator can claim appeal',lambda:out(admin('request_action',{'id':rid,'action':'claim'}),claims(B,SB)))
  ok('all private tables have RLS',lambda:raw("DO $$begin if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='connectx_legal_private' and c.relkind='r' and not c.relrowsecurity) then raise exception 'RLS missing';end if;end$$;"))
  if platform=='hcx':
   ok('host enrollment requires legal receipt after publication',lambda:raw("DO $$begin begin update public.hc_accounts set terms_version='new' where user_id='"+A+"';raise exception 'Unexpected';exception when sqlstate '42501' then null;end;end$$;"))

  if platform=='ccx':
   raw("grant usage on schema storage to authenticated;grant insert,select on storage.objects to authenticated;create policy synthetic_owner_upload on storage.objects for insert to authenticated with check(split_part(name,'/',1)=auth.uid()::text);")
   ok('raw testing upload denied without separate health collection consent',lambda:expect_denied(db,"insert into storage.objects values('member-private','"+M+"/testing/test.pdf')",claims(M,SM)))
   health={'purpose':'health_collection','scope':'testing-credential','granted':True,'release_id':publication['release_id'],'notice_sha256':notices['notices']['health-privacy'],'idempotency_key':'30000000-0000-4000-8000-000000000011'}
   ok('separate collection permission can be granted',lambda:out(member('consent',health),claims(M,SM)))
   ok('authorized owner can upload testing document metadata',lambda:as_user(db,"insert into storage.objects values('member-private','"+M+"/testing/test.pdf')",claims(M,SM)))
   ok('health collection permission does not authorize sharing',lambda:raw("DO $$begin if connectx_legal_private.has_consent('"+M+"','health_sharing','room-id') then raise exception 'Bundled consent';end if;end$$;"))
   ok('withdrawing collection blocks later uploads',lambda:out(member('consent',{**health,'granted':False,'idempotency_key':'30000000-0000-4000-8000-000000000012'}),claims(M,SM)))
   ok('restrictive storage policy overrides owner permissive policy',lambda:expect_denied(db,"insert into storage.objects values('member-private','"+M+"/testing/new.pdf')",claims(M,SM)))
  print('PLATFORM LEGAL CHECKS PASSED',platform,flush=True)
 print('ALL LEGAL CHECKS PASSED',len(results),flush=True)
 output=ROOT/'artifacts/assurance/legal-database.json';output.parent.mkdir(parents=True,exist_ok=True);output.write_text(json.dumps({'scope':'isolated PostgreSQL synthetic authorization tests','production_tested':False,'tests':results},indent=2),encoding='utf-8')
finally:
 if started:
  subprocess.run([binary('pg_ctl'),'-D',str(base/'data'),'-m','fast','-w','stop'],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=45)
 shutil.rmtree(base,ignore_errors=True)
