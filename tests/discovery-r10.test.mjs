import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {themeTemplates} from "../docs/launch-readiness/discovery/theme-templates.mjs";
import {normalizeDraft} from "../api/discovery-studio-core.mjs";
import {usableSurvey,readPilot,updatePilot,validate} from "../api/discovery-pilot-core.mjs";

test("all eleven missing canonical themes have complete, distinct, reviewable drafts",()=>{
 const expected=["friendship-admiration","communication-understanding","conflict-repair","emotional-safety-vulnerability","romance-courtship","desire-physical-intimacy","trust-commitment","partnership-family","faith-purpose","adventure-play","individuality-growth"];
 assert.deepEqual(themeTemplates.map(t=>t.petal_slug),expected);
 const prompts=new Set();
 for(const t of themeTemplates){
  assert.equal(t.revision,1);assert.deepEqual(t.editorial_checks,[]);assert.equal(t.draft.status,"draft");assert.ok(usableSurvey(t.draft));
  const normalized=normalizeDraft(t.draft,{slug:t.petal_slug,name:t.draft.title});assert.deepEqual(normalized,t.draft);
  for(const q of t.draft.questions){assert.ok(!prompts.has(q.prompt));prompts.add(q.prompt)}
 }
 assert.equal(prompts.size,88);
 assert.ok(!themeTemplates.some(t=>t.petal_slug==="money-stewardship"));
 const broken=structuredClone(themeTemplates[0].draft);broken.questions[0].options[2]=broken.questions[0].options[0];assert.equal(usableSurvey(broken),false);
});

