const q=id=>document.getElementById(id),panes=["login","redeem","today","unavailable"];
let busy=false,account=null,rawLink=null,month=null,pendingCommand=null;
const zone=Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC";
const fragment=location.hash.match(/^#s=([A-Za-z0-9_-]{43})$/);
if(fragment){rawLink=fragment[1];history.replaceState(null,"",location.pathname)}
function show(id){for(const p of panes)q(p).hidden=p!==id}
function note(m,error=false){q("notice").textContent=m;q("notice").classList.toggle("error",error)}
function clear(){account=null;rawLink=null;clearMonth();q("mobile").value="";q("agree").checked=false;q("approve").disabled=true;q("greeting").textContent="";q("pairStatus").textContent="";q("activities").replaceChildren();q("confirm").hidden=true;q("journey").hidden=true}
async function call(action,p={}){const r=await fetch("/api/customer-account",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,...p})});const b=await r.json().catch(()=>({error:"Account service unavailable."}));if(!r.ok)throw Object.assign(Error(b.error||"Try again."),{status:r.status,available:b.available});return b}
async function act(fn){if(busy)return;busy=true;const buttons=[...document.querySelectorAll("button")];const was=buttons.map(b=>b.disabled);buttons.forEach(b=>b.disabled=true);note("Working…");try{await fn()}catch(e){if(e.available===false){clear();show("unavailable")}else if(e.status===401){clear();show("login")}note(e.message,true)}finally{busy=false;buttons.forEach((b,i)=>b.disabled=was[i]);q("approve").disabled=!q("agree").checked}}
function render(a){account=a;show("today");q("greeting").textContent="Hello, "+a.name+".";
 q("pairStatus").textContent=a.pairState==="linked"?"Connected with "+a.partnerName+".":a.pairState==="awaiting-partner"?"Waiting for your spouse to confirm their connection.":a.pairState==="confirm"?"Your registered spouse can connect after signing in separately.":"Your spouse needs a verified mobile registration before connecting.";
 if(a.pairState!=="linked")clearMonth();q("pairConsent").hidden=a.pairState!=="confirm";q("journey").hidden=a.pairState!=="linked";q("withdraw").hidden=!["linked","awaiting-partner"].includes(a.pairState);q("confirm").hidden=true;
 q("agree").checked=false;q("approve").disabled=true;const list=q("activities");list.replaceChildren();q("empty").hidden=a.activities.length>0;
 for(const item of a.activities){const row=document.createElement("div");row.className="activity";const title=document.createElement("strong");title.textContent=item.kind==="discovery"?"Discovery":"Paraclete · shared adventure";
 const status=document.createElement("p");status.textContent=item.state==="complete"?(item.kind==="discovery"?"Both submissions complete":"Plan finalized"):item.state==="awaiting-partner"?"Waiting for your spouse":"Continue your activity";
 const b=document.createElement("button");b.type="button";b.textContent=item.state==="complete"?"Open activity":"Resume activity";b.addEventListener("click",()=>act(async()=>{const r=await call("resume",{kind:item.kind});if(!/^\/discovery-pilot\/#[-_A-Za-z0-9]{43}$/.test(r.path))throw Error("Activity unavailable.");location.assign(r.path)}));row.append(title,status,b);list.append(row)}
}
const kindName=k=>k==="discovery"?"Discovery":"Paraclete planning";
function clearMonth(){
 month=null;pendingCommand=null;q("monthTitle").textContent="Our journey";q("monthState").textContent="";q("monthLoading").hidden=false;q("monthLoading").replaceChildren(document.createTextNode("Checking your saved month…"));q("monthStart").hidden=true;q("monthAssigned").hidden=true;q("monthRail").replaceChildren();q("nextUp").textContent="";q("nextUp").hidden=true;q("progressLabel").textContent="";q("progressPercent").textContent="";q("progressBar").value=0;q("existingActivities").open=false;
}
function renderMonth(v){
 month=v;q("monthLoading").hidden=true;q("monthStart").hidden=v.monthState!=="not-assigned";q("monthAssigned").hidden=v.monthState==="not-assigned";
 if(v.monthState==="not-assigned"){q("monthTitle").textContent="Our journey";q("monthState").textContent="Not started";q("zoneLabel").textContent=zone;q("existingActivities").open=true;return}
 const paused=v.monthState==="paused",label=new Intl.DateTimeFormat("en-US",{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(v.monthKey+"T12:00:00Z"));
 q("monthTitle").textContent=label;q("monthState").textContent=paused?"Paused":"Active";
 q("monthDescription").textContent="Continue your existing activities · "+v.zone.replaceAll("_"," ");
 const total=v.shared.total,done=v.shared.done,percent=total?Math.round(done*100/total):0;
 q("progressLabel").textContent=done+" of "+total+" assigned milestones complete";q("progressPercent").textContent=total?percent+"%":"";
 q("progressBar").max=Math.max(1,total);q("progressBar").value=done;
 q("nextUp").hidden=paused||!v.nextKind;q("nextUp").textContent=v.nextKind?"Next up · "+kindName(v.nextKind):"";
 q("togglePause").textContent=paused?"Resume our dashboard":"Pause our dashboard";
 q("existingActivities").open=false;
 const rail=q("monthRail");rail.replaceChildren();
 const weeks=[{week:1,title:"Discovery",kind:"discovery"},{week:2,title:"Shared Deep Dive"},{week:3,title:"Solo Deep Dive & planning",kind:"paraclete"},{week:4,title:"Shared adventure"}];
 for(const w of weeks){
  const activity=v.activities.find(x=>x.kind===w.kind),row=document.createElement("li");row.className="rail-step"+(activity?.state==="complete"?" is-complete":!paused&&activity?.kind===v.nextKind?" is-active":"");
  const tag=document.createElement("div");tag.className="rail-name";tag.textContent="Week "+w.week;
  const title=document.createElement("strong");title.textContent=w.title;row.append(tag,title);
  const status=document.createElement("p");
  if(!activity)status.textContent="Not assigned yet";
  else status.textContent=(w.kind==="paraclete"?"Planning · ":"")+(activity.state==="complete"?(w.kind==="discovery"?"Both submissions complete":"Plan finalized"):activity.state==="awaiting-partner"?"Waiting for your spouse":activity.state==="unavailable"?"Invitation ended · saved record retained":"Ready to continue");
  row.append(status);
  if(w.week===3){const solo=document.createElement("p");solo.textContent="Solo Deep Dive: not assigned yet";row.append(solo)}
  if(activity?.available){const b=document.createElement("button");b.type="button";b.className=paused?"secondary":"";b.textContent=activity.state==="complete"?"Open "+kindName(activity.kind):"Continue "+kindName(activity.kind);b.addEventListener("click",()=>act(async()=>{const r=await call("journey-open",{monthKey:v.monthKey,kind:activity.kind});if(!/^\/discovery-pilot\/#[-_A-Za-z0-9]{43}$/.test(r.path))throw Error("Activity unavailable.");location.assign(r.path)}));row.append(b)}
  rail.append(row);
 }
}
async function refreshMonth(){
 if(account?.pairState!=="linked"){clearMonth();return}
 try{renderMonth(await call("journey-status"))}
 catch(e){if(e.status===401)throw e;clearMonth();q("monthLoading").textContent="Monthly journey is temporarily unavailable. Your existing invitations still work below.";q("existingActivities").open=true}
}
async function refresh(){render(await call("status"));await refreshMonth()}
q("startMonth").addEventListener("click",()=>act(async()=>{renderMonth(await call("journey-start",{confirm:true,zone}));note(month.monthState==="not-assigned"?"No new activities are ready to assign yet.":"Your shared month is saved.")}));
q("togglePause").addEventListener("click",()=>act(async()=>{
 if(!month||month.monthState==="not-assigned")return;
 const action=month.monthState==="paused"?"journey-unpause":"journey-pause";
 if(!pendingCommand||pendingCommand.action!==action||pendingCommand.monthKey!==month.monthKey||pendingCommand.expectedRevision!==month.revision)pendingCommand={action,monthKey:month.monthKey,expectedRevision:month.revision,commandId:crypto.randomUUID()};
 try{const v=await call(action,{monthKey:pendingCommand.monthKey,expectedRevision:pendingCommand.expectedRevision,commandId:pendingCommand.commandId});pendingCommand=null;renderMonth(v);note(v.monthState==="paused"?"Dashboard paused for both spouses.":"Dashboard resumed for both spouses.")}
 catch(e){if(e.status===409){pendingCommand=null;await refreshMonth()}throw e}
}));
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&account&&!busy)act(async()=>{await refresh();note("")})});
window.addEventListener("pageshow",e=>{if(e.persisted&&account&&!busy)act(async()=>{await refresh();note("")})});
q("loginForm").addEventListener("submit",e=>{e.preventDefault();act(async()=>{const r=await call("request",{phone:q("mobile").value});note(r.message)})});
q("continue").addEventListener("click",()=>act(async()=>{const token=rawLink;rawLink=null;if(!token)throw Error("Request another sign-in link.");await call("redeem",{token});await refresh();note("Signed in on this device.")}));
q("different").addEventListener("click",()=>{rawLink=null;show("login");note("")});
q("agree").addEventListener("change",()=>q("approve").disabled=!q("agree").checked||busy);
q("approve").addEventListener("click",()=>act(async()=>{if(!q("agree").checked||!account)return;render(await call("pair-approve",{confirm:true,expectedRevision:account.pairRevision}));await refreshMonth();note("Your choice is saved.")}));
q("refresh").addEventListener("click",()=>act(async()=>{await refresh();note("Status refreshed.")}));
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
