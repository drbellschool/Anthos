import {test} from "node:test";
import assert from "node:assert/strict";
import {searchViator,regionalDestinations,viatorEnabled} from "../api/paraclete-viator.mjs";
import {applyAction,initial,dateChanged,researchCost,localResearch,viewConcierge} from "../api/paraclete-planner.mjs";
const day=new Date(Date.now()+14*86400000).toISOString().slice(0,10),origin={latitude:33.4,longitude:-94};
const country={destinationId:1,name:"USA",type:"COUNTRY"},region={destinationId:2,name:"Texas",type:"REGION",parentDestinationId:1};
const city=(id,name,latitude,longitude,parentDestinationId=2)=>({destinationId:id,name,type:"CITY",parentDestinationId,center:{latitude,longitude}});
const cities=[country,region,city(3,"Texarkana",33.4,-94),city(4,"Nearby suburb",33.42,-94),city(5,"Shreveport",32.5,-93.75),city(6,"Dallas",32.78,-96.8),city(7,"Far away",42,-100),{destinationId:8,name:"Canada",type:"COUNTRY"},city(9,"Foreign mock",33.4,-94,8)];
const ctx={date:day,miles:200,remaining:160,minutes:180,interests:["Food experiences"],matchingInterests:["Food experiences"]};
const link="https://www.viator.com/tours/Test/d1-123?pid=P123&mcid=42383&medium=api";
const product=(id,title,price=25,extra={})=>({productCode:id,title,productUrl:link,pricing:{currency:"USD",summary:{fromPrice:price}},duration:{fixedDurationInMinutes:90},reviews:{combinedAverageRating:4.5,totalReviews:20},images:[{isCover:true,variants:[{width:480,url:"https://media.tacdn.com/photo.jpg"}]}],...extra});
function withEnv(fn){return async()=>{const names=["PARACLETE_VIATOR_ENABLED","VIATOR_API_KEY","VIATOR_SANDBOX_API_KEY","VERCEL_ENV","GOOGLE_MAPS_API_KEY"],old=Object.fromEntries(names.map(k=>[k,process.env[k]]));try{for(const k of names)delete process.env[k];await fn()}finally{for(const k of names)if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k]}}}
test("credentials alone do not enable live Viator or spend provider calls",withEnv(async()=>{
 process.env.VIATOR_API_KEY="mock";process.env.VERCEL_ENV="production";assert.equal(viatorEnabled(),false);let calls=0;
 assert.deepEqual(await searchViator(ctx,origin,()=>{calls++;throw Error("Unexpected provider call")}),{experiences:[],viatorConfigured:false});assert.equal(calls,0);
}));
test("regional catalog chooses distinct US city centers inside radius",()=>{assert.deepEqual(regionalDestinations(cities,origin,200).map(x=>x.destinationId),[3,5,6]);assert.deepEqual(regionalDestinations(cities,origin,40).map(x=>x.destinationId),[3])});
test("production-only key is never sent to preview; bounded calls and provider-tracked URLs",withEnv(async()=>{
 process.env.PARACLETE_VIATOR_ENABLED="1";process.env.VIATOR_API_KEY="mock";process.env.VERCEL_ENV="preview";assert.equal(viatorEnabled(),false);assert.equal((await searchViator(ctx,origin,()=>{throw Error()})).viatorConfigured,false);
 process.env.VERCEL_ENV="production";let calls=0;
 const result=await searchViator(ctx,origin,async(url,options)=>{
  calls++;assert.match(url,/^https:\/\/api\.viator\.com\/partner\//);assert.equal(options.headers["exp-api-key"],"mock");
  if(url.endsWith("/destinations"))return Response.json({destinations:cities});
  const data=JSON.parse(options.body);assert.equal(data.filtering.startDate,day);assert.equal(data.filtering.endDate,day);assert.equal(data.filtering.highestPrice,80);assert.equal(data.currency,"USD");assert.equal(data.filtering.durationInMinutes.to,180);
  if(data.filtering.destination==="5")return new Response("",{status:503});
  return Response.json({products:[product("museum","Museum"),product("food","Cooking class"),product("over","Expensive",100),product("long","Long activity",20,{duration:{fixedDurationInMinutes:300}}),product("bad","Bad URL",20,{productUrl:"https://example.net/"})]});
 });
 assert.equal(calls,4);assert.equal(result.viatorUnavailable,true);assert.deepEqual(result.experiences.map(x=>x.id),["food","museum"]);assert.equal(result.experiences[0].website,link);assert.equal(result.experiences[0].photo,"https://media.tacdn.com/photo.jpg");
}));
test("weekly cache uses one refresh lease and skips taxonomy requests when fresh",withEnv(async()=>{
 process.env.PARACLETE_VIATOR_ENABLED="1";process.env.VIATOR_API_KEY="mock";let cached=null,loads=0,claims=0,stores=0,taxonomy=0;
 const cache={load:async()=>{loads++;return cached},claim:async()=>{claims++;return true},store:async(id,lease,destinations,refreshed_at)=>{stores++;cached={destinations,refreshed_at}},release:async()=>{}};
 const provider=async url=>{if(url.endsWith("/destinations")){taxonomy++;return Response.json({destinations:cities})}return Response.json({products:[product("p","Cooking class")]})};
 await searchViator(ctx,origin,provider,cache);await searchViator(ctx,origin,provider,cache);
 assert.equal(loads,2);assert.equal(claims,1);assert.equal(stores,1);assert.equal(taxonomy,1);
}));
test("planner reserves bounded calls and stores only a shared experience ID tied to date",withEnv(async()=>{
 process.env.PARACLETE_VIATOR_ENABLED="1";process.env.VIATOR_API_KEY="mock";process.env.GOOGLE_MAPS_API_KEY="mock";
 const local={miles:200,start:"15:00",end:"21:00",childcareCost:0,zip:"",details:""},r={survey:{title:"Adventure"},responses:[{consent:true,local},{consent:true,local}],planning:{styles:["A relaxed evening"],budget:160,hours:6,childcare:["Arranged","Arranged"],tasks:[]},plan_choices:[{date:day},{date:day}],paraclete:{}},s=initial(r);
 assert.equal(researchCost(s,"concierge-research"),9);assert.equal(researchCost(s,"concierge-verify"),3);
 const result=await localResearch(r,s,"75501","concierge-research",async(url)=>{
  if(url.includes("geocode"))return Response.json({status:"OK",results:[{geometry:{location:{lat:33.4,lng:-94}}}]});
  if(url.includes("places.googleapis.com"))return Response.json({places:[]});
  if(url.endsWith("/destinations"))return Response.json({destinations:cities});
  return Response.json({products:[product("yes","Cooking class")]});
 });
 r.paraclete=result.state;assert.equal(result.live.experiences.length,1);assert.deepEqual(r.paraclete.viatorCatalog,{date:day,ids:["yes"]});assert.ok(!JSON.stringify(r.paraclete).includes(link));
 assert.throws(()=>applyAction(r,0,{action:"concierge-viator-save",id:"forged"},"75501"));
 r.paraclete=applyAction(r,0,{action:"concierge-viator-save",id:"yes"},"75501");assert.deepEqual(viewConcierge(r,1,"75501").viatorSaved,{id:"yes",date:day});assert.equal(dateChanged(r).viatorSaved,undefined);
}));