const tokens=["a".repeat(43),"b".repeat(43)],sha=t=>createHash("sha256").update(t).digest("hex");
const survey=themeTemplates[0].draft;
const full=(consent,offset=0)=>({answers:Object.fromEntries(survey.questions.map((q,i)=>[q.id,{own:(i+offset)%4}])),tasks:[],custom:"",style:survey.adventureOptions[0],budget:null,duration:null,dates:[],childcare:"",notes:"",consent});
const partial={...full(false),answers:{[survey.questions[0].id]:{own:2}},style:""};
test("optional predictions normalize to explicit null; missing own answers and invalid predictions fail",()=>{
 const result=validate(survey,full(true));assert.ok(Object.values(result.answers).every(a=>a.pred===null));
 const missing=full(true);delete missing.answers[survey.questions[0].id].own;assert.throws(()=>validate(survey,missing));
 const invalid=full(true);invalid.answers[survey.questions[0].id].pred=7;assert.throws(()=>validate(survey,invalid));
});
test("actor-private autosave & defer, stale same-device protection, idempotent submission and independent mutual reveal",async()=>{
 const vars=["SUPABASE_SECRET_KEY","VERCEL_ENV"],old=Object.fromEntries(vars.map(k=>[k,process.env[k]])),original=globalThis.fetch;
 Object.assign(process.env,{SUPABASE_SECRET_KEY:"test-only",VERCEL_ENV:"production"});
 let row={id:"1",group_id:"g",petal_slug:"friendship-admiration",customer_ids:["1","2"],names:["Fixture A","Fixture B"],survey,survey_revision:1,token_a_hash:sha(tokens[0]),token_b_hash:sha(tokens[1]),responses:[null,null],drafts:[null,null],progress:[{shared:0,solo:0},{shared:0,solo:0}],stage:0,revision:1,expires_at:"2099-01-01",retired_at:null,reveal_notice:["waiting","waiting"]};
 const people=[{id:"1",group_id:"g",phone_e164:"+1",spouse_phone_e164:"+2",program:"standard",phone_verified_at:"now"},{id:"2",group_id:"g",phone_e164:"+2",spouse_phone_e164:"+1",program:"standard",phone_verified_at:"now"}];
 let episodeCalls=0;
 globalThis.fetch=async(u,o)=>{const p=new URL(u),path=p.pathname.split("/").at(-1);
  if(path==="anthos_customer_directory")return Response.json(people);
  if(path==="anthos_jj2_scenarios"){episodeCalls++;return Response.json([])}
  if(path!=="anthos_discovery_pilots")throw Error("unexpected "+path);
  if(o.method==="PATCH"){if(p.searchParams.get("revision")!=="eq."+row.revision)return Response.json([]);row={...row,...JSON.parse(o.body)};return Response.json([row])}
  return Response.json(tokens.some(t=>(p.searchParams.get("or")||"").includes(sha(t)))?[structuredClone(row)]:[]);
 };
 try{
  const a0=await readPilot(tokens[0]),b0=await readPilot(tokens[1]);
  const saved=await updatePilot(tokens[0],{action:"save-draft",response:{...partial,consent:true},step:0,phase:"pred",deferred:true,expectedVersion:a0.discoveryVersion});
  assert.equal(saved.draft.deferred,true);assert.equal(saved.draft.phase,"pred");assert.equal(saved.draft.response.consent,false);assert.equal(saved.own,null);
  const version=row.revision;await updatePilot(tokens[0],{action:"save-draft",response:{...partial,consent:true},step:0,phase:"pred",deferred:true,expectedVersion:a0.discoveryVersion});assert.equal(row.revision,version);
  let b=await readPilot(tokens[1]);assert.equal(b.draft,null);assert.equal(b.partnerSubmitted,false);assert.equal(b.discoveryVersion,b0.discoveryVersion);
  await assert.rejects(updatePilot(tokens[0],{action:"save-draft",response:{...partial,custom:"stale edit"},step:0,phase:"own",expectedVersion:a0.discoveryVersion}),/another device/);
  b=await updatePilot(tokens[1],{action:"save-draft",response:partial,step:0,phase:"own",expectedVersion:b.discoveryVersion});assert.equal((await readPilot(tokens[0])).draft.response.answers[survey.questions[0].id].own,2);
  let a=await updatePilot(tokens[0],{action:"submit",response:full(false),expectedVersion:saved.discoveryVersion});assert.equal(a.own.consent,false);assert.equal(a.reveal,null);
  const privateVersion=row.revision;await updatePilot(tokens[0],{action:"submit",response:full(false),expectedVersion:saved.discoveryVersion});assert.equal(row.revision,privateVersion);
  b=await updatePilot(tokens[1],{action:"submit",response:full(true,1),expectedVersion:b.discoveryVersion});assert.equal(b.reveal,null);assert.equal(b.shared,null);assert.deepEqual(row.reveal_notice,["waiting","waiting"]);
  a=await updatePilot(tokens[0],{action:"submit",response:full(true),expectedVersion:a.discoveryVersion});assert.equal(a.stage,1);assert.equal(a.reveal.length,8);assert.equal(a.reveal[0].yourGuess,"Skipped");assert.equal(a.shared,null);assert.equal(episodeCalls,0);assert.deepEqual(row.reveal_notice,["pending","pending"]);
  const mutualVersion=row.revision;await updatePilot(tokens[0],{action:"submit",response:full(true),expectedVersion:"stale"});assert.equal(row.revision,mutualVersion);
  await assert.rejects(updatePilot(tokens[0],{action:"submit",response:full(true,2),expectedVersion:a.discoveryVersion}),/already|begun/);
  await assert.rejects(updatePilot(tokens[0],{action:"complete",kind:"shared",day:1}),/unavailable/);
  await updatePilot(tokens[1],{action:"withdraw"});assert.equal((await readPilot(tokens[0])).reveal,null);
  // The historical money pilot still reveals when its selected story is missing.
  row={...row,petal_slug:"money-stewardship",responses:[null,null],drafts:[null,null],stage:0,assignment:null,reveal_notice:["waiting","waiting"]};
  await updatePilot(tokens[0],{action:"submit",response:full(true)});
  b=await updatePilot(tokens[1],{action:"submit",response:full(true,1)});
  assert.equal(b.reveal.length,8);assert.equal(b.stage,1);assert.equal(b.shared,null);assert.ok(episodeCalls>0);
 }finally{globalThis.fetch=original;for(const k of vars)if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k]}
});

test("R10 real browser: autosave, resume, optional predictions and explicit consent at phone and desktop widths",{skip:process.env.GITHUB_ACTIONS!=="true"&&!process.env.CHROME_BIN,timeout:55000},async()=>{
 const {execFileSync}=await import("node:child_process");
 const out=execFileSync(process.execPath,["scripts/verify-discovery-r10-browser.mjs"],{encoding:"utf8",timeout:50000});
 assert.match(out,/R10_BROWSER_PASS/);
});
