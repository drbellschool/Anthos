import {test} from "node:test";
import assert from "node:assert/strict";
import {initial,context,applyAction,viewConcierge,validateLocal,localResearch,verifyPlan,reserve,reset,dateChanged,researchCost,discoveryCuisineResearch,validateAdventure,planningDeadline,pairExperiences,searchEvents} from "../api/paraclete-planner.mjs";
const date=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
const local=(overrides={})=>({miles:15,diet:["None"],accessible:false,start:"17:00",end:"21:00",childcareCost:20,zip:"",details:"",...overrides});
const row=()=>({id:"test",names:["A","B"],petal_slug:"money-stewardship",survey:{title:"Money & Stewardship",questions:[{id:"q",reflection:"What can we save for together?"}]},responses:[{consent:true,local:local(),answers:{q:{own:0}}},{consent:true,local:local({miles:10,start:"18:00",childcareCost:25}),answers:{q:{own:1}}}],planning:{styles:["A relaxed evening"],budget:150,hours:4,childcare:["Needs coordination","Arranged"],tasks:[{title:"Repair our lawn mower"}]},plan_choices:[{date,tasks:{0:"done"}},{date,tasks:{0:"done"}}],stage:3,paraclete:{}});
const zip="75501",act=(r,i,b)=>{r.paraclete=applyAction(r,i,b,zip);return r.paraclete};
const vote=(r,i,part,vote="approved",extra={})=>act(r,i,{action:"concierge-vote",part,version:r.paraclete.parts[part].version,vote,...extra});
test("Discovery reuse, stricter shared constraints and missing inputs",()=>{const r=row(),s=initial(r),c=context(r,s,zip);assert.equal(c.miles,10);assert.equal(c.start,"18:00");assert.equal(c.remaining,125);assert.equal(c.minutes,180);assert.deepEqual(viewConcierge(r,0,zip).sharedTasks,["Repair our lawn mower"]);assert.equal(validateLocal(local({diet:["None","Vegan"],accessible:true})).diet,undefined);assert.equal(validateLocal(local({accessible:true})).accessible,undefined);assert.throws(()=>validateLocal(local({start:"21:00",end:"17:00"})));r.responses[1].local=null;assert.deepEqual(context(r,s,zip).missing,[false,true]);r.responses[1].consent=false;assert.equal(viewConcierge(r,0,zip),null)});
test("cuisine secrecy and independent matches",()=>{const r=row();act(r,0,{action:"concierge-cuisines",values:["italian","mexican"]});const other=viewConcierge(r,1,zip);assert.equal(other.cuisines,null);assert.equal(other.partnerCuisines,null);assert.equal(other.matches,null);act(r,1,{action:"concierge-cuisines",values:["mexican","chinese"]});assert.deepEqual(viewConcierge(r,0,zip).matches,["mexican"]);assert.throws(()=>act(r,0,{action:"concierge-cuisines",values:["not real"]}))});
test("at-home itinerary and per-part revision/approval gates",async()=>{const r=row();for(let i=0;i<2;i++)act(r,i,{action:"concierge-cuisines",values:["mexican"]});act(r,0,{action:"concierge-home"});assert.throws(()=>act(r,0,{action:"concierge-finalize"}));const p=r.paraclete.parts.logistics;act(r,0,{action:"concierge-edit",part:"logistics",version:p.version,start:"18:00",transport:0,childcareConfirmed:true,notes:"Sitter confirmed"});let result=await verifyPlan(r,r.paraclete,zip,()=>{throw Error("Home must never call Google")});r.paraclete=result.state;assert.equal(result.live.itinerary.cost,106);for(const part of ["restaurant","activity","logistics","romance"])for(let i=0;i<2;i++)vote(r,i,part);
 const oldVersion=r.paraclete.parts.restaurant.version;act(r,1,{action:"concierge-edit",part:"restaurant",version:oldVersion,cost:50});assert.equal(r.paraclete.parts.romance.approvals[0],"approved");assert.equal(r.paraclete.parts.activity.approvals[1],"approved");assert.equal(r.paraclete.parts.restaurant.approvals[0],null);assert.equal(r.paraclete.verified,undefined);assert.throws(()=>act(r,0,{action:"concierge-vote",part:"restaurant",version:oldVersion,vote:"approved"}));
 for(let i=0;i<2;i++){vote(r,i,"restaurant");vote(r,i,"logistics")}r.paraclete=(await verifyPlan(r,r.paraclete,zip)).state;for(let i=0;i<2;i++)vote(r,i,"logistics");act(r,0,{action:"concierge-finalize"});assert.ok(r.paraclete.finalized);assert.throws(()=>act(r,0,{action:"concierge-memory",reflection:"Early"}));assert.equal(dateChanged(r).verified,undefined);assert.deepEqual(reset(r).usage,r.paraclete.usage)
});
const place=(id,primaryType,ext={})=>({id,displayName:{text:"Example "+id},formattedAddress:"Synthetic address",location:{latitude:33.4,longitude:-94.0},types:[primaryType],primaryType,businessStatus:"OPERATIONAL",priceLevel:"PRICE_LEVEL_INEXPENSIVE",rating:4.5,userRatingCount:20,regularOpeningHours:{periods:[{open:{day:0,hour:0}}]},googleMapsUri:"https://maps.google.com/",websiteUri:"https://example.com/",accessibilityOptions:{wheelchairAccessibleEntrance:true},servesVegetarianFood:true,...ext});
test("Google adapter: real API contract, ZIP radius/price/operational filtering and IDs-only storage; no routing API",async()=>{
 const old=process.env.GOOGLE_MAPS_API_KEY;process.env.GOOGLE_MAPS_API_KEY="mock-only";try{
 const r=row();let s=initial(r);const dinner=place("dinner","mexican_restaurant"),activity=place("activity","museum");
 let calls=0;
 const google=async(url,opt)=>{calls++;assert.ok(!url.includes("A%20B"));assert.ok(!url.includes("routes.googleapis.com"),"Local discovery must not call Routes");if(url.includes("geocode"))return Response.json({status:"OK",results:[{geometry:{location:{lat:33.4,lng:-94.0}}}]});
 assert.equal(opt.headers["X-Goog-Api-Key"],"mock-only");assert.ok(opt.headers["X-Goog-FieldMask"]);
 if(url.includes(":searchText")){const b=JSON.parse(opt.body);assert.ok(b.locationRestriction.rectangle);return Response.json({places:b.includedType?[dinner,place("closed","mexican_restaurant",{businessStatus:"CLOSED_PERMANENTLY"}),place("far","pizza_restaurant",{location:{latitude:40,longitude:-94}}),place("expensive","italian_restaurant",{priceLevel:"PRICE_LEVEL_VERY_EXPENSIVE"})]:[activity]})}
 return Response.json(url.endsWith("/dinner")?dinner:activity);
 };
 reserve(s,3,10000);assert.throws(()=>reserve(s,1,11000));assert.equal(researchCost(s,"concierge-research"),3);
 const result=await localResearch(r,s,zip,"concierge-research",google);r.paraclete=result.state;assert.equal(calls,3);assert.deepEqual(r.paraclete.catalog,{restaurant:["dinner"],activity:["activity"]});assert.equal(JSON.stringify(r.paraclete).includes("Synthetic address"),false);assert.deepEqual(result.live.availableCuisines,["mexican"]);
 for(let i=0;i<2;i++)act(r,i,{action:"concierge-cuisines",values:["mexican"]});
 act(r,0,{action:"concierge-select",part:"restaurant",id:"dinner",cuisine:"mexican",cost:39});act(r,1,{action:"concierge-select",part:"activity",id:"activity",cost:10});act(r,0,{action:"concierge-edit",part:"logistics",version:r.paraclete.parts.logistics.version,start:"18:00",transport:10,travelMinutes:30,childcareConfirmed:true,notes:""});
 const verified=await verifyPlan(r,r.paraclete,zip,google);assert.equal(verified.live.itinerary.legs,undefined);assert.equal(verified.live.itinerary.travelMinutes,30);assert.equal(verified.live.itinerary.cost,84);assert.equal(verified.live.itinerary.mealStart,"18:10");assert.equal(verified.state.verified.mode,"local");assert.equal(JSON.stringify(verified.state).includes("distanceMeters"),false);assert.equal(calls,6);assert.equal(researchCost(s,"concierge-verify"),3);
 const tooFar=async(url,opt)=>url.endsWith("/dinner")?Response.json({...dinner,location:{latitude:40,longitude:-94}}):google(url,opt);
 await assert.rejects(verifyPlan(r,r.paraclete,zip,tooFar),/selected venues cannot be verified/);
 r.paraclete.usage.calls=60;assert.throws(()=>reserve(r.paraclete,1),/limit/);
 }finally{if(old===undefined)delete process.env.GOOGLE_MAPS_API_KEY;else process.env.GOOGLE_MAPS_API_KEY=old}
});
test("legacy dietary inputs are ignored and venue IDs cannot be forged",()=>{const r=row();r.responses[0].local=local({diet:["Food allergies"]});for(let i=0;i<2;i++)act(r,i,{action:"concierge-cuisines",values:["mexican"]});r.paraclete.catalog.restaurant=["dinner"];assert.throws(()=>act(r,0,{action:"concierge-select",part:"restaurant",id:"forged",cuisine:"mexican",cost:20}));act(r,0,{action:"concierge-select",part:"restaurant",id:"dinner",cuisine:"mexican",cost:20});vote(r,0,"restaurant");assert.equal(r.paraclete.parts.restaurant.approvals[0],"approved")});

