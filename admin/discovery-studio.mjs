import {survey} from "../discovery/survey.mjs";
const $=id=>document.getElementById(id);
const e=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const clone=x=>JSON.parse(JSON.stringify(x));
const sections=["Relationship discovery","Shared accomplishments","Adventure preferences","Scheduling & logistics","Shared reveal","Quality audit","User stats"];
const labels=["Question purpose and wording","Neutral answer choices","Constructive reveal prompts","Useful and manageable shared tasks","Adventure constraints and privacy","Mobile review"];
const defaultScheduling={availability:"Select potential dates",childcare:"Childcare arrangements",notes:"Special considerations"};
let draft=null,checks=new Set(),petals=[],authored=[],history=[],selected="money-stewardship",index=0,section=0,revision=0,dirty=false,busy=false,loaded=false,epoch=0;
function status(s){$("discoveryStatus").textContent=s}
function controls(){
 $("discoverySave").disabled=busy||!draft||!dirty||!loaded;
 $("discoveryExport").disabled=!draft||busy;
 $("discoveryReset").disabled=busy||!draft;
 $("discoveryPetal").disabled=busy;
 $("discoveryHistory").disabled=busy||!history.length;
}
function changed(clear=true){if(clear)checks.clear();dirty=true;status("Unsaved changes · click Save draft");controls();preview()}
function button(text,fn,cls="button"){const b=e("button",text,cls);b.type="button";b.onclick=fn;return b}
function field(parent,label,value,onchange,multi=false){const l=e("label",label);const input=e(multi?"textarea":"input");if(!multi)input.type="text";else input.rows=3;input.value=value??"";input.disabled=busy;l.append(input);parent.append(l);input.addEventListener("input",()=>{onchange(input.value);changed()});}
function listField(parent,label,values,set){field(parent,label,values.join("\n"),v=>set(v.split("\n").map(s=>s.trim()).filter(Boolean)),true)}
function preview(){
 const box=$("discoveryPreview");box.replaceChildren(e("div","ANTHOS · WEEK 1 / DISCOVERY","eyebrow"));
 if(!draft){box.append(e("p","No survey authored for this petal yet.","soft-text"));return}
 if(section===4){const q=draft.questions[index];box.append(e("h3",q.title||"Untitled survey topic","mini-title"));for(const [name,own,pred] of [["Spouse A",1,0],["Spouse B",0,2]]){const card=e("div",undefined,"discovery-answer");card.append(e("strong",name+" chose"),e("p",q.options[own]||"—"),e("small","Partner predicted: "+(q.options[pred]||"—")));box.append(card)}box.append(e("p","Sophia: "+(q.reflection||"—")),e("small","Fictional comparison only · requires both approvals."));return}
 if(section===1||section===2||section===3){const values=section===1?draft.taskOptions:section===2?draft.adventureOptions:Object.values(draft.scheduling);box.append(e("h3",sections[section],"mini-title"));for(const v of values)box.append(e("div",v||"—","discovery-answer"));return}
 const q=draft.questions[index];box.append(e("h3",q.prompt||"Question not written","mini-title"),e("small","What would you choose?"));for(const v of q.options)box.append(e("div",v||"—","discovery-answer"));box.append(e("small","What do you think your spouse would choose?"));for(const v of q.options)box.append(e("div",v||"—","discovery-answer"));
}
function blankDraft(p){
 if(p.slug==="money-stewardship")return {...clone(survey),scheduling:{...defaultScheduling}};
 return {version:p.slug+"-draft",title:p.name,status:"draft",questions:Array.from({length:8},(_,i)=>({id:"question-"+(i+1),title:"",prompt:"",options:["","","",""],purpose:"",reflection:""})),taskOptions:[],adventureOptions:[],budgets:[],durations:[],scheduling:{...defaultScheduling}};
}
function render(){
 const nav=$("discoverySections");nav.replaceChildren();sections.forEach((s,i)=>{const b=button(s,()=>{section=i;render()});b.setAttribute("aria-pressed",String(i===section));b.disabled=busy;nav.append(b)});
 const box=$("discoveryEditor");box.replaceChildren();const p=petals.find(p=>p.slug===selected);$("discoveryTitle").textContent=p?.name||"Discovery Studio";
 if(!draft){box.append(e("h3",loaded?"Not authored yet":"Survey library","mini-title"),e("p",loaded?"Create an empty draft for this petal. Nothing is published automatically.":"Load the stored survey library to begin.","soft-text"));if(loaded&&p)box.append(button("Create draft",()=>{draft=blankDraft(p);index=0;checks.clear();changed();render()},"button primary"));preview();controls();return}
 if(section===0||section===4){const selector=e("select");selector.setAttribute("aria-label","Survey topic");draft.questions.forEach((q,i)=>{const o=e("option",String(i+1).padStart(2,"0")+" · "+(q.title||"Untitled question"));o.value=String(i);selector.append(o)});selector.value=String(index);selector.disabled=busy;selector.onchange=()=>{index=Number(selector.value);render()};box.append(selector);const q=draft.questions[index];if(section===0){field(box,"Survey topic",q.title,v=>q.title=v);field(box,"Question",q.prompt,v=>q.prompt=v,true);q.options.forEach((v,i)=>field(box,"Answer "+(i+1),v,n=>q.options[i]=n));field(box,"Purpose / Sophia handoff",q.purpose,v=>q.purpose=v,true);box.append(e("p","Each relationship question offers an optional spouse prediction.","soft-text"))}else{field(box,"Sophia conversation starter",q.reflection,v=>q.reflection=v,true);box.append(e("p","Fictional preview only. The live reveal must require both spouses’ permission.","soft-text"))}}
 if(section===1){listField(box,"Themed task suggestions (one per line)",draft.taskOptions,v=>draft.taskOptions=v);box.append(e("p","Actual tasks require joint approval before scheduling.","soft-text"))}
 if(section===2){listField(box,"Adventure styles (one per line)",draft.adventureOptions,v=>draft.adventureOptions=v);listField(box,"Budget ceilings in dollars",draft.budgets.map(String),v=>draft.budgets=v.map(Number));listField(box,"Duration options in hours",draft.durations.map(String),v=>draft.durations=v.map(Number));box.append(e("p","Paraclete uses conservative shared limits until both spouses agree.","soft-text"))}
 if(section===3){field(box,"Availability prompt",draft.scheduling.availability,v=>draft.scheduling.availability=v,true);field(box,"Childcare prompt",draft.scheduling.childcare,v=>draft.scheduling.childcare=v,true);field(box,"Special considerations prompt",draft.scheduling.notes,v=>draft.scheduling.notes=v,true);box.append(e("p","Live calendar and scheduling are not connected.","soft-text"))}
 if(section===5){for(const v of labels){const l=e("label",undefined,"discovery-check");const c=e("input");c.type="checkbox";c.disabled=busy;c.checked=checks.has(v);c.onchange=()=>{c.checked?checks.add(v):checks.delete(v);changed(false)};l.append(c,document.createTextNode(v));box.append(l)}box.append(e("p","Checks are saved with the draft revision. Editing content resets the checklist. Publication remains disabled.","soft-text"))}
 if(section===6){box.append(e("h3","User statistics","mini-title"),e("p","Private pilot completion is shown in the Couple pilot controls below; general customer publishing remains disabled."))}
 preview();controls();
}
function renderSelectors(){const s=$("discoveryPetal");s.replaceChildren();for(const p of petals){const o=e("option",p.name+(authored.includes(p.slug)?" · Draft":" · Not authored"));o.value=p.slug;s.append(o)}s.value=selected;const h=$("discoveryHistory");h.replaceChildren(e("option","Revision history"));h.firstChild.value="";for(const item of history){const o=e("option","Revision "+item.revision+" · "+new Date(item.created_at).toLocaleString());o.value=String(item.revision);h.append(o)}}
async function request(path,body){const res=await fetch(path,{credentials:"same-origin",cache:"no-store",...(body?{method:"POST",headers:{"Content-Type":"application/json","X-Threefold-Admin":"1"},body:JSON.stringify(body)}:{})});const data=await res.json();if(!res.ok||!data.ok)throw Error(data.error||"Discovery request failed.");return data}
function adopt(record){draft=record?clone(record.draft):null;if(draft)draft.scheduling={...defaultScheduling,...draft.scheduling};checks=new Set(record?.editorial_checks||[]);revision=record?.revision||0;dirty=false;index=0}
async function load(petal=selected,restore=null){
 if(busy)return;const ticket=++epoch;busy=true;render();status("Loading saved survey…");
 try{const d=await request("/api/admin?view=discovery-studio&petal="+encodeURIComponent(petal)+(restore?"&revision="+encodeURIComponent(restore):""));if(ticket!==epoch)return;
 selected=petal;petals=d.petals;authored=d.authored;history=d.history;loaded=true;adopt(d.record);
 if(restore){if(!d.record)throw Error("Revision not found.");revision=history[0]?.revision||0;dirty=true;status("Revision "+restore+" restored into an unsaved draft. Save to create a new revision.");}
 else status(d.record?"Saved revision "+revision+" · "+new Date(d.record.created_at).toLocaleString():"No saved draft yet");
 renderSelectors();
 }catch(err){if(ticket===epoch)status(err.message+" · no changes saved.");}
 finally{if(ticket===epoch){busy=false;render()}}
}
async function save(){
 if(busy||!draft||!dirty||!loaded)return;const ticket=++epoch;busy=true;render();status("Saving to Supabase…");
 try{const data=await request("/api/admin",{action:"discovery-save",petal:selected,expectedRevision:revision,draft,checks:[...checks]});if(ticket!==epoch)return;const oldIndex=index;adopt(data.record);index=oldIndex;history=data.history;if(!authored.includes(selected))authored.push(selected);renderSelectors();status("Saved revision "+revision+" · "+new Date(data.record.created_at).toLocaleString());}
 catch(err){if(ticket===epoch)status("Save failed: "+err.message+" · edits retained. Export a backup if needed.");}
 finally{if(ticket===epoch){busy=false;render()}}
}
function canDiscard(){return !dirty||window.confirm("Discard unsaved changes? Your last saved revision will remain in Supabase.")}
function start(){
 if(!$("discoveryEditor"))return;
 $("discoveryPetal").onchange=ev=>{const next=ev.target.value;ev.target.value=selected;if(canDiscard())load(next)};
 $("discoveryHistory").onchange=ev=>{const v=ev.target.value;ev.target.value="";if(v&&canDiscard())load(selected,v)};
 $("discoverySave").onclick=save;
 $("discoveryExport").onclick=()=>{if(!draft)return;const url=URL.createObjectURL(new Blob([JSON.stringify({...draft,editorialChecks:[...checks],status:"draft"},null,2)],{type:"application/json"}));const a=e("a");a.href=url;a.download="anthos-"+selected+"-draft.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status(dirty?"Draft exported · unsaved changes remain":"Saved draft exported")};
 $("discoveryReset").onclick=()=>{if(canDiscard())load(selected)};
 document.querySelector('[data-studio-tab="discovery"]').addEventListener("click",()=>{if(!loaded)load();else render()});
 document.addEventListener("threefold-auth",ev=>{if(!ev.detail?.authenticated){epoch++;busy=false;loaded=false;selected="money-stewardship";petals=[];authored=[];history=[];adopt(null);renderSelectors();status("Sign in to load saved surveys.");render()}});
 window.addEventListener("beforeunload",ev=>{if(dirty){ev.preventDefault();ev.returnValue=""}});
 setupPilotControls("discovery");setupPilotControls("paraclete");
 render();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();

function setupPilotControls(kind){
 const control=suffix=>$(kind+"Pilot"+suffix),label=kind==="paraclete"?"Paraclete":"Discovery";
 const pair=control("Pair"),message=control("Message");if(!pair||!message)return;
 let pending=false;
 const btns=["Load","Start","Status","Next","Stop"].map(control).filter(Boolean);
 const busy=v=>{pending=v;for(const b of btns)b.disabled=v;pair.disabled=v};
 const show=p=>{message.textContent=!p?"No active "+label+" pilot for this couple.":(p.active?"Active":"Stopped")+" · "+(kind==="paraclete"?(p.finalized?"Adventure finalized":"Adventure planning"):(p.petal||"Discovery")+" · Revision "+(p.surveyRevision??"—")+" · Stage "+["Discovery","Shared Deep Dive","Solo Deep Dive","Planning"][p.stage])+" · "+p.names.map((n,i)=>n+": "+(p.completed[i]?(p.approved[i]?"submitted / approved":"submitted / private"):(p.draftStarted?.[i]?"draft started":"waiting"))+(kind==="discovery"?", shared "+p.progress[i].shared+"/7, solo "+p.progress[i].solo+"/7":"")+", SMS "+p.delivery[i]).join(" · ")};
 async function loadPairs(){if(pending)return;busy(true);let old=pair.value;try{const data=await request("/api/admin",{action:"episode-studio-sms-eligible"});pair.replaceChildren(e("option","Select verified couple"));pair.firstChild.value="";for(const c of data.couples){let o=e("option",c.label.replace(" coaches Jack · "," · ").replace(" coaches Jill",""));o.value=c.husbandCustomerId;pair.append(o)}pair.value=old;message.textContent=data.enabled?"Select the couple to start or review a pilot.":"SMS provider is not enabled in this deployment."}catch(err){message.textContent=err.message}finally{busy(false)}}
 async function act(action){if(pending||!pair.value){message.textContent="Select a verified couple first.";return}if(action==="discovery-pilot-start"&&kind==="discovery"&&(!loaded||!revision||dirty||!draft)){message.textContent="Select and save a complete monthly survey draft first.";return}if(action==="discovery-pilot-start"&&!confirm("Send one private Anthos "+(kind==="discovery"?draft.title+" Discovery revision "+revision:label)+" link to each verified spouse? This is a private trial."))return;if(action==="discovery-pilot-stop"&&!confirm("Stop this private "+label+" pilot? Saved responses will be retained."))return;busy(true);message.textContent="Working…";try{const data=await request("/api/admin",{action,pilotKind:kind,husbandCustomerId:pair.value,confirmed:true,...(kind==="discovery"&&action==="discovery-pilot-start"?{petal:selected,surveyRevision:revision}:{})});if(action==="discovery-pilot-start"){message.textContent="Invitations: "+data.delivery.join(" / ")+". Provider acceptance is not handset delivery."}else show(data.pilot)}catch(err){message.textContent=err.message}finally{busy(false)}}
 control("Load").onclick=loadPairs;pair.onchange=()=>act("discovery-pilot-status");
 control("Start").onclick=()=>act("discovery-pilot-start");control("Status").onclick=()=>act("discovery-pilot-status");if(control("Next"))control("Next").onclick=()=>act("discovery-pilot-next");control("Stop").onclick=()=>act("discovery-pilot-stop");
 document.addEventListener("threefold-auth",ev=>{if(!ev.detail?.authenticated){pair.replaceChildren(e("option","Load verified couples"));pair.firstChild.value="";message.textContent="Sign in to manage a pilot."}});
}

