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
test("yearly progress sums assigned months, never 96 imaginary checkpoints or raw partner solo data",async()=>{
 const m=(monthKey,done,mine,sharedDone,solo)=>({monthKey,milestones:{done,total:2},sharedPreview:{done:sharedDone,total:7,mine},soloPreview:{done:solo,total:7,otherSpouse:7},approvedSharedPages:{done:7,total:7},raw:"private"});
 const fn=createMobileAccountHandler(env,async()=>Response.json({...out,year:{year:2027,months:[m("2027-02-01",1,6,3,2),m("2027-01-01",2,7,7,4)],partnerSolo:7,milestones:{done:999,total:999}}}));
 const b=await (await fn(make({action:"journey-status"}))).json();
 assert.equal(b.year.assignedMonths,2);assert.deepEqual(b.year.milestones,{done:3,total:4});assert.deepEqual(b.year.sharedPreview,{done:10,total:14});assert.deepEqual(b.year.soloPreview,{done:6,total:14});assert.deepEqual(b.year.approvedSharedPages,{done:0,total:0});assert.equal(b.year.months[0].monthKey,"2027-01-01");assert.equal(b.year.months[0].raw,undefined);assert.equal(b.year.months[0].soloPreview.otherSpouse,undefined);
});
test("unassigned month still shows actual yearly history; malformed or duplicate year data fails closed",async()=>{
 const y={year:2027,months:[]},fn=createMobileAccountHandler(env,async()=>Response.json({ok:true,monthState:"not-assigned",activities:[],year:y}));
 let b=await (await fn(make({action:"journey-status"}))).json();assert.deepEqual(b.year.milestones,{done:0,total:0});assert.equal(b.year.assignedMonths,0);
 y.months=[{monthKey:"2027-01-01",milestones:{done:5,total:2}}];b=await (await fn(make({action:"journey-status"}))).json();assert.equal(b.year,undefined);
});
test("certified projection requires both metrics, exact seven-plus-one denominator and sequential closing",async()=>{
 const metric=(monthKey,pages,closing)=>({monthKey,milestones:{done:2,total:2},sharedPreview:{done:7,mine:7,total:7},soloPreview:{done:7,total:7},approvedSharedPages:{done:pages,total:7},approvedClosing:{done:closing,total:1},verifiedCheckpoints:8});
 const fn=createMobileAccountHandler(env,async()=>Response.json({...out,year:{year:2027,months:[metric("2027-01-01",3,0),metric("2027-02-01",7,1),metric("2027-03-01",2,1)]},catchUp:[{monthKey:"2026-12-01",kind:"discovery",state:"continue",available:true,pilotId:"private"},{monthKey:"2026-11-01",kind:"paraclete",state:"unavailable",available:true},{monthKey:"2027-02-01",kind:"discovery",state:"continue",available:true}]}));
 const b=await (await fn(make({action:"journey-status"}))).json();
 assert.deepEqual(b.year.approvedSharedPages,{done:10,total:14});assert.deepEqual(b.year.approvedClosing,{done:1,total:2});
 assert.equal(b.year.months[0].verifiedCheckpoints,undefined);
 assert.deepEqual(b.catchUp,[{monthKey:"2026-12-01",kind:"discovery",state:"continue",available:true},{monthKey:"2026-11-01",kind:"paraclete",state:"unavailable",available:false}]);
});