test("mobile renderer exercises the at-home configuration without a separate page",async()=>{
 const {renderConcierge}=await import("../discovery-pilot/paraclete.mjs");
 const own=row();for(let i=0;i<2;i++)act(own,i,{action:"concierge-cuisines",values:["mexican"]});act(own,0,{action:"concierge-home"});
 const app={children:[]},nodes=[],append=(p,tag,t,cls)=>{const n={tag,textContent:t??"",className:cls??"",children:[],replaceChildren(){this.children=[]},value:"",classList:{toggle(){}},setAttribute(){}};p.children.push(n);nodes.push(n);return n},button=(p,t,fn)=>{const b=append(p,"button",t);b.onclick=fn;return b},mutations=[];
 renderConcierge({name:"A",partnerName:"B",stage:3,concierge:viewConcierge(own,0,zip)},{app,add:append,button,card:()=>append(app,"section"),pill:append,mutate:(a,b)=>mutations.push({a,b}),textField:(p,label,value)=>Object.assign(append(p,"input",label),{value}),setAlert:()=>{},formatDate:d=>d,first:n=>n,rerender:()=>{}});
 assert.ok(nodes.some(n=>n.textContent==="Your date, thoughtfully planned"));
 assert.ok(nodes.some(n=>n.textContent==="Verify schedule & budget"));
 nodes.find(n=>n.textContent==="Verify schedule & budget").onclick();
 assert.equal(mutations.at(-1).a,"concierge-verify");
});

test("shared city search, explicit area agreement and verified radius without GPS",async()=>{
 const old=process.env.GOOGLE_MAPS_API_KEY;process.env.GOOGLE_MAPS_API_KEY="mock-only";try{
 const r=row(),s=initial(r);assert.equal(context(r,s,zip).area,zip);
 r.responses[0].local=validateLocal(local({city:"Texarkana, ar"}));
 assert.equal(context(r,s,zip).area,null);assert.equal(context(r,s,zip).areaConflict,true);
 r.responses[1].local=validateLocal(local({city:"texarkana, AR",miles:10}));
 assert.equal(context(r,s,zip).area,"Texarkana, AR");assert.equal(context(r,s,zip).zip,null);
 assert.throws(()=>validateLocal(local({city:"123 Main St, AR"})));assert.throws(()=>validateLocal(local({city:"Texarkana, ZZ"})));assert.throws(()=>validateLocal(local({city:"Texarkana, AR",zip:"71854"})));
 const locations=[place("near","mexican_restaurant"),place("outside","pizza_restaurant",{location:{latitude:33.58,longitude:-94.0}}),place("closer","italian_restaurant",{location:{latitude:33.401,longitude:-94.0}})];
 const fetcher=async(url,opt)=>{
  assert.ok(!url.includes("routes.googleapis.com"));
  if(url.includes("geocode")){const u=new URL(url);assert.equal(u.searchParams.get("address"),"Texarkana, AR");assert.equal(u.searchParams.get("components"),"country:US");return Response.json({status:"OK",results:[{geometry:{location:{lat:33.4,lng:-94}},address_components:[{long_name:"Texarkana",types:["locality"]},{short_name:"AR",types:["administrative_area_level_1"]},{short_name:"US",types:["country"]}]}]})}
  const b=JSON.parse(opt.body);assert.ok(b.textQuery.includes("Texarkana, AR"));return Response.json({places:b.includedType?locations:[]})
 };
 const result=await localResearch(r,s,zip,"concierge-research",fetcher);assert.equal(result.live.areaLabel,"Texarkana, AR");assert.deepEqual(result.live.restaurant.map(x=>x.id),["near","closer"]);
 assert.equal(JSON.stringify(result.state).includes("Texarkana"),false);
 }finally{if(old===undefined)delete process.env.GOOGLE_MAPS_API_KEY;else process.env.GOOGLE_MAPS_API_KEY=old}
});

