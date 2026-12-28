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
base=Path(tempfile.mkdtemp(prefix='connectx-assurance-db-',))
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
 as_user(db,"DO $$begin if not ("+expression+") then raise exception 'Assertion failed'; end if; end$$;",identity)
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
 psql('postgres','create role anon nologin;create role authenticated nologin;')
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
  check(platform,'anonymous RPC denied',lambda:expect_denied(db,'perform '+rpc('list'),role='anon'))
  check(platform,'ordinary member denied despite editable metadata',lambda:expect_denied(db,'perform '+rpc('list'),claims(M,SM,user_metadata={'admin':True,'host_admin':True})))
  check(platform,'AAL1 administrator denied',lambda:expect_denied(db,'perform '+rpc('list'),claims(aal='aal1')))
  check(platform,'expired JWT denied',lambda:expect_denied(db,'perform '+rpc('list'),claims(exp=0)))
  check(platform,'revoked/unknown session denied',lambda:expect_denied(db,'perform '+rpc('list'),claims(session='10000000-0000-4000-8000-999999999999')))
  check(platform,'cross-user session denied',lambda:expect_denied(db,'perform '+rpc('list'),claims(session=SB)))
  check(platform,'direct private-table read denied',lambda:expect_denied(db,'perform 1 from connectx_assurance_private.evidence'))
  check(platform,'direct private-table insertion denied',lambda:expect_denied(db,"insert into connectx_assurance_private.events(actor_id,action) values('"+A+"','forged')"))
  check(platform,'live list returns correct platform and 22 controls',lambda:assertion(db,rpc('list')+"->>'platform'='"+platform+"' and jsonb_array_length("+rpc('list')+"->'controls')=22"))
  check(platform,'no initial success or certification invented',lambda:assertion(db,rpc('list')+"->'certification'='null'::jsonb and not exists(select 1 from jsonb_array_elements("+rpc('list')+"->'controls') c where c->>'review_state'='evidence_accepted')"))
  check(platform,'owner assignment recorded',lambda:as_user(db,'select '+rpc('assign_owner','REC-01',{'owner_id':A,'expected_version':1})+';'))
  check(platform,'stale owner update rejected',lambda:expect_denied(db,'perform '+rpc('assign_owner','REC-01',{'owner_id':B,'expected_version':1}),code='40001'))
  collected=datetime.datetime.now(datetime.timezone.utc).isoformat();proof={'request_id':E,'kind':'restore','title':'Synthetic isolated restore evidence','sha256':'a'*64,'locator':'https://github.com/PatentFiles/'+('content-connect-x' if platform=='ccx' else 'host-connect-x')+'/actions/runs/123456','collected_at':collected}
  check(platform,'evidence submission recorded',lambda:as_user(db,'select '+rpc('submit_evidence','REC-01',proof)+';'))
  check(platform,'same-key retry is idempotent',lambda:assertion(db,rpc('submit_evidence','REC-01',proof)+"->>'replayed'='true'"))
  check(platform,'changed same-key payload denied',lambda:expect_denied(db,'perform '+rpc('submit_evidence','REC-01',{**proof,'title':'Different artifact'}),code='22023'))
  check(platform,'credential-bearing URL denied',lambda:expect_denied(db,'perform '+rpc('submit_evidence','REC-01',{**proof,'locator':proof['locator']+'?token=secret'}),code='22023'))
  check(platform,'malicious reference host denied',lambda:expect_denied(db,'perform '+rpc('submit_evidence','REC-01',{**proof,'locator':'https://github.com.evil.invalid/file'}),code='22023'))
  check(platform,'invalid digest denied',lambda:expect_denied(db,'perform '+rpc('submit_evidence','REC-01',{**proof,'sha256':'not-a-digest'}),code='22023'))
  check(platform,'self-approval denied',lambda:expect_denied(db,'perform '+rpc('review_evidence','REC-01',{'evidence_id':E,'decision':'accepted','note':'Reviewed synthetic artifact'})))
  check(platform,'independent review accepted',lambda:as_user(db,'select '+rpc('review_evidence','REC-01',{'evidence_id':E,'decision':'accepted','note':'Independently checked synthetic fixture'})+';',claims(B,SB)))
  check(platform,'independent evidence state derived',lambda:assertion(db,"exists(select 1 from jsonb_array_elements("+rpc('list')+"->'controls') c where c->>'id'='REC-01' and c->>'review_state'='evidence_accepted')"))
  check(platform,'duplicate review cannot overwrite history',lambda:expect_denied(db,'perform '+rpc('review_evidence','REC-01',{'evidence_id':E,'decision':'rejected','note':'Try to overwrite history'}),claims(B,SB),code='23505'))
  for table in ['evidence','reviews','events']:
   check(platform,table+' append-only trigger',lambda table=table:psql(db,"DO $$begin begin delete from connectx_assurance_private."+table+";raise exception 'Deletion wrongly allowed';exception when insufficient_privilege then null;end;end$$;"))
  check(platform,'audited export available',lambda:assertion(db,rpc('export')+"->>'platform'='"+platform+"'"))
  if platform=='ccx':psql(db,f"update public.account_security set suspended=true where user_id='{A}';")
  else:psql(db,f"update public.hc_accounts set status='suspended' where user_id='{A}';")
  check(platform,'suspended administrator loses access immediately',lambda:expect_denied(db,'perform '+rpc('list')))
  check(platform,'all private tables have RLS',lambda:psql(db,"DO $$begin if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='connectx_assurance_private' and c.relkind='r' and not c.relrowsecurity) then raise exception 'RLS absent';end if;end$$;"))
  check(platform,'public API is security invoker',lambda:psql(db,"DO $$begin if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='connectx_assurance_admin' and p.prosecdef) then raise exception 'Unsafe definer wrapper';end if;end$$;"))
 report={'schema':1,'scope':'isolated PostgreSQL authorization fixtures; not deployed Supabase or real browser sessions','database':'PostgreSQL 17','production_tested':False,'generated_at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'tests':results,'passed':len(results)}
 (ROOT/'artifacts/assurance').mkdir(parents=True,exist_ok=True);(ROOT/'artifacts/assurance/assurance-database-results.json').write_text(json.dumps(report,indent=2),encoding='utf-8');print('ALL PASSED',len(results))
finally:
 if started:
  try:run([binary('pg_ctl'),'-D',str(base/'data'),'-m','fast','-w','stop'])
  except Exception as error:print('STOP FAILED for isolated cluster:',str(base),str(error));raise
 shutil.rmtree(base)
