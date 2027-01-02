import {clearGetaway} from "../discovery-pilot/getaway-flow.mjs";
import {createHash,randomBytes,randomUUID} from "node:crypto";
import {storySupabaseBase,storySupabaseHeaders,PRODUCTION_URL} from "./jj4-database-config.mjs";
import {eligiblePairs,pilotSmsReady,sendSms} from "./jj41-sms-core.mjs";
import {validateLocal,validateAdventure,initial,reset,viewConcierge,preferenceSummary,applyAction,dateChanged,context,reserve,researchCost,localResearch,verifyPlan,ensureDayPlan,discoveryCuisineResearch,googleEnabled} from "./paraclete-planner.mjs";
import {normalizeTrip,sameTrip,tripPayload,tripOptions} from "../discovery-pilot/trip-dates.mjs";
import {pilotEntryPath} from "../discovery-pilot/pilot-entry.mjs";
const TABLE="anthos_discovery_pilots", PETAL="money-stewardship", uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hash=t=>createHash("sha256").update(t).digest("hex"), fail=(m,status=400)=>{throw Object.assign(Error(m),{status})}, now=()=>new Date().toISOString();
async function db(table,params={},method="GET",body){
 const base=storySupabaseBase(),key=process.env.SUPABASE_SECRET_KEY?.trim()||process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
 if(!key||process.env.VERCEL_ENV==="preview"&&(process.env.ANTHOS_QA_STRICT_ISOLATION!=="1"||new URL(base).origin===PRODUCTION_URL))fail("Discovery storage is unavailable.",503);
 const u=new URL(base+table);for(const [k,v] of Object.entries(params))u.searchParams.set(k,String(v));
 const res=await fetch(u,{method,headers:storySupabaseHeaders(key),...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(12000)});
 if(!res.ok)fail(res.status===409?"A pilot already exists or changed. Refresh and try again.":"Discovery storage is temporarily unavailable.",res.status===409?409:502);
 return res.json();
}
// Shared, service-role-only destination taxonomy cache. A short lease prevents stampedes.
function viatorCache(){
 const table="anthos_viator_destination_cache",filter=id=>({id:"eq."+id});
 return {
  load:async id=>(await db(table,{...filter(id),limit:1}))[0],
  claim:async(id,now,lease)=>(await db(table,{...filter(id),or:"(refresh_until.is.null,refresh_until.lt."+now+")"},"PATCH",{refresh_until:lease})).length===1,
  store:(id,lease,destinations,refreshed_at)=>db(table,{...filter(id),refresh_until:"eq."+lease},"PATCH",{destinations,refreshed_at,refresh_until:null}),
  release:(id,lease)=>db(table,{...filter(id),refresh_until:"eq."+lease},"PATCH",{refresh_until:null})
 };
}
const current=r=>r&&!r.retired_at&&Date.parse(r.expires_at)>Date.now();
const ready=r=>r.responses.every(x=>x?.consent===true);
const isAdventure=r=>r.pilot_kind==="paraclete";
const kindFor=b=>{const k=b.pilotKind??"discovery";if(!["discovery","paraclete"].includes(k))fail("Unknown pilot experience.");return k};
const adventureSurvey={title:"Your shared adventure",questions:[]};
const name=(s)=>String(s||"Spouse").slice(0,60);
async function get(id){return (await db(TABLE,{id:"eq."+id,limit:1}))[0]}
async function patch(r,body){const [v]=await db(TABLE,{id:"eq."+r.id,revision:"eq."+r.revision,retired_at:"is.null"},"PATCH",{...body,revision:r.revision+1});if(!v)fail("Pilot changed. Refresh and try again.",409);return v}
async function pairValid(r,viewer=null){
 const members=await db("anthos_customer_directory",{id:"in.("+r.customer_ids.join(",")+")",select:"id,group_id,phone_e164,spouse_phone_e164,phone_verified_at,record_status,program,postal_code",limit:2});
 const a=members.find(x=>x.id===r.customer_ids[0]),b=members.find(x=>x.id===r.customer_ids[1]);
 if(!a||!b||a.group_id!==r.group_id||b.group_id!==r.group_id||!a.phone_verified_at||!b.phone_verified_at||a.record_status==="archived"||b.record_status==="archived"||a.program!=="standard"||b.program!=="standard"||a.phone_e164!==b.spouse_phone_e164||b.phone_e164!==a.spouse_phone_e164)fail("This couple invitation is no longer valid.",403);
 const zip=x=>/^\d{5}(?:-\d{4})?$/.test(x||"")?x.slice(0,5):null;
 const za=zip(a.postal_code),zb=zip(b.postal_code),homeZip=viewer===0?za:viewer===1?zb:null;
 const registeredZip=viewer!==null&&!ready(r)?homeZip:za===zb?za:za&&!zb?za:zb&&!za?zb:null;
 return {registeredZip,homeZip};
}
async function auth(token,sessionHash=null){
 if(typeof token!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(token))fail("Invalid or expired invitation.",401);
 const h=hash(token);let [r]=await db(TABLE,{or:"(token_a_hash.eq."+h+",token_b_hash.eq."+h+")",limit:1}),i;
 if(r){i=r.token_a_hash===h?0:1}
 else if(process.env.VERCEL_ENV==="production"&&process.env.ANTHOS_MOBILE_SIGNIN_ENABLED==="true"){
  // Account-issued handoffs are not legacy SMS invitations: require the same
  // verified host-only browser cookie, independently checked by the RPC.
  if(typeof sessionHash!=="string"||!/^[a-f0-9]{64}$/.test(sessionHash))fail("Invalid or expired invitation.",401);
  let grant;try{grant=await db("rpc/anthos_mobile_account_action",{},"POST",{p_action:"resolve-handoff",p_payload:{handoffHash:h,sessionHash}})}catch{fail("Invalid or expired invitation.",401)}
  if(!grant?.ok||typeof grant.pilotId!=="string"||typeof grant.customerId!=="string")fail("Invalid or expired invitation.",401);
  [r]=await db(TABLE,{id:"eq."+grant.pilotId,limit:1});i=r?.customer_ids?.indexOf(grant.customerId);
 }
 if(!current(r)||![0,1].includes(i))fail("Invalid or expired invitation.",401);
 const {registeredZip,homeZip}=await pairValid(r,i);return {r,i,registeredZip,homeZip};
}
const answerOK=(v,n)=>v===null||Number.isInteger(v)&&v>=0&&v<n;
const clean=(v,n)=>{if(typeof v!=="string"||v.length>n)fail("Invalid response text.");return v.trim()};
export function validate(d,x){
 if(!x||typeof x!=="object"||!x.answers||typeof x.answers!=="object"||typeof x.consent!=="boolean")fail("Complete the survey and make a sharing choice.");
 const answers={};for(const q of d.questions){const a=x.answers[q.id];if(!a||!answerOK(a.own,q.options.length)||!answerOK(a.pred??null,q.options.length))fail("Choose an answer or skip each question.");answers[q.id]={own:a.own,pred:a.pred??null}}
 if(!Array.isArray(x.tasks)||x.tasks.length>3||x.tasks.some(t=>!d.taskOptions.includes(t)))fail("Choose up to three tasks.");
 if(!d.adventureOptions.includes(x.style)||x.budget!==null&&!d.budgets.includes(x.budget)||x.duration!==null&&!d.durations.includes(x.duration))fail("Choose an adventure interest.");
 if(!Array.isArray(x.dates)||x.dates.length>14||x.dates.some(v=>typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v))fail("Enter valid potential dates.");
 if(x.childcare!==""&&!["Not needed","Arranged","Needs coordination","Prefer at-home"].includes(x.childcare))fail("Invalid childcare preference.");
 return {answers,tasks:[...new Set(x.tasks)],custom:clean(x.custom,200),style:x.style,budget:x.budget,duration:x.duration,dates:[...new Set(x.dates)].sort(),childcare:x.childcare,notes:clean(x.notes,300),consent:x.consent,...(x.local?{local:validateLocal(x.local)}:{}),submittedAt:now()};
}
// Partial draft values never count as submissions or approve sharing.
export function validateDraft(d,x,step,phase=null,deferred=false){
 if(!x||typeof x!=="object"||!x.answers||typeof x.answers!=="object"||!Number.isInteger(step)||step<0||step>d.questions.length+3)fail("Invalid saved survey step.");
 const answers={};
 for(const q of d.questions){const a=x.answers[q.id];if(a===undefined)continue;if(!a||typeof a!=="object")fail("Invalid draft answer.");
  const v={};for(const k of ["own","pred"])if(a[k]!==undefined){if(!answerOK(a[k],q.options.length))fail("Invalid draft answer.");v[k]=a[k]}answers[q.id]=v;
 }
 if(!Array.isArray(x.tasks)||x.tasks.length>3||x.tasks.some(t=>!d.taskOptions.includes(t)))fail("Choose up to three tasks.");
 if(x.style!==""&&!d.adventureOptions.includes(x.style)||x.budget!==null&&!d.budgets.includes(x.budget)||x.duration!==null&&!d.durations.includes(x.duration))fail("Invalid draft preference.");
 if(!Array.isArray(x.dates)||x.dates.length>14||x.dates.some(v=>!validDate(v)))fail("Enter valid dates.");
 if(x.childcare!==""&&!["Not needed","Arranged","Needs coordination","Prefer at-home"].includes(x.childcare))fail("Invalid childcare preference.");
 if(phase!==null&&(!["own","pred"].includes(phase)||phase==="pred"&&(step>=d.questions.length||answers[d.questions[step].id]?.own===undefined)))fail("Invalid saved survey position.");
 return {step,...(phase!==null?{phase}:{}),...(deferred===true?{deferred:true}:{}),response:{answers,tasks:[...new Set(x.tasks)],custom:clean(x.custom,200),style:x.style,budget:x.budget,duration:x.duration,dates:[...new Set(x.dates)].sort(),childcare:x.childcare,notes:clean(x.notes,300),consent:false,...(x.local?{local:validateLocal(x.local)}:{})},savedAt:now()};
}
const stable=v=>v===null||typeof v!=="object"?v:Array.isArray(v)?v.map(stable):Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])]));
const digest=v=>hash(JSON.stringify(stable(v)));
const without=(v,key)=>v?Object.fromEntries(Object.entries(v).filter(([k])=>k!==key)):null;
const sameContent=(a,b,key)=>digest(without(a,key))===digest(without(b,key));
export const discoveryVersion=(r,i)=>digest([r.responses[i]??null,r.drafts?.[i]??null]);
const validDate=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const emptyChoices=()=>[{tasks:{},date:null},{tasks:{},date:null}];
const noDrafts=()=>[null,null];
const emptyNotices=()=>["waiting","waiting"];
export function nextPlanChoice(r,i,b){
 if(!ready(r)||!r.planning)fail(isAdventure(r)?"Both spouses must submit their adventure preferences first.":"Both spouses must approve sharing first.",403);
 const choices=structuredClone(r.plan_choices||emptyChoices()),personal=choices[i],partner=choices[1-i];
 if(b.action==="plan-task"){
  if(!Number.isInteger(b.index)||b.index<0||b.index>=r.planning.tasks.length||!["proposed","accepted","done"].includes(b.state))fail("Invalid shared task.");
  const k=String(b.index);
  if(b.state==="done"&&(!["accepted","done"].includes(personal.tasks[k])||!["accepted","done"].includes(partner.tasks[k])))fail("Agree on the task together before marking it done.",409);
  if(b.state==="proposed")delete personal.tasks[k];else personal.tasks[k]=b.state;
 }else if(b.action==="plan-date"){
  if(b.date!==null&&!validDate(b.date))fail("Choose a valid date.");
  const hasRange=b.departureDate!==undefined||b.returnDate!==undefined;
  if(hasRange&&(!isAdventure(r)||!b.departureDate||!b.returnDate||!normalizeTrip(b)))fail("Choose valid departure, main adventure and return dates in order.");
  if(initial(r).memory.some(Boolean)&&!sameTrip(b,personal))fail("Your adventure already has saved memories; its date cannot be changed.",409);
  delete personal.departureDate;delete personal.returnDate;
  Object.assign(personal,tripPayload(b));
 }else fail("Unknown planning action.");
 return choices;
}
export function reveal(r,i){if(!ready(r))return null;const a=r.responses[i],b=r.responses[1-i];return r.survey.questions.map(q=>({title:q.title,prompt:q.prompt,own:q.options[a.answers[q.id].own]??"Skipped",partner:q.options[b.answers[q.id].own]??"Skipped",yourGuess:q.options[a.answers[q.id].pred]??"Skipped",partnerGuess:q.options[b.answers[q.id].pred]??"Skipped",reflection:q.reflection,purpose:q.purpose,id:q.id}))}
export function selectSlots(responses){
 const [a,b]=responses, diff=k=>a.answers[k]?.own!=null&&b.answers[k]?.own!=null&&a.answers[k].own!==b.answers[k].own;
 const shared=diff("purchase")?3:diff("repair")?4:diff("pressure")?2:diff("windfall")?1:diff("future")||diff("generosity")?5:1;
 // A difference is a topic preference, not a diagnosis or allegation of secret debt.
 const solo=responses.map(x=>x.answers.generosity?.own===2||x.answers.generosity?.own===3?3:x.answers.future?.own===0||x.answers.future?.own===3?5:1);
 return {shared,solo};
}
const CHILDCARE=["Not needed","Arranged","Needs coordination","Prefer at-home"];
export function personalPlan(r,i){
 const own=r.responses[i]??{},s=initial(r),saved=s.intake?.[i]??{};
 const local=s.settings[i]??saved.local??own.local??null;
 return {budget:saved.budget??own.budget??null,budgetBasis:saved.budgetBasis??null,duration:saved.duration??own.duration??null,dates:saved.dates??own.dates??[],tripOptions:saved.tripOptions??[],childcare:saved.childcare??own.childcare??"",notes:saved.notes??own.notes??"",adventure:saved.adventure??null,local:local?{...local,cuisines:s.cuisines[i]??local.cuisines??[]}:null};
}
const validBudget=n=>Number.isFinite(n)&&n>=1&&n<=10000&&Math.abs(Math.round(n*100)-n*100)<1e-7;
const validDuration=n=>[2,4,8,12,24,48,72].includes(n);
const basicsReady=(p,d)=>validBudget(p.budget)&&validDuration(p.duration)&&CHILDCARE.includes(p.childcare);
export function validatePlanIntake(d,x){
 if(!x||!validBudget(x.budget)||!validDuration(x.duration)||!CHILDCARE.includes(x.childcare))fail("Choose your budget, available time and childcare preference.");
 if(!Array.isArray(x.dates)||x.dates.length>14||x.dates.some(v=>!validDate(v)))fail("Enter valid potential dates.");
 if(x.tripOptions!==undefined&&(!Array.isArray(x.tripOptions)||x.tripOptions.length>14||x.tripOptions.some(t=>!t||!t.departureDate||!t.returnDate||!normalizeTrip(t))||tripOptions(x.dates,x.tripOptions).length>14))fail("Enter valid potential trip ranges, including the main adventure day.");
 const local=x.local?validateLocal(x.local):null;
 if(local&&local.childcareCost>x.budget)fail("Childcare exceeds your adventure budget.");
 if(x.budgetBasis!=null&&x.budgetBasis!=="whole-adventure")fail("Choose the total budget for the whole adventure.");
 return {budget:x.budget,...(x.budgetBasis?{budgetBasis:x.budgetBasis}:{}),duration:x.duration,dates:[...new Set(x.dates)].sort(),...(x.tripOptions!==undefined?{tripOptions:tripOptions([],x.tripOptions)}:{}),childcare:x.childcare,notes:clean(x.notes??"",300),local,...(x.adventure?{adventure:validateAdventure(x.adventure)}:{})};
}
// Private preference drafts do not alter submitted answers, shared constraints or an active itinerary.
export function validateParacleteDraft(survey,d){
 if(!d||!Number.isInteger(d.step)||d.step<0||d.step>8||!d.plan||typeof d.plan!=="object")fail("Invalid preference draft.");
 const x=d.plan;
 const checked=validatePlanIntake(survey,{...x,budget:10000,duration:x.duration??2,childcare:x.childcare||"Not needed"});
 if(x.budget!=null&&!validBudget(x.budget))fail("Choose a valid whole-adventure budget.");
 return {step:d.step,plan:{...checked,budget:x.budget??null,duration:x.duration??null,childcare:x.childcare||""}};
}
export function planning(r){
 if(!ready(r))return null;
 const [a,b]=r.responses, tasks=x=>[...new Set([...(x.tasks??[]),...(x.custom?[x.custom]:[])])],ta=tasks(a),tb=tasks(b);
 const [pa,pb]=[personalPlan(r,0),personalPlan(r,1)],complete=basicsReady(pa,r.survey)&&basicsReady(pb,r.survey);
 const ranges=complete&&isAdventure(r)?tripOptions(pa.dates,pa.tripOptions).filter(t=>tripOptions(pb.dates,pb.tripOptions).some(other=>sameTrip(t,other))):[];
 return {status:"proposed",tasks:[...new Set([...ta,...tb])].map(title=>({title,by:ta.includes(title)&&tb.includes(title)?"Both":ta.includes(title)?r.names[0]:r.names[1],status:"proposed"})),styles:isAdventure(r)?["A shared adventure"]:[...new Set([a.style,b.style])],intakeReady:complete,...(isAdventure(r)?{budgetConfirmed:pa.budgetBasis==="whole-adventure"&&pb.budgetBasis==="whole-adventure",tripOptions:ranges}:{}),budget:complete?Math.min(pa.budget,pb.budget):null,hours:complete?Math.min(pa.duration,pb.duration):null,dates:complete?pa.dates.filter(x=>pb.dates.includes(x)):[],childcare:complete?[pa.childcare,pb.childcare]:[],notes:complete?[pa.notes,pb.notes].filter(Boolean):[],next:"Choose a task and date together; confirm childcare and actual prices before committing. No reservation or calendar event has been created."};
}
async function episode(mode,slot){
 const [s]=await db("anthos_jj2_scenarios",{petal_slug:"eq."+PETAL,mode:"eq."+mode,slot:"eq."+slot,select:"id,title,learning_objective",limit:1});
 if(!s)fail("The selected episode is unavailable.",503);
 const [w]=await db("anthos_comic_workspaces",{scenario_id:"eq."+s.id,select:"id,revision,state",order:"revision.desc",limit:1});
 const chapters=Array.from({length:7},(_,i)=>{const c=w?.state?.chapters?.[i+1];if(!c||!Array.isArray(c.panels)||c.panels.length!==6||c.panels.some(p=>!Array.isArray(p.dialogue)))fail("The selected episode needs editorial preparation.",503);return {day:i+1,title:c.title,panels:c.panels.map(p=>({action:p.action,narration:p.narration,dialogue:p.dialogue.map(l=>({speaker:l.speaker,text:l.text}))}))}});
 return {title:s.title,objective:s.learning_objective,workspaceId:w.id,revision:w.revision,chapters,scriptPreview:true};
}
async function assign(responses){const slots=selectSlots(responses);const [shared,...solo]=await Promise.all([episode("shared",slots.shared),...slots.solo.map(s=>episode("individual",s))]);return {shared,solo}}
export function publicView(r,i,registeredZip=null){
 const unlocked=ready(r),own=r.responses[i],partner=r.responses[1-i];
 if(isAdventure(r)){const plan=personalPlan(r,i),s=initial(r);const submittedPreferences=r.responses.flatMap((x,j)=>x?.consent===true&&(unlocked||j===i||x.sharedOnSubmit===true)?[preferenceSummary(r,s,j,registeredZip)]:[]);return {ok:true,pilotKind:"paraclete",submittedPreferences,name:r.names[i],partnerName:r.names[1-i],survey:adventureSurvey,stateVersion:r.revision,own,partnerSubmitted:partner?.consent===true,partnerConsented:unlocked,stage:0,progress:r.progress[i],partnerProgress:null,reveal:null,shared:null,solo:null,registeredZip,personalPlan:plan,personalPlanDraft:r.drafts?.[i]?.paraclete??null,planBasicsReady:basicsReady(plan,r.survey),localDiscoveryReady:googleEnabled(),concierge:unlocked?viewConcierge(r,i,registeredZip):null,planning:unlocked?r.planning:null,planChoices:unlocked?{own:(r.plan_choices||emptyChoices())[i],partner:(r.plan_choices||emptyChoices())[1-i]}:null,expiresAt:r.expires_at}};
 return {ok:true,pilotKind:"discovery",name:r.names[i],partnerName:r.names[1-i],survey:r.survey,revision:r.survey_revision,stateVersion:r.revision,discoveryVersion:discoveryVersion(r,i),own,draft:unlocked?null:r.drafts?.[i]||null,partnerSubmitted:!!partner,partnerConsented:unlocked,stage:unlocked?r.stage:0,reveal:reveal(r,i),progress:r.progress[i],partnerProgress:unlocked?r.progress[1-i]:null,shared:unlocked&&r.stage>=1?(r.assignment?.shared??null):null,solo:unlocked&&r.stage>=2?(r.assignment?.solo?.[i]??null):null,registeredZip,personalPlan:own?personalPlan(r,i):null,planBasicsReady:!!own&&basicsReady(personalPlan(r,i),r.survey),localDiscoveryReady:googleEnabled(),concierge:unlocked?viewConcierge(r,i,registeredZip):null,planning:unlocked?r.planning:null,planChoices:unlocked?{own:(r.plan_choices||emptyChoices())[i],partner:(r.plan_choices||emptyChoices())[1-i]}:null,expiresAt:r.expires_at};
}
export async function readPilot(token,sessionHash=null){const {r,i,registeredZip,homeZip}=await auth(token,sessionHash);return {...publicView(r,i,registeredZip),homeZip}}
export async function statusPilot(token,sessionHash=null){const {r}=await auth(token,sessionHash);return {ok:true,stateVersion:r.revision}}
export async function updatePilot(token,b,sessionHash=null){
 let {r,i,registeredZip,homeZip}=await auth(token,sessionHash);
 if(isAdventure(r)&&!["plan-intake","plan-intake-draft","plan-date","withdraw"].includes(b.action)&&!(typeof b.action==="string"&&b.action.startsWith("concierge-")))fail("This action is not available in the Paraclete pilot.",400);
 if(b.action==="plan-local-research")return updatePersonalResearch(token,{r,i,registeredZip},sessionHash);
 if(b.action==="discovery-local-research")return updateDiscoveryCuisine(token,b,{r,i,registeredZip},sessionHash);
 if(typeof b.action==="string"&&b.action.startsWith("concierge-"))return {...await updateConcierge(token,b,{r,i,registeredZip},sessionHash),homeZip};
 for(let retry=0;retry<3;retry++){
  const responses=structuredClone(r.responses),progress=structuredClone(r.progress);let stage=r.stage,assignment=r.assignment,brief=r.planning;
  const drafts=structuredClone(r.drafts||noDrafts()),notices=structuredClone(r.reveal_notice||emptyNotices());let choices=structuredClone(r.plan_choices||emptyChoices());let paraclete=r.paraclete;
  if(b.action==="save-draft"){
   if(ready(r))fail("Shared answers are already unlocked.",409);
   const next=validateDraft(r.survey,b.response,b.step,b.phase??null,b.deferred===true);
   if(sameContent(drafts[i],next,"savedAt"))return {...publicView(r,i,registeredZip),homeZip};
   if(b.expectedVersion!==undefined&&b.expectedVersion!==discoveryVersion(r,i))fail("Your survey changed on another device. Reopen your saved survey before editing.",409);
   drafts[i]=next;
  }else if(b.action==="submit"){
   const next=validate(r.survey,b.response);
   // A retry of the same exact submission (including its sharing choice) is a
   // no-op, even after reveal, rather than a second submission or notice.
   if(!drafts[i]&&sameContent(responses[i],next,"submittedAt"))return {...publicView(r,i,registeredZip),homeZip};
   if(b.expectedVersion!==undefined&&b.expectedVersion!==discoveryVersion(r,i))fail("Your survey changed on another device. Reopen your saved survey before submitting.",409);
   if(responses[i]&&(r.stage>0||ready(r)))fail("The shared reveal has begun. Withdraw consent instead of editing submitted answers.",409);
   responses[i]=next;drafts[i]=null;
   if(responses.every(x=>x?.consent===true)){
    // Discovery is independently complete on mutual approval. Keep the
    // existing Money pilot assignment if available; never substitute a story
    // from another theme or make the reveal depend on an unpublished script.
    assignment=null;
    if((r.petal_slug??PETAL)===PETAL){try{assignment=await assign(responses)}catch{/* An unavailable or incomplete script cannot block the mutual reveal. */}}
    const s=initial(r);s.cuisines=responses.map((x,j)=>s.cuisines[j]??(s.intake?.[j]?.local?.cuisines?.length?s.intake[j].local.cuisines:x.local?.cuisines?.length?x.local.cuisines:null));paraclete=s;brief=planning({...r,responses,paraclete});stage=1;
    for(let j=0;j<2;j++)if(notices[j]==="waiting")notices[j]="pending";
   }
  }else if(b.action==="plan-intake-draft"){
   if(!isAdventure(r))fail("This draft belongs to the Paraclete pilot.");
   drafts[i]={paraclete:validateParacleteDraft(r.survey,b.draft)};
  }else if(b.action==="plan-intake"){
   if(!isAdventure(r)&&!responses[i])fail("Submit your Discovery interests first.",409);
   const next=validatePlanIntake(r.survey,b.plan),old=personalPlan(r,i),s=initial(r);
   if(next.budget===old.budget&&!next.budgetBasis&&old.budgetBasis)next.budgetBasis=old.budgetBasis;
   if(next.tripOptions===undefined&&old.tripOptions?.length)next.tripOptions=old.tripOptions;
   if(s.memory.some(Boolean)&&JSON.stringify(next)!==JSON.stringify(old))fail("This adventure already has saved memories.",409);
   const locality=v=>{if(!v)return null;const {cuisines,...rest}=v;return rest};
   const constraintsChanged=next.budget!==old.budget||next.duration!==old.duration||next.childcare!==old.childcare||JSON.stringify(locality(next.local))!==JSON.stringify(locality(old.local));
   const taste=next.local?.cuisines??old.local?.cuisines??[];
   const tasteChanged=JSON.stringify(taste)!==JSON.stringify(old.local?.cuisines??[]);
   s.intake??=[null,null];if(!next.adventure&&old.adventure)next.adventure=old.adventure;
   s.intake[i]=next;
   if(next.local)s.settings[i]=next.local;
   if(tasteChanged||s.cuisines[i]===null&&taste.length)s.cuisines[i]=taste.length?taste:null;
   if(constraintsChanged||tasteChanged||JSON.stringify(next.adventure??null)!==JSON.stringify(old.adventure??null))clearGetaway(s);
   if(constraintsChanged||JSON.stringify(next.adventure??null)!==JSON.stringify(old.adventure??null)){s.catalog={restaurant:[],activity:[]};delete s.discovery;delete s.dayPlanConsent;delete s.pairings;delete s.viatorCatalog;delete s.viatorSaved;delete s.curated;const romance=s.parts.romance;s.parts=romance?{romance}:{};delete s.verified;delete s.finalized}
   else if(tasteChanged&&s.parts.restaurant){delete s.parts.restaurant;delete s.verified;delete s.finalized}
   if(isAdventure(r)&&(b.submit===true||b.share===true)){if(!next.adventure||!next.local)fail("Complete your adventure preferences and travel details before submitting.",409);if(b.submit===true&&next.budgetBasis!=="whole-adventure")fail("Confirm your whole-adventure budget first.",409);responses[i]={consent:true,submittedAt:now(),...(b.submit===true||responses[i]?.sharedOnSubmit===true?{sharedOnSubmit:true}:{})}}
   if(isAdventure(r)&&b.submit===true)drafts[i]=null;
   paraclete=s;brief=planning({...r,responses,paraclete});
  }else if(b.action==="withdraw"){
   if(!responses[i])fail("No survey has been submitted.");
   responses[i].consent=false;stage=0;assignment=null;brief=null;choices=emptyChoices();paraclete=reset(r);const prior=initial(r);if(prior.intake)paraclete.intake=prior.intake;drafts[i]=null;progress[0]={shared:0,solo:0};progress[1]={shared:0,solo:0};
  }else if(b.action==="plan-task"||b.action==="plan-date"){
   choices=nextPlanChoice(r,i,b);
   if(b.action==="plan-date"&&!sameTrip(choices[i],r.plan_choices?.[i]))paraclete=dateChanged(r);
  }else if(b.action==="complete"){
   if(!ready(r))fail("Both spouses must approve sharing first.",403);
   const kind=b.kind,day=b.day;
   if(!["shared","solo"].includes(kind)||stage<1||kind==="solo"&&stage<2||!Number.isInteger(day)||day<1||day>7||!Number.isInteger(progress[i][kind])||day>progress[i][kind]+1)fail("Complete chapters in order.");
   const ep=kind==="shared"?assignment?.shared:assignment?.solo?.[i],ch=ep?.chapters?.[day-1];
   if(!ep||ep.scriptPreview!==true||ep.chapters?.length!==7||ch?.day!==day||ch.panels?.length!==6)fail("The assigned chapter is unavailable.",409);
   progress[i][kind]=Math.max(progress[i][kind],day);
   if(progress.every(p=>p.shared===7))stage=Math.max(stage,2);
   if(progress.every(p=>p.solo===7))stage=3;
  }else fail("Unknown action.");
  try{return {...publicView(await patch(r,{responses,progress,stage,assignment,planning:brief,drafts,reveal_notice:notices,plan_choices:choices,...(paraclete===undefined?{}:{paraclete})}),i,registeredZip),homeZip}}
  catch(e){if(e.status!==409||retry===2)throw e;const fresh=await auth(token,sessionHash);r=fresh.r;i=fresh.i;registeredZip=fresh.registeredZip;homeZip=fresh.homeZip}
 }
}
// Individual Paraclete research is independent of the interest survey and consent reveal.
async function updatePersonalResearch(token,{r,i,registeredZip},sessionHash){
 if(!r.responses[i])fail("Submit your Discovery interests first.",409);
 const plan=personalPlan(r,i);
 if(!basicsReady(plan,r.survey)||!plan.local||!(plan.local.city||plan.local.zip||registeredZip))fail("Save your budget and travel preferences first.",409);
 if(plan.childcare==="Prefer at-home")fail("You've chosen an at-home date.",409);
 if(plan.local.childcareCost>plan.budget)fail("Childcare exceeds your adventure budget.");
 const s=initial(r);s.discoveryLookups??=[0,0];
 if(s.discoveryLookups[i]>=4)fail("You've reached the individual search limit. Refine the date together in Plans.",429);
 reserve(s,2);s.discoveryLookups[i]++;
 r=await patch(r,{paraclete:s});
 const discoveryLocal=await discoveryCuisineResearch(plan,registeredZip);
 const fresh=await auth(token,sessionHash);if(fresh.r.revision!==r.revision)fail("Your plans changed. Refresh and try again.",409);
 return {...publicView(fresh.r,i,registeredZip),discoveryLocal};
}
// Private, authenticated Week 1 location lookup. Charge against the same permanent
// couple request budget, with an additional per-spouse limit, before calling Google.
async function updateDiscoveryCuisine(token,b,{r,i,registeredZip},sessionHash){
 if(ready(r))fail("Discovery is already shared. Find local options in Plans.",409);
 const step=r.survey.questions.length+2,draft=validateDraft(r.survey,b.response,step);
 if(!draft.response.local||draft.response.budget===null||!(draft.response.local.city||draft.response.local.zip||registeredZip))fail("Choose your location, radius and adventure budget first.");
 if(draft.response.childcare==="Prefer at-home")fail("You selected an at-home date.");
 if(draft.response.local.childcareCost>draft.response.budget)fail("Childcare exceeds your adventure budget.");
 const s=initial(r);s.discoveryLookups??=[0,0];
 if(s.discoveryLookups[i]>=4)fail("You've reached your Discovery search limit. You can continue and refine local options together in Plans.",429);
 reserve(s,2);s.discoveryLookups[i]++;
 const drafts=structuredClone(r.drafts||noDrafts());drafts[i]=draft;
 r=await patch(r,{drafts,paraclete:s});
 const discoveryLocal=await discoveryCuisineResearch(draft.response,registeredZip);
 const fresh=await auth(token,sessionHash);if(fresh.r.revision!==r.revision||ready(fresh.r))fail("Discovery changed. Refresh and try again.",409);
 return {...publicView(fresh.r,i,registeredZip),discoveryLocal};
}
// CAS guards all writes; reserve paid calls before contacting Google. No automatic
// retries on a charged operation. Results are discarded if another spouse changed the row.
async function updateConcierge(token,b,session,sessionHash){
 let {r,i,registeredZip}=session;
 if(!ready(r)||!r.planning)fail(isAdventure(r)?"Both spouses need to submit their adventure preferences first.":"Both spouses need to approve Discovery first.",403);
 if(r.planning.intakeReady===false)fail("Both spouses need to save their planning preferences first.",409);
 if(isAdventure(r)&&!initial(r).finalized&&[0,1].some(j=>personalPlan(r,j).budgetBasis!=="whole-adventure"))fail("Both spouses need to confirm the total budget for the whole adventure first.",409);
 if(b.action==="concierge-photo-upload"||b.action==="concierge-photo-read")return memoryPhoto(token,b,session,sessionHash);
 const external=["concierge-plan-options","concierge-discover","concierge-research","concierge-options","concierge-venues","concierge-verify"].includes(b.action);
 if(external){
  let s=initial(r),c=context(r,s,registeredZip);
  const optionalSearch=["concierge-plan-options","concierge-discover","concierge-research","concierge-options"].includes(b.action);
  if(b.action==="concierge-plan-options"){if(!s.getaway?.draft||s.finalized||s.memory.some(Boolean))fail("Open an unfinished shared plan first.",409)}
  else{if(s.getaway?.draft)fail("Use your shared plan to update this adventure.",409);if(b.action!=="concierge-discover")ensureDayPlan(c);else if(!c.overnightRequested||!c.adventureReady||s.finalized||s.memory.some(Boolean))fail("Getaway discovery is available while planning a shared overnight adventure.",409);}
  const homeVerify=b.action==="concierge-verify"&&s.parts.logistics?.mode==="home";
  if(!homeVerify){
   if(c.missing.some(Boolean)||!c.area||!c.date||c.homeRequired)fail("Complete the shared local planning details first.",409);
   if(optionalSearch&&!googleEnabled())return {...publicView(r,i,registeredZip),conciergeLive:{researchUnavailable:true}};
   s=reserve(s,researchCost(s,b.action));
   r=await patch(r,{paraclete:s});
  }
  let result;
  try{result=b.action==="concierge-verify"?await verifyPlan(r,s,registeredZip,fetch,viatorCache()):await localResearch(r,s,registeredZip,b.action,fetch,viatorCache());}
  catch(e){
   // Live suggestions are optional. Do not clear saved favorites or falsely verify venues.
   if(!optionalSearch||![422,502,503].includes(e.status))throw e;
   const fresh=await auth(token,sessionHash);if(!ready(fresh.r))fail("Refresh your shared plan.",409);
   return {...publicView(fresh.r,i,fresh.registeredZip),conciergeLive:{researchUnavailable:true}};
  }
  const fresh=await auth(token,sessionHash);if(fresh.r.revision!==r.revision||!ready(fresh.r))fail("Your partner changed the plan. Refresh before continuing.",409);
  return {...publicView(await patch(fresh.r,{paraclete:result.state}),i,registeredZip),conciergeLive:result.live};
 }
 for(let retry=0;retry<3;retry++){
  if(!ready(r)||!r.planning)fail(isAdventure(r)?"Both spouses need to submit their adventure preferences first.":"Both spouses need to approve Discovery first.",403);
 if(r.planning.intakeReady===false)fail("Both spouses need to save their planning preferences first.",409);
 if(isAdventure(r)&&!initial(r).finalized&&[0,1].some(j=>personalPlan(r,j).budgetBasis!=="whole-adventure"))fail("Both spouses need to confirm the total budget for the whole adventure first.",409);
  const s=applyAction(r,i,b,registeredZip);
  try{return publicView(await patch(r,{paraclete:s}),i,registeredZip)}
  catch(e){if(e.status!==409||retry===2)throw e;({r,i,registeredZip}=await auth(token,sessionHash))}
 }
}
const MEMORY_BUCKET="anthos-adventure-memories";
function memoryStorage(path){
 const key=process.env.SUPABASE_SECRET_KEY?.trim()||process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
 if(!key||!/^([0-9a-f-]{36})\/[01]-[0-9a-f-]{36}\.jpg$/i.test(path))fail("Invalid memory photo.",400);
 return {url:new URL(storySupabaseBase()).origin+"/storage/v1/object/"+MEMORY_BUCKET+"/"+path,headers:storySupabaseHeaders(key)};
}
async function memoryPhoto(token,b,{r,i,registeredZip},sessionHash){
 const s=initial(r);
 if(!s.finalized||(s.finalized.trip?.returnDate??s.finalized.date)>new Date().toISOString().slice(0,10))fail("Memories unlock on your adventure date.",409);
 if(b.action==="concierge-photo-read"){
  const who=b.who==="partner"?1-i:i,entry=s.memory[who];
  if(!entry?.photoPath)fail("No photo has been saved.",404);
  if(typeof entry.photoPath!=="string"||!entry.photoPath.startsWith(r.id+"/"+who+"-"))fail("Memory photo unavailable.",404);
  const {url,headers}=memoryStorage(entry.photoPath);
  const response=await fetch(url.replace("/object/","/object/authenticated/"),{headers,signal:AbortSignal.timeout(12000)});
  if(!response.ok)fail("Your memory photo could not be opened.",502);
  const bytes=Buffer.from(await response.arrayBuffer());if(bytes.length>220000||bytes[0]!==255||bytes[1]!==216)fail("Invalid memory photo.",502);
  const fresh=await auth(token,sessionHash);if(fresh.r.revision!==r.revision||!ready(fresh.r))fail("Your plan changed. Refresh before opening the photo.",409);
  return {...publicView(fresh.r,i,fresh.registeredZip),memoryPhoto:{who:b.who==="partner"?"partner":"own",jpeg:bytes.toString("base64")}};
 }
 if(typeof b.jpeg!=="string"||b.jpeg.length>300000||!/^[A-Za-z0-9+/]+={0,2}$/.test(b.jpeg))fail("Choose a JPEG photo under 220 KB.");
 const bytes=Buffer.from(b.jpeg,"base64");if(bytes.length<4||bytes.length>220000||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)fail("Invalid JPEG photo.");
 if(s.memory[i]?.photoPath)fail("A photo is already saved for your adventure. Keep it with the memory.",409);
 const path=r.id+"/"+i+"-"+randomUUID()+".jpg",{url,headers}=memoryStorage(path);
 const res=await fetch(url,{method:"POST",headers:{...headers,"Content-Type":"image/jpeg","x-upsert":"false"},body:bytes,signal:AbortSignal.timeout(12000)});
 if(!res.ok)fail("The photo could not be saved. Please try again.",502);
 // Don't associate a photo with a withdrawn or different planning revision.
 try{
  const fresh=await auth(token,sessionHash);if(fresh.r.revision!==r.revision||!ready(fresh.r))fail("Your plan changed. Please try saving the photo again.",409);
  s.memory[i]={...(s.memory[i]??{reflection:"",at:now()}),photoPath:path};
  return publicView(await patch(fresh.r,{paraclete:s}),i,registeredZip);
 }catch(e){
  // This is only cleanup of the new unassociated upload, never a saved user memory.
  if(e.status===409||e.status===403||e.status===401)await fetch(url,{method:"DELETE",headers,signal:AbortSignal.timeout(10000)}).catch(()=>{});throw e;
 }
}
async function suppressed(phone){return (await db("anthos_jj41_sms_suppression",{phone_e164:"eq."+phone,select:"phone_e164",limit:1})).length>0}
// Draft validation for an explicit private trial, not editorial certification.
export function usableSurvey(d){
 const words=x=>typeof x==="string"&&x.trim().length>0;
 const unique=x=>Array.isArray(x)&&x.length>0&&x.every(words)&&new Set(x.map(v=>v.trim().toLowerCase())).size===x.length;
 return !!d&&words(d.title)&&Array.isArray(d.questions)&&d.questions.length===8&&new Set(d.questions.map(q=>q.id)).size===8&&d.questions.every(q=>/^[a-z0-9-]{3,80}$/.test(q.id)&&words(q.title)&&words(q.prompt)&&words(q.purpose)&&words(q.reflection)&&q.options?.length===4&&unique(q.options))&&unique(d.taskOptions)&&unique(d.adventureOptions)&&Array.isArray(d.budgets)&&Array.isArray(d.durations);
}
export async function startDiscoveryPilot(b){
 if(!pilotSmsReady()||new URL(storySupabaseBase()).origin!==PRODUCTION_URL)fail("Production pilot SMS configuration is not enabled.",503);
 if(b.confirmed!==true||!uuid.test(b.husbandCustomerId||""))fail("Select a verified couple and confirm the private pilot.");
 const pair=(await eligiblePairs()).find(x=>x.husbandCustomerId===b.husbandCustomerId);if(!pair)fail("Both spouses need verified SMS consent.",403);
 const people=[pair.husband,pair.wife],kind=kindFor(b),isPlan=kind==="paraclete";
 for(const p of people)if(await suppressed(p.phone_e164))fail("One spouse has opted out of SMS.",409);
 let draft=null,petal=PETAL;
 if(!isPlan){
  petal=b.petal??PETAL;
  if(typeof petal!=="string"||!/^[a-z0-9-]{3,80}$/.test(petal))fail("Choose a valid monthly theme.");
  if(b.petal!==undefined){
   const [enabled]=await db("anthos_petals",{slug:"eq."+petal,enabled:"eq.true",select:"slug,name",limit:1});if(!enabled)fail("That monthly theme is not enabled.",409);
   if(!Number.isInteger(b.surveyRevision)||b.surveyRevision<1)fail("Choose a saved survey revision.",409);
  }
  const params={petal_slug:"eq."+petal,order:"revision.desc",limit:1,...(b.surveyRevision!==undefined?{revision:"eq."+b.surveyRevision}:{})};
  [draft]=await db("anthos_discovery_survey_revisions",params);
  if(!draft||!usableSurvey(draft.draft))fail("This theme needs a complete saved survey draft.",409);
 }
 const old=await db(TABLE,{group_id:"eq."+pair.husband.group_id,pilot_kind:"eq."+kind,retired_at:"is.null",limit:1});
 if(old[0]){if(current(old[0]))fail("An active "+(isPlan?"Paraclete":"Discovery")+" pilot exists. Stop it before starting another of this type.",409);await patch(old[0],{retired_at:now()})}
 const tokens=[randomBytes(32).toString("base64url"),randomBytes(32).toString("base64url")];
 let [r]=await db(TABLE,{},"POST",{id:randomUUID(),group_id:pair.husband.group_id,customer_ids:people.map(p=>p.id),names:people.map(p=>name(p.display_name)),pilot_kind:kind,petal_slug:isPlan?"paraclete":petal,survey_revision:isPlan?null:draft.revision,survey:isPlan?adventureSurvey:draft.draft,token_a_hash:hash(tokens[0]),token_b_hash:hash(tokens[1]),expires_at:new Date(Date.now()+35*86400000).toISOString()});
 const delivery=["pending","pending"];
 for(let i=0;i<2;i++){
  try{await pairValid(r);if(await suppressed(people[i].phone_e164))delivery[i]="stopped";else{
    const fresh=(await eligiblePairs()).find(x=>x.husbandCustomerId===b.husbandCustomerId);
    if(!fresh||[fresh.husband,fresh.wife][i].phone_e164!==people[i].phone_e164)delivery[i]="stopped";
    else {await sendSms(people[i].phone_e164,"Anthos: Your "+(isPlan?"Paraclete adventure planning":draft.draft.title+" Discovery")+" is ready. Open your private link: https://anthos.love"+pilotEntryPath(kind)+"#"+tokens[i]+" Reply STOP to opt out. Msg/data rates may apply.");delivery[i]="accepted";}
  }}catch{delivery[i]="unknown"}
 }
 for(let n=0;n<3;n++){try{r=await patch(r,{delivery});break}catch(e){if(e.status!==409||n===2)throw e;r=await get(r.id)}}
 return {ok:true,pilotId:r.id,delivery,message:"Private invitations created. Acceptance is not handset delivery."};
}
export async function manageDiscoveryPilot(b){
 if(!uuid.test(b.husbandCustomerId||""))fail("Select a verified couple.");
 const pair=(await eligiblePairs()).find(x=>x.husbandCustomerId===b.husbandCustomerId);if(!pair)fail("Verified couple unavailable.",403);
 const kind=kindFor(b);
 const [r]=await db(TABLE,{group_id:"eq."+pair.husband.group_id,pilot_kind:"eq."+kind,retired_at:"is.null",limit:1});
 if(!r)return {ok:true,pilot:null};
 let v=r;
 if(b.action==="discovery-pilot-stop"){if(b.confirmed!==true)fail("Confirm stopping this pilot.");v=await patch(r,{retired_at:now()})}
 if(b.action==="discovery-pilot-next"){if(kind==="paraclete")fail("Paraclete does not have story stages.");if(!current(r)||!ready(r))fail("Both spouses must submit and approve sharing first.",409);if(!r.assignment?.shared)fail("No Deep Dive is assigned for this theme yet.",409);v=await patch(r,{stage:Math.min(3,r.stage+1)})}
 return {ok:true,pilot:{id:v.id,kind,petal:v.petal_slug,surveyRevision:v.survey_revision,active:current(v),stage:v.stage,delivery:v.delivery,revealDelivery:v.reveal_notice||emptyNotices(),draftStarted:kind==="paraclete"?(initial(v).intake??[null,null]).map(Boolean):(v.drafts||noDrafts()).map(Boolean),completed:v.responses.map(x=>!!x),approved:v.responses.map(x=>x?.consent===true),progress:v.progress,names:v.names,finalized:!!initial(v).finalized}};
}

