import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createMobileAccountHandler,normalizeMobile} from '../api/customer-account.mjs';
const env={VERCEL_ENV:'production',ANTHOS_MOBILE_SIGNIN_ENABLED:'true',SUPABASE_SECRET_KEY:'sb_secret_fixture',TELNYX_API_KEY:'test-key',TELNYX_FROM_NUMBER:'+15550109999',TELNYX_REGISTRATION_ENABLED:'true'};
const hash=t=>createHash('sha256').update(t).digest('hex'), origin='https://anthos.love', token='a'.repeat(43);
const make=(body,opts={})=>new Request(origin+'/api/customer-account',{method:'POST',headers:{origin,'content-type':'application/json',...opts},body:JSON.stringify(body)});
const res=(o,status=200)=>Response.json(o,{status});
test('mobile normalization',()=>{assert.equal(normalizeMobile('(555) 010-0001'),'+15550100001');assert.equal(normalizeMobile('foo'),null)});
test('request delivers only the generated one-use link and identical generic response',async()=>{
 let sent,issued;const handler=createMobileAccountHandler(env,async (url,o)=>{const p=JSON.parse(o.body);if(url.includes('supabase')){issued=p;return res({ok:true,send:true})}sent=p;return res({data:{id:'fixture'}})});
 const r=await handler(make({action:'request',phone:'5550100001',customerId:'spoof'}));assert.equal(r.status,200);const data=await r.json();assert.equal(sent.to,'+15550100001');const link=sent.text.match(/#s=([A-Za-z0-9_-]{43})/)[1];assert.equal(issued.p_payload.linkHash,hash(link));assert.deepEqual(Object.keys(issued.p_payload).sort(),['linkHash','phone']);assert.ok(!JSON.stringify(data).includes(link));
 let count=0;const no=createMobileAccountHandler(env,async()=>{count++;return res({ok:true,send:false})});assert.deepEqual(await (await no(make({action:'request',phone:'5550100002'}))).json(),data);assert.equal(count,1);
});
test('redemption issues secure cookie; actor selected server side; no raw responses',async()=>{
 let latest;const handler=createMobileAccountHandler(env,async(_u,o)=>{latest=JSON.parse(o.body);return res({ok:true,sessionMaxAge:7775999,name:'Fixture',pairState:'linked',partnerName:'Spouse',pairRevision:2,activities:[{kind:'discovery',state:'continue',raw:'private'}],private:'do not expose'})});
 let r=await handler(make({action:'redeem',token}));assert.equal(r.status,200);let cookie=r.headers.get('set-cookie');assert.match(cookie,/HttpOnly; Secure; SameSite=Lax; Max-Age=7775999/);const raw=cookie.match(/=([A-Za-z0-9_-]{43});/)[1];assert.equal(latest.p_payload.linkHash,hash(token));assert.equal(latest.p_payload.sessionHash,hash(raw));
 r=await handler(make({action:'status',customerId:'wrong'}, {cookie:cookie.split(';')[0]}));assert.deepEqual(latest.p_payload,{sessionHash:hash(raw)});const data=await r.json();assert.deepEqual(data.activities,[{kind:'discovery',state:'continue'}]);assert.equal(data.private,undefined);assert.equal(data.sessionMaxAge,undefined);assert.match(r.headers.get('set-cookie'),/SameSite=Lax; Max-Age=7775999/);
 r=await handler(make({action:'resume',kind:'discovery',customerId:'wrong'},{cookie:cookie.split(';')[0]}));const path=(await r.json()).path;assert.equal(latest.p_payload.handoffHash,hash(path.split('#')[1]));assert.equal(latest.p_payload.customerId,undefined);
 r=await handler(make({action:'signout'},{cookie:cookie.split(';')[0]}));assert.match(r.headers.get('set-cookie'),/Max-Age=0/);assert.equal(latest.p_action,'signout');
});
test('deny cross-origin, disabled, missing cookie, malformed, and internal RPC action',async()=>{
 let calls=0;const fake=async()=>{calls++;return res({ok:true})};const fn=createMobileAccountHandler(env,fake);
 assert.equal((await fn(make({action:'request',phone:'5550100001'},{origin:'https://elsewhere.example'}))).status,403);
 assert.equal((await fn(make({action:'status'}))).status,401);
 assert.equal((await fn(make({action:'redeem',token:'broken'}))).status,401);
 assert.equal((await fn(make({action:'resolve-handoff',handoffHash:'a'.repeat(64)}))).status,400);
 assert.equal((await createMobileAccountHandler({...env,VERCEL_ENV:'preview'},fake)(make({action:'status'}))).status,503);assert.equal(calls,0);
});

test('upstream authorization outage preserves existing browser session; actual invalid session clears it',async()=>{
 const cookie='__Host-anthos-mobile='+token;
 const provider=createMobileAccountHandler(env,async()=>res({code:'PGRST301',message:'Invalid upstream credentials'},401));
 let r=await provider(make({action:'status'},{cookie}));assert.equal(r.status,503);assert.equal(r.headers.get('set-cookie'),null);
 const revoked=createMobileAccountHandler(env,async()=>res({code:'42501',message:'Sign in required'},403));
 r=await revoked(make({action:'status'},{cookie}));assert.equal(r.status,401);assert.match(r.headers.get('set-cookie'),/Max-Age=0/);
 const disconnected=createMobileAccountHandler(env,async()=>res({code:'42501',message:'Both spouses must connect first'},403));
 r=await disconnected(make({action:'resume',kind:'discovery'},{cookie}));assert.equal(r.status,409);assert.equal(r.headers.get('set-cookie'),null);
});
test('absolute device limit never extends cookie past the server-provided remainder',async()=>{
 const fn=createMobileAccountHandler(env,async()=>res({ok:true,sessionMaxAge:3600,name:'Fixture',pairState:'linked',activities:[]}));
 const r=await fn(make({action:'status'},{cookie:'__Host-anthos-mobile='+token}));
 assert.match(r.headers.get('set-cookie'),/Max-Age=3600/);
});
