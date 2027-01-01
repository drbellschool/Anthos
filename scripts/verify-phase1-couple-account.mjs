// Isolated integration: real account HTTP handler -> actual PostgreSQL RPC.
// Auth delivery/verification is simulated; there is NO connection to Supabase.
// The four synthetic legacy rows model two historical pair registrations, one
// phone-verified with two active pilots. No real names, addresses or answers.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createAccountHandler} from "../api/customer-account.mjs";

const container=process.env.PG_CONTAINER;
assert.match(container||"",/^[a-f0-9]{12,64}$/,"Disposable CI PostgreSQL container required");
const sql=(s)=>execFileSync("docker",["exec","-i",container,"psql","-X","-qAt","-v","ON_ERROR_STOP=1","-U","postgres","-d","account_fixture"],{input:s,encoding:"utf8",stdio:["pipe","pipe","pipe"]}).trim();
const lit=x=>"'"+String(x).replaceAll("'","''")+"'";
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const sid=n=>"11111111-1111-4111-8111-"+String(n).padStart(12,"0");
const email=n=>"qa"+n+"@example.test";
const fixtureUsers=[9,10,11];
const origin="https://phase1.example.test";
const env={VERCEL_ENV:"preview",ANTHOS_ACCOUNT_PILOT_ENABLED:"true",ANTHOS_ACCOUNT_SUPABASE_URL:"https://ktkjyrgooylksyhfajyj.supabase.co",ANTHOS_ACCOUNT_SUPABASE_PUBLISHABLE_KEY:"sb_publishable_example123",ANTHOS_ACCOUNT_PILOT_EMAILS:fixtureUsers.map(email).join(",")};
sql(`
create table public.anthos_customer_directory(
 id uuid primary key default gen_random_uuid(), group_id uuid not null, first_name text not null,
 email text not null, auth_user_id uuid, phone_verified_at timestamptz, questionnaire_submitted_at timestamptz
);
alter table public.anthos_customer_directory enable row level security;
grant all on public.anthos_customer_directory to service_role;
create table public.anthos_discovery_pilots(
 id uuid primary key default gen_random_uuid(), group_id uuid not null, pilot_kind text not null,
 customer_ids uuid[] not null, progress jsonb not null, responses jsonb not null, stage int not null,
 revision int not null, retired_at timestamptz
);
alter table public.anthos_discovery_pilots enable row level security;
grant all on public.anthos_discovery_pilots to service_role;
insert into public.anthos_customer_directory(group_id,first_name,email,phone_verified_at,questionnaire_submitted_at)
select g.id,x.name,x.email,case when g.verified then now() end,now()
from (values ('33333333-3333-4333-8333-000000000001'::uuid,false),('33333333-3333-4333-8333-000000000002'::uuid,true)) g(id,verified)
cross join (values ('Spouse A','qa9@example.test'),('Spouse B','qa10@example.test')) x(name,email);
insert into public.anthos_discovery_pilots(group_id,pilot_kind,customer_ids,progress,responses,stage,revision)
select group_id,k.kind,array_agg(id order by id),'[{"fixture":"preserve"}]'::jsonb,'[{"fixture":"private"}]'::jsonb,0,k.revision
from public.anthos_customer_directory cross join (values ('discovery',23),('paraclete',41)) k(kind,revision)
where phone_verified_at is not null group by group_id,k.kind,k.revision;
insert into auth.users(id,email,email_confirmed_at,is_anonymous)
values ${fixtureUsers.map(n=>"("+lit(id(n))+","+lit(email(n))+",now(),false)").join(",")};
insert into auth.sessions(id,user_id,not_after)
values ${fixtureUsers.map(n=>"("+lit(sid(n))+","+lit(id(n))+",now()+interval '1 day')").join(",")};
insert into public.anthos_account_pilot_allowlist(email_hash)
select encode(sha256(convert_to(email,'UTF8')),'hex') from auth.users where email in (${fixtureUsers.map(n=>lit(email(n))).join(",")});
`);
const snapshot=()=>sql(`select jsonb_build_object('contacts',(select jsonb_agg(to_jsonb(c) order by id) from public.anthos_customer_directory c),'pilots',(select jsonb_agg(to_jsonb(p) order by id) from public.anthos_discovery_pilots p));`);
const before=snapshot();
const counts=()=>JSON.parse(sql("select jsonb_build_object('couples',(select count(*) from public.couples),'members',(select count(*) from public.couple_members),'accepted',(select count(*) from public.couple_members where status='accepted'));"));
const initial=counts();
const token=n=>"fixture."+n+".signature";
const json=(body,status=200)=>new Response(JSON.stringify(body),{status});
const requested=new Set();
const fetcher=async(url,o)=>{
 assert.ok(url.startsWith(env.ANTHOS_ACCOUNT_SUPABASE_URL+"/"),"Unexpected destination");
 const body=JSON.parse(o.body),path=new URL(url).pathname;
 if(path==="/auth/v1/otp"){requested.add(body.email);return json({})}
 if(path==="/auth/v1/verify"){
  const n=fixtureUsers.find(n=>email(n)===body.email);
  if(!n||!requested.has(body.email)||body.token!==String(n).padStart(6,"0"))return json({},401);
  requested.delete(body.email);
  return json({access_token:token(n),expires_in:3600});
 }
 const n=fixtureUsers.find(n=>"Bearer "+token(n)===o.headers.Authorization);
 if(!n)return json({code:"42501"},403);
 if(path==="/auth/v1/logout"){sql("delete from auth.sessions where id="+lit(sid(n))+";");return new Response(null,{status:204})}
 assert.equal(path,"/rest/v1/rpc/anthos_customer_account_action");
 const claims=JSON.stringify({role:"authenticated",sub:id(n),session_id:sid(n)});
 try{
  const output=sql("\\set VERBOSITY verbose\nbegin; set local role authenticated; select set_config('request.jwt.claims',"+lit(claims)+",true); select public.anthos_customer_account_action("+lit(body.p_action)+","+lit(JSON.stringify(body.p_payload))+"::jsonb); commit;");
  return json(JSON.parse(output.split("\n").at(-1)));
 }catch(e){
  const code=String(e.stderr||"").match(/ERROR:\s+([0-9A-Z]{5}):/)?.[1];
  if(!code)throw e;
  return json({code},code==="42501"?403:400);
 }
};
const handler=createAccountHandler(env,fetcher);
function client(n){
 let cookie="";
 return {
  async call(action,fields={},expected=200){
   const response=await handler(new Request(origin+"/api/customer-account",{method:"POST",headers:{origin,"content-type":"application/json",...(cookie?{cookie}:{})},body:JSON.stringify({action,...fields})}));
   const data=await response.json();
   assert.equal(response.status,expected,action+" for fixture "+n);
   const set=response.headers.get("set-cookie");
   if(set){assert.match(set,/HttpOnly; Secure; SameSite=Strict/);cookie=set.split(";")[0]}
   return data;
  },
  async login(){
   await this.call("request-code",{email:email(n)});
   const data=await this.call("confirm-code",{email:email(n),code:String(n).padStart(6,"0")});
   assert.equal(data.account.state,"profile-required");
  },
  async profile(name){await this.call("profile",{displayName:name,adult:true,married:true,consent:true,consentVersion:"phase1-private-pilot-v1"})},
  get cookie(){return cookie},
  set cookie(v){cookie=v}
 };
}
const a=client(9),b=client(10),outsider=client(11);
await a.call("status",{},401);
await a.login();await b.login();await outsider.login();
assert.notEqual(a.cookie,b.cookie);
await a.profile("Spouse A");await b.profile("Spouse B");await outsider.profile("Other account");
assert.equal((await a.call("status")).state,"unlinked");
const invite=(await a.call("create-invite",{email:email(10),confirm:true})).invitationCode;
assert.equal((await a.call("status")).state,"awaiting-partner");
await outsider.call("review-invite",{token:invite},409);
await outsider.call("accept-invite",{token:invite,confirm:true},409);
assert.equal((await b.call("review-invite",{token:invite})).inviterName,"Spouse A");
await b.call("accept-invite",{token:invite,confirm:false},409);
await b.call("accept-invite",{token:invite,confirm:true});
for(const [c,partner] of [[a,"Spouse B"],[b,"Spouse A"]]){
 const s=await c.call("status");
 assert.equal(s.state,"linked");assert.equal(s.partnerName,partner);
 assert.equal(s.monthState,"not-assigned");assert.equal(s.customerId,undefined);
 assert.equal(s.progress,undefined);assert.equal(s.responses,undefined);
}
assert.equal((await outsider.call("status")).state,"unlinked");
await b.call("accept-invite",{token:invite,confirm:true},409);
assert.deepEqual(counts(),{couples:initial.couples+1,members:initial.members+2,accepted:initial.accepted+2});
assert.equal(snapshot(),before,"Existing registration and pilot data changed");
const oldCookie=a.cookie;await a.call("sign-out");
a.cookie=oldCookie;await a.call("status",{},401);
assert.equal((await b.call("status")).state,"linked","Sign-out must not revoke the spouse's session");
await b.call("unlink",{confirm:true});
assert.equal((await b.call("status")).state,"unlinked");
assert.deepEqual(counts(),{couples:initial.couples+1,members:initial.members+2,accepted:initial.accepted});
assert.equal(snapshot(),before,"Disconnect changed legacy registration or pilot history");
console.log("PHASE1_COUPLE_ACCOUNT_API_SQL_PASS: separate sessions, mutual consent, outsider/replay rejection, sign-out/disconnect, duplicate CRM + active pilot preservation");
