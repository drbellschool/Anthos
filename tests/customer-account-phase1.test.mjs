import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {accountConfig,createAccountHandler} from "../api/customer-account.mjs";
const env={VERCEL_ENV:"preview",ANTHOS_ACCOUNT_PILOT_ENABLED:"true",ANTHOS_ACCOUNT_SUPABASE_URL:"https://ktkjyrgooylksyhfajyj.supabase.co",ANTHOS_ACCOUNT_SUPABASE_PUBLISHABLE_KEY:"sb_publishable_example123",ANTHOS_ACCOUNT_PILOT_EMAILS:"qa1@example.test,qa2@example.test"};
const origin="https://phase1.example.test",jwt="abc.def.ghi",cookie="__Host-anthos-account="+jwt;
const request=(action,payload={},opts={})=>new Request(origin+"/api/customer-account",{method:"POST",headers:{origin,"content-type":"application/json",...(opts.cookie?{cookie:opts.cookie}:{}),...opts.headers},body:JSON.stringify({action,...payload})});
const json=(data,status=200)=>new Response(JSON.stringify(data),{status});
const forbidden=async()=>{throw Error("Unexpected provider request")};
test("account access is off by default and cannot enable against production or a different project",async()=>{
 assert.ok(accountConfig(env));
 for(const change of [{ANTHOS_ACCOUNT_PILOT_ENABLED:"false"},{VERCEL_ENV:"production"},{ANTHOS_ACCOUNT_SUPABASE_URL:"https://kstluxwgrrgdbjyloscb.supabase.co"},{ANTHOS_ACCOUNT_SUPABASE_PUBLISHABLE_KEY:"sb_secret_example"},{ANTHOS_ACCOUNT_PILOT_EMAILS:""}]){
  const h=createAccountHandler({...env,...change},forbidden);
  const r=await h(request("request-code",{email:"qa1@example.test"}));assert.equal(r.status,503);assert.equal((await r.json()).available,false);
 }
});
test("strict same-origin JSON requests and no credentials before login",async()=>{
 const h=createAccountHandler(env,forbidden);
 assert.equal((await h(new Request(origin+"/api/customer-account"))).status,405);
 assert.equal((await h(request("status",{},{headers:{origin:"https://other.example"}}))).status,403);
 assert.equal((await h(request("status",{},{headers:{"content-type":"text/plain"}}))).status,400);
 assert.equal((await h(request("status",{payload:"x".repeat(5000)}))).status,413);
 assert.equal((await h(request("status"))).status,401);
 assert.equal((await h(request("status",{},{cookie:cookie+"; "+cookie}))).status,401);
});
test("one explicit OTP request uses the QA provider only for allowlisted emails and does not reveal allowlist",async()=>{
 const calls=[];const h=createAccountHandler(env,async(url,opts)=>{calls.push({url,body:JSON.parse(opts.body),headers:opts.headers});return json({})});
 const a=await h(request("request-code",{email:"  QA1@EXAMPLE.TEST "}));
 const b=await h(request("request-code",{email:"outsider@example.test"}));
 assert.deepEqual(await a.json(),await b.json());assert.equal(calls.length,1);
 assert.equal(calls[0].url,env.ANTHOS_ACCOUNT_SUPABASE_URL+"/auth/v1/otp");
 assert.deepEqual(calls[0].body,{email:"qa1@example.test",create_user:true});
 assert.equal(calls[0].headers.apikey,env.ANTHOS_ACCOUNT_SUPABASE_PUBLISHABLE_KEY);
});
test("OTP confirmation issues a bounded HttpOnly cookie only after verified account RPC; tokens never in JSON",async()=>{
 const calls=[];const h=createAccountHandler(env,async(url,opts)=>{
  calls.push({url,body:JSON.parse(opts.body),headers:opts.headers});
  if(url.endsWith("/verify"))return json({access_token:jwt,refresh_token:"do-not-return",expires_in:9000});
  return json({ok:true,state:"profile-required"});
 });
 const r=await h(request("confirm-code",{email:"qa1@example.test",code:"123456"}));
 assert.equal(r.status,200);const body=await r.json();assert.deepEqual(body,{ok:true,account:{ok:true,state:"profile-required"}});
 assert.match(r.headers.get("set-cookie"),/^__Host-anthos-account=abc\.def\.ghi; Path=\/; HttpOnly; Secure; SameSite=Strict; Max-Age=3600$/);
 assert.equal(calls[0].body.type,"email");assert.deepEqual(calls[1].body,{p_action:"status",p_payload:{}});
 assert.equal(calls[1].headers.Authorization,"Bearer "+jwt);
 assert.ok(!JSON.stringify(body).includes(jwt));
});
test("DB rejects stale/unverified provider session and no browser cookie is issued",async()=>{
 let n=0;const h=createAccountHandler(env,async()=>++n===1?json({access_token:jwt,expires_in:1800}):json({code:"42501"},403));
 const r=await h(request("confirm-code",{email:"qa1@example.test",code:"123456"}));
 assert.equal(r.status,401);assert.equal(r.headers.get("set-cookie"),null);assert.equal(n,2);
});
test("invalid code and unapproved recipient cannot call provider",async()=>{
 const h=createAccountHandler(env,forbidden);
 for(const body of [{email:"qa1@example.test",code:"bad"},{email:"other@example.test",code:"123456"}])
  assert.equal((await h(request("confirm-code",body))).status,401);
});
test("caller-provided IDs, roles, couple details and private data cannot be forwarded to account RPC",async()=>{
 let call;const h=createAccountHandler(env,async(url,opts)=>{call={url,body:JSON.parse(opts.body),headers:opts.headers};return json({ok:true})});
 const r=await h(request("profile",{displayName:"QA A",adult:true,married:true,consent:true,consentVersion:"phase1-private-pilot-v1",user_id:"someone-else",role:"owner",customerId:"CRM-1",couple_id:"B"},{cookie}));
 assert.equal(r.status,200);
 assert.deepEqual(call.body,{p_action:"profile",p_payload:{displayName:"QA A",adult:true,married:true,consent:true,consentVersion:"phase1-private-pilot-v1"}});
 assert.equal(call.headers.Authorization,"Bearer "+jwt);
 await h(request("accept-invite",{token:"a".repeat(64),confirm:"true",actor:"other"},{cookie}));
 assert.deepEqual(call.body,{p_action:"accept-invite",p_payload:{token:"a".repeat(64),confirm:false}});
 await h(request("create-invite",{email:"qa2@example.test",confirm:true},{cookie}));
 assert.deepEqual(call.body,{p_action:"create-invite",p_payload:{email:"qa2@example.test",confirm:true}});
});
test("bad/expired RPC authorization clears local cookie; sign-out revokes only this provider session",async()=>{
 const dead=createAccountHandler(env,async()=>json({code:"42501"},403));
 const r=await dead(request("status",{},{cookie}));assert.equal(r.status,401);assert.match(r.headers.get("set-cookie"),/Max-Age=0/);
 let path;const h=createAccountHandler(env,async(url)=>{path=url;return new Response(null,{status:204})});
 const logout=await h(request("sign-out",{},{cookie}));assert.equal(logout.status,200);assert.ok(path.endsWith("/auth/v1/logout?scope=local"));assert.match(logout.headers.get("set-cookie"),/Max-Age=0/);
});
test("browser avoids non-HttpOnly token persistence; existing customer and pilot routes are unchanged",()=>{
 const html=readFileSync(new URL("../account/index.html",import.meta.url),"utf8"),src=readFileSync(new URL("../account/account.mjs",import.meta.url),"utf8");
 assert.match(html,/Each spouse signs in separately/);assert.match(src,/No monthly experience has been assigned yet/);
 assert.match(html,/id="inviteConsent"/);assert.match(html,/id="agreeLink"/);
 assert.doesNotMatch(src,/localStorage|sessionStorage|document\.cookie|access_token|refresh_token|api\/signup|\/api\/phone-verification/);
 const config=JSON.parse(readFileSync(new URL("../vercel.json",import.meta.url),"utf8"));
 const rule=config.headers.find(r=>r.source==="/account/(.*)");assert.ok(rule.headers.some(h=>h.key==="Content-Security-Policy"&&h.value.includes("connect-src 'self'")));
});