test("private Week 1 local cuisine preview uses personal limits without a date",async()=>{
 const old=process.env.GOOGLE_MAPS_API_KEY;process.env.GOOGLE_MAPS_API_KEY="mock-only";try{
  const draft={local:local({zip:"75501",miles:10,diet:["Vegetarian"],cuisines:["italian"]}),budget:150,childcare:"Arranged",dates:[]};let calls=0;
  const result=await discoveryCuisineResearch(draft,null,async(url,opt)=>{calls++;if(url.includes("geocode"))return Response.json({status:"OK",results:[{geometry:{location:{lat:33.4,lng:-94}}}]});
   const body=JSON.parse(opt.body);assert.equal(body.includedType,"restaurant");assert.equal(body.pageSize,20);
   return Response.json({places:[place("italian","italian_restaurant",{regularOpeningHours:{periods:[]}}),place("mexican","mexican_restaurant"),place("no-veg","steak_house",{servesVegetarianFood:false}),place("far","pizza_restaurant",{location:{latitude:40,longitude:-94}})]});
  });
  assert.equal(calls,2);assert.deepEqual(result.availableCuisines,["italian","mexican","steak"]);assert.equal(result.restaurant[0].open,null);assert.deepEqual(validateLocal(draft.local).cuisines,["italian"]);
  assert.throws(()=>validateLocal(local({cuisines:["invalid"]})));assert.equal(result.attribution,"Google Maps");
 }finally{if(old===undefined)delete process.env.GOOGLE_MAPS_API_KEY;else process.env.GOOGLE_MAPS_API_KEY=old}
});


test("Adventure preferences stay private until both submit, use a two-week deadline and support wide distance",()=>{
 const r=row(),a=validateAdventure({scope:"A weekend getaway",moods:["Romantic","Playful"],interests:["Food experiences","Live performances"],notes:"Cabin"}),b=validateAdventure({scope:"An entire day",moods:["Romantic"],interests:["Outdoor adventures","Live performances"],notes:"A show"});
 r.paraclete={intake:[{adventure:a},null]};assert.equal(viewConcierge(r,1,zip).ownAdventure,null);assert.equal(viewConcierge(r,1,zip).context.interests,undefined);
 r.paraclete.intake[1]={adventure:b};let c=context(r,initial(r),zip);assert.deepEqual(c.matchingInterests,["Live performances"]);assert.deepEqual(c.matchingMoods,["Romantic"]);assert.equal(planningDeadline("2027-01-09"),"2026-12-26");assert.equal(c.deadline,planningDeadline(date));
 assert.equal(validateLocal(local({miles:350})).miles,350);assert.throws(()=>validateAdventure({...a,moods:["made up"]}));
});
test("early finalization before Deep Dives; confirmations are shared and invalidate with a revised date",async()=>{
 const r=row();r.stage=1;act(r,0,{action:"concierge-home"});assert.equal(r.paraclete.cuisines[0],null);r.paraclete=(await verifyPlan(r,r.paraclete,zip)).state;
 for(const k of ["restaurant","activity","logistics","romance"])for(let i=0;i<2;i++)vote(r,i,k);
 act(r,1,{action:"concierge-finalize"});assert.ok(r.paraclete.finalized);assert.equal(r.paraclete.finalized.deadline,planningDeadline(date));
 let v=viewConcierge(r,0,zip);assert.deepEqual(v.confirmations.map(x=>x.key),["childcare","budget"]);const item=v.confirmations[0];act(r,0,{action:"concierge-confirm",key:item.key,version:item.version,date,done:true});assert.equal(viewConcierge(r,1,zip).confirmations[0].done,true);
 assert.throws(()=>act(r,1,{action:"concierge-confirm",key:item.key,version:item.version+1,date,done:true}));r.paraclete=dateChanged(r);assert.deepEqual(viewConcierge(r,0,zip).confirmations,[]);
});
test("anchor-led shortlist pairs nearby restaurants, excludes distant pair, supports selection without cuisines",()=>{
 const r=row(),mk=(id,lat)=>({id,cost:30,location:{latitude:lat,longitude:-94}}),d=mk("d",33.4),a=mk("a",33.41),far=mk("far",35);const c=context(r,initial(r),zip),pair=pairExperiences([d],[a,far],c);assert.equal(pair.length,1);assert.equal(pair[0].activity,"a");r.paraclete={catalog:{restaurant:["d"],activity:["a","far"]},pairings:[{restaurant:"d",activity:"a"}]};
 assert.throws(()=>act(r,0,{action:"concierge-proposal",restaurant:"d",activity:"far",mealEstimate:30,cuisine:"italian"}));act(r,0,{action:"concierge-proposal",restaurant:"d",activity:"a",mealEstimate:30,cuisine:"italian"});assert.equal(r.paraclete.parts.activity.needsCost,true);assert.equal(r.paraclete.parts.restaurant.id,"d");
});
test("Ticketmaster event adapter filters date, status, radius and minimum ticket cost; missing key skips requests",async()=>{
 const prev=process.env.TICKETMASTER_API_KEY;try{delete process.env.TICKETMASTER_API_KEY;const c=context(row(),initial(row()),zip),origin={latitude:33.4,longitude:-94};assert.deepEqual(await searchEvents(c,origin,()=>{throw Error()}),{events:[]});process.env.TICKETMASTER_API_KEY="mock";
 const e={id:"event",name:"Synthetic performance",url:"https://ticketmaster.com/event/123",dates:{start:{localDate:date,localTime:"19:00:00"},status:{code:"onsale"}},priceRanges:[{currency:"USD",min:20}],_embedded:{venues:[{name:"Theatre",location:{latitude:"33.4",longitude:"-94"},city:{name:"Texarkana"},state:{stateCode:"TX"}}]}};
 const v=await searchEvents(c,origin,async(url)=>{const u=new URL(url);assert.equal(u.searchParams.get("apikey"),"mock");assert.equal(u.searchParams.get("radius"),"10");assert.ok(u.searchParams.get("geoPoint"));assert.equal(u.searchParams.has("name"),false);return Response.json({_embedded:{events:[e,{...e,id:"expensive",priceRanges:[{currency:"USD",min:1000}]},{...e,id:"cancelled",dates:{...e.dates,status:{code:"cancelled"}}}]}})});assert.equal(v.events.length,1);assert.equal(v.events[0].minimum,40);
 }finally{if(prev===undefined)delete process.env.TICKETMASTER_API_KEY;else process.env.TICKETMASTER_API_KEY=prev}
});

