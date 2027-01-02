import {tripOptions,tripLabel,tripDetail,sameTrip,tripNights,renderTripFields} from "./trip-dates.mjs?v=3";
import {renderConcierge,localFields,acceptConciergeLive,SCOPES,MOODS,INTERESTS} from "./paraclete.mjs?v=22";
import {premiumPlans,renderCouplePreferences,journeyProgress} from "../paraclete-pilot/experience.mjs?v=10";
import {renderThumbPreferences} from "../paraclete-pilot/thumb.mjs?v=4";
import {pilotEntryKind,pilotRedirect} from "./pilot-entry.mjs";
// Anthos mobile customer journey. No third-party assets, tracking, or local token storage.
const app=document.querySelector("#app"),topbar=document.querySelector("#topbar"),nav=document.querySelector("#nav"),alerts=document.querySelector("#alerts"),shell=document.querySelector(".shell");
const token=location.hash.slice(1);
// Sample preview is a distinct static URL; never accepts tokens or uses the private API.
const samplePreview=location.pathname==="/discovery-pilot/preview.html";
const previewModule=samplePreview?import("./preview-data.mjs?v=7"):null;
const entryKind=pilotEntryKind(location.pathname);
const art=name=>"/discovery-pilot/art/"+name+".webp";
const topicIds=new Set(["windfall","saturday","purchase","work","repair","pressure","generosity","future"]);
const topicArt=id=>topicIds.has(id)?art("q-"+id):art("discovery");
const ROOTS=new Set(["today","journey","plans","us"]);
const tabs=[["today","⌂","Today"],["journey","✳","Journey"],["plans","▤","Plans"],["us","♡","Us"]];
const isParaclete=()=>view?.pilotKind==="paraclete";
const stageLabels=["Discovery","Shared story","Solo story","Adventure"];
const chapterCount=7;
let view=null,screen="today",root="today",busy=false,epoch=0,step=0,phase="own",draft=null,chapter=1,revealIndex=0,polling=false;
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n}
function add(parent,tag,text,cls){const n=el(tag,text,cls);parent.append(n);return n}
function img(parent,src,cls="",alt=""){const n=add(parent,"img",undefined,cls);n.src=src;n.alt=alt;n.decoding="async";if(cls!=="hero-media")n.loading="lazy";return n}
function first(n){return String(n||"Partner").trim().split(/\s+/)[0]}
function initials(n){return String(n||"").trim().split(/\s+/).slice(0,2).map(w=>w[0]?.toUpperCase()).join("")||"?"}
function avatar(parent,n,partner=false){const a=add(parent,"span",initials(n),"avatar"+(partner?" partner":""));a.setAttribute("aria-label",n);return a}
function button(parent,label,fn,cls="",disabled=false){const b=add(parent,"button",label,"btn"+(cls?" "+cls:""));b.type="button";b.disabled=disabled;b.onclick=fn;return b}
function linkButton(parent,label,fn){const b=add(parent,"button",label,"text-button");b.type="button";b.onclick=fn;return b}
function pill(parent,label,kind=""){return add(parent,"span",label,"pill"+(kind?" "+kind:""))}
function card(cls=""){return add(app,"section",undefined,"card"+(cls?" "+cls:""))}
function heading(title,sub,kicker){const h=add(app,"section",undefined,"screen-heading");if(kicker)add(h,"p",kicker,"kicker");add(h,"h1",title);if(sub)add(h,"p",sub);return h}
function sectionTitle(t,other,fn){const row=add(app,"div",undefined,"heading-row");add(row,"h2",t);if(other&&fn)linkButton(row,other,fn);return row}
function progress(parent,num,den){const p=add(parent,"div",undefined,"progress");p.setAttribute("role","progressbar");p.setAttribute("aria-valuemin","0");p.setAttribute("aria-valuemax",String(den));p.setAttribute("aria-valuenow",String(num));const bar=add(p,"span");bar.style.width=Math.min(100,Math.max(0,num/den*100))+"%";return p}
let alertTimer=null;
function setAlert(message,type=""){if(alertTimer!==null){clearTimeout(alertTimer);alertTimer=null}alerts.replaceChildren();if(message){const notice=add(alerts,"div",message,"alert"+(type?" "+type:""));if(type==="success")alertTimer=setTimeout(()=>{if(notice.parentNode===alerts)notice.remove();alertTimer=null},2800)}}
function go(s,{scroll=true}={}){if(ROOTS.has(s))root=s;screen=s;setAlert("");render(scroll)}
function back(){go(root)}
function header(){
 topbar.replaceChildren();
 if(ROOTS.has(screen)){
  const logo=add(topbar,"span",(isParaclete()||!view&&entryKind==="paraclete")?"Paraclete":"anthos","brand");add(logo,"span",isParaclete()?"✧":"✳","brand-flower").setAttribute("aria-hidden","true");
  if(view){const p=add(topbar,"div",undefined,"pair");avatar(p,view.name);avatar(p,view.partnerName,true)}
 }else{
  const b=add(topbar,"button",undefined,"back-top");b.type="button";add(b,"span","‹");add(b,"span",screen==="reveal"?"All discoveries":"Back to "+(root==="today"?"Today":root==="journey"?"Journey":isParaclete()&&root==="plans"?"Adventure":root));b.onclick=()=>screen==="reveal"?go("reveal-list"):screen==="survey"&&draft?deferSurvey():back();
  add(topbar,"span",screen==="survey"?"Discovery":screen==="intake"?"Date planning":screen==="reveal"||screen==="reveal-list"?"Our discoveries":screen==="shared"?"Shared story":"Solo story","top-label");
 }
 nav.replaceChildren();nav.hidden=!view||!ROOTS.has(screen);nav.className="nav";nav.style.gridTemplateColumns=isParaclete()?"repeat(2,1fr)":"";shell.classList.toggle("no-nav",nav.hidden);
 if(!nav.hidden)for(const [key,symbol,label] of (isParaclete()?tabs.filter(([key])=>["plans","us"].includes(key)):tabs)){const b=add(nav,"button",undefined,key===screen?"active":"");b.type="button";if(key===screen)b.setAttribute("aria-current","page");add(b,"span",symbol,"nav-icon "+key).setAttribute("aria-hidden","true");add(b,"span",isParaclete()&&key==="plans"?"Adventure":label);b.onclick=()=>go(key)}
}
async function request(action,body={}){
 if(samplePreview)return (await previewModule).demoRequest(action,body);
 const res=await fetch("/api/discovery-pilot",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},cache:"no-store",...(action==="save-draft"?{keepalive:true}:{}),body:JSON.stringify({action,...body})});
 let data;try{data=await res.json()}catch{throw Error("Anthos is temporarily unavailable. Please try again.")}
 if(!res.ok||!data.ok){const e=Error(data.error||"Could not open your journey.");e.status=res.status;throw e}return data
}
function setBusy(on){
 busy=on;app.setAttribute("aria-busy",String(on));
 for(const b of document.querySelectorAll("button"))if(on&&!b.disabled){b.dataset.busy="1";b.disabled=true}else if(!on&&b.dataset.busy==="1"){delete b.dataset.busy;b.disabled=false}
}
function fatal(message){view=null;draft=null;screen=root=entryKind==="paraclete"?"plans":"today";setAlert("");header();app.replaceChildren();const c=card("waiting-card");add(c,"div","✳","waiting-icon");add(c,"h1",entryKind==="paraclete"?"Your private adventure":"Open your private journey");add(c,"p",message);button(c,"Try again",()=>location.reload());if(!samplePreview)button(c,"Return to my Anthos dashboard",()=>location.assign("/account/"),"secondary");}
async function mutate(action,body={},after=()=>{},message=""){
 if(busy)return;setBusy(true);setAlert("");const ticket=++epoch;
 try{const data=await request(action,body);if(ticket!==epoch)return;const advance=isParaclete()&&journeyProgress(view).frontier!==journeyProgress(data).frontier;view=data;acceptConciergeLive(data);setBusy(false);after();render(advance||!action.startsWith("concierge-")&&action!=="discovery-local-research"&&action!=="plan-local-research");if(message)setAlert(message,"success")}
 catch(e){setBusy(false);if(e.status===401||e.status===403){fatal(e.message);return}setAlert(e.message);window.scrollTo({top:0,behavior:"smooth"})}
 finally{if(busy)setBusy(false)}
}
function viewStamp(v){return JSON.stringify([v.stage,v.own?.consent,v.own?.submittedAt,v.partnerSubmitted,v.partnerConsented,v.progress,v.partnerProgress,v.planChoices,v.personalPlan,v.planBasicsReady,v.concierge,v.shared?.title,v.solo?.title])}
async function refresh(manual=false){
 if(busy||polling||!view||["survey","intake"].includes(screen)&&!manual)return;polling=true;const ticket=epoch;
 try{
  if(!manual){const state=await request("status");if(ticket!==epoch||busy||state.stateVersion===view.stateVersion)return}
  const next=await request("read");if(ticket!==epoch||busy)return;
  const advance=isParaclete()&&journeyProgress(view).frontier!==journeyProgress(next).frontier;const changed=viewStamp(view)!==viewStamp(next);view=next;acceptConciergeLive(next);
  if(changed||manual){
   if(ROOTS.has(screen)||manual||(!next.reveal&&["reveal","reveal-list","shared","solo"].includes(screen))||(["shared","solo"].includes(screen)&&!next[screen]))render(advance);
   if(manual)setAlert("You're up to date.","success");
  }
 }
 catch(e){if(ticket!==epoch)return;if([401,403].includes(e.status))fatal(e.message);else if(manual)setAlert(e.message)}
 finally{polling=false}
}
function rootStatus(){const own=!!view.own,partner=view.partnerSubmitted;
 if(isParaclete())return {own:view.own?.consent?"Submitted":"Not submitted",partner:partner?"Submitted":"Not submitted"};
 return {own:own?(view.own.consent?"Submitted":"Private"):"Not submitted",partner:partner?(view.partnerConsented?"Approved":"Submitted"):"Not submitted"}}
