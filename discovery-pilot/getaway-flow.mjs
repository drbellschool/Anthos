// Shared, deterministic workflow for a manually extensible whole adventure.
// Persist only provider IDs and couple-entered names, notes, and estimates, never provider content.
import {tripKey,tripNights} from "./trip-dates.mjs";
export const ideaKinds=["lodging","restaurant","activity","event","experience"];
export const ideaLabels={lodging:"Stay",restaurant:"Dining",activity:"Activity",event:"Event",experience:"Tour",travel:"Travel",other:"Other expenses",moment:"Romantic moment"};
const fields=[...ideaKinds,"travel","other","moment"];
const error=(message,status=400)=>{throw Object.assign(Error(message),{status})};
const note=(v,max=300)=>typeof v==="string"&&v.length<=max?v.trim():error("Enter a shorter planning note.");
const cash=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=10000&&Math.abs(Math.round(v*100)-v*100)<1e-6;
const key=c=>tripKey(c.trip);
const contextOK=c=>!!key(c)&&c.adventureReady!==false&&!c.missing?.some(Boolean)&&Number.isFinite(c.budget)&&Number.isFinite(c.childcareCost);
const fresh=c=>({tripKey:key(c),manual:[[],[]],ready:[false,false],version:0,draft:null,approvals:[false,false],checks:{}});
const planTotal=(g,c)=>Object.values(g.draft??{}).reduce((n,x)=>n+(x.cost??0),c.childcareCost??0);
export const wholePlanTotal=planTotal;
const required=(k,c)=>k==="restaurant"||k==="travel"||k==="lodging"&&tripNights(c.trip)>0;
const candidateKey=x=>x.kind+":"+x.id;
// The whole search catalog stays available, not just favorites. Only IDs are saved.
function candidates(s,g,kind){
 const manual=g.manual.flat().filter(x=>x.kind===kind).map(x=>({...x,manual:true}));
 const discovery=s.discovery?.tripKey===g.tripKey?s.discovery:null;
 const likes=discovery?.likes??[[],[]],catalog=discovery?.catalog?.[kind]??s.catalog?.[kind]??[];
 const picked=g.draft?.[kind]?.id;
 const found=[...new Map([...likes.flat(),...(g.previous??[]),...catalog.map(id=>({kind,id})),...(picked?[{kind,id:picked}]:[])].filter(x=>x.kind===kind).map(x=>[candidateKey(x),x])).values()];
 const score=x=>likes.filter(xs=>xs.some(y=>candidateKey(y)===candidateKey(x))).length;
 found.sort((a,b)=>score(b)-score(a)); // stable: preserve provider rank within a preference tier
 const favored=found.filter(x=>score(x)>0).map(x=>({...x,likedBy:score(x)}));
 return [...favored,...manual,...found.filter(x=>!score(x)).map(x=>({...x,likedBy:0}))];
}
// Planning envelopes, not provider quotes. Leave a buffer for surprise costs.
export function recommendedAllowance(c,kind){
 const available=Math.max(0,(c.budget??0)-(c.childcareCost??0)),nights=tripNights(c.trip);
 const rates=nights?{lodging:.45,restaurant:.25,activity:.10,event:.10,experience:.10,travel:.10}:{lodging:0,restaurant:.40,activity:.25,event:.25,experience:.25,travel:.15};
 return c.homeRequired&&["travel","lodging"].includes(kind)?0:Math.floor(available*(rates[kind]??0)*100)/100;
}
export const suggestedPlanDetail=(kind,c)=>{
 const tastes=c.matchingInterests?.length?c.matchingInterests:c.interests??[],moods=c.matchingMoods?.length?c.matchingMoods:c.moods??[];
 return ({
  lodging:c.homeRequired?"A cozy staycation in your own home":null,
  restaurant:c.homeRequired?"Make a favorite meal together and set the table like a special occasion":"A meal together — decide the venue later",
  activity:tastes.includes("Food experiences")&&c.homeRequired?"Create your own two-person tasting menu":tastes.includes("Arts & culture")?"Make time to discover a piece of art together":tastes.includes("Outdoor adventures")?"Take a relaxed, phone-free walk together":moods.includes("Playful")?"Try a tiny challenge or game together":"Take a relaxed, phone-free walk together",
  travel:c.homeRequired?"Stay home and enjoy your time":"Set aside transportation funds for the round trip",
  moment:moods.includes("Playful")?"Each choose one small surprise for the other.":moods.includes("Nostalgic")?"Recreate a moment from your first dates.":"Share a handwritten appreciation and take one photo together"
 })[kind];
};
function makeDraft(s,g,c){
 const draft={};
 for(const kind of fields){
  const options=ideaKinds.includes(kind)?candidates(s,g,kind):[];
  // Don't force extra tickets/tours on a couple who never selected them.
  const first=options.find(x=>x.manual||x.likedBy>0)??(required(kind,c)||kind==="activity"?options.find(x=>!x.manual):null);
  draft[kind]={id:first?.manual?null:first?.id??null,detail:first?.manual?first.name:"",cost:first?.manual?first.cost:null,notes:"",saved:false};
  if(!first&&!required(kind,c)){draft[kind].cost=0;draft[kind].saved=true;}
 }
 return draft;
}
function saveChoice(g,kind,value){g.draft[kind]=value;g.version++;g.approvals=[false,false];g.checks={}}
function validateComplete(g,c){
 if(!g.draft||fields.some(k=>!g.draft[k]?.saved||!cash(g.draft[k].cost)))error("Review and save each planning section first.",409);
 if(tripNights(c.trip)>0&&!g.draft.lodging.id&&!g.draft.lodging.detail)error("Enter your accommodation, including a free stay if applicable.",409);
 if(!g.draft.restaurant.id&&!g.draft.restaurant.detail)error("Enter a dining plan, even if you are bringing your own food.",409);
 if(planTotal(g,c)>c.budget+1e-6)error("The whole adventure exceeds your agreed budget. Revise the estimates before approving.",409);
}
export function getawayView(s,c,i){
 const g=s.getaway;if(!g||g.tripKey!==key(c))return null;
 return {ready:{own:g.ready[i],partner:g.ready[1-i]},manual:{own:g.manual[i],partner:g.manual[1-i]},draft:g.draft,version:g.version,approved:{own:g.approvals[i],partner:g.approvals[1-i]},total:planTotal(g,c),allowances:Object.fromEntries(fields.map(k=>[k,recommendedAllowance(c,k)])),candidates:Object.fromEntries(ideaKinds.map(k=>[k,candidates(s,g,k)]))};
}
export function getawayConfirmations(s,c){
 const g=s.getaway;if(!s.finalized?.wholeAdventure||!g?.draft||g.tripKey!==key(c))return [];
 const checks=[];
 for(const k of ideaKinds)if((k!=="lodging"||tripNights(c.trip)>0)&&(g.draft[k].id||g.draft[k].detail))checks.push({key:k,label:ideaLabels[k]+" arrangements confirmed"});
 checks.push({key:"travel",label:"Departure, transportation and return confirmed"});
 if(c.childcareCost>0||c.childcare?.some(x=>["Needs coordination","Arranged"].includes(x)))checks.push({key:"childcare",label:"Childcare confirmed"});
 checks.push({key:"budget",label:"Total cost and schedule confirmed"});
 return checks.map(x=>({...x,version:g.version,done:g.checks[x.key]===true}));
}
export function clearGetaway(s){if(s.getaway){delete s.getaway;if(s.finalized?.wholeAdventure)delete s.finalized;delete s.confirmations}}
export function appliesGetaway(action,s){return action.startsWith("concierge-getaway-")||action==="concierge-confirm"&&!!s.finalized?.wholeAdventure}
export function applyGetawayAction(s,c,i,b,{now=new Date()}={}){
 if(!contextOK(c))error("Agree on dates, budget and travel details first.",409);
 if(s.memory?.some(Boolean))error("This adventure already has saved memories.",409);
 const g=s.getaway?.tripKey===key(c)?s.getaway:fresh(c),a=b.action;
 if(a==="concierge-confirm"){
  const item=getawayConfirmations(s,c).find(x=>x.key===b.key);
  if(!item||b.version!==item.version||b.date!==c.date||typeof b.done!=="boolean")error("This arrangement changed. Refresh your plan.",409);
  g.checks[b.key]=b.done;return s;
 }
 if(s.finalized&&!s.finalized.wholeAdventure)error("Your existing adventure is finalized.",409);
 if(s.finalized?.wholeAdventure){
  if(a!=="concierge-getaway-reopen"||b.version!==g.version)error("Your plan is finalized. Reopen it to make changes.",409);
  delete s.finalized;g.approvals=[false,false];g.checks={};g.version++;s.getaway=g;return s;
 }
 if(c.trip.departureDate<now.toISOString().slice(0,10))error("Choose a current or future departure date.",409);
 if(a==="concierge-getaway-manual"){
  if(g.draft)error("Edit your ideas in the shared plan.",409);
  if(!ideaKinds.includes(b.kind))error("Choose a planning category.");
  const name=note(b.name,150);if(!name)error("Enter the name of your own idea.");
  if(b.cost!==null&&!cash(b.cost))error("Enter a valid total estimate, or leave it blank.");
  if(g.manual[i].length>=30)error("Choose up to 30 manual ideas.");
  g.version++;g.manual[i].push({kind:b.kind,id:"manual-"+g.version,name,cost:b.cost});g.ready[i]=false;
 }else if(a==="concierge-getaway-remove"){
  if(g.draft)error("Edit your ideas in the shared plan.",409);
  g.manual[i]=g.manual[i].filter(x=>x.id!==b.id);g.ready[i]=false;
 }else if(a==="concierge-getaway-convert"){
  if(g.draft||!Object.keys(s.parts??{}).length)error("Choose a plan to customize first.",409);
  g.previous=["restaurant","activity"].flatMap(kind=>{const p=s.parts[kind];return p?.id&&p.id!=="home"?[{kind,id:p.id}]:[]});
  g.draft=makeDraft(s,g,c);g.ready[i]=true;
  for(const k of ["restaurant","activity"]){const p=s.parts[k];if(p)g.draft[k]={id:p.id==="home"?null:p.id,detail:p.id==="home"?(k==="restaurant"?"Dinner at home":"An evening together"):"",cost:p.needsCost?null:p.cost,notes:"",saved:false}}
  const l=s.parts.logistics;if(l)g.draft.travel={id:null,detail:"",cost:l.transport,notes:[l.start,l.notes].filter(Boolean).join(" · "),saved:false};
  const m=s.parts.romance;if(m)g.draft.moment={id:null,detail:"",cost:0,notes:[m.note,m.conversation].filter(Boolean).join("\n").slice(0,500),saved:false};
  g.version++;g.approvals=[false,false];s.parts={};delete s.verified;delete s.confirmations;
 }else if(a==="concierge-getaway-ready"){
  if(g.draft)error("Your shared plan is ready.",409);
  if(typeof b.ready!=="boolean")error("Confirm whether you are finished exploring.");
  g.ready[i]=b.ready;
  if(g.ready.every(Boolean)){
   g.draft=makeDraft(s,g,c);g.version++;g.approvals=[false,false];s.parts={};delete s.verified;delete s.confirmations;
  }
 }else if(a==="concierge-getaway-choose"){
  const kind=b.kind;
  if(!g.draft||g.version!==b.version||!fields.includes(kind))error("The shared plan changed. Refresh and review it.",409);
  let id=null,detail="",cost=0,costBasis="allowance";
  if(b.choice==="provider"||b.choice==="manual"){
   const selected=candidates(s,g,kind).find(x=>x.id===b.id&&!!x.manual===(b.choice==="manual"));
   if(!selected)error("Choose a current recommendation or your own saved idea.",409);
   if(selected.manual){detail=selected.name;cost=selected.cost??recommendedAllowance(c,kind);costBasis=selected.cost===null?"allowance":"entered"}
   else{id=selected.id;cost=recommendedAllowance(c,kind)}
  }else if(b.choice==="suggested"){
   detail=suggestedPlanDetail(kind,c);if(!detail)error("Choose a recommendation for this category.");
   cost=recommendedAllowance(c,kind);
  }else if(b.choice==="skip"){
   if(required(kind,c))error("Choose a plan for this category.");
   costBasis="not-needed";
  }else error("Choose a planning option.");
  // The couple can choose an explicit planning allowance, never a claimed provider quote.
  if(b.cost!==undefined){if(!cash(b.cost))error("Choose a valid budget allowance.");cost=b.cost}
  saveChoice(g,kind,{id,detail,cost,notes:"",costBasis,saved:true});
 }else if(a==="concierge-getaway-edit"){
  if(!g.draft||g.version!==b.version||!fields.includes(b.kind))error("The shared plan changed. Refresh and review it.",409);
  const detail=note(b.detail,150),notes=note(b.notes??"",500);
  if(!cash(b.cost))error("Enter a whole-trip estimate for this category (0 if not needed).");
  const id=b.id??null;
  if(id!==null&&(!ideaKinds.includes(b.kind)||!candidates(s,g,b.kind).some(x=>!x.manual&&x.id===id)))error("Choose a saved idea or enter your own.");
  saveChoice(g,b.kind,{id,detail,cost:b.cost,notes,costBasis:"entered",saved:true});
 }else if(a==="concierge-getaway-approve"){
  if(!g.draft||g.version!==b.version)error("The shared plan changed. Refresh and review it.",409);
  validateComplete(g,c);g.approvals[i]=true;
  if(g.approvals.every(Boolean)){s.finalized={at:now.toISOString(),date:c.date,trip:c.trip,deadline:c.deadline,wholeAdventure:true};g.checks={}}
 }else error("Unknown adventure action.");
 s.getaway=g;return s;
}

