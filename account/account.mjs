const q=id=>document.getElementById(id),panes=["login","redeem","today","unavailable"];
let busy=false,account=null,rawLink=null,month=null,pendingCommand=null,selectedWeek=null,refreshQueued=false,stale=false,yearView=null,cordMode="approved",sampleMode=new URLSearchParams(location.search).get("view")==="sample";
const sampleAccess=sampleMode;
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
 q("pairStatus").textContent=a.pairState==="linked"?"Connected with "+a.partnerName+".":a.pairState==="awaiting-partner"?"Waiting for your spouse to confirm their connection.":a.pairState==="confirm"?"Your registered spouse can connect after signing in separately.":"Your spouse needs a verified mobile registration before connecting.";
 if(a.pairState!=="linked")clearMonth();q("pairConsent").hidden=a.pairState!=="confirm";q("journey").hidden=a.pairState!=="linked";q("withdraw").hidden=!["linked","awaiting-partner"].includes(a.pairState);q("confirm").hidden=true;
 q("agree").checked=false;q("approve").disabled=true;const list=q("activities");list.replaceChildren();q("empty").hidden=a.activities.length>0;
 for(const item of a.activities){const row=document.createElement("div");row.className="activity";const title=document.createElement("strong");title.textContent=item.kind==="discovery"?"Discovery":"Paraclete · shared adventure";
 const status=document.createElement("p");status.textContent=item.state==="complete"?(item.kind==="discovery"?"Both submissions complete":"Plan finalized"):item.state==="awaiting-partner"?"Waiting for your spouse":"Continue your activity";
 const b=document.createElement("button");b.type="button";b.className="btn secondary";b.textContent=item.state==="complete"?"Open activity":"Resume activity";b.addEventListener("click",()=>act(async()=>{const r=await call("resume",{kind:item.kind});if(!/^\/discovery-pilot\/#[-_A-Za-z0-9]{43}$/.test(r.path))throw Error("Activity unavailable.");location.assign(r.path)}));row.append(title,status,b);list.append(row)}
}
const kindName=k=>({discovery:"Discovery",paraclete:"Paraclete planning","shared-preview":"Shared Deep Dive preview","solo-preview":"Solo Deep Dive preview"}[k]||"Activity");
function clearMonth(){
 month=null;pendingCommand=null;selectedWeek=null;clearYear();q("monthDetail").replaceChildren();q("journeySettings").open=false;q("monthTitle").textContent="Our journey";q("monthState").textContent="";q("monthLoading").hidden=false;q("monthLoading").replaceChildren(document.createTextNode("Checking your saved month…"));q("monthStart").hidden=true;q("monthAssigned").hidden=true;q("monthRail").replaceChildren();q("nextUp").textContent="";q("nextUp").hidden=true;q("progressLabel").textContent="";q("progressPercent").textContent="";q("progressBar").value=0;q("existingActivities").open=false;
}
function summaryRow(parent,label,metric){
 const row=document.createElement("div"),name=document.createElement("span"),value=document.createElement("strong");name.textContent=label;value.textContent=metric.total?metric.done+" / "+metric.total:"Not assigned";row.append(name,value);parent.append(row);
}
function clearYear(){yearView=null;cordMode="approved";q("yearlyCord").hidden=true;q("yearSummary").replaceChildren();q("yearMonths").replaceChildren();q("liveCord").replaceChildren();q("monthChapterStats").replaceChildren();q("monthChapterStats").hidden=true;q("yearHistory").open=false}
// Fictional display-only examples. Never posted to the account API or stored as completions.
function makeYearSample(year){
 const metric=(done,total)=>({done,total});
 const monthExample=(n,done,shared,solo)=>({monthKey:year+"-"+String(n).padStart(2,"0")+"-01",milestones:metric(done,2),sharedPreview:{...metric(shared,7),mine:shared},soloPreview:metric(solo,7),approvedSharedPages:metric(shared,7)});
 return {year,assignedMonths:2,milestones:metric(3,4),sharedPreview:metric(11,14),soloPreview:metric(9,14),approvedSharedPages:metric(11,14),months:[monthExample(1,2,7,7),monthExample(2,1,4,2)]};
}
function renderYear(year,monthKey){
 if(!year){clearYear();return}
 yearView=year;const liveYear=year;year=sampleMode?makeYearSample(year.year):year;
 q("yearlyCord").hidden=false;q("yearLabel").textContent=year.year+" · "+year.assignedMonths+(sampleMode?" sample months":" assigned "+(year.assignedMonths===1?"month":"months"));
 q("toggleYearSample").hidden=!sampleAccess;q("yearSampleNotice").hidden=!sampleMode;q("toggleYearSample").textContent=sampleMode?"Return to real progress":"See two sample months";
 q("yearHistory").querySelector("summary").textContent=sampleMode?"Sample monthly record":"Monthly record";
 if(sampleMode)q("yearHistory").open=true;
 q("approvedCord").setAttribute("aria-pressed",String(cordMode==="approved"));q("previewCord").setAttribute("aria-pressed",String(cordMode==="preview"));
 const metric=cordMode==="approved"?year.approvedSharedPages:year.sharedPreview;
 q("cordExplanation").textContent=sampleMode?"Fictional example: the percentage measures the 14 sample assigned pages, not the entire year. Colored braid follows the individual calendar months.":cordMode==="approved"?(metric.total?"Only assigned approved shared pages completed by both spouses color the cord.":"No finished comic editions are assigned yet. The approved cord will grow when genuine approved pages are completed."):"Actual script-preview chapters finished by both spouses. This is pilot progress, not approved comic completion.";
 // Rendering is supplementary; progress stays readable if the texture fails.
 if(window.AnthosCord?.mountLive)window.AnthosCord.mountLive(q("liveCord"),{months:year.months,year:year.year,mode:cordMode,sample:sampleMode});else q("liveCord").textContent=metric.total?metric.done+" / "+metric.total:"Not assigned";
 const summary=q("yearSummary");summary.replaceChildren();
 if(sampleMode)summaryRow(summary,"Sample illustrated pages together",year.approvedSharedPages);
 summaryRow(summary,"Assigned milestones together",year.milestones);
 summaryRow(summary,"Shared pilot chapters together",year.sharedPreview);
 summaryRow(summary,"My Solo pilot chapters",year.soloPreview);
 const history=q("yearMonths");history.replaceChildren();
 for(const m of year.months){
  const row=document.createElement("div");row.className="year-month-row";const name=document.createElement("strong");name.textContent=new Intl.DateTimeFormat("en-US",{month:"long",timeZone:"UTC"}).format(new Date(m.monthKey+"T12:00:00Z"));row.append(name);if(sampleMode)summaryRow(row,"Sample illustrated pages",m.approvedSharedPages);summaryRow(row,"Milestones",m.milestones);summaryRow(row,"Shared pilot chapters",m.sharedPreview);summaryRow(row,"My Solo pilot chapters",m.soloPreview);history.append(row);
 }
 if(!year.months.length){const p=document.createElement("p");p.textContent="No months assigned yet.";history.append(p)}
 const monthStats=q("monthChapterStats");monthStats.replaceChildren();const m=liveYear.months.find(x=>x.monthKey===monthKey);monthStats.hidden=!m;
 if(m){summaryRow(monthStats,"Shared pilot chapters together",m.sharedPreview);summaryRow(monthStats,"My shared pilot chapters",{done:m.sharedPreview.mine,total:m.sharedPreview.total});summaryRow(monthStats,"My Solo pilot chapters",m.soloPreview)}
}
q("toggleYearSample").addEventListener("click",()=>{
 if(!yearView||!sampleAccess)return;
 sampleMode=!sampleMode;cordMode="approved";
 const url=new URL(location.href);if(sampleMode)url.searchParams.set("view","sample");else url.searchParams.delete("view");
 history.replaceState(null,"",url.pathname+url.search+url.hash);
 renderYear(yearView,month?.monthKey);
});
q("approvedCord").addEventListener("click",()=>{cordMode="approved";if(yearView)renderYear(yearView,month?.monthKey)});
q("previewCord").addEventListener("click",()=>{cordMode="preview";if(yearView)renderYear(yearView,month?.monthKey)});
function renderMonth(v){
 const focusedWeek=document.activeElement?.dataset?.week;const detailFocused=q("monthDetail").contains(document.activeElement);const previousState=month?.monthState;
 if(month?.monthKey!==v.monthKey)selectedWeek=null;month=v;renderYear(v.year,v.monthKey);q("monthLoading").hidden=true;q("monthStart").hidden=v.monthState!=="not-assigned";q("monthAssigned").hidden=v.monthState==="not-assigned";
 if(v.monthState==="not-assigned"){q("monthTitle").textContent="Our journey";q("monthState").textContent="Not started";q("zoneLabel").textContent=zone;q("existingActivities").open=true;return}
 if(previousState==="not-assigned"||previousState==null)q("existingActivities").open=false;
 const paused=v.monthState==="paused",label=new Intl.DateTimeFormat("en-US",{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(v.monthKey+"T12:00:00Z"));
 q("monthTitle").textContent=label;q("monthState").textContent=paused?"Paused":"Active";
 q("monthDescription").textContent="Calendar · "+v.zone.replaceAll("_"," ");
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
async function refresh(){const a=await call("status");if(!same(account,a))render(a);if(await refreshMonth())freshness()}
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
q("approve").addEventListener("click",()=>act(async()=>{if(!q("agree").checked||!account)return;render(await call("pair-approve",{confirm:true,expectedRevision:account.pairRevision}));await refreshMonth();note("Your choice is saved.")}));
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

