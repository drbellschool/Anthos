// Anthos 4.4 Studio: story guidance and one shared illustrated chapter.
// Archived fields stay mounted only for old draft compatibility.
(()=>{
"use strict";
const $=id=>document.getElementById(id);
const node=(tag,cls="",value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=String(value);return n};
const PHASE_IDS=["hook","conflict","discovery","reattempt","outcome","reflection"];
const CHECKPOINT_IDS=PHASE_IDS.slice(0,-1);
const FOUNDATION_FIELDS=["learningObjective","jackExample","jillExample"];
const SCENE_FIELDS=["sceneSetting","sceneStress","sceneTrigger","toneElement","premise","jackMotivation","jillMotivation","boundaries","creativeDirection"];
let current=null,researcher="Gottman",busy=false,opening=false;
let pilot=null,pilotPlayers=[],timedClock=null,tickBusy=false;
let showStudioSection=()=>{};
const initiallyDrafted=new Set();
const skillSymbols={"g-bids":"♡","g-toward":"☏","g-start":"▤","g-patterns":"⚠","g-repair":"↻","g-influence":"◎","g-appreciation":"♧","g-world":"◉","g-meaning":"⌂"};
function lockPath(input){
 if(input.dataset.episodeField)return input.dataset.episodeField;
 if(input.dataset.episodePhase)return "phases."+input.dataset.episodePhase;
 if(input.dataset.checkpointPurpose)return "checkpoints."+input.dataset.checkpointPurpose+".purpose";
 if(input.dataset.checkpointHumor)return "checkpoints."+input.dataset.checkpointHumor+".humorCue";
 return "";
}
function wireLocks(){
 for(const input of document.querySelectorAll("[data-episode-field],[data-episode-phase],[data-checkpoint-purpose],[data-checkpoint-humor]")){
  const key=lockPath(input);
  if(!key||input.parentElement?.classList.contains("episode-lock-wrap"))continue;
  const wrap=node("span","episode-lock-wrap");
  input.parentNode.insertBefore(wrap,input);wrap.append(input);
  const btn=node("button","episode-field-lock","🔓");btn.type="button";btn.dataset.lockPath=key;
  btn.addEventListener("click",()=>{
   if(!current)return;
   const locks=new Set(current.studio.locks||[]);
   if(locks.has(key))locks.delete(key);else locks.add(key);
   current.studio.locks=[...locks];paintLocks();markDirty();
  });
  wrap.append(btn);
 }
 paintLocks();
}
function paintLocks(){
 if(!current)return;
 const selected=new Set(current.studio.locks||[]);
 for(const btn of document.querySelectorAll("[data-lock-path]")){
  const locked=selected.has(btn.dataset.lockPath);
  const input=btn.parentNode.querySelector("textarea,input");
  btn.classList.toggle("active",locked);
  btn.textContent=locked?"🔒":"🔓";
  btn.setAttribute("aria-pressed",String(locked));
  btn.setAttribute("aria-label",(locked?"Unlock ":"Lock ")+btn.dataset.lockPath.replaceAll("."," "));
  btn.title=locked?"Locked against AI changes. Click to unlock.":"Click to keep this exact text when AI rewrites the episode.";
  if(input)input.readOnly=locked;
  btn.parentNode.classList.toggle("is-locked",locked);
 }
}
const note=(msg,isError=false)=>{const n=$("episodeNotice");n.textContent=msg;n.classList.toggle("error",isError)};
const markDirty=()=>{
 if(!current||opening)return;
 current.dirty=true;
 updatePilotControls43();
 $("episodeSavedState").textContent="Unsaved edits";
 $("episodeSavedState").classList.add("modified");
 renderReadiness();
};
function setBusy(on){
 busy=on;
 for(const id of ["episodeGenerate","episodeSave","episodeValidate"])$(id).disabled=on;
 // Re-enable valid pilot controls after save/AI requests have settled.
 updatePilotControls43();
}
async function request(action,data={}){
 const params=new URLSearchParams();
 if(!action){params.set("view","episode-studio");params.set("id",data.id)}
 const res=await fetch("/api/admin"+(action?"":"?"+params),{
  method:action?"POST":"GET",credentials:"same-origin",cache:"no-store",
  headers:action?{"Content-Type":"application/json","x-threefold-admin":"1"}:{},
  ...(action?{body:JSON.stringify({action,...data})}:{})
 });
 const body=await res.json().catch(()=>({error:"Invalid server response."}));
 if(!res.ok||!body.ok)throw Error(body.error||"Episode Studio request failed.");
 return body;
}
const field=name=>document.querySelector('[data-episode-field="'+name+'"]');
const phaseField=name=>document.querySelector('[data-episode-phase="'+name+'"]');
const checkField=(phase,kind)=>document.querySelector('[data-checkpoint-'+kind+'="'+phase+'"]');
function collect(){
 if(!current)return null;
 const s={...current.studio,phases:{...current.studio.phases}};
 for(const item of document.querySelectorAll("[data-episode-field]"))s[item.dataset.episodeField]=item.value;
 for(const p of PHASE_IDS)s.phases[p]=phaseField(p).value;
 s.primarySkill=$("episodePrimary").value;
 s.soloCoach=$("episodeSoloRole").value;
 s.toneApproach=$("episodeToneApproach").value;s.toneIntensity=Number($("episodeIntensity").value);
 s.locks=[...new Set(current.studio.locks||[])];
 s.supportingSkills=[...current.studio.supportingSkills].filter(x=>x!==s.primarySkill).slice(0,2);
 s.checkpoints=CHECKPOINT_IDS.map(afterPhase=>({
  afterPhase,
  audience:checkField(afterPhase,"audience").value,
  waitForReply:checkField(afterPhase,"wait").checked&&checkField(afterPhase,"audience").value!=="none",
  purpose:checkField(afterPhase,"purpose").value,
  humorCue:checkField(afterPhase,"humor").value
 }));
 return s;
}
function paintResearchers(){
 const panel=$("episodeResearchers");panel.replaceChildren();
 const symbols={Gottman:"♡",Schnarch:"◇",Aron:"♧"};
 const descriptions={Gottman:"Connection & Conflict",Schnarch:"Differentiation & Growth",Aron:"Discovery & Expansion"};
 for(const name of ["Gottman","Schnarch","Aron"]){
  const button=node("button","episode-researcher"+(researcher===name?" active":""));
  button.type="button";button.setAttribute("aria-pressed",String(researcher===name));
  button.append(node("span","episode-researcher-icon",symbols[name]),node("strong","",name),
    node("small","",descriptions[name]));
  button.addEventListener("click",()=>{researcher=name;paintResearchers();paintSkills()});
  panel.append(button);
 }
}
function paintSelectedSkills(){
 const box=$("episodeSelectedSkills");if(!box||!current)return;box.replaceChildren();
 const selected=[{id:current.studio.primarySkill,label:"Primary skill"},...Array.from({length:2},(_,i)=>({id:current.studio.supportingSkills[i],label:"Supporting "+(i+1)}))];
 for(const item of selected){
  const skill=current.skills.find(s=>s.id===item.id);
  const card=node("div","episode-selected-card "+(skill?.researcher?.toLowerCase()||"empty")+(item.label==="Primary skill"?" primary":""));
  card.draggable=!!skill;card.dataset.skillId=skill?.id||"";card.append(node("span","episode-drag-handle",skill?"⠿":""),node("span","episode-skill-rank",skill?String(selected.indexOf(item)+1):"+"));const detail=node("span","episode-skill-detail");detail.append(node("small","",item.label+(skill?" · "+skill.researcher:"")),node("strong","",skill?.title||(item.label==="Primary skill"?"Choose a primary skill":"+ Optional skill")));if(skill?.description)detail.append(node("small","episode-selected-description",skill.description));card.append(detail);
  if(skill){card.addEventListener("dragstart",e=>{e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",skill.id)});card.addEventListener("dragover",e=>e.preventDefault());card.addEventListener("drop",e=>{e.preventDefault();const from=e.dataTransfer.getData("text/plain");const order=[current.studio.primarySkill,...current.studio.supportingSkills].filter(Boolean);const start=order.indexOf(from),target=order.indexOf(skill.id);if(start<0||target<0||start===target)return;order.splice(start,1);order.splice(target,0,from);current.studio.primarySkill=order[0];current.studio.supportingSkills=order.slice(1);$("episodePrimary").value=order[0];markDirty();paintSkills();paintSupports();});}
  if(skill){const remove=node("button","episode-selected-remove","×");remove.type="button";remove.title="Remove "+skill.title;remove.setAttribute("aria-label","Remove "+skill.title);
   remove.addEventListener("click",()=>{if(item.label==="Primary skill"){current.studio.primarySkill="";$("episodePrimary").value="";}else current.studio.supportingSkills=current.studio.supportingSkills.filter(id=>id!==skill.id);markDirty();paintSkills();paintSupports();});card.append(remove);}
  box.append(card);
 }
}
function paintSupports(){
 paintSelectedSkills();
 paintDevelopmentalFlow();
 const box=$("episodeSupports");box.replaceChildren();
 if(!current.studio.supportingSkills.length){box.append(node("span","","Choose from the skill library."));return}
 for(const id of current.studio.supportingSkills){
  const skill=current.skills.find(x=>x.id===id);if(!skill)continue;
  const button=node("button","episode-support-pill",skill.title+" ×");
  button.type="button";button.title="Remove supporting skill";
  button.addEventListener("click",()=>{
   current.studio.supportingSkills=current.studio.supportingSkills.filter(x=>x!==id);
   markDirty();paintSkills();paintSupports();
  });
  box.append(button);
 }
}
function paintSkills(){
 if(!current)return;
 const box=$("episodeSkillList");box.replaceChildren();
 for(const skill of current.skills.filter(x=>x.researcher===researcher)){
  const isPrimary=current.studio.primarySkill===skill.id;
  const isSupporting=current.studio.supportingSkills.includes(skill.id);
  const card=node("article","episode-skill"+(isPrimary?" primary":"")+(isSupporting?" supporting":""));
  const pick=node("button","episode-skill-check",isPrimary?"✓":isSupporting?"＋":"");
  pick.type="button";pick.setAttribute("aria-pressed",String(isPrimary||isSupporting));
  pick.setAttribute("aria-label",(isPrimary||isSupporting?"Remove selected skill: ":"Select skill: ")+skill.title);
  pick.title=isPrimary||isSupporting?"Remove selected skill":"Select as primary or supporting skill";
  pick.addEventListener("click",()=>{
   if(isPrimary){current.studio.primarySkill=current.studio.supportingSkills.shift()||"";}
   else if(isSupporting){current.studio.supportingSkills=current.studio.supportingSkills.filter(x=>x!==skill.id);}
   else if(!current.studio.primarySkill){current.studio.primarySkill=skill.id;}
   else if(current.studio.supportingSkills.length<2){current.studio.supportingSkills.push(skill.id);}
   else{note("Select up to three skills. Remove one before adding another.",true);return;}
   $("episodePrimary").value=current.studio.primarySkill;
   markDirty();paintSkills();paintSupports();
  });
  const icon=node("span","episode-skill-icon",skillSymbols[skill.id]||(skill.researcher==="Schnarch"?"◇":"♧"));
  icon.setAttribute("aria-hidden","true");
  const desc=node("div","episode-skill-text");
  desc.append(node("strong","",skill.title),node("small","",skill.description));
  const entries=current.skillUsage?.[skill.id]||[];
  const tools=node("div","episode-skill-tools");
  const count=node("span","episode-usage-count",String(entries.length));
  count.title=entries.length+" saved episode"+(entries.length===1?"":"s");
  const infoWrap=node("span","episode-info-wrap"),info=node("button","episode-skill-info","i");
  info.type="button";info.setAttribute("aria-label","Episodes using "+skill.title);
  info.setAttribute("aria-expanded","false");
  const placeTooltip=()=>{
   const rect=info.getBoundingClientRect();
   tooltip.style.left=Math.max(8,Math.min(window.innerWidth-252,rect.right-230))+"px";
   tooltip.style.top=Math.max(8,Math.min(window.innerHeight-230,rect.bottom+7))+"px";
  };
  info.addEventListener("mouseenter",placeTooltip);
  info.addEventListener("focus",placeTooltip);
  info.addEventListener("click",()=>{
   placeTooltip();
   const open=infoWrap.classList.toggle("open");
   info.setAttribute("aria-expanded",String(open));
  });
  info.addEventListener("blur",()=>{
   infoWrap.classList.remove("open");info.setAttribute("aria-expanded","false");
  });
  const tooltip=node("span","episode-info-tooltip");
  tooltip.append(node("strong","",entries.length+" saved "+(entries.length===1?"episode":"episodes")));
  if(entries.length){for(const episode of entries)tooltip.append(node("span","episode-usage-item",episode.title))}
  else tooltip.append(node("span","episode-usage-item","No saved episode uses this objective yet."));
  infoWrap.append(info,tooltip);
  const support=node("button","episode-skill-add"+(isSupporting?" added":""),isSupporting?"−":"+");
  support.type="button";support.disabled=isPrimary;
  support.setAttribute("aria-pressed",String(isSupporting));
  support.setAttribute("aria-label",(isSupporting?"Remove supporting skill: ":"Add supporting skill: ")+skill.title);
  support.title=isSupporting?"Remove supporting objective":"Add supporting objective";
  support.addEventListener("click",()=>{
   if(isSupporting)current.studio.supportingSkills=current.studio.supportingSkills.filter(x=>x!==skill.id);
   else if(current.studio.supportingSkills.length>=2){
    note("Choose at most two supporting skills. Remove one first.",true);return;
   }else current.studio.supportingSkills=[...current.studio.supportingSkills,skill.id];
   markDirty();paintSkills();paintSupports();
  });
  tools.append(count,infoWrap,support);
  card.append(pick,icon,desc,tools);box.append(card);
 }
}
function labeledTextarea(labelText,datasetKey,value,max,placeholder){
 const label=node("label","",labelText),area=node("textarea");
 area.rows=2;area.maxLength=max;area.placeholder=placeholder||"";
 area.dataset[datasetKey]=value;area.addEventListener("input",markDirty);
 label.append(area);return label;
}
const DEVELOPMENT_NAMES=["Recognize","Interpret","Navigate","Regulate","Differentiate","Discover"];
const DEVELOPMENT_OBJECTIVES=["Identify the concrete problem and competing legitimate needs.","Distinguish assumptions, facts and each partner's perspective.","Try a meaningful response and encounter its consequence.","Respond to emotional pressure without assuming improvement.","Hold a personal position while staying open to the other person.","Reflect on actual successes, failures and unresolved issues."];
const DEVELOPMENT_EVIDENCE=["Identifies a need or ignores it; notices the decision before acting.","Checks an assumption or substitutes blame for understanding.","Listens, proposes, dismisses or acts unilaterally.","Remains engaged, takes a practical step, attacks or withdraws.","Owns a choice, respects autonomy or demands surrender.","Names a concrete consequence and a voluntary next step."];
const DEVELOPMENT_WEIGHTS=[[5,3,4],[5,5,4],[5,3,5],[5,4,3],[5,3,5],[5,4,5]];
function paintDevelopmentalFlow(){
 const host=$("episodeDevelopmentalFlow");if(!host||!current)return;host.replaceChildren();
 const days=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
 const beats=["Meet the dilemma","See both perspectives","Choices have consequences","Find a turning point","Explore connection","Resolve the story","Reflect with Sophia"];
 const normalized={};const prior=current.studio.developmentalFlow||{};
 host.append(node("h5","","Seven-day chapter"),node("p","episode-editorial-note","These are optional author directions. The actual story grows from both spouses' contributions, not a prewritten script."));
 for(const [index,day] of days.entries()){
  const detail=node("details","episode-phase-fold");detail.open=index===0;
  const title=node("summary","episode-phase-head");title.append(node("span","episode-phase-number",index+1),node("strong","",day+" — "+beats[index]));detail.append(title);
  if(index<6){
   const id=PHASE_IDS[index],old=prior[id]||{};
   const v={objective:old.objective||DEVELOPMENT_OBJECTIVES[index],evidence:old.evidence||DEVELOPMENT_EVIDENCE[index],emphasis:{...(old.emphasis||{})}};normalized[id]=v;
   const wrap=node("label","","Optional story direction"),area=node("textarea");area.rows=2;area.maxLength=600;area.value=v.objective;
   area.addEventListener("input",()=>{v.objective=area.value;markDirty()});wrap.append(area);detail.append(wrap);
  }
  detail.append(node("p","episode-editorial-note",index<5?"Illustration, short story, Sophia, and both authors' next-page contributions.":index===5?"The final scene resolves what the authors have created.":"A completed chapter and a warm reflection from Sophia."));host.append(detail);
 }
 current.studio.developmentalFlow=normalized;
}
function renderStoryboard(){
 const root=$("episodePhases");root.replaceChildren();
 for(const [index,p] of current.phases.entries()){
  const row=node("article","episode-phase-row");const fold=node("details","episode-phase-fold");if(index===0)fold.open=true;
  const title=node("summary","episode-phase-head");
  title.append(node("span","episode-phase-number",index+1),node("strong","",p.title));
  const body=node("div");
  body.append(node("small","",p.hint));
  const summary=node("textarea");
  summary.dataset.episodePhase=p.id;summary.maxLength=850;summary.rows=2;
  summary.placeholder="AI-drafted story objective and consequence; no scripted texts.";
  summary.setAttribute("aria-label",p.title+" story summary");
  summary.addEventListener("input",markDirty);
  body.append(summary);fold.append(title,body);row.append(fold);root.append(row);
  if(index===current.phases.length-1)continue;
  const next=current.phases[index+1];
  const card=node("section","episode-intervention");
  card.dataset.audience="none";
  const header=node("div","episode-intervention-head");
  header.append(node("strong","","✉ Check-in "+(index+1)),node("small","",p.title+" → "+next.title));
  const top=node("div","episode-intervention-top");
  const audienceLabel=node("label","","Who should text privately?");
  const select=node("select");
  select.dataset.checkpointAudience=p.id;
  select.setAttribute("aria-label","Recipients for check-in after "+p.title);
  const choices=[
   ["none","No intervention — story continues"],
   ["jack","Jack → husband only"],
   ["both","Jack + Jill → both, separately"],
   ["jill","Jill → wife only"]
  ];
  for(const [value,label] of choices){
   const option=node("option","",label);option.value=value;
   if(current.mode==="individual"&&value!=="none"&&value!==current.studio.soloCoach)option.disabled=true;
   select.append(option);
  }
  audienceLabel.append(select);
  const wait=node("label","episode-wait");
  const input=document.createElement("input");input.type="checkbox";input.dataset.checkpointWait=p.id;
  wait.append(input,node("span","","Wait for reply"));
  top.append(audienceLabel,wait);
  const detail=node("div","episode-intervention-details");
  detail.append(
   labeledTextarea("Why this is a meaningful turning point","checkpointPurpose",p.id,600,
      "A concrete dilemma inviting the authors to shape what happens next."),
   labeledTextarea("Your humor cue at this moment (optional)","checkpointHumor",p.id,700,
      "A funny complication or callback; never a forced SMS punchline.")
  );
  const empty=node("span","episode-intervention-empty","No pause here. Jack and Jill carry the story forward autonomously.");
  select.addEventListener("change",()=>{
   card.dataset.audience=select.value;
   detail.hidden=select.value==="none";
   empty.hidden=select.value!=="none";
   wait.classList.toggle("muted",select.value==="none");
   input.disabled=select.value==="none";
   if(select.value==="none")input.checked=false;
   markDirty();
  });
  input.addEventListener("change",markDirty);
  card.append(header,top,detail,empty);fold.append(card);
 }
 wireLocks();
}
// Historical metadata is retained for compatibility.
// decision rules consumed by the engine—not a separate screenplay or mock-up.
function canLaunch44(){return !!current&&current.mode==="shared"&&!!current.studio.primarySkill&&!!(field("premise")?.value||current.studio.premise)?.trim()}
function updatePilotControls43(){
 const button=$("episodeLaunchPilot44");if(button)button.disabled=busy||!canLaunch44();
 const hint=$("episodePilotEmpty");if(hint)hint.textContent=!current?"Choose a shared episode to begin.":current.mode!=="shared"?"Individual episodes can be edited; this pilot is for two co-authors.":!current.studio.primarySkill?"Choose a primary relationship objective.":!current.studio.premise?.trim()?"Add a story premise.":"Ready to create your illustrated chapter. Both contributions unlock the next page.";
}
function renderWorld43(){}
function populate(){
 if(!current)return;
 opening=true;
 const s=current.studio;
 for(const item of document.querySelectorAll("[data-episode-field]"))item.value=s[item.dataset.episodeField]||"";
 for(const p of PHASE_IDS)phaseField(p).value=s.phases?.[p]||"";
 for(const item of s.checkpoints||[]){
  const select=checkField(item.afterPhase,"audience");
  if(!select)continue;
  select.value=item.audience||"none";
  const parent=select.closest(".episode-intervention");
  if(!select.value)select.value="none";
  parent.dataset.audience=select.value;
  const enabled=select.value!=="none";
  parent.querySelector(".episode-intervention-details").hidden=!enabled;
  parent.querySelector(".episode-intervention-empty").hidden=enabled;
  const wait=checkField(item.afterPhase,"wait");
  wait.checked=!!item.waitForReply&&enabled;wait.disabled=!enabled;
  checkField(item.afterPhase,"purpose").value=item.purpose||"";
  checkField(item.afterPhase,"humor").value=item.humorCue||"";
 }
 $("episodePrimary").value=s.primarySkill||"";
 $("episodeSoloWrap").hidden=current.mode!=="individual";
 $("episodeSoloRole").value=s.soloCoach||"jack";
 $("episodeStudioTitle").textContent=s.title||"Untitled episode";
 $("episodeMeta").textContent=(current.mode==="shared"?"SHARED · Jack and Jill":
 "INDIVIDUAL · editorial draft")+
 " · Episode Studio 5.5";
 $("episodePetal").textContent=current.petal;
 const scenePetal=$("episodeScenePetalLabel");if(scenePetal)scenePetal.textContent=current.petal.replaceAll("-"," ");
 const reviewSelect=$("episodeStatusSelect");if(reviewSelect)reviewSelect.value=current.status||"draft";
 const status=$("episodeStatusLabel");if(status)status.textContent=(current.status||"draft").replaceAll("_"," ");
 for(const badge of document.querySelectorAll("[data-mode-choice]")){const selected=badge.dataset.modeChoice===(current.mode==="shared"?"shared":s.soloCoach||"jack");badge.classList.toggle("active",selected);badge.setAttribute("aria-pressed",String(selected))}
 $("episodeModeBanner").textContent=current.mode==="shared"?"👥 Couple episode · Sophia welcomes both authors; each guides one character.":"👤 Individual editorial draft · shared preview requires two authors.";
 $("episodeToneApproach").value=s.toneApproach||"balanced";$("episodeIntensity").value=s.toneIntensity||3;$("episodeIntensityValue").textContent=$("episodeIntensity").value+" / 5";
 $("episodeFoundationLock").textContent=FOUNDATION_FIELDS.every(k=>(s.locks||[]).includes(k))?"🔓 Unlock foundation":"✓ Approve & lock foundation";
 $("episodeSceneLock").textContent=SCENE_FIELDS.every(k=>(s.locks||[]).includes(k))?"🔓 Unlock scene and tone":"✓ Approve & lock scene and tone";
 $("episodeSavedState").textContent=current.dirty?"Unsaved edits":current.hasSaved?"Saved draft":"New draft";
 $("episodeSavedState").classList.toggle("modified",current.dirty);
 wireLocks();
 const primary=current.skills.find(x=>x.id===s.primarySkill);
 if(primary)researcher=primary.researcher;
 paintResearchers();paintSkills();paintSupports();
 opening=false;renderReadiness();renderWorld43();updatePilotControls43();
 document.dispatchEvent(new CustomEvent("anthos-episode-populated"));
}
function validation(){
 const s=collect();if(!s)return [];
 return [["Primary relationship skill",!!s.primarySkill],["Story premise",!!s.premise.trim()],["Distinct character motivations",!!s.jackMotivation.trim()&&!!s.jillMotivation.trim()],["Setting and opening situation",!!s.sceneSetting.trim()&&!!s.sceneTrigger.trim()],["Tone and humor direction",!!s.tone.trim()||!!s.humorNotes.trim()],["Ending and reflection guidance",!!s.closureCriteria.trim()&&!!s.reflectionPrompt.trim()]];
}
function renderReadiness(){
 if(!current)return;const checks=validation(),box=$("episodeReadiness");box.replaceChildren();
 const n=checks.filter(x=>x[1]).length;box.append(node("p","episode-summary",n+" of "+checks.length+" editorial checks complete"));
 const headline=$("episodeReadinessHeadline");if(headline)headline.textContent=n+" / "+checks.length+" editorial checks complete";
 for(const [label,passed] of checks){const row=node("div","episode-check"+(passed?" ok":""));row.append(node("span","",passed?"✓":"○"),node("span","",label));box.append(row)}
 box.append(node("p","episode-editorial-note","Only a primary skill and premise are required for a shared chapter. Other guidance is optional; the authors' choices determine the outcome."));
}
function closePilot(clearRoom=false){
 if(timedClock){clearInterval(timedClock);timedClock=null;}
 for(const instance of pilotPlayers)instance?.destroy();
 pilotPlayers=[];
 if(clearRoom)pilot=null;
 const board=$("episodePilotBoard");if(board)board.hidden=true;
}
async function pilotEpisode(reset=false){
 if(!current||busy)return;
 if(current.mode!=="shared"){note("This storybook pilot needs two co-authors.",true);return}
 if(current.dirty||!current.hasSaved){note("Saving your story guidance…");if(!await save())return;}
 if(!canLaunch44()){note("Choose a primary relationship skill and add a story premise.",true);return}
 if(!window.Anthos4Player){note("Storybook reader did not load. Refresh the page.",true);return}
 if(pilot&&!confirm("Start a new chapter? The previous invitation links will be retired, but its story remains archived."))return;
 setBusy(true);note("Opening your shared storybook…");
 try{
  const previousRoomId=pilot?.roomId||null;
  const room=await request("episode-studio-pilot-v4",{scenarioId:current.id,previousRoomId,pilotVersion:"4.4.0",fastForward:true});
  closePilot();pilot=room; $("episodePilotEmpty").hidden=true;showStudioSection("pilot");
  const board=$("episodePilotBoard");board.hidden=false;
  const jack=$("episodeHusbandLink"),jill=$("episodeWifeLink");
  jack.href=room.invitations.jack;jill.href=room.invitations.jill;
  $("episodePilotStatus").textContent=(previousRoomId?(room.previousRetired?"Previous test archived and its links retired. ":"Previous chapter preserved; its links may remain valid. "):"")+"One shared chapter · two contributions · automatic illustrations. Fast-forward preview.";
  pilotPlayers=[window.Anthos4Player.mount($("episodeSharedPlayer"),new URL(jack.href).searchParams.get("invite"),{secondInvite:new URL(jill.href).searchParams.get("invite")})];
  let audit=$("episodeDirectorAudit");if(!audit){audit=node("details","episode-pilot-plan");audit.id="episodeDirectorAudit";board.append(audit)}audit.replaceChildren();audit.open=false;audit.append(node("summary","","Storybook quality log · administrator only"));const results=node("div","");const refresh=node("button","button","Refresh chapter audit");refresh.type="button";refresh.onclick=async()=>{try{const report=await request("episode-studio-storybook-review",{roomId:room.roomId});results.replaceChildren(node("p","","Director revision "+report.revision+" · quality revision "+(report.qualityRevision||0)+" · "+report.stage));for(const p of report.pages){const block=node("section","episode-editorial-note");block.append(node("strong","",p.day+" · "+p.title),node("p","","Jack: "+(p.jack||"—")+" · Jill: "+(p.jill||"—")+" · artwork "+p.art+" ("+p.attempts+" requests)"),node("p","",p.world.join(" | ")));const story=node("details","episode-audit-story");story.append(node("summary","","Read actual page and illustration"),node("p","episode-audit-narration",p.story||""),node("p","","Sophia: "+(p.sophia||"")),node("p","","Takeaway: "+(p.takeaway||"")),node("p","","Focal artwork brief: "+(p.artBrief||"")));if(p.art==="ready"){const artHost=node("div","episode-audit-art");story.append(artHost);const artButton=node("button","button","View actual illustration");artButton.type="button";artButton.onclick=async()=>{artButton.disabled=true;try{const invite=new URL(jack.href).searchParams.get("invite");const res=await fetch("/api/jack-jill-v4?artDay="+p.phaseIndex,{headers:{"x-anthos-v4-invite":invite},credentials:"omit",cache:"no-store"});if(!res.ok||!res.headers.get("content-type")?.startsWith("image/jpeg"))throw Error("Artwork could not be retrieved using this chapter invitation.");const blob=await res.blob();const url=URL.createObjectURL(blob);const image=node("img","episode-audit-art-image");image.alt="Actual illustration for "+p.title;image.onload=image.onerror=()=>URL.revokeObjectURL(url);image.src=url;artHost.replaceChildren(image)}catch(e){artHost.replaceChildren(node("p","",e.message));artButton.disabled=false;artHost.append(artButton)}};artHost.append(artButton)}block.append(story);if(p.quality){block.append(node("p","","Provisional narrative quality: "+p.quality.mean+"/10 · "+Object.entries(p.quality.scores).map(([k,v])=>k+" "+v).join(" · ")),node("p","","Skill evidence: "+p.quality.skillEvidence),node("p","","Commitment test/proof: "+p.quality.commitmentBeat),node("p","","Visual focus: "+p.quality.visualMoment),node("p","","Revision: "+p.quality.revisionSuggestion))}else block.append(node("p","","No premium quality report recorded."));results.append(block)}results.append(node("p","","I = incorporated; A = adapted; R = resisted with evidence. Model-stage timings and rejected artwork categories appear in server logs. Scores are provisional; human acceptance requires full chapter and actual image review."))}catch(e){results.replaceChildren(node("p","",e.message))}};audit.append(refresh,results);board.scrollIntoView({behavior:"smooth",block:"start"});note("Your storybook is open. Join both roles below, or share the individual links.");
 }catch(e){note(e.message,true)}finally{setBusy(false);updatePilotControls43();$("episodePilotReset").disabled=false}
}
async function copyPilot(which){
 const url=pilot?.invitations?.[which];
 if(!url)return;
 try{await navigator.clipboard.writeText(url);
  $("episodePilotStatus").textContent=(which==="jack"?"Husband":"Wife")+" private invitation copied.";
 }catch{$("episodePilotStatus").textContent="Copy unavailable. Use the invitation link above."}
}
async function autoDraftMissingDetails(){
 if(!current||busy||initiallyDrafted.has(current.id))return;
 const draft=collect();
 if(!draft.primarySkill||draft.premise.trim().length<75)return;
 const fields=["sceneSetting","sceneStress","sceneTrigger","toneElement","jackExample","jillExample",
  "sophiaIntro","jackMotivation","jillMotivation","boundaries","researchNotes","closureCriteria","reflectionPrompt"];
 const missing=fields.filter(key=>!draft[key].trim()&&!draft.locks.includes(key));
 if(!missing.length)return;
 const episodeId=current.id,version=current.version,mode=current.mode;
 initiallyDrafted.add(episodeId);
 note("Preparing suggestions for missing scene and character details. Existing and locked text will remain unchanged.");
 try{
  const result=await request("episode-studio-generate",{
   id:episodeId,mode,studio:draft,
   direction:"Draft concrete, distinctive and vivid missing scene details, Jack/Jill experiences, Sophia introduction and research-based closure. Never rewrite locked or existing author-provided text."
  });
  // Response may arrive after someone switches episodes or saves a new version.
  if(!current||current.id!==episodeId||current.version!==version||current.mode!==mode||current.dirty)return;
  let applied=0;
  for(const key of missing){
   const box=field(key);
   if(box&&!box.value.trim()&&!current.studio.locks.includes(key)){
    const suggestion=result.studio?.[key];
    if(typeof suggestion==="string"&&suggestion.trim()){box.value=suggestion;applied++}
   }
  }
  if(applied){markDirty();document.dispatchEvent(new CustomEvent("anthos-episode-populated"));
   note("AI proposed "+applied+" missing editorial details. Edit and lock what you like; nothing has been saved automatically.");}
 }catch(error){
  if(current?.id===episodeId)note("Saved episode loaded. Missing-field suggestions were unavailable: "+error.message,true);
 }
}
async function openEditor(id,petal,mode){
 if(busy)return;
 if(current?.dirty&&!confirm("Discard unsaved changes and open another episode?"))return;
 closePilot(true);
 const studio=$("episodeStudio");
 studio.hidden=false;$("jj2Browse").hidden=true;
 document.querySelector('[data-studio-page="deepdives"]').classList.add("studio-editing");
 $("episodeStudioTitle").textContent="Loading episode…";note("Loading objectives and story flow…");
 try{
  const data=await request(null,{id});
  current={id,petal:data.scenario.petal_slug||petal,mode:data.scenario.mode||mode,status:data.scenario.status||"draft",studio:data.studio,skills:data.skills,skillUsage:data.skillUsage||{},phases:data.phases,behaviorRubrics:data.behaviorRubrics||{},behaviorScale:data.behaviorScale||[],
   version:data.scenario.content_version,hasSaved:data.scenario.episode_saved,dirty:false};
  renderStoryboard();
  const select=$("episodePrimary");select.replaceChildren();
  const blank=node("option","","Choose a relationship objective");blank.value="";select.append(blank);
  for(const skill of current.skills){const o=node("option","",skill.researcher+" · "+skill.title);o.value=skill.id;select.append(o)}
  populate();
  if($("episodeStudioPetal"))$("episodeStudioPetal").value=current.petal;
  document.dispatchEvent(new CustomEvent("anthos-episode-selected",{detail:{id:current.id,petal:current.petal}}));
  if($("episodeStudioPicker"))$("episodeStudioPicker").value=String(id);
  try{localStorage.setItem("anthos.studio.lastEpisodeId",String(id))}catch{}
  note(data.scenario.episode_saved?"Saved story guidance loaded.":"Episode selected. Choose a skill and premise, then launch the storybook.");
  // Never silently AI-draft a saved episode on open; this previously
  // marked completed drafts "Unsaved edits" and blocked launch.
  // Editorial AI drafting is an explicit user action.
  window.scrollTo({top:0,behavior:"smooth"});
 }catch(error){note(error.message,true);current=null}
}
async function generate(){
 if(!current||busy)return;
 if(current.dirty&&!confirm("AI will rewrite the UNLOCKED fields and keep locked text unchanged. Continue?"))return;
 setBusy(true);note("AI is preparing six story phases and targeted private interventions. Nothing will save automatically.");
 try{
  const before=collect();
  const data=await request("episode-studio-generate",{
   id:current.id,mode:current.mode,direction:field("creativeDirection").value,studio:before
  });
  current.studio=data.studio;current.dirty=true;renderStoryboard();populate();
  note("AI revised unlocked fields with "+(data.model||"OpenAI")+". "+
   (current.studio.locks?.length||0)+" locked text boxes remain unchanged. Save when ready.");
 }catch(error){note(error.message,true)}finally{setBusy(false)}
}
async function save(){
 if(!current||busy)return false;
 const s=collect();
 if(s.title.trim().length<5||s.premise.trim().length<75||s.learningObjective.trim().length<12){
  note("Before saving, add a clear title, a descriptive premise, and a learning objective.",true);
  return false;
 }
 setBusy(true);note("Saving story guidance…");
 try{
  const result=await request("episode-studio-save",{id:current.id,content_version:current.version,mode:current.mode,status:current.status,studio:s});
  current.version=result.content_version;current.studio=result.studio;current.mode=result.mode||current.mode;current.status=result.status||current.status;current.hasSaved=true;current.dirty=false;updatePilotControls43();
   document.dispatchEvent(new CustomEvent("anthos-episode-saved",{detail:{id:current.id}}));
  current.skillUsage=result.skillUsage||current.skillUsage;paintSkills();
  $("episodeSavedState").textContent="Saved · v"+current.version;
  $("episodeSavedState").classList.remove("modified");
  note("Story guidance saved. Existing chapters are unchanged. No SMS was sent.");
  renderReadiness();
  return true;
 }catch(error){note(error.message,true);return false}finally{setBusy(false)}
}
function back(){
 if(busy)return;
 if(current?.dirty&&!confirm("Leave without saving your episode changes?"))return;
 closePilot(true);
 current=null;
 $("episodeStudio").hidden=true;$("jj2Browse").hidden=false;
 document.querySelector('[data-studio-page="deepdives"]').classList.remove("studio-editing");
 $("jj2Notice").textContent="Choose an episode to open its Objective & Story Flow Studio.";
 window.scrollTo({top:0,behavior:"smooth"});
}
async function generateProblem(){
 if(!current||busy)return;
 const input=field("learningObjective");
 if(collect().locks.includes("learningObjective")){note("Unlock the problem statement before AI drafting.",true);return;}
 if(!collect().primarySkill){note("Choose a primary skill first.",true);return;}
 const before=collect();setBusy(true);$("episodeProblemGenerate").disabled=true;
 note("Drafting the episode problem statement from the selected skills and existing storyline…");
 try{
  const skills=[before.primarySkill,...before.supportingSkills].map(id=>current.skills.find(s=>s.id===id)).filter(Boolean).map(s=>s.researcher+": "+s.title);
  const direction=[before.creativeDirection,"Write a concrete relationship PROBLEM STATEMENT, not a solution or practice instruction, in learningObjective. Preserve the episode title, premise, original storyline, characters and locked direction. Center the tension on: "+skills.join("; ")].filter(Boolean).join("\n");
  const result=await request("episode-studio-generate",{id:current.id,mode:current.mode,direction,studio:before});
  const candidate=result.studio?.learningObjective?.trim();
  if(!candidate||candidate.length<12)throw Error("AI did not return a usable problem statement.");
  input.value=candidate.slice(0,450);markDirty();
  note("Problem statement drafted; all other fields remain unchanged. Review and save when ready.");
 }catch(error){note(error.message,true)}finally{setBusy(false);$("episodeProblemGenerate").disabled=false;}
}
async function draftOnly(targets,direction){
 if(!current||busy)return;
 const before=collect();const editable=targets.filter(t=>!before.locks.includes(t));if(!editable.length){note("All requested fields are locked. Unlock a field to draft it.",true);return;}
 setBusy(true);
 try{
  const data=await request("episode-studio-generate",{id:current.id,mode:current.mode,direction,studio:before});
  for(const key of editable){const value=data.studio[key];if(typeof value==="string")field(key).value=value;}
  markDirty();note("AI draft applied only to the requested unlocked fields. Review and save when ready.");
 }catch(e){note(e.message,true)}finally{setBusy(false)}
}
async function draftPhasesOnly(){
 if(!current||busy)return;
 const before=collect();
 if(!before.primarySkill||before.premise.trim().length<75){
  note("Choose the primary relationship skill and establish the episode premise before drafting its six phases.",true);return;
 }
 setBusy(true);
 note("Drafting unlocked six-phase directions and optional private check-ins around your locked editorial choices…");
 try{
  const result=await request("episode-studio-generate",{
   id:current.id,mode:current.mode,
   direction:"Draft optional weekly story guidance, never a fixed plot or ending. Do not change the skills, premise, characters or approved creative details.",
   studio:before
  });
  const next={...before,phases:{...before.phases},checkpoints:before.checkpoints.map(x=>({...x}))};
  for(const id of PHASE_IDS){
   if(!before.locks.includes("phases."+id))next.phases[id]=result.studio.phases[id]||before.phases[id];
  }
  for(const [i,old] of before.checkpoints.entries()){
   const fresh=result.studio.checkpoints[i]||old;
   const key="checkpoints."+old.afterPhase;
   const existingRecipient=old.audience!=="none";
   next.checkpoints[i]={
    ...old,
    audience:existingRecipient?old.audience:fresh.audience,
    waitForReply:existingRecipient?old.waitForReply:fresh.waitForReply,
    purpose:before.locks.includes(key+".purpose")?old.purpose:fresh.purpose,
    humorCue:before.locks.includes(key+".humorCue")?old.humorCue:fresh.humorCue
   };
  }
  current.studio=next;renderStoryboard();populate();markDirty();
  note("Only unlocked story directions and intervention content were drafted. Review the six phases and save when ready.");
 }catch(error){note(error.message,true)}finally{setBusy(false)}
}
function toggleEditorialLock(fields,button,lockedLabel,unlockedLabel){
 if(!current)return;
 const locks=new Set(collect().locks),all=fields.every(k=>locks.has(k));
 for(const k of fields)all?locks.delete(k):locks.add(k);
 current.studio.locks=[...locks];paintLocks();markDirty();button.textContent=all?unlockedLabel:lockedLabel;
}
function setup(){
 if(!$("episodeStudio"))return;
 // Relocate actual input elements, never duplicate them. IDs, input listeners and locks
 // stay attached to the same DOM nodes even when their presentation changes.
 const studio=$("episodeStudio"),layout=studio.querySelector(".episode-layout");
 const foundation=studio.querySelector(".episode-objectives");
 const story=studio.querySelector(".episode-story");
 const creative=studio.querySelector(".episode-humor");
 const basics=story.querySelector(".episode-basics");
 const mode=story.querySelector(".episode-design-top");
 const sceneGrid=story.querySelector(".episode-scene-grid");
 const sceneDetails=Array.from(sceneGrid.querySelectorAll(":scope > details"));
 const sceneFields=sceneDetails[0],toneFields=sceneDetails[1];
 const sceneActions=story.querySelector(".episode-scene-approval");
 const sceneDraft=$("episodeSceneDraft"),sceneLock=$("episodeSceneLock"),flowDraft=$("episodeFlowDraft");
 const intro=story.querySelector(".episode-intro");
 const flowHeading=story.querySelector(".episode-flow-heading");
 const flowActions=story.querySelector(".episode-flow-actions"),phases=$("episodePhases");
 const ending=story.querySelector(".episode-final-notes");
 const researchLabel=field("researchNotes").closest("label");
 const readiness=$("episodeReadiness");
 const readinessSection=readiness.closest(".episode-right-section");

 // Compact top rail: detailed checks available on demand, not nine rows by default.
 const readinessHost=document.createElement("details");readinessHost.className="episode-readiness-rail";
 const readinessSummary=document.createElement("summary");readinessSummary.className="episode-readiness-top";
 const readinessTitle=node("strong","","◎ Episode Goals & Readiness");
 const readinessHeadline=node("span","episode-readiness-headline","Choose an episode");
 readinessHeadline.id="episodeReadinessHeadline";
 readinessSummary.append(readinessTitle,readinessHeadline);readinessHost.append(readinessSummary,readiness);
 studio.querySelector(".episode-workflow").before(readinessHost);
 readinessSection.remove();

 const nav=document.createElement("nav");nav.className="episode-side-nav";nav.setAttribute("aria-label","Episode editorial sections");
 const stage=document.createElement("div");stage.className="episode-panel-stage";
 const specs=[
  ["","Studio Home","home","⌂","Episode production overview"],
  ["01","Episode Design","design","♡","Curriculum, characters and story development"],
  ["02","Comic Studio","comic","▤","Pages, dialogue and artwork"],
  ["03","Sophia & Learning","sophia","✿","Evidence, questions, research and reading"],
  ["04","Review & Launch","certify","✓","Quality, approval and private pilot"],
  ["","User Stats & Responses","stats","▥","Participation and shared ideas"],
  ["","Foundation","foundation","♡","Skills and learning objectives"],
  ["","Story Design","story","⌖","Characters, setting and creative direction"],
  ["","Weekly Rhythm","flow","▤","Development, continuity and resolution"],
  ["Legacy","Storybook Preview","pilot","▤","Archived 4.4 preview"]
 ];
 const designKeys=["design","foundation","story","flow"], panels={};let latestComic=null;
 for(const [number,title,key,symbol,description] of specs){
  const primary=!["foundation","story","flow","pilot"].includes(key);
  if(primary){const button=node("button","episode-side-tab");button.type="button";button.dataset.panel=key;button.setAttribute("aria-controls","episode-panel-"+key);
   const words=node("span","episode-side-words");words.append(node("strong","",(number?number+" · ":"")+title),node("small","",description));button.append(node("span","episode-side-icon",symbol),words,node("span","episode-side-chevron","›"));nav.append(button);button.addEventListener("click",()=>showStudioSection(key));}
  const panel=node("section","episode-side-panel");panel.dataset.panel=key;panel.id="episode-panel-"+key;
  const heading=node("header","episode-side-heading");heading.append(node("span","episode-panel-icon",symbol));
  const headingCopy=node("div","episode-side-heading-copy");headingCopy.append(node("h4","",(number?number+" · ":"")+title),node("p","",description));heading.append(headingCopy);panel.append(heading);stage.append(panel);panels[key]=panel;
 }
 const designTabs=node("div","episode55-design-tabs");designTabs.setAttribute("aria-label","Episode design tools");
 for(const [key,label] of [["design","Overview"],["foundation","Curriculum"],["story","Characters & direction"],["flow","Story arc & ending"]]){const b=node("button","episode55-subtab",label);b.type="button";b.dataset.design=key;b.onclick=()=>showStudioSection(key);designTabs.append(b)}
 const masthead=node("div","episode56-masthead");
 const logo=node("div","episode56-logo");logo.append(node("strong","","❋ anthos"),node("small","","T H R E E F O L D"));
 const brandTitle=node("div","episode56-brand-title");brandTitle.append(node("strong","","Episode Studio"),node("small","","DESIGN · CREATE · TEACH · RELEASE"));
 const brandArt=node("div","episode56-brand-art");
 const version=node("div","episode56-version");version.append(node("strong","","Anthos 5.5"),node("small","","Unified Episode Studio"));
 masthead.append(logo,brandTitle,brandArt,version);
 studio.prepend(masthead);
 const home=node("div","episode55-home"),overview=node("div","episode55-overview");
 panels.home.append(home);panels.design.append(overview);
 const summaryNav=(parent,label,key)=>{const b=node("button","episode55-action",label);b.type="button";b.onclick=()=>showStudioSection(key);parent.append(b)};
 const card=(parent,title,kind="")=>{const box=node("section","episode55-card "+kind);box.append(node("h5","",title));parent.append(box);return box};
 const copy=(parent,value,empty="Not yet specified")=>parent.append(node("p","episode55-copy",typeof value==="string"&&value.trim()?value:empty));

 function renderOverview(){
  home.replaceChildren();overview.replaceChildren();
  if(!current){copy(home,"Choose an episode to begin.");copy(overview,"Choose an episode to begin.");return}
  const s=collect(),data=latestComic?.scenarioId===current.id?latestComic:null,checks=validation(),filled=checks.filter(x=>x[1]).length;
  const lead=node("div","episode56-hero");
  const portrait=node("img","episode56-portrait");portrait.src="/admin/studio-art/design.webp";portrait.alt="Jack and Jill, editorial illustration";lead.append(portrait);
  const identity=node("div","episode56-identity");identity.append(node("h3","",s.title||"Untitled episode"),node("p","",current.petal.replaceAll("-"," ")+"  ·  "+current.mode+"  ·  7 chapters  ·  Curriculum v"+current.version),node("span","episode56-draft",current.dirty?"Unsaved design edits":current.status.replaceAll("_"," ")));lead.append(identity);
  const progress=node("div","episode56-progress");progress.setAttribute("aria-label","Recorded production progress");
  const stages=[["Design",filled===checks.length?"filled":filled?"partial":"pending",filled+"/"+checks.length],["Create",data?.pages===7&&data?.chapters===7?"filled":data?.chapters?"partial":"pending",data?data.pages+"/7":"—"],["Teach",data?.audits?"partial":"pending",data?data.audits+"/7":"—"],["Release","pending","Locked"]];
  for(const [label,status,count] of stages){const step=node("div","episode56-step "+status);step.append(node("span","episode56-dot",status==="filled"?"✓":status==="partial"?"◐":""),node("strong","",label),node("small","",count));progress.append(step)}lead.append(progress);home.append(lead);
  home.append(node("p","episode56-motto","From curriculum to publication — create a complete, research-based relationship comic."));
  const grid=node("div","episode55-home-grid");home.append(grid);
  for(const [num,label,kind,subtitle,features,value,key,action] of [
   ["01","Episode Design","design","Curriculum · Characters · Story development",["Marriage skills & learning goals","Relationship problem & perspectives","Character design & creative direction","Seven-chapter story arc"],filled+"/"+checks.length+" design checks filled","design","Design Episode"],
   ["02","Comic Studio","comic","Scripts · Full-page artwork · Panel editing",["Write and refine 42 panel scripts","Generate seven full-page comics","Edit dialogue, narration & visuals","Maintain continuity and character voice"],data?data.chapters+"/7 scripts · "+data.pages+"/7 current pages":"No saved draft loaded","comic","Create Comic"],
   ["03","Sophia & Learning","sophia","Analysis · Research · Reflection",["Qualitative skill analysis, panel by panel","Gottman, Schnarch & Aron research","Optional questions & Saturday reflection","Recommended reading for deeper growth"],data?data.audits+"/7 passing audits · research pending":"No saved draft loaded","sophia","Build Learning Experience"],
   ["04","Review & Launch","release","Quality assurance · Certification · Pilot",["Comprehensive quality review","Curriculum, narrative & research audit","Human approval & certification","Compile and launch a private pilot"],data?(data.ready?"Eligible for human review":"Open checks remain"):"Awaiting draft","certify","Review & Release"]]){
   const box=node("section","episode56-workspace "+kind),heading=node("div","episode56-card-title"),title=node("div");heading.append(node("span","episode56-number",num));title.append(node("h4","",label),node("small","",subtitle));heading.append(title);box.append(heading);
   const art=node("img","episode56-card-art");art.src="/admin/studio-art/"+kind+".webp";art.alt="";art.decoding="async";box.append(art);
   const list=node("ul","episode56-features");for(const feature of features){const li=node("li");li.append(node("span","","✓"),node("span","",feature));list.append(li)}box.append(list,node("p","episode56-state",value));summaryNav(box,action+"  →",key);grid.append(box);
  }
  const footer=node("section","episode56-summary");footer.append(node("h4","","▤  Episode Overview"));
  const skillTitle=id=>current.skills.find(x=>x.id===id)?.title||id||"Not assigned";
  for(const [label,value] of [["Primary skill",skillTitle(s.primarySkill)],["Supporting skills",s.supportingSkills.map(skillTitle).join(" · ")||"None assigned"],["Status",current.status.replaceAll("_"," ")]]){const part=node("div","episode56-summary-item");part.append(node("small","",label),node("strong","",value));footer.append(part)}
  const next=node("div","episode56-summary-item");next.append(node("small","","Next step"));summaryNav(next,filled<checks.length?"Continue Episode Design →":!data||data.pages<7?"Continue Comic Studio →":"Review & Launch →",filled<checks.length?"design":!data||data.pages<7?"comic":"certify");footer.append(next);home.append(footer);
  const purpose=card(overview,"Episode purpose & learning target","purpose");const purposes=node("div","episode55-pair");purpose.append(purposes);const a=card(purposes,"Relationship situation");copy(a,s.premise);const b=card(purposes,"Learning objective / problem statement");copy(b,s.learningObjective);summaryNav(purpose,"Edit curriculum","foundation");
  const top=node("div","episode55-design-grid");overview.append(top);
  const curriculum=card(top,"Curriculum alignment","curriculum");const ids=[s.primarySkill,...s.supportingSkills].filter(Boolean);for(const [i,id] of ids.entries()){const skill=current.skills.find(x=>x.id===id);const item=node("div","episode55-skill "+(i===0?"primary":"support"));item.append(node("small","",(i===0?"PRIMARY":"SUPPORT "+i)+" · "+(skill?.researcher||"")),node("strong","",skill?.title||id),node("p","",skill?.description||""));curriculum.append(item)}if(!ids.length)copy(curriculum,"Assign a primary skill.");summaryNav(curriculum,"Edit selected skills","foundation");
  const chars=card(top,"Character perspectives","characters");const pair=node("div","episode55-pair");chars.append(pair);for(const [name,example,motivation,kind] of [["Jack",s.jackExample,s.jackMotivation,"jack"],["Jill",s.jillExample,s.jillMotivation,"jill"]]){const ch=card(pair,name,kind);copy(ch,example);ch.append(node("small","","Motivation"));copy(ch,motivation,"Not yet specified; director may infer from the premise.")}summaryNav(chars,"Edit characters & setting","story");
  const creative=card(top,"Creative direction","creative");for(const [label,value] of [["Tone",s.toneApproach],["Intensity",String(s.toneIntensity??"")],["Setting",s.sceneSetting],["Trigger",s.sceneTrigger],["Humor",s.humorNotes]]){const row=node("div","episode55-setting");row.append(node("small","",label),node("span","",value||"Not set"));creative.append(row)}copy(creative,"Character autonomy: incorporate, adapt, resist or miss opportunities when motivated. No forced daily conflict.");summaryNav(creative,"Edit creative direction","story");
  const arc=card(overview,"Seven-chapter story arc","arc");copy(arc,data?"Saved comic plan · actual chapter titles":"No saved comic plan selected. Existing phase guidance is retained.");const days=node("div","episode55-days");arc.append(days);
  for(let i=0;i<7;i++){const d=node("div","episode55-day");d.append(node("strong","",["Mon","Tue","Wed","Thu","Fri","Sat","Sun"][i]),node("p","",data?.titles?.[i]||"Not planned"));days.append(d)}summaryNav(arc,"Edit developmental guidance","flow");summaryNav(arc,"Open comic plan","comic");
  const ready=card(overview,"Design readiness","readiness");for(const [label,ok] of checks)ready.append(node("p",ok?"episode55-ok":"episode55-pending",(ok?"✓ ":"○ ")+label));copy(ready,"Field-completeness checks only; not a quality score or human approval.");const saveButton=node("button","episode55-action","Save episode design");saveButton.type="button";saveButton.onclick=()=>save();ready.append(saveButton);
 }
 const archived=node("details","episode55-legacy");archived.append(node("summary","","Archived tools"));const legacyButton=node("button","episode55-action","4.4 storybook preview");legacyButton.type="button";legacyButton.onclick=()=>showStudioSection("pilot");archived.append(legacyButton);nav.append(archived);const landscape=node("div","episode56-landscape");landscape.setAttribute("aria-hidden","true");nav.append(landscape);
 layout.append(nav,stage);
 showStudioSection=key=>{
  const chosen=panels[key]||panels.design;
  const primaryKey=designKeys.includes(key)?"design":key;studio.dataset.workspace=primaryKey;
  for(const tab of nav.querySelectorAll(".episode-side-tab")){const active=tab.dataset.panel===primaryKey;tab.classList.toggle("active",active);tab.setAttribute("aria-selected",String(active));if(active)tab.setAttribute("aria-current","step");else tab.removeAttribute("aria-current")}
  for(const item of stage.children)item.hidden=item!==chosen;
  if(designKeys.includes(key)){chosen.querySelector(".episode-side-heading").after(designTabs);for(const b of designTabs.querySelectorAll("button")){const active=b.dataset.design===key;b.classList.toggle("active",active);b.setAttribute("aria-pressed",String(active))}}
  if(["comic","sophia","certify","stats"].includes(key))chosen.append($("comic50Workspace"));
  document.dispatchEvent(new CustomEvent("anthos-studio-section",{detail:{section:key}}));
  if(key==="home"||key==="design")renderOverview();stage.scrollTop=0;
 };
 document.addEventListener("anthos-comic-summary",e=>{latestComic=e.detail;if(!panels.home.hidden||!panels.design.hidden)renderOverview()});
 document.addEventListener("anthos-episode-populated",renderOverview);
 document.addEventListener("anthos-episode-saved",renderOverview);
 // 1-1 — visible skills and problem side-by-side, with editable Jack/Jill examples.
 const foundationGrid=node("div","episode-foundation-workspace");
 const skillColumn=node("div","episode-foundation-skills");
 const selected=foundation.querySelector(".episode-selected");
 const library=foundation.querySelector(".episode-library-fold");
 skillColumn.append(selected,library);
 const objectiveColumn=node("div","episode-foundation-objective");
 objectiveColumn.append(foundation.querySelector(".episode-assigned"));
 foundationGrid.append(skillColumn,objectiveColumn);panels.foundation.append(foundationGrid);

 // 1-2 — compact mode and scene editor, quick drafting and live narrative preview.
 const sceneTop=node("div","episode-scene-toolbar");
 const settings=node("section","episode-scene-settings");
 settings.append(node("strong","","Episode Settings"));
 const settingsRow=node("div","episode-settings-row");
 const petalInfo=node("div","episode-setting-petal");
 petalInfo.append(node("small","","Petal / Theme"));
 const scenePetal=node("span","","Select an episode");scenePetal.id="episodeScenePetalLabel";petalInfo.append(scenePetal);
 const reviewLabel=node("label","","Status");
 const statusSelect=node("select","episode-status-select");statusSelect.id="episodeStatusSelect";
 for(const [value,label] of [["draft","Draft"],["in_review","In Review"],["beta_ready","Beta Ready"],["retired","Retired"]]){
  const option=new Option(label,value);statusSelect.append(option);
 }
 statusSelect.addEventListener("change",()=>{if(!current)return;current.status=statusSelect.value;markDirty()});
 reviewLabel.append(statusSelect);
 settingsRow.append(petalInfo,reviewLabel);settings.append(settingsRow);
 sceneTop.append(mode,settings);panels.story.append(sceneTop);
 sceneFields.open=true;toneFields.open=true;
 sceneDraft.textContent="✦ AI Draft Scene";
 const work=node("div","episode-scene-workspace");
 const sceneCard=node("div","episode-scene-fields");
 sceneCard.append(sceneFields);
 const quick=node("aside","episode-scene-quick");
 quick.append(node("h5","","✦ Quick Actions"),sceneDraft);
 const expand=node("button","episode-action-secondary","+ Expand details");expand.type="button";
 expand.addEventListener("click",()=>{
  sceneCard.classList.toggle("expanded");
  expand.textContent=sceneCard.classList.contains("expanded")?"− Compact details":"+ Expand details";
 });
 const tips=node("div","episode-scene-tips");
 tips.append(node("strong","","Scene Tips"),node("p","","Use specific objects, an everyday irritation, and an awkward moment that causes a real reaction. Keep it believable."));
 quick.append(expand,sceneLock,tips);work.append(sceneCard,quick);
 panels.story.append(work);
 const preview=node("section","episode-scene-preview");
 preview.append(node("h5","","▣ Scene Preview · how it fits together"));
 const previewBody=node("p","","Choose an episode to preview its scene.");
 preview.append(previewBody);panels.story.append(preview);
 const updatePreview=()=>{
  const values=["sceneSetting","sceneStress","sceneTrigger"].map(key=>field(key)?.value.trim()||"");
  previewBody.textContent=values.filter(Boolean).join(" ")||"Fill the setting, stress and triggering situation to see the opening scene together.";
 };
 for(const key of ["sceneSetting","sceneStress","sceneTrigger"])field(key)?.addEventListener("input",updatePreview);
 document.addEventListener("anthos-episode-populated",updatePreview);
 updatePreview();

 // 1-3 — all existing metadata/motivation inputs together, draftable without touching locks.
 const metaFold=node("div","episode-metadata-editor");
 metaFold.append(basics);panels.story.append(metaFold);
 const motivation=basics.querySelector("details");if(motivation)motivation.open=true;
 const metaDraft=node("button","episode-panel-draft","✦ AI Draft Episode Details");metaDraft.type="button";
 metaDraft.addEventListener("click",()=>draftOnly(
  ["premise","jackMotivation","jillMotivation","boundaries","creativeDirection"],
  "Describe a vivid, specific situation and two distinct character motivations, using everyday language. Preserve the established relationship objective, all existing locked fields, and the episode title."
 ));
 panels.story.append(metaDraft);

 // 1-4 — the tone editor belongs here, not in the scene panel.
 panels.story.append(toneFields);
 // Large direct-choice tone buttons, while the existing select remains the saved source.
 const toneBar=node("div","episode-tone-choices");
 const toneSelect=$("episodeToneApproach");
 const toneButtons=[];
 for(const [value,label,description,symbol] of [
  ["humor","Humor-led","Light, playful moments","☺"],
  ["balanced","Balanced","Humor and real vulnerability","⚖"],
  ["serious","Serious-led","Deeper and reflective","♡"]
 ]){
  const button=node("button","episode-tone-choice");button.type="button";button.dataset.tone=value;
  button.append(node("span","episode-tone-icon",symbol),node("strong","",label),node("small","",description));
  button.addEventListener("click",()=>{if(!current)return;toneSelect.value=value;toneSelect.dispatchEvent(new Event("change",{bubbles:true}));updateToneButtons()});
  toneBar.append(button);toneButtons.push(button);
 }
 const updateToneButtons=()=>{for(const button of toneButtons){const active=button.dataset.tone===toneSelect.value;button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active))}};
 toneSelect.addEventListener("change",updateToneButtons);
 document.addEventListener("anthos-episode-populated",updateToneButtons);
 toneFields.querySelector(".episode-more-fields").prepend(toneBar);
 updateToneButtons();
 for(const child of Array.from(creative.children)){
  if(child.classList.contains("episode-pane-header")||child.classList.contains("episode-right-section"))continue;
  panels.story.append(child);
 }
 const voiceDraft=node("button","episode-panel-draft","✦ AI Draft Creative Voice");voiceDraft.type="button";
 voiceDraft.addEventListener("click",()=>draftOnly(
  ["tone","toneElement","humorNotes","runningGags"],
  "Draft a concise natural character-voice guide and an optional situational complication that fits the chosen humor/seriousness setting. Avoid canned jokes or therapy speech."
 ));
 panels.story.append(voiceDraft);

 // 2-1 — unchanged five private checkpoints stay attached to their phase accordions.
 const devFlow=node("section","episode-intervention");devFlow.id="episodeDevelopmentalFlow";
 panels.flow.append(devFlow);
 const legacyFlow=node("div","episode-archived-fields");
 legacyFlow.hidden=true;legacyFlow.setAttribute("aria-hidden","true");
 legacyFlow.append(intro,flowHeading,flowActions,phases,flowDraft);
 panels.flow.append(legacyFlow);
 const phaseOverview=node("div","episode-phase-overview");
 const overviewCards=[];
 for(const [index,id] of PHASE_IDS.entries()){
  const button=node("button","episode-phase-overview-card");button.type="button";
  button.append(node("span","episode-overview-number",index+1),node("strong","",id.charAt(0).toUpperCase()+id.slice(1)),node("small","","Select to edit the phase and its checkpoint"));
  button.addEventListener("click",()=>{
   const text=phaseField(id);
   const fold=text?.closest(".episode-phase-fold");
   if(fold){fold.open=true;fold.scrollIntoView({behavior:"smooth",block:"nearest"})}
  });
  overviewCards.push(button);phaseOverview.append(button);
 }
 flowHeading.before(phaseOverview);
 const updateOverview=()=>{
  if(!current)return;
  for(const [index,button] of overviewCards.entries()){
   const id=PHASE_IDS[index];
   const title=current.phases?.[index]?.title||id.charAt(0).toUpperCase()+id.slice(1);
   button.querySelector("strong").textContent=title;
   const summary=phaseField(id)?.value.trim()||"Add a phase direction";
   button.querySelector("small").textContent=summary.slice(0,135);
  }
 };
 document.addEventListener("anthos-episode-populated",updateOverview);
 phases.addEventListener("input",event=>{if(event.target?.dataset?.episodePhase)updateOverview()});
 flowDraft.classList.add("episode-panel-draft");

 // 3-1 — research and Sophia's ending alongside closure and reflection criteria.
 ending.open=true;
 panels.flow.append(ending);
 const researchBlock=node("div","episode-ending-research");
 researchBlock.append(node("h5","","Research connection for Sophia"),researchLabel);
 panels.flow.append(researchBlock);
 const endDraft=node("button","episode-panel-draft","✦ AI Draft Ending Guardrails");endDraft.type="button";
 endDraft.addEventListener("click",()=>draftOnly(
  ["closureCriteria","reflectionPrompt","researchNotes"],
  "Provide an earned ending condition, specific real-world reflection question and plain-language research takeaway without grading or shaming the relationship. Preserve locked fields."
 ));
 panels.flow.append(endDraft);

 // Build the one-screen-at-a-time storybook editorial workflow.
 // Only the real graph is the source of story events; archived scripts never show.
 const endHeading=node("h5","episode-v43-subheading","Sophia's earned ending & research");
 panels.flow.insertBefore(endHeading,ending);
 const worldHeading=node("h5","episode-v43-subheading","Story continuity");
 const worldHost=node("section","episode-v43-world","The approved pages establish the facts. Each new scene follows both contributions and preserves character, location, objects, and promises. No scripted ending required.");worldHost.id="episodeWorld44";
 panels.story.append(worldHeading,worldHost);
 const creativeDetails=node("details","episode-v43-fold");
 creativeDetails.append(node("summary","","Voice, humor & tone"));
 for(const child of [toneFields,voiceDraft,$("episodeAddHumor"),panels.story.querySelector(".episode-quiet-rule"),
  ...Array.from(panels.story.children).filter(x=>
    x.matches?.('label:has([data-episode-field="humorNotes"]),label:has([data-episode-field="runningGags"]),label:has([data-episode-field="tone"])'))
 ].filter(Boolean))creativeDetails.append(child);
 panels.story.append(creativeDetails);
 const metadataDetails=node("details","episode-v43-fold");
 metadataDetails.append(node("summary","","Additional character motivations & creative direction"),metaFold,metaDraft);
 panels.story.insertBefore(metadataDetails,worldHeading);
 const board=$("episodePilotBoard");
 panels.pilot.append(board);
 const pilotActions=node("div","episode-v43-pilot-actions");
 pilotActions.append($("episodeLaunchPilot44"));
 panels.pilot.insertBefore(pilotActions,board);
 const help=node("p","episode-v43-pilot-help",
  "Preview one illustrated chapter. Read the shared page, answer Sophia, and turn the page together. No text messages are sent in this preview.");
 panels.pilot.insertBefore(help,board);
 const pilotEmpty=node("p","episode-v43-empty","Choose a shared episode with a primary skill and premise to launch 4.4.");
 pilotEmpty.id="episodePilotEmpty";
 panels.pilot.insertBefore(pilotEmpty,board);
 for(const old of Array.from(layout.children))if(old!==nav&&old!==stage)old.remove();
 studio.querySelector(".episode-workflow").hidden=true;
 panels.flow.prepend(readinessHost);
 panels.comic.append($("comic50Workspace"));
 showStudioSection("home");
 document.querySelectorAll("[data-episode-field]").forEach(input=>input.addEventListener("input",markDirty));
 // Mode controls update the saved episode mode only after Save; existing pilot rooms remain snapshots.
 document.querySelectorAll("[data-mode-choice]").forEach(button=>button.addEventListener("click",()=>{
  if(!current){note("Select an episode first.",true);return;}
  const selected=button.dataset.modeChoice;
  const mode=selected==="shared"?"shared":"individual";
  const solo=selected==="jill"?"jill":"jack";
  if(current.mode===mode&&(mode==="shared"||current.studio.soloCoach===solo))return;
  const draft=collect();
  if(current.mode==="shared"&&mode==="individual")current._sharedCheckpoints=draft.checkpoints.map(p=>({...p}));
  if(mode==="individual"){
   draft.checkpoints=draft.checkpoints.map(p=>p.audience==="none"||p.audience===solo?p:{...p,audience:"none",waitForReply:false});
  }else if(current._sharedCheckpoints){
   draft.checkpoints=current._sharedCheckpoints.map(p=>({...p}));
  }
  draft.soloCoach=solo;current.studio=draft;current.mode=mode;
  renderStoryboard();populate();markDirty();
  note((mode==="shared"?"Couple episode":selected==="jack"?"Husband-only episode":"Wife-only episode")+" selected. Review check-in recipients and Save to apply it to future pilots.");
 }));
 $("episodeSoloRole").addEventListener("change",()=>{
  if(!current||current.mode!=="individual")return;
  const copy=collect();copy.soloCoach=$("episodeSoloRole").value;
  copy.checkpoints=copy.checkpoints.map(p=>p.audience==="none"||p.audience===copy.soloCoach?p:
   {...p,audience:"none",waitForReply:false});
  current.studio=copy;renderStoryboard();populate();markDirty();
  note("Solo coach updated. Interventions for the other role were disabled.");
 });
 $("episodePrimary").addEventListener("change",()=>{
  if(!current)return;
  current.studio.primarySkill=$("episodePrimary").value;
  current.studio.supportingSkills=current.studio.supportingSkills.filter(x=>x!==current.studio.primarySkill);
  markDirty();paintSkills();paintSupports();
 });
     $("episodeLaunchPilot44").addEventListener("click",()=>pilotEpisode(false));
  $("episodePilotReset").addEventListener("click",()=>pilotEpisode(true));
 $("episodePilotClose").addEventListener("click",()=>closePilot(false));
 $("episodeCopyHusband").addEventListener("click",()=>copyPilot("jack"));
 $("episodeCopyWife").addEventListener("click",()=>copyPilot("jill"));
 $("episodeGenerate").addEventListener("click",generate);
 $("episodeIntroDraft").addEventListener("click",()=>draftOnly(["sophiaIntro"],"Write a lively, SHORT Sophia message to the actual clients using literal <<husband>> and <<wife>> tokens in shared episodes (only the applicable token in solo episodes). This welcomes both co-authors before the first story page. Speak as Sophia, not as either character. Introduce Jack and Jill as characters, describe a vivid awkward moment, and define emotional bid plainly as a little attempt to connect, such as asking to sit together. Avoid academic jargon and bullet points."));
 $("episodeExamplesDraft").addEventListener("click",()=>draftOnly(["jackExample","jillExample"],"Write short, distinct, believable Jack and Jill examples as lived moments: physical action, specific household detail, an awkward misunderstanding and a consequential reaction. No therapy-speak, no skill names, no academic descriptions. Respect boundaries and original premise."));
 $("episodeFoundationLock").addEventListener("click",()=>toggleEditorialLock(FOUNDATION_FIELDS,$("episodeFoundationLock"),"🔓 Unlock foundation","✓ Approve & lock foundation"));
 $("episodeSceneLock").addEventListener("click",()=>toggleEditorialLock(SCENE_FIELDS,$("episodeSceneLock"),"🔓 Unlock scene and tone","✓ Approve & lock scene and tone"));
 $("episodeSceneDraft").addEventListener("click",()=>draftOnly(["sceneSetting","sceneStress","sceneTrigger","toneElement","premise","jackMotivation","jillMotivation","boundaries","creativeDirection"],"Fill all UNLOCKED scene and episode-detail fields with grounded specific circumstances, objects, time, place, pressure and a triggering event. Keep locked canon. Make Jack and Jill flawed and believable; choose humor only when tone supports it. Write plain human language, not research jargon. Preserve title and relationship problem."));
 $("episodeFlowDraft").addEventListener("click",draftPhasesOnly);
 $("episodeToneApproach").addEventListener("change",markDirty);$("episodeIntensity").addEventListener("input",()=>{$("episodeIntensityValue").textContent=$("episodeIntensity").value+" / 5";markDirty();});
  $("episodeExpandAll").addEventListener("click",()=>document.querySelectorAll(".episode-phase-fold").forEach(x=>x.open=true));
  $("episodeCollapseAll").addEventListener("click",()=>document.querySelectorAll(".episode-phase-fold").forEach(x=>x.open=false));
  $("episodeProblemGenerate").addEventListener("click",generateProblem);
 $("episodeSave").addEventListener("click",save);
 $("episodeValidate").addEventListener("click",()=>{
  if(!current)return;renderReadiness();note("Readiness reviewed in the right column. The five intervention slots remain optional.");
 });
 $("episodeBack").addEventListener("click",back);
 const picker=$("episodeStudioPicker"),petalPicker=$("episodeStudioPetal");
 let catalog=[],restoringEpisode=false;
 const refreshEpisodeOptions=()=>{
  const previous=picker.value;
  const matching=catalog.filter(item=>!petalPicker.value||item.petal_slug===petalPicker.value);
  picker.replaceChildren(new Option("Select an episode…",""));
  // Saved episodes first, then the remaining seeds, preserving the petal filter.
  matching.sort((a,b)=>Number(!!b.episode_saved)-Number(!!a.episode_saved)||a.title.localeCompare(b.title));
  for(const item of matching){
   const opt=new Option((item.episode_saved?"✓ ":"")+item.title+" · "+(item.mode==="shared"?"Couple":"Individual"),item.id);
   opt.dataset.petal=item.petal_slug;opt.dataset.mode=item.mode;picker.append(opt);
  }
  if(matching.some(item=>String(item.id)===previous))picker.value=previous;
  else if(current&&matching.some(item=>String(item.id)===String(current.id)))picker.value=String(current.id);
 };
 const restoreLastEpisode=async()=>{
  if(current||restoringEpisode||!catalog.length||studio.hidden)return;
  let previous="";
  try{previous=localStorage.getItem("anthos.studio.lastEpisodeId")||""}catch{}
  const ordered=[...catalog].filter(item=>item.episode_saved).sort((a,b)=>new Date(b.updated_at)-new Date(a.updated_at));
  const item=catalog.find(x=>String(x.id)===previous)||ordered[0];
  if(!item){note("Select a petal and episode above to start a new draft.");return;}
  restoringEpisode=true;
  petalPicker.value=item.petal_slug;
  refreshEpisodeOptions();picker.value=String(item.id);
  try{await openEditor(item.id,item.petal_slug,item.mode)}finally{restoringEpisode=false}
 };
 document.addEventListener("anthos-episode-library",event=>{
  catalog=event.detail?.scenarios||[];
  const previousPetal=petalPicker.value;
  petalPicker.replaceChildren(new Option("All petals",""));
  for(const petal of event.detail?.petals||[]){const opt=new Option(petal.name,petal.slug);petalPicker.append(opt)}
  petalPicker.value=previousPetal;
  refreshEpisodeOptions();
  restoreLastEpisode();
 });
 petalPicker.addEventListener("change",()=>{
  refreshEpisodeOptions();
  if(current&&petalPicker.value&&petalPicker.value!==current.petal)
   note("Showing episodes in this petal. Select an episode to switch; the current draft remains open until then.");
 });
 picker.addEventListener("change",()=>{
  const opt=picker.selectedOptions[0];if(!picker.value)return;
  openEditor(picker.value,opt.dataset.petal,opt.dataset.mode);
 });
 document.querySelectorAll('[data-studio-tab="deepdives"]').forEach(button=>button.addEventListener("click",()=>{
  studio.hidden=false;$("jj2Browse").hidden=true;
  document.querySelector('[data-studio-page="deepdives"]').classList.add("studio-editing");
  if(!current){$("episodeStudioTitle").textContent="Deep Dive Episode Studio";note("Loading your most recent saved episode…");}
  restoreLastEpisode();
 }));
 $("episodeAddHumor").addEventListener("click",()=>{
  const area=field("humorNotes");area.value=area.value.trimEnd()+(area.value.trim()?"\n":"");
  markDirty();area.focus();area.setSelectionRange(area.value.length,area.value.length);
 });
 document.addEventListener("anthos-episode-open",event=>{
  if(event.detail?.id)openEditor(event.detail.id,event.detail.petal,event.detail.mode);
 });
 window.addEventListener("beforeunload",event=>{
  if(current?.dirty){event.preventDefault();event.returnValue="";}
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",setup);
else setup();
})();