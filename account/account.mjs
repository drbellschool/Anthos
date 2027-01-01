const q=id=>document.getElementById(id),panes=["login","redeem","today","unavailable"];
let busy=false,account=null,rawLink=null;
const fragment=location.hash.match(/^#s=([A-Za-z0-9_-]{43})$/);
if(fragment){rawLink=fragment[1];history.replaceState(null,"",location.pathname)}
function show(id){for(const p of panes)q(p).hidden=p!==id}
function note(m,error=false){q("notice").textContent=m;q("notice").classList.toggle("error",error)}
function clear(){account=null;rawLink=null;q("mobile").value="";q("agree").checked=false;q("approve").disabled=true;q("greeting").textContent="";q("pairStatus").textContent="";q("activities").replaceChildren();q("confirm").hidden=true;q("journey").hidden=true}
async function call(action,p={}){const r=await fetch("/api/customer-account",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,...p})});const b=await r.json().catch(()=>({error:"Account service unavailable."}));if(!r.ok)throw Object.assign(Error(b.error||"Try again."),{status:r.status,available:b.available});return b}
async function act(fn){if(busy)return;busy=true;const buttons=[...document.querySelectorAll("button")];const was=buttons.map(b=>b.disabled);buttons.forEach(b=>b.disabled=true);note("Working…");try{await fn()}catch(e){if(e.available===false){clear();show("unavailable")}else if(e.status===401){clear();show("login")}note(e.message,true)}finally{busy=false;buttons.forEach((b,i)=>b.disabled=was[i]);q("approve").disabled=!q("agree").checked}}
function render(a){account=a;show("today");q("greeting").textContent="Hello, "+a.name+".";
 q("pairStatus").textContent=a.pairState==="linked"?"Connected with "+a.partnerName+".":a.pairState==="awaiting-partner"?"Waiting for your spouse to confirm their connection.":a.pairState==="confirm"?"Your registered spouse can connect after signing in separately.":"Your spouse needs a verified mobile registration before connecting.";
 q("pairConsent").hidden=a.pairState!=="confirm";q("journey").hidden=a.pairState!=="linked";q("withdraw").hidden=!["linked","awaiting-partner"].includes(a.pairState);q("confirm").hidden=true;
 q("agree").checked=false;q("approve").disabled=true;const list=q("activities");list.replaceChildren();q("empty").hidden=a.activities.length>0;
 for(const item of a.activities){const row=document.createElement("div");row.className="activity";const title=document.createElement("strong");title.textContent=item.kind==="discovery"?"Discovery":"Paraclete · shared adventure";
 const status=document.createElement("p");status.textContent=item.state==="complete"?(item.kind==="discovery"?"Both submissions complete":"Plan finalized"):item.state==="awaiting-partner"?"Waiting for your spouse":"Continue your activity";
 const b=document.createElement("button");b.type="button";b.textContent=item.state==="complete"?"Open activity":"Resume activity";b.addEventListener("click",()=>act(async()=>{const r=await call("resume",{kind:item.kind});if(!/^\/discovery-pilot\/#[-_A-Za-z0-9]{43}$/.test(r.path))throw Error("Activity unavailable.");location.assign(r.path)}));row.append(title,status,b);list.append(row)}
}
async function refresh(){render(await call("status"))}
q("loginForm").addEventListener("submit",e=>{e.preventDefault();act(async()=>{const r=await call("request",{phone:q("mobile").value});note(r.message)})});
q("continue").addEventListener("click",()=>act(async()=>{const token=rawLink;rawLink=null;if(!token)throw Error("Request another sign-in link.");await call("redeem",{token});await refresh();note("Signed in.")}));
q("different").addEventListener("click",()=>{rawLink=null;show("login");note("")});
q("agree").addEventListener("change",()=>q("approve").disabled=!q("agree").checked||busy);
q("approve").addEventListener("click",()=>act(async()=>{if(!q("agree").checked||!account)return;render(await call("pair-approve",{confirm:true,expectedRevision:account.pairRevision}));note("Your choice is saved.")}));
q("refresh").addEventListener("click",()=>act(async()=>{await refresh();note("Status refreshed.")}));
q("disconnect").addEventListener("click",()=>q("confirm").hidden=false);
q("cancelDisconnect").addEventListener("click",()=>q("confirm").hidden=true);
q("confirmDisconnect").addEventListener("click",()=>act(async()=>{render(await call("pair-withdraw",{confirm:true,expectedRevision:account.pairRevision}));note("Connection withdrawn.")}));
q("signout").addEventListener("click",()=>act(async()=>{try{await call("signout");note("Signed out.")}finally{clear();show("login")}}));
if(rawLink){show("redeem");note("")}else act(async()=>{try{await refresh();note("")}catch(e){if(e.status===401){clear();show("login");note("");return}throw e}});
