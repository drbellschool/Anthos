import test from "node:test";
import assert from "node:assert/strict";
import {createHash,randomUUID} from "node:crypto";
import api from "../api/jack-jill-v4.mjs";
import {buildAuthored41,AUTHORED_TITLES} from "../api/jj4-authored41.mjs";
import {savedMicrowaveStudio} from "./fixtures/jj41-microwave-saved-studio.mjs";
import {buildConversation42,buildConversation43,parseLedger42} from "../api/jj42-conversations.mjs";

// Two-role integration against the ACTUAL JJ4 HTTP handler, with an in-memory
// stand-in for the 4.0 Supabase RPC semantics. No customer records, API tokens,
// OpenAI calls, database changes, or unrelated stories.
import {buildStorybook44} from "../api/jj44-storybook.mjs";
const url="https://anthos.test/api/jack-jill-v4";
const roomId="99000000-0000-4000-8000-000000000001";
const sha=x=>createHash("sha256").update(x).digest("hex");
function makeFixture({failSubmitOnce=false,title="The Four-Hundred-Dollar Surprise",studio=null,version42=false,version43=false,open43=false,storybook44=false,modelFixture=null}={}){
 const tokens={jack:"J".repeat(43),jill:"L".repeat(43)};
 const episode=storybook44?{...structuredClone(studio||savedMicrowaveStudio),title,pilotMode:"shared",...buildStorybook44({}, {fastForward:true})}:version42||version43||open43?
  (version43||open43?buildConversation43:buildConversation42)({...structuredClone(studio||savedMicrowaveStudio),title,pilotMode:"shared"},{fastForward:true,openConversation:open43}):
  buildAuthored41(studio?{...structuredClone(studio),title,pilotMode:"shared"}:{
   title,pilotMode:"shared",
   sophiaIntro:"Sophia welcomes the husband and wife and explains how shared decisions and attentive listening are different skills."
  });
 const room={id:roomId,scenario_id:randomUUID(),title:episode.title,episode,
  stage:"needs_scene",phase_index:0,expires_at:"2099-01-01T00:00:00.000Z",
  created_at:"2026-11-20T15:00:00.000Z",updated_at:"2026-11-20T15:00:00.000Z",processing_token:null,simulation_state:null};
 const people=[
  {id:"99000000-0000-4000-8000-000000000011",room_id:roomId,role:"jack",token_hash:sha(tokens.jack),
   joined_at:null,submitted_phase:-1,first_name:null,paused_at:null},
  {id:"99000000-0000-4000-8000-000000000012",room_id:roomId,role:"jill",token_hash:sha(tokens.jill),
   joined_at:null,submitted_phase:-1,first_name:null,paused_at:null}
 ];
 const messages=[];let nextId=1,externalCalls=0,failSubmit=failSubmitOnce;
 const add=(role,kind,phase,body,key=null)=>messages.push({
  id:nextId++,room_id:roomId,role,kind,phase_index:phase,body,
  request_key:key,created_at:"2026-11-20T15:00:00.000Z"});
 const rows={anthos_jj4_rooms:[room],anthos_jj4_participants:people,anthos_jj4_messages:messages};
 const respond=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json"}});
 function filtered(name,urlObj){
  let all=rows[name]?.slice()||[];
  const cols=[...urlObj.searchParams.entries()].filter(([key])=>!["select","order","limit"].includes(key));
  for(const [key,value] of cols){
   if(value.startsWith("eq."))all=all.filter(x=>String(x[key])===value.slice(3));
   else if(value==="is.null")all=all.filter(x=>x[key]===null||x[key]===undefined);
  }
  const order=urlObj.searchParams.get("order");
  if(order){const [key,dir]=order.split(".");all.sort((a,b)=>a[key]===b[key]?0:(a[key]<b[key]?-1:1)*(dir==="desc"?-1:1))}
  const limit=Number(urlObj.searchParams.get("limit")||0);
  if(limit>0)all=all.slice(0,limit);
  const select=urlObj.searchParams.get("select");
  if(select&&select!=="*"){
   const fields=select.split(",");
   all=all.map(row=>Object.fromEntries(fields.map(f=>[f,row[f]])));
  }
  return all;
 }
 async function fakeFetch(input,options={}){
  const u=new URL(String(input)), name=u.pathname.split("/rest/v1/")[1];
  if(!name){externalCalls++;if(modelFixture&&u.hostname==="api.openai.com")return modelFixture(JSON.parse(options.body));throw Error("Unexpected outside-service network call: "+u.hostname)}
  const method=options.method||"GET",body=options.body?JSON.parse(options.body):{};
  if(method==="GET")return respond(filtered(name,u));
  if(method==="PATCH"){
   const affected=filtered(name,u);
   for(const rec of affected)Object.assign(rows[name].find(x=>x.id===rec.id),body);
   return respond(affected);
  }
  if(name==="rpc/anthos_jj4_claim_scene"){
   if(!["needs_scene","flow"].includes(room.stage))return respond(-1);
   if(room.stage==="flow")room.phase_index++;
   room.stage="generating";room.processing_token=body.p_claim;return respond(room.phase_index);
  }
  if(name==="rpc/anthos_jj4_commit_scene"){
   assert.equal(room.stage,"generating");
   assert.equal(room.phase_index,body.p_phase);
   assert.equal(room.processing_token,body.p_claim);
   add("shared","scene",room.phase_index,body.p_story);
   if(room.phase_index<(storybook44||version42||version43||open43?5:4)){
    if(body.p_jack)add("jack","prompt",room.phase_index,body.p_jack);
    if(body.p_jill)add("jill","prompt",room.phase_index,body.p_jill);
    room.stage=open43?"flow":"awaiting";
   }else room.stage=room.phase_index===5?"complete":"flow";
   room.processing_token=null;return respond(true);
  }
  if(name==="rpc/anthos_jj4_store_private_question"){
   const p=people.find(x=>x.id===body.p_participant);
   if(room.stage!=="awaiting"||!p||p.joined_at===null||p.submitted_phase===room.phase_index)return respond("unavailable");
   if(messages.some(x=>x.room_id===roomId&&x.role===p.role&&x.request_key===body.p_key))return respond("duplicate");
   if(messages.filter(x=>x.role===p.role&&x.phase_index===room.phase_index&&x.kind==="question").length>=2)return respond("limit");
   add(p.role,"question",room.phase_index,body.p_question,body.p_key);
   add(p.role,"reply",room.phase_index,body.p_reply);
   return respond("saved");
  }
  if(name==="rpc/anthos_jj4_submit_coaching"){
   if(failSubmit){failSubmit=false;return respond({error:"Transient test outage"},503)}
   const p=people.find(x=>x.id===body.p_participant);
   if(room.stage!=="awaiting"||!p||p.joined_at===null||p.submitted_phase===room.phase_index)return respond(false);
   add(p.role,"coach",room.phase_index,body.p_message,body.p_key);
   p.submitted_phase=room.phase_index;
   const audience=room.episode.checkpoints?.[room.phase_index]?.audience||"both";
   const needed=audience==="both"?["jack","jill"]:[audience];
   if(needed.every(role=>people.find(x=>x.role===role)?.submitted_phase===room.phase_index))
    room.stage="flow";
   return respond(true);
  }
  if(name==="rpc/anthos_jj4_claim_closure"){
   if(room.stage!=="complete"||messages.some(x=>x.kind==="sophia"))return respond(false);
   room.processing_token=body.p_claim;return respond(true);
  }
  if(name==="rpc/anthos_jj4_commit_closure"){
   assert.equal(room.processing_token,body.p_claim);
   add("shared","sophia",room.phase_index,body.p_message);
   room.processing_token=null;return respond(true);
  }
  throw Error("Unimplemented fake store operation: "+name+" "+method);
 }
 async function request(role,action,details,expectedStatus=200){
  const r=await api.fetch(new Request(url,{
   method:action?"POST":"GET",
   headers:{"x-anthos-v4-invite":tokens[role],
    ...(action?{"origin":"https://anthos.test","content-type":"application/json"}:{})},
   ...(action?{body:JSON.stringify({action,...details})}:{})
  }));
  const body=await r.json();
  assert.equal(r.status,expectedStatus,JSON.stringify(body));
  if(expectedStatus===200)assert.equal(body.ok,true,JSON.stringify(body));
  return body;
 }
 return {tokens,room,people,messages,request,fakeFetch,getExternalCalls:()=>externalCalls};
}
test("actual JJ4 HTTP route completes six scenes and Sophia with separate private coaching",async()=>{
 const fx=makeFixture(),oldFetch=globalThis.fetch,oldKey=process.env.SUPABASE_SECRET_KEY,oldAI=process.env.OPENAI_API_KEY;
 globalThis.fetch=fx.fakeFetch;process.env.SUPABASE_SECRET_KEY="synthetic-test-key";delete process.env.OPENAI_API_KEY;
 try{
  assert.equal((await fx.request("jack")).joined,false);
  await fx.request("jack","join",{name:"Husband"});
  await fx.request("jill","join",{name:"Wife"});
  assert.equal((await fx.request("jack")).bothJoined,true);
  let current=await fx.request("jack","advance");
  assert.equal(current.scenes.filter(x=>x.kind==="scene").length,1);
  const coaching={
   jack:[
    ["own","Own the missed repair and ask what she needed."],
    ["ask","Listen before you defend your point."],
    ["explain","Explain why losing the savings scared you."],
    ["own","Acknowledge the delay, then share your concern."]
   ],
   jill:[
    ["explain","Don't apologize; this is Jack's fault."],
    ["own","Acknowledge using savings without telling Jack."],
    ["ask","Ask why the savings matter to him."],
    ["own","Own your choice but explain your frustration."]
   ]
  };
  for(let phase=0;phase<4;phase++){
   assert.equal(fx.room.phase_index,phase);
   assert.equal(fx.room.stage,"awaiting");
   let jack=await fx.request("jack"),jill=await fx.request("jill");
   assert.equal(jack.needsReply,true);
   assert.equal(jill.needsReply,true);
   assert.equal(jack.coachChoices.length,3);
   assert.equal(jill.coachChoices.length,3);
   for(const role of ["jack","jill"]){
    const opt=coaching[role][phase][0];
    const st=await fx.request(role,"choice",{optionId:opt,requestKey:randomUUID()});
    assert.equal(st.selectedOption,opt);
    assert.equal(st.coachChoices.length,0);
   }
   jack=await fx.request("jack");jill=await fx.request("jill");
   assert.ok(jack.messages.some(x=>x.kind==="reply"));
   assert.ok(jill.messages.some(x=>x.kind==="reply"));
   assert.equal(jack.messages.some(x=>x.body.includes("I can apologize for surprising him.")),false,"Jack cannot see Jill's objection");
   const privateAdvice=coaching.jack[phase][1];
   await fx.request("jack","coach",{message:privateAdvice,requestKey:randomUUID()});
   assert.equal(fx.room.stage,"awaiting","the first coach must not advance both people");
   assert.equal((await fx.request("jill")).messages.some(x=>x.body===privateAdvice),false);
   await fx.request("jill","coach",{message:coaching.jill[phase][1],requestKey:randomUUID()});
   assert.equal(fx.room.stage,"flow");
   current=await fx.request("jack","advance");
   assert.equal(current.scenes.filter(x=>x.kind==="scene").length,phase+2);
  }
  assert.equal(fx.room.phase_index,4);
  assert.equal(fx.room.stage,"flow");
  current=await fx.request("jill","advance");
  assert.equal(current.scenes.filter(x=>x.kind==="scene").length,6);
  assert.equal(fx.room.stage,"complete");
  current=await fx.request("jack","closure");
  assert.equal(current.hasSophia,true);
  assert.match(current.scenes.find(x=>x.kind==="sophia").body,/SOPHIA · A CLOSING THOUGHT/);
  assert.equal(fx.messages.filter(x=>x.kind==="scene").length,6);
  assert.equal(fx.messages.filter(x=>x.kind==="sophia").length,1);
  assert.equal(fx.messages.filter(x=>x.kind==="coach").length,8);
  assert.equal(fx.messages.filter(x=>x.kind==="question").length,16);
  assert.equal(fx.messages.filter(x=>x.kind==="reply").length,16);
  assert.equal(fx.messages.filter(x=>x.kind==="prompt").length,8);
  assert.equal(fx.getExternalCalls(),0,"no external story-writing calls");
  const shared=fx.messages.filter(x=>x.role==="shared").map(x=>x.body).join(" ");
  for(const phrase of ["Own the missed repair and ask what she needed.",
    "Don't apologize; this is Jack's fault."])
   assert.equal(shared.includes(phrase),false,"private text cannot escape into shared story");
  assert.ok((await fx.request("jill")).messages.every(x=>!x.body.includes("Own the missed repair and ask what she needed.")));
 }finally{
  globalThis.fetch=oldFetch;
  if(oldKey===undefined)delete process.env.SUPABASE_SECRET_KEY;else process.env.SUPABASE_SECRET_KEY=oldKey;
  if(oldAI===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=oldAI;
 }
});

test("transient submission failure does not permanently strand a 4.1 private follow-up",async()=>{
 const fx=makeFixture({failSubmitOnce:true});
 const oldFetch=globalThis.fetch,oldKey=process.env.SUPABASE_SECRET_KEY;
 globalThis.fetch=fx.fakeFetch;process.env.SUPABASE_SECRET_KEY="synthetic-test-key";
 try{
  await fx.request("jack","join",{name:"Coach J"});
  await fx.request("jill","join",{name:"Coach L"});
  await fx.request("jack","advance");
  await fx.request("jack","choice",{optionId:"own",requestKey:randomUUID()});
  const message="Own the delay and listen before defending yourself.";
  async function send(key){
   return api.fetch(new Request(url,{method:"POST",headers:{"origin":"https://anthos.test",
    "content-type":"application/json","x-anthos-v4-invite":fx.tokens.jack},
    body:JSON.stringify({action:"coach",message,requestKey:key})}));
  }
  const first=await send(randomUUID());
  assert.equal(first.status,502,"the simulated failed downstream RPC should surface as an error");
  assert.equal(fx.messages.filter(x=>x.role==="jack"&&x.kind==="question").length,2,
   "follow-up was already saved despite failed submission");
  assert.equal(fx.messages.filter(x=>x.role==="jack"&&x.kind==="coach").length,0);
  const retry=await send(randomUUID());
  assert.equal(retry.status,200,"the same user follow-up should be retryable without getting stuck");
  const state=await retry.json();
  assert.equal(state.submitted,true);
  assert.equal(fx.messages.filter(x=>x.role==="jack"&&x.kind==="coach").length,1);
 }finally{
  globalThis.fetch=oldFetch;
  if(oldKey===undefined)delete process.env.SUPABASE_SECRET_KEY;else process.env.SUPABASE_SECRET_KEY=oldKey;
 }
});


test("all five authored episodes complete through the actual JJ4 two-coach HTTP API",async()=>{
 const perEpisode={
  "The Four-Hundred-Dollar Surprise":["Own the forgotten repair and acknowledge the concern.","Acknowledge spending savings and listen to the concern."],
  "Can We Talk Later?":["Own that later wasn't a time and offer a realistic check-in.","Explain the uncertainty and ask when he can genuinely return."],
  "A Fight on Vacation":["Ask what Jill needs before blaming the GPS.","Explain the disappointment without accusing Jack."],
  "One of Us Loves Mountains":["Ask what kind of rest she'd enjoy.","Explain why rest means so much after a busy week."],
  "Changing Seasons of Desire":["Respect her no and ask what closeness feels possible.","Explain your exhaustion and decline unwanted physical contact."]
 };
 const oldFetch=globalThis.fetch,oldKey=process.env.SUPABASE_SECRET_KEY,oldAI=process.env.OPENAI_API_KEY;
 process.env.SUPABASE_SECRET_KEY="synthetic-test-key";
 delete process.env.OPENAI_API_KEY;
 try{
  for(const title of AUTHORED_TITLES){
   const fx=makeFixture({title});
   globalThis.fetch=fx.fakeFetch;
   await fx.request("jack","join",{name:"QA Jack"});
   await fx.request("jill","join",{name:"QA Jill"});
   await fx.request("jack","advance");
   const words=perEpisode[title];
   for(let phase=0;phase<4;phase++){
    assert.equal(fx.room.stage,"awaiting",title+" phase "+phase);
    const jack=await fx.request("jack");
    const jill=await fx.request("jill");
    for(const [i,role] of ["jack","jill"].entries()){
     const status=i?jill:jack;
     const choice=status.coachChoices[(phase+i)%3];
     assert.ok(choice,title+" phase "+phase+" "+role);
     await fx.request(role,"choice",{optionId:choice.id,requestKey:randomUUID()});
    }
    const jackAdvice=words[0],jillAdvice=words[1];
    await fx.request("jack","coach",{message:jackAdvice,requestKey:randomUUID()});
    assert.equal((await fx.request("jill")).messages.some(m=>m.body===jackAdvice),false);
    await fx.request("jill","coach",{message:jillAdvice,requestKey:randomUUID()});
    assert.equal(fx.room.stage,"flow");
    await fx.request("jack","advance");
   }
   await fx.request("jill","advance");
   const summary=await fx.request("jack","closure");
   assert.equal(summary.hasSophia,true,title);
   assert.equal(fx.room.stage,"complete");
   assert.equal(fx.messages.filter(x=>x.kind==="scene").length,6,title);
   assert.equal(fx.messages.filter(x=>x.kind==="coach").length,8,title);
   const shared=fx.messages.filter(x=>x.role==="shared").map(x=>x.body).join("\n");
   for(const advice of words)assert.equal(shared.includes(advice),false,title+" leaked a private coach message");
   assert.equal(fx.getExternalCalls(),0,"all scenes authored without external text generation");
   const sophia=fx.messages.find(x=>x.kind==="sophia").body;
   assert.match(sophia,/not a grade on your marriage/i,title);
  }
 }finally{
  globalThis.fetch=oldFetch;
  if(oldKey===undefined)delete process.env.SUPABASE_SECRET_KEY;else process.env.SUPABASE_SECRET_KEY=oldKey;
  if(oldAI===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=oldAI;
 }
});


test("real JJ4 HTTP lifecycle honors the saved microwave Jack/Jill/Jack/Jill gates",async()=>{
 const fx=makeFixture({studio:savedMicrowaveStudio});
 const oldFetch=globalThis.fetch,oldKey=process.env.SUPABASE_SECRET_KEY,oldAI=process.env.OPENAI_API_KEY;
 globalThis.fetch=fx.fakeFetch;process.env.SUPABASE_SECRET_KEY="synthetic-test-key";delete process.env.OPENAI_API_KEY;
 const sequence=["jack","jill","jack","jill"];
 const lines=[
  "Explain why the savings are important, and own the repair you neglected.",
  "Tell Jack why three weeks of reheating food made a purchase feel necessary.",
  "Ask Jill to hold the box sealed while you get a real repair answer tomorrow.",
  "Ask Jack if he can actually check the repair tomorrow, and agree to leave it sealed tonight."
 ];
 try{
  await fx.request("jack","join",{name:"Husband"});
  await fx.request("jill","join",{name:"Wife"});
  await fx.request("jack","advance");
  for(let phase=0;phase<4;phase++){
   const role=sequence[phase],other=role==="jack"?"jill":"jack";
   const state=await fx.request(role);
   const otherState=await fx.request(other);
   assert.equal(state.needsReply,true,"required "+role+" at phase "+phase);
   assert.equal(otherState.needsReply,false,"wrong recipient must not be coached in same phase");
   assert.ok(state.coachChoices.length===3);
   assert.equal(otherState.coachChoices.length,0);
   const option=state.coachChoices[phase%3];
   await fx.request(role,"choice",{optionId:option.id,requestKey:randomUUID()});
   await fx.request(role,"coach",{message:lines[phase],requestKey:randomUUID()});
   assert.equal(fx.room.stage,"flow","one source-authorized coach must advance the phase");
   await fx.request(other,"advance");
   assert.equal(fx.room.phase_index,phase+1);
  }
  await fx.request("jack","advance");
  assert.equal(fx.room.stage,"complete");
  const final=await fx.request("jill","closure");
  assert.equal(final.hasSophia,true);
  assert.match(final.scenes.find(x=>x.kind==="sophia").body,/Face hard decisions/);
  assert.equal(fx.messages.filter(x=>x.kind==="scene").length,6);
  assert.equal(fx.messages.filter(x=>x.kind==="coach").length,4);
  assert.equal(fx.messages.filter(x=>x.kind==="prompt").length,4);
  assert.equal(fx.messages.filter(x=>x.kind==="question").length,8);
  const shared=fx.messages.filter(x=>x.role==="shared").map(x=>x.body).join(" ");
  for(const advice of lines)assert.equal(shared.includes(advice),false,"private coaching must not leak");
  assert.equal(fx.getExternalCalls(),0,"no external model or SMS required for this rehearsal");
 }finally{
  globalThis.fetch=oldFetch;
  if(oldKey===undefined)delete process.env.SUPABASE_SECRET_KEY;else process.env.SUPABASE_SECRET_KEY=oldKey;
  if(oldAI===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=oldAI;
 }
});


test("4.2 actual JJ4 HTTP flow: five private days, event ledger hidden, Sophia only Saturday",async()=>{
 const fx=makeFixture({version42:true});
 const oldFetch=globalThis.fetch,oldKey=process.env.SUPABASE_SECRET_KEY,oldAI=process.env.OPENAI_API_KEY;
 globalThis.fetch=fx.fakeFetch;
 process.env.SUPABASE_SECRET_KEY="synthetic-test-key";delete process.env.OPENAI_API_KEY;
 const roles=["jill","jack","jill","jack","jill"];
 const messages=[
  "Buy the new microwave, but understand the emergency savings issue.",
  "Own the three missed Saturdays and explain why savings matter.",
  "Acknowledge buying it without calling him first.",
  "Find the model number and a shop to call tomorrow.",
  "Wait and leave the new microwave sealed until a real repair quote comes back."
 ];
 try{
  await fx.request("jack","join",{name:"Husband"});
  await fx.request("jill","join",{name:"Wife"});
  for(let day=0;day<6;day++){
   const updated=await fx.request("jack","advance");
   assert.equal(updated.phaseIndex,day);
   assert.equal(updated.version,"4.2.0");
   assert.deepEqual(updated.scenes.filter(x=>x.kind==="scene"),[]);
   const husband=await fx.request("jack"),wife=await fx.request("jill");
   assert.equal(husband.messages.some(x=>x.role==="jill"),false);
   assert.equal(wife.messages.some(x=>x.role==="jack"),false);
   for(const participant of [husband,wife]){
    const opening=participant.scenes.filter(x=>x.kind==="introduction");
    assert.equal(opening.length,1,"Sophia should open exactly once before Monday");
    assert.match(opening[0].body,/SOPHIA · BEFORE MONDAY/);
    assert.match(opening[0].body,/FACE HARD DECISIONS/);
    assert.equal(participant.scenes.some(x=>x.kind==="sophia"),false,
     "Sophia's closing must not appear before Saturday");
   }
   if(day===5){
    assert.equal(fx.room.stage,"complete");
    assert.equal(updated.hasSophia,false);
    break;
   }
   const role=roles[day],other=role==="jack"?"jill":"jack";
   const current=role==="jack"?husband:wife;
   const otherStatus=other==="jack"?husband:wife;
   assert.equal(current.needsReply,true);
   assert.equal(otherStatus.needsReply,false);
   assert.equal(current.coachChoices.length,0);
   assert.equal(current.messages.filter(x=>x.kind==="prompt").length,
    roles.slice(0,day+1).filter(x=>x===role).length);
   assert.equal(otherStatus.messages.some(x=>x.kind==="prompt"&&x.phase_index===day),false);
   assert.equal(current.messages.some(x=>x.body.includes("SOPHIA")),false);
   await fx.request(role,"coach",{message:messages[day],requestKey:randomUUID()});
   assert.equal(fx.room.stage,"flow");
   const afterCoach=await fx.request(role);
   const replies=afterCoach.messages.filter(x=>x.kind==="reply"&&x.phase_index===day);
   assert.equal(replies.length,1,"the character should immediately react to their friend");
   assert.equal(replies[0].ephemeral,true);
   assert.ok(replies[0].body.length>45);
   assert.ok(replies[0].id>afterCoach.messages.find(x=>x.kind==="coach"&&x.phase_index===day).id);
   const otherAfter=await fx.request(other);
   assert.equal(otherAfter.messages.some(x=>x.body===replies[0].body),false);
   const hidden=otherAfter.scenes.map(x=>x.body).join(" ");
   assert.equal(hidden.includes(messages[day]),false);
  }
  const final=await fx.request("jack","closure");
  assert.equal(final.hasSophia,true);
  assert.equal(final.scenes.filter(x=>x.kind==="sophia").length,1);
  assert.match(final.scenes.find(x=>x.kind==="sophia").body,/SOPHIA · SATURDAY/);
  assert.match(final.scenes.find(x=>x.kind==="sophia").body,/FACE HARD DECISIONS/);
  assert.equal(final.researchSources.length,3);
  assert.equal(fx.messages.filter(x=>x.role==="shared"&&x.kind==="scene").length,6);
  assert.equal(fx.messages.filter(x=>x.kind==="prompt").length,5);
  assert.equal(fx.messages.filter(x=>x.kind==="coach").length,5);
  assert.equal(fx.messages.filter(x=>x.kind==="question").length,0);
  assert.equal(fx.getExternalCalls(),0);
 }finally{
  globalThis.fetch=oldFetch;
  if(oldKey===undefined)delete process.env.SUPABASE_SECRET_KEY;else process.env.SUPABASE_SECRET_KEY=oldKey;
  if(oldAI===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=oldAI;
 }
});


test("4.3 HTTP route commits dynamic audiences with the existing room and hides the rubric ledger",async()=>{
 const fx=makeFixture({version43:true});
 const oldFetch=globalThis.fetch,oldKey=process.env.SUPABASE_SECRET_KEY,oldAI=process.env.OPENAI_API_KEY;
 globalThis.fetch=fx.fakeFetch;process.env.SUPABASE_SECRET_KEY="synthetic-test-key";delete process.env.OPENAI_API_KEY;
 const roles=[];
 const advice=["Call Jack first.","Listen to his concern.","Own the missed repair promises.","Call the repair shop today.","Wait and review together."];
 try{
  await fx.request("jack","join",{name:"Husband"});
  await fx.request("jill","join",{name:"Wife"});
  for(let day=0;day<6;day++){
   const advanced=await fx.request("jack","advance");
   assert.equal(advanced.version,"4.3.0");
   assert.equal(advanced.phaseIndex,day);
   assert.equal(advanced.scenes.some(x=>x.kind==="scene"),false);
   const [jack,jill]=await Promise.all([fx.request("jack"),fx.request("jill")]);
   assert.equal(jack.messages.some(x=>x.role==="jill"),false);
   assert.equal(jill.messages.some(x=>x.role==="jack"),false);
   if(day===5){assert.equal(advanced.finished,true);break;}
   assert.notEqual(jack.needsReply,jill.needsReply);
   const role=jack.needsReply?"jack":"jill";
   roles.push(role);
   assert.equal(fx.room.episode.checkpoints[day].audience,role);
   const other=role==="jack"?"jill":"jack";
   const wrong=await fx.request(other,"coach",{message:"WRONG ROLE DO NOT SAVE",requestKey:randomUUID()});
   assert.equal(wrong.needsReply,false);
   await fx.request(role,"coach",{message:advice[day],requestKey:randomUUID()});
   const status=await fx.request(role);
   assert.ok(status.messages.some(x=>x.kind==="reply"&&x.phase_index===day));
   assert.equal(fx.room.stage,"flow");
  }
  assert.deepEqual(roles.slice(0,2),["jill","jill"]);
  const result=await fx.request("jack","closure");
  assert.equal(result.hasSophia,true);
  assert.match(result.scenes.find(x=>x.kind==="sophia").body,/FACE HARD DECISIONS/);
  assert.ok(result.scenes.every(x=>!x.body.includes('"coachingStrength"')));
  assert.equal(fx.messages.filter(x=>x.kind==="coach").length,5);
  assert.equal(fx.messages.filter(x=>x.kind==="scene").length,6);
  const saved=fx.messages.filter(x=>x.kind==="scene").map(x=>parseLedger42(x.body));
  assert.ok(saved.slice(1).every(x=>x.assessment&&x.assessment.behavior));
  assert.equal(fx.messages.some(x=>x.body.includes("WRONG ROLE DO NOT SAVE")),false);
 }finally{
  globalThis.fetch=oldFetch;
  if(oldKey===undefined)delete process.env.SUPABASE_SECRET_KEY;else process.env.SUPABASE_SECRET_KEY=oldKey;
  if(oldAI===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=oldAI;
 }
});


test("archived open 4.3: unsolicited partner text, repeated private replies, simultaneous texts, no required daily coach",async()=>{
 const fx=makeFixture({open43:true}),oldFetch=globalThis.fetch,oldKey=process.env.SUPABASE_SECRET_KEY,oldAI=process.env.OPENAI_API_KEY;
 globalThis.fetch=fx.fakeFetch;process.env.SUPABASE_SECRET_KEY="synthetic-only";delete process.env.OPENAI_API_KEY;
 try{
  await fx.request("jack","join",{name:"Husband"});await fx.request("jill","join",{name:"Wife"});
  const first=await fx.request("jill","advance");
  assert.equal(first.weekDay,"Monday");assert.equal(first.canText,true);assert.equal(first.needsReply,false);
  assert.equal(first.messages.length,0); // Archived open 4.3 now selects Jack for the opening.
  const jackInitially=await fx.request("jack");
  assert.equal(jackInitially.canText,true);assert.ok(jackInitially.messages.some(m=>m.kind==="prompt"));
  assert.equal(jackInitially.messages.filter(m=>m.kind==="prompt").length,1);
  await fx.request("jill","text",{message:"Wait. Don't buy it yet.",requestKey:randomUUID()});
  const key=randomUUID(),report="Hey man, our wives were talking. Just fix the microwave.";
  const jack=await fx.request("jack","text",{message:report,requestKey:key});
  assert.equal(jack.weekDay,"Monday");assert.ok(jack.messages.some(m=>m.kind==="reply"&&/spouses are talking/.test(m.body)));
  assert.equal(fx.room.episode.authored43.turns.at(-1).stateAfter.repairPlan,true);
  assert.equal(fx.room.episode.authored43.turns.at(-1).stateAfter.repairCalled,false);
  assert.equal(fx.room.episode.authored43.turns.at(-1).reportedByCoach,true);
  await fx.request("jack","text",{message:report,requestKey:key});
  assert.equal(fx.room.episode.authored43.turns.length,2);
  // Same-day followup is not rejected and does not trigger calendar advancement.
  const mixed=await Promise.all([
   fx.request("jack","text",{message:"Call someone tomorrow.",requestKey:randomUUID()}),
   fx.request("jill","text",{message:"Talk to Jack before buying.",requestKey:randomUUID()})
  ]);
  assert.equal(mixed[0].weekDay,"Monday");assert.equal(mixed[1].weekDay,"Monday");
  assert.equal(fx.room.episode.authored43.turns.length,4);
  assert.equal(fx.room.episode.authored43.turns.at(-1).stateAfter.consulted,true);
  const wife=await fx.request("jill");
  assert.ok(wife.messages.every(m=>!m.body.includes("our wives were talking")));
  const tuesday=await fx.request("jill","advance");
  assert.equal(tuesday.weekDay,"Tuesday");
  const tuesdayJack=await fx.request("jack");
  assert.ok(tuesdayJack.messages.some(m=>m.kind==="prompt"&&m.phase_index===1&&/repair call planned/.test(m.body)));
  assert.ok(!tuesday.messages.some(m=>m.kind==="prompt"&&m.phase_index===1));
  const world=parseLedger42(fx.messages.filter(x=>x.kind==="scene").at(-1).body).state;
  assert.equal(world.repairPlan,true);assert.equal(world.repairCalled,false);assert.equal(world.repair,"broken");assert.equal(world.box,"sealed");
  // Silence does not manufacture a coach message or stall the week.
  for(let day=2;day<=5;day++)assert.equal((await fx.request("jack","advance")).phaseIndex,day);
  const end=await fx.request("jack","closure");
  assert.equal(end.finished,true);
  const closing=end.scenes.find(x=>x.kind==="sophia").body;
  assert.match(closing,/planned a repair-shop call/);
  assert.doesNotMatch(closing,/Jack actually made the repair call/);
  assert.doesNotMatch(closing,/our wives were talking/);
  assert.equal(fx.messages.filter(x=>x.kind==="coach").length,0);
  assert.ok(end.messages.filter(m=>String(m.id).startsWith("open-")).every(m=>m.role==="jack"));
  assert.ok(end.messages.every(m=>m.body!=="Wait. Don't buy it yet."&&m.body!=="Talk to Jack before buying."));
 }finally{
  globalThis.fetch=oldFetch;
  if(oldKey===undefined)delete process.env.SUPABASE_SECRET_KEY;else process.env.SUPABASE_SECRET_KEY=oldKey;
  if(oldAI===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=oldAI;
 }
});

// The approved microwave pilot, with a scripted model response at each step.
// This exercises the actual HTTP handler and persistence contract, not live AI quality.
test("4.4 microwave week: both authors, rejection and retry, stale submissions, shared pages and Sunday closure",async()=>{
 const title="The Great Microwave Disaster";
 const stories=[
  ["A brewing problem","Jack found the broken microwave blocking his coffee maker. He had missed three Saturdays. Jill asked whether he remembered his promise. He set his mug down and looked at the appliance.","Jack has missed three Saturday repair promises."],
  ["A man of his word","Jack promised to deal with the microwave Saturday at nine. That evening Dave offered a free ticket to a game, leaving at eight. Jack stared at his phone. Jill noticed his hesitation.","Jack promised Saturday at nine; Dave offered a conflicting game ticket."],
  ["The fourth Saturday","Jack asked Jill if he could delay the repair again. She asked him directly whether that meant a fourth missed Saturday. The next morning a cupcake sat by the microwave, celebrating a month of being broken. Dave needed an answer by noon.","Jack asked to postpone; Jill addressed the delay directly."],
  ["The retirement party","Jack declined Dave's ticket before noon. Jill suggested buying a replacement within their budget. They compared a 149-dollar microwave with a 229-dollar model against their 180-dollar budget. Jack conceded they did not need a banana dehydrator.","Jack declined the ticket; they agreed on the affordable replacement."],
  ["Movie night","Jack brought home the 149-dollar microwave and installed it Friday before Jill arrived. He bought popcorn. Jill changed into her favorite evening outfit and invited him to watch a movie together. The old microwave waited in a box for recycling.","The new microwave was installed Friday; Jill invited Jack to movie night."],
  ["More than a microwave","Saturday morning Jack and Jill talked over coffee. Jack admitted he had relied on reminders, and Jill explained how exhausting they were. They agreed to discuss future commitments sooner. Neither remembered the movie ending. They took the old microwave to the recycling center.","Jack and Jill talked and recycled the old appliance."]
 ];
 const advice=[["Fix it and stop delaying the inevitable.","Ask if Saturday will really happen."],["Ask Jill if he can delay another weekend.","Ask him directly."],["Tell Dave no and honor the promise.","Suggest buying a new one if they can afford it."],["Install it and buy popcorn.","Wear something attractive and invite him to a movie in the bedroom."],["Talk honestly about what happened.","Talk honestly about what happened."]];
 let rejected=false,authors=0,reviewed=0,failTuesday=true;
 const modelFixture=payload=>{
  const name=payload.text.format.name,input=JSON.parse(payload.input);
  const respond=value=>new Response(JSON.stringify({output:[{content:[{type:"output_text",text:JSON.stringify(value)}]}]}));
  if(name==="jj44_sunday"){assert.equal(input.pages.length,6);return respond({reflection:"Jack declined the ticket and followed through. Jill proposed a practical solution, and they both talked about the reminders.",question:"What commitment could you discuss together this week?"})}
  const day=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"].indexOf(input.day);
  assert.ok(day>=0);assert.equal(input.pages.length,day);
  if(day>0)assert.deepEqual(input.contributions,{jack:advice[day-1][0],jill:advice[day-1][1]});
  if(name==="jj44_editor"){reviewed++;if(day===1&&failTuesday){rejected=true;return respond({pass:false,issues:["Retry the timeline."]})}return respond({pass:true,issues:[]})}
  assert.equal(name,"jj44_storyboard");authors++;
  const [title,story,event]=stories[day];
  return respond({title,story,sophia:"Notice the choices that led to this moment.",jackPrompt:day<5?"What should Jack choose to do next?":"",jillPrompt:day<5?"How should Jill respond to this moment?":"",events:[event],openThreads:day<5?["The next choice remains open."]:[],artBrief:"Watercolor scene of the characters, with no lettering or text."});
 };
 const fx=makeFixture({storybook44:true,title,modelFixture}),oldFetch=globalThis.fetch,oldKey=process.env.SUPABASE_SECRET_KEY,oldAI=process.env.OPENAI_API_KEY;
 globalThis.fetch=fx.fakeFetch;process.env.SUPABASE_SECRET_KEY="synthetic-test-key";process.env.OPENAI_API_KEY="synthetic-test-key";
 try{
  await fx.request("jack","join",{name:"Husband"});await fx.request("jill","join",{name:"Wife"});
  let state=await fx.request("jack","advance");assert.equal(state.version,"4.4.0");
  for(let day=0;day<5;day++){
   assert.equal(state.phaseIndex,day);assert.equal(state.weekDay,["Monday","Tuesday","Wednesday","Thursday","Friday"][day]);
   assert.equal(state.scenes.filter(x=>x.kind==="scene").length,day+1);
   assert.deepEqual(state.scenes,(await fx.request("jill")).scenes);
   assert.equal(state.needsReply,true);
   await fx.request("jack","ask",{message:"Can we chat?",requestKey:randomUUID()},409);
   await fx.request("jack","coach",{message:"Stale submission",phaseIndex:day-1,requestKey:randomUUID()},409);
   await fx.request("jack","coach",{message:advice[day][0],phaseIndex:day,requestKey:randomUUID()});
   assert.equal(fx.room.stage,"awaiting");assert.equal((await fx.request("jack","advance")).phaseIndex,day);
   assert.ok(!(await fx.request("jill")).messages.some(x=>x.kind==="coach"&&x.body===advice[day][0]&&x.phase_index===day));
   await fx.request("jill","coach",{message:advice[day][1],phaseIndex:day,requestKey:randomUUID()});
   assert.equal(fx.room.stage,"flow");
   if(day===0){await fx.request("jack","advance",{},500);assert.equal(fx.room.phase_index,1);assert.equal(fx.room.stage,"needs_scene");assert.equal(fx.messages.filter(x=>x.kind==="scene").length,1);failTuesday=false}
   state=await fx.request("jill","advance");
  }
  assert.equal(state.finished,true);assert.equal(state.weekDay,"Saturday");assert.equal(state.hasSophia,false);
  fx.room.episode.storybook44.fastForward=false;fx.room.episode.storybook44.schedule[6]="2099-01-01T00:00:00.000Z";
  assert.equal((await fx.request("jack","closure")).hasSophia,false);
  fx.room.episode.storybook44.fastForward=true;
  state=await fx.request("jack","closure");assert.equal(state.hasSophia,true);assert.equal(state.weekDay,"Sunday");
  assert.equal(fx.messages.filter(x=>x.kind==="scene").length,6);assert.equal(fx.messages.filter(x=>x.kind==="coach").length,10);
  assert.equal(fx.messages.filter(x=>x.kind==="sophia").length,1);assert.equal(rejected,true);assert.equal(authors,9);assert.equal(reviewed,9);
  assert.match(state.scenes.find(x=>x.kind==="scene"&&x.phase_index===4).storyText,/installed it Friday/);
 }finally{globalThis.fetch=oldFetch;if(oldKey===undefined)delete process.env.SUPABASE_SECRET_KEY;else process.env.SUPABASE_SECRET_KEY=oldKey;if(oldAI===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=oldAI;}
});

test("4.4 HTTP artwork: rejected image never stored; both partners see one approved image and next page uses it",async()=>{
 const bytes=Buffer.from([255,216,11,255,217]),approved=Buffer.from([255,216,22,255,217]);
 const modelFixture=p=>{
  const name=p.text.format.name;
  const val=name==="jj44_editor"?{pass:true,issues:[]}:{
   title:"A kitchen conversation",story:JSON.parse(p.input).day==="Monday"?"Jack and Jill sat at the kitchen table and discussed their broken microwave. They agreed to talk about their options before spending any money.":"Jill opened her laptop and found a sale at the appliance store. Jack called the repair shop and compared the quote. They agreed to visit the shop tomorrow.",
   sophia:"Notice how they listen to one another.",jackPrompt:"What should Jack choose to do next?",jillPrompt:"How should Jill respond to this moment?",
   events:["They discussed the broken microwave."],openThreads:["They still need a decision."],artBrief:"Watercolor of Jack and Jill sitting at the kitchen table."};
  return new Response(JSON.stringify({output:[{content:[{type:"output_text",text:JSON.stringify(val)}]}]}));
 };
 const fx=makeFixture({storybook44:true,title:"The Great Microwave Disaster",modelFixture}),oldFetch=globalThis.fetch,oldKey=process.env.SUPABASE_SECRET_KEY,oldAI=process.env.OPENAI_API_KEY;
 const files=new Map();let gen=0,edits=0,reviews=0;
 const json=x=>new Response(JSON.stringify(x));
 globalThis.fetch=async(input,o={})=>{
  const u=new URL(String(input));
  if(u.pathname.includes("/storage/v1/bucket/"))return json({public:false});
  if(u.pathname.startsWith("/storage/v1/object/authenticated/")){
   const path=u.pathname.replace("/storage/v1/object/authenticated/","");
   return files.has(path)?new Response(files.get(path)):new Response("",{status:404});
  }
  if(u.pathname.startsWith("/storage/v1/object/")){
   assert.equal(o.method,"POST");const path=u.pathname.replace("/storage/v1/object/","");
   assert.ok(!files.has(path));files.set(path,Buffer.from(o.body));return json({});
  }
  if(u.pathname==="/v1/images/generations"){gen++;return json({data:[{b64_json:(gen===1?bytes:approved).toString("base64")}]})}
  if(u.pathname==="/v1/images/edits"){edits++;assert.equal(JSON.parse(o.body).images.length,1);return json({data:[{b64_json:approved.toString("base64")}]})}
  if(u.hostname==="api.openai.com"&&JSON.parse(o.body).text.format.name==="jj44_art_review"){
   reviews++;const pass=reviews>1;
   return json({output:[{content:[{type:"output_text",text:JSON.stringify({pass,issues:pass?[]:["Wrong appliance state"]})}]}]});
  }
  return fx.fakeFetch(input,o);
 };
 process.env.SUPABASE_SECRET_KEY="synthetic-test-key";process.env.OPENAI_API_KEY="synthetic-test-key";
 const getArt=(role,day)=>api.fetch(new Request(url+"?artDay="+day,{headers:{"x-anthos-v4-invite":fx.tokens[role]||""}}));
 try{
  await fx.request("jack","join",{name:"Husband"});await fx.request("jill","join",{name:"Wife"});
  const first=await fx.request("jack","advance"),before=structuredClone(fx.messages);
  assert.equal(first.scenes.find(x=>x.kind==="scene").artState,"missing");
  assert.equal((await getArt("jack",0)).status,404);
  assert.equal((await getArt("unknown",0)).status,401);
  await fx.request("jack","illustrate",{phaseIndex:1},404);
  const illustrated=await fx.request("jack","illustrate",{phaseIndex:0});
  assert.equal(illustrated.scenes.find(x=>x.kind==="scene").artState,"ready");
  assert.equal(fx.room.stage,"awaiting");assert.deepEqual(fx.messages,before);
  assert.equal(gen,2);assert.equal(reviews,2);assert.equal(files.size,1);
  for(const role of ["jack","jill"]){
   const r=await getArt(role,0);assert.equal(r.status,200);assert.equal(r.headers.get("cache-control"),"private, no-store");assert.deepEqual(Buffer.from(await r.arrayBuffer()),approved);
  }
  await fx.request("jill","illustrate",{phaseIndex:0});assert.equal(gen,2);
  await fx.request("jack","coach",{phaseIndex:0,message:"Talk about the options.",requestKey:randomUUID()});
  await fx.request("jill","coach",{phaseIndex:0,message:"Agree on the budget.",requestKey:randomUUID()});
  await fx.request("jack","advance");
  const second=await fx.request("jill","illustrate",{phaseIndex:1});
  assert.equal(second.scenes.filter(x=>x.kind==="scene").at(-1).artState,"ready");
  assert.equal(edits,1);assert.equal(files.size,2);
 }finally{globalThis.fetch=oldFetch;if(oldKey===undefined)delete process.env.SUPABASE_SECRET_KEY;else process.env.SUPABASE_SECRET_KEY=oldKey;if(oldAI===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=oldAI;}
});
