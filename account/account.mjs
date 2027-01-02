import {annualProjection,drawCord,exampleRows,palettes,isColor} from "./annual-cord.mjs?v=2";
import {marriageStats,monthStoryState} from "./living-story.mjs?v=1";
const q=id=>document.getElementById(id),panes=["login","redeem","today","unavailable"];
let busy=false,account=null,rawLink=null,month=null,pendingCommand=null,selectedWeek=null,refreshQueued=false,stale=false,yearView=null,cordMode="approved",sampleMode=new URLSearchParams(location.search).get("view")==="sample";
const sampleAccess=sampleMode;
let story=null,storyMonth=null,storyDisplay=null,storyUnavailable=false;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const zone=Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC";
const fragment=location.hash.match(/^#s=([A-Za-z0-9_-]{43})$/);
if(fragment){rawLink=fragment[1];history.replaceState(null,"",location.pathname+location.search)}
function show(id){for(const p of panes)q(p).hidden=p!==id;if(id!=="today"){q("headerPair").hidden=true;q("headerLabel").hidden=false}}
function note(m,error=false){q("notice").textContent=m;q("notice").classList.toggle("error",error)}
function freshness(message=""){stale=!!message;q("syncStatus").textContent=message;q("syncStatus").hidden=!message}
function clear(){freshness();refreshQueued=false;account=null;rawLink=null;clearMonth();q("ownAvatar").textContent="";q("partnerAvatar").textContent="";q("ownAvatar").removeAttribute("aria-label");q("partnerAvatar").removeAttribute("aria-label");q("headerPair").hidden=true;q("headerLabel").hidden=false;q("accountSettings").open=false;q("mobile").value="";q("agree").checked=false;q("approve").disabled=true;q("greeting").textContent="";q("pairStatus").textContent="";q("activities").replaceChildren();q("confirm").hidden=true;q("journey").hidden=true}
async function call(action,p={}){const r=await fetch("/api/customer-account",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,...p})});const b=await r.json().catch(()=>({error:"Account service unavailable."}));if(!r.ok)throw Object.assign(Error(b.error||"Try again."),{status:r.status,available:b.available});return b}
async function act(fn,{quiet=false}={}){if(busy)return;busy=true;const buttons=[...document.querySelectorAll("button")].filter(b=>!quiet||!b.matches(".pc-journey-step"));const was=buttons.map(b=>b.disabled);buttons.forEach(b=>b.disabled=true);if(!quiet)note("Working…");try{await fn()}catch(e){if(e.available===false){clear();show("unavailable")}else if(e.status===401){clear();show("login")}else if(account&&(e.status===503||e instanceof TypeError))freshness("Not synced · showing last saved status. Reconnect or refresh to check for updates.");if(!quiet||!account)note(e.message,true)}finally{busy=false;buttons.forEach((b,i)=>b.disabled=was[i]);q("approve").disabled=!q("agree").checked;if(refreshQueued){refreshQueued=false;queueMicrotask(syncWhenVisible)}}}
function render(a){account=a;show("today");q("greeting").textContent="Hello, "+a.name+".";
 const initials=name=>String(name||"").trim().split(/\s+/).slice(0,2).map(s=>Array.from(s)[0]||"").join("").toUpperCase();
 q("headerPair").hidden=false;q("headerLabel").hidden=true;
 q("ownAvatar").textContent=initials(a.name);q("ownAvatar").setAttribute("aria-label",a.name);
 q("partnerAvatar").hidden=a.pairState!=="linked";q("partnerAvatar").textContent=a.pairState==="linked"?initials(a.partnerName):"";
 if(a.pairState==="linked")q("partnerAvatar").setAttribute("aria-label",a.partnerName);else q("partnerAvatar").removeAttribute("aria-label");
 renderStrandNames();
 q("pairStatus").textContent=a.pairState==="linked"?"Connected with "+a.partnerName+".":a.pairState==="awaiting-partner"?"Waiting for your spouse to confirm their connection.":a.pairState==="confirm"?"Your registered spouse can connect after signing in separately.":"Your spouse needs a verified mobile registration before connecting.";
 if(a.pairState!=="linked")clearMonth();q("pairConsent").hidden=a.pairState!=="confirm";q("journey").hidden=a.pairState!=="linked";q("withdraw").hidden=!["linked","awaiting-partner"].includes(a.pairState);q("confirm").hidden=true;
 q("agree").checked=false;q("approve").disabled=true;const list=q("activities");list.replaceChildren();q("empty").hidden=a.activities.length>0;
 for(const item of a.activities){const row=document.createElement("div");row.className="activity";const title=document.createElement("strong");title.textContent=item.kind==="discovery"?"Discovery":"Paraclete · shared adventure";
 const status=document.createElement("p");status.textContent=item.state==="complete"?(item.kind==="discovery"?"Both submissions complete":"Plan finalized"):item.state==="awaiting-partner"?"Waiting for your spouse":"Continue your activity";
 const b=document.createElement("button");b.type="button";b.className="btn secondary";b.textContent=item.state==="complete"?"Open activity":"Resume activity";b.addEventListener("click",()=>act(async()=>{const r=await call("resume",{kind:item.kind});if(!/^\/discovery-pilot\/#[-_A-Za-z0-9]{43}$/.test(r.path))throw Error("Activity unavailable.");location.assign(r.path)}));row.append(title,status,b);list.append(row)}
}
const kindName=k=>({discovery:"Discovery",paraclete:"Paraclete planning","shared-preview":"Shared Deep Dive preview","solo-preview":"Solo Deep Dive preview"}[k]||"Activity");
function clearMonth(){
 clearStory();q("waitingHelp").replaceChildren();q("waitingHelp").hidden=true;
 q("researchInfo").open=false;q("researchInfo").hidden=true;
 month=null;pendingCommand=null;selectedWeek=null;clearYear();q("monthDetail").replaceChildren();q("journeySettings").open=false;q("monthTitle").textContent="Our journey";q("monthState").textContent="";q("monthLoading").hidden=false;q("monthLoading").replaceChildren(document.createTextNode("Checking your saved month…"));q("monthStart").hidden=true;q("monthAssigned").hidden=true;q("monthRail").replaceChildren();q("nextUp").textContent="";q("nextUp").hidden=true;q("progressLabel").textContent="";q("progressPercent").textContent="";q("progressBar").value=0;q("existingActivities").open=false;
}
function summaryRow(parent,label,metric){
 const row=document.createElement("div"),name=document.createElement("span"),value=document.createElement("strong");name.textContent=label;value.textContent=metric.total?metric.done+" / "+metric.total:"Not assigned";row.append(name,value);parent.append(row);
}
const paletteKey="anthos.customer.cord.colors.v1";
let colors=palettes.coastal.slice();
try{const saved=JSON.parse(localStorage.getItem(paletteKey));if(Array.isArray(saved)&&saved.length===3&&saved.every(isColor))colors=saved}catch{}
const adaptive=matchMedia("(min-width: 1050px)");
function adaptPanels(){document.querySelectorAll("[data-adaptive-panel]").forEach(panel=>panel.open=adaptive.matches)}
adaptPanels();adaptive.addEventListener("change",adaptPanels);
// The exact same monthly controls stay usable when a year projection is absent.
function placeMonthly(withYear){const target=q(withYear?"monthSlot":"monthHome"),journey=q("monthlyJourney");if(journey.parentElement!==target)target.append(journey)}
function clearYear(){q("monthMemory").hidden=true;q("memoryDetails").replaceChildren();q("memoryAdventures").replaceChildren();q("memoryQuotes").replaceChildren();storyDisplay=null;storyMonth=null;placeMonthly(false);q("actualMonthNotice").hidden=true;yearView=null;cordMode="approved";q("yearlyCord").hidden=true;q("yearSummary").replaceChildren();q("yearMonths").replaceChildren();q("yearMonthRail").replaceChildren();q("yearMilestones").replaceChildren();q("liveCord").replaceChildren();q("yearDiveStatus").textContent="";q("yearCheckpointCount").textContent="0 / 96";q("monthChapterStats").replaceChildren();q("monthChapterStats").hidden=true;q("yearHistory").open=false;q("whisperInfo").hidden=true;document.querySelectorAll("[data-cord-mini]").forEach(el=>el.replaceChildren())}
// Fictional display-only examples. Never submitted to the API.
function makeYearSample(year){
 const metric=(done,total)=>({done,total});
 const monthExample=(n,done,solo)=>({monthKey:year+"-"+String(n).padStart(2,"0")+"-01",milestones:metric(done,2),sharedPreview:{...metric(7,7),mine:7},soloPreview:metric(solo,7),approvedSharedPages:metric(7,7),verifiedCheckpoints:8});
 return {year,assignedMonths:2,milestones:metric(3,4),sharedPreview:metric(14,14),soloPreview:metric(9,14),approvedSharedPages:metric(14,14),months:[monthExample(1,2,7),monthExample(2,1,2)]};
}
function updateColors(){
 document.querySelectorAll("[data-strand]").forEach(el=>el.value=colors[Number(el.dataset.strand)]);
 document.querySelectorAll("[data-strand-swatch]").forEach(el=>el.style.backgroundColor=colors[Number(el.dataset.strandSwatch)]);
 document.querySelectorAll("[data-cord-palette]").forEach(el=>el.setAttribute("aria-pressed",String(palettes[el.dataset.cordPalette].every((v,i)=>v.toLowerCase()===colors[i].toLowerCase()))));
}
function applyColors(value){colors=value.slice();try{localStorage.setItem(paletteKey,JSON.stringify(colors))}catch{}updateColors();if(yearView)renderYear(yearView,month?.monthKey)}
document.querySelectorAll("[data-cord-palette]").forEach(b=>b.addEventListener("click",()=>applyColors(palettes[b.dataset.cordPalette])));
document.querySelectorAll("[data-strand]").forEach(input=>input.addEventListener("change",()=>{const next=colors.slice();next[Number(input.dataset.strand)]=input.value;if(next.every(isColor))applyColors(next)}));
function renderStrandNames(){
 const names=story?.names??(account?.pairState==="linked"?[account.name,account.partnerName].filter(Boolean).sort((a,b)=>a.localeCompare(b)):[]);
 for(const [i,index] of [[0,0],[2,1]]){
  const name=names[index]||"One of us";
  document.querySelectorAll('[data-strand-name="'+i+'"]').forEach(el=>el.textContent=name);
  document.querySelector('[data-strand="'+i+'"]').setAttribute("aria-label","Choose "+name+"’s strand color");
 }
}
function clearStory(){
 story=null;storyMonth=null;storyDisplay=null;storyUnavailable=false;renderStrandNames();
 for(const id of ["lifeStats","lifeMoments","memoryDetails","memoryAdventures","memoryQuotes","whisperMonth"])q(id).replaceChildren();
 q("lifeNotice").textContent="Loading our saved memories…";q("lifeNotice").hidden=false;q("monthMemory").hidden=true;
 q("whisperInfo").hidden=true;q("whisperText").value="";q("whisperConsent").checked=false;
}
const prettyDate=(value,options={month:"long",day:"numeric",year:"numeric"})=>new Intl.DateTimeFormat("en-US",{...options,timeZone:"UTC"}).format(new Date(value+"T12:00:00Z"));
const elt=(tag,text,cls)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node};
function memoryButton(label,cb){const b=elt("button",label,"btn secondary");b.type="button";b.addEventListener("click",cb);return b}
function renderAdventure(item){
 const box=elt("div",null,"story-adventure");box.append(elt("h4","Our adventure"),elt("p",prettyDate(item.date)));
 if(item.photos.length){const photos=elt("div",null,"story-photos");
  for(const index of item.photos){const button=memoryButton("View saved photo "+(index+1),()=>act(async()=>{
   const r=await call("story-photo",{adventureId:item.id,index});if(typeof r.jpeg!=="string"||r.jpeg.length>300000||!/^[A-Za-z0-9+/]+={0,2}$/.test(r.jpeg))throw Error("Photo unavailable.");
   const img=document.createElement("img");img.alt="Our saved adventure photo";img.src="data:image/jpeg;base64,"+r.jpeg;button.replaceWith(img);
  }));photos.append(button)}
  box.append(photos);
 }else box.append(elt("p","A memory was saved in Paraclete.","small"));
 return box;
}
function renderQuote(w){
 const box=elt("div",null,"story-quote");box.append(elt("div",w.name+" · Love Whisper","pc-eyebrow"),elt("blockquote","“"+w.quote+"”"));
 if(w.mine)box.append(memoryButton("Remove my shared quote",()=>act(async()=>{const v=await call("story-remove",{monthKey:w.monthKey});story=v;renderLife();if(storyMonth)renderMonthMemory();note("Your shared quote was removed.")})));
 return box;
}
function renderLife(){
 renderStrandNames();
 const stats=q("lifeStats"),moments=q("lifeMoments");stats.replaceChildren();moments.replaceChildren();
 q("lifeNotice").textContent=story?sampleMode?"Your real marriage statistics and memories · separate from the sample cord.":"":storyUnavailable?"Saved story details are temporarily unavailable.":"Loading our saved memories…";
 q("lifeNotice").hidden=!!story&&!sampleMode;
 if(!story)return;
 const marriage=marriageStats(story.weddingDate,story.today);
 const stat=(value,label)=>{const box=elt("div",null,"life-stat");box.append(elt("strong",value),elt("small",label));stats.append(box)};
 if(marriage){stat(marriage.years===0?"Newly married":marriage.years+" "+(marriage.years===1?"year":"years"),"Married");stat(marriage.days.toLocaleString("en-US"),"Days together");stat(marriage.anniversaryDays===0?"Today":marriage.anniversaryDays+" days","Until our anniversary")}
 else stat(story.dateState==="conflict"?"Date needs confirmation":"Wedding date not saved","Marriage timeline");
 stat(String(story.adventureCount),"Adventures remembered");
 stat(String(story.whispers.length),"Love Whispers saved this year");
 if(yearView?.sharedPreview?.total)stat(String(yearView.sharedPreview.done),"Shared pilot chapters together this year");
 const last=story.adventures[0],whisper=story.whispers[0];
 if(last)moments.append(renderAdventure(last));else{const b=elt("div",null,"story-adventure");b.append(elt("h4","Our adventures"),elt("p","Save a photo or reflection after your next adventure to remember it here."));moments.append(b)}
 const quote=elt("div",null,"story-adventure");quote.append(elt("h4","Words worth remembering"));
 if(whisper)quote.append(elt("blockquote","“"+whisper.quote+"”"),elt("p",whisper.name,"small"));else quote.append(elt("p","Save a Love Whisper you wrote and want to celebrate together."));
 quote.append(memoryButton("Save a Love Whisper",()=>openWhisper()));moments.append(quote);
 const select=q("whisperMonth"),previous=select.value;select.replaceChildren();
 const current=story.today.slice(0,7)+"-01";
 for(let i=1;i<=Number(story.today.slice(5,7));i++){const key=story.today.slice(0,4)+"-"+String(i).padStart(2,"0")+"-01";const o=elt("option",prettyDate(key,{month:"long"}));o.value=key;select.append(o)}
 select.value=[...select.options].some(x=>x.value===previous)?previous:current;
}
function openWhisper(key){
 if(!story){note("Saved story details are unavailable. Refresh and try again.",true);return}
 q("whisperInfo").hidden=false;
 const select=q("whisperMonth");if(key&&[...select.options].some(x=>x.value===key))select.value=key;
 loadWhisperDraft();jump(q("whisperInfo"));
}
function loadWhisperDraft(){q("whisperText").value=story?.whispers.find(x=>x.mine&&x.monthKey===q("whisperMonth").value)?.quote??"";q("whisperConsent").checked=false}
q("whisperMonth").addEventListener("change",loadWhisperDraft);
q("whisperForm").addEventListener("submit",e=>{e.preventDefault();act(async()=>{
 if(!story||!q("whisperConsent").checked)return;
 const v=await call("story-share",{monthKey:q("whisperMonth").value,quote:q("whisperText").value,confirm:true});story=v;renderLife();if(storyMonth)renderMonthMemory();loadWhisperDraft();note("Your Love Whisper is saved for both of you.");
})});
function waitingForPartner(v){return v?.nextKind&&[...(v.activities??[]),...(v.deepDives??[])].some(x=>x.kind===v.nextKind&&x.state==="awaiting-partner")}
function openMonthMemory(key,focus=true){storyMonth=key;renderMonthMemory();if(focus)jump(q("monthMemory"))}
function renderMonthMemory(){
 if(!storyDisplay||!storyMonth)return;
 const r=storyDisplay.rows.find(x=>x.key===storyMonth);if(!r)return;
 const monthBox=q("monthMemory"),details=q("memoryDetails"),adventures=q("memoryAdventures"),quotes=q("memoryQuotes");
 monthBox.hidden=false;details.replaceChildren();adventures.replaceChildren();quotes.replaceChildren();
 q("memoryTitle").textContent=prettyDate(r.key,{month:"long",year:"numeric"});
 q("memoryLabel").textContent=(sampleMode?"ILLUSTRATIVE · ":"")+r.status;
 if(r.month){
  if(r.checkpoints===8)details.append(elt("p","Our Deep Dive is complete."));
  else if(r.pilotDone>0)details.append(elt("p","Shared pilot chapters: "+r.pilotDone+" of "+r.pilotTotal+" together. Verified yearly checkpoints are tracked separately."));
  else details.append(elt("p","Our learning journey is in progress. We haven't verified this month's full Deep Dive yet."));
 }else details.append(elt("p",r.status==="Upcoming"?"A new chapter of our story awaits.":"No journey has been assigned for this month."));
 if(sampleMode){
  details.append(elt("p","Sample memories are illustrative. Your actual records are shown in Our Life Together.","small"));
  if(r.checkpoints===8){const demo=elt("div",null,"story-quote");demo.append(elt("div","Sample Love Whisper","pc-eyebrow"),elt("blockquote","“I’m grateful we made time for each other.”"));quotes.append(demo)}
 }else if(story){
  const prefix=r.key.slice(0,7),trips=story.adventures.filter(x=>x.date.startsWith(prefix)),words=story.whispers.filter(x=>x.monthKey===r.key);
  for(const trip of trips)adventures.append(renderAdventure(trip));
  for(const word of words)quotes.append(renderQuote(word));
  if(!trips.length&&!words.length)details.append(elt("p","No shared memories saved for this month yet.","small"));
  if(r.key<=story.today)quotes.append(memoryButton("Save a Love Whisper",()=>openWhisper(r.key)));
 }
 if(!sampleMode&&r.key===month?.monthKey)details.append(memoryButton("Continue our monthly journey",()=>jump(q("monthlyJourney"))));
}
q("closeMemory").addEventListener("click",()=>{q("monthMemory").hidden=true;storyMonth=null;q("memoryDetails").replaceChildren();q("memoryAdventures").replaceChildren();q("memoryQuotes").replaceChildren();q("yearMonthRail").querySelector("button")?.focus({preventScroll:true})});
async function refreshStory(){
 if(account?.pairState!=="linked"){clearStory();return}
 try{
  const v=await call("story-status");if(!same(story,v)||storyUnavailable){story=v;storyUnavailable=false;renderLife();if(storyMonth)renderMonthMemory()}
 }catch(e){
  // The optional story projection never takes the monthly dashboard offline.
  if(e.status===401||e.available===false)throw e;
  storyUnavailable=true;story=null;renderLife();if(storyMonth)renderMonthMemory();q("whisperInfo").hidden=true;q("whisperText").value="";q("whisperConsent").checked=false;
 }
}
function jump(el){el.scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});el.focus({preventScroll:true})}
document.querySelectorAll("[data-account-nav]").forEach(b=>b.addEventListener("click",()=>{
 const target=b.dataset.accountNav;
 if(target==="year"){q("yearlyCord").scrollIntoView({block:"start"});return}
 if(target==="whispers"){openWhisper();return}
 if(target==="story"){q("storyTimeline").scrollIntoView({block:"start"});return}
 if(target==="dives"||target==="dates"){const step=q("monthRail").querySelector('button[data-week="'+(target==="dives"?2:3)+'"]');if(step)step.click()}
 if(target==="month"){q("monthRail").querySelector('button[aria-current="step"]')?.click()}
 jump(q("monthlyJourney"));
}));
function renderYear(year,monthKey){
 if(!year){clearYear();return}
 yearView=year;const liveYear=year;year=sampleMode?makeYearSample(year.year):year;
 const annual=annualProjection(year),pilot=cordMode==="preview",display=pilot?year.sharedPreview:annual;
 placeMonthly(true);q("yearlyCord").hidden=false;q("actualMonthNotice").hidden=!sampleMode;q("yearMilestoneTitle").textContent=sampleMode?"Sample Milestones":"Key Milestones";q("yearLabel").textContent=year.year+" · "+(sampleMode?"2 SAMPLE MONTHS":year.assignedMonths+" ASSIGNED "+(year.assignedMonths===1?"MONTH":"MONTHS"));
 q("toggleYearSample").hidden=!sampleAccess;q("yearSampleNotice").hidden=!sampleMode;q("toggleYearSample").textContent=sampleMode?"Return to real progress":"See two sample months";
 q("yearHistory").querySelector("summary").textContent=sampleMode?"Detailed sample progress record":"Detailed progress record";
 q("approvedCord").setAttribute("aria-pressed",String(!pilot));q("previewCord").setAttribute("aria-pressed",String(pilot));
 q("yearCheckpointCount").textContent=annual.done+" / 96";
 q("yearDiveStatus").textContent=annual.complete+" of 12 Deep Dives complete"+(sampleMode?" · illustrative":"");
 q("cordExplanation").textContent=pilot?"Pilot chapters finished by both spouses. These are not certified annual checkpoints.":sampleMode?"Two complete sample Deep Dives weave 16 of 96 checkpoints (17% of the full year).":"The full year contains 96 checkpoints. No final approved comic edition or eighth checkpoint verification is connected yet; pilot progress is separate.";
 const today=story?.today??(new Date().toISOString().slice(0,10));
 const rows=annual.rows.map((r,i)=>{const key=year.year+"-"+String(i+1).padStart(2,"0")+"-01";return {...r,key,status:monthStoryState({row:{...r,key},currentKey:sampleMode?null:monthKey,today,paused:month?.monthState==="paused",waiting:waitingForPartner(month)})}});
 storyDisplay={rows};
 drawCord(q("liveCord"),{year:year.year,rows,done:display.done,total:display.total,colors,sample:sampleMode,pilot,onMonth:i=>openMonthMemory(rows[i].key)});
 updateColors();
 document.querySelectorAll("[data-cord-mini]").forEach(el=>{const done=Number(el.dataset.cordMini);drawCord(el,{rows:exampleRows(done),done,colors,mini:true})});
 const marks=q("yearMilestones");marks.replaceChildren();
 const discovery=sampleMode||month?.activities?.some(x=>x.kind==="discovery"&&x.state==="complete");
 for(const [label,complete] of [["Discovery this month",discovery],["First Deep Dive",annual.complete>=1],["Three Deep Dives",annual.complete>=3],["Six Deep Dives",annual.complete>=6],["Nine Deep Dives",annual.complete>=9],["Yearly Cord complete",annual.complete===12]]){
  const row=document.createElement("div"),icon=document.createElement("span"),name=document.createElement("span");row.className=complete?"achieved":"";icon.textContent=complete?"✓":"○";icon.setAttribute("aria-label",complete?"Complete":"Not complete");name.textContent=label;row.append(icon,name);marks.append(row)
 }
 const rail=q("yearMonthRail");rail.replaceChildren();
 for(const m of rows){
  const el=elt("button",null,"year-month-tile"+(m.checkpoints===8?" complete":m.checkpoints>0?" partial":""));el.type="button";el.dataset.monthKey=m.key;el.setAttribute("aria-label",m.name+", "+m.status);el.append(elt("strong",m.name),elt("small",m.status));el.addEventListener("click",()=>openMonthMemory(m.key));rail.append(el);
 }
 if(storyMonth&&rows.some(r=>r.key===storyMonth))renderMonthMemory();else q("monthMemory").hidden=true;
 renderLife();
 const summary=q("yearSummary");summary.replaceChildren();
 summaryRow(summary,sampleMode?"Sample annual checkpoints":"Verified annual checkpoints",annual);
 summaryRow(summary,"Assigned milestones together",year.milestones);
 summaryRow(summary,"Shared pilot chapters together",year.sharedPreview);
 summaryRow(summary,"My Solo pilot chapters",year.soloPreview);
 const history=q("yearMonths");history.replaceChildren();
 for(const m of year.months){
  const row=document.createElement("div");row.className="year-month-row";row.dataset.monthKey=m.monthKey;row.tabIndex=-1;const name=document.createElement("strong");name.textContent=new Intl.DateTimeFormat("en-US",{month:"long",timeZone:"UTC"}).format(new Date(m.monthKey+"T12:00:00Z"));row.append(name);
  summaryRow(row,"Annual checkpoints",{done:annual.rows.find(r=>r.month===m)?.checkpoints||0,total:8});summaryRow(row,"Milestones",m.milestones);summaryRow(row,"Shared pilot chapters",m.sharedPreview);summaryRow(row,"My Solo pilot chapters",m.soloPreview);history.append(row);
 }
 if(!year.months.length){const p=document.createElement("p");p.textContent="No months assigned yet.";history.append(p)}
 const monthStats=q("monthChapterStats");monthStats.replaceChildren();const m=liveYear.months.find(x=>x.monthKey===monthKey);monthStats.hidden=!m;
 if(m){summaryRow(monthStats,"Shared pilot chapters together",m.sharedPreview);summaryRow(monthStats,"My shared pilot chapters",{done:m.sharedPreview.mine,total:m.sharedPreview.total});summaryRow(monthStats,"My Solo pilot chapters",m.soloPreview)}
}
q("toggleYearSample").addEventListener("click",()=>{
 if(!yearView||!sampleAccess)return;
 sampleMode=!sampleMode;cordMode="approved";storyMonth=null;q("monthMemory").hidden=true;
 const url=new URL(location.href);if(sampleMode)url.searchParams.set("view","sample");else url.searchParams.delete("view");
 history.replaceState(null,"",url.pathname+url.search+url.hash);
 renderYear(yearView,month?.monthKey);
});
q("approvedCord").addEventListener("click",()=>{cordMode="approved";if(yearView)renderYear(yearView,month?.monthKey)});
q("previewCord").addEventListener("click",()=>{cordMode="preview";if(yearView)renderYear(yearView,month?.monthKey)});
function renderMonth(v){
 const focusedWeek=document.activeElement?.dataset?.week;const detailFocused=q("monthDetail").contains(document.activeElement);const previousState=month?.monthState;
 if(month?.monthKey!==v.monthKey)selectedWeek=null;month=v;renderYear(v.year,v.monthKey);q("monthLoading").hidden=true;q("monthStart").hidden=v.monthState!=="not-assigned";q("monthAssigned").hidden=v.monthState==="not-assigned";
 if(v.monthState==="not-assigned"){q("waitingHelp").replaceChildren();q("waitingHelp").hidden=true;q("researchInfo").hidden=true;q("researchInfo").open=false;q("monthTitle").textContent="Our journey";q("monthState").textContent="Not started";q("zoneLabel").textContent=zone;q("existingActivities").open=true;return}
 if(previousState==="not-assigned"||previousState==null)q("existingActivities").open=false;
 const paused=v.monthState==="paused",label=new Intl.DateTimeFormat("en-US",{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(v.monthKey+"T12:00:00Z"));
 q("monthTitle").textContent=label;q("monthState").textContent=paused?"Paused":"Active";
 q("monthDescription").textContent="Calendar · "+v.zone.replaceAll("_"," ");
 const help=q("waitingHelp");help.replaceChildren();help.hidden=true;
 if(!paused&&[...(v.activities??[]),...(v.deepDives??[])].some(x=>x.state==="awaiting-partner")){
  help.hidden=false;help.append(elt("strong","Waiting together"),elt("p","Your work is saved. While you wait, review your completed activity or continue an activity that's already available. We won't skip a required step."));
  const available=[...(v.activities??[]),...(v.deepDives??[])].find(x=>x.state==="continue"&&x.available);
  if(available){help.append(memoryButton("See "+kindName(available.kind),()=>{q("monthRail").querySelector('button[data-week="'+(available.kind==="discovery"?1:available.kind==="shared-preview"?2:3)+'"]')?.click();jump(q("monthlyJourney"))}))}
  else help.append(memoryButton("Explore our story",()=>q("lifeTogether").scrollIntoView({block:"start"})));
 }
 const total=v.shared.total,done=v.shared.done,percent=total?Math.round(done*100/total):0;
 q("progressLabel").textContent=done+" of "+total+" assigned milestones complete";q("progressPercent").textContent=total?percent+"%":"";
 q("progressBar").max=Math.max(1,total);q("progressBar").value=done;
 q("nextUp").hidden=paused||!v.nextKind;q("nextUp").textContent=v.nextKind?"Next up · "+kindName(v.nextKind):"";
 q("togglePause").textContent=paused?"Resume our dashboard":"Pause our dashboard";
 const weeks=[{week:1,title:"Discovery",label:"Discovery",kind:"discovery"},{week:2,title:"Shared Deep Dive",label:"Shared Deep Dive",kind:"shared-preview"},{week:3,title:"Solo Deep Dive & planning",label:"Solo & planning",kind:"paraclete"},{week:4,title:"Shared adventure",label:"Adventure"}];
 if(selectedWeek===null)selectedWeek=(v.nextKind==="solo-preview"?3:weeks.find(w=>w.kind&&w.kind===v.nextKind)?.week)??weeks.find(w=>[...v.activities,...(v.deepDives||[])].some(a=>a.kind===w.kind))?.week??1;
 const rail=q("monthRail");rail.replaceChildren();
 const previewFor=k=>(v.deepDives||[]).find(x=>x.kind===k);
 const previewText=x=>!x?"Not assigned yet":({"waiting-discovery":"Finish Discovery together to unlock your story.","waiting-shared":"Finish the Shared Deep Dive together first.","awaiting-content":"Story content is not ready yet.",unavailable:"Story preview unavailable.",continue:"Your chapters: "+x.completedChapters+" of 7",complete:"Preview chapters completed", "awaiting-partner":"You finished the preview; waiting for your spouse."}[x.state]||"Not assigned yet");
 const statusText=activity=>activity?.kind?.endsWith("-preview")?previewText(activity):!activity?"Not assigned yet":activity.state==="complete"?(activity.kind==="discovery"?"Both submissions complete":"Plan finalized"):activity.state==="awaiting-partner"?"Waiting for your spouse":activity.state==="unavailable"?"Invitation ended · saved record retained":"Ready to continue";
 const shortStatus=activity=>activity?.kind?.endsWith("-preview")?(activity.available?"Preview":"Locked"):!activity?"Unassigned":activity.state==="complete"?"Complete":activity.state==="awaiting-partner"?"Waiting":activity.state==="unavailable"?"Unavailable":"In progress";
 const activityFor=w=>w.kind?[...v.activities,...(v.deepDives||[])].find(x=>x.kind===w.kind):null;
 const controls=[];
 function showWeek(w){
  selectedWeek=w.week;
  const research=q("researchInfo");research.hidden=w.week!==2&&w.week!==3;if(research.hidden)research.open=false;
  for(const entry of controls){const selected=entry.w.week===w.week;entry.button.classList.toggle("active",selected);entry.button.setAttribute("aria-pressed",String(selected))}
  const activity=activityFor(w),panel=q("monthDetail");panel.replaceChildren();
  const head=document.createElement("div");head.className="detail-header";
  const kicker=document.createElement("div");kicker.className="pc-eyebrow";kicker.textContent="Week "+w.week;
  const badge=document.createElement("span");badge.className="pill"+(activity?.state==="complete"?"":" neutral");badge.textContent=shortStatus(activity);head.append(kicker,badge);
  const title=document.createElement("h2");title.textContent=w.title;
  const status=document.createElement("p");status.textContent=(w.kind==="paraclete"?"Planning · ":"")+statusText(activity);panel.append(head,title,status);
  function openActivity(item){
   if(!item?.available)return;
   const b=document.createElement("button");b.type="button";b.className="btn"+(paused?" secondary":"");b.textContent=(item.state==="complete"?"Open ":"Continue ")+kindName(item.kind);
   b.addEventListener("click",()=>act(async()=>{const r=await call("journey-open",{monthKey:v.monthKey,kind:item.kind});const prefix="/discovery-pilot/"+(item.kind.endsWith("-preview")?"?activity="+item.kind.slice(0,-8):"")+"#";if(typeof r.path!=="string"||!r.path.startsWith(prefix)||!/^[-_A-Za-z0-9]{43}$/.test(r.path.slice(prefix.length)))throw Error("Activity unavailable.");location.assign(r.path)}));panel.append(b);
  }
  if(w.week===2&&activity?.available){const p=document.createElement("p");p.textContent="Script preview · final comic edition not published. Preview progress is separate from monthly milestones.";panel.append(p)}
  if(w.week===3){const solo=previewFor("solo-preview"),p=document.createElement("p");p.textContent="Solo Deep Dive · "+previewText(solo);panel.append(p);if(solo?.available){const note=document.createElement("p");note.textContent="Your private script preview · final comic edition not published.";panel.append(note);openActivity(solo)}}
  openActivity(activity);
 }
 for(const w of weeks){
  const activity=activityFor(w),row=document.createElement("li"),b=document.createElement("button");
  b.type="button";b.dataset.week=String(w.week);b.className="btn pc-journey-step"+(activity?.state==="complete"&&!activity.kind.endsWith("-preview")?" done":"");b.setAttribute("aria-label","Week "+w.week+", "+w.title+", "+statusText(activity));b.setAttribute("aria-controls","monthDetail");
  if(!paused&&(activity?.kind===v.nextKind||w.week===3&&v.nextKind==="solo-preview"))b.setAttribute("aria-current","step");
  const dot=document.createElement("span");dot.className="pc-journey-dot";dot.textContent=activity?.state==="complete"&&!activity.kind.endsWith("-preview")?"✓":String(w.week);
  const label=document.createElement("span");label.className="pc-journey-label";label.textContent=w.label;
  const status=document.createElement("span");status.className="rail-status";status.textContent=shortStatus(activity);
  b.append(dot,label,status);row.append(b);rail.append(row);controls.push({w,button:b});b.addEventListener("click",()=>showWeek(w));
 }
 showWeek(weeks.find(w=>w.week===selectedWeek)??weeks[0]);
 if(focusedWeek)rail.querySelector('button[data-week="'+focusedWeek+'"]')?.focus({preventScroll:true});
 else if(detailFocused)(q("monthDetail").querySelector("button")||rail.querySelector('button[data-week="'+selectedWeek+'"]'))?.focus({preventScroll:true});
}
async function refreshMonth(){
 if(account?.pairState!=="linked"){clearMonth();return true}
 try{const v=await call("journey-status");if(!same(month,v))renderMonth(v);return true}
 catch(e){if(e.status===401||e.available===false)throw e;
  if(!month){q("monthLoading").textContent="Monthly journey is temporarily unavailable. Your existing invitations still work below.";q("existingActivities").open=true}
  // Keep the last confirmed snapshot, including the pending idempotency key.
  // Do not claim a new status or completion from a failed fetch.
  freshness("Not synced · showing last saved status. Reconnect or refresh to check for updates.");return false}
}
async function refresh(){const a=await call("status");if(!same(account,a))render(a);if(await refreshMonth())freshness();await refreshStory()}
function syncWhenVisible(){
 if(!account||document.hidden)return;
 if(navigator.onLine===false){freshness("Offline · showing last saved status. Reconnect to check for updates.");return}
 if(busy){refreshQueued=true;return}
 return act(async()=>{const wasStale=stale;await refresh();if(wasStale&&!stale&&q("notice").classList.contains("error"))note("")},{quiet:true})
}
q("startMonth").addEventListener("click",()=>act(async()=>{renderMonth(await call("journey-start",{confirm:true,zone}));note(month.monthState==="not-assigned"?"No new activities are ready to assign yet.":"Your shared month is saved.")}));
q("togglePause").addEventListener("click",()=>act(async()=>{
 if(!month||month.monthState==="not-assigned")return;
 if(navigator.onLine===false)throw Error("You are offline. Reconnect before changing the shared dashboard.");
 if(stale&&!pendingCommand){await refresh();if(stale)throw Error("Refresh your shared dashboard before changing it.");return note("Status refreshed. Choose pause or resume again.")}
 const action=month.monthState==="paused"?"journey-unpause":"journey-pause";
 if(!pendingCommand||pendingCommand.action!==action||pendingCommand.monthKey!==month.monthKey||pendingCommand.expectedRevision!==month.revision)pendingCommand={action,monthKey:month.monthKey,expectedRevision:month.revision,commandId:crypto.randomUUID()};
 try{const v=await call(action,{monthKey:pendingCommand.monthKey,expectedRevision:pendingCommand.expectedRevision,commandId:pendingCommand.commandId});pendingCommand=null;renderMonth(v);freshness();note(v.monthState==="paused"?"Dashboard paused for both spouses.":"Dashboard resumed for both spouses.")}
 catch(e){if(e.status===409){pendingCommand=null;await refreshMonth()}throw e}
}));
document.addEventListener("visibilitychange",syncWhenVisible);
window.addEventListener("pageshow",e=>{if(e.persisted)syncWhenVisible()});
window.addEventListener("online",syncWhenVisible);
window.addEventListener("offline",()=>{if(account)freshness("Offline · showing last saved status. Reconnect to check for updates.")});
// Only visible signed-in pages poll. This does not send a text or mutate the journey.
setInterval(syncWhenVisible,60000);
q("loginForm").addEventListener("submit",e=>{e.preventDefault();act(async()=>{const r=await call("request",{phone:q("mobile").value});note(r.message)})});
q("continue").addEventListener("click",()=>act(async()=>{const token=rawLink;rawLink=null;if(!token)throw Error("Request another sign-in link.");await call("redeem",{token});await refresh();note("Signed in on this device.")}));
q("different").addEventListener("click",()=>{rawLink=null;show("login");note("")});
q("agree").addEventListener("change",()=>q("approve").disabled=!q("agree").checked||busy);
q("approve").addEventListener("click",()=>act(async()=>{if(!q("agree").checked||!account)return;render(await call("pair-approve",{confirm:true,expectedRevision:account.pairRevision}));await refreshMonth();await refreshStory();note("Your choice is saved.")}));
q("refresh").addEventListener("click",()=>act(async()=>{await refresh();note(stale?"Unable to refresh the shared month.":"Status refreshed.",stale)}));
q("disconnect").addEventListener("click",()=>q("confirm").hidden=false);
q("cancelDisconnect").addEventListener("click",()=>q("confirm").hidden=true);
q("confirmDisconnect").addEventListener("click",()=>act(async()=>{render(await call("pair-withdraw",{confirm:true,expectedRevision:account.pairRevision}));note("Connection withdrawn.")}));
q("signout").addEventListener("click",()=>act(async()=>{try{await call("signout");note("Signed out.")}finally{clear();show("login")}}));
// When an already-signed-in user opens an old text link, reuse their valid
// existing browser session instead of forcing them through redemption again.
async function openAccount(){
 try{await refresh();if(rawLink){rawLink=null;note("Already signed in on this device.")}else note("")}
 catch(e){if(e.status===401){if(rawLink){show("redeem");note("");return}clear();show("login");note("");return}show("unavailable");note(e.message,true)}
}
q("retryAccount").addEventListener("click",()=>act(openAccount));
act(openAccount);

