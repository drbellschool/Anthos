// Paraclete 2.0: deterministic, couple-scoped planning. Google content is transient;
// only place IDs, user submissions, approval state and request accounting are persisted.
import {viatorEnabled,VIATOR_MAX_CALLS,searchViator} from "./paraclete-viator.mjs";
import {normalizeTrip,sameTrip,tripNights} from "../discovery-pilot/trip-dates.mjs";
import {getawayView,applyGetawayAction,appliesGetaway,getawayConfirmations,clearGetaway} from "../discovery-pilot/getaway-flow.mjs";
import {makeAnchors,curateAdventures,planSlots} from "./paraclete-curation.mjs";
export const MILES=[5,10,15,25,40,50,60,75,100,150,200,250,350];
export const SCOPES=["A few hours","An evening out","An entire day","An overnight escape","A weekend getaway","Open to anything"];
export const MOODS=["Romantic","Playful","Adventurous","Elegant","Relaxing","Spontaneous","Something new","Nostalgic","Intimate","Celebratory"];
export const INTERESTS=["Live performances","Food experiences","Outdoor adventures","Arts & culture","Relaxation & wellness","Hidden gems","Games & entertainment","Learning something new","Unique accommodations","Anything surprising"];
export function validateAdventure(v){
 if(!v||!SCOPES.includes(v.scope)||!Array.isArray(v.moods)||!Array.isArray(v.interests)||v.moods.length>MOODS.length||v.interests.length>INTERESTS.length||v.moods.some(x=>!MOODS.includes(x))||v.interests.some(x=>!INTERESTS.includes(x)))fail("Choose your adventure length, mood and interests.");
 return {scope:v.scope,moods:unique(v.moods),interests:unique(v.interests),notes:text(v.notes??"",500)};
}
const preference=(r,s,i)=>s.intake?.[i]?.adventure??null;
const overnightScope=v=>v==="An overnight escape"||v==="A weekend getaway";
const dayPlanAllowed=c=>!c.overnightRequested||c.dayPlanAgreed;
export function ensureDayPlan(c){if(!dayPlanAllowed(c))fail("Your preferences include an overnight getaway. Lodging is not supported by this planner yet. Both spouses must explicitly agree to explore day-trip alternatives first.",409)}