test("premium invitation preserves date proposal, acceptance, clearing and privacy gates",async()=>{
 const {premiumPlans}=await import("../paraclete-pilot/experience.mjs");
 const v={name:"Alex Example",partnerName:"Jamie Example",own:{consent:true},personalPlan:{adventure:{}},planBasicsReady:true,planning:{intakeReady:true,budget:150,hours:24,dates:["2027-01-09"],notes:[]},planChoices:{own:{date:null},partner:{date:"2027-01-09"}},concierge:{context:{miles:25,start:"10:00",end:"17:00"}}};
 let nodes=[],calls=[],concierge=0,app={children:[]};
 const add=(p,tag,t,cls)=>{const n={tag,textContent:t??"",className:cls??"",children:[],replaceChildren(){this.children=[]},setAttribute(){}};nodes.push(n);p.children.push(n);return n};
 const button=(p,t,fn)=>Object.assign(add(p,"button",t),{onclick:fn});
 const draw=()=>{nodes=[];app.children=[];premiumPlans(v,{app,add,button,first:n=>n.split(" ")[0],formatDate:d=>d,textField:()=>({value:"2027-01-16"}),setAlert(){},mutate:(action,body)=>calls.push({action,body}),openIntake(){},renderConcierge:()=>concierge++})};
 const btn=t=>nodes.find(n=>n.tag==="button"&&n.textContent===t);
 draw();assert.ok(btn("That works for me"));assert.equal(concierge,0);btn("That works for me").onclick();assert.deepEqual(calls.pop(),{action:"plan-date",body:{date:"2027-01-09"}});
 nodes.filter(n=>n.tag==="button"&&n.textContent==="Propose this date").at(-1).onclick();assert.deepEqual(calls.pop(),{action:"plan-date",body:{date:"2027-01-16"}});
 v.planChoices.own.date="2027-01-09";draw();assert.equal(concierge,1);assert.equal(btn("That works for me"),undefined);assert.equal(btn("Clear my choice"),undefined);btn("Dates & budget").onclick();draw();btn("Clear my choice").onclick();assert.deepEqual(calls.pop(),{action:"plan-date",body:{date:null}});
 v.planning=null;v.planChoices=null;v.concierge=null;v.own=null;draw();assert.equal(concierge,1);assert.ok(btn("Let's begin"));assert.ok(!btn("That works for me"));
});
test("premium mobile browser: invitation, date approval and narrow-screen preferences",{skip:process.env.GITHUB_ACTIONS!=="true",timeout:60000},async()=>{
 const {execFile}=await import("node:child_process");const {promisify}=await import("node:util");const result=await promisify(execFile)(process.execPath,["scripts/verify-paraclete-premium-browser.mjs"],{timeout:55000});assert.match(result.stdout,/PARACLETE_PREMIUM_PASS/);
});

test("mutual sharing reveals individual planning limits and overnight requests never silently become day trips",async()=>{
 const r=row(),adventure={scope:"An overnight escape",moods:["Relaxing"],interests:["Outdoor adventures"],notes:""};
 r.paraclete={intake:[{budget:400,duration:48,adventure,notes:"Overnight please"},{budget:180,duration:24,adventure}],settings:[local({miles:40,start:"11:00",end:"21:00"}),local({miles:100,start:"09:00",end:"18:00"})]};
 const v=viewConcierge(r,0,zip);assert.equal(v.context.overnightRequested,true);
 assert.deepEqual(v.sharedPreferences.map(x=>[x.budget,x.duration,x.local.miles]),[[400,48,40],[180,24,100]]);
 assert.equal(v.sharedPreferences[0].notes,"Overnight please");
 r.responses[1].consent=false;assert.equal(viewConcierge(r,0,zip),null);r.responses[1].consent=true;
 const blocked=()=>assert.rejects(localResearch(r,initial(r),zip,"concierge-research",()=>{throw Error("must not call provider")}),/overnight getaway/);
 await blocked();assert.throws(()=>act(r,0,{action:"concierge-home"}),/overnight getaway/);
 act(r,0,{action:"concierge-day-alternative",agree:true});await blocked();
 act(r,1,{action:"concierge-day-alternative",agree:true});assert.equal(context(r,initial(r),zip).dayPlanAgreed,true);
 act(r,0,{action:"concierge-home"});assert.ok(r.paraclete.parts.activity);
 act(r,1,{action:"concierge-day-alternative",agree:false});await blocked();assert.deepEqual(r.paraclete.parts,{});
 assert.equal(dateChanged(r).dayPlanConsent,undefined);
});

test("premium mobile presentation explains both answers and gates overnight alternatives",async()=>{
 const {premiumPlans}=await import("../paraclete-pilot/experience.mjs"),{renderConcierge}=await import("../discovery-pilot/paraclete.mjs");
 const r=row(),adventure={scope:"An overnight escape",moods:["Relaxing"],interests:["Outdoor adventures"],notes:""};
 r.paraclete={intake:[{budget:400,budgetBasis:"whole-adventure",duration:48,adventure},{budget:180,budgetBasis:"whole-adventure",duration:24,adventure:{...adventure,interests:["Outdoor adventures","Hidden gems"]}}],settings:[local({miles:40}),local({miles:100})]};
 const view={name:"A",partnerName:"B",own:{consent:true},personalPlan:{adventure},planBasicsReady:true,planning:r.planning,planChoices:{own:{date},partner:{date}},concierge:viewConcierge(r,0,zip)};
 const nodes=[],calls=[],app={children:[]},add=(p,tag,t,cls)=>{const n={tag,textContent:t??"",className:cls??"",children:[],replaceChildren(){this.children=[]},setAttribute(){}};nodes.push(n);p.children.push(n);return n},button=(p,t,fn)=>Object.assign(add(p,"button",t),{onclick:fn});
 const helpers={app,add,button,first:n=>n,formatDate:d=>d,textField:()=>({value:date}),setAlert(){},mutate:(action,body)=>calls.push({action,body}),openIntake(){},renderConcierge};
 premiumPlans(view,helpers);const find=t=>nodes.find(n=>n.textContent===t);
 assert.equal(find("Our answers"),undefined);assert.ok(find("Dates & budget"));
 assert.ok(find("Your overnight getaway"));assert.equal(find("Find adventure ideas"),undefined);
 find("Explore day-trip alternatives instead").onclick();assert.deepEqual(calls.pop(),{action:"concierge-day-alternative",body:{agree:true}});
 find("Dates & budget").onclick();nodes.length=0;app.children=[];premiumPlans(view,helpers);assert.ok(find("Our answers"));assert.ok(find("Compare our preferences"));assert.ok(nodes.some(n=>n.textContent.includes("Hidden gems")));assert.equal(find("Your overnight getaway"),undefined);
 nodes.length=0;app.children=[];view.concierge.sharedPreferences[0].budgetBasis=null;
 premiumPlans(view,helpers);assert.ok(find("Review my total budget"));assert.equal(find("Your overnight getaway"),undefined);assert.ok(find("Let's make sure we're budgeting for the same thing."));

});