// Called only by the production clock. Claim before sending; ambiguous provider errors
// are not retried automatically. Do not store or reissue raw invitation tokens.
export async function tickDiscoveryNotices({
 enabled=()=>pilotSmsReady()&&new URL(storySupabaseBase()).origin===PRODUCTION_URL,
 pending=()=>db(TABLE,{pilot_kind:"eq.discovery",retired_at:"is.null",expires_at:"gt."+now(),reveal_notice:'cs.["pending"]',select:"id",order:"created_at.asc",limit:10}),
 loadRun=get,updateRun=patch,validatePair=pairValid,getPairs=eligiblePairs,isSuppressed=suppressed,send=sendSms
}={}){
 if(!enabled())return {accepted:0,unknown:0,stopped:0};
 const records=await pending();
 const result={accepted:0,unknown:0,stopped:0};
 for(const record of records)for(let i=0;i<2;i++){
  let r=await loadRun(record.id);if(!current(r)||isAdventure(r)||!ready(r)||r.reveal_notice?.[i]!=="pending")continue;
  const claimed=[...r.reveal_notice];claimed[i]="sending";
  try{r=await updateRun(r,{reveal_notice:claimed})}catch(e){if(e.status===409)continue;throw e}
  let state="unknown";
  try{
   const fresh=await loadRun(r.id);
   if(!current(fresh)||!ready(fresh))state=current(fresh)?"pending":"stopped";
   else{
    await validatePair(fresh);
    const pair=(await getPairs()).find(p=>p.husbandCustomerId===fresh.customer_ids[0]&&p.wife.id===fresh.customer_ids[1]);
    const person=pair&&[pair.husband,pair.wife][i];
    if(!person||await isSuppressed(person.phone_e164))state="stopped";
    else{
     await send(person.phone_e164,"Anthos: Your Discovery is ready to reveal! You both finished and approved sharing. Open your original private Anthos link to see your answers together. Reply STOP to opt out, HELP for help. Msg/data rates may apply.");
     state="accepted";
    }
   }
  }catch(e){state=e.status===403?"stopped":"unknown"}
  if(state!=="pending")result[state]=(result[state]||0)+1;
  for(let j=0;j<3;j++){
   const fresh=await loadRun(r.id);if(!current(fresh)||fresh.reveal_notice?.[i]!=="sending")break;
   const delivery=[...fresh.reveal_notice];delivery[i]=state;
   try{await updateRun(fresh,{reveal_notice:delivery});break}catch(e){if(e.status!==409||j===2)throw e}
  }
 }
 return result;
}




