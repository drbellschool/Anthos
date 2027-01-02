// Production mobile-first account. Reuses Anthos's verified CRM phones and Telnyx.
// No email login, no Auth user duplication, no raw identity supplied by browser.
import {createHash,randomBytes} from "node:crypto";
import {MOBILE_COOKIE as COOKIE,readMobileCookie} from "../lib/mobile-session-cookie.mjs";
const BASE="https://kstluxwgrrgdbjyloscb.supabase.co/rest/v1/rpc/anthos_mobile_account_action";
const JOURNEY="https://kstluxwgrrgdbjyloscb.supabase.co/rest/v1/rpc/anthos_mobile_journey_action";
const STORY=BASE.replace("anthos_mobile_account_action","anthos_mobile_story_action");
const CANONICAL="https://anthos.love",AGE=90*86400;
const phonePattern=/^\+[1-9]\d{7,14}$/,tokenPattern=/^[A-Za-z0-9_-]{43}$/;
const hash=t=>createHash("sha256").update(t).digest("hex");
const newToken=()=>randomBytes(32).toString("base64url");
const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
const json=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{...headers,...extra}});
// Keep the cookie host-only and HttpOnly; same-origin POST + Origin validation still guards mutations.
const deviceCookie=(token,seconds)=>({"Set-Cookie":COOKIE+"="+token+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age="+Math.max(0,Math.min(AGE,Number.isSafeInteger(seconds)?seconds:7*86400))});
const expire=COOKIE+"=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0";
const generic={ok:true,message:"If that mobile number is registered and eligible, Anthos will text you a private sign-in link. Check your messages."};
export function normalizeMobile(value){
 if(typeof value!=="string"||value.length>32)return null;
 let p=value.trim().replace(/[\s().-]/g,"");
 if(/^\d{10}$/.test(p))p="+1"+p;else if(/^1\d{10}$/.test(p))p="+"+p;
 return phonePattern.test(p)?p:null;
}
function config(env){
 const key=env.SUPABASE_SECRET_KEY?.trim()||env.SUPABASE_SERVICE_ROLE_KEY?.trim();
 return env.VERCEL_ENV==="production"&&env.ANTHOS_MOBILE_SIGNIN_ENABLED==="true"&&key
 ?{key,telnyx:env.TELNYX_API_KEY,from:env.TELNYX_FROM_NUMBER,sms:env.TELNYX_REGISTRATION_ENABLED==="true"}:null;
}
async function rpc(c,action,payload,fetcher){
 const res=await fetcher(action.startsWith("journey-")?JOURNEY:action.startsWith("story-")?STORY:BASE,{method:"POST",headers:{apikey:c.key,"Content-Type":"application/json",Accept:"application/json",...(!c.key.startsWith("sb_secret_")?{Authorization:"Bearer "+c.key}:{})},body:JSON.stringify({p_action:action,p_payload:payload}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
 const b=await res.json().catch(()=>null);
 if(res.ok&&b?.ok===true)return b;
 // Do not erase a valid browser cookie for an upstream credential/transport outage.
 const denied=b?.code==="42501"&&["Sign in required","Link unavailable"].includes(b.message);
 const conflict=b?.code==="22023"||b?.code==="23505"||b?.code==="42501"&&["Both spouses must connect first","Invitation unavailable"].includes(b.message);
 const status=denied?401:conflict?409:503;
 throw Object.assign(Error("Account request unavailable"),{status});
}
async function sendLink(c,phone,token,fetcher){
 const url=CANONICAL+"/account/#s="+token;
 const res=await fetcher("https://api.telnyx.com/v2/messages",{method:"POST",headers:{Authorization:"Bearer "+c.telnyx,"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({from:c.from,to:phone,text:"Anthos: tap your private sign-in link "+url+" (expires in 10 minutes). If you did not request it, ignore this message."}),redirect:"error",signal:AbortSignal.timeout(9000)});
 // Never log phone, raw link or provider response. No automatic retries.
 return res.ok;
}
function yearProjection(v){
 if(!v||!Number.isInteger(v.year)||v.year<2000||v.year>2200||!Array.isArray(v.months)||v.months.length>12)return null;
 const months=[],seen=new Set(),pair=(x,max)=>x&&Number.isInteger(x.done)&&Number.isInteger(x.total)&&x.done>=0&&x.done<=x.total&&x.total<=max?{done:x.done,total:x.total}:null;
 for(const m of v.months){
  if(!m||typeof m.monthKey!=="string"||!new RegExp("^"+v.year+"-(?:0[1-9]|1[0-2])-01$").test(m.monthKey)||seen.has(m.monthKey))return null;
  const milestones=pair(m.milestones,2),sharedPreview=pair(m.sharedPreview,7),soloPreview=pair(m.soloPreview,7);
  if(!milestones||!sharedPreview||!soloPreview||![0,7].includes(sharedPreview.total)||![0,7].includes(soloPreview.total)||!Number.isInteger(m.sharedPreview.mine)||m.sharedPreview.mine<sharedPreview.done||m.sharedPreview.mine>sharedPreview.total)return null;
  // Require the paired, exact seven-page and closing metrics. Legacy or malformed
  // inputs fail closed, even if they claim a generic completion count.
  const pages=pair(m.approvedSharedPages,7),closing=pair(m.approvedClosing,1);
  const certified=pages?.total===7&&closing?.total===1&&(!closing.done||pages.done===7);
  months.push({monthKey:m.monthKey,milestones,sharedPreview:{...sharedPreview,mine:m.sharedPreview.mine},soloPreview,approvedSharedPages:certified?pages:{done:0,total:0},approvedClosing:certified?closing:{done:0,total:0}});seen.add(m.monthKey);
 }
 months.sort((a,b)=>a.monthKey.localeCompare(b.monthKey));
 const sum=key=>months.reduce((acc,m)=>({done:acc.done+m[key].done,total:acc.total+m[key].total}),{done:0,total:0});
 return {year:v.year,months,assignedMonths:months.length,milestones:sum("milestones"),sharedPreview:sum("sharedPreview"),soloPreview:sum("soloPreview"),approvedSharedPages:sum("approvedSharedPages"),approvedClosing:sum("approvedClosing")};
}
const dateValue=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const uuidValue=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
function storyProjection(v){
 if(!dateValue(v.today)||!Array.isArray(v.names)||v.names.length!==2||!v.names.every(x=>typeof x==="string"&&x.trim()&&x.length<=120))return null;
 const adventures=Array.isArray(v.adventures)?v.adventures.filter(x=>uuidValue(x?.id)&&dateValue(x.date)&&x.date<=v.today&&Array.isArray(x.photos)).slice(0,60).map(x=>({id:x.id,date:x.date,photos:[...new Set(x.photos.filter(i=>i===0||i===1))]})):[];
 const whispers=Array.isArray(v.whispers)?v.whispers.filter(x=>dateValue(x?.monthKey)&&x.monthKey.endsWith("-01")&&x.monthKey<=v.today&&typeof x.quote==="string"&&x.quote.trim()&&x.quote.length<=400&&v.names.includes(x.name)&&typeof x.mine==="boolean").slice(0,24).map(x=>({monthKey:x.monthKey,quote:x.quote,name:x.name,mine:x.mine})):[];
 return {ok:true,names:v.names,today:v.today,weddingDate:dateValue(v.weddingDate)&&v.weddingDate<=v.today?v.weddingDate:null,dateState:["saved","conflict","missing"].includes(v.dateState)?v.dateState:"missing",adventureCount:Number.isSafeInteger(v.adventureCount)&&v.adventureCount>=adventures.length?v.adventureCount:adventures.length,adventures,whispers};
}
export function createMobileAccountHandler(env=process.env,fetcher=fetch){
 return async req=>{
  if(req.method!=="POST")return json({error:"Use the secure account form."},405);
  const origin=new URL(req.url).origin;
  if(req.headers.get("origin")!==origin||![CANONICAL,"https://www.anthos.love"].includes(origin))return json({error:"Origin verification failed."},403);
  if(!(req.headers.get("content-type")||"").toLowerCase().startsWith("application/json"))return json({error:"JSON required."},400);
  if(Number(req.headers.get("content-length")||0)>1600)return json({error:"Request too large."},413);
  let body;
  try{const raw=await req.text();if(raw.length>1600)return json({error:"Request too large."},413);body=JSON.parse(raw);if(!body||typeof body!=="object"||Array.isArray(body))throw Error()}catch{return json({error:"Invalid request."},400)}
  const c=config(env);if(!c)return json({error:"Account access is temporarily unavailable.",available:false},503,body.action==="signout"?{"Set-Cookie":expire}:{});
  const action=body.action;
  try{
   if(action==="request"){
    const phone=normalizeMobile(body.phone);if(!phone)return json({error:"Enter a valid mobile number."},400);
    if(!c.sms||!c.telnyx||!phonePattern.test(c.from||""))return json({error:"Sign-in texting is temporarily unavailable."},503);
    const token=newToken(),r=await rpc(c,"request",{phone,linkHash:hash(token)},fetcher);
    if(r.send===true){try{await sendLink(c,phone,token,fetcher)}catch{/* Provider outcome may be uncertain; never retry automatically. */}}
    return json(generic);
   }
   if(action==="redeem"){
    if(typeof body.token!=="string"||!tokenPattern.test(body.token))return json({error:"Invalid or expired sign-in link."},401);
    const token=newToken(),out=await rpc(c,"redeem",{linkHash:hash(body.token),sessionHash:hash(token)},fetcher);
    return json({ok:true},200,deviceCookie(token,out.sessionMaxAge));
   }
   const token=readMobileCookie(req);
   if(action==="signout"){
    if(token){try{await rpc(c,"signout",{sessionHash:hash(token)},fetcher)}catch(e){if(e.status!==401)return json({error:"Signed out here; server revocation was not confirmed."},503,{"Set-Cookie":expire})}}
    return json({ok:true},200,{"Set-Cookie":expire});
   }
   if(!["status","pair-approve","pair-withdraw","resume","journey-status","journey-start","journey-pause","journey-unpause","journey-open","story-status","story-photo","story-share","story-remove"].includes(action))return json({error:"Unknown account action."},400);
   if(!token)return json({error:"Sign in to Anthos."},401);
   const payload={sessionHash:hash(token)};
   if(action==="pair-approve"||action==="pair-withdraw"){payload.confirm=body.confirm===true;payload.expectedRevision=Number.isSafeInteger(body.expectedRevision)&&body.expectedRevision>=0?body.expectedRevision:null}
   if(action==="resume"){
    if(!["discovery","paraclete"].includes(body.kind))return json({error:"Invalid activity."},400);
    const ticket=newToken();await rpc(c,action,{...payload,kind:body.kind,handoffHash:hash(ticket)},fetcher);
    return json({ok:true,path:"/discovery-pilot/#"+ticket});
   }
   if(action.startsWith("story-")){
    if(action==="story-share"||action==="story-remove"){
     if(!dateValue(body.monthKey)||!body.monthKey.endsWith("-01"))return json({error:"Choose a month."},400);
     payload.monthKey=body.monthKey;
     if(action==="story-share"){
      if(body.confirm!==true||typeof body.quote!=="string"||!body.quote.trim()||body.quote.length>400)return json({error:"Confirm the words you want to share."},400);
      payload.quote=body.quote.trim();payload.confirm=true;
     }
    }
    if(action==="story-photo"){
     if(!uuidValue(body.adventureId)||![0,1].includes(body.index))return json({error:"Memory unavailable."},400);
     payload.adventureId=body.adventureId;payload.index=body.index;
     const grant=await rpc(c,action,payload,fetcher),path=grant.photoPath;
     if(typeof path!=="string"||!path.startsWith(body.adventureId+"/"+body.index+"-")||!/^[0-9a-f-]{36}\/[01]-[0-9a-f-]{36}\.jpg$/i.test(path))return json({error:"Memory unavailable."},409);
     const url=new URL(BASE).origin+"/storage/v1/object/authenticated/anthos-adventure-memories/"+path;
     const res=await fetcher(url,{headers:{apikey:c.key,...(!c.key.startsWith("sb_secret_")?{Authorization:"Bearer "+c.key}:{})},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)});
     if(!res.ok)return json({error:"Photo unavailable."},503);
     const bytes=Buffer.from(await res.arrayBuffer());
     if(bytes.length<4||bytes.length>220000||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)return json({error:"Photo unavailable."},503);
     const fresh=await rpc(c,action,payload,fetcher);if(fresh.photoPath!==path)return json({error:"Memory changed. Refresh."},409);
     return json({ok:true,jpeg:bytes.toString("base64")});
    }
    const v=storyProjection(await rpc(c,action,payload,fetcher));return v?json(v):json({error:"Story unavailable."},503);
   }
   if(action.startsWith("journey-")){
    const month=/^\d{4}-(?:0[1-9]|1[0-2])-01$/;
    if(action==="journey-start"){if(body.confirm!==true||typeof body.zone!=="string"||body.zone.length>80)return json({error:"Confirm your journey and time zone."},400);payload.confirm=true;payload.zone=body.zone}
    if(["journey-pause","journey-unpause","journey-open"].includes(action)){
     if(typeof body.monthKey!=="string"||!month.test(body.monthKey))return json({error:"Refresh your journey."},400);
     payload.monthKey=body.monthKey;
    }
    if(action==="journey-pause"||action==="journey-unpause"){
     if(typeof body.commandId!=="string"||!(/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i).test(body.commandId)||!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<0)return json({error:"Refresh your journey."},400);
     payload.commandId=body.commandId;payload.expectedRevision=body.expectedRevision;
    }
    if(action==="journey-open"){
     if(!["discovery","paraclete","shared-preview","solo-preview"].includes(body.kind))return json({error:"Invalid activity."},400);
     const ticket=newToken();await rpc(c,action,{...payload,kind:body.kind,handoffHash:hash(ticket)},fetcher);
     return json({ok:true,path:"/discovery-pilot/"+(body.kind.endsWith("-preview")?"?activity="+body.kind.slice(0,-8):"")+"#"+ticket});
    }
    const v=await rpc(c,action,payload,fetcher);
    const year=yearProjection(v.year);
    const catchUp=Array.isArray(v.catchUp)?v.catchUp.filter(x=>dateValue(x?.monthKey)&&x.monthKey.endsWith("-01")&&(!v.monthKey||x.monthKey<v.monthKey)&&["discovery","paraclete","shared-preview","solo-preview"].includes(x.kind)&&["continue","awaiting-partner","unavailable"].includes(x.state)).slice(0,96).map(x=>({monthKey:x.monthKey,kind:x.kind,state:x.state,available:x.available===true&&x.state!=="unavailable"})):null;
    const carryover=catchUp?{catchUp}:{};
    if(v.monthState==="not-assigned")return json({ok:true,monthState:"not-assigned",activities:[],...carryover,...(year?{year}:{})});
    if(!["assigned","paused"].includes(v.monthState)||typeof v.monthKey!=="string"||!month.test(v.monthKey)||typeof v.zone!=="string"||!Number.isSafeInteger(v.revision)||v.revision<0)return json({error:"Journey service unavailable."},503);
    const activities=Array.isArray(v.activities)?v.activities.filter(x=>["discovery","paraclete"].includes(x.kind)&&[1,3].includes(x.week)&&["complete","continue","awaiting-partner","unavailable"].includes(x.state)).map(x=>({kind:x.kind,week:x.week,state:x.state,available:x.available===true})):[];
    const deepDives=["shared-preview","solo-preview"].flatMap(kind=>{
     const x=Array.isArray(v.deepDives)?v.deepDives.find(y=>y?.kind===kind):null;
     if(!x||!["waiting-discovery","waiting-shared","awaiting-content","unavailable","continue","complete","awaiting-partner"].includes(x.state))return [];
     const available=x.available===true&&["continue","complete","awaiting-partner"].includes(x.state)&&Number.isInteger(x.completedChapters)&&x.completedChapters>=0&&x.completedChapters<=7&&x.totalChapters===7;
     return [{kind,state:available||!["continue","complete","awaiting-partner"].includes(x.state)?x.state:"unavailable",available,completedChapters:available?x.completedChapters:null,totalChapters:available?7:null}];
    });
    return json({ok:true,monthState:v.monthState,monthKey:v.monthKey,zone:v.zone,revision:v.revision,planVersion:"continuation-v1",
     shared:{done:activities.filter(x=>x.state==="complete").length,total:activities.length},comicAssigned:false,
     nextKind:[...activities,...deepDives].some(x=>x.kind===v.nextKind&&x.available&&x.state!=="complete")?v.nextKind:null,activities,deepDives,...carryover,...(year?{year}:{})});
   }
   const out=await rpc(c,action,payload,fetcher);
   // Defensive fixed response projection. Identity, hashes, contacts and raw
   // answers are never returned even if a future RPC accidentally includes them.
   return json({ok:true,name:out.name,pairState:out.pairState,partnerName:out.partnerName,pairRevision:out.pairRevision,
    activities:Array.isArray(out.activities)?out.activities.filter(x=>["discovery","paraclete"].includes(x.kind)&&["complete","continue","awaiting-partner"].includes(x.state)).map(x=>({kind:x.kind,state:x.state})):[]},200,action==="status"&&Number.isSafeInteger(out.sessionMaxAge)?deviceCookie(token,out.sessionMaxAge):{});
  }catch(e){
   const status=[401,409,503].includes(e?.status)?e.status:503;
   return json({error:status===401?(action==="redeem"?"Invalid or expired sign-in link. Request another one.":"Sign in to Anthos."):status===409?"Refresh your account and try again.":"Account service is temporarily unavailable."},status,status===401&&action!=="redeem"?{"Set-Cookie":expire}:{});
  }
 };
}
export default {fetch:createMobileAccountHandler()};
