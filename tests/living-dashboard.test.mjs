import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createMobileAccountHandler} from "../api/customer-account.mjs";
import {marriageStats,monthStoryState} from "../account/living-story.mjs";
const env={VERCEL_ENV:"production",ANTHOS_MOBILE_SIGNIN_ENABLED:"true",SUPABASE_SECRET_KEY:"sb_secret_fixture"},token="a".repeat(43),origin="https://anthos.love",sha=createHash("sha256").update(token).digest("hex");
const make=(body,headers={})=>new Request(origin+"/api/customer-account",{method:"POST",headers:{origin,"content-type":"application/json",cookie:"__Host-anthos-mobile="+token,...headers},body:JSON.stringify(body)});
const id="20000000-0000-0000-0000-000000000002",path=id+"/0-33333333-3333-3333-3333-333333333333.jpg";
const out={ok:true,names:["Fixture A","Fixture B"],today:"2027-01-02",weddingDate:"2015-06-15",dateState:"saved",adventureCount:1,adventures:[{id,date:"2026-12-28",photos:[0],photoPath:path,reflection:"private"}],whispers:[{monthKey:"2027-01-01",quote:"Words shared",name:"Fixture A",mine:true,raw:"private"}],private:"secret"};
test("calendar dates respect anniversary, leap day, and incomplete years",()=>{
 assert.deepEqual(marriageStats("2015-06-15","2027-01-02"),{years:11,days:4219,anniversaryDays:164});
 assert.equal(marriageStats("2020-02-29","2021-02-28").anniversaryDays,0);
 assert.equal(marriageStats("2020-02-29","2021-02-28").years,1);
 assert.equal(marriageStats("2027-01-03","2027-01-02"),null);
});
test("timeline labels do not infer certified progress",()=>{
 const row={key:"2027-01-01",month:{monthKey:"2027-01-01"},checkpoints:0,pilotDone:7};
 assert.equal(monthStoryState({row,currentKey:row.key,today:"2027-01-02",waiting:true}),"Waiting together");
 assert.equal(monthStoryState({row,currentKey:row.key,today:"2027-01-02",paused:true}),"Paused");
 assert.equal(monthStoryState({row,today:"2027-01-02"}),"In progress");
 assert.equal(monthStoryState({row:{key:"2027-02-01",checkpoints:0},today:"2027-01-02"}),"Upcoming");
});
test("story read is actor from cookie and projects only approved fields, not storage paths or raw answers",async()=>{
 let body,url;const fn=createMobileAccountHandler(env,async(u,o)=>{url=u;body=JSON.parse(o.body);return Response.json(out)});
 const r=await fn(make({action:"story-status",customerId:"forged"}));
 assert.equal(r.status,200);assert.match(url,/anthos_mobile_story_action$/);assert.deepEqual(body.p_payload,{sessionHash:sha});
 const b=await r.json();assert.equal(b.adventures[0].photoPath,undefined);assert.equal(b.adventures[0].reflection,undefined);assert.equal(b.whispers[0].raw,undefined);assert.equal(b.private,undefined);
 assert.equal((await fn(make({action:"story-status"},{cookie:""}))).status,401);
 assert.equal((await fn(make({action:"story-status"},{origin:"https://elsewhere.test"}))).status,403);
});
test("only explicit author opt-in and bounded month permitted; no caller identity",async()=>{
 let body,calls=0;const fn=createMobileAccountHandler(env,async(u,o)=>{calls++;body=JSON.parse(o.body);return Response.json(out)});
 assert.equal((await fn(make({action:"story-share",monthKey:"2027-01-01",quote:"hello"}))).status,400);
 assert.equal(calls,0);
 assert.equal((await fn(make({action:"story-share",monthKey:"2027-01-01",quote:"hello",confirm:true,authorId:"forged"}))).status,200);
 assert.deepEqual(body.p_payload,{sessionHash:sha,monthKey:"2027-01-01",quote:"hello",confirm:true});
 await fn(make({action:"story-remove",monthKey:"2027-01-01",authorId:"forged"}));
 assert.deepEqual(body.p_payload,{sessionHash:sha,monthKey:"2027-01-01"});
});
test("private photo is grant validated, no raw path, rechecked after read and no-cache",async()=>{
 let rpcCalls=0,storageCalls=0;const fn=createMobileAccountHandler(env,async(u,o)=>{
  if(u.includes("/rpc/")){rpcCalls++;assert.deepEqual(JSON.parse(o.body).p_payload,{sessionHash:sha,adventureId:id,index:0});return Response.json({ok:true,photoPath:path})}
  storageCalls++;assert.match(u,/object\/authenticated\/anthos-adventure-memories/);return new Response(Uint8Array.from([255,216,255,217]));
 });
 const r=await fn(make({action:"story-photo",adventureId:id,index:0,path:"forged"}));assert.equal(r.status,200);assert.equal(rpcCalls,2);assert.equal(storageCalls,1);assert.match(r.headers.get("cache-control"),/no-store/);assert.deepEqual(await r.json(),{ok:true,jpeg:"/9j/2Q=="});
 const malicious=createMobileAccountHandler(env,async()=>Response.json({ok:true,photoPath:"something-else.jpg"}));
 assert.equal((await malicious(make({action:"story-photo",adventureId:id,index:0}))).status,409);
});