function coupleStatus(parent){const row=add(parent,"div",undefined,"status-pair"),s=rootStatus();
 for(const [n,label,done,other] of [[view.name,s.own,isParaclete()?!!view.own?.consent:!!view.own,false],[view.partnerName,s.partner,view.partnerSubmitted,true]]){const p=add(row,"div",undefined,"person"+(done?" ready":""));avatar(p,n,other);const d=add(p,"div");add(d,"strong",first(n));add(d,"small",(done?"✓ ":"")+label)}
 return row
}
function journeyRail(parent,hero=false){
 if(hero){const rail=add(parent,"div",undefined,"stage-rail");for(let i=0;i<4;i++)add(rail,"div",undefined,i<view.stage?"complete":i===view.stage?"active":"");return}
 const rail=add(parent,"div",undefined,"journey-rail");stageLabels.forEach((n,i)=>{const d=add(rail,"div",undefined,"rail-step"+(i<view.stage?" done":i===view.stage?" active":""));add(d,"span",undefined,"rail-bar");add(d,"span",n)})
}
function showEpisode(kind){const e=view[kind];if(!e)return;chapter=Math.min(chapterCount,view.progress[kind]+1);go(kind)}
function openReveal(){if(view.reveal)go("reveal-list")}
function tile(parent,{type,kicker,title,desc,status,fn,disabled=false,kind=""}){
 const b=add(parent,"button",undefined,"activity "+type+(disabled?" locked":""));b.type="button";b.disabled=disabled;
 const copy=add(b,"div",undefined,"activity-copy");add(copy,"span",kicker,"kicker");add(copy,"h3",title);if(desc)add(copy,"p",desc);
 if(status){const r=add(copy,"div",undefined,"badge-row");pill(r,status,kind)}
 if(!disabled)add(copy,"span","↗","activity-arrow");
 img(b,art(type));b.onclick=fn;return b
}
function discoveryTile(parent){return tile(parent,{type:"discovery",kicker:"Week 1 · Discovery",title:view.reveal?"Our discoveries":view.draft?"Resume Discovery":view.own?"Your survey is saved":"Discover what matters",desc:view.reveal?"Compare answers and predictions.":view.draft?.deferred?"Your private progress is saved. Resume whenever you’re ready.":view.own?"We'll open the answers when you both agree to share.":view.draft?"Pick up where you left off.":"Answer as yourself; predicting your partner’s answer is optional.",status:view.reveal?"Both approved":view.draft?.deferred?"Saved for later":view.draft?"In progress":view.own?"Waiting for mutual approval":"Ready",fn:view.reveal?openReveal:view.draft?startSurvey:view.own?()=>go("us"):startSurvey})}
function episodeTile(parent,kind){
 const shared=kind==="shared",e=view[kind],unlocked=!!e,w=view.progress[kind],name=shared?"Shared Deep Dive":"Solo Deep Dive";
 return tile(parent,{type:kind,kicker:"Week "+(shared?"2":"3")+" · "+name,title:unlocked?e.title:shared?"Your story together":"Your own story",desc:unlocked?("Jack & Jill · "+w+" of 7 chapters completed"):(shared?(view.reveal?"Your theme’s story is not ready yet. Your Discovery is saved.":"Unlocks after you both approve Discovery."):"Unlocks after you both finish the shared story."),status:unlocked?(w===7?"Completed":w?"Continue":"Ready"):shared&&view.reveal?"Being prepared":"Locked",kind:unlocked?"":"neutral",fn:()=>showEpisode(kind),disabled:!unlocked})
}
function adventureTile(parent){const available=!!view.own;return tile(parent,{type:"adventure",kicker:"Paraclete · Shared Adventure",title:"Plan a date together",desc:available?"A separate space to dream, discover and plan your adventure.":"Finish your Discovery interests whenever you're ready.",status:available?(view.planning?.intakeReady?"Planning together":"Start when ready"):"After Discovery",kind:available?"":"neutral",fn:()=>go("plans"),disabled:!available})}
function today(){
 heading("Welcome, "+first(view.name)+".",view.reveal?"A little closer, together.":"Make a little time for the two of you.");
 const hero=add(app,"section",undefined,"hero");img(hero,art("discovery"),"hero-media");const c=add(hero,"div",undefined,"hero-content");
 add(c,"p","This month's petal","kicker");add(c,"h2",view.survey.title);journeyRail(c,true);
 add(c,"p",view.reveal?"Current stage: "+stageLabels[view.stage]+".":"You're beginning with Discovery.");
 if(!view.own)button(c,view.draft?"Resume Discovery":"Begin Discovery",startSurvey,"light");
 else if(!view.reveal)button(c,view.draft?"Resume Discovery":"Check our status",view.draft?startSurvey:()=>refresh(true),"light");
 else if(view.stage===1&&(!view.shared||view.progress.shared===0))button(c,"Reveal our answers",openReveal,"light");
 else if(view.stage===1)button(c,view.progress.shared===7?"Revisit shared story":"Continue shared story",()=>showEpisode("shared"),"light");
 else if(view.stage===2)button(c,view.progress.solo===7?"Revisit solo story":"Continue solo story",()=>showEpisode("solo"),"light");
 else button(c,"Open our shared plans",()=>go("plans"),"light");
 coupleStatus(app);
 if(view.own&&!view.reveal){const c=card("waiting-card");add(c,"span","◷","waiting-icon");add(c,"h2",view.own.consent?"Waiting for your partner":"Your responses are private");add(c,"p",view.own.consent?"Come back to this link after you both approve sharing.":"You can review your answers and approve sharing whenever you’re ready.");button(c,view.own.consent?"Refresh status":"Review my answers",view.own.consent?()=>refresh(true):startSurvey,"secondary")}
 sectionTitle("Your month","Full journey",()=>go("journey"));discoveryTile(app);episodeTile(app,"shared");episodeTile(app,"solo");adventureTile(app);
 if(view.planning){sectionTitle("In the works","View plans",()=>go("plans"));const c=card("flat");const row=add(c,"div",undefined,"plan-summary");img(row,art("adventure"),"summary-art");const copy=add(row,"div");add(copy,"h3",view.planning.tasks.length+" shared task"+(view.planning.tasks.length===1?"":"s")+" proposed");add(copy,"p",view.planning.intakeReady===false?"Date planning is ready when you are.":"Up to $"+view.planning.budget+" · "+view.planning.hours+" hours","muted");button(c,"Plan together",()=>go("plans"),"secondary")}
}
function journey(){
 heading("Our journey","Four stages, one shared story.",view.survey.title);const c=card("sage");add(c,"h2",stageLabels[view.stage]);journeyRail(c);add(c,"p","Move at your own pace. Shared transitions unlock when you both finish.","muted");
 const items=[["discovery",discoveryTile,"One thoughtful survey, plus a shared reveal."],["shared",p=>episodeTile(p,"shared"),"Seven script-preview chapters to explore as a couple."],["solo",p=>episodeTile(p,"solo"),"A story selected just for you. Complete it at your own pace."],["adventure",adventureTile,"Choose shared accomplishments and a meaningful date."]];
 for(const [kind,fn,desc] of items){const row=add(app,"section",undefined,"stage-card");fn(row);
 if(["shared","solo"].includes(kind)&&view[kind]){const p=add(row,"div",undefined,"progress-note");add(p,"span","You "+view.progress[kind]+"/7");add(p,"span",first(view.partnerName)+" "+(view.partnerProgress?.[kind]??0)+"/7");progress(row,view.progress[kind],7);}
 add(row,"p",desc,"detail")}
}
function blank(){return {answers:{},tasks:[],custom:"",style:"",budget:null,duration:null,dates:[],childcare:"",notes:"",consent:false}}
function startSurvey(){
 if(view.reveal){openReveal();return}
 draft=view.draft?structuredClone(view.draft.response):view.own?structuredClone(view.own):blank();draft.consent=false;
 step=Math.min(view.draft?.step??0,view.survey.questions.length+2);const q=view.survey.questions[step];phase=view.draft?.phase??(q&&draft.answers[q.id]?.own!==undefined&&draft.answers[q.id]?.pred===undefined?"pred":"own");go("survey")
}
function choiceGroup(parent,label,options,current,onChange,skip=false){
 const field=add(parent,"fieldset");if(label)add(field,"legend",label);const key="choice-"+Math.random().toString(36).slice(2);
 options.forEach((text,i)=>{const l=add(field,"label",undefined,"choice"),input=el("input");input.type="radio";input.name=key;input.checked=current===i;input.onchange=()=>onChange(i);l.append(input);add(l,"span",text,"choice-text")});
 if(skip){const l=add(field,"label",undefined,"choice skip"),input=el("input");input.type="radio";input.name=key;input.checked=current===null;input.onchange=()=>onChange(null);l.append(input);add(l,"span","Prefer to skip","choice-text")}
}
function textField(parent,label,value,fn,type="text",max=200){const l=add(parent,"label",label,"field-label");const input=el(type==="textarea"?"textarea":"input");if(type!=="textarea")input.type=type;input.value=value||"";if(type!=="date")input.maxLength=max;input.oninput=()=>fn(input.value);l.append(input);return input}
function info(parent,title,body){const d=add(parent,"details",undefined,"info");add(d,"summary",title);add(d,"p",body);return d}
function heroQuestion(q,label){
 const c=add(app,"section",undefined,"question-hero");img(c,topicArt(q.id));const body=add(c,"div",undefined,"question-copy");add(body,"p",label,"kicker");add(body,"h1",q.prompt);return c
}
function formatDate(value){if(!value)return "Not chosen";const date=new Date(value+"T12:00:00");return Number.isNaN(date.getTime())?value:new Intl.DateTimeFormat(undefined,{weekday:"short",month:"short",day:"numeric"}).format(date)}
// Private autosave: serialize writes per viewer so navigation cannot race a
// slower selection save. Only confirmed server responses are labeled saved.
let draftTimer=null,draftTail=Promise.resolve(),saveSequence=0,confirmedSequence=0;
function saveStatus(label){const node=document.querySelector("#discoverySaveStatus");if(node)node.textContent=label}
function cancelDraftTimer(){if(draftTimer!==null){clearTimeout(draftTimer);draftTimer=null}}
function enqueueDraft(nextStep=step,nextPhase=phase,deferred=false){
 const snapshot=structuredClone(draft),sequence=++saveSequence;
 saveStatus("Saving your private progress…");
 const work=draftTail.catch(()=>{}).then(async()=>{
  const data=await request("save-draft",{response:snapshot,step:nextStep,phase:nextPhase,deferred,expectedVersion:view.discoveryVersion});
  view=data;confirmedSequence=sequence;if(sequence===saveSequence)saveStatus("Saved privately on Anthos");
  return data;
 });
 draftTail=work;
 work.catch(e=>{if(sequence===saveSequence){saveStatus("Not saved · try again");setAlert(e.message);if([401,403].includes(e.status))fatal(e.message)}});
 return work;
}
function changedSurvey(debounce=false){
 if(!draft||screen!=="survey"||busy)return;
 cancelDraftTimer();saveStatus("Saving your private progress…");
 if(debounce)draftTimer=setTimeout(()=>{draftTimer=null;if(draft&&screen==="survey")enqueueDraft()},250);
 else enqueueDraft();
}
async function surveyTransition(operation,after){
 if(busy||!draft)return;cancelDraftTimer();setBusy(true);
 const fields=[...app.querySelectorAll("input,textarea,select")];fields.forEach(x=>x.disabled=true);
 try{await operation();after();render(true)}
 catch(e){if([401,403].includes(e.status))fatal(e.message);else{setAlert(e.message);saveStatus("Not saved · try again or reopen your last saved survey")}}
 finally{setBusy(false);fields.forEach(x=>x.disabled=false)}
}
function draftSave(nextStep,nextPhase="own"){return surveyTransition(()=>enqueueDraft(nextStep,nextPhase),()=>{step=nextStep;phase=nextPhase})}
function deferSurvey(){return surveyTransition(()=>enqueueDraft(step,phase,true),()=>{screen=root;draft=null;setAlert("Your private progress is saved for later.","success")})}
function submitSurvey(){
 const snapshot=structuredClone(draft);
 return surveyTransition(async()=>{await draftTail.catch(()=>{});view=await request("submit",{response:snapshot,expectedVersion:view.discoveryVersion});},()=>{draft=null;screen=root="today";setAlert("Your Discovery was saved.","success")});
}
document.addEventListener("visibilitychange",()=>{if(document.hidden&&screen==="survey"&&draft&&draftTimer!==null){cancelDraftTimer();enqueueDraft()}});
window.addEventListener("beforeunload",e=>{if(screen==="survey"&&draft&&(draftTimer!==null||confirmedSequence<saveSequence)){e.preventDefault();e.returnValue=""}});

