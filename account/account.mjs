// The account page never stores tokens or private state in browser storage.
// The server's HttpOnly cookie is the only session transport.
const q=id=>document.getElementById(id);
const panes=["unavailable","login","profile","today"];
let busy=false,reviewedToken=null,account=null;
function show(id){for(const p of panes)q(p).hidden=p!==id;q("signOut").hidden=!["profile","today"].includes(id)}
function note(message,error=false){q("notice").textContent=message;q("notice").classList.toggle("error",error)}
function clearReview(){reviewedToken=null;q("review").hidden=true;q("agreeLink").checked=false;q("accept").disabled=true;q("reviewText").textContent=""}
function clearPrivate(){
 account=null;clearReview();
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
 account=state;clearReview();q("newInvite").hidden=true;q("inviteCode").value="";
 q("unlinkConfirm").hidden=true;
 if(state.state==="profile-required"){show("profile");return}
 if(!["unlinked","awaiting-partner","linked"].includes(state.state))throw Error("Account status is unavailable.");
 show("today");q("greeting").textContent="Hello, "+state.displayName+".";
 const linked=state.state==="linked",pending=state.state==="awaiting-partner";
 q("pairing").hidden=linked;q("linked").hidden=!linked;q("pending").hidden=!pending;
 q("inviteForm").querySelector("button").textContent=pending?"Replace invitation":"Create a private invitation";
 q("accountState").textContent=linked?"Linked with "+state.partnerName:pending?"Waiting for your spouse":"Your account is ready";
 q("nextStep").textContent=linked?"Both accounts are independently linked.":pending?"Your spouse needs to sign in and accept the invitation.":"Invite your spouse or review an invitation they sent.";
 q("pendingText").textContent=pending?"Invitation to "+state.intendedEmail+" expires "+new Date(state.inviteExpiresAt).toLocaleString()+".":"";
}
async function refresh(){const state=await call("status");render(state)}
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
q("codeForm").addEventListener("submit",e=>{e.preventDefault();act(async()=>{let b;try{b=await call("confirm-code",{email:q("email").value,code:q("code").value})}catch(e){if(e.status===401){q("code").value="";q("code").focus();note(e.message,true);return}throw e}clearPrivate();render(b.account);note("Signed in to your private account.")})});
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