test("three calendar dates must agree, start the booking deadline at departure, and flag the main-day-only planner",()=>{
 const r=row();r.pilot_kind="paraclete";r.plan_choices=[{date:"2027-01-09",departureDate:"2027-01-08",returnDate:"2027-01-09",tasks:{}},{date:"2027-01-09",departureDate:"2027-01-09",returnDate:"2027-01-10",tasks:{}}];
 let c=context(r,initial(r),zip);assert.equal(c.date,null);assert.equal(c.trip,null);r.plan_choices[1]={...r.plan_choices[0]};
 c=context(r,initial(r),zip);assert.equal(c.date,"2027-01-09");assert.equal(c.trip.departureDate,"2027-01-08");assert.equal(c.deadline,"2026-12-25");assert.equal(c.overnightRequested,true);
 assert.throws(()=>act(r,0,{action:"concierge-home"}),/overnight getaway/);
});
test("intake accepts precise range options and only suggests identical potential trips",async()=>{
 const {validatePlanIntake,planning}=await import("../api/discovery-pilot-core.mjs");
 const p={budget:400,duration:48,childcare:"Not needed",dates:[],tripOptions:[{date:"2027-01-09",departureDate:"2027-01-09",returnDate:"2027-01-10"}]};
 const r=row();r.pilot_kind="paraclete";r.paraclete={intake:[validatePlanIntake(r.survey,p),validatePlanIntake(r.survey,p)]};assert.deepEqual(planning(r).tripOptions,p.tripOptions);
 r.paraclete.intake[1].tripOptions=[{date:"2027-01-09",departureDate:"2027-01-08",returnDate:"2027-01-09"}];assert.deepEqual(planning(r).tripOptions,[]);
 assert.throws(()=>validatePlanIntake(r.survey,{...p,tripOptions:[{date:"2027-01-11",departureDate:"2027-01-09",returnDate:"2027-01-10"}]}),/valid potential trip/);
});

test("getaway discovery returns lodging and main-day leads without day-only consent or itinerary mutation",async()=>{
 const previous=process.env.GOOGLE_MAPS_API_KEY,oldTM=process.env.TICKETMASTER_API_KEY,oldViator=process.env.PARACLETE_VIATOR_ENABLED;
 process.env.GOOGLE_MAPS_API_KEY="mock-only";delete process.env.TICKETMASTER_API_KEY;delete process.env.PARACLETE_VIATOR_ENABLED;
 try{
  const r=row(),adventure={scope:"An overnight escape",moods:["Relaxing"],interests:["Outdoor adventures"],notes:""};
  r.paraclete={intake:[{adventure},{adventure}]};
  const s=initial(r),before=structuredClone(s);let calls=0;
  const fetcher=async(url,opt)=>{calls++;if(url.includes("geocode"))return Response.json({status:"OK",results:[{geometry:{location:{lat:33.4,lng:-94}}}]});
   const b=JSON.parse(opt.body);
   return Response.json({places:b.includedType==="lodging"?[place("inn","hotel"),place("non-lodging","museum"),place("far-inn","hotel",{location:{latitude:40,longitude:-94}})]:b.includedType==="restaurant"?[place("meal","italian_restaurant")]:[place("activity","museum")]});
  };
  const result=await localResearch(r,s,zip,"concierge-discover",fetcher);
  assert.equal(calls,4);assert.equal(researchCost(s,"concierge-discover"),4);
  assert.equal(result.live.discoveryOnly,true);assert.deepEqual(result.live.lodging.map(x=>x.id),["inn"]);
  assert.equal(result.live.lodging[0].cost,null);assert.deepEqual(result.live.availableCuisines,["italian"]);
  assert.deepEqual(result.state.parts,before.parts);assert.equal(result.state.dayPlanConsent,undefined);assert.equal(result.state.curated,undefined);
  assert.equal(JSON.stringify(result.state.discovery).includes("Synthetic address"),false);
  r.paraclete=result.state;act(r,0,{action:"concierge-discovery-like",kind:"lodging",id:"inn",liked:true});
  assert.deepEqual(viewConcierge(r,1,zip).discoveryLikes.partner,[{kind:"lodging",id:"inn"}]);
  act(r,1,{action:"concierge-discovery-like",kind:"lodging",id:"inn",liked:true});
  assert.deepEqual(viewConcierge(r,0,zip).discoveryLikes.partner,viewConcierge(r,0,zip).discoveryLikes.own);
  assert.throws(()=>act(r,0,{action:"concierge-discovery-like",kind:"lodging",id:"forged",liked:true}),/not in your current/);
  assert.equal(dateChanged(r).discovery,undefined);
  assert.throws(()=>act(r,0,{action:"concierge-home"}),/overnight getaway/);
  r.plan_choices[1]={date:null};await assert.rejects(localResearch(r,s,zip,"concierge-discover",fetcher),/Agree on/);assert.equal(calls,4);
 }finally{for(const [key,value] of [["GOOGLE_MAPS_API_KEY",previous],["TICKETMASTER_API_KEY",oldTM],["PARACLETE_VIATOR_ENABLED",oldViator]]){if(value===undefined)delete process.env[key];else process.env[key]=value}}
});


test("ordered journey rail advances only from shared saved state and hides unreached stages",async()=>{
 const {journeyProgress,premiumPlans}=await import("../paraclete-pilot/experience.mjs");
 const d="2027-02-01",now=new Date("2027-01-20T12:00:00Z"),past=new Date("2027-02-02T12:00:00Z");
 const v={name:"Rail Alex",partnerName:"Rail Jamie",planning:{intakeReady:true,budget:200,hours:8,notes:[]},planChoices:{own:{date:d},partner:{date:null}},concierge:{context:{date:d},parts:{},sharedPreferences:[{budgetBasis:"whole-adventure"},{budgetBasis:"whole-adventure"}]}};
 assert.deepEqual(journeyProgress(v,now).complete,[false,false,false,false,false]);assert.equal(journeyProgress(v,now).frontier,0);
 v.planChoices.partner.date=d;assert.equal(journeyProgress(v,now).frontier,1);assert.deepEqual(journeyProgress(v,now).complete,[true,false,false,false,false]);
 v.concierge.discoveryLikes={own:[{kind:"lodging",id:"x"}],partner:[{kind:"lodging",id:"x"}]};assert.equal(journeyProgress(v,now).frontier,1);
 v.concierge.parts={restaurant:{},activity:{}};assert.equal(journeyProgress(v,now).frontier,2);assert.deepEqual(journeyProgress(v,now).complete,[true,true,false,false,false]);
 v.concierge.finalized={date:d};v.concierge.confirmations=[{done:false}];assert.equal(journeyProgress(v,now).frontier,3);
 v.concierge.confirmations[0].done=true;assert.equal(journeyProgress(v,now).frontier,3);assert.equal(journeyProgress(v,now).complete[3],true);assert.equal(journeyProgress(v,past).frontier,4);
 v.concierge.memory={reflection:"One"};assert.equal(journeyProgress(v,past).complete[4],false);v.concierge.partnerMemory={reflection:"Two"};assert.equal(journeyProgress(v,past).complete[4],true);
 v.planChoices.partner.date=null;assert.equal(journeyProgress(v,past).frontier,0);
});

