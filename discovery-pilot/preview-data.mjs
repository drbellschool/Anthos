import {applyGetawayAction,appliesGetaway,getawayView,getawayConfirmations} from "./getaway-flow.mjs";
// Synthetic, local-only preview adapter. This module never calls fetch, storage, SMS or booking services.
import {normalizeTrip,sameTrip,tripNights,tripOptions,tripPayload} from "./trip-dates.mjs";
const names=["Alex","Jamie"],baseDate="2027-01-09";
const left={date:baseDate,departureDate:baseDate,returnDate:"2027-01-10"},right={date:baseDate,departureDate:"2027-01-08",returnDate:baseDate};
const template=(budget,notes)=>({budget,budgetBasis:"whole-adventure",duration:48,dates:[baseDate],tripOptions:[left,right],childcare:"Not needed",notes,adventure:{scope:"An overnight escape",moods:["Romantic","Relaxing"],interests:["Food experiences","Outdoor adventures","Unique accommodations"],notes:"A little time away together."},local:{miles:75,zip:"75501",start:"10:00",end:"21:00",childcareCost:0,details:"",cuisines:["italian","american"]}});
let viewer=0,plans,choices,consent,revision,researched,selected,votes,likes,flow,drafts;
export function resetDemo(){drafts=[null,null];viewer=0;plans=[template(350,"A cozy overnight getaway."),template(500,"Dinner and a little exploring.")];choices=[{...right,tasks:{}},{...left,tasks:{}}];consent=[false,false];revision=1;researched=false;selected=null;votes=[null,null];likes=[[],[]];flow={memory:[null,null],parts:{}}}
resetDemo();
export function switchDemoViewer(){viewer=1-viewer;revision++}
export const demoViewer=()=>names[viewer];
const copy=x=>structuredClone(x);
function calendarContext(){
 const trip=normalizeTrip(choices[0])&&sameTrip(choices[0],choices[1])?normalizeTrip(choices[0]):null;
 const d=trip?new Date(trip.departureDate+"T12:00Z"):null;if(d)d.setUTCDate(d.getUTCDate()-14);
 const areas=plans.map(p=>p.local.city||p.local.zip||"75501"),area=areas[0].toLowerCase()===areas[1].toLowerCase()?areas[0]:null;
 const overnightRequested=!!tripNights(trip)||plans.some(p=>["An overnight escape","A weekend getaway"].includes(p.adventure.scope));
 return {date:trip?.date??null,trip,deadline:d?.toISOString().slice(0,10)??null,budget:Math.min(...plans.map(p=>p.budget)),hours:Math.min(...plans.map(p=>p.duration)),styles:["A shared adventure"],start:"10:00",end:"21:00",childcareCost:Math.max(...plans.map(p=>p.local.childcareCost)),miles:Math.min(...plans.map(p=>p.local.miles)),area,zip:area&&/^\d{5}$/.test(area)?area:null,city:area&&!/^\d{5}$/.test(area)?area:null,missing:[false,false],homeRequired:plans.some(p=>p.local.destinationMode==="home"||p.childcare==="Prefer at-home"),adventureReady:true,overnightRequested,dayPlanAgreed:consent.every(Boolean),matchingMoods:plans[0].adventure.moods.filter(x=>plans[1].adventure.moods.includes(x)),matchingInterests:plans[0].adventure.interests.filter(x=>plans[1].adventure.interests.includes(x)),registeredZip:"75501",childcare:plans.map(p=>p.childcare)};
}
function liveOptions(c,wholeTrip=false){
 const restaurants=[{id:"sample-dinner",name:"Sample bistro",address:"Illustrative venue, not a live listing",miles:6,cuisines:["italian"],cost:66,rating:null}];
 const activity=[{id:"sample-walk",name:"Garden stroll & a slow lunch",category:"Outdoors",address:"Illustrative park, not a live listing",miles:8,rating:null},{id:"sample-art",name:"An afternoon of art",category:"Arts & culture",address:"Illustrative gallery, not a live listing",miles:12,rating:null},{id:"sample-market",name:"A market adventure",category:"Local experience",address:"Illustrative market, not a live listing",miles:9,rating:null}];
 const curated=activity.map((a,i)=>({provider:"google",activity:a.id,restaurant:restaurants[0].id,cuisine:"italian",activityEstimate:i===0?null:i===1?45:25,mealEstimate:66,transportation:12,estimatedTotal:78+c.childcareCost+(i===0?0:i===1?45:25),originMiles:a.miles,travelMinutes:50,activityMinutes:90,activityStart:"11:00",order:"activity-first",schedule:{activityStart:"11:00",mealStart:"13:00",end:"14:40"},match:{shared:["Food experiences"],individual:i===0?["Outdoor adventures"]:[],moods:["Relaxing"],sharedCuisine:true}}));
 return {restaurant:restaurants,activity,curated,areaLabel:"Sample area · demonstration",events:[{id:"sample-jazz",name:"Sample candlelit jazz evening",city:"Illustrative event",time:"19:00",miles:11,minimum:35}],experiences:[{id:"sample-tour",name:"Sample artisan market tour",city:"Illustrative tour",miles:9,fromPrice:18}],availableCuisines:["italian","american"],...(wholeTrip||c.overnightRequested&&!c.dayPlanAgreed?{discoveryOnly:true,curated:[],lodging:[{id:"sample-inn",name:"Sample woodland inn",address:"Illustrative lodging, not a live listing",miles:18},{id:"sample-cabin",name:"Sample riverside cabin",address:"Illustrative lodging, not a live listing",miles:32}]}:{})};
}
function setDiscovery(c){
 const l=liveOptions(c,true),catalog=researched?{lodging:l.lodging.map(x=>x.id),restaurant:l.restaurant.map(x=>x.id),activity:l.activity.map(x=>x.id),event:l.events.map(x=>x.id),experience:l.experiences.map(x=>x.id)}:{};
 flow.discovery={tripKey:c.trip?[c.trip.departureDate,c.trip.date,c.trip.returnDate].join("|"):"",likes,catalog};
}
function view(includeOptions=false){
 const c=calendarContext(),p=plans[viewer],other=1-viewer;
 const sharedPreferences=plans.map((p,i)=>({...copy(p),name:names[i],local:{...p.local,area:p.local.city||p.local.zip||"75501"},cuisines:p.local.cuisines??[]}));
 const shared=tripOptions(plans[0].dates,plans[0].tripOptions).filter(t=>tripOptions(plans[1].dates,plans[1].tripOptions).some(x=>sameTrip(t,x)));
 setDiscovery(c);
 const result={ok:true,pilotKind:"paraclete",name:names[viewer],partnerName:names[other],registeredZip:"75501",homeZip:"75501",stateVersion:revision,stage:0,survey:{title:"Sample adventure"},own:{consent:true},partnerSubmitted:true,partnerConsented:true,personalPlan:copy(p),personalPlanDraft:copy(drafts[viewer]),planBasicsReady:true,submittedPreferences:sharedPreferences,planning:{budget:c.budget,hours:c.hours,intakeReady:true,budgetConfirmed:true,dates:plans[0].dates.filter(d=>plans[1].dates.includes(d)),tripOptions:shared,tasks:[],styles:c.styles,notes:[]},planChoices:{own:copy(choices[viewer]),partner:copy(choices[other])},concierge:{context:c,sharedPreferences,adventureReady:true,ownAdventure:copy(p.adventure),googleReady:true,sharedTasks:[],parts:{},getaway:getawayView(flow,c,viewer),finalized:flow.finalized??null,confirmations:getawayConfirmations(flow,c),callsRemaining:60,dayPlanConsent:{own:consent[viewer],partner:consent[other]},researched:researched&&!!c.date,discoveryLikes:{own:copy(likes[viewer]),partner:copy(likes[other])},cuisines:votes[viewer],partnerVoted:!!votes[other],matches:votes.every(Array.isArray)?votes[0].filter(x=>votes[1].includes(x)):null,settings:p.local},expiresAt:"2027-12-31T00:00:00Z"};
 if(includeOptions&&researched&&c.date)result.conciergeLive=liveOptions(c,!!flow.getaway?.draft);
 if(selected)result.demoSelected=selected;
 return result;
}
export async function demoRequest(action,body={}){
 if(action==="status")return {ok:true,stateVersion:revision};
 if(action==="read")return view(true);
 if(appliesGetaway(action,flow)){
  const c=calendarContext();setDiscovery(c);applyGetawayAction(flow,c,viewer,{...body,action});
 }else if(action==="plan-date"){
  if(body.date!==null&&!normalizeTrip(body))throw Error("Choose valid departure, main adventure and return dates.");
  choices[viewer]={...tripPayload(body),tasks:{}};consent=[false,false];researched=false;selected=null;likes=[[],[]];flow={memory:[null,null],parts:{}};
 }else if(action==="plan-intake-draft"){
  drafts[viewer]=copy(body.draft);
 }else if(action==="plan-intake"){
  const p=body.plan;if(!p||!Number.isFinite(p.budget)||p.budget<=0)throw Error("Enter a sample whole-trip budget.");
  plans[viewer]=copy(p);drafts[viewer]=null;consent=[false,false];researched=false;selected=null;likes=[[],[]];flow={memory:[null,null],parts:{}};
 }else if(action==="concierge-settings"){
  plans[viewer].local=copy(body.settings);consent=[false,false];researched=false;selected=null;likes=[[],[]];flow={memory:[null,null],parts:{}};
 }else if(action==="concierge-day-alternative"){
  consent[viewer]=body.agree===true;researched=false;selected=null;
 }else if(action==="concierge-discovery-like"){
  likes[viewer]=likes[viewer].filter(x=>x.kind!==body.kind||x.id!==body.id);
  if(body.liked)likes[viewer].push({kind:body.kind,id:body.id});if(flow.getaway?.ready)flow.getaway.ready[viewer]=false;
 }else if(action==="concierge-cuisines"){
  if(!Array.isArray(body.values)||!body.values.length)throw Error("Choose a sample cuisine.");
  votes[viewer]=[...new Set(body.values)];
 }else if(action==="concierge-plan-options"){
  if(!flow.getaway?.draft||flow.finalized)throw Error("Open an unfinished sample plan first.");researched=true;
 }else if(action==="concierge-discover"){
  const c=calendarContext();if(!c.date||!c.overnightRequested)throw Error("Agree on the sample getaway dates first.");
  researched=true;
 }else if(action==="concierge-research"||action==="concierge-options"||action==="concierge-venues"){
  const c=calendarContext();if(!c.date||c.overnightRequested&&!c.dayPlanAgreed)throw Error("Both sample spouses must agree before exploring options.");
  researched=true;
 }else if(action==="concierge-curated"||action==="concierge-home"||action==="concierge-proposal"||action==="concierge-select"){
  // A sample curated proposal enters the same manual whole-adventure review, without bookings.
  const c=calendarContext(),options=liveOptions(c);
  if(!c.date||c.overnightRequested&&!c.dayPlanAgreed)throw Error("Agree on the sample date together first.");
  const ideas=action==="concierge-home"?[{kind:"restaurant",name:"Dinner at home",cost:60},{kind:"activity",name:"An evening together",cost:0}]:
   [{kind:"restaurant",name:options.restaurant.find(x=>x.id===(body.restaurant??body.id))?.name??"Sample bistro",cost:body.mealEstimate??66},{kind:"activity",name:options.activity.find(x=>x.id===(body.activity??body.id))?.name??"Sample activity",cost:body.activityEstimate??null}];
  for(const x of ideas)applyGetawayAction(flow,c,viewer,{action:"concierge-getaway-manual",...x});
  applyGetawayAction(flow,c,viewer,{action:"concierge-getaway-ready",ready:true});
  // Other spouse reviews the proposed plan after marking their exploration complete.

 }else throw Error("This action is not available in the sample preview.");
 revision++;return view(true);
}

