// Admin-only Discovery editorial persistence. No customer data or publication.
import {storySupabaseBase,storySupabaseHeaders,PRODUCTION_URL} from "./jj4-database-config.mjs";
const table="anthos_discovery_survey_revisions";
export const auditLabels=["Question purpose and wording","Neutral answer choices","Constructive reveal prompts","Useful and manageable shared tasks","Adventure constraints and privacy","Mobile review"];
const bad=(m,status=400)=>{throw Object.assign(new Error(m),{status})};
const text=(v,max)=>{if(typeof v!=="string"||v.length>max)bad("Invalid survey text.");return v.trim()};
const list=(v,max,n)=>{if(!Array.isArray(v)||v.length>n)bad("Invalid survey list.");return v.map(x=>text(x,max))};
const numbers=v=>{if(!Array.isArray(v)||v.length>20||v.some(x=>!Number.isInteger(x)||x<0||x>100000))bad("Use valid nonnegative whole numbers for budget and time.");return [...new Set(v)]};
const slug=s=>{if(typeof s!=="string"||!/^[a-z0-9-]{3,80}$/.test(s))bad("Invalid petal.");return s};
export function normalizeDraft(input,petal){
 if(!input||typeof input!=="object"||!Array.isArray(input.questions)||input.questions.length!==8)bad("A survey draft must contain eight relationship questions.");
 const seen=new Set();
 const questions=input.questions.map(q=>{const id=slug(q?.id);if(seen.has(id))bad("Duplicate question ID.");seen.add(id);if(!Array.isArray(q.options)||q.options.length!==4)bad("Each question requires four answer fields.");return {id,title:text(q.title,160),prompt:text(q.prompt,1200),options:list(q.options,400,4),purpose:text(q.purpose,1000),reflection:text(q.reflection,1000)}});
 const scheduling=input.scheduling||{};
 const draft={version:petal.slug+"-draft",title:petal.name,status:"draft",questions,taskOptions:list(input.taskOptions,400,30),adventureOptions:list(input.adventureOptions,400,30),budgets:numbers(input.budgets),durations:numbers(input.durations),scheduling:{availability:text(scheduling.availability??"Select potential dates",800),childcare:text(scheduling.childcare??"Childcare arrangements",800),notes:text(scheduling.notes??"Special considerations",800)}};
 if(JSON.stringify(draft).length>28000)bad("Draft exceeds save size limit.");
 return draft;
}
export function normalizeChecks(values){if(!Array.isArray(values)||values.some(x=>!auditLabels.includes(x)))bad("Invalid editorial checks.");return [...new Set(values)]}
async function db(resource,params={},method="GET",body){
 const base=storySupabaseBase();
 if(process.env.VERCEL_ENV==="preview"&&(process.env.ANTHOS_QA_STRICT_ISOLATION!=="1"||new URL(base).origin===PRODUCTION_URL))bad("Preview storage is disabled unless isolated from production.",503);
 const key=process.env.SUPABASE_SECRET_KEY?.trim()||process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
 if(!key)bad("Discovery storage is not configured.",503);
 const url=new URL(base+resource);for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
 const res=await fetch(url,{method,headers:storySupabaseHeaders(key),...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)});
 if(!res.ok)bad(res.status===409?"Another save already changed this draft. Reload the latest revision before saving again.":"Discovery storage rejected the request ("+res.status+").",res.status===409?409:502);
 return res.json();
}
async function petals(){return db("anthos_petals",{select:"slug,name,sort_order",enabled:"eq.true",order:"sort_order.asc"})}
async function revisions(petal){return db(table,{petal_slug:"eq."+slug(petal),select:"revision,created_at",order:"revision.desc",limit:"50"})}
export async function readDiscovery(petal,requestedRevision){
 const all=await petals(),p=all.find(x=>x.slug===(petal||"money-stewardship"));if(!p)bad("Unknown or disabled petal.",404);
 const history=await revisions(p.slug);
 let rows=await db(table,{petal_slug:"eq."+p.slug,select:"petal_slug,revision,draft,editorial_checks,created_at",order:"revision.desc",limit:"1",...(requestedRevision?{revision:"eq."+requestedRevision}:{})});
 const heads=await db(table,{select:"petal_slug",order:"petal_slug.asc",limit:"1000"});
 return {ok:true,petals:all,authored:[...new Set(heads.map(x=>x.petal_slug))],record:rows[0]||null,history};
}
export async function saveDiscovery(body){
 const p=(await petals()).find(x=>x.slug===slug(body.petal));if(!p)bad("Unknown or disabled petal.",404);
 const expected=body.expectedRevision;if(!Number.isInteger(expected)||expected<0)bad("Missing valid revision.");
 const draft=normalizeDraft(body.draft,p),editorial_checks=normalizeChecks(body.checks);
 const history=await revisions(p.slug),latest=history[0]?.revision||0;
 if(expected!==latest)bad("A newer draft exists. Reload the latest revision before saving again.",409);
 const rows=await db(table,{},"POST",{petal_slug:p.slug,revision:expected+1,draft,editorial_checks});
 if(rows.length!==1)bad("Save could not be verified.",502);
 return {ok:true,record:rows[0],history:[{revision:rows[0].revision,created_at:rows[0].created_at},...history].slice(0,50)};
}