test("sample getaway rails browse one stay and category at a time, keeping both spouse favorites",async()=>{
 const {premiumPlans}=await import("../paraclete-pilot/experience.mjs"),{renderConcierge,acceptConciergeLive}=await import("../discovery-pilot/paraclete.mjs");
 const demo=await import("../discovery-pilot/preview-data.mjs");
 demo.resetDemo();let view=await demo.demoRequest("read"),pending=null;
 const app={children:[]},nodes=[];
 const add=(p,tag,t,cls)=>{const n={tag,textContent:t??"",className:cls??"",children:[],replaceChildren(){this.children=[]},attributes:{},style:{},classList:{toggle(){}},setAttribute(k,v){this.attributes[k]=v},remove(){const i=p.children.indexOf(this);if(i>=0)p.children.splice(i,1)}};nodes.push(n);p.children.push(n);return n};
 const button=(p,t,fn,cls,disabled)=>Object.assign(add(p,"button",t,cls),{onclick:fn,disabled:!!disabled});
 const helpers={app,add,button,first:n=>n,formatDate:d=>d,textField:(p,l,v)=>({value:v}),setAlert(){},openIntake(){},pill:add,renderConcierge,rerender:()=>draw(),mutate:(action,body,after)=>{pending=(async()=>{view=await demo.demoRequest(action,body);acceptConciergeLive(view);after?.();draw()})();return pending}};
 function draw(){app.children=[];nodes.length=0;premiumPlans(view,helpers)}
 const text=n=>[n.textContent??"",...n.children.flatMap(x=>text(x))];
 const find=t=>nodes.find(n=>n.tag==="button"&&n.textContent===t);
 const attr=t=>nodes.find(n=>n.tag==="button"&&n.attributes["aria-label"]===t);
 const press=async n=>{assert.ok(n&&!n.disabled);n.onclick();if(pending){const p=pending;pending=null;await p}};
 draw();assert.ok(find("That works for me"));assert.equal(attr("Explore (locked)").disabled,true);
 await press(find("That works for me"));assert.ok(find("Find a few local ideas"));assert.equal(find("Clear my choice"),undefined);
 assert.equal(attr("Agreement (complete)").disabled,false);assert.equal(attr("Plan (locked)").disabled,true);
 await press(find("Find a few local ideas"));assert.ok(text(app).includes("Sample woodland inn"));assert.ok(!text(app).includes("Sample riverside cabin"));
 await press(find("♡ I like this"));assert.ok(find("♥ Saved to my ideas"));
 await press(attr("Next stay"));assert.ok(text(app).includes("Sample riverside cabin"));assert.ok(!text(app).includes("Sample woodland inn"));
 await press(attr("Dine"));assert.ok(text(app).includes("Sample bistro"));assert.ok(!text(app).includes("Sample woodland inn"));assert.ok(find("Save my cuisine choices"));
 demo.switchDemoViewer();view=await demo.demoRequest("read");acceptConciergeLive(view);draw();
 assert.ok(text(app).includes("♥ Your spouse likes this"));assert.ok(find("♡ I like this"));
 await press(find("Dates & budget"));assert.ok(find("Clear my choice"));assert.ok(!find("Find a few local ideas"));
});

test("focused itinerary rail shows one review panel and leaves confirmations for their own stage",async()=>{
 const {renderConcierge}=await import("../discovery-pilot/paraclete.mjs"),r=row();
 act(r,0,{action:"concierge-home"});
 const view={name:"Plan Rail A",partnerName:"Plan Rail B",personalPlan:{},concierge:viewConcierge(r,0,zip)};
 const app={children:[]},nodes=[];let stage="plan";
 const add=(p,tag,t,cls)=>{const n={tag,textContent:t??"",className:cls??"",children:[],attributes:{},setAttribute(k,v){this.attributes[k]=v}};p.children.push(n);nodes.push(n);return n};
 const button=(p,t,fn,cls,disabled)=>Object.assign(add(p,"button",t,cls),{onclick:fn,disabled:!!disabled});
 const helpers={app,add,button,pill:add,textField:(p,l,v)=>({value:v}),first:n=>n,formatDate:d=>d,premium:true,mutate(){},setAlert(){},rerender:()=>draw()};
 function draw(){nodes.length=0;app.children=[];renderConcierge(view,{...helpers,journeyStage:stage})}
 const find=t=>nodes.find(n=>n.textContent===t);
 draw();assert.ok(find("Dinner"));assert.equal(find("Shared activity"),undefined);assert.equal(find("Estimated total"),undefined);assert.equal(find("Get the arrangements confirmed"),undefined);
 find("Total").onclick();assert.ok(find("Estimated total"));assert.equal(find("Dinner"),undefined);assert.ok(find("Verify schedule & budget"));
 stage="confirm";view.concierge.finalized={date};view.concierge.confirmations=[{key:"budget",label:"Money and timing are ready",done:false,version:1}];draw();assert.ok(find("Get the arrangements confirmed"));assert.equal(find("Estimated total"),undefined);assert.equal(find("Dinner"),undefined);
});

