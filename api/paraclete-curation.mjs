// Shared itinerary curation. All distances are straight-line planning inputs, not routing.
// Provider booking inventory is never assumed; cost/time are provisional until reviewed.
const rad=x=>x*Math.PI/180;
export function milesBetween(a,b){
 const dlat=rad(b.latitude-a.latitude),dlng=rad(b.longitude-a.longitude);
 return 3958.8*2*Math.asin(Math.sqrt(Math.min(1,Math.sin(dlat/2)**2+Math.cos(rad(a.latitude))*Math.cos(rad(b.latitude))*Math.sin(dlng/2)**2)));
}
const valid=p=>Number.isFinite(p?.latitude)&&Math.abs(p.latitude)<=90&&Number.isFinite(p?.longitude)&&Math.abs(p.longitude)<=180;
const mins=t=>Number(t.slice(0,2))*60+Number(t.slice(3)),clock=n=>String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
const ceil5=n=>Math.ceil(n/5)*5;
const keywords={"Food experiences":/food|cook|tast|culinary|wine|chocolate/i,"Outdoor adventures":/hike|hiking|kayak|bike|outdoor|garden|boat|sail|nature|horse|trail|park/i,"Arts & culture":/museum|art|history|historic|architecture|gallery/i,"Live performances":/show|music|theat|comedy|concert|performance|cabaret/i,"Relaxation & wellness":/spa|wellness|relax|massage/i,"Learning something new":/class|workshop|lesson|learn/i,"Games & entertainment":/escape room|game|entertainment|attraction|bowling/i,"Hidden gems":/hidden|local|secret|historic|unique/i};
const moodWords={"Romantic":/garden|wine|sunset|spa|cruise|dinner/i,"Playful":/game|comedy|bowling|escape|arcade/i,"Adventurous":/kayak|hike|trail|climb|outdoor|boat/i,"Elegant":/theatre|theater|symphony|art|jazz|wine/i,"Relaxing":/spa|garden|boat|walk/i,"Something new":/class|lesson|tour|workshop/i,"Celebratory":/show|concert|wine|tast/i};
function preferenceMatch(a,c){
 const text=[a.name,a.category].filter(Boolean).join(" ");
 const shared=(c.matchingInterests??[]).filter(i=>keywords[i]?.test(text));
 const individual=(c.interests??[]).filter(i=>!shared.includes(i)&&keywords[i]?.test(text));
 const moods=(c.matchingMoods??[]).filter(i=>moodWords[i]?.test(text));
 return {shared,individual,moods};
}
function score(a,c){
 const match=preferenceMatch(a,c);
 return match.shared.length*11+match.individual.length*3+match.moods.length*2+(a.rating??3);
}
export function makeAnchors(activity,events,experiences,c){
 return [
  ...activity.map(a=>({...a,provider:"google",minutes:c.minutes>=180?75:30,minimum:null})),
  ...events.map(a=>({...a,provider:"ticketmaster",minutes:120})),
  ...experiences.map(a=>({...a,provider:"viator",minutes:a.minutes??90,minimum:Math.ceil(a.fromPrice*200)/100,approximateLocation:true}))
 ].filter(a=>valid(a.location)).sort((a,b)=>score(b,c)-score(a,c)||a.miles-b.miles||a.id.localeCompare(b.id));
}
export function allowances(origin,a,d){
 const outgoing=milesBetween(origin,d.location),returning=milesBetween(origin,a.location),local=milesBetween(d.location,a.location);
 // Conservative heuristics, not road distances or travel times. Include parking/arrival buffer.
 const travelMinutes=ceil5(Math.max(10,(outgoing+returning)*60/45+Math.max(15,local*60/25)+10));
 // Fuel-only illustration based on area-center straight-line miles, not a driving quote.
 const estimatedMiles=Math.round((outgoing+returning+local)*10)/10, fuelPrice=3,mpg=25;
 const transportation=Math.round(estimatedMiles*fuelPrice/mpg*100)/100;
 return {travelMinutes,transportation,travelBasis:{estimatedMiles,fuelPrice,mpg},nearbyMiles:Math.round(local*10)/10,originMiles:Math.round(Math.max(outgoing,returning))};
}
export function planSlots(c,{start,travelMinutes,activityMinutes,fixedTime,order="meal-first"}){
 if(!Number.isInteger(activityMinutes)||activityMinutes<15||activityMinutes>720||!Number.isInteger(travelMinutes)||travelMinutes<0||travelMinutes>720)return null;
 const from=mins(start),until=Math.min(mins(c.end),mins(c.start)+c.minutes),meal=c.minutes>=180?75:45;
 const transfer=Math.min(15,Math.floor(travelMinutes/3)),out=Math.floor((travelMinutes-transfer)/2),back=travelMinutes-transfer-out;
 let mealStart,activityStart,end;
 if(order==="activity-first"){
  activityStart=fixedTime?mins(fixedTime):from+out;
  if(activityStart<from+out)return null;
  mealStart=activityStart+activityMinutes+transfer;end=mealStart+meal+back;
 }else {
  mealStart=from+out;activityStart=fixedTime?mins(fixedTime):mealStart+meal+transfer;
  if(activityStart<mealStart+meal+transfer)return null;
  // Fit the meal closer to a published event time rather than leaving a long wait.
  if(fixedTime)mealStart=activityStart-transfer-meal;
  end=activityStart+activityMinutes+back;
 }
 if(end>until||end>1439||mealStart<from||activityStart<from)return null;
 return {mealStart:clock(mealStart),mealEnd:clock(mealStart+meal),activityStart:clock(activityStart),activityEnd:clock(activityStart+activityMinutes),end:clock(end),mealMinutes:meal,activityMinutes};
}
export function curateAdventures(restaurants,anchors,c,origin,matchingCuisines=[],openAt=()=>true){
 const candidates=[];
 for(const a of anchors){
  const matches=restaurants.filter(d=>valid(d.location)&&milesBetween(d.location,a.location)<=12);
  for(const d of matches){
   const travel=allowances(origin,a,d),minimum=a.minimum??0;
   if(d.cost+minimum+travel.transportation>c.remaining)continue;
   const orders=a.time?["meal-first","activity-first"]:["meal-first","activity-first"];
   let schedule=null,order;
   for(const o of orders){
    const slots=planSlots(c,{start:c.start,travelMinutes:travel.travelMinutes,activityMinutes:a.minutes,fixedTime:a.time,order:o});
    if(slots&&openAt(d,slots.mealStart,slots.mealEnd)&&openAt(a,slots.activityStart,slots.activityEnd)){schedule=slots;order=o;break}
   }
   if(!schedule)continue;
   const cuisine=d.cuisines.find(k=>matchingCuisines.includes(k))??d.cuisines[0];
   candidates.push({provider:a.provider,activity:a.id,restaurant:d.id,cuisine,mealEstimate:d.cost,activityEstimate:a.minimum??null,activityMinutes:a.minutes,activityStart:schedule.activityStart,order,schedule,...travel,estimatedTotal:d.cost+minimum+travel.transportation+c.childcareCost,
    approximateLocation:!!a.approximateLocation,match:{...preferenceMatch(a,c),sharedCuisine:matchingCuisines.includes(cuisine)},score:score(a,c)+Number(matchingCuisines.includes(cuisine))*4+(d.rating??3)-travel.nearbyMiles*.15});
  }
 }
 candidates.sort((a,b)=>b.score-a.score||a.estimatedTotal-b.estimatedTotal||a.activity.localeCompare(b.activity));
 const picked=[],seen=new Set();
 // Offer meaningful variety instead of three nearly identical venues.
 for(const p of candidates){if(picked.some(x=>x.provider===p.provider))continue;const key=p.provider+":"+p.activity;if(!seen.has(key)){seen.add(key);picked.push(p)}if(picked.length===3)break}
 for(const p of candidates){if(picked.length===3)break;const key=p.provider+":"+p.activity;if(!seen.has(key)){seen.add(key);picked.push(p)}}
 return picked.map(({score,...p})=>p);
}
