import {test} from "node:test";
import assert from "node:assert/strict";
import {initial,context,applyAction,viewConcierge,validateLocal,localResearch,verifyPlan,reserve,reset,dateChanged,researchCost,discoveryCuisineResearch} from "../api/paraclete-planner.mjs";
const date=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
const local=(overrides={})=>({miles:15,diet:["None"],accessible:false,start:"17:00",end:"21:00",childcareCost:20,zip:"",details:"",...overrides});
const row=()=>({id:"test",names:["A","B"],petal_slug:"money-stewardship",survey:{title:"Money & Stewardship",questions:[{id:"q",reflection:"What can we save for together?"}]},responses:[{consent:true,local:local(),answers:{q:{own:0}}},{consent:true,local:local({miles:10,start:"18:00",childcareCost:25}),answers:{q:{own:1}}}],planning:{styles:["A relaxed evening"],budget:150,hours:4,childcare:["Needs coordination","Arranged"],tasks:[{title:"Repair our lawn mower"}]},plan_choices:[{date,tasks:{0:"done"}},{date,tasks:{0:"done"}}],stage:3,paraclete:{}});
const zip="75501",act=(r,i,b)=>{r.paraclete=applyAction(r,i,b,zip);return r.paraclete};
const vote=(r,i,part,vote="approved",extra={})=>act(r,i,{action:"concierge-vote",part,version:r.paraclete.parts[part].version,vote,...extra});
test("Discovery reuse, stricter shared constraints and missing inputs",()=>{const r=row(),s=initial(r),c=context(r,s,zip);assert.equal(c.miles,10);assert.equal(c.start,"18:00");assert.equal(c.remaining,125);assert.equal(c.minutes,180);assert.deepEqual(viewConcierge(r,0,zip).sharedTasks,["Repair our lawn mower"]);assert.throws(()=>validateLocal(local({diet:["None","Vegan"]})));assert.throws(()=>validateLocal(local({start:"21:00",end:"17:00"})));r.responses[1].local=null;assert.deepEqual(context(r,s,zip).missing,[false,true]);r.responses[1].consent=false;assert.equal(viewConcierge(r,0,zip),null)});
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
test("special diets require direct confirmation, venue IDs cannot be forged and changed date invalidates verification",()=>{const r=row();r.responses[0].local=local({diet:["Food allergies"]});for(let i=0;i<2;i++)act(r,i,{action:"concierge-cuisines",values:["mexican"]});r.paraclete.catalog.restaurant=["dinner"];assert.throws(()=>act(r,0,{action:"concierge-select",part:"restaurant",id:"forged",cuisine:"mexican",cost:20}));act(r,0,{action:"concierge-select",part:"restaurant",id:"dinner",cuisine:"mexican",cost:20});assert.throws(()=>vote(r,0,"restaurant"),/dietary/);vote(r,0,"restaurant","approved",{dietConfirmed:true});assert.equal(r.paraclete.parts.restaurant.approvals[0],"approved")});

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
  assert.equal(calls,2);assert.deepEqual(result.availableCuisines,["italian","mexican"]);assert.equal(result.restaurant[0].open,null);assert.deepEqual(validateLocal(draft.local).cuisines,["italian"]);
  assert.throws(()=>validateLocal(local({cuisines:["invalid"]})));assert.equal(result.attribution,"Google Maps");
 }finally{if(old===undefined)delete process.env.GOOGLE_MAPS_API_KEY;else process.env.GOOGLE_MAPS_API_KEY=old}
});