test("whole getaway advances from two exploration completions through mutual approval and confirmations, with manual ideas",async()=>{
 const {journeyProgress}=await import("../paraclete-pilot/experience.mjs");
 const r=row(),depart=new Date(Date.now()+7*86400000).toISOString().slice(0,10),back=new Date(Date.now()+8*86400000).toISOString().slice(0,10);
 r.plan_choices=[{date:depart,departureDate:depart,returnDate:back},{date:depart,departureDate:depart,returnDate:back}];
 r.planning.budget=400;r.planning.hours=48;
 r.paraclete={intake:[{adventure:{scope:"An overnight escape",moods:[],interests:[],notes:""},budgetBasis:"whole-adventure"},{adventure:{scope:"An overnight escape",moods:[],interests:[],notes:""},budgetBasis:"whole-adventure"}]};
 const v=i=>({name:r.names[i],partnerName:r.names[1-i],planning:r.planning,planChoices:{own:r.plan_choices[i],partner:r.plan_choices[1-i]},concierge:viewConcierge(r,i,zip)});
 assert.equal(journeyProgress(v(0)).frontier,1);
 for(const [kind,name,cost] of [["lodging","Our own cabin",140],["restaurant","Take our own picnic and dinner",70],["activity","Hike",0],["event","Local concert",25],["experience","Self-booked tour",20]])act(r,0,{action:"concierge-getaway-manual",kind,name,cost});
 assert.equal(v(1).concierge.getaway.manual.partner.length,5);
 act(r,0,{action:"concierge-getaway-ready",ready:true});assert.equal(journeyProgress(v(0)).frontier,1);assert.equal(v(1).concierge.getaway.ready.partner,true);
 act(r,1,{action:"concierge-getaway-ready",ready:true});assert.equal(journeyProgress(v(0)).frontier,2);assert.equal(v(0).concierge.getaway.draft.lodging.detail,"Our own cabin");
 assert.throws(()=>act(r,0,{action:"concierge-getaway-approve",version:r.paraclete.getaway.version}),/Review and save/);
 for(const [kind,p] of Object.entries(r.paraclete.getaway.draft))act(r,0,{action:"concierge-getaway-edit",kind,version:r.paraclete.getaway.version,id:p.id,detail:p.detail,cost:kind==="travel"?30:p.cost??0,notes:kind==="travel"?"Leave at noon and return tomorrow":""});
 const version=r.paraclete.getaway.version;assert.throws(()=>act(r,0,{action:"concierge-getaway-edit",kind:"lodging",version:version-1,id:null,detail:"Stale",cost:1,notes:""}),/changed/);
 act(r,0,{action:"concierge-getaway-approve",version});assert.equal(journeyProgress(v(0)).frontier,2);
 act(r,1,{action:"concierge-getaway-approve",version});assert.equal(journeyProgress(v(0)).frontier,3);assert.equal(v(0).concierge.finalized.wholeAdventure,true);
 const checks=v(1).concierge.confirmations;assert.ok(checks.some(x=>x.key==="lodging"));assert.ok(checks.some(x=>x.key==="travel"));
 for(const x of checks)act(r,1,{action:"concierge-confirm",key:x.key,version:x.version,date:depart,done:true});
 assert.ok(v(0).concierge.confirmations.every(x=>x.done));assert.equal(journeyProgress(v(0)).complete[3],true);
 act(r,0,{action:"concierge-getaway-reopen",version});assert.equal(journeyProgress(v(0)).frontier,2);assert.equal(v(0).concierge.getaway.approved.own,false);assert.equal(v(0).concierge.confirmations.length,0);
 assert.equal(dateChanged(r).getaway,undefined);
});
test("sample journey actually completes with all-manual ideas, without any live research",async()=>{
 const demo=await import("../discovery-pilot/preview-data.mjs"),{journeyProgress}=await import("../paraclete-pilot/experience.mjs");demo.resetDemo();
 let v=await demo.demoRequest("read");v=await demo.demoRequest("plan-date",v.planChoices.partner);
 v=await demo.demoRequest("concierge-getaway-manual",{kind:"lodging",name:"My cabin",cost:100});v=await demo.demoRequest("concierge-getaway-manual",{kind:"restaurant",name:"Our own dinner",cost:50});
 v=await demo.demoRequest("concierge-getaway-ready",{ready:true});assert.equal(journeyProgress(v).frontier,1);demo.switchDemoViewer();
 v=await demo.demoRequest("concierge-getaway-ready",{ready:true});assert.equal(journeyProgress(v).frontier,2);
 for(const [kind,p] of Object.entries(v.concierge.getaway.draft)){v=await demo.demoRequest("concierge-getaway-edit",{kind,version:v.concierge.getaway.version,id:p.id,detail:p.detail,cost:p.cost??20,notes:""})}
 v=await demo.demoRequest("concierge-getaway-approve",{version:v.concierge.getaway.version});assert.equal(journeyProgress(v).frontier,2);
 demo.switchDemoViewer();v=await demo.demoRequest("concierge-getaway-approve",{version:v.concierge.getaway.version});assert.equal(journeyProgress(v).frontier,3);
 for(const x of v.concierge.confirmations)v=await demo.demoRequest("concierge-confirm",{key:x.key,version:x.version,date:v.concierge.context.date,done:true});
 assert.equal(journeyProgress(v).complete[3],true);
});

test("manual customization preserves prior day venue IDs and requires a fresh joint review",()=>{
 const r=row();r.paraclete.catalog={restaurant:["dinner"],activity:["walk"]};r.paraclete.intake=[0,1].map(()=>({adventure:{scope:"An evening out",moods:[],interests:[],notes:""}}));
 act(r,0,{action:"concierge-select",part:"restaurant",id:"dinner",cuisine:"mexican",cost:45});
 act(r,1,{action:"concierge-select",part:"activity",id:"walk",cost:0});
 act(r,0,{action:"concierge-getaway-convert"});
 const g=viewConcierge(r,1,zip).getaway;assert.equal(g.draft.restaurant.id,"dinner");assert.equal(g.draft.activity.id,"walk");
 assert.equal(g.draft.restaurant.saved,false);assert.ok(g.candidates.restaurant.some(x=>x.id==="dinner"));
 act(r,1,{action:"concierge-getaway-edit",kind:"restaurant",version:g.version,id:null,detail:"Picnic at a friend's house",cost:15,notes:"Bring dessert"});
 assert.equal(viewConcierge(r,0,zip).getaway.draft.restaurant.detail,"Picnic at a friend's house");
 assert.equal(viewConcierge(r,0,zip).getaway.draft.restaurant.id,null);
});