test("journey requests use separate authenticated RPC; no client completion, actor, source, couple or month override",async()=>{
 let call;const h=createAccountHandler(env,async(url,opts)=>{call={url,body:JSON.parse(opts.body)};return json({ok:true})});
 assert.equal((await h(request("journey-status"))).status,401);
 assert.equal((await h(request("journey-status",{coupleId:"other",monthKey:"2027-01-01",actor:"other"},{cookie}))).status,200);
 assert.ok(call.url.endsWith("/rest/v1/rpc/anthos_customer_journey_action"));assert.deepEqual(call.body,{p_action:"journey-status",p_payload:{}});
 await h(request("journey-pause",{monthKey:"2027-01-01",expectedRevision:2,commandId:"11111111-1111-4111-8111-000000000001",completed:true,sourceId:"forged"},{cookie}));
 assert.deepEqual(call.body.p_payload,{monthKey:"2027-01-01",expectedRevision:2,commandId:"11111111-1111-4111-8111-000000000001"});
 await h(request("journey-approve-history",{confirm:true,expectedHistoryRevision:4,customerId:"chosen-by-client"},{cookie}));
 assert.deepEqual(call.body.p_payload,{confirm:true,expectedHistoryRevision:4});
 assert.equal((await h(request("journey-complete",{activity:"fake"},{cookie}))).status,400);
});
