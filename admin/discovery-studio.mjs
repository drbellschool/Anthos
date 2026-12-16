import {survey,fictionalSpouse,reveal,planningBrief} from "../discovery/survey.mjs";
const $=id=>document.getElementById(id);
const e=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const clone=x=>JSON.parse(JSON.stringify(x));
let draft=clone(survey),index=0,petals=[],selected="",loaded=false,checks=new Set();
const sections=["Relationship discovery","Shared accomplishments","Adventure preferences","Scheduling & logistics","Shared reveal","Quality audit","User stats"];
let section=0;
const benchmark=()=>petals.find(p=>p.name.toLowerCase().replace(/[^a-z]/g,"")==="moneystewardship");
function button(text,fn,cls="button"){const b=e("button",text,cls);b.type="button";b.onclick=fn;return b}
function field(parent,label,value,onchange,multi=false){const l=e("label",label);const input=e(multi?"textarea":"input");if(!multi)input.type="text";else input.rows=3;input.value=value;l.append(input);parent.append(l);input.addEventListener("input",()=>{onchange(input.value);checks.clear();$("discoveryStatus").textContent="Unsaved draft edits · export to keep";preview()});}
function listField(parent,label,values,set){field(parent,label,values.join("\n"),v=>set(v.split("\n").map(s=>s.trim()).filter(Boolean)),true)}
function preview(){
 const box=$("discoveryPreview");box.replaceChildren();
 const h=e("div","ANTHOS · WEEK 1 / DISCOVERY","eyebrow");box.append(h);
 if(!isBenchmark()){box.append(e("p","No survey authored for this petal yet.","soft-text"));return}
 if(section===4){const a=fictionalSpouse(),b=fictionalSpouse();a.answers[draft.questions[index].id].own=1;const q=draft.questions[index],r=reveal(a,b)?.[index];box.append(e("h3",q.title,"mini-title"));if(!r){box.append(e("p","Fictional reveal unavailable."));return}const ai=a.answers[q.id],bi=b.answers[q.id];for(const [name,own,pred] of [["Spouse A",ai.own,bi.pred],["Spouse B",bi.own,ai.pred]]){const card=e("div",undefined,"discovery-answer");card.append(e("strong",name+" chose"),e("p",q.options[own]||"—"),e("small","Partner predicted: "+(q.options[pred]||"—")));box.append(card)}box.append(e("p","Sophia: "+q.reflection));box.append(e("small","Fictional comparison only · requires both approvals."));return}
 if(section===1||section===2||section===3){const values=section===1?draft.taskOptions:section===2?draft.adventureOptions:["Select potential dates","Childcare arrangements","Special considerations"];box.append(e("h3",sections[section],"mini-title"));for(const v of values)box.append(e("div",v,"discovery-answer"));return}
 const q=draft.questions[index];box.append(e("h3",q.prompt,"mini-title"),e("small","What would you choose?"));for(const v of q.options)box.append(e("div",v,"discovery-answer"));box.append(e("small","What do you think your spouse would choose?"));for(const v of q.options)box.append(e("div",v,"discovery-answer"));
}
function isBenchmark(){return !selected||selected===benchmark()?.slug}
function render(){
 const nav=$("discoverySections");nav.replaceChildren();sections.forEach((s,i)=>{const b=button(s,()=>{section=i;render()});b.setAttribute("aria-pressed",String(i===section));nav.append(b)});
 const box=$("discoveryEditor");box.replaceChildren();$("discoveryTitle").textContent=isBenchmark()?draft.title:petals.find(p=>p.slug===selected)?.name||"Survey";
 if(!isBenchmark()){box.append(e("h3","Not authored yet","mini-title"),e("p","This petal is in the canonical library. Its own survey will be authored after the benchmark is approved.","soft-text"));preview();return}
 if(section===0||section===4){const selector=e("select");selector.setAttribute("aria-label","Survey topic");draft.questions.forEach((q,i)=>{const o=e("option",String(i+1).padStart(2,"0")+" · "+q.title);o.value=String(i);selector.append(o)});selector.value=String(index);selector.onchange=()=>{index=Number(selector.value);render()};box.append(selector);const q=draft.questions[index];if(section===0){field(box,"Survey topic",q.title,v=>q.title=v);field(box,"Question",q.prompt,v=>q.prompt=v,true);q.options.forEach((v,i)=>field(box,"Answer "+(i+1),v,n=>q.options[i]=n));field(box,"Purpose / Sophia handoff",q.purpose,v=>q.purpose=v,true);box.append(e("p","Spouse prediction is included for every benchmark relationship question.","soft-text"))}else{field(box,"Sophia conversation starter",q.reflection,v=>q.reflection=v,true);box.append(e("p","The live reveal must remain locked until both spouses have approved sharing. This preview uses fictional answers.","soft-text"))}}
 if(section===1){listField(box,"Themed task suggestions (one per line)",draft.taskOptions,v=>draft.taskOptions=v);box.append(e("p","Custom proposals are supported by the rehearsal. Actual tasks require joint approval before scheduling.","soft-text"))}
 if(section===2){listField(box,"Adventure styles (one per line)",draft.adventureOptions,v=>draft.adventureOptions=v);listField(box,"Budget ceilings in dollars",draft.budgets.map(String),v=>draft.budgets=v.map(Number));listField(box,"Duration options in hours",draft.durations.map(String),v=>draft.durations=v.map(Number));box.append(e("p","Paraclete uses the lower budget ceiling and shorter time limit until both spouses agree.","soft-text"))}
 if(section===3){box.append(e("h3","Planning inputs","mini-title"));for(const v of ["Potential dates — use overlapping availability only","Childcare — not needed, arranged, needs coordination, prefer at-home","Optional notes — do not expose private notes in shared briefs"])box.append(e("p",v));box.append(e("p","The rehearsal uses January 2027 sample dates. Live calendar and scheduling are not connected.","soft-text"))}
 if(section===5){const labels=["Question purpose and wording","Neutral answer choices","Constructive reveal prompts","Useful and manageable shared tasks","Adventure constraints and privacy","Mobile review"];for(const v of labels){const l=e("label",undefined,"discovery-check");const c=e("input");c.type="checkbox";c.checked=checks.has(v);c.onchange=()=>{c.checked?checks.add(v):checks.delete(v);$("discoveryStatus").textContent=checks.size+" of "+labels.length+" locally reviewed · not published"};l.append(c,document.createTextNode(v));box.append(l)}box.append(e("p","Editorial checks are local to this browser session; server publication is not enabled.","soft-text"))}
 if(section===6){box.append(e("h3","User statistics","mini-title"),e("p","Live survey engine not connected. No customer completion statistics are available."),e("p","This is an editorial draft only; no survey links or SMS have been sent.","soft-text"))}
 preview();
}
function applyPetals(list){if(!Array.isArray(list)||!list.length)return;petals=list.slice().sort((a,b)=>a.sort_order-b.sort_order);const s=$("discoveryPetal");s.replaceChildren();for(const p of petals){const o=e("option",p.name+(p.slug===benchmark()?.slug?" · Draft":" · Not authored"));o.value=p.slug;s.append(o)}selected=selected||benchmark()?.slug||petals[0].slug;s.value=selected;loaded=true;render()}
function start(){
 if(!$("discoveryEditor"))return;
 $("discoveryPetal").onchange=ev=>{selected=ev.target.value;index=0;render()};
 document.addEventListener("anthos-episode-library",ev=>applyPetals(ev.detail?.petals));
 document.addEventListener("threefold-auth",ev=>{if(!ev.detail?.authenticated){draft=clone(survey);checks.clear();index=0;section=0;selected="";petals=[];loaded=false;$("discoveryStatus").textContent="Draft · not published";render()}});
 document.querySelector('[data-studio-tab="discovery"]').addEventListener("click",()=>{if(!loaded){const opts=[...($("jj2Petal")?.options||[])].filter(o=>o.value).map((o,i)=>({slug:o.value,name:o.text,sort_order:i+1}));if(opts.length)applyPetals(opts)}render()});
 $("discoveryExport").onclick=()=>{if(!isBenchmark())return;const data={...draft,editorialChecks:[...checks],status:"draft"};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));const a=e("a");a.href=url;a.download="anthos-money-stewardship-draft.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$("discoveryStatus").textContent="Draft exported · not saved to server"};
 $("discoveryReset").onclick=()=>{if(!window.confirm("Discard local draft edits and restore authored benchmark?"))return;draft=clone(survey);checks.clear();index=0;render();$("discoveryStatus").textContent="Authored benchmark restored"};
 render();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