test("mobile rail stylesheet is explicitly linked after the base theme in both entrypoints",async()=>{
 const {readFile}=await import("node:fs/promises");
 const css=await readFile("paraclete-pilot/journey.css","utf8");
 for(const path of ["discovery-pilot/index.html","discovery-pilot/preview.html"]){const html=await readFile(path,"utf8");assert.match(html,/experience\.css\?v=8[\s\S]*journey\.css\?v=6/)}
 assert.match(css,/\.pc-journey-rail\{display:grid/);assert.match(css,/grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/);
 assert.match(css,/\.pc-compact-photo\{position:absolute/);assert.match(css,/\.pc-compact-trip\{min-height:96px;max-height:134px/);
});

test("whole plan uses all recommendations, prioritizes shared favorites and supports one-tap choices without manual entry",async()=>{
 const {journeyProgress}=await import("../paraclete-pilot/experience.mjs");
 const demo=await import("../discovery-pilot/preview-data.mjs");demo.resetDemo();
 let v=await demo.demoRequest("read");v=await demo.demoRequest("plan-date",v.planChoices.partner);
 // Opt in to research then finish without favoriting: recommendations populate each category.
 v=await demo.demoRequest("concierge-discover");
 v=await demo.demoRequest("concierge-getaway-ready",{ready:true});demo.switchDemoViewer();
 v=await demo.demoRequest("concierge-getaway-ready",{ready:true});
 assert.equal(journeyProgress(v).frontier,2);assert.equal(v.concierge.getaway.candidates.lodging.length,2);
 assert.equal(v.concierge.getaway.draft.lodging.id,"sample-inn");assert.equal(v.concierge.getaway.draft.lodging.saved,false);
 const choose=async(kind,choice,id)=>{v=await demo.demoRequest("concierge-getaway-choose",{kind,version:v.concierge.getaway.version,choice,...(id?{id}:{})});return v};
 await assert.rejects(choose("lodging","provider","forged"),/current recommendation/);
 await choose("lodging","provider","sample-cabin");await choose("restaurant","provider","sample-dinner");await choose("activity","provider","sample-walk");await choose("travel","suggested");
 assert.equal(v.concierge.getaway.draft.lodging.costBasis,"allowance");assert.equal(v.concierge.getaway.draft.lodging.id,"sample-cabin");assert.equal(v.concierge.getaway.draft.lodging.detail,"");assert.ok(v.concierge.getaway.total<=v.planning.budget);
 assert.ok(Object.values(v.concierge.getaway.draft).every(p=>p.saved));
 v=await demo.demoRequest("concierge-getaway-approve",{version:v.concierge.getaway.version});demo.switchDemoViewer();v=await demo.demoRequest("concierge-getaway-approve",{version:v.concierge.getaway.version});assert.equal(journeyProgress(v).frontier,3);
 demo.resetDemo();v=await demo.demoRequest("read");v=await demo.demoRequest("plan-date",v.planChoices.partner);v=await demo.demoRequest("concierge-discover");v=await demo.demoRequest("concierge-discovery-like",{kind:"lodging",id:"sample-cabin",liked:true});v=await demo.demoRequest("concierge-getaway-ready",{ready:true});demo.switchDemoViewer();v=await demo.demoRequest("concierge-discovery-like",{kind:"lodging",id:"sample-cabin",liked:true});v=await demo.demoRequest("concierge-getaway-ready",{ready:true});
 assert.equal(v.concierge.getaway.candidates.lodging[0].id,"sample-cabin");assert.equal(v.concierge.getaway.candidates.lodging[0].likedBy,2);assert.equal(v.concierge.getaway.draft.lodging.id,"sample-cabin");
});



test("destination choice is optional for legacy rows, persists explicit city and home, and supports a provider-free staycation",()=>{
 const r=row();
 assert.equal(validateLocal(local()).destinationMode,undefined);
 assert.equal(validateLocal(local({destinationMode:"city",city:"Hot Springs, ar"})).city,"Hot Springs, AR");
 assert.throws(()=>validateLocal(local({destinationMode:"city"})));
 assert.throws(()=>validateLocal(local({destinationMode:"home",city:"Hot Springs, AR"})));
 r.responses[0].local=validateLocal(local({destinationMode:"home",zip}));
 r.responses[1].local=validateLocal(local({destinationMode:"nearby",zip}));
 const adventure={scope:"An overnight escape",moods:["Romantic"],interests:["Food experiences"],notes:""};r.paraclete.intake=[{adventure},{adventure}];
 r.plan_choices=r.plan_choices.map(x=>({...x,departureDate:date,returnDate:new Date(Date.parse(date)+86400000).toISOString().slice(0,10)}));
 let c=context(r,initial(r),zip);assert.equal(c.homeRequired,true);assert.equal(viewConcierge(r,0,zip).sharedPreferences[0].local.destinationMode,"home");
 act(r,0,{action:"concierge-getaway-ready",ready:true});act(r,1,{action:"concierge-getaway-ready",ready:true});
 assert.equal(r.paraclete.usage.calls,0);
 act(r,0,{action:"concierge-getaway-choose",kind:"lodging",choice:"suggested",version:r.paraclete.getaway.version});
 assert.equal(r.paraclete.getaway.draft.lodging.cost,0);assert.match(r.paraclete.getaway.draft.lodging.detail,/staycation/);
});

test("home destination explains paused local search and offers a one-tap nearby recovery",async()=>{
 const {renderConcierge}=await import("../discovery-pilot/paraclete.mjs");
 const demo=await import("../discovery-pilot/preview-data.mjs");demo.resetDemo();
 let view=await demo.demoRequest("read");
 view=await demo.demoRequest("plan-date",view.planChoices.partner);
 const original=structuredClone(view.personalPlan);
 view=await demo.demoRequest("plan-intake",{plan:{...original,local:{...original.local,destinationMode:"home"}}});
 const app={children:[]},nodes=[];let pending;
 const add=(p,tag,t,cls)=>{const n={tag,textContent:t??"",className:cls??"",children:[],setAttribute(){}};p.children.push(n);nodes.push(n);return n};
 const button=(p,t,fn,cls,disabled)=>Object.assign(add(p,"button",t,cls),{onclick:fn,disabled:!!disabled});
 const h={app,add,button,first:n=>n,formatDate:d=>d,premium:true,journeyStage:"explore",openIntake(){},textField:(p,l,v)=>({value:v}),mutate:(action,body)=>{pending=demo.demoRequest(action,body)},setAlert(){}};
 renderConcierge(view,h);
 assert.ok(nodes.some(n=>n.textContent.includes("local suggestions are paused")));
 const recover=nodes.find(n=>n.textContent==="Explore near home instead");assert.ok(recover&&!recover.disabled);
 assert.ok(!nodes.some(n=>n.textContent==="Find a few local ideas"));
 recover.onclick();view=await pending;
 assert.equal(view.personalPlan.local.destinationMode,"nearby");
 assert.equal(view.personalPlan.budget,original.budget);assert.deepEqual(view.personalPlan.adventure,original.adventure);
 assert.equal(view.concierge.context.homeRequired,false);assert.ok(view.concierge.context.date);
 nodes.length=0;app.children=[];renderConcierge(view,h);
 assert.ok(nodes.some(n=>n.textContent==="Find a few local ideas"&&!n.disabled));
});