export function planningDeadline(date){if(!dateOK(date))return null;const d=new Date(date+"T12:00:00Z");d.setUTCDate(d.getUTCDate()-14);return d.toISOString().slice(0,10)}
const today=()=>new Date().toISOString().slice(0,10);
const confirmationItems=(s,c)=>{if(!s.finalized)return [];if(s.finalized.wholeAdventure)return getawayConfirmations(s,c);const p=s.parts;return [ ...(p.restaurant?.id!=="home"?[{key:"restaurant",label:"Restaurant arrangements confirmed",version:p.restaurant?.version}]:[]),...(p.activity?.id!=="home"?[{key:"activity",label:"Activity / tickets confirmed",version:p.activity?.version}]:[]),...(c.childcare.some(x=>x==="Needs coordination"||x==="Arranged")?[{key:"childcare",label:"Childcare confirmed",version:p.logistics?.version}]:[]),{key:"budget",label:"Money and timing are ready",version:p.logistics?.version}].map(x=>({...x,done:!!s.confirmations?.[x.key]&&s.confirmations[x.key].version===x.version&&s.confirmations[x.key].date===c.date&&s.confirmations[x.key].done===true}));};
export const CUISINES={
 american:"American",barbecue:"Barbecue",mexican:"Mexican",italian:"Italian",pizza:"Pizza",
 chinese:"Chinese",japanese:"Japanese",thai:"Thai",indian:"Indian",seafood:"Seafood",
 steak:"Steakhouse",mediterranean:"Mediterranean",korean:"Korean",vietnamese:"Vietnamese",
 french:"French",cafe:"Café / casual",other:"Other / local"
};
const types={american:"american_restaurant",barbecue:"barbecue_restaurant",mexican:"mexican_restaurant",italian:"italian_restaurant",pizza:"pizza_restaurant",chinese:"chinese_restaurant",japanese:"japanese_restaurant",thai:"thai_restaurant",indian:"indian_restaurant",seafood:"seafood_restaurant",steak:"steak_house",mediterranean:"mediterranean_restaurant",korean:"korean_restaurant",vietnamese:"vietnamese_restaurant",french:"french_restaurant",cafe:"cafe"};
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status})};
const dateOK=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const timeOK=s=>typeof s==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const min=s=>Number(s.slice(0,2))*60+Number(s.slice(3));
const clock=n=>String(Math.floor(n/60)%24).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
const zipOK=s=>typeof s==="string"&&/^\d{5}$/.test(s);
const states=new Set("AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" "));
function cleanCity(v){
 if(typeof v!=="string"||v.length>80)return null;
 const m=v.trim().match(/^([\p{L}][\p{L} .’'\-]{0,65}),\s*([a-zA-Z]{2})$/u);
 return m&&states.has(m[2].toUpperCase())?m[1].trim().replace(/\s+/g," ")+", "+m[2].toUpperCase():null;
}
const locationFor=(v,registeredZip)=>cleanCity(v.city)|| (zipOK(v.zip)?v.zip:zipOK(registeredZip)?registeredZip:null);
const travelBuffer=p=>p.mode==="home"?0:Number.isInteger(p.travelMinutes)&&p.travelMinutes>=0&&p.travelMinutes<=720?p.travelMinutes:30;
const cash=n=>typeof n==="number"&&Number.isFinite(n)&&n>=0&&n<=10000&&Math.abs(Math.round(n*100)-n*100)<1e-7;
const text=(s,max)=>typeof s==="string"&&s.length<=max?s.trim():fail("Invalid planning note.");
const idOK=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{1,200}$/.test(s);
const unique=a=>[...new Set(a)];
export const googleEnabled=()=>Boolean(process.env.GOOGLE_MAPS_API_KEY?.trim());
export function validateCuisines(v){
 if(!Array.isArray(v)||v.length>10||v.some(x=>!Object.hasOwn(CUISINES,x)))fail("Choose up to ten cuisines.");
 return unique(v);
}
export function validateLocal(v){
 if(!v||typeof v!=="object"||!MILES.includes(v.miles)||!timeOK(v.start)||!timeOK(v.end)||min(v.end)<=min(v.start)||!cash(v.childcareCost)||v.zip&&!zipOK(v.zip)||v.city&&!cleanCity(v.city)||v.zip&&v.city)fail("Choose a valid ZIP or city and state, search radius, time window and childcare estimate.");
 if(v.destinationMode!==undefined&&(!["home","nearby","city"].includes(v.destinationMode)||v.destinationMode==="city"&&!cleanCity(v.city)||v.destinationMode!=="city"&&v.city))fail("Choose an at-home, nearby or city adventure.");
 // Legacy dietary/accessibility fields are deliberately ignored; no new intake or filtering.
 return {miles:v.miles,start:v.start,end:v.end,childcareCost:v.childcareCost,zip:v.zip||"",...(v.city?{city:cleanCity(v.city)}:{}),details:text(v.details??"",300),...(v.destinationMode?{destinationMode:v.destinationMode}:{}),...(v.cuisines===undefined?{}:{cuisines:validateCuisines(v.cuisines)})};
}
export function initial(r){
 const saved=r.paraclete&&typeof r.paraclete==="object"?r.paraclete:{};
 return {version:2,proposalVersion:0,settings:[null,null],cuisines:[null,null],catalog:{restaurant:[],activity:[]},parts:{},usage:{calls:0,last:0},memory:[null,null],...structuredClone(saved)};
}
export function reset(r){const s=initial(r);return {version:2,proposalVersion:s.proposalVersion,usage:s.usage,...(s.discoveryLookups?{discoveryLookups:s.discoveryLookups}:{}),...(s.memory.some(Boolean)?{archivedMemory:{date:s.finalized?.date,theme:r.petal_slug,visibility:"withdrawn",entries:s.memory}}:s.archivedMemory?{archivedMemory:s.archivedMemory}:{})}}
export function context(r,s,registeredZip){
 const local=r.responses.map((x,i)=>s.settings[i]??s.intake?.[i]?.local??x?.local??null),a=local[0],b=local[1],p=r.planning,choices=r.plan_choices??[];
 const trip=normalizeTrip(choices[0])&&sameTrip(choices[0],choices[1])?normalizeTrip(choices[0]):null,date=trip?.date??null;
 const prefs=[preference(r,s,0),preference(r,s,1)],ready=prefs.every(Boolean);
 const result={theme:r.survey.title,styles:p.styles,budget:p.budget,hours:p.hours,date,trip,deadline:planningDeadline(trip?.departureDate??date),childcare:p.childcare,registeredZip:registeredZip||null,missing:local.map(x=>!x),homeRequired:p.childcare.includes("Prefer at-home")||local.some(x=>x?.destinationMode==="home"),adventureReady:ready,overnightRequested:tripNights(trip)>0||ready&&prefs.some(x=>overnightScope(x.scope)),dayPlanAgreed:s.dayPlanConsent?.every(x=>x===true)===true,...(ready?{scopes:prefs.map(x=>x.scope),moods:unique(prefs.flatMap(x=>x.moods)),matchingMoods:prefs[0].moods.filter(x=>prefs[1].moods.includes(x)),interests:unique(prefs.flatMap(x=>x.interests)),matchingInterests:prefs[0].interests.filter(x=>prefs[1].interests.includes(x)),adventureNotes:prefs.map(x=>x.notes).filter(Boolean)}:{})};
 if(!a||!b)return result;
 const areaA=locationFor(a,registeredZip),areaB=locationFor(b,registeredZip);
 const area=areaA&&areaB&&areaA.toLocaleLowerCase("en-US")===areaB.toLocaleLowerCase("en-US")?areaA:null;
 const zip=zipOK(area)?area:null,city=area&&!zip?area:null;
 const start=a.start>b.start?a.start:b.start,end=a.end<b.end?a.end:b.end,childcareCost=Math.max(a.childcareCost,b.childcareCost);
 return {...result,zip,city,area,areaConflict:!!areaA&&!!areaB&&!area,start,end,minutes:Math.max(0,Math.min(p.hours*60,min(end)-min(start))),miles:Math.min(a.miles,b.miles),childcareCost,remaining:Math.max(0,p.budget-childcareCost),details:[a.details,b.details].filter(Boolean)};
}
const overlap=s=>s.cuisines.every(Array.isArray)?s.cuisines[0].filter(c=>s.cuisines[1].includes(c)):null;
const discoveryKinds=["lodging","restaurant","activity","event","experience"];
const tripKey=c=>c.trip?[c.trip.departureDate,c.trip.date,c.trip.returnDate].join("|"):null;
const choiceKey=x=>x.kind+":"+x.id;
const both=p=>p?.approvals?.every(x=>x==="approved");
const activeDate=c=>dateOK(c.date)&&c.date>=new Date(Date.now()-8*3600000).toISOString().slice(0,10);
const partsReady=s=>["restaurant","activity","logistics","romance"].every(k=>both(s.parts[k]));
const memoryView=x=>x?{reflection:x.reflection,at:x.at,hasPhoto:!!x.photoPath}:null;
export function preferenceSummary(r,s,j,registeredZip){
  const name=r.names?.[j]??("Spouse "+(j+1));
  const saved=s.intake?.[j]??{},own=r.responses[j]??{},local=s.settings[j]??saved.local??own.local??null,adventure=preference(r,s,j);
  return {name,budget:saved.budget??own.budget??null,budgetBasis:saved.budgetBasis??null,dates:saved.dates??own.dates??[],tripOptions:saved.tripOptions??[],cuisines:s.cuisines[j]??local?.cuisines??[],duration:saved.duration??own.duration??null,childcare:saved.childcare??own.childcare??null,notes:saved.notes??own.notes??"",adventure,local:local?{miles:local.miles,start:local.start,end:local.end,area:locationFor(local,registeredZip),...(local.destinationMode?{destinationMode:local.destinationMode}:{}),childcareCost:local.childcareCost,details:local.details??""}:null};
}
export function viewConcierge(r,i,registeredZip){
 if(!r.planning||r.planning.intakeReady===false||!r.responses.every(x=>x?.consent===true))return null;
 const s=initial(r),c=context(r,s,registeredZip),matches=overlap(s);
 const sharedPreferences=r.responses.map((_,j)=>preferenceSummary(r,s,j,registeredZip));
 return {context:c,sharedPreferences,getaway:getawayView(s,c,i),discoveryLikes:s.discovery?.tripKey===tripKey(c)?{own:s.discovery.likes?.[i]??[],partner:s.discovery.likes?.[1-i]??[]}: {own:[],partner:[]},dayPlanConsent:{own:s.dayPlanConsent?.[i]===true,partner:s.dayPlanConsent?.[1-i]===true},adventureReady:c.adventureReady,ownAdventure:preference(r,s,i),partnerAdventureReady:!!preference(r,s,1-i),confirmations:confirmationItems(s,c),settings:s.settings[i]??s.intake?.[i]?.local??r.responses[i]?.local??null,partnerSettingsReady:!c.missing[1-i],cuisines:s.cuisines[i],partnerVoted:!!s.cuisines[1-i],matches,partnerCuisines:matches?s.cuisines[1-i]:null,parts:Object.fromEntries(Object.entries(s.parts).map(([k,p])=>[k,{...p,own:p.approvals[i],partner:p.approvals[1-i],approvals:undefined}])),viatorSaved:s.viatorSaved??null,researched:s.catalog.restaurant.length+s.catalog.activity.length>0,hasRestaurant:s.catalog.restaurant.length>0,hasActivity:s.catalog.activity.length>0,googleReady:googleEnabled(),verified:s.verified??null,finalized:s.finalized??null,memory:memoryView(s.memory[i]),partnerMemory:memoryView(s.memory[1-i]),approved:partsReady(s),callsRemaining:Math.max(0,60-s.usage.calls),sharedTasks:r.planning.tasks.filter((_,j)=>r.plan_choices?.every(x=>x.tasks?.[j]==="done")).map(t=>t.title)};
}
const invalidate=s=>{delete s.verified;delete s.finalized;};
function nextVersion(s){s.proposalVersion=Math.max(s.proposalVersion??0,...Object.values(s.parts).map(p=>p.version??0))+1;return s.proposalVersion}
function clearApprovals(s,key){if(s.parts[key]){s.parts[key].approvals=[null,null];s.parts[key].version=nextVersion(s)}}
function changed(s,key){invalidate(s);clearApprovals(s,key);if(key==="restaurant"||key==="activity")clearApprovals(s,"logistics")}
export function dateChanged(r){const s=initial(r);clearGetaway(s);invalidate(s);for(const k of ["restaurant","activity","logistics"])clearApprovals(s,k);delete s.confirmations;delete s.discovery;delete s.dayPlanConsent;delete s.pairings;delete s.viatorCatalog;delete s.viatorSaved;delete s.curated;if(s.parts.activity?.curated){delete s.parts.activity;clearApprovals(s,"logistics")}return s}
function newPart(s,key,value){const version=nextVersion(s);s.parts[key]={...value,version,approvals:[null,null]};invalidate(s);if(key==="restaurant"||key==="activity")clearApprovals(s,"logistics")}
function ensureContext(c,{local=true,discoveryOnly=false}={}){
 if(!discoveryOnly)ensureDayPlan(c);
 if(c.missing.some(Boolean))fail("Both spouses need to complete the missing logistics first.",409);
 if(!activeDate(c))fail("Agree on a current or future date together first.",409);
 if(c.minutes<60)fail("Your time windows do not leave at least an hour together.",409);
 if(c.remaining<0||c.childcareCost>c.budget)fail("Childcare exceeds the shared budget.",409);
 if(local&&(!c.area||c.homeRequired))fail(c.homeRequired?"One spouse requested an at-home date. Choose the at-home plan.":"Agree on a shared ZIP code or city and state first.",409);
}
export function draftHome(r,s,c){
 ensureContext(c,{local:false});
 const cuisine=overlap(s)?.[0]||"other",food=Math.min(c.remaining,Math.floor(c.remaining*.65));
 newPart(s,"restaurant",{id:"home",cuisine,cost:food});
 newPart(s,"activity",{id:"home",cost:0});
 newPart(s,"logistics",{mode:"home",start:c.start,transport:0,travelMinutes:0,childcareConfirmed:false,notes:""});
 newPart(s,"romance",{note:"Each of you writes down one thing the other did this month that made life better. Read them over dessert.",conversation:themePrompt(c.theme,r)});
}
function themePrompt(theme,r){
 const prompts=(r.survey.questions??[]).map(q=>q.reflection).filter(x=>typeof x==="string"&&x.length<350);
 const diff=(r.survey.questions??[]).find(q=>r.responses[0]?.answers?.[q.id]?.own!==r.responses[1]?.answers?.[q.id]?.own&&typeof q.reflection==="string");
 return diff?.reflection||prompts[0]||"What one small thing could we do to live out "+theme+" together?";
}
export function applyAction(r,i,b,registeredZip){
 const s=initial(r),c=context(r,s,registeredZip),a=b.action;
 if(appliesGetaway(a,s))return applyGetawayAction(s,c,i,b);
 if(s.getaway?.draft&&a!=="concierge-memory")fail("Use your shared plan to update this adventure.",409);
 if(s.memory.some(Boolean)&&a!=="concierge-memory")fail("This adventure already has saved memories. It cannot be replanned.",409);
 if(a==="concierge-day-alternative"){
  if(!c.overnightRequested||typeof b.agree!=="boolean")fail("Choose whether to explore day-trip alternatives.");
  s.dayPlanConsent??=[false,false];s.dayPlanConsent[i]=b.agree;
  if(!b.agree){delete s.curated;delete s.pairings;s.parts={};invalidate(s)}
 }else if(a==="concierge-settings"){
  const next=validateLocal(b.settings);if(JSON.stringify(next)===JSON.stringify(s.settings[i]??r.responses[i]?.local))return s;
  s.settings[i]=next;clearGetaway(s);delete s.discovery;delete s.dayPlanConsent;
  s.catalog={restaurant:[],activity:[]};delete s.pairings;delete s.viatorCatalog;delete s.viatorSaved;delete s.curated;s.cuisines[i]=next.cuisines?.length?next.cuisines:s.cuisines[i];s.parts={};invalidate(s);
 }else if(a==="concierge-discovery-like"){
  ensureContext(c,{discoveryOnly:true});
  if(!c.overnightRequested||s.finalized||!s.discovery||s.discovery.tripKey!==tripKey(c)||!discoveryKinds.includes(b.kind)||!idOK(b.id)||typeof b.liked!=="boolean")fail("Refresh your getaway ideas before changing your favorites.",409);
  if(s.getaway?.ready)s.getaway.ready[i]=false;
  const likes=s.discovery.likes[i],key=choiceKey(b),existing=likes.findIndex(x=>choiceKey(x)===key);
  if(b.liked){
   if(!s.discovery.catalog[b.kind]?.includes(b.id))fail("That lead is not in your current getaway results.",409);
   if(existing===-1){if(likes.length>=20)fail("Choose up to twenty favorite ideas.");likes.push({kind:b.kind,id:b.id})}
  }else if(existing>=0)likes.splice(existing,1);
 }else if(a==="concierge-cuisines"){
  if(c.missing.some(Boolean))fail("Complete your logistics first.",409);
  if(!Array.isArray(b.values)||!b.values.length||b.values.length>10||b.values.some(x=>!Object.hasOwn(CUISINES,x)))fail("Choose one or more cuisines.");
  s.cuisines[i]=unique(b.values);
  if(s.parts.restaurant){const old=s.parts.restaurant;if(!overlap(s)?.includes(old.cuisine))delete s.parts.restaurant;else changed(s,"restaurant")}invalidate(s);
 }else if(a==="concierge-viator-save"){
  ensureContext(c);
  if(b.id===null){delete s.viatorSaved;return s}
  if(s.viatorCatalog?.date!==c.date||!s.viatorCatalog.ids.includes(b.id))fail("That experience has changed. Refresh local ideas.",409);
  s.viatorSaved={id:b.id,date:c.date};
 }else if(a==="concierge-home"){
  draftHome(r,s,c);
 }else if(a==="concierge-curated"){
  ensureContext(c);
  const pair=s.curated?.date===c.date&&s.curated.pairs.find(x=>x.provider===b.provider&&x.restaurant===b.restaurant&&x.activity===b.activity);
  if(!pair||!["google","ticketmaster","viator"].includes(pair.provider)||!s.catalog.restaurant.includes(pair.restaurant)||!cash(b.mealEstimate)||!Object.hasOwn(CUISINES,b.cuisine)||b.activityEstimate!==null&&!cash(b.activityEstimate)||!Number.isInteger(b.activityMinutes)||b.activityMinutes<15||b.activityMinutes>720||!timeOK(b.activityStart)||!["meal-first","activity-first"].includes(b.order)||!Number.isInteger(b.travelMinutes)||b.travelMinutes<0||b.travelMinutes>720||!cash(b.transportation))fail("This option changed. Refresh the adventure ideas.",409);
  if(b.mealEstimate+(b.activityEstimate??0)+b.transportation>c.remaining||!planSlots(c,{start:c.start,travelMinutes:b.travelMinutes,activityMinutes:b.activityMinutes,fixedTime:b.activityStart,order:b.order}))fail("The suggested adventure no longer fits your budget or time window.",409);
  const old=s.parts.restaurant;
  if(old?.id!==pair.restaurant||old.cost!==b.mealEstimate||old.cuisine!==b.cuisine)newPart(s,"restaurant",{id:pair.restaurant,cost:b.mealEstimate,cuisine:b.cuisine});
  newPart(s,"activity",{id:pair.activity,provider:pair.provider,date:c.date,cost:b.activityEstimate??0,needsCost:true,start:b.activityStart,minutes:b.activityMinutes,curated:true});
  newPart(s,"logistics",{mode:"local",start:c.start,order:b.order,transport:b.transportation,travelMinutes:b.travelMinutes,childcareConfirmed:false,notes:""});
  if(!s.parts.romance)newPart(s,"romance",{note:"Before the adventure ends, take one photo together and share one thing you appreciated about the day.",conversation:themePrompt(c.theme,r)});
 }else if(a==="concierge-proposal"){
  ensureContext(c);const pair=s.pairings?.find(x=>x.restaurant===b.restaurant&&x.activity===b.activity);
  if(!pair||!s.catalog.restaurant.includes(pair.restaurant)||!s.catalog.activity.includes(pair.activity)||!cash(b.mealEstimate)||b.mealEstimate>c.remaining||!Object.hasOwn(CUISINES,b.cuisine))fail("This adventure option changed. Refresh the local options.",409);
  const restaurant=s.parts.restaurant,activity=s.parts.activity;
  if(restaurant?.id!==pair.restaurant||restaurant.cost!==b.mealEstimate||restaurant.cuisine!==b.cuisine)newPart(s,"restaurant",{id:pair.restaurant,cost:b.mealEstimate,cuisine:b.cuisine});
  if(activity?.id!==pair.activity)newPart(s,"activity",{id:pair.activity,cost:0,needsCost:true});
  if(!s.parts.logistics||s.parts.logistics.mode!=="local")newPart(s,"logistics",{mode:"local",start:c.start,transport:0,travelMinutes:30,childcareConfirmed:false,notes:""});
  if(!s.parts.romance)newPart(s,"romance",{note:"Exchange a handwritten appreciation before dessert.",conversation:themePrompt(c.theme,r)});
 }else if(a==="concierge-select"){
  ensureContext(c);const k=b.part;
  if(!["restaurant","activity"].includes(k)||!idOK(b.id)||!s.catalog[k].includes(b.id)||!cash(b.cost)||b.cost>c.remaining)fail("Choose a saved venue and a valid estimated cost.",409);
  if(k==="restaurant"&&!Object.hasOwn(CUISINES,b.cuisine))fail("Choose a valid restaurant cuisine.",409);
  if(s.parts[k==="restaurant"?"activity":"restaurant"]?.id==="home")delete s.parts[k==="restaurant"?"activity":"restaurant"];
  newPart(s,k,{id:b.id,cost:b.cost,...(k==="restaurant"?{cuisine:b.cuisine}:{})});
  if(!s.parts.logistics||s.parts.logistics.mode!=="local")newPart(s,"logistics",{mode:"local",start:c.start,transport:0,travelMinutes:30,childcareConfirmed:false,notes:""});
  if(!s.parts.romance)newPart(s,"romance",{note:"Before you leave, swap a handwritten note about something you appreciate in each other.",conversation:themePrompt(c.theme,r)});
 }else if(a==="concierge-edit"){
  const k=b.part,p=s.parts[k];if(!p||p.version!==b.version)fail("This proposal changed. Refresh and review it.",409);
  if(k==="restaurant"||k==="activity"){
   if(!cash(b.cost)||b.cost>c.remaining)fail("Enter a valid total for two people within your budget.");
   if(k==="activity"&&p.curated){
    if(!timeOK(b.activityStart)||b.activityStart<c.start||b.activityStart>=c.end||!Number.isInteger(b.activityMinutes)||b.activityMinutes<15||b.activityMinutes>720)fail("Confirm the planned activity start and duration.");
    newPart(s,k,{id:p.id,provider:p.provider,date:p.date,cost:b.cost,start:b.activityStart,minutes:b.activityMinutes,curated:true,needsCost:false});
   }else newPart(s,k,{id:p.id,cost:b.cost,...(p.cuisine?{cuisine:p.cuisine}:{})});
  }else if(k==="logistics"){
   if(!timeOK(b.start)||b.start<c.start||b.start>=c.end||!cash(b.transport)||b.transport>c.remaining||typeof b.childcareConfirmed!=="boolean"||b.travelMinutes!==undefined&&(!Number.isInteger(b.travelMinutes)||b.travelMinutes<0||b.travelMinutes>720))fail("Choose a start time, valid travel time allowance (0–720 minutes) and transportation estimate inside your limits.");
   if(b.order!==undefined&&!["meal-first","activity-first"].includes(b.order))fail("Choose a valid itinerary order.");
   newPart(s,k,{mode:p.mode,start:b.start,...(p.order?{order:b.order??p.order}:{}),transport:p.mode==="home"?0:b.transport,travelMinutes:p.mode==="home"?0:b.travelMinutes??travelBuffer(p),childcareConfirmed:b.childcareConfirmed,notes:text(b.notes??"",300)});
  }else if(k==="romance"){newPart(s,k,{note:text(b.note??"",300),conversation:text(b.conversation??"",350)})}
  else fail("Invalid itinerary part.");
 }else if(a==="concierge-vote"){
  const p=s.parts[b.part];if(!["restaurant","activity","logistics","romance"].includes(b.part)||!p||p.version!==b.version||!["approved","change",null].includes(b.vote))fail("This proposal changed. Refresh and review it.",409);
  p.approvals[i]=b.vote;p.feedback??=[null,null];p.feedback[i]=b.vote==="change"?text(b.feedback??"",300):null;
  delete s.finalized;
 }else if(a==="concierge-finalize"){
  ensureDayPlan(c);
  if(!partsReady(s)||!activeDate(c)||!s.verified||s.verified.date!==c.date)fail("Verify the schedule and budget, then approve each part together before finalizing.",409);
  s.finalized={at:new Date().toISOString(),date:c.date,deadline:c.deadline,late:today()>c.deadline,...(tripNights(c.trip)?{trip:c.trip,dayOnly:true}:{})};
 }else if(a==="concierge-confirm") {
  const item=confirmationItems(s,c).find(x=>x.key===b.key);
  if(!item||item.version!==b.version||b.date!==c.date||typeof b.done!=="boolean")fail("This arrangement changed. Refresh your adventure first.",409);
  s.confirmations??={};s.confirmations[b.key]={date:c.date,version:item.version,done:b.done,at:new Date().toISOString(),by:i};
 }else if(a==="concierge-memory"){
  if(!s.finalized||(s.finalized.trip?.returnDate??s.finalized.date)>new Date().toISOString().slice(0,10))fail("Memories unlock after the adventure date.",409);
  s.memory[i]={...(s.memory[i]??{}),reflection:text(b.reflection??"",1000),at:new Date().toISOString()};
 }else fail("Unknown Paraclete action.");
 return s;
}
export function reserve(s,count,now=Date.now()){
 if(!googleEnabled())fail("Local research is not configured. You can still plan an at-home date.",503);
 if(s.usage.calls+count>60)fail("This adventure has reached its local research limit. Use your saved choices or plan at home.",429);
 if(now-s.usage.last<4000)fail("Give the previous research request a moment, then try again.",429);
 s.usage={calls:s.usage.calls+count,last:now};return s;
}
const FIELD="id,displayName,formattedAddress,location,types,primaryType,businessStatus,priceLevel,priceRange,rating,userRatingCount,regularOpeningHours,googleMapsUri,websiteUri,attributions";
async function google(url,body,mask,fetcher=fetch){
 const key=process.env.GOOGLE_MAPS_API_KEY?.trim();if(!key)fail("Google Maps is not configured.",503);
 let res;try{res=await fetcher(url,{method:body?"POST":"GET",headers:{"X-Goog-Api-Key":key,...(mask?{"X-Goog-FieldMask":mask}:{}),...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)})}
 catch{fail("Local research timed out. No availability was assumed.",502)}
 if(!res.ok)fail("Google Maps could not complete the request. Check API configuration or try again later.",502);
 return res.json();
}
async function center(c,fetcher){
 // Only share a coarse ZIP or city/state; never request a device GPS position.
 const key=process.env.GOOGLE_MAPS_API_KEY?.trim(),params=new URLSearchParams();
 if(c.zip)params.set("components","postal_code:"+c.zip+"|country:US");
 else {params.set("address",c.city);params.set("components","country:US")}
 params.set("key",key);
 let r;try{const res=await fetcher("https://maps.googleapis.com/maps/api/geocode/json?"+params,{signal:AbortSignal.timeout(10000)});if(!res.ok)throw Error();r=await res.json()}catch{fail("Unable to look up the shared search area.",502)}
 const match=r?.results?.[0],p=match?.geometry?.location;
 if(r?.status!=="OK"||match?.partial_match||!Number.isFinite(p?.lat)||!Number.isFinite(p?.lng))fail("Unable to locate the shared ZIP code or city. Check the spelling and state.",422);
 const component=type=>match?.address_components?.find(x=>x.types?.includes(type));
 const city=component("locality")?.long_name??component("postal_town")?.long_name;
 const state=component("administrative_area_level_1")?.short_name;
 const country=component("country")?.short_name;
 if(country&&country!=="US"||c.city&&state&&state!==c.city.split(", ").at(-1)||c.zip&&component("postal_code")?.short_name&&component("postal_code").short_name!==c.zip)fail("The location did not match your selected area.",422);
 return {latitude:p.lat,longitude:p.lng,areaLabel:city&&state?city+", "+state:c.area};
}
function milesBetween(a,b){
 const rad=x=>x*Math.PI/180,lat=rad(b.latitude-a.latitude),lng=rad(b.longitude-a.longitude);
 return 3958.8*2*Math.asin(Math.sqrt(Math.min(1,Math.sin(lat/2)**2+Math.cos(rad(a.latitude))*Math.cos(rad(b.latitude))*Math.sin(lng/2)**2)));
}
function cuisineOf(p){const list=Object.entries(types).filter(([,t])=>p.primaryType===t||p.types?.includes(t)).map(([k])=>k);return list.length?list:["other"]}
function price(p){
 const range=p.priceRange?.endPrice;
 if(range&&range.currencyCode==="USD"&&Number.isFinite(Number(range.units??0))&&Number(range.units??0)>=0)return Math.ceil(2*(Number(range.units??0)+Number(range.nanos??0)/1e9)*1.30);
 const tiers={PRICE_LEVEL_INEXPENSIVE:15,PRICE_LEVEL_MODERATE:30,PRICE_LEVEL_EXPENSIVE:60,PRICE_LEVEL_VERY_EXPENSIVE:100};
 if(p.priceLevel==="PRICE_LEVEL_FREE")return 0;
 return tiers[p.priceLevel]?Math.ceil(2*tiers[p.priceLevel]*1.30):null;
}
function hours(p,date,start,end){
 const day=new Date(date+"T12:00:00Z").getUTCDay(),periods=p.regularOpeningHours?.periods;
 if(!Array.isArray(periods))return null;
 const endpoint=x=>x.day*1440+(x.hour??0)*60+(x.minute??0);
 return periods.some(x=>{if(!x.open)return false;if(!x.close)return x.open.day===0&&(x.open.hour??0)===0;const o=endpoint(x.open),cl=endpoint(x.close);return [day*1440+start,day*1440+start+10080].some(s=>{const e=s+(end-start);return [0,10080].some(offset=>s>=o+offset&&e<=(cl<=o?cl+10080:cl)+offset)})});
}
const safeLink=s=>{try{const u=new URL(s);return u.protocol==="https:"?u.href:null}catch{return null}};
function summarize(p,c,origin,kind){
 if(kind==="lodging"&&![p.primaryType,...(p.types??[])].some(t=>["lodging","hotel","resort_hotel","inn","bed_and_breakfast","cottage","camping_cabin","guest_house","motel","farmstay","extended_stay_hotel","campground","private_guest_room"].includes(t)))return null;
 if(!idOK(p.id)||p.businessStatus!=="OPERATIONAL"||!p.location||!Number.isFinite(p.location.latitude)||!Number.isFinite(p.location.longitude)||milesBetween(origin,p.location)>c.miles)return null;
 const cuisines=kind==="restaurant"?cuisineOf(p):[],cost=kind==="restaurant"?price(p):null;
 if(kind==="restaurant"&&(cost===null||cost>c.remaining))return null;
 const start=min(c.start),end=start+Math.min(c.minutes,kind==="restaurant"?60:30);
 const open=c.date&&kind!=="lodging"?hours(p,c.date,start,end):null;
 // An overlapping portion of the window is necessary; exact itinerary checked separately.
 const canOpen=kind!=="lodging"&&!!c.date&&(open===true||Array.from({length:Math.ceil(c.minutes/30)},(_,i)=>start+i*30).some(t=>t+30<=min(c.end)&&hours(p,c.date,t,t+30)===true));
 if(open!==null&&!canOpen)return null;
 return {id:p.id,name:p.displayName?.text||"Venue",category:(p.primaryType??"").replaceAll("_"," "),address:p.formattedAddress||"",location:{latitude:p.location.latitude,longitude:p.location.longitude},cuisines,cost,open:canOpen?true:open,rating:p.rating??null,reviews:p.userRatingCount??null,publishedHours:p.regularOpeningHours,website:safeLink(p.websiteUri),maps:safeLink(p.googleMapsUri),miles:Math.round(milesBetween(origin,p.location)*10)/10,attributions:(p.attributions??[]).map(a=>({provider:a.provider,uri:safeLink(a.providerUri)}))};
}
function activitySearch(styles,interests=[]){
 interests=unique(interests);
 const terms=[["Live performances","theaters, live music, comedy and performing arts"],["Food experiences","cooking classes and food tours"],["Outdoor adventures","parks, gardens and scenic trails"],["Arts & culture","museums and art galleries"],["Relaxation & wellness","spas and botanical gardens"],["Games & entertainment","escape rooms, bowling and entertainment"],["Learning something new","pottery studios and workshops"],["Hidden gems","local attractions and scenic destinations"]];
 const selected=terms.filter(([name])=>interests.includes(name)).map(([,q])=>q);if(selected.length)return selected.slice(0,3).join(", ");
 if(styles.includes("An outdoor adventure"))return "parks, gardens and walking trails";
 if(styles.includes("A creative or hands-on experience"))return "cooking classes, pottery studios and art workshops";
 if(styles.includes("A local discovery"))return "museums, galleries and local attractions";
 return "live music, movie theaters, museums and date night entertainment";
}
async function search(kind,c,origin,fetcher,limit=kind==="restaurant"?8:6){
 const d=c.miles/69,dl=d/Math.max(.15,Math.cos(origin.latitude*Math.PI/180));
 const rectangle={low:{latitude:Math.max(-90,origin.latitude-d),longitude:Math.max(-180,origin.longitude-dl)},high:{latitude:Math.min(90,origin.latitude+d),longitude:Math.min(180,origin.longitude+dl)}};
 const body={textQuery:(kind==="restaurant"?"restaurants":kind==="lodging"?"hotels, inns, cabins and lodging":activitySearch(c.styles,[...(c.matchingInterests??[]),...(c.interests??[])]))+" near "+c.area+", USA",pageSize:20,locationRestriction:{rectangle},languageCode:"en",regionCode:"US"};
 if(kind==="lodging"){body.includedType="lodging";body.strictTypeFiltering=true;}
 if(kind==="restaurant"){body.includedType="restaurant";body.strictTypeFiltering=true;body.priceLevels=c.remaining<80?["PRICE_LEVEL_INEXPENSIVE"]:c.remaining<150?["PRICE_LEVEL_INEXPENSIVE","PRICE_LEVEL_MODERATE"]:["PRICE_LEVEL_INEXPENSIVE","PRICE_LEVEL_MODERATE","PRICE_LEVEL_EXPENSIVE"]}
 const data=await google("https://places.googleapis.com/v1/places:searchText",body,FIELD.split(",").map(x=>"places."+x).join(","),fetcher);
 const found=(data.places??[]).map(p=>summarize(p,c,origin,kind)).filter(Boolean).sort((a,b)=>a.miles-b.miles||(b.rating??0)-(a.rating??0));
 if(kind!=="restaurant"||found.length<=limit)return found.slice(0,limit);
 const seen=new Set(),diverse=[];for(const p of found){if(p.cuisines.some(k=>!seen.has(k))){diverse.push(p);p.cuisines.forEach(k=>seen.add(k))}}
 return [...diverse,...found.filter(p=>!diverse.includes(p))].slice(0,limit);
}
async function detail(id,fetcher){if(!idOK(id))fail("Invalid venue.");return google("https://places.googleapis.com/v1/places/"+encodeURIComponent(id),null,FIELD,fetcher)}
// An individual Discovery preview: no spouse response, no exact date, no reservations.
export async function discoveryCuisineResearch(draft,registeredZip,fetcher=fetch){
 const v=validateLocal(draft.local),area=locationFor(v,registeredZip);
 if(!area)fail("Choose a ZIP code or city and state first.",422);
 if(!cash(draft.budget)||v.childcareCost>draft.budget)fail("Choose a valid date budget and childcare estimate.",422);
 if(draft.childcare==="Prefer at-home")fail("You selected an at-home date. You can explore restaurants later if your plans change.",409);
 const zip=zipOK(area)?area:null,c={area,zip,city:zip?null:area,miles:v.miles,remaining:draft.budget-v.childcareCost,start:v.start,end:v.end,minutes:min(v.end)-min(v.start),date:null};
 const origin=await center(c,fetcher),restaurant=await search("restaurant",c,origin,fetcher,20);
 return {areaLabel:origin.areaLabel,availableCuisines:unique(restaurant.flatMap(p=>p.cuisines)),restaurant,attribution:"Google Maps"};
}
export function pairExperiences(restaurant,activity,c){
 const options=[],usedRestaurants=new Set();
 for(const a of activity){
  const candidates=restaurant.filter(d=>d.cost<c.remaining&&d.location&&a.location&&milesBetween(a.location,d.location)<=12).sort((d,e)=>milesBetween(a.location,d.location)-milesBetween(a.location,e.location));
  const d=candidates.find(x=>!usedRestaurants.has(x.id))??candidates[0];if(!d)continue;
  usedRestaurants.add(d.id);options.push({restaurant:d.id,activity:a.id,nearbyMiles:Math.round(milesBetween(a.location,d.location)*10)/10,mealEstimate:d.cost});if(options.length===3)break;
 }
 return options;
}
// Optional dated event discovery. Never send names, relationship answers or notes to Ticketmaster.
export const ticketmasterEnabled=()=>Boolean(process.env.TICKETMASTER_API_KEY?.trim());
function geohash(latitude,longitude){
 const alphabet="0123456789bcdefghjkmnpqrstuvwxyz",lat=[-90,90],lng=[-180,180];let out="",bits=0,value=0;
 for(let i=0;i<30;i++){const range=i%2===0?lng:lat,p=i%2===0?longitude:latitude,m=(range[0]+range[1])/2;value=value*2+Number(p>=m);range[p>=m?0:1]=m;if(++bits===5){out+=alphabet[value];bits=0;value=0}}
 return out;
}
export async function searchEvents(c,origin,fetcher=fetch){
 if(!ticketmasterEnabled())return {events:[]};
 const midnight=Date.parse(c.date+"T00:00:00Z"),utc=t=>new Date(t).toISOString().replace(/\.000Z$/, "Z"),params=new URLSearchParams({apikey:process.env.TICKETMASTER_API_KEY.trim(),geoPoint:geohash(origin.latitude,origin.longitude),radius:String(c.miles),unit:"miles",countryCode:"US",startDateTime:utc(midnight-12*3600000),endDateTime:utc(midnight+36*3600000),size:"50",sort:"date,asc"});
 try{
  const res=await fetcher("https://app.ticketmaster.com/discovery/v2/events.json?"+params,{signal:AbortSignal.timeout(10000)});if(!res.ok)throw Error();const data=await res.json();
  const events=(data._embedded?.events??[]).flatMap(e=>{
   const v=e._embedded?.venues?.[0],d=e.dates?.start,status=e.dates?.status?.code,lat=Number(v?.location?.latitude),lng=Number(v?.location?.longitude),link=safeLink(e.url);
   if(!idOK(e.id)||typeof e.name!=="string"||!v?.location||!Number.isFinite(lat)||!Number.isFinite(lng)||!link||d?.localDate!==c.date||!timeOK(d?.localTime?.slice(0,5))||!["onsale","rescheduled"].includes(status))return [];
   const time=d.localTime.slice(0,5),miles=milesBetween(origin,{latitude:lat,longitude:lng});if(time<c.start||time>=c.end||miles>c.miles)return [];
   const price=(e.priceRanges??[]).filter(x=>x.currency==="USD"&&Number.isFinite(x.min)&&x.min>=0).map(x=>x.min);const minimum=price.length?Math.ceil(Math.min(...price)*2*100)/100:null;if(minimum!==null&&minimum>c.remaining)return [];
   return [{id:e.id,name:e.name,time,city:[v.city?.name,v.state?.stateCode].filter(Boolean).join(", "),venue:v.name??"",location:{latitude:lat,longitude:lng},miles:Math.round(miles),minimum,website:link,category:e.classifications?.[0]?.segment?.name??"Live event"}];
  });
  return {events:events.slice(0,12)};
 }catch{return {events:[],eventsUnavailable:true}} // A missing provider never blocks Google options.
}
export function researchCost(s,action){
 const events=(ticketmasterEnabled()?1:0)+(viatorEnabled()?VIATOR_MAX_CALLS:0),regional=Number(ticketmasterEnabled())+Number(viatorEnabled());
 if(action==="concierge-discover"||action==="concierge-plan-options")return 4+events;
 if(action==="concierge-research")return 3+events+regional;
 if(action==="concierge-options")return 1+s.catalog.restaurant.length+s.catalog.activity.length+events+regional;
 const provider=s.parts.activity?.provider;
 return provider==="ticketmaster"?3:provider==="viator"?2+VIATOR_MAX_CALLS:3;
}
export async function localResearch(r,s,registeredZip,action,fetcher=fetch,viatorCache){
 const c=context(r,s,registeredZip);
 if(action==="concierge-discover"||action==="concierge-plan-options"){
  // Browse only: do not replace an overnight trip with a day-only plan, persist provider records,
  // grant consent, create proposals, or represent any lodging rate/availability as verified.
  ensureContext(c,{discoveryOnly:true});
  if(!c.adventureReady||s.finalized||s.memory.some(Boolean)||action==="concierge-discover"&&!c.overnightRequested||action==="concierge-plan-options"&&!s.getaway?.draft)fail("Open your shared adventure to find ideas.",409);
  const origin=await center(c,fetcher);
  const [restaurant,activity,lodging,events,viator]=await Promise.all([
   search("restaurant",c,origin,fetcher,12),search("activity",c,origin,fetcher),
   search("lodging",c,origin,fetcher,8),searchEvents(c,origin,fetcher),searchViator(c,origin,fetcher,viatorCache)
  ]);
  const catalog={lodging:lodging.map(x=>x.id),restaurant:restaurant.map(x=>x.id),activity:activity.map(x=>x.id),event:events.events.map(x=>x.id),experience:viator.experiences.map(x=>x.id)};
  const old=s.discovery?.tripKey===tripKey(c)?s.discovery:null;
  s.discovery={tripKey:tripKey(c),catalog,likes:old?.likes??[[],[]]};
  return {state:s,live:{discoveryOnly:true,restaurant,activity,lodging,...events,...viator,areaLabel:origin.areaLabel,availableCuisines:unique(restaurant.flatMap(x=>x.cuisines)),attribution:"Google Maps"}};
 }
 ensureContext(c);if(s.memory.some(Boolean)&&action!=="concierge-venues")fail("This adventure already has saved memories.",409);
 const origin=await center(c,fetcher);
 let restaurant,activity;
 if(action==="concierge-venues"){
  const provider=s.parts.activity?.provider,external=provider&&provider!=="google";
  const [d,a]=await Promise.all(["restaurant","activity"].map(k=>s.parts[k]?.id&&s.parts[k].id!=="home"?(k==="activity"&&external?selectedExternal(s.parts[k],c,origin,fetcher,viatorCache):detail(s.parts[k].id,fetcher)):null));
  restaurant=d?[summarize(d,c,origin,"restaurant")].filter(Boolean):[];
  activity=a?(external?[{...a,provider}]:[summarize(a,c,origin,"activity")].filter(Boolean)):[];
  return {state:s,live:{restaurant,activity,areaLabel:origin.areaLabel,availableCuisines:unique(restaurant.flatMap(x=>x.cuisines)),attribution:"Google Maps"}};
 }
 if(action==="concierge-research"){
  [restaurant,activity]=await Promise.all([search("restaurant",c,origin,fetcher,12),search("activity",c,origin,fetcher)]);
  // Persist only provider IDs; subsequent sessions refresh details on demand.
  s.catalog={restaurant:restaurant.map(x=>x.id),activity:activity.map(x=>x.id)};
 }else {
  const hydrate=async kind=>(await Promise.all(s.catalog[kind].map(id=>detail(id,fetcher)))).map(x=>summarize(x,c,origin,kind)).filter(Boolean);
  [restaurant,activity]=await Promise.all([hydrate("restaurant"),hydrate("activity")]);
 }
 const [events,viator]=await Promise.all([searchEvents(c,origin,fetcher),searchViator(c,origin,fetcher,viatorCache)]);
 s.viatorCatalog={date:c.date,ids:viator.experiences.map(x=>x.id)};
 const anchors=makeAnchors(activity,events.events,viator.experiences,c);
 // One bounded restaurant lookup per external provider, only when no existing nearby restaurant matches.
 const regional=[];
 for(const provider of ["ticketmaster","viator"]){
  const a=anchors.find(p=>p.provider===provider&&p.miles*2*60/45+p.minutes+60<c.minutes&&!restaurant.some(d=>milesBetween(d.location,p.location)<=12));
  if(a&&a.city)regional.push(a);
 }
 const found=await Promise.allSettled(regional.map(async a=>{
  const nearby=await search("restaurant",{...c,area:a.city,miles:10},a.location,fetcher,4);
  return nearby.filter(d=>milesBetween(origin,d.location)<=c.miles).map(d=>({...d,miles:Math.round(milesBetween(origin,d.location)*10)/10}));
 }));
 restaurant=[...new Map([...restaurant,...found.flatMap(x=>x.status==="fulfilled"?x.value:[])].map(d=>[d.id,d])).values()];
 // Retain only IDs in the couple record. The provider contents are refreshed when requested.
 s.catalog.restaurant=restaurant.map(d=>d.id);
 const proposals=pairExperiences(restaurant,activity,c);
 const openAt=(p,start,end)=>p.provider&&p.provider!=="google"?true:hours({regularOpeningHours:p.publishedHours},c.date,min(start),min(end))!==false;
 const curated=curateAdventures(restaurant,anchors,c,origin,overlap(s)??[],openAt);
 s.curated={date:c.date,pairs:curated.map(p=>({provider:p.provider,activity:p.activity,restaurant:p.restaurant}))};
 // Store only identifiers, not names, links, coordinates or provider content.
 s.pairings=proposals.map(({restaurant,activity})=>({restaurant,activity}));
 return {state:s,live:{restaurant,activity,proposals,curated,...events,...viator,areaLabel:origin.areaLabel,availableCuisines:unique(restaurant.flatMap(x=>x.cuisines)),attribution:"Google Maps"}};
}
export function verifyBudget(c,s){
 const p=s.parts;if(!p.restaurant||!p.activity||!p.logistics||!p.romance)fail("Choose a meal, an activity and logistics first.",409);
 const l=p.logistics; // Booking and childcare confirmations follow the approved plan.
 if(p.activity.needsCost)fail("Confirm the activity cost, including tickets and fees.",409);
 if(l.start<c.start||l.start>=c.end)fail("Choose an agreed start time.",409);
 const cost=p.restaurant.cost+p.activity.cost+l.transport+c.childcareCost;
 if(cost>c.budget)fail("The meal, activity, travel and childcare exceed your shared budget.",409);
 if(p.activity.curated){
  if(p.activity.date!==c.date)fail("Choose an adventure for the agreed date.",409);
  const slots=planSlots(c,{start:l.start,travelMinutes:travelBuffer(l),activityMinutes:p.activity.minutes,fixedTime:p.activity.start,order:l.order??"meal-first"});
  if(!slots)fail("The meal, activity and travel allowance do not fit your agreed time window. Adjust the schedule.",409);
  return {...slots,cost,remaining:c.budget-cost,transport:l.transport,travelMinutes:travelBuffer(l),childcare:c.childcareCost};
 }
 const totalTravel=travelBuffer(l),each=Math.floor(totalTravel/3),buffer=[each,each,totalTravel-each*2];
 const start=min(l.start),available=Math.min(c.minutes,min(c.end)-start);
 const meal=available>=180?75:45,activity=available>=180?75:30;
 const mealStart=start+buffer[0],activityStart=mealStart+meal+buffer[1],end=activityStart+activity+buffer[2];
 if(end>start+available||end>min(c.end))fail("The meal, activity and reserved travel time exceed your agreed time. Adjust the travel allowance or schedule.",409);
 return {cost,remaining:c.budget-cost,mealStart:clock(mealStart),mealEnd:clock(mealStart+meal),activityStart:clock(activityStart),activityEnd:clock(activityStart+activity),end:clock(end),mealMinutes:meal,activityMinutes:activity,transport:l.transport,travelMinutes:totalTravel,childcare:c.childcareCost};
}
function recordVerification(s,c,mode,itinerary){const schedule=plannedTimes(itinerary);if(JSON.stringify(s.verified?.schedule)!==JSON.stringify(schedule)){clearApprovals(s,"logistics");delete s.finalized}s.verified={date:c.date,at:new Date().toISOString(),mode,schedule};}
function plannedTimes(itinerary){const {mealStart,mealEnd,activityStart,activityEnd,end}=itinerary;return {mealStart,mealEnd,activityStart,activityEnd,end}}
async function selectedExternal(p,c,origin,fetcher,cache){
 if(p.provider==="ticketmaster")return (await searchEvents(c,origin,fetcher)).events.find(x=>x.id===p.id);
 if(p.provider==="viator")return (await searchViator(c,origin,fetcher,cache)).experiences.find(x=>x.id===p.id);
 return null;
}
export async function verifyPlan(r,s,registeredZip,fetcher=fetch,viatorCache){
 const c=context(r,s,registeredZip),p=s.parts,mode=p.logistics?.mode;ensureContext(c,{local:mode!=="home"});
 if(mode==="home"){
  if(p.restaurant.id!=="home"||p.activity?.id!=="home")fail("Choose a complete at-home itinerary.",409);
  const itinerary=verifyBudget(c,s);recordVerification(s,c,"home",itinerary);return {state:s,live:{itinerary}};
 }
 if(mode!=="local"||!idOK(p.restaurant?.id)||!idOK(p.activity?.id)||p.restaurant.id==="home"||p.activity.id==="home")fail("Choose a complete local itinerary.",409);
 // Check budget before any paid requests.
 verifyBudget(c,s);
 if(p.activity.curated&&p.activity.provider!=="google"){
  const [origin,dinner]=await Promise.all([center(c,fetcher),detail(p.restaurant.id,fetcher)]);
  const d=summarize(dinner,c,origin,"restaurant"),a=await selectedExternal(p.activity,c,origin,fetcher,viatorCache);
  if(!d||!a||!d.cuisines.includes(p.restaurant.cuisine)||!a.location||milesBetween(a.location,d.location)>12||p.restaurant.cost<d.cost)fail("The selected experience or nearby meal could not be rechecked. Refresh alternatives or revise the estimate.",409);
  const price=p.activity.provider==="ticketmaster"?a.minimum:a.fromPrice*2;
  if(price!==null&&p.activity.cost<price)fail("Increase the activity estimate to cover the current starting price for two.",409);
  if(p.activity.provider==="ticketmaster"&&a.time!==p.activity.start)fail("The event start time changed. Refresh your activity.",409);
  if(p.activity.provider==="viator"&&a.minutes&&p.activity.minutes<a.minutes)fail("Allow the published experience duration.",409);
  const itinerary=verifyBudget(c,s);
  if(hours(dinner,c.date,min(itinerary.mealStart),min(itinerary.mealEnd))!==true)fail("Published restaurant hours do not confirm your meal time.",409);
  recordVerification(s,c,"local",itinerary);s.verified.providerBookingPending=true;
  return {state:s,live:{restaurant:[d],activity:[{...a,provider:p.activity.provider}],areaLabel:origin.areaLabel,itinerary,attribution:"Google Maps"}};
 }
 const [origin,dinner,activity]=await Promise.all([center(c,fetcher),detail(p.restaurant.id,fetcher),detail(p.activity.id,fetcher)]);
 const d=summarize(dinner,c,origin,"restaurant"),a=summarize(activity,c,origin,"activity");
 if(!d||!a||d.id!==p.restaurant.id||a.id!==p.activity.id||!d.cuisines.includes(p.restaurant.cuisine))fail("The selected venues cannot be verified against your location, hours or selected cuisine. Choose an alternative or plan at home.",409);
 if(p.restaurant.cost<d.cost)fail("Increase the meal estimate to cover the current price estimate, tax and tip.",409);
 if(p.activity.curated&&milesBetween(a.location,d.location)>12)fail("Choose a nearby meal.",409);
 // Places already confirms both venues fall inside the shared straight-line radius.
 // No routing API or navigation data: the couple supplies a planning time buffer.
 const itinerary=verifyBudget(c,s);
 if(hours(dinner,c.date,min(itinerary.mealStart),min(itinerary.mealEnd))!==true||hours(activity,c.date,min(itinerary.activityStart),min(itinerary.activityEnd))!==true)fail("Published hours do not confirm both itinerary time slots. Try another start time or venue.",409);
 recordVerification(s,c,"local",itinerary);
 return {state:s,live:{restaurant:[d],activity:[a],areaLabel:origin.areaLabel,itinerary,attribution:"Google Maps"}};
}

