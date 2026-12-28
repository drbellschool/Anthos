import {test} from "node:test";
import assert from "node:assert/strict";
import {pilotEntryPath,pilotEntryKind,pilotRedirect} from "../discovery-pilot/pilot-entry.mjs";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {survey} from "../discovery/survey.mjs";
import {validate,publicView,selectSlots,planning,readPilot,updatePilot,validateDraft,nextPlanChoice,tickDiscoveryNotices,statusPilot,personalPlan,validatePlanIntake,startDiscoveryPilot,manageDiscoveryPilot} from "../api/discovery-pilot-core.mjs";
const response=(own=0,consent=true)=>({answers:Object.fromEntries(survey.questions.map(q=>[q.id,{own,pred:0}])),tasks:[survey.taskOptions[0]],custom:"",style:survey.adventureOptions[0],budget:50,duration:2,dates:["2026-12-22"],childcare:"Not needed",notes:"",consent});
test("validation accepts skipped answers and rejects invalid values",()=>{const a=response();a.answers.windfall={own:null,pred:null};assert.equal(validate(survey,a).answers.windfall.own,null);a.answers.windfall.own=4;assert.throws(()=>validate(survey,a));assert.throws(()=>validate(survey,{...response(),budget:10}));assert.throws(()=>validate(survey,{...response(),dates:["2026-02-30"]}));});
test("reveal and planning require mutual sharing; budget uses stricter limit",()=>{const r={survey,names:["A","B"],responses:[validate(survey,response()),validate(survey,{...response(1,false),budget:25})],progress:[{shared:0,solo:0},{shared:0,solo:0}],stage:1,assignment:{shared:{title:"shared"},solo:[{title:"A only"},{title:"B only"}]}};let v=publicView(r,0);assert.equal(v.reveal,null);assert.equal(v.shared,null);assert.equal(v.partnerProgress,null);assert.equal(planning(r),null);r.responses[1].consent=true;r.stage=2;v=publicView(r,0);assert.equal(v.reveal[0].partner,survey.questions[0].options[1]);assert.equal(v.solo.title,"A only");assert.equal(planning(r).budget,25);assert.equal(selectSlots(r.responses).shared,3)});
test("mocked pilot lifecycle, two tokens, stored submissions, stage gates and withdrawal",async()=>{const prev=globalThis.fetch,oldKey=process.env.SUPABASE_SECRET_KEY,oldEnv=process.env.VERCEL_ENV,oldMaps=process.env.GOOGLE_MAPS_API_KEY;process.env.SUPABASE_SECRET_KEY="test-only";process.env.VERCEL_ENV="production";process.env.GOOGLE_MAPS_API_KEY="mock-only";
const tokens=["a".repeat(43),"b".repeat(43)],h=t=>createHash("sha256").update(t).digest("hex");
let row={id:"1",group_id:"g",customer_ids:["1","2"],names:["A","B"],survey,survey_revision:1,token_a_hash:h(tokens[0]),token_b_hash:h(tokens[1]),responses:[null,null],progress:[{shared:0,solo:0},{shared:0,solo:0}],stage:0,revision:1,expires_at:"2099-01-01",retired_at:null};
const people=[{id:"1",group_id:"g",phone_e164:"+1",spouse_phone_e164:"+2",program:"standard",phone_verified_at:"now"},{id:"2",group_id:"g",phone_e164:"+2",spouse_phone_e164:"+1",program:"standard",phone_verified_at:"now"}];
const chapters=Object.fromEntries(Array.from({length:7},(_,i)=>[i+1,{title:"Chapter "+(i+1),panels:Array.from({length:6},()=>({dialogue:[{speaker:"Jack",text:"hello"}]}))}]));
globalThis.fetch=async(u,o)=>{const path=new URL(u).pathname.split("/").at(-1),p=new URL(u).searchParams;let data=[];
if(path==="json"&&String(u).includes("geocode"))return Response.json({status:"OK",results:[{geometry:{location:{lat:33.4,lng:-94}}}]});
if(path==="places:searchText")return Response.json({places:[{id:"mock",displayName:{text:"Synthetic restaurant"},location:{latitude:33.4,longitude:-94},businessStatus:"OPERATIONAL",types:["italian_restaurant"],priceLevel:"PRICE_LEVEL_INEXPENSIVE"}]});
if(path==="anthos_discovery_pilots"){if(o.method==="PATCH"){if(p.get("revision")==="eq."+row.revision){row={...row,...JSON.parse(o.body)};data=[row]}}else if((p.get("or")||"").includes(row.token_a_hash)||(p.get("or")||"").includes(row.token_b_hash))data=[row]}
else if(path==="anthos_customer_directory")data=people;
else if(path==="anthos_jj2_scenarios")data=[{id:"episode",title:"Selected story",learning_objective:"Practice"}];
else if(path==="anthos_comic_workspaces")data=[{id:"workspace",revision:1,state:{chapters}}];
return new Response(JSON.stringify(data),{status:200})};
try{await assert.rejects(readPilot("x".repeat(43)));let v=await updatePilot(tokens[0],{action:"save-draft",response:response(),step:1});assert.equal(v.draft.step,1);assert.equal((await readPilot(tokens[1])).draft,null);assert.equal((await readPilot(tokens[1])).partnerSubmitted,false);assert.equal((await statusPilot(tokens[0])).stateVersion,row.revision);const local={miles:15,diet:["None"],accessible:false,start:"17:00",end:"21:00",childcareCost:0,zip:"75501",details:"",cuisines:["italian"]};
v=await updatePilot(tokens[0],{action:"discovery-local-research",response:{...response(),local}});assert.deepEqual(v.discoveryLocal.availableCuisines,["italian"]);assert.equal(row.paraclete.usage.calls,2);assert.equal(row.responses[0],null);assert.equal((await readPilot(tokens[1])).draft,null);assert.equal(JSON.stringify(row).includes("Synthetic restaurant"),false);assert.equal(v.draft.response.consent,false);assert.deepEqual(v.draft.response.local.cuisines,["italian"]);await assert.rejects(updatePilot(tokens[0],{action:"discovery-local-research",response:{...response(),local}}),/moment/);
const short={...response(),budget:null,duration:null,dates:[],childcare:"",notes:""};
v=await updatePilot(tokens[0],{action:"submit",response:short});assert.equal(v.planBasicsReady,false);assert.equal(v.draft,null);
v=await updatePilot(tokens[0],{action:"plan-intake",plan:{...response(),local}});assert.equal(v.planBasicsReady,true);assert.equal(v.own.budget,null);assert.equal(v.personalPlan.budget,50);assert.equal(v.personalPlan.local.cuisines[0],"italian");assert.equal((await readPilot(tokens[1])).personalPlan,null);assert.equal((await readPilot(tokens[1])).concierge,null);
row.paraclete.usage.last=0;v=await updatePilot(tokens[0],{action:"plan-local-research"});assert.deepEqual(v.discoveryLocal.availableCuisines,["italian"]);assert.equal(row.paraclete.usage.calls,4);assert.equal(JSON.stringify(row).includes("Synthetic restaurant"),false);
assert.equal(v.reveal,null);assert.equal(row.responses[0].consent,true);assert.deepEqual(row.reveal_notice,["waiting","waiting"]);assert.equal((await readPilot(tokens[1])).own,null);await assert.rejects(updatePilot(tokens[0],{action:"complete",kind:"shared",day:1}));v=await updatePilot(tokens[1],{action:"submit",response:{...short,answers:response(1).answers}});assert.equal(v.planning.intakeReady,false);assert.equal(v.concierge,null);assert.equal(v.stage,1);assert.equal(v.personalPlan.budget,null);
v=await updatePilot(tokens[1],{action:"plan-intake",plan:{...response(1),local:{...local,cuisines:["italian","mexican"]}}});assert.equal(v.planning.intakeReady,true);assert.deepEqual(v.concierge.matches,["italian"]);assert.deepEqual(row.paraclete.cuisines,[["italian"],["italian","mexican"]]);await assert.rejects(updatePilot(tokens[1],{action:"discovery-local-research",response:{...response(1),local}}),/already shared/);assert.equal(v.stage,1);assert.ok(v.reveal);assert.deepEqual(row.reveal_notice,["pending","pending"]);assert.ok(v.planning);assert.ok(row.assignment);assert.ok(row.planning);assert.equal(v.solo,null);await updatePilot(tokens[0],{action:"plan-task",index:0,state:"accepted"});await assert.rejects(updatePilot(tokens[0],{action:"plan-task",index:0,state:"done"}));await updatePilot(tokens[1],{action:"plan-task",index:0,state:"accepted"});await updatePilot(tokens[0],{action:"plan-task",index:0,state:"done"});assert.equal((await readPilot(tokens[1])).planChoices.partner.tasks[0],"done");await updatePilot(tokens[0],{action:"plan-date",date:"2026-12-24"});await updatePilot(tokens[1],{action:"plan-date",date:"2026-12-24"});assert.equal((await readPilot(tokens[0])).planChoices.partner.date,"2026-12-24");await assert.rejects(updatePilot(tokens[0],{action:"complete",kind:"shared",day:7}));for(const t of tokens)for(let day=1;day<=7;day++)await updatePilot(t,{action:"complete",kind:"shared",day});assert.equal(row.stage,2);for(const t of tokens)for(let day=1;day<=7;day++)await updatePilot(t,{action:"complete",kind:"solo",day});assert.equal(row.stage,3);assert.ok((await readPilot(tokens[0])).planning);const settings={miles:15,diet:["None"],accessible:false,start:"17:00",end:"21:00",childcareCost:0,zip:"75501",details:""};await updatePilot(tokens[0],{action:"concierge-settings",settings});await updatePilot(tokens[1],{action:"concierge-settings",settings});await updatePilot(tokens[0],{action:"concierge-cuisines",values:["mexican","italian"]});assert.deepEqual((await readPilot(tokens[1])).concierge.matches,["mexican","italian"]);await updatePilot(tokens[1],{action:"concierge-cuisines",values:["italian"]});assert.deepEqual((await readPilot(tokens[0])).concierge.matches,["italian"]);assert.deepEqual(row.paraclete.cuisines[0],["mexican","italian"]);await updatePilot(tokens[1],{action:"withdraw"});assert.equal((await readPilot(tokens[0])).reveal,null);assert.equal((await readPilot(tokens[0])).planning,null);assert.equal((await readPilot(tokens[0])).concierge,null);assert.equal(row.stage,0);}
finally{globalThis.fetch=prev;if(oldKey===undefined)delete process.env.SUPABASE_SECRET_KEY;else process.env.SUPABASE_SECRET_KEY=oldKey;if(oldEnv===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=oldEnv;if(oldMaps===undefined)delete process.env.GOOGLE_MAPS_API_KEY;else process.env.GOOGLE_MAPS_API_KEY=oldMaps}});

test("partial drafts cannot grant consent; invalid values are rejected",()=>{const d={...response(),answers:{windfall:{own:1}},budget:null,duration:null,style:"",childcare:"",dates:[]};const x=validateDraft(survey,d,0);assert.equal(x.response.consent,false);assert.equal(x.response.answers.windfall.own,1);assert.throws(()=>validateDraft(survey,{...d,answers:{windfall:{own:99}}},0));assert.throws(()=>validateDraft(survey,d,99));});
test("reveal notice is claimed before provider send and never duplicates accepted or ambiguous messages",async()=>{
 let row={id:"r",customer_ids:["a","b"],responses:[{consent:true},{consent:true}],reveal_notice:["pending","pending"],expires_at:"2099-01-01",revision:1};
 let sends=0;const a={id:"a",phone_e164:"+1111"},b={id:"b",phone_e164:"+2222"};
 const deps={enabled:()=>true,pending:async()=>row.reveal_notice.includes("pending")?[{id:row.id}]:[],loadRun:async()=>structuredClone(row),updateRun:async(r,patch)=>{assert.equal(r.revision,row.revision);row={...row,...patch,revision:row.revision+1};return structuredClone(row)},validatePair:async()=>{},getPairs:async()=>[{husbandCustomerId:"a",husband:a,wife:b}],isSuppressed:async()=>false,send:async(phone,msg)=>{const i=phone===a.phone_e164?0:1;assert.equal(row.reveal_notice[i],"sending");assert.ok(msg.includes("original private Anthos link"));sends++;if(i===1)throw Error("unknown provider result")}};
 assert.deepEqual(await tickDiscoveryNotices(deps),{accepted:1,unknown:1,stopped:0});assert.deepEqual(row.reveal_notice,["accepted","unknown"]);assert.deepEqual(await tickDiscoveryNotices(deps),{accepted:0,unknown:0,stopped:0});assert.equal(sends,2);
 row={...row,reveal_notice:["pending","pending"],responses:[{consent:true},{consent:false}]};assert.deepEqual(await tickDiscoveryNotices(deps),{accepted:0,unknown:0,stopped:0});assert.equal(sends,2);
 row={...row,responses:[{consent:true},{consent:true}],reveal_notice:["pending","pending"]};const suppressed={...deps,isSuppressed:async()=>true};assert.deepEqual(await tickDiscoveryNotices(suppressed),{accepted:0,unknown:0,stopped:2});assert.equal(sends,2);
});


test("interest-only Discovery can be completed without date planning, and separate planning has strict validation",()=>{
 const short={...response(),budget:null,duration:null,dates:[],childcare:"",notes:""};
 const a=validate(survey,short),b=validate(survey,{...short,style:survey.adventureOptions[1]});
 const r={survey,names:["A","B"],responses:[a,b],progress:[{shared:0,solo:0},{shared:0,solo:0}],stage:1};
 const p=planning(r);assert.equal(p.intakeReady,false);assert.equal(p.budget,null);assert.equal(p.hours,null);assert.equal(p.tasks.length,1);
 assert.equal(personalPlan(r,0).budget,null);assert.equal(personalPlan(r,0).local,null);
 const aPlan=validatePlanIntake(survey,{...response(),local:{miles:15,diet:["None"],accessible:false,start:"17:00",end:"21:00",childcareCost:0,zip:"75501",details:"",cuisines:["italian"]}});
 const bPlan=validatePlanIntake(survey,{...response(),budget:25});
 r.paraclete={intake:[aPlan,bPlan]};assert.equal(planning(r).intakeReady,true);assert.equal(planning(r).budget,25);assert.equal(personalPlan(r,0).local.cuisines[0],"italian");
 assert.throws(()=>validatePlanIntake(survey,{...aPlan,budget:0}));
 assert.throws(()=>validatePlanIntake(survey,{...aPlan,local:{...aPlan.local,childcareCost:100}}));
 // A previous full Discovery is treated as already-entered preferences without migration.
 r.paraclete={};r.responses=[validate(survey,response()),validate(survey,{...response(1),budget:25})];assert.equal(planning(r).budget,25);
});


test("separate Paraclete enrollment uses its own private URL and never depends on Discovery or story progress",async()=>{
 const original=globalThis.fetch,vars={GOOGLE_MAPS_API_KEY:"mock-only",SUPABASE_SECRET_KEY:"mock-only",VERCEL_ENV:"production",TELNYX_PILOT_MESSAGING_ENABLED:"true",TELNYX_API_KEY:"mock-only",TELNYX_FROM_NUMBER:"+12025550199",TELNYX_PUBLIC_KEY:"mock-only",THREEFOLD_SESSION_SECRET:"mock-only-for-this-test-0000"},old=Object.fromEntries(Object.keys(vars).map(k=>[k,process.env[k]]));Object.assign(process.env,vars);
 const group="11111111-1111-4111-8111-111111111111",ids=["22222222-2222-4222-8222-222222222222","33333333-3333-4333-8333-333333333333"],people=ids.map((id,i)=>({id,group_id:group,display_name:i?"B":"A",phone_e164:i?"+12025550102":"+12025550101",spouse_phone_e164:i?"+12025550101":"+12025550102",program:"standard",phone_verified_at:"now",sms_consent_at:"now",sms_disclosure_version:"anthos-sms-2026-test",postal_code:"75501"}));
 const legacy={id:"legacy",group_id:group,pilot_kind:"discovery",retired_at:null,expires_at:"2099-01-01"};let row=null;const messages=[];
 globalThis.fetch=async(u,o)=>{const url=new URL(u),path=url.pathname.split("/").at(-1),p=url.searchParams;
  if(url.hostname==="api.telnyx.com"){messages.push(JSON.parse(o.body).text);return Response.json({data:{id:"mock-sms"}})}
  if(path==="anthos_jj41_sms_suppression")return Response.json([]);
  if(path==="anthos_customer_directory")return Response.json(people);
  if(path!=="anthos_discovery_pilots")throw Error("Unexpected Discovery or comic dependency: "+path);
  if(o.method==="POST"){row={...JSON.parse(o.body),responses:[null,null],progress:[{shared:0,solo:0},{shared:0,solo:0}],revision:1,stage:0,retired_at:null,reveal_notice:["waiting","waiting"],plan_choices:[{date:null,tasks:{}},{date:null,tasks:{}}],paraclete:{}};return Response.json([row])}
  if(o.method==="PATCH"){if(p.get("id")!=="eq."+row.id||p.get("revision")!=="eq."+row.revision)return Response.json([]);row={...row,...JSON.parse(o.body)};return Response.json([row])}
  if(p.get("group_id")){const kind=p.get("pilot_kind");return Response.json(kind==="eq.discovery"?[legacy]:kind==="eq.paraclete"&&row&&!row.retired_at?[row]:[])}
  return Response.json(row&&(p.get("or")||"").includes(row.token_a_hash)||(row&&(p.get("or")||"").includes(row.token_b_hash))?[row]:[]);
 };
 try{
  const admin={husbandCustomerId:ids[0],pilotKind:"paraclete",confirmed:true};assert.equal((await manageDiscoveryPilot({...admin,action:"discovery-pilot-status"})).pilot,null);const launch=await startDiscoveryPilot(admin);assert.deepEqual(launch.delivery,["accepted","accepted"]);assert.equal(row.pilot_kind,"paraclete");assert.equal(row.survey_revision,null);assert.equal(row.petal_slug,"paraclete");assert.equal(messages.length,2);const tokens=messages.map(m=>m.match(/https:\/\/anthos\.love\/discovery-pilot\/#([A-Za-z0-9_-]{43})/)[1]);assert.notEqual(tokens[0],tokens[1]);assert.equal(row.token_a_hash,createHash("sha256").update(tokens[0]).digest("hex"));assert.equal(row.token_b_hash,createHash("sha256").update(tokens[1]).digest("hex"));assert.ok(!JSON.stringify(row).includes(tokens[0]));await assert.rejects(startDiscoveryPilot(admin),/active Paraclete pilot/);assert.equal(messages.length,2);assert.equal(legacy.retired_at,null);
  const day=new Date(Date.now()+15*86400000).toISOString().slice(0,10),plan={budget:120,budgetBasis:"whole-adventure",duration:4,dates:[day],childcare:"Prefer at-home",notes:"Private test",local:{miles:25,start:"17:00",end:"21:00",childcareCost:0,zip:"75501",details:""},adventure:{scope:"An evening out",moods:["Romantic"],interests:["Food experiences"],notes:"Private adventure"}};
  let v=await readPilot(tokens[0]);assert.equal(v.homeZip,"75501");assert.equal(v.pilotKind,"paraclete");assert.equal(v.personalPlan.budget,null);assert.equal(v.shared,null);assert.equal(v.reveal,null);assert.equal(v.concierge,null);await assert.rejects(updatePilot(tokens[0],{action:"submit",response:response()}),/not available/);await assert.rejects(updatePilot(tokens[0],{action:"plan-intake",plan:{...plan,adventure:null},submit:true}),/Complete your adventure/);
  // Each thumb-first selection saves a private, resumable draft without changing submitted values.
  const firstDraft={...v.personalPlan,budget:120,budgetBasis:"whole-adventure"};
  v=await updatePilot(tokens[0],{action:"plan-intake-draft",draft:{step:1,plan:firstDraft}});
  assert.equal(v.homeZip,"75501");assert.equal(v.personalPlanDraft.step,1);assert.equal(v.personalPlanDraft.plan.budget,120);assert.equal(v.personalPlan.budget,null);
  assert.equal((await readPilot(tokens[1])).personalPlanDraft,null);assert.equal(row.responses[0],null);
  await assert.rejects(updatePilot(tokens[0],{action:"plan-intake-draft",draft:{step:1,plan:{...firstDraft,budget:-1}}}),/valid whole-adventure budget/);
  v=await updatePilot(tokens[0],{action:"plan-intake",plan:{...plan,local:null,adventure:null}});assert.equal(v.planBasicsReady,true);assert.equal(v.own,null);assert.equal(v.personalPlan.budget,120);assert.equal((await readPilot(tokens[1])).personalPlan.budget,null);assert.deepEqual((await readPilot(tokens[1])).submittedPreferences,[]);
  v=await updatePilot(tokens[0],{action:"plan-intake",plan,submit:true});assert.equal(v.own.consent,true);assert.equal(v.personalPlanDraft,null);assert.equal(v.planning,null);assert.equal((await readPilot(tokens[1])).submittedPreferences[0].adventure.notes,"Private adventure");assert.equal((await readPilot(tokens[1])).submittedPreferences.length,1);await assert.rejects(updatePilot(tokens[1],{action:"concierge-home"}),/submit their adventure preferences/);
  v=await updatePilot(tokens[1],{action:"plan-intake",plan:{...plan,budget:90},submit:true});assert.equal(v.planning.budget,90);assert.equal(v.planning.tasks.length,0);assert.equal(v.concierge.adventureReady,true);people[1].postal_code="71901";assert.equal((await readPilot(tokens[0])).homeZip,"75501");assert.equal((await readPilot(tokens[1])).homeZip,"71901");assert.equal((await readPilot(tokens[0])).registeredZip,null);people[1].postal_code="75501";assert.equal(row.assignment,undefined);assert.deepEqual(row.reveal_notice,["waiting","waiting"]);await assert.rejects(manageDiscoveryPilot({...admin,action:"discovery-pilot-next"}),/does not have story stages/);
  // Exact shared trip dates and a separate main date: identical activity days do not imply identical stays.
  const previous=new Date(Date.parse(day)-86400000).toISOString().slice(0,10),following=new Date(Date.parse(day)+86400000).toISOString().slice(0,10);
  const nightBefore={date:day,departureDate:previous,returnDate:day},nightAfter={date:day,departureDate:day,returnDate:following};
  await assert.rejects(updatePilot(tokens[0],{action:"plan-date",date:day,departureDate:following,returnDate:following}),/valid departure/);
  await updatePilot(tokens[0],{action:"plan-date",...nightAfter});
  v=await updatePilot(tokens[1],{action:"plan-date",...nightBefore});
  assert.equal(v.concierge.context.date,null);assert.deepEqual(v.planChoices.partner,{...nightAfter,tasks:{}});
  v=await updatePilot(tokens[1],{action:"plan-date",...nightAfter});assert.deepEqual(v.concierge.context.trip,nightAfter);assert.equal(v.concierge.context.overnightRequested,true);
  assert.equal(v.concierge.context.date,day);await assert.rejects(updatePilot(tokens[0],{action:"concierge-home"}),/overnight getaway/);
  v=await updatePilot(tokens[0],{action:"concierge-day-alternative",agree:true});
  v=await updatePilot(tokens[1],{action:"concierge-day-alternative",agree:true});assert.equal(v.concierge.context.dayPlanAgreed,true);
  v=await updatePilot(tokens[0],{action:"plan-date",...nightBefore});assert.equal(v.concierge.context.date,null);assert.equal(v.concierge.context.dayPlanAgreed,false);
  for(const t of tokens)await updatePilot(t,{action:"plan-date",date:day});
  v=await readPilot(tokens[0]);assert.deepEqual(v.planChoices.own,{date:day,tasks:{}});assert.equal(v.concierge.context.overnightRequested,false);
  assert.equal(v.concierge.sharedPreferences[0].budgetBasis,"whole-adventure");assert.equal(v.concierge.sharedPreferences[1].budget,90);
  // A provider outage must not remove the agreed date or prevent planning.
  const nearby={...plan,childcare:"Not needed",local:{...plan.local,destinationMode:"nearby"}};
  for(const t of tokens)await updatePilot(t,{action:"plan-intake",plan:nearby,submit:true});
  v=await updatePilot(tokens[0],{action:"concierge-research"});assert.equal(v.conciergeLive.researchUnavailable,true);assert.equal(v.concierge.context.date,day);assert.equal(v.personalPlan.local.destinationMode,"nearby");
  for(const t of tokens)await updatePilot(t,{action:"plan-intake",plan:{...plan,budget:t===tokens[0]?120:90},submit:true});
  v=await readPilot(tokens[0]);assert.equal(v.concierge.context.date,day);

  delete row.paraclete.intake[1].budgetBasis;await assert.rejects(updatePilot(tokens[0],{action:"concierge-home"}),/total budget for the whole adventure/);
  v=await updatePilot(tokens[1],{action:"plan-intake",plan:{...plan,budget:90},submit:true});assert.equal(v.planning.budgetConfirmed,true);
  v=await updatePilot(tokens[0],{action:"concierge-home"});assert.ok(v.concierge.parts.activity);await updatePilot(tokens[0],{action:"concierge-verify"});for(const part of ["restaurant","activity","logistics","romance"])for(const t of tokens){const now=await readPilot(t);await updatePilot(t,{action:"concierge-vote",part,version:now.concierge.parts[part].version,vote:"approved"})}v=await updatePilot(tokens[1],{action:"concierge-finalize"});assert.equal(v.concierge.finalized.date,day);
  const before=structuredClone(row.paraclete),submitted=structuredClone(row.responses),choicesBefore=structuredClone(row.plan_choices);
  v=await updatePilot(tokens[0],{action:"plan-intake-draft",draft:{step:1,plan:{...v.personalPlan,budget:180}}});
  assert.equal(v.personalPlanDraft.plan.budget,180);assert.deepEqual(row.paraclete,before);assert.deepEqual(row.responses,submitted);assert.deepEqual(row.plan_choices,choicesBefore);
  assert.equal((await readPilot(tokens[1])).personalPlanDraft,null);
  assert.equal((await manageDiscoveryPilot({...admin,action:"discovery-pilot-status"})).pilot.finalized,true);await updatePilot(tokens[0],{action:"withdraw"});assert.equal((await readPilot(tokens[1])).concierge,null);assert.equal((await readPilot(tokens[0])).personalPlan.budget,120);await manageDiscoveryPilot({...admin,action:"discovery-pilot-stop"});assert.ok(row.retired_at);assert.equal(legacy.retired_at,null);await assert.rejects(readPilot(tokens[0]),/expired invitation/);
 }finally{globalThis.fetch=original;for(const k of Object.keys(vars))if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k]}
});


test("shared customer entrypoint is private and legacy invitation fragments remain usable",()=>{
 const token="a".repeat(43),cfg=JSON.parse(readFileSync(new URL("../vercel.json",import.meta.url),"utf8"));
 assert.equal(pilotEntryPath("paraclete"),"/discovery-pilot/");assert.equal(pilotEntryPath("discovery"),"/discovery-pilot/");
 assert.equal(pilotEntryKind("/paraclete-pilot"),"paraclete");
 assert.equal(pilotRedirect("paraclete","/discovery-pilot/",token),null);
 assert.equal(pilotRedirect("discovery","/paraclete-pilot/",token),"/discovery-pilot/#"+token);
 assert.equal(pilotRedirect("paraclete","/paraclete-pilot/",token),"/discovery-pilot/#"+token);
 for(const source of ["/paraclete-pilot","/paraclete-pilot/"])assert.ok(cfg.rewrites.some(r=>r.source===source&&r.destination==="/discovery-pilot/index.html"));
 const headers=cfg.headers.find(h=>h.source==="/paraclete-pilot").headers;
 assert.ok(headers.some(h=>h.key==="Referrer-Policy"&&h.value==="no-referrer"));
 assert.ok(headers.some(h=>h.key==="Cache-Control"&&h.value.includes("no-store")));
 assert.ok(readFileSync(new URL("../discovery-pilot/index.html",import.meta.url),"utf8").includes("/paraclete-pilot/experience.css"));
});

