import test from "node:test";
import assert from "node:assert/strict";
import {createHash,createHmac} from "node:crypto";
import {registerHooks} from "node:module";
import {pageReady51} from "../api/jj51-page.mjs";
const jpg=Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/wAALCALQAeABAREA/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAA/ALMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/2Q==","base64");
const digest=bytes=>createHash("sha256").update(bytes).digest("hex");
const id="2ea7538b-3ac8-47de-b223-79b53c843679",pageHash=digest(jpg);
const chapter={day:1,title:"Pilot",panels:[{panelNo:1,narration:"",dialogue:[{speaker:"Jill",text:"Ready."}],action:"Walks toward the door."}]};
const curriculum={digest:"current",snapshot:{},scenarioId:"scenario",title:"Pilot"};
const chapterDigest=digest(JSON.stringify(chapter));
const old={state:"ready",path:"comics51/"+id+"/old.jpg",digest:pageHash,chapterDigest,review:{safe:true},issues:[],attempts:1};
globalThis.__comicTest={curriculum,storage:new Map([[old.path,jpg]]),failStorage:false,providerCalls:0};
const state={renderMode:"page",draft:{curriculum,plan:{chapters:[{day:1}]}},chapters:{1:chapter},audits:{1:{report:{}}},art:{},pageArt:{1:old},review:{accepted:true}};
let row={id,scenario_id:"scenario",revision:5,state:structuredClone(state)};
let uploadCalls=0;
globalThis.__comicTest.write=async(path,bytes)=>{if(globalThis.__comicTest.failStorage)throw Error("storage error");uploadCalls++;globalThis.__comicTest.storage.set(path,Buffer.from(bytes))};
const exportsByFile={
 "./review-workflow.mjs":["reviewConnected","reviewList","reviewSubmit","reviewResolve"],
 "./pilot-core.mjs":["createRoom","createCustomerRoom","adminFeedback"],
 "./jj3-core.mjs":["createRoom"],
 "./jj4-core.mjs":["createRoom","adminPilotReview43","adminStorybookReview44"],
 "./jj41-sms-core.mjs":["registerPilotSms","listEligiblePilotSmsCouples","pilotSmsReady","tickPilotSms"],
 "./customer-directory.mjs":["listCustomers","editCustomer","listCoupleRegistrations"],
 "./admin-home-metrics.mjs":["getAdminHomeMetrics"],
 "./customer-signup.mjs":["createSignupLink","createOpenSignupLink"],
 "./episode-studio.mjs":["readEpisodeStudio","saveEpisodeStudio","generateEpisodeStudio"],
 "./comic-pilot-core.mjs":["startComicPilot","stopComicPilot","listComicPilots","comicPilotIdeas"],
 "./discovery-studio-core.mjs":["readDiscovery","saveDiscovery"],
 "./discovery-pilot-core.mjs":["startDiscoveryPilot","manageDiscoveryPilot"],
};
const stub={
 "./jj50-director.mjs":'export const curriculum50=()=>globalThis.__comicTest.curriculum; export function generateComicWeek50(){throw Error("unexpected AI call")}',
 "./jj2-library.mjs":'export const getScenario=async()=>({}); export const listScenarios=()=>{}; export const saveScenario=()=>{};',
 "./jj4-database-config.mjs":'export const storySupabaseBase=()=>"https://db.test/rest/v1/"; export const storySupabaseHeaders=()=>({}); export const PRODUCTION_URL="https://db.test";',
 "./jj44-illustration.mjs":'export const ensureArtBucket44=async()=>{}; export const saveArt44=(p,b)=>globalThis.__comicTest.write(p,b); export const readArt44=async(p)=>globalThis.__comicTest.storage.get(p);',
 "./jj50-comic.mjs":'import {createHash} from "node:crypto"; export const digest50=v=>createHash("sha256").update(JSON.stringify(v)).digest("hex"); export const chapterIssues50=()=>[]; export const assessCompilation50=w=>({images:w.pageArt?.[1]?.state==="ready"?1:0,issues:[],readyForHumanReview:false}); export const humanReview50=()=>{throw Error("unexpected final review")}; export const writeChapter50=()=>{throw Error("unexpected AI call")}; export const auditChapter50=writeChapter50; export const repairAuditQuestions50=writeChapter50;',
};
for(const [name,keys] of Object.entries(exportsByFile))stub[name]=keys.map(k=>"export const "+k+"=()=>{throw Error('unexpected dependency call')};").join("\n");
registerHooks({resolve(specifier,context,next){if(context.parentURL&&/\/api\/(admin|jj50-workspace)\.mjs$/.test(context.parentURL)&&stub[specifier])return {url:"data:text/javascript,"+encodeURIComponent(stub[specifier]),shortCircuit:true};return next(specifier,context)}});
process.env.ANTHOS_COMIC_DRAFTS_ENABLED="1";
process.env.VERCEL_ENV="production";
process.env.SUPABASE_SECRET_KEY="test-storage";
process.env.THREEFOLD_ADMIN_PASSWORD="test-password-only";
process.env.THREEFOLD_SESSION_SECRET="test-secret-not-real-32-characters-long";
const fetchOriginal=globalThis.fetch;
globalThis.fetch=async(u,opts={})=>{
 const url=new URL(u);
 if(url.hostname!=="db.test"){globalThis.__comicTest.providerCalls++;throw Error("Unexpected provider/network call")}
 if(opts.method==="PATCH"){
  if(url.searchParams.get("revision")!=="eq."+row.revision)return Response.json([]);
  row={...row,...JSON.parse(opts.body)};return Response.json([row]);
 }
 return Response.json([row]);
};
const admin=(await import("../api/admin.mjs")).default;
const origin="https://studio.test",endpoint=origin+"/api/admin";
const expiry=Date.now()+3600000,nonce="0".repeat(32),payload=expiry+"."+nonce;
const cookie="threefold_admin_session="+payload+"."+createHmac("sha256",process.env.THREEFOLD_SESSION_SECRET).update(payload).digest("base64url");
const headers={origin,"x-threefold-admin":"1",cookie};
const load=(revision=row.revision,head=headers,bytes=jpg)=>admin.fetch(new Request(endpoint+"?view=comic-page-import-51&id="+id+"&day=1&revision="+revision,{method:"POST",headers:{...head,"Content-Type":"image/jpeg"},body:bytes}));
const review=(input)=>admin.fetch(new Request(endpoint,{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify({action:"comic-50-review-imported-page",workspaceId:id,revision:row.revision,day:1,...input})}));
test("authenticated import and manual review, CAS, admin-only preview, storage failures",async()=>{
 assert.equal((await load(5,{origin,"x-threefold-admin":"1"})).status,401);
 assert.equal((await load(5,{...headers,origin:"https://elsewhere.test"})).status,403);
 assert.equal(uploadCalls,0);
 globalThis.__comicTest.failStorage=true;assert.equal((await load()).status,502);assert.equal(row.state.pageArt[1].path,old.path);assert.equal(row.revision,5);
 globalThis.__comicTest.failStorage=false;
 const response=await load();assert.equal(response.status,200,await response.clone().text());
 assert.equal(row.revision,6);const page=row.state.pageArt[1];assert.equal(page.state,"imported");assert.equal(page.previous.path,old.path);assert.equal(row.state.review,null);assert.deepEqual(row.state.audits,state.audits);assert.equal(pageReady51(page,chapterDigest),false);
 assert.equal((await load(5)).status,409);assert.equal(uploadCalls,1);
 const url=endpoint+"?view=comic-page-51&id="+id+"&day=1&v="+page.digest;
 assert.equal((await admin.fetch(new Request(url))).status,401);
 const preview=await admin.fetch(new Request(url,{headers:{cookie}}));assert.equal(preview.status,200);assert.deepEqual(Buffer.from(await preview.arrayBuffer()),jpg);
 assert.equal((await admin.fetch(new Request(url+"00",{headers:{cookie}}))).status,404);
 const ack={digest:page.digest,safe:true,layoutCorrect:true,titleCorrect:true,confirmedPanels:[1]};
 assert.equal((await review({...ack,confirmedPanels:[]})).status,409);assert.equal(row.revision,6);
 const approved=await review(ack);assert.equal(approved.status,200,await approved.clone().text());assert.equal(row.revision,7);assert.ok(pageReady51(row.state.pageArt[1],chapterDigest));assert.equal(row.state.review,null);
 assert.equal(globalThis.__comicTest.providerCalls,0);
});
test.after(()=>{globalThis.fetch=fetchOriginal});
