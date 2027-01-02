import {test} from "node:test";
import assert from "node:assert/strict";
import {makeAnchors,curateAdventures,planSlots} from "../api/paraclete-curation.mjs";
import {initial,localResearch,researchCost,applyAction,verifyPlan,dateChanged} from "../api/paraclete-planner.mjs";
const date=new Date(Date.now()+20*86400000).toISOString().slice(0,10);
const origin={latitude:33.4,longitude:-94},tx={latitude:33.41,longitude:-94.01},la={latitude:32.52,longitude:-93.74},ar={latitude:34.51,longitude:-93.05};
const ctx={date,start:"10:00",end:"22:00",minutes:720,remaining:400,childcareCost:40,miles:200,matchingInterests:["Live performances","Food experiences"],interests:["Live performances","Food experiences"],matchingMoods:["Romantic"]};
const dinner=(id,location,cuisine="italian",cost=52)=>({id,name:id,location,cuisines:[cuisine],cost,rating:4.5});
const venue=(id,location,primaryType,name)=>({id,displayName:{text:name},formattedAddress:"Synthetic fixture",location,businessStatus:"OPERATIONAL",primaryType,types:[primaryType],priceLevel:"PRICE_LEVEL_INEXPENSIVE",rating:4.7,regularOpeningHours:{periods:[{open:{day:0,hour:0}}]},websiteUri:"https://example.com/"});
test("curates at most three diverse, budget/time-feasible combinations with nearby meals",()=>{
 const restaurants=[dinner("local",tx),dinner("event meal",la),dinner("experience meal",ar),dinner("expensive",la,"steak",800)];
 const anchors=makeAnchors([{id:"garden",name:"Garden walk",location:tx,miles:1,rating:4.6}],
 [{id:"show",name:"Jazz concert",location:la,miles:65,time:"17:30",minimum:80}],
 [{id:"class",name:"Cooking class",location:ar,miles:95,minutes:90,fromPrice:25,rating:4.9},{id:"far",name:"Cooking",location:{latitude:37,longitude:-94},miles:250,minutes:600,fromPrice:20}],ctx);
 const result=curateAdventures(restaurants,anchors,ctx,origin,["italian"]);
 assert.equal(result.length,3);
 assert.deepEqual(new Set(result.map(x=>x.provider)),new Set(["google","ticketmaster","viator"]));
 const event=result.find(x=>x.provider==="ticketmaster");assert.equal(event.restaurant,"event meal");assert.equal(event.schedule.activityStart,"17:30");assert.ok(event.schedule.end<="22:00");assert.ok(result.every(x=>x.estimatedTotal<=440&&x.nearbyMiles<=12));
 assert.ok(result.find(x=>x.provider==="viator").approximateLocation);
 assert.equal(curateAdventures(restaurants,anchors,{...ctx,remaining:1},origin).length,0);
});
test("exact time anchors can place dinner after a matinee and reject impossible plans",()=>{
 const c={...ctx,start:"12:00",end:"18:00",minutes:360};
 assert.equal(planSlots(c,{start:c.start,travelMinutes:45,activityMinutes:90,fixedTime:"12:45",order:"meal-first"}),null);
 const p=planSlots(c,{start:c.start,travelMinutes:45,activityMinutes:90,fixedTime:"12:45",order:"activity-first"});
 assert.equal(p.activityStart,"12:45");assert.ok(p.mealStart>p.activityEnd);assert.ok(p.end<="18:00");
 assert.equal(planSlots(c,{start:c.start,travelMinutes:45,activityMinutes:600,fixedTime:"12:45",order:"activity-first"}),null);
});
test("regional lookup, shared selection, guard forged IDs, booking-pending verification and date invalidation",async()=>{
 const keys=["PARACLETE_VIATOR_ENABLED","GOOGLE_MAPS_API_KEY","TICKETMASTER_API_KEY","VIATOR_API_KEY","VERCEL_ENV"],old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));try{
  for(const k of keys)delete process.env[k];process.env.GOOGLE_MAPS_API_KEY="mock";process.env.TICKETMASTER_API_KEY="mock";process.env.VIATOR_API_KEY="mock";process.env.PARACLETE_VIATOR_ENABLED="1";
  const local={miles:200,start:"10:00",end:"22:00",childcareCost:40,zip:"",details:""},prefs={scope:"An entire day",moods:["Romantic"],interests:["Live performances","Food experiences"],notes:""};
  const r={survey:{title:"Adventure"},responses:[{consent:true,local},{consent:true,local}],planning:{styles:["A relaxed evening"],budget:440,hours:12,childcare:["Arranged","Arranged"],tasks:[]},plan_choices:[{date},{date}],paraclete:{intake:[{adventure:prefs},{adventure:prefs}]}};
  const places={local:venue("local",tx,"italian_restaurant","Local dinner"),eventmeal:venue("eventmeal",la,"italian_restaurant","Regional dinner"),classmeal:venue("classmeal",ar,"italian_restaurant","Cooking city dinner"),garden:venue("garden",tx,"park","Garden walk")};
  let calls=0;
  const event={id:"show",name:"Jazz concert",url:"https://www.ticketmaster.com/show",dates:{start:{localDate:date,localTime:"17:30:00"},status:{code:"onsale"}},priceRanges:[{currency:"USD",min:40}],_embedded:{venues:[{name:"Theatre",location:{latitude:String(la.latitude),longitude:String(la.longitude)},city:{name:"Shreveport"},state:{stateCode:"LA"}}]}};
  const viator={productCode:"class",title:"Cooking class",productUrl:"https://www.viator.com/tours/Test/d1-123?pid=P123&medium=api",pricing:{currency:"USD",summary:{fromPrice:25}},duration:{fixedDurationInMinutes:90}};
  const fetcher=async(url,opt)=>{
   calls++;
   if(url.includes("geocode"))return Response.json({status:"OK",results:[{geometry:{location:{lat:origin.latitude,lng:origin.longitude}}}]});
   if(url.includes("ticketmaster"))return Response.json({_embedded:{events:[event]}});
   if(url.endsWith("/destinations"))return Response.json({destinations:[{destinationId:1,name:"USA",type:"COUNTRY"},{destinationId:2,name:"Arkansas",type:"REGION",parentDestinationId:1},{destinationId:3,name:"Hot Springs",type:"CITY",parentDestinationId:2,center:ar}]});
   if(url.endsWith("/products/search"))return Response.json({products:[viator]});
   if(url.endsWith(":searchText")){
    const b=JSON.parse(opt.body);if(!b.includedType)return Response.json({places:[places.garden]});
    return Response.json({places:[b.textQuery.includes("Shreveport")?places.eventmeal:b.textQuery.includes("Hot Springs")?places.classmeal:places.local]});
   }
   return Response.json(places[url.split("/").at(-1)]);
  };
  const s=initial(r),max=researchCost(s,"concierge-research"),result=await localResearch(r,s,"75501","concierge-research",fetcher);assert.ok(calls<=max);
  assert.equal(result.live.curated.length,3);
  r.paraclete=result.state;assert.ok(!JSON.stringify(r.paraclete).includes("Jazz concert"));assert.ok(!JSON.stringify(r.paraclete).includes("https://"));
  for(const provider of ["ticketmaster","viator"]){
   const p=result.live.curated.find(x=>x.provider===provider);
   assert.throws(()=>applyAction(r,0,{action:"concierge-curated",...p,activity:"forged"},"75501"));
   r.paraclete=applyAction(r,0,{action:"concierge-curated",...p},"75501");
   const a=r.paraclete.parts.activity;
   assert.equal(a.provider,provider);assert.equal(a.needsCost,true);
   await assert.rejects(verifyPlan(r,r.paraclete,"75501",fetcher),/Confirm the activity cost/);
   r.paraclete=applyAction(r,1,{action:"concierge-edit",part:"activity",version:a.version,cost:p.activityEstimate+10,activityStart:p.activityStart,activityMinutes:p.activityMinutes},"75501");
   const before=calls,verified=await verifyPlan(r,r.paraclete,"75501",fetcher);
   assert.ok(calls-before<=researchCost(r.paraclete,"concierge-verify"));assert.equal(verified.state.verified.providerBookingPending,true);assert.equal(verified.live.activity[0].id,p.activity);
   for(const part of ["restaurant","activity","logistics","romance"])for(const i of [0,1])r.paraclete=applyAction(r,i,{action:"concierge-vote",part,version:r.paraclete.parts[part].version,vote:"approved"},"75501");
   r.paraclete=applyAction(r,0,{action:"concierge-finalize"},"75501");assert.equal(r.paraclete.finalized.date,date);
  }
  assert.equal(dateChanged(r).parts.activity,undefined);
 }finally{for(const k of keys)if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k]}
});

test("recommendations identify real shared interests and expose the fuel-only estimate",()=>{
 const c={...ctx,matchingInterests:["Outdoor adventures"],interests:["Outdoor adventures","Arts & culture"]},d=dinner("meal",tx);
 const a=makeAnchors([{id:"outdoor",name:"Example Nature Park",category:"park",location:tx,miles:1,rating:4.5}],[],[],c);
 const [p]=curateAdventures([d],a,c,origin,["italian"]);
 assert.deepEqual(p.match.shared,["Outdoor adventures"]);
 assert.equal(p.match.sharedCuisine,true);
 assert.equal(p.transportation,Math.round(p.travelBasis.estimatedMiles*3/25*100)/100);
 assert.ok(p.transportation<10,"No fixed $10 travel charge");
});
