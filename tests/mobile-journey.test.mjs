import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createMobileAccountHandler} from "../api/customer-account.mjs";
const env={VERCEL_ENV:"production",ANTHOS_MOBILE_SIGNIN_ENABLED:"true",SUPABASE_SECRET_KEY:"sb_secret_fixture"},token="a".repeat(43),origin="https://anthos.love",sha=t=>createHash("sha256").update(t).digest("hex");
const make=(body,headers={})=>new Request(origin+"/api/customer-account",{method:"POST",headers:{origin,"content-type":"application/json",cookie:"__Host-anthos-mobile="+token,...headers},body:JSON.stringify(body)});
const out={ok:true,monthState:"assigned",monthKey:"2027-01-01",zone:"America/Chicago",revision:2,shared:{done:999,total:999},comicAssigned:true,private:"secret",activities:[{kind:"discovery",week:1,state:"complete",available:true,raw:"secret"},{kind:"paraclete",week:3,state:"continue",available:true}],nextKind:"paraclete"};
test("monthly status derives actor from cookie and projects only assigned milestones",async()=>{
 let body,url;const fn=createMobileAccountHandler(env,async(u,o)=>{url=u;body=JSON.parse(o.body);return Response.json(out)});
 const r=await fn(make({action:"journey-status",groupId:"forged",customerId:"forged"}));assert.equal(r.status,200);assert.match(url,/anthos_mobile_journey_action$/);assert.deepEqual(body.p_payload,{sessionHash:sha(token)});
 let b=await r.json();assert.deepEqual(b.shared,{done:1,total:2});assert.equal(b.comicAssigned,false);assert.equal(b.private,undefined);assert.equal(b.activities[0].raw,undefined);
});
test("commands only forward validated month, revision and idempotency key",async()=>{
 let body;const fn=createMobileAccountHandler(env,async(u,o)=>{body=JSON.parse(o.body);return Response.json(out)});
 const c="00000000-0000-0000-0000-000000000001";let r=await fn(make({action:"journey-pause",monthKey:"2027-01-01",expectedRevision:2,commandId:c,customerId:"forged"}));
 assert.equal(r.status,200);assert.deepEqual(body.p_payload,{sessionHash:sha(token),monthKey:"2027-01-01",expectedRevision:2,commandId:c});
 assert.equal((await fn(make({action:"journey-pause",monthKey:"2027-01-01",expectedRevision:2,commandId:"bad"}))).status,400);
 assert.equal((await fn(make({action:"journey-start",zone:"UTC",confirm:false}))).status,400);
});
test("exact monthly handoff is minted for the session without forwarding actor or pilot IDs",async()=>{
 let body;const fn=createMobileAccountHandler(env,async(u,o)=>{body=JSON.parse(o.body);return Response.json({ok:true})});
 const b=await (await fn(make({action:"journey-open",monthKey:"2027-01-01",kind:"discovery",pilotId:"forged"}))).json();
 assert.match(b.path,/^\/discovery-pilot\/#[-_A-Za-z0-9]{43}$/);assert.equal(body.p_payload.handoffHash,sha(b.path.split("#")[1]));assert.equal(body.p_payload.pilotId,undefined);
});
test("no browser completion action, no fake unassigned progress, no cross-origin or unauthenticated access",async()=>{
 let count=0;const fn=createMobileAccountHandler(env,async()=>{count++;return Response.json({ok:true,monthState:"not-assigned",activities:[],shared:{done:4,total:4}})});
 assert.equal((await fn(make({action:"journey-complete"}))).status,400);assert.equal((await fn(make({action:"journey-status"},{cookie:""}))).status,401);assert.equal((await fn(make({action:"journey-status"},{origin:"https://other.test"}))).status,403);assert.equal(count,0);
 assert.deepEqual(await (await fn(make({action:"journey-status"}))).json(),{ok:true,monthState:"not-assigned",activities:[]});
});
test("Deep Dive previews are projected without raw assignments or spouse solo progress and never inflate certified milestones",async()=>{
 const fn=createMobileAccountHandler(env,async()=>Response.json({...out,nextKind:"shared-preview",deepDives:[
  {kind:"shared-preview",state:"continue",available:true,completedChapters:3,totalChapters:7,assignment:"secret"},
  {kind:"solo-preview",state:"waiting-shared",available:false,completedChapters:7,totalChapters:7,partnerProgress:7},
  {kind:"foreign",state:"complete",available:true,completedChapters:7,totalChapters:7}
 ]}));
 const b=await (await fn(make({action:"journey-status"}))).json();
 assert.deepEqual(b.deepDives,[{kind:"shared-preview",state:"continue",available:true,completedChapters:3,totalChapters:7},{kind:"solo-preview",state:"waiting-shared",available:false,completedChapters:null,totalChapters:null}]);
 assert.deepEqual(b.shared,{done:1,total:2});assert.equal(b.comicAssigned,false);assert.equal(b.nextKind,"shared-preview");
});
test("Deep Dive handoffs are fixed actor-bound routes with no caller-selected pilot",async()=>{
 let body;const fn=createMobileAccountHandler(env,async(u,o)=>{body=JSON.parse(o.body);return Response.json({ok:true})});
 for(const kind of ["shared-preview","solo-preview"]){
  const b=await (await fn(make({action:"journey-open",monthKey:"2027-01-01",kind,actor:"forged",pilotId:"forged"}))).json();
  assert.equal(b.path.split("#")[0],"/discovery-pilot/?activity="+kind.slice(0,-8));
  assert.deepEqual(body.p_payload,{sessionHash:sha(token),monthKey:"2027-01-01",kind,handoffHash:sha(b.path.split("#")[1])});
 }
});
