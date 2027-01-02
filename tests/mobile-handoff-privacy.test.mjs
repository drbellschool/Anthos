import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import route from "../api/discovery-pilot.mjs";
import {survey} from "../discovery/survey.mjs";
import {mobileSessionHash} from "../lib/mobile-session-cookie.mjs";
const hash=t=>createHash("sha256").update(t).digest("hex");
const origin="https://anthos.love",a="a".repeat(43),b="b".repeat(43),other="c".repeat(43),legacyA="d".repeat(43),legacyB="e".repeat(43),handoffA="f".repeat(43),handoffB="g".repeat(43),handoffPlan="h".repeat(43),cookie=t=>"__Host-anthos-mobile="+t;
const req=(token,session,body={action:"read"},extra={})=>new Request(origin+"/api/discovery-pilot",{method:"POST",headers:{origin,"content-type":"application/json",authorization:"Bearer "+token,...(session?{cookie:session}:{}),...extra},body:JSON.stringify(body)});
const answer=()=>({answers:Object.fromEntries(survey.questions.map(q=>[q.id,{own:0,pred:0}])),tasks:[],custom:"",style:survey.adventureOptions[0],budget:50,duration:2,dates:[],childcare:"Not needed",notes:"Fixture private draft",consent:false});
test("cookie parser accepts exactly one strict host-only browser credential",()=>{
 assert.equal(mobileSessionHash(req(handoffA,cookie(a))),hash(a));
 for(const value of [null,"__Host-anthos-mobile=broken",cookie(a)+"; "+cookie(b),"anthos-mobile="+a])assert.equal(mobileSessionHash(req(handoffA,value)),null);
});
test("Discovery and Paraclete API deny transplanted dashboard handoffs; preserve legacy invitations and private drafts",async()=>{
 const original=globalThis.fetch,vars={SUPABASE_SECRET_KEY:"mock-only",VERCEL_ENV:"production",ANTHOS_MOBILE_SIGNIN_ENABLED:"true"},old=Object.fromEntries(Object.keys(vars).map(k=>[k,process.env[k]]));Object.assign(process.env,vars);
 const ids=["11111111-1111-4111-8111-111111111111","22222222-2222-4222-8222-222222222222"],group="g";
 const people=ids.map((id,i)=>({id,group_id:group,phone_e164:i?"+15550100002":"+15550100001",spouse_phone_e164:i?"+15550100001":"+15550100002",program:"standard",phone_verified_at:"now"}));
 let row={id:"33333333-3333-4333-8333-333333333333",group_id:group,customer_ids:ids,names:["Fixture A","Fixture B"],pilot_kind:"discovery",survey,survey_revision:1,token_a_hash:hash(legacyA),token_b_hash:hash(legacyB),responses:[null,null],drafts:[null,null],progress:[{shared:0,solo:0},{shared:0,solo:0}],stage:0,revision:1,expires_at:"2099-01-01",retired_at:null};
 const plan={...structuredClone(row),id:"44444444-4444-4444-8444-444444444444",pilot_kind:"paraclete",survey:{title:"Plan",questions:[]},token_a_hash:"not-a-real-token",token_b_hash:"not-a-real-token"};
 const grants=new Map([[hash(handoffA),{sessionHash:hash(a),pilotId:row.id,customerId:ids[0]}],[hash(handoffB),{sessionHash:hash(b),pilotId:row.id,customerId:ids[1]}],[hash(handoffPlan),{sessionHash:hash(a),pilotId:plan.id,customerId:ids[0]}]]);
 let revoked=false,forceConflict=false,writes=0,resolutions=0,storageReads=0;
 globalThis.fetch=async(u,o)=>{
  const url=new URL(u),path=url.pathname.split("/").at(-1),p=url.searchParams;
  if(url.pathname.includes("/storage/v1/object/")){storageReads++;return new Response(Uint8Array.from([255,216,255,217]))}
  if(path==="anthos_mobile_account_action"){resolutions++;const body=JSON.parse(o.body),v=grants.get(body.p_payload.handoffHash);assert.equal(body.p_action,"resolve-handoff");assert.deepEqual(Object.keys(body.p_payload).sort(),["handoffHash","sessionHash"]);if(!v||revoked||v.sessionHash!==body.p_payload.sessionHash)return Response.json({code:"42501"},{status:403});return Response.json({ok:true,pilotId:v.pilotId,customerId:v.customerId})}
  if(path==="anthos_customer_directory")return Response.json(people);
  if(path!=="anthos_discovery_pilots")throw Error("Unexpected endpoint "+path);
  if(o.method==="PATCH"){if(forceConflict){revoked=true;return Response.json([])}assert.equal(p.get("revision"),"eq."+row.revision);row={...row,...JSON.parse(o.body)};writes++;return Response.json([row])}
  if(p.get("id")==="eq."+row.id)return Response.json([row]);
  if(p.get("id")==="eq."+plan.id)return Response.json([plan]);
  return Response.json((p.get("or")||"").includes(row.token_a_hash)||(p.get("or")||"").includes(row.token_b_hash)?[row]:[]);
 };
 try{
  const send=async(t,c,body,headers)=>route.fetch(req(t,c,body,headers));
  for(const action of ["read","status","save-draft","complete","concierge-photo-read"]){
   for(const c of [null,cookie(b),cookie(other),cookie(a)+"; "+cookie(b)])assert.equal((await send(handoffA,c,{action,sessionHash:hash(a),customerId:ids[0]})).status,401);
  }
  assert.equal(writes,0);assert.equal(storageReads,0);
  assert.equal((await send(handoffA,cookie(a),{action:"read"},{origin:"https://not-anthos.example"})).status,403);
  let r=await send(handoffA,cookie(a),{action:"save-draft",response:answer(),step:1});assert.equal(r.status,200);assert.equal((await r.json()).draft.response.notes,"Fixture private draft");assert.equal(writes,1);
  r=await send(handoffB,cookie(b));assert.equal(r.status,200);let v=await r.json();assert.equal(v.name,"Fixture B");assert.equal(v.draft,null);assert.equal(v.reveal,null);
  assert.equal((await send(legacyA,null)).status,200);assert.equal((await send(legacyB,null)).status,200);
  assert.equal((await send(handoffA,cookie(a),{action:"status"})).status,200);
  r=await send(handoffPlan,cookie(a));assert.equal(r.status,200);assert.equal((await r.json()).pilotKind,"paraclete");
  assert.equal((await send(handoffPlan,cookie(b))).status,401);
  // A stored foreign asset path may never be requested even by a legitimate actor.
  plan.responses=[{consent:true},{consent:true}];plan.planning={tasks:[],intakeReady:true};plan.paraclete={finalized:{at:"2026-12-20T12:00:00Z",date:"2026-12-20"},memory:[{reflection:"Fixture",photoPath:row.id+"/0-55555555-5555-4555-8555-555555555555.jpg"},null]};
  assert.equal((await send(handoffPlan,cookie(a),{action:"concierge-photo-read",who:"own"})).status,404);assert.equal(storageReads,0);
  // Conflict retry must reauthorize using the same cookie, not fall back to bearer-only.
  forceConflict=true;const before=resolutions;
  // Send a genuinely changed draft; an identical save now returns idempotently without a PATCH.
  assert.equal((await send(handoffA,cookie(a),{action:"save-draft",response:{...answer(),notes:"Changed private draft"},step:1})).status,401);
  assert.equal(resolutions,before+2);assert.equal(writes,1);
  assert.equal((await send(handoffPlan,cookie(a))).status,401);
  assert.equal((await send(legacyA,null)).status,200);
 }finally{globalThis.fetch=original;for(const [k,v] of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v}
});
