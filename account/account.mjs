// The account page never stores tokens or private state in browser storage.
// The server's HttpOnly cookie is the only session transport.
const q=id=>document.getElementById(id);
const panes=["unavailable","login","profile","today"];
let busy=false,reviewedToken=null,account=null,journey=null,pendingCommand=null;
function show(id){for(const p of panes)q(p).hidden=p!==id;q("signOut").hidden=!["profile","today"].includes(id)}
function note(message,error=false){q("notice").textContent=message;q("notice").classList.toggle("error",error)}
function clearReview(){reviewedToken=null;q("review").hidden=true;q("agreeLink").checked=false;q("accept").disabled=true;q("reviewText").textContent=""}
function clearPrivate(){
 account=null;clearReview();clearJourney();
 for(const id of ["email","code","displayName","partnerEmail","inviteCode","receivedToken"])q(id).value="";
 for(const id of ["adult","married","consent","inviteConsent"])q(id).checked=false;
 for(const id of ["greeting","accountState","nextStep","pendingText"])q(id).textContent="";
 for(const id of ["newInvite","pending","linked","pairing","unlinkConfirm","codeForm"])q(id).hidden=true;
 q("requestForm").hidden=false;
}
async function call(action,fields={}){
 const r=await fetch("/api/customer-account",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",cache:"no-store",body:JSON.stringify({action,...fields})});
 const b=await r.json().catch(()=>({error:"Account service is temporarily unavailable."}));
 if(!r.ok){const e=Error(b.error||"Try again.");e.status=r.status;e.available=b.available;throw e}
 return b;
}
function render(state){
 const preserveInvite=account?.state==="awaiting-partner"&&state.state==="awaiting-partner"&&account.inviteExpiresAt===state.inviteExpiresAt&&account.intendedEmail===state.intendedEmail;
 account=state;clearReview();if(!preserveInvite){q("newInvite").hidden=true;q("inviteCode").value=""}
 q("unlinkConfirm").hidden=true;
 if(state.state==="profile-required"){clearJourney();show("profile");return}
 if(!["unlinked","awaiting-partner","linked"].includes(state.state))throw Error("Account status is unavailable.");
 show("today");q("greeting").textContent="Hello, "+state.displayName+".";
 const linked=state.state==="linked",pending=state.state==="awaiting-partner";
 if(!linked)clearJourney();
 q("pairing").hidden=linked;q("linked").hidden=!linked;q("pending").hidden=!pending;
 q("inviteForm").querySelector("button").textContent=pending?"Replace invitation":"Create a private invitation";
 q("accountState").textContent=linked?"Linked with "+state.partnerName:pending?"Waiting for your spouse":"Your account is ready";
 q("nextStep").textContent=linked?"Both accounts are independently linked.":pending?"Your spouse needs to sign in and accept the invitation.":"Invite your spouse or review an invitation they sent.";
 q("pendingText").textContent=pending?"Invitation to "+state.intendedEmail+" expires "+new Date(state.inviteExpiresAt).toLocaleString()+".":"";
}
const itemLabels={"done":"Complete","paused":"Paused","upcoming":"Upcoming","history-pending":"History approval needed","invitation-unavailable":"Invitation unavailable","awaiting-partner":"Waiting for spouse","existing-invitation":"Use existing invitation","not-connected":"Not connected yet"};
function clearJourney(){
 journey=null;pendingCommand=null;
 for(const id of ["historyReview","historyConfirm","approveHistory","withdrawHistory","assignedJourney","privateProgress","comicProgress"])q(id).hidden=true;
 for(const id of ["monthTitle","journeyNext","historyMessage","sharedProgressLabel","personalProgressLabel","comicProgressLabel","yearComicLabel"])q(id).textContent="";
 for(const id of ["sharedProgress","personalProgress"]){q(id).value=0;q(id).max=1}
 q("journeyNotice").textContent="Checking your monthly experience…";q("journeyNotice").hidden=false;
 q("journeyActivities").replaceChildren();
}
function renderJourney(state){
 journey=state;pendingCommand=null;q("historyConfirm").hidden=true;
 const history=state.historyState;
 q("historyReview").hidden=history==="not-reviewed";
 q("historyMessage").textContent=history==="review-required"?"Your existing Anthos registration has been reviewed. Confirm if you want your existing pilot progress to appear in this account. Both spouses must confirm.":history==="awaiting-partner"?"You approved your existing history. We are waiting for your spouse’s approval.":history==="linked"?"Both spouses approved using existing pilot progress.":history==="unavailable"?"Your reviewed registration is not currently eligible for shared history. You can withdraw the history association.":"";
 q("approveHistory").hidden=history!=="review-required";q("withdrawHistory").hidden=!["awaiting-partner","linked","unavailable"].includes(history);
 const assigned=["assigned","paused"].includes(state.monthState);
 q("assignedJourney").hidden=!assigned;q("journeyNotice").hidden=assigned;
 q("journeyNotice").textContent=assigned?"":"No monthly experience has been assigned yet. Your completed activities will appear here only when they are genuinely recorded.";
 if(!assigned){q("journeyActivities").replaceChildren();return}
 const stamp=new Date(state.monthKey+"T12:00:00Z");
 q("monthTitle").textContent=new Intl.DateTimeFormat(undefined,{month:"long",year:"numeric",timeZone:"UTC"}).format(stamp);
 const n=state.next;
 q("journeyNext").textContent=state.monthState==="paused"?"Your month is paused. Resume it when you are both ready.":n?"Next: "+n.title+" — "+(itemLabels[n.state]||"Unavailable")+".":state.activities.length?"All assigned activities visible to you are complete.":"No activities have been assigned to you.";
 for(const [key,prefix] of [["shared","shared"],["personal","personal"]]){
  const p=state[key];q(prefix+"ProgressLabel").textContent=(key==="shared"?"Together: ":"Your private activities: ")+(p.total?p.done+" of "+p.total+" complete":"Not assigned");
  const progress=q(prefix+"Progress");progress.hidden=!p.total;progress.max=p.total||1;progress.value=p.done;
 }
 q("privateProgress").hidden=!state.personal.total;
 q("comicProgress").hidden=!state.comic?.total;
 q("comicProgressLabel").textContent=state.comic?.total?"Shared comic: "+state.comic.done+" of "+state.comic.total+" assigned pages":"";
 q("yearComicLabel").textContent=state.yearComic?.total?"Year’s assigned pages: "+state.yearComic.done+" of "+state.yearComic.total+" assigned pages":"";

 const list=q("journeyActivities");list.replaceChildren();
 for(const item of state.activities){
  const row=document.createElement("div");row.className="journey-item";row.dataset.state=item.state;
  const title=document.createElement("strong");title.textContent="Week "+item.week+" · "+item.title;
  const status=document.createElement("span");status.textContent=itemLabels[item.state]||"Unavailable";row.append(title,status);list.append(row);
 }
 q("togglePause").textContent=state.monthState==="paused"?"Resume our month":"Pause our month";
}
async function refreshJourney(){
 if(account?.state!=="linked")return;
 try{renderJourney(await call("journey-status"))}catch(e){
  if(e.status===401||e.available===false)throw e;
  clearJourney();q("journeyNotice").textContent="Monthly status is temporarily unavailable. Refresh status to try again.";
 }
}
async function refresh(){const state=await call("status");render(state);await refreshJourney()}
q("refreshStatus").addEventListener("click",()=>act(async()=>{await refresh();note("Status refreshed.")}));
q("togglePause").addEventListener("click",()=>act(async()=>{
 if(!journey)return;
 const action=journey.monthState==="paused"?"journey-resume":"journey-pause";
 if(!pendingCommand)pendingCommand={action,monthKey:journey.monthKey,expectedRevision:journey.revision,commandId:crypto.randomUUID()};
 try{renderJourney(await call(pendingCommand.action,pendingCommand));note("Your shared month was updated.")}
 catch(e){if(e.status===409){pendingCommand=null;await refreshJourney()}throw e}
}));
q("approveHistory").addEventListener("click",()=>act(async()=>{
 renderJourney(await call("journey-approve-history",{confirm:true,expectedHistoryRevision:journey.historyRevision}));note("Your history preference is saved.");
}));
q("withdrawHistory").addEventListener("click",()=>q("historyConfirm").hidden=false);
q("cancelWithdrawHistory").addEventListener("click",()=>q("historyConfirm").hidden=true);
q("confirmWithdrawHistory").addEventListener("click",()=>act(async()=>{
 renderJourney(await call("journey-withdraw-history",{confirm:true,expectedHistoryRevision:journey.historyRevision}));note("Existing history is no longer displayed.");
}));
async function act(fn){
 if(busy)return;busy=true;note("Working…");
 const buttons=[...document.querySelectorAll("button")];const prior=buttons.map(b=>b.disabled);buttons.forEach(b=>b.disabled=true);
 try{await fn()}catch(e){
  if(e.status===401){clearPrivate();show("login")}
  if(e.available===false){clearPrivate();show("unavailable")}
  note(e.message,true);
 }finally{busy=false;buttons.forEach((b,i)=>b.disabled=prior[i]);q("accept").disabled=!reviewedToken||!q("agreeLink").checked}
}
q("requestForm").addEventListener("submit",e=>{e.preventDefault();act(async()=>{const b=await call("request-code",{email:q("email").value});q("requestForm").hidden=true;q("codeForm").hidden=false;q("code").focus();note(b.message)})});
q("changeEmail").addEventListener("click",()=>{q("code").value="";q("codeForm").hidden=true;q("requestForm").hidden=false;q("email").focus()});
q("codeForm").addEventListener("submit",e=>{e.preventDefault();act(async()=>{let b;try{b=await call("confirm-code",{email:q("email").value,code:q("code").value})}catch(e){if(e.status===401){q("code").value="";q("code").focus();note(e.message,true);return}throw e}clearPrivate();render(b.account);await refreshJourney();note("Signed in to your private account.")})});
q("profileForm").addEventListener("submit",e=>{e.preventDefault();act(async()=>{
 await call("profile",{displayName:q("displayName").value,adult:q("adult").checked,married:q("married").checked,consent:q("consent").checked,consentVersion:"phase1-private-pilot-v1"});
 await refresh();note("Your profile is saved.")})});
q("inviteForm").addEventListener("submit",e=>{e.preventDefault();act(async()=>{
 const b=await call("create-invite",{email:q("partnerEmail").value,confirm:q("inviteConsent").checked});await refresh();q("partnerEmail").value="";q("inviteConsent").checked=false;q("inviteCode").value=b.invitationCode;q("newInvite").hidden=false;note("Invitation created. Share the code only with your spouse.")
})});
q("copyInvite").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(q("inviteCode").value);note("Invitation code copied.")}catch{q("inviteCode").focus();q("inviteCode").select();note("Select and copy the code.")}});
q("revoke").addEventListener("click",()=>act(async()=>{await call("revoke-invite");await refresh();note("Invitation revoked.")}));
q("receivedToken").addEventListener("input",clearReview);
q("receivedForm").addEventListener("submit",e=>{e.preventDefault();act(async()=>{
 const token=q("receivedToken").value.trim();const r=await call("review-invite",{token});clearReview();reviewedToken=token;q("reviewText").textContent=r.inviterName+" invited you to link your accounts. This invitation expires "+new Date(r.expiresAt).toLocaleString()+".";
 q("review").hidden=false;note("Review the invitation before accepting.")})});
q("agreeLink").addEventListener("change",()=>q("accept").disabled=!reviewedToken||!q("agreeLink").checked||busy);
q("accept").addEventListener("click",()=>act(async()=>{if(!reviewedToken||!q("agreeLink").checked)return;await call("accept-invite",{token:reviewedToken,confirm:true});q("receivedToken").value="";await refresh();note("Your accounts are linked.")}));
q("reject").addEventListener("click",()=>act(async()=>{if(!reviewedToken)return;await call("reject-invite",{token:reviewedToken});q("receivedToken").value="";await refresh();note("Invitation declined.")}));
q("unlink").addEventListener("click",()=>q("unlinkConfirm").hidden=false);
q("cancelUnlink").addEventListener("click",()=>q("unlinkConfirm").hidden=true);
q("confirmUnlink").addEventListener("click",()=>act(async()=>{await call("unlink",{confirm:true});await refresh();note("Shared access has been disconnected.")}));
q("signOut").addEventListener("click",()=>act(async()=>{try{await call("sign-out");note("Signed out.")}finally{clearPrivate();show("login")}}));
act(async()=>{try{await refresh();note("")}catch(e){if(e.status===401){clearPrivate();show("login");note("");return}show("unavailable");throw e}});
