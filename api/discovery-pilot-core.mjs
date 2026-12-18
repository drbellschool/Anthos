import {createHash,randomBytes,randomUUID} from "node:crypto";
import {storySupabaseBase,storySupabaseHeaders,PRODUCTION_URL} from "./jj4-database-config.mjs";
import {eligiblePairs,pilotSmsReady,sendSms} from "./jj41-sms-core.mjs";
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
const current=r=>r&&!r.retired_at&&Date.parse(r.expires_at)>Date.now();
const ready=r=>r.responses.every(x=>x?.consent===true);
const name=(s)=>String(s||"Spouse").slice(0,60);
async function get(id){return (await db(TABLE,{id:"eq."+id,limit:1}))[0]}
async function patch(r,body){const [v]=await db(TABLE,{id:"eq."+r.id,revision:"eq."+r.revision,retired_at:"is.null"},"PATCH",{...body,revision:r.revision+1});if(!v)fail("Pilot changed. Refresh and try again.",409);return v}
async function pairValid(r){
 const members=await db("anthos_customer_directory",{id:"in.("+r.customer_ids.join(",")+")",select:"id,group_id,phone_e164,spouse_phone_e164,phone_verified_at,record_status,program",limit:2});
 const a=members.find(x=>x.id===r.customer_ids[0]),b=members.find(x=>x.id===r.customer_ids[1]);
 if(!a||!b||a.group_id!==r.group_id||b.group_id!==r.group_id||!a.phone_verified_at||!b.phone_verified_at||a.record_status==="archived"||b.record_status==="archived"||a.program!=="standard"||b.program!=="standard"||a.phone_e164!==b.spouse_phone_e164||b.phone_e164!==a.spouse_phone_e164)fail("This couple invitation is no longer valid.",403);
}
async function auth(token){if(typeof token!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(token))fail("Invalid or expired invitation.",401);const h=hash(token),[r]=await db(TABLE,{or:"(token_a_hash.eq."+h+",token_b_hash.eq."+h+")",limit:1});if(!current(r))fail("Invalid or expired invitation.",401);await pairValid(r);return {r,i:r.token_a_hash===h?0:1}}
const answerOK=(v,n)=>v===null||Number.isInteger(v)&&v>=0&&v<n;
const clean=(v,n)=>{if(typeof v!=="string"||v.length>n)fail("Invalid response text.");return v.trim()};
export function validate(d,x){
 if(!x||typeof x!=="object"||!x.answers||typeof x.answers!=="object"||typeof x.consent!=="boolean")fail("Complete the survey and make a sharing choice.");
 const answers={};for(const q of d.questions){const a=x.answers[q.id];if(!a||!answerOK(a.own,q.options.length)||!answerOK(a.pred,q.options.length))fail("Choose an answer or skip each question.");answers[q.id]={own:a.own,pred:a.pred}}
 if(!Array.isArray(x.tasks)||x.tasks.length>3||x.tasks.some(t=>!d.taskOptions.includes(t)))fail("Choose up to three tasks.");
 if(!d.adventureOptions.includes(x.style)||!d.budgets.includes(x.budget)||!d.durations.includes(x.duration))fail("Choose adventure preferences.");
 if(!Array.isArray(x.dates)||x.dates.length>14||x.dates.some(v=>typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v))fail("Enter valid potential dates.");
 if(!["Not needed","Arranged","Needs coordination","Prefer at-home"].includes(x.childcare))fail("Choose childcare preferences.");
 return {answers,tasks:[...new Set(x.tasks)],custom:clean(x.custom,200),style:x.style,budget:x.budget,duration:x.duration,dates:[...new Set(x.dates)].sort(),childcare:x.childcare,notes:clean(x.notes,300),consent:x.consent,submittedAt:now()};
}
export function reveal(r,i){if(!ready(r))return null;const a=r.responses[i],b=r.responses[1-i];return r.survey.questions.map(q=>({title:q.title,prompt:q.prompt,own:q.options[a.answers[q.id].own]??"Skipped",partner:q.options[b.answers[q.id].own]??"Skipped",yourGuess:q.options[a.answers[q.id].pred]??"Skipped",partnerGuess:q.options[b.answers[q.id].pred]??"Skipped",reflection:q.reflection}))}
export function selectSlots(responses){
 const [a,b]=responses, diff=k=>a.answers[k]?.own!=null&&b.answers[k]?.own!=null&&a.answers[k].own!==b.answers[k].own;
 const shared=diff("purchase")?3:diff("repair")?4:diff("pressure")?2:diff("windfall")?1:diff("future")||diff("generosity")?5:1;
 // A difference is a topic preference, not a diagnosis or allegation of secret debt.
 const solo=responses.map(x=>x.answers.generosity?.own===2||x.answers.generosity?.own===3?3:x.answers.future?.own===0||x.answers.future?.own===3?5:1);
 return {shared,solo};
}
export function planning(r){
 if(!ready(r))return null;const [a,b]=r.responses, tasks=x=>[...new Set([...x.tasks,...(x.custom?[x.custom]:[])])],ta=tasks(a),tb=tasks(b);
 return {status:"proposed",tasks:[...new Set([...ta,...tb])].map(title=>({title,by:ta.includes(title)&&tb.includes(title)?"Both":ta.includes(title)?r.names[0]:r.names[1],status:"proposed"})),styles:[...new Set([a.style,b.style])],budget:Math.min(a.budget,b.budget),hours:Math.min(a.duration,b.duration),dates:a.dates.filter(x=>b.dates.includes(x)),childcare:[a.childcare,b.childcare],notes:[a.notes,b.notes].filter(Boolean),next:"Choose a task and date together; confirm childcare and actual prices before committing. No reservation or calendar event has been created."};
}
async function episode(mode,slot){
 const [s]=await db("anthos_jj2_scenarios",{petal_slug:"eq."+PETAL,mode:"eq."+mode,slot:"eq."+slot,select:"id,title,learning_objective",limit:1});
 if(!s)fail("The selected episode is unavailable.",503);
 const [w]=await db("anthos_comic_workspaces",{scenario_id:"eq."+s.id,select:"id,revision,state",order:"revision.desc",limit:1});
 const chapters=Array.from({length:7},(_,i)=>{const c=w?.state?.chapters?.[i+1];if(!c||!Array.isArray(c.panels)||c.panels.length!==6||c.panels.some(p=>!Array.isArray(p.dialogue)))fail("The selected episode needs editorial preparation.",503);return {day:i+1,title:c.title,panels:c.panels.map(p=>({action:p.action,narration:p.narration,dialogue:p.dialogue.map(l=>({speaker:l.speaker,text:l.text}))}))}});
 return {title:s.title,objective:s.learning_objective,workspaceId:w.id,revision:w.revision,chapters,scriptPreview:true};
}
async function assign(responses){const slots=selectSlots(responses);const [shared,...solo]=await Promise.all([episode("shared",slots.shared),...slots.solo.map(s=>episode("individual",s))]);return {shared,solo}}
export function publicView(r,i){
 const unlocked=ready(r),own=r.responses[i],partner=r.responses[1-i];
 return {ok:true,name:r.names[i],partnerName:r.names[1-i],survey:r.survey,revision:r.survey_revision,own,partnerSubmitted:!!partner,partnerConsented:unlocked,stage:unlocked?r.stage:0,reveal:reveal(r,i),progress:r.progress[i],partnerProgress:unlocked?r.progress[1-i]:null,shared:unlocked&&r.stage>=1?r.assignment?.shared:null,solo:unlocked&&r.stage>=2?r.assignment?.solo?.[i]:null,planning:unlocked&&r.stage>=3?r.planning:null,expiresAt:r.expires_at};
}
export async function readPilot(token){const {r,i}=await auth(token);return publicView(r,i)}
export async function updatePilot(token,b){
 let {r,i}=await auth(token);
 for(let retry=0;retry<3;retry++){
  const responses=structuredClone(r.responses),progress=structuredClone(r.progress);let stage=r.stage,assignment=r.assignment,brief=r.planning;
  if(b.action==="submit"){
   if(responses[i]&&r.stage>0)fail("The shared reveal has begun. Withdraw consent instead of editing submitted answers.",409);
   responses[i]=validate(r.survey,b.response);
   if(responses.every(x=>x?.consent===true)){assignment=await assign(responses);brief=planning({...r,responses});stage=1;}
  }else if(b.action==="withdraw"){
   if(!responses[i])fail("No survey has been submitted.");
   responses[i].consent=false;stage=0;assignment=null;brief=null;progress[0]={shared:0,solo:0};progress[1]={shared:0,solo:0};
  }else if(b.action==="complete"){
   if(!ready(r))fail("Both spouses must approve sharing first.",403);
   const kind=b.kind,day=b.day;
   if(!["shared","solo"].includes(kind)||kind==="solo"&&stage<2||!Number.isInteger(day)||day<1||day>7||day>progress[i][kind]+1)fail("Complete chapters in order.");
   progress[i][kind]=Math.max(progress[i][kind],day);
   if(progress.every(p=>p.shared===7))stage=Math.max(stage,2);
   if(progress.every(p=>p.solo===7))stage=3;
  }else fail("Unknown action.");
  try{return publicView(await patch(r,{responses,progress,stage,assignment,planning:brief}),i)}
  catch(e){if(e.status!==409||retry===2)throw e;const fresh=await auth(token);r=fresh.r;i=fresh.i}
 }
}
async function suppressed(phone){return (await db("anthos_jj41_sms_suppression",{phone_e164:"eq."+phone,select:"phone_e164",limit:1})).length>0}
export async function startDiscoveryPilot(b){
 if(!pilotSmsReady()||new URL(storySupabaseBase()).origin!==PRODUCTION_URL)fail("Production pilot SMS configuration is not enabled.",503);
 if(b.confirmed!==true||!uuid.test(b.husbandCustomerId||""))fail("Select a verified couple and confirm the private pilot.");
 const pair=(await eligiblePairs()).find(x=>x.husbandCustomerId===b.husbandCustomerId);if(!pair)fail("Both spouses need verified SMS consent.",403);
 const people=[pair.husband,pair.wife];
 for(const p of people)if(await suppressed(p.phone_e164))fail("One spouse has opted out of SMS.",409);
 const [draft]=await db("anthos_discovery_survey_revisions",{petal_slug:"eq."+PETAL,order:"revision.desc",limit:1});if(!draft)fail("Money & Stewardship has no saved survey.",409);
 const old=await db(TABLE,{group_id:"eq."+pair.husband.group_id,retired_at:"is.null",limit:1});
 if(old[0]){if(current(old[0]))fail("An active Discovery pilot exists. Stop it before starting another.",409);await patch(old[0],{retired_at:now()})}
 const tokens=[randomBytes(32).toString("base64url"),randomBytes(32).toString("base64url")];
 let [r]=await db(TABLE,{},"POST",{id:randomUUID(),group_id:pair.husband.group_id,customer_ids:people.map(p=>p.id),names:people.map(p=>name(p.display_name)),petal_slug:PETAL,survey_revision:draft.revision,survey:draft.draft,token_a_hash:hash(tokens[0]),token_b_hash:hash(tokens[1])});
 const delivery=["pending","pending"];
 for(let i=0;i<2;i++){
  try{await pairValid(r);if(await suppressed(people[i].phone_e164))delivery[i]="stopped";else{
    const fresh=(await eligiblePairs()).find(x=>x.husbandCustomerId===b.husbandCustomerId);
    if(!fresh||[fresh.husband,fresh.wife][i].phone_e164!==people[i].phone_e164)delivery[i]="stopped";
    else {await sendSms(people[i].phone_e164,"Anthos: Your Money & Stewardship Discovery is ready. Open your private link: https://anthos.love/discovery-pilot/#"+tokens[i]+" Reply STOP to opt out. Msg/data rates may apply.");delivery[i]="accepted";}
  }}catch{delivery[i]="unknown"}
 }
 for(let n=0;n<3;n++){try{r=await patch(r,{delivery});break}catch(e){if(e.status!==409||n===2)throw e;r=await get(r.id)}}
 return {ok:true,pilotId:r.id,delivery,message:"Private invitations created. Acceptance is not handset delivery."};
}
export async function manageDiscoveryPilot(b){
 if(!uuid.test(b.husbandCustomerId||""))fail("Select a verified couple.");
 const pair=(await eligiblePairs()).find(x=>x.husbandCustomerId===b.husbandCustomerId);if(!pair)fail("Verified couple unavailable.",403);
 const [r]=await db(TABLE,{group_id:"eq."+pair.husband.group_id,retired_at:"is.null",limit:1});
 if(!r)return {ok:true,pilot:null};
 let v=r;
 if(b.action==="discovery-pilot-stop"){if(b.confirmed!==true)fail("Confirm stopping this pilot.");v=await patch(r,{retired_at:now()})}
 if(b.action==="discovery-pilot-next"){if(!current(r)||!ready(r))fail("Both spouses must submit and approve sharing first.",409);v=await patch(r,{stage:Math.min(3,r.stage+1)})}
 return {ok:true,pilot:{id:v.id,active:current(v),stage:v.stage,delivery:v.delivery,completed:v.responses.map(x=>!!x),approved:v.responses.map(x=>x?.consent===true),progress:v.progress,names:v.names}};
}
