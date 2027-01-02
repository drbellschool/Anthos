;(function(){
"use strict";
const $=x=>document.getElementById(x),el=(tag,t,cls)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;if(cls)n.className=cls;return n};
// A valid invitation must work even when Safari denies web storage.
function invitation(){const fragment=location.hash.slice(1);if(fragment){if(!/^[A-Za-z0-9_-]{43}$/.test(fragment))return "";try{sessionStorage.setItem("anthos-comic-pilot",fragment)}catch{}return fragment}try{return sessionStorage.getItem("anthos-comic-pilot")||""}catch{return ""}}
const token=invitation();
let data,step=1,busy=false,answer,urls=new Map(),generation=0;
const api=async(b,art)=>{
 if(!/^[A-Za-z0-9_-]{43}$/.test(token))throw Error("Open your personal Anthos link from Messages again.");
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),art?35000:25000);
 try{
 const r=await fetch("/api/comic-pilot"+(art?"?art="+art:""),{method:b?"POST":"GET",headers:{"x-anthos-comic-invite":token,...(b?{"Content-Type":"application/json"}:{})},...(b?{body:JSON.stringify(b)}:{}),cache:"no-store",credentials:"omit",signal:controller.signal});
 if(!r.ok){const j=await r.json().catch(()=>({}));throw Error(j.error||"Unable to load your adventure (HTTP "+r.status+").")}
 if(art){if(!r.headers.get("content-type")?.startsWith("image/jpeg"))throw Error("Comic artwork did not load correctly.");return await r.blob()}
 const d=await r.json();if(!d.ok||!Array.isArray(d.chapters)||d.chapters.length!==7||!Number.isInteger(d.progress)||d.progress<0||d.progress>8)throw Error("Your adventure returned an incomplete response.");return d;
 }catch(e){if(controller.signal.aborted)throw Error("The connection took too long. Please try again.");throw e}finally{clearTimeout(timer)}
};
const button=(t,fn,cls="primary")=>{const b=el("button",t,cls);b.type="button";b.onclick=fn;return b};
async function image(day){if(!urls.has(day))urls.set(day,URL.createObjectURL(await api(null,day)));return urls.get(day)}
function renderProgress(){ $("count").textContent=step===8?"SOPHIA · REFLECTION":step>8?"COMPLETE":"CHAPTER "+step+" OF 7";$("progress").replaceChildren(...Array.from({length:8},(_,i)=>el("span",undefined,i<data.progress?"done":"")))}
function research(){const c=el("ul",undefined,"research");for(const r of data.research){const l=el("li",r.name+" — "+r.strand);c.append(l)}return c}
function sourceReferences(ids){const host=el("ul",undefined,"research");for(const src of (data.sources||[]).filter(x=>ids.includes(x.id))){const li=el("li"),a=el("a",src.title);a.href=src.url;a.target="_blank";a.rel="noopener noreferrer";li.append(a,el("p",src.authors+" — "+src.claim));if(src.limit)li.append(el("p",src.limit,"muted"));host.append(li)}return host}
function err(e){const p=el("p",e.message,"error");$("app").prepend(p)}
async function save(b,next){if(busy)return;busy=true;const all=[...$("app").querySelectorAll("button")];all.forEach(x=>x.disabled=true);try{data=await api(b);step=next;await render();return true}catch(e){err(e);all.forEach(x=>x.disabled=false);return false}finally{busy=false}}
function crop(e,src){const box=el("div",undefined,"panelcrop"),img=el("img");img.src=src;img.alt="Chapter "+e.day+", panel "+e.panel;box.style.setProperty("--x",((e.panel-1)%2)*-100+"%");box.style.setProperty("--y",Math.floor((e.panel-1)/2)*-100+"%");box.append(img);return box}
async function highlight(e){const c=el("article",undefined,"card"),r=data.research.find(x=>x.name===e.researcher);c.style.setProperty("--code",r?.color||"#652b3b");c.append(el("h3",e.skill,"code"),el("p",e.researcher+" · "+e.stage+" · Chapter "+e.day+", panel "+e.panel,"muted"));try{const src=await image(e.day),b=button("",()=>{$("zoomContent").replaceChildren(crop(e,src));$("zoom").showModal()},"zoomBtn");b.append(crop(e,src));c.append(b,el("p","Tap to enlarge this panel.","muted"))}catch{c.append(el("p","Panel artwork unavailable.","muted"))}c.append(el("p","“"+e.quote+"”","quote"),el("p",e.note));if(data.learningDigest&&e.sourceIds?.length)c.append(sourceReferences(e.sourceIds));return c}
function perspective(host){if(!data.perspectives.length)return;const c=el("section",undefined,"card");c.append(el("h3","Our perspectives"));for(const p of data.perspectives){for(const [k,v] of Object.entries(p.responses)){c.append(el("strong",p.name),el("p",(data.questions[k]?.text||"Shared thought")+": "+(typeof v==="boolean"?(v?"True":"False"):v)))}}host.append(c)}
function reminderSettings(host){const details=el("details",undefined,"reminder-settings");reminderSettingsContent(details);host.append(details)}
function reminderSettingsContent(details){
 details.append(el("summary","Text reminder settings"));
 details.append(el("p",data.textsPaused?"Your text reminders are paused.":"Anthos only reminds you when you fall behind your suggested reading pace.","muted"),button(data.textsPaused?"Resume reminders":"Pause reminders",async()=>{if(busy)return;busy=true;const buttons=[...details.querySelectorAll("button")];buttons.forEach(x=>x.disabled=true);try{data=await api({action:data.textsPaused?"resume-texts":"pause-texts"});details.replaceChildren();reminderSettingsContent(details)}catch(e){details.append(el("p",e.message,"error"));buttons.forEach(x=>x.disabled=false)}finally{busy=false}},"reminder-action"));
}
function savedForToday(){
 ++generation;step=data.progress+1;renderProgress();const host=$("app");
 host.replaceChildren(el("h2","You're all set for today."),el("p",step>8?"Your adventure and reflection are complete.":"Your progress is saved. You can return whenever you like."));if(step<=8)host.append(button("Keep reading",()=>{step=data.progress+1;render();window.scrollTo(0,0)}));reminderSettings(host);window.scrollTo(0,0);
}
async function completeChapter(keepReading){
 if(busy)return;busy=true;const host=$("app"),all=[...host.querySelectorAll("button")];all.forEach(x=>x.disabled=true);
 try{data=await api({action:"complete",step,...(answer!==undefined?{answer}:{})});step=Math.min(9,step+1);if(keepReading){window.scrollTo(0,0);await render()}else savedForToday()}catch(e){err(e);all.forEach(x=>x.disabled=false)}finally{busy=false}
}
async function render(){const gen=++generation,host=$("app");host.replaceChildren();renderProgress();answer=data.responses?.[step];
 if(!data.sharing){host.append(el("h1","Your shared adventure"),el("p","Read at your own pace. This is your personal invitation; please do not forward it. Any answers or ideas you submit are visible to your spouse and may help Paraclete plan your date. You can skip every prompt."),el("p","Private pilot · draft artwork under editorial review.","note"),button("Begin our adventure",()=>save({action:"agree"},step)));return}
 if(step>8){host.append(el("h1","Your adventure is complete"),el("p","Thank you for making time for each other. Your submitted ideas are saved for adventure planning."));perspective(host);host.append(button("Revisit the story",()=>{step=1;render()},"secondary"));reminderSettings(host);return}
 if(step<=7){const ch=data.chapters[step-1];host.append(el("div",data.learningDigest?"JACK & JILL · PRIVATE PILOT":"ROMANCE & COURTSHIP · PRIVATE PILOT","eyebrow"),el("h1",ch.title));const im=el("img",undefined,"comic");im.alt="Comic page "+step;host.append(im);try{const src=await image(step);if(gen!==generation)return;im.src=src}catch(e){if(gen!==generation)return;err(e);host.append(button("Retry artwork",render));return}
 if(data.learningDigest?data.evidence.some(e=>e.day===step):step===1||step===5){host.append(el("h2","A moment with Sophia"));if(!data.learningDigest)host.append(research());for(const e of data.evidence.filter(e=>e.day===step)){const c=await highlight(e);if(gen!==generation)return;host.append(c)}}
 }else{host.append(el("div","THE STORY BEHIND THE STORY","eyebrow"),el("h1","Saturday with Sophia"),el("p",data.reflection));if(!data.learningDigest)host.append(el("h3","The three strands"),research(),el("p","This episode focuses on Aron and Gottman. Schnarch is part of the wider Anthos framework.","muted"));for(const e of data.evidence){const c=await highlight(e);if(gen!==generation)return;host.append(c)}}
 const q=data.questions[step];if(q){const c=el("section",undefined,"card");c.append(el("h3",q.kind==="thought"?"Something to think about":"A little adventure inspiration"),el("p",q.text));if(q.kind==="thought"){const a=el("div",undefined,"choices");for(const val of [true,false]){const b=button(val?"True":"False",()=>{answer=val;for(const n of a.children)n.classList.remove("selected");b.classList.add("selected");fb.textContent=q.feedback||(!data.learningDigest?"A new experience can build on the meaning of an old tradition.":"Your response is optional and will be saved when you continue.")},"secondary");if(answer===val)b.classList.add("selected");a.append(b)}const fb=el("p",answer===undefined?"":q.feedback||(!data.learningDigest?"A new experience can build on the meaning of an old tradition.":"Your response is saved when you continue."),"note");c.append(a,fb)}else{const t=el("textarea");t.placeholder=data.learningDigest?"Share a thought, if you like…":"Something I would love to try with you…";t.maxLength=1000;t.value=typeof answer==="string"?answer:"";t.oninput=()=>{answer=t.value.trim()||undefined};c.append(t)}c.append(el("p","Optional · your submitted answer is shared with your spouse. Date ideas are available for Paraclete.","muted"));host.append(c)}
 perspective(host);
 const actions=el("div",undefined,"chapter-actions");
 actions.append(button(step===8?"Finish our adventure":step===7?"Continue to reflection":"Continue reading",()=>completeChapter(true)));
 if(step<=7){actions.append(button("Finish for today",()=>completeChapter(false),"secondary"));actions.append(el("p","Both choices save this chapter and any answers you've entered.","muted save-note"))}
 host.append(actions);reminderSettings(host);
}
function startupError(e){const h=$("app");h.replaceChildren(el("h1","Your adventure"),el("p",e?.message||"Unable to open your adventure.","error"),button("Try again",start),el("p","If your invitation is missing, return to Messages and open your original link. Your saved progress is unchanged.","muted"))}
async function start(){++generation;$("app").replaceChildren(el("p","Connecting to your adventure…"));try{data=await api();step=data.progress+1;await render()}catch(e){startupError(e)}}
$("close").onclick=()=>$("zoom").close();
window.addEventListener("unhandledrejection",e=>{e.preventDefault();startupError(Error("The reader encountered a problem. Please try again."))});
window.addEventListener("error",()=>startupError(Error("The reader encountered a problem. Please try again.")));
start();

})();