function survey(){
 const d=view.survey,n=d.questions.length;const top=add(app,"div",undefined,"survey-top");
 const p=add(top,"div",undefined,"progress-note");add(p,"span",step<n?"Question "+(step+1)+" of "+n:step===n?"Shared tasks":step===n+1?"Adventure interests":"Review & submit");add(p,"span",step<n?(phase==="own"?"Your answer":"Optional prediction"):"Discovery");
 const units=n*2+3;progress(top,step<n?step*2+(phase==="pred"?1:0):n*2+step-n,units);
 if(step<n){
  const q=d.questions[step],a=draft.answers[q.id]??(draft.answers[q.id]={});
  heroQuestion(q,q.title);const wrap=add(app,"section",undefined,"question-section");
  if(phase==="pred"){add(wrap,"div","You chose: "+(q.options[a.own]??"Skipped"),"selection-note");choiceGroup(wrap,"What do you think "+first(view.partnerName)+" would choose?",q.options,a.pred,v=>{a.pred=v;changedSurvey()},true)}
  else choiceGroup(wrap,"What would you choose?",q.options,a.own,v=>{a.own=v;changedSurvey()},true);
  if(q.purpose)info(app,"Why this matters",q.purpose);
 }else if(step===n){
  heading("What could we do together?","Pick up to three tasks that matter to you.","Shared accomplishments");
  const field=add(app,"fieldset");add(field,"legend","Your ideas");
  for(const t of d.taskOptions){const l=add(field,"label",undefined,"choice"),b=el("input");b.type="checkbox";b.checked=draft.tasks.includes(t);b.onchange=()=>{if(b.checked&&draft.tasks.length>=3){b.checked=false;setAlert("Choose up to three suggestions.");return}draft.tasks=b.checked?[...draft.tasks,t]:draft.tasks.filter(x=>x!==t);setAlert("");changedSurvey()};l.append(b);add(l,"span",t,"choice-text")}
  textField(app,"Add your own idea (optional)",draft.custom,v=>{draft.custom=v;changedSurvey(true)})
 }else if(step===n+1){
  heading("What sounds fun together?","Choose a general interest. We'll plan the details separately with Paraclete.","Adventure interests");
  const c=card("flat");choiceGroup(c,"What are you drawn to?",d.adventureOptions,d.adventureOptions.indexOf(draft.style),i=>{draft.style=d.adventureOptions[i];changedSurvey()});
 }else{
  heading("Your discoveries are ready.","Only you can see your answers until you both explicitly agree to share.","Review & submit");
  const c=card("sage");add(c,"h2","Sharing with "+first(view.partnerName));add(c,"p","Sharing includes your answers, predictions, tasks and general adventure interest. Detailed date planning is separate, and your plans remain private until you both approve sharing.");
  const l=add(c,"label",undefined,"choice"),b=el("input");b.type="checkbox";b.checked=draft.consent;b.onchange=()=>{draft.consent=b.checked;submit.textContent=b.checked?"Submit & approve sharing":"Submit privately"};l.append(b);add(l,"span","I agree to share my Discovery answers and plans with "+first(view.partnerName)+".","choice-text");
  const submit=button(app,draft.consent?"Submit & approve sharing":"Submit privately",submitSurvey);
  button(app,"Back",()=>draftSave(step-1),"secondary");button(app,"Save for later",deferSurvey,"secondary");add(app,"p","You can submit now and plan your date another time.","survey-save");const saved=add(app,"p",view.draft?"Saved privately on Anthos":"Your answers remain private until you explicitly submit.","survey-save");saved.id="discoverySaveStatus";saved.setAttribute("role","status");return
 }
 const actions=add(app,"div",undefined,"bottom-actions");
 button(actions,step<n&&phase==="own"?"Continue to optional prediction":"Continue",()=>{
  if(step<n){const a=draft.answers[d.questions[step].id];if(phase==="own"&&a.own===undefined){setAlert("Choose an answer or select Prefer to skip.");return}if(phase==="own")draftSave(step,"pred");else{if(a.pred===undefined)a.pred=null;draftSave(step+1)}}
  else if(step===n+1&&!draft.style)setAlert("Choose an adventure interest.");
  else draftSave(step+1)
 });
 if(step<n){button(actions,"Skip prediction",()=>{const a=draft.answers[d.questions[step].id];if(a.own===undefined){setAlert("Choose an answer or skip your own answer first.");return}a.pred=null;draftSave(step+1)},"secondary")}
 button(actions,step===0&&phase==="own"?"Save & return":"Back",()=>{
  if(step===0&&phase==="own")deferSurvey();
  else if(step<n&&phase==="pred")draftSave(step,"own");else if(step>0)draftSave(step-1,step-1<n?"pred":"own");
 },"secondary");
 if(!(step===0&&phase==="own"))button(actions,"Save for later",deferSurvey,"secondary");const save=add(actions,"p",view.draft?"Saved privately on Anthos":"Changes save automatically as you answer.","survey-save");save.id="discoverySaveStatus";save.setAttribute("role","status");
}
function comparison(x){if(x.own==="Skipped"||x.partner==="Skipped")return "One or both skipped";return x.own===x.partner?"A shared perspective":"Two perspectives"}
function revealList(){
 heading("Our discoveries","A chance to get to know each other a little better.",view.survey.title);
 const c=card("sage");add(c,"h2","You both completed Discovery");add(c,"p","Explore each answer together. Different preferences are opportunities for curiosity, not scores.");
 coupleStatus(c);button(c,"Start the reveal",()=>{revealIndex=0;go("reveal")});
 sectionTitle(view.reveal.length+" conversation starters");const list=add(app,"div",undefined,"reveal-list");
 view.reveal.forEach((x,i)=>{const b=add(list,"button");b.type="button";img(b,topicArt(x.id));const t=add(b,"div",undefined,"list-text");add(t,"strong",x.title);add(t,"small",comparison(x));add(b,"span","›","chevron");b.onclick=()=>{revealIndex=i;go("reveal")}});
 const next=card("sand");add(next,"h2","The story that follows");add(next,"p",view.shared?.title||"Your theme’s Deep Dive is being prepared. You can revisit these discoveries anytime.");if(view.shared)button(next,"Open our shared story",()=>showEpisode("shared"),"secondary");else button(next,"Return to our journey",()=>go("journey"),"secondary")
}
function reveal(){
 const x=view.reveal[revealIndex],n=view.reveal.length;const top=add(app,"div",undefined,"survey-top"),p=add(top,"div",undefined,"progress-note");add(p,"span","Discovery "+(revealIndex+1)+" of "+n);add(p,"span",comparison(x));progress(top,revealIndex+1,n);heroQuestion(x,x.title);
 const responses=add(app,"div",undefined,"response-group");
 for(const [name,answer,prediction,predictor,isPartner] of [[view.name,x.own,x.partnerGuess,first(view.partnerName),false],[view.partnerName,x.partner,x.yourGuess,"You",true]]){
  const row=add(responses,"div",undefined,"response-row"+(isPartner?" partner":""));if(!isPartner)avatar(row,name);
  const b=add(row,"div",undefined,"bubble");add(b,"div",isPartner?first(name)+" chose":"You chose","speaker");add(b,"strong",answer);add(b,"p",predictor+" predicted: "+prediction,"prediction");if(isPartner)avatar(row,name,true)
 }
 const c=add(app,"section",undefined,"sophia"),r=add(c,"div",undefined,"sophia-label");add(r,"span","✳");add(r,"strong","A moment with Sophia");add(c,"p",x.reflection);
 if(x.purpose)info(app,"Why this matters",x.purpose);
 button(app,revealIndex===n-1?(view.shared?"Continue to our shared story":"Return to our journey"):"Next discovery",()=>{if(revealIndex<n-1){revealIndex++;render(true)}else if(view.shared)showEpisode("shared");else go("journey")});
 if(revealIndex>0)button(app,"Previous discovery",()=>{revealIndex--;render(true)},"secondary");
 button(app,"All discoveries",()=>go("reveal-list"),"ghost");
}
function episode(){
 const kind=screen,e=view[kind],ch=e.chapters[chapter-1];const header=add(app,"div",undefined,"survey-top");const pr=add(header,"div",undefined,"progress-note");add(pr,"span","Chapter "+chapter+" of 7");add(pr,"span",view.progress[kind]+" completed");progress(header,view.progress[kind],7);
 const c=add(app,"section",undefined,"chapter-hero");img(c,art(kind));const body=add(c,"div",undefined,"chapter-copy");add(body,"p",kind==="shared"?"Shared Deep Dive":"Solo Deep Dive","kicker");add(body,"h1",e.title);add(body,"h2",ch.title);add(body,"p","Script preview · finished comic artwork not yet available","muted");
 ch.panels.forEach((p,i)=>{const panel=add(app,"section",undefined,"panel");if(p.narration)add(panel,"p",p.narration,"narration");if(p.action)add(panel,"p",p.action,"scene");for(const line of p.dialogue){const b=add(panel,"div",undefined,"dialogue-line"+(line.speaker.toLowerCase()==="jill"?" jill":""));add(b,"strong",line.speaker);add(b,"p",line.text)}});
 const note=add(app,"section",undefined,"sophia"),r=add(note,"div",undefined,"sophia-label");add(r,"span","✳");add(r,"strong","What to notice");add(note,"p",e.objective);
 const label=chapter===7?(view.progress[kind]===7?"Return to journey":"Finish this story"):(view.progress[kind]>=chapter?"Next chapter":"Mark complete & continue");
 button(app,label,()=>{if(view.progress[kind]>=chapter){if(chapter<7){chapter++;render(true)}else go("journey");return}mutate("complete",{kind,day:chapter},()=>{if(chapter<7)chapter++;else{screen="journey";root="journey"}})});
 if(chapter>1)button(app,"Previous chapter",()=>{chapter--;render(true)},"secondary");button(app,"Back to journey",()=>go("journey"),"ghost");if(!samplePreview)button(app,"Return to my monthly journey",()=>location.assign("/account/"),"secondary");
}
function taskState(own,partner){if(own==="done"&&partner==="done")return ["Completed by both",""];if(own==="done")return ["You finished",""];if(partner==="done")return ["Partner finished",""];if(own==="accepted"&&partner==="accepted")return ["Agreed together",""];if(own==="accepted")return ["You approved","neutral"];if(partner==="accepted")return ["Partner approved","neutral"];return ["Proposed","neutral"]}
let intakeStep=0,intakeDraft=null;
function openIntake(step){
 const saved=isParaclete()?view.personalPlanDraft:null;
 intakeStep=saved?.step??(isParaclete()&&step===1?4:step);intakeDraft=structuredClone(saved?.plan??view.personalPlan);go("intake");
}
function selectField(parent,label,options,value,format,onChange){
 const l=add(parent,"label",label,"field-label"),s=add(l,"select");
 const blank=add(s,"option","Choose…");blank.value="";
 for(const v of options){const o=add(s,"option",format(v));o.value=String(v)}
 s.value=value==null?"":String(value);s.onchange=()=>onChange(options.find(v=>String(v)===s.value)??null);return s;
}
function savePersonal(stepNext=null,submit=false){
 const x=intakeDraft;if(x.budget===null||!Number.isFinite(x.budget)||x.budget<1||x.budget>10000||x.duration===null||!x.childcare){setAlert("Choose a budget, time and childcare preference.");return}
 if(isParaclete()&&intakeStep===0)x.budgetBasis="whole-adventure";
 if(isParaclete()&&submit&&x.budgetBasis!=="whole-adventure"){setAlert("Please confirm your total budget first.");intakeStep=0;render(true);return}
 mutate("plan-intake",{plan:x,...(isParaclete()&&submit?{submit:true}:{})},()=>{intakeDraft=structuredClone(view.personalPlan);if(stepNext===null){screen=root="plans";intakeDraft=null}else intakeStep=stepNext},"Your planning preferences are saved.");
}
function intake(){
 if(!intakeDraft||!view.own&&!isParaclete()){go("plans");return}
 if(isParaclete()){
  const save=target=>mutate("plan-intake-draft",{draft:{step:target,plan:intakeDraft}},()=>{intakeDraft=structuredClone(view.personalPlanDraft.plan);intakeStep=target});
  const submit=()=>{if(!intakeDraft.adventure||!intakeDraft.local||intakeDraft.budgetBasis!=="whole-adventure"){setAlert("Complete your budget and adventure preferences first.");return}savePersonal(null,true)};
  return renderThumbPreferences({app,add,button,textField,setAlert,formatDate,registeredZip:view.registeredZip,view,first,save,submit,exit:()=>go("plans")},intakeDraft,intakeStep);
 }
 const x=intakeDraft,d=view.survey;const titles=["Time & budget","Adventure Discovery"];
 const top=add(app,"div",undefined,"survey-top");add(top,"p","Paraclete · "+(intakeStep+1)+" of 2","kicker");progress(top,intakeStep+1,2);
 heading(titles[intakeStep],["Choose what works for you. You can return later.","What kind of adventure are you dreaming of this month?"][intakeStep]);
 const c=card("flat");
 if(intakeStep===0){
  if(isParaclete()){
   add(c,"h2","The whole adventure");
   add(c,"p","What is the most you are comfortable spending in total, from the moment you leave until you come home?");
   const includes=add(c,"div",undefined,"pc-budget-includes");for(const [symbol,label] of [["◇","Hotel or Airbnb (if staying overnight)"],["◇","Meals, drinks, tax & tips"],["◇","Activities & tickets for both"],["◇","Fuel, parking, tolls & childcare"]]){const item=add(includes,"div");add(item,"span",symbol);add(item,"span",label)}
   if(x.budget!=null&&x.budgetBasis!=="whole-adventure")add(c,"p","You entered a budget earlier. Please check that it includes the entire trip before saving.","notice-banner");
  }
  const budget=textField(c,isParaclete()?"Maximum total for both of you ($)":"Budget for the two of you ($)",x.budget==null?"":String(x.budget),v=>x.budget=v===""?null:Number(v),"number");budget.min="1";budget.max="10000";budget.step=".01";
  if(isParaclete())add(c,"p","Example: $150 might cover dinner and an activity. If you also want to spend $200 on lodging, enter $350 or more depending on your other expenses. These are example amounts, not quotes.","pc-budget-example");
  selectField(c,"How much time do you have?",[2,4,8,12,24,48,72],x.duration,n=>n+" hours",v=>x.duration=v);
  selectField(c,"Childcare",["Not needed","Arranged","Needs coordination","Prefer at-home"],x.childcare,v=>v,v=>x.childcare=v||"");
  if(isParaclete()){
   x.tripOptions??=[];add(c,"h3","When could we get away?");add(c,"p","Add possible dates or overnight ranges. You can agree on the exact trip together later.","muted");
   renderTripFields(c,{add,textField,button,setAlert},null,t=>{
    const existing=tripOptions(x.dates,x.tripOptions);if(existing.some(v=>sameTrip(v,t))){setAlert("That option is already saved.");return}
    if(existing.length>=14){setAlert("You can suggest up to 14 date options.");return}
    if(tripNights(t))x.tripOptions.push(t);else x.dates.push(t.date);render(false);
   },{label:"Add date option",rangeLabel:"Add getaway option"});
   const chips=add(c,"div",undefined,"date-chips pc-trip-options");for(const t of tripOptions(x.dates,x.tripOptions)){
    button(chips,tripLabel(t,formatDate)+(tripNights(t)?" · "+tripDetail(t,formatDate):"")+" ×",()=>{x.dates=x.dates.filter(v=>!sameTrip({date:v},t));x.tripOptions=x.tripOptions.filter(v=>!sameTrip(v,t));render(false)},"date-chip secondary");
   }
  }else{
   const row=add(c,"div",undefined,"date-row"),picker=textField(row,"Potential date (optional)","",()=>{},"date");button(row,"Add",()=>{if(picker.value&&!x.dates.includes(picker.value)&&x.dates.length<14){x.dates.push(picker.value);render(false)}},"small secondary");
   const chips=add(c,"div",undefined,"date-chips");for(const date of x.dates){const b=add(chips,"button",formatDate(date)+" ×","date-chip");b.type="button";b.onclick=()=>{x.dates=x.dates.filter(v=>v!==date);render(false)}}
  }
  textField(c,"Anything about your schedule? (optional)",x.notes,v=>x.notes=v,"textarea",300);
  button(app,"Save & return to Plans",()=>savePersonal());
  button(app,"Save & continue to Adventure Discovery",()=>savePersonal(1),"secondary");
 }else{
  x.adventure??={scope:x.duration===2?"A few hours":x.duration===4?"An evening out":x.duration>=24?"An overnight escape":"An entire day",moods:[],interests:[],notes:""};
  const v=x.adventure;
  selectField(c,"How long would you like to get away?",SCOPES,v.scope,q=>q,q=>v.scope=q);
  const initial=x.local??{miles:25,start:x.duration>=8?"10:00":"17:00",end:x.duration>=8?"20:00":"21:00",childcareCost:0,zip:"",details:""};
  const get=localFields(c,initial,view.registeredZip,{add,button,textField,setAlert},()=>{},{optional:true,showPractical:!x.local,mainDay:isParaclete()});
  function pick(title,options,field){add(c,"h3",title);const grid=add(c,"div",undefined,"cuisine-grid");for(const option of options){const b=add(grid,"button",option,"cuisine-chip"+(v[field].includes(option)?" selected":""));b.type="button";b.setAttribute("aria-pressed",String(v[field].includes(option)));b.onclick=()=>{v[field]=v[field].includes(option)?v[field].filter(z=>z!==option):[...v[field],option];b.classList.toggle("selected",v[field].includes(option));b.setAttribute("aria-pressed",String(v[field].includes(option)))}}}
  pick("How do you want it to feel?",MOODS,"moods");pick("What sounds interesting this month?",INTERESTS,"interests");
  textField(c,"Anything else on your mind? (optional)",v.notes,t=>v.notes=t,"textarea",500);
  if(isParaclete())add(c,"p","Your submitted answers are part of your shared adventure. "+first(view.partnerName)+" can see them in Us as soon as you finish.","selection-note");
  button(app,"Save my adventure preferences",()=>{const local=get();if(!local||!v.scope)return;x.local=local;savePersonal(null,isParaclete())});
 }
 button(app,"Back to Plans",()=>go("plans"),"ghost");
}
function personalPlanCards(){
 const c=card("flat");add(c,"h2","Your date planning");add(c,"p","A few practical details, then tell Paraclete what sounds fun.","muted");
 const x=view.personalPlan;
 const steps=[["Time & budget",view.planBasicsReady,0],["Adventure Discovery",!!x?.adventure,1]];
 for(const [label,done,n] of steps){const r=add(c,"div",undefined,"planning-step"),copy=add(r,"div");add(copy,"strong",label);add(copy,"p",done?"Saved":"Not started","muted");button(r,done?"Edit":"Open",()=>openIntake(n),"small secondary",n===1&&!view.planBasicsReady)}
}
function plans(){
 if(isParaclete())return premiumPlans(view,{app,add,button,card,pill,sectionTitle,mutate,textField,setAlert,formatDate,first,openIntake,renderConcierge,rerender:(scroll=false)=>render(scroll)});
 heading(isParaclete()?"Our adventure":"Our plans","Plan your date whenever you're ready.","Paraclete");
 if(!view.own&&!isParaclete()){const c=card("waiting-card");add(c,"h2","Start with your interests");add(c,"p","Finish the short Discovery survey first. Date planning lives separately here.");button(c,"Back to Discovery",()=>go("today"));return}
 personalPlanCards();
 const p=view.planning;if(!p){const c=card("flat");add(c,"h3","Ready when you're both ready");add(c,"p",isParaclete()?"Save and share your adventure preferences. Shared options unlock when both of you have agreed to share.":"You can save your own planning preferences now. Shared options unlock after both spouses approve Discovery.","muted");if(isParaclete())coupleStatus(c);return}
 const hero=add(app,"section",undefined,"hero");img(hero,art("adventure"),"hero-media");const box=add(hero,"div",undefined,"hero-content");add(box,"p","Shared Adventure","kicker");add(box,"h2","Make a little room for us");add(box,"p",isParaclete()?"Choose a date and let Paraclete help you plan it together.":view.stage===3?"Your adventure stage is open.":"You can make plans while your Deep Dives unfold.");
 const choices=view.planChoices||{own:{tasks:{},date:null},partner:{tasks:{},date:null}};
 const tasksStart=app.children.length;if(!isParaclete())sectionTitle("Shared accomplishments");
 if(!isParaclete()&&!p.tasks.length){const c=card("flat");add(c,"p","No tasks were proposed in Discovery. Choose something together when you’re ready.")}
 const doneCount=p.tasks.filter((_,i)=>choices.own.tasks[i]==="done"&&choices.partner.tasks[i]==="done").length;
 if(p.tasks.length){const c=card("sage");add(c,"h3",doneCount+" of "+p.tasks.length+" completed together");progress(c,doneCount,p.tasks.length);add(c,"p","Approve ideas together, then each mark the task done.","muted")}
 p.tasks.forEach((t,i)=>{
  const own=choices.own.tasks[i]||"proposed",partner=choices.partner.tasks[i]||"proposed",[LABEL,color]=taskState(own,partner);const row=add(app,"section",undefined,"task"+(own==="done"&&partner==="done"?" done":""));
  const copy=add(row,"div");add(copy,"p",t.title,"task-title");add(copy,"p","Suggested by "+t.by,"by");pill(row,LABEL,color);const actions=add(row,"div",undefined,"task-actions");
  const change=state=>mutate("plan-task",{index:i,state},()=>{},"Shared plan updated.");
  if(own==="proposed")button(actions,"Approve task",()=>change("accepted"),"small");
  else if(own==="accepted"&&partner==="proposed"){add(actions,"span","Waiting for "+first(view.partnerName),"muted");button(actions,"Undo approval",()=>change("proposed"),"small secondary")}
  else if(own==="accepted"){button(actions,"Mark my part done",()=>change("done"),"small");button(actions,"Undo approval",()=>change("proposed"),"small secondary")}
  else{button(actions,"Undo my completion",()=>change("accepted"),"small secondary")}
 });
 const taskCards=Array.from(app.children).slice(tasksStart);if(p.intakeReady===false){const c=card("sage");add(c,"h3","Waiting for both planning preferences");add(c,"p","Once you've each saved your time, budget and childcare preferences, Paraclete can compare your limits and plan together.");return}sectionTitle("Date night");let c;
 if(p.notes.length){c=card("flat");add(c,"h3","Your planning notes");for(const note of p.notes)add(c,"p",note,"muted");}
 c=card("flat");add(c,"h2","Choose a date together");add(c,"p",p.dates.length?"These dates work for both of you. Choose one, or suggest another.":"No overlapping date was supplied. Propose a date to discuss.");
 const date=choices.own.date,other=choices.partner.date;const dates=[...new Set([...p.dates,...(other?[other]:[]),...(date?[date]:[])])].sort();
 const grid=add(c,"div",undefined,"date-chips");for(const d of dates){const b=add(grid,"button",formatDate(d)+(date===d?" ✓":""),"date-chip");b.type="button";b.setAttribute("aria-pressed",String(date===d));b.onclick=()=>mutate("plan-date",{date:d},()=>{},"Date preference saved.")}
 const row=add(c,"div",undefined,"date-row");const input=textField(row,"Suggest a date","",()=>{},"date");button(row,"Propose",()=>{if(!input.value){setAlert("Choose a date first.");return}mutate("plan-date",{date:input.value},()=>{},"Date preference saved.")},"small secondary");
 const pair=add(c,"div",undefined,"pair-date");for(const [n,d] of [[first(view.name),date],[first(view.partnerName),other]]){const box=add(pair,"div");add(box,"strong",n);add(box,"p",formatDate(d))}
 if(date&&date===other){const r=add(c,"p","✓ You’ve chosen the same date. Confirm the details together.","selection-note")}else add(c,"p","A date is agreed once both of you choose it.","muted");if(date)button(c,"Clear my date preference",()=>mutate("plan-date",{date:null}),"small secondary");
 renderConcierge(view,{app,add,button,card,pill,sectionTitle,mutate,textField,setAlert,formatDate,first,rerender:()=>render(false)});
 for(const node of taskCards)app.append(node);
}
function adventureUs(){
 heading("The two of us","Your answers, ideas and plans in one place.","Paraclete");coupleStatus(app);
 if(view.submittedPreferences?.length||view.concierge?.sharedPreferences?.length){
  renderCouplePreferences(view,{app,add,button,first,formatDate,openIntake,showTripSummary:true});
 }else{
  const c=card("flat");add(c,"h2",view.own?.consent?"One of you is finished":"Our adventure preferences");
  add(c,"p",view.own?.consent?"Once "+first(view.partnerName)+" finishes, their submitted answers will appear here.":"Answer a few questions about your ideal getaway. You'll both be able to see the submitted answers.");
  button(c,view.own?.consent?"Review my preferences":"Complete my preferences",()=>openIntake(view.planBasicsReady?1:0),"secondary");
 }
 const c=card("flat");button(c,"Return to our adventure",()=>go("plans"),"pc-primary");
 const d=card("flat privacy-card");if(samplePreview){add(d,"h3","About this preview");add(d,"p","These answers are fictional. Refreshing this page resets the sample; no real account or venue search is accessed.");return}add(d,"h3","Your personal access link");add(d,"p","Reopen your original text message to return. Keep the link secure because it identifies you.");add(d,"p","Access ends "+formatDate(view.expiresAt.slice(0,10))+".","muted");
}
function us(){
 if(isParaclete())return adventureUs();
 heading("The two of us","Your private space for this journey.");coupleStatus(app);
 let c=card("flat");add(c,"h2","Discovery sharing");if(view.reveal){pill(c,"Both approved");add(c,"p","You have both approved sharing your survey answers and planning preferences. Your own solo story selection is private.");
 button(c,"Review our discoveries",openReveal,"secondary");button(c,"Withdraw answer sharing",()=>{if(confirm("Withdraw sharing? This hides the shared answers and planning choices and resets episode progress for both spouses. Your submitted answers remain saved."))mutate("withdraw",{},()=>{},"Sharing withdrawn.")},"danger")}
 else if(view.own){pill(c,view.own.consent?"You approved":"Private","neutral");add(c,"p","Your partner can't see your survey answers until both of you submit and approve.");button(c,"Review my answers",startSurvey,"secondary");if(view.own.consent)button(c,"Withdraw sharing permission",()=>mutate("withdraw",{},()=>{},"Sharing withdrawn."),"danger")}
 else{add(c,"p",view.draft?"You have a saved draft. Resume when you're ready.":"You haven't submitted yet.");button(c,view.draft?"Resume my survey":"Start my survey",startSurvey,"secondary")}
 c=card("flat privacy-card");add(c,"h2","Your invitation");add(c,"p","This pilot is connected to your verified couple account. Keep your invitation link private; it is the key to your personal journey.");add(c,"p","Access ends "+formatDate(view.expiresAt.slice(0,10))+". Your submitted survey is retained after the pilot unless it is removed separately.","muted");add(c,"p","Bookmark this private page or reopen your original text whenever you want to return.");button(c,"Refresh status",()=>refresh(true),"secondary");add(app,"p","Anthos · Your shared story.","footer-note")
}
function render(scroll=true){
 if(!view)return;document.body.classList.toggle("paraclete-premium",isParaclete());document.documentElement.classList.toggle("paraclete-premium-root",isParaclete());document.title=isParaclete()?"Paraclete · Our adventure | Anthos":"Anthos · Our journey";document.querySelector('meta[name="theme-color"]')?.setAttribute("content",isParaclete()?"#10281f":"#f8f5ee");if(isParaclete()&&!["plans","intake","us"].includes(screen))screen=root="plans";header();app.replaceChildren();if(screen==="today")today();else if(screen==="journey")journey();else if(screen==="plans")plans();else if(screen==="us")us();else if(screen==="survey"&&!view.reveal&&draft)survey();else if(screen==="intake"&&intakeDraft)intake();else if(screen==="reveal-list"&&view.reveal)revealList();else if(screen==="reveal"&&view.reveal)reveal();else if(["shared","solo"].includes(screen)&&view[screen])episode();else{screen=root="today";header();today()}
 if(scroll){window.scrollTo({top:0,behavior:"instant"});app.focus({preventScroll:true})}
}
(async()=>{if(!samplePreview&&!/^[A-Za-z0-9_-]{43}$/.test(token)){fatal(entryKind==="paraclete"?"To begin planning, open your personal Paraclete invitation from Anthos. Each spouse receives a separate private link.":"Use the individual link Anthos sent to your phone.");return}try{view=await request("read");const redirect=samplePreview?null:pilotRedirect(view.pilotKind??"discovery",location.pathname,token);if(redirect)history.replaceState(null,"",redirect);if(isParaclete())screen=root="plans";else if(!samplePreview){const activity=new URLSearchParams(location.search).get("activity");if(["shared","solo"].includes(activity)&&view[activity]){root="journey";showEpisode(activity)}}render();
 if(samplePreview){
  const demo=await previewModule,switcher=document.querySelector("#preview-switch"),resetter=document.querySelector("#preview-reset");
  const update=async(reset=false)=>{if(busy)return;if(reset)demo.resetDemo();else demo.switchDemoViewer();view=await request("read");acceptConciergeLive(view);intakeDraft=null;draft=null;screen=root="plans";setAlert("");render(true);if(switcher)switcher.textContent="Switch to "+view.partnerName};
  if(switcher){switcher.textContent="Switch to "+view.partnerName;switcher.onclick=()=>update(false)}
  if(resetter)resetter.onclick=()=>update(true);return;
 }
 setInterval(()=>{if(!document.hidden&&!["survey","intake"].includes(screen))refresh()},20000);document.addEventListener("visibilitychange",()=>{if(!document.hidden&&ROOTS.has(screen))refresh()})}catch(e){fatal(e.message)}})();



