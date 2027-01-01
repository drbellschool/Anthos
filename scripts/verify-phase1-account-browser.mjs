// Real browser interactions at desktop and phone widths; all auth/data responses
// are synthetic, so this proves navigation/controls only, not live enrollment.
import {readFile} from "node:fs/promises";
import {createServer} from "node:http";
import {spawn} from "node:child_process";
import assert from "node:assert/strict";
const exercise=String.raw`
let mode="signed-out",approved=false,assigned=false,paused=false,revision=0,history="review-required",historyRevision=0;
const journey=()=>({ok:true,monthState:assigned?(paused?"paused":"assigned"):"not-assigned",monthKey:assigned?"2027-01-01":null,revision,historyState:assigned?history:"not-reviewed",historyRevision,shared:{done:1,total:9},personal:{done:0,total:1},comic:{done:1,total:7},yearComic:{done:1,total:7},next:{title:"Discovery",state:paused?"paused":"awaiting-partner"},activities:[{key:"discovery",title:"Discovery",week:1,state:paused?"paused":"awaiting-partner"},{key:"page-1",title:"Shared page 1",week:2,state:"done"},{key:"solo",title:"Your reflection",week:3,state:"upcoming"}]});const code="a".repeat(64),h=3600000,until=new Date(Date.now()+h).toISOString();
const fail=(msg,status=401)=>new Response(JSON.stringify({error:msg}),{status});
const ok=b=>new Response(JSON.stringify(b||{ok:true}),{status:200});
const nativeFetch=window.fetch.bind(window);
window.fetch=async(url,opts)=>{
 if(url!=="/api/customer-account")return nativeFetch(url,opts);
 const b=JSON.parse(opts.body);
 if(b.action==="status"){if(mode==="signed-out")return fail("Sign in");return ok(mode==="profile-required"?{ok:true,state:mode}:{ok:true,state:mode,displayName:"QA A",partnerName:"QA B",intendedEmail:"qa2@example.test",inviteExpiresAt:until,monthState:"not-assigned"})}
 if(b.action==="journey-status")return mode==="linked"?ok(journey()):fail("Sign in");
 if(b.action==="journey-pause"||b.action==="journey-resume"){if(b.expectedRevision!==revision||!b.commandId)return fail("Refresh",409);paused=b.action==="journey-pause";revision++;return ok(journey())}
 if(b.action==="journey-approve-history"){if(!b.confirm||b.expectedHistoryRevision!==historyRevision)return fail("Review",409);history="awaiting-partner";historyRevision++;return ok(journey())}
 if(b.action==="journey-withdraw-history"){if(!b.confirm||b.expectedHistoryRevision!==historyRevision)return fail("Review",409);history="review-required";historyRevision++;return ok(journey())}
 if(b.action==="request-code")return ok({ok:true,message:"Check email for code"});
 if(b.action==="confirm-code"){mode="profile-required";return ok({ok:true,account:{ok:true,state:mode}})}
 if(b.action==="profile"){if(!b.adult||!b.married||!b.consent)return fail("No consent",409);mode="unlinked";return ok()}
 if(b.action==="create-invite"){if(!b.confirm)return fail("No consent",409);mode="awaiting-partner";return ok({ok:true,invitationCode:code,expiresAt:until})}
 if(b.action==="revoke-invite"){mode="unlinked";return ok()}
 if(b.action==="review-invite")return ok({ok:true,inviterName:"QA B",expiresAt:until});
 if(b.action==="accept-invite"){if(!b.confirm)return fail("No consent",409);mode="linked";approved=true;return ok()}
 if(b.action==="unlink"){if(!b.confirm)return fail("No consent",409);mode="unlinked";return ok()}
 if(b.action==="sign-out"){mode="signed-out";return ok()}
 return fail("unknown",400)
};
let q=id=>document.getElementById(id);
let check=(condition,message)=>{if(!condition)throw Error(message)};
const wait=async(fn,msg)=>{for(let i=0;i<200;i++){if(fn())return;await new Promise(r=>setTimeout(r,20))}throw Error(msg)};
const visible=id=>!q(id).hidden;
function submit(id){q(id).requestSubmit()}
document.addEventListener("DOMContentLoaded",async()=>{
 try{
  await wait(()=>visible("login"),"login missing");
  q("email").value="qa1@example.test";submit("requestForm");await wait(()=>visible("codeForm"),"code step missing");
  q("code").value="123456";submit("codeForm");await wait(()=>visible("profile"),"profile missing");
  q("displayName").value="QA A";for(const id of ["adult","married","consent"])q(id).checked=true;
  submit("profileForm");await wait(()=>visible("today")&&q("accountState").textContent==="Your account is ready","unlinked state missing");
  q("partnerEmail").value="qa2@example.test";q("inviteConsent").checked=true;submit("inviteForm");
  await wait(()=>visible("newInvite"),"invitation missing");check(q("inviteCode").value===code,"bad displayed invite");check(visible("pending"),"pending not shown");
  q("revoke").click();await wait(()=>!visible("pending")&&!visible("newInvite"),"revoke did not clear code");
  q("receivedToken").value=code;submit("receivedForm");await wait(()=>visible("review"),"review missing");
  check(q("accept").disabled,"Consent bypass");q("agreeLink").click();check(!q("accept").disabled,"Consent not enabled");q("accept").click();
  await wait(()=>visible("linked"),"link not rendered");check(approved&&q("accountState").textContent.includes("QA B"),"wrong partner");
  await wait(()=>q("journeyNotice").textContent.includes("No monthly experience has been assigned yet"),"fake completion");
  assigned=true;q("refreshStatus").click();await wait(()=>visible("assignedJourney"),"assigned month did not load");
  check(q("sharedProgressLabel").textContent.includes("1 of 9"),"Incorrect shared denominator");
  check(q("comicProgressLabel").textContent.includes("1 of 7"),"Incorrect page denominator");
  check(q("personalProgressLabel").textContent.includes("0 of 1"),"Incorrect own denominator");
  check(visible("approveHistory"),"reviewed history not presented");
  q("approveHistory").click();await wait(()=>q("historyMessage").textContent.includes("waiting for your spouse"),"history consent not persisted");
  q("togglePause").click();await wait(()=>q("togglePause").textContent==="Resume our month","pause not rendered");
  q("togglePause").click();await wait(()=>q("togglePause").textContent==="Pause our month","resume not rendered");
  history="linked";q("refreshStatus").click();await wait(()=>q("historyMessage").textContent.includes("Both spouses approved"),"other spouse status not refreshed");
  q("withdrawHistory").click();check(visible("historyConfirm"),"withdraw needs confirmation");q("confirmWithdrawHistory").click();await wait(()=>visible("approveHistory"),"withdraw not rendered");
  check(document.documentElement.scrollWidth<=innerWidth,"Journey horizontal overflow at "+innerWidth);
  q("unlink").click();check(visible("unlinkConfirm"),"No explicit disconnect confirmation");q("confirmUnlink").click();
  await wait(()=>!visible("linked")&&visible("pairing"),"disconnect not rendered");
  q("signOut").click();await wait(()=>visible("login"),"sign-out failed");
  check(!q("greeting").textContent&&!q("inviteCode").value&&!q("receivedToken").value&&!q("journeyActivities").textContent&&!q("personalProgressLabel").textContent,"Private state remains after sign-out");
  check(document.documentElement.scrollWidth<=innerWidth,"Horizontal overflow at "+innerWidth);
  parent.postMessage({kind:"phase1",width:innerWidth,result:"PASS"},"*");
 }catch(e){parent.postMessage({kind:"phase1",width:innerWidth,result:"FAIL: "+e.message},"*")}
});
`;
const html=(await readFile("account/index.html","utf8")).replace("</body>","<script>"+exercise+"</script></body>");
const parent='<html><body><pre id="result">WAIT</pre><iframe width="360" height="850" src="/fixture"></iframe><iframe width="430" height="850" src="/fixture"></iframe><iframe width="390" height="850" src="/fixture"></iframe><iframe width="1120" height="850" src="/fixture"></iframe><script>const r=[];addEventListener("message",e=>{if(e.data?.kind!=="phase1")return;r.push(e.data);if(r.length===4)document.querySelector("#result").textContent=r.every(x=>x.result==="PASS")?"PHASE1_ACCOUNT_BROWSER_PASS":JSON.stringify(r)})</script></body></html>';
const server=createServer(async(req,res)=>{try{
 const path=new URL(req.url,"http://localhost").pathname;
 if(path==="/"){res.setHeader("Content-Type","text/html");res.end(parent)}
 else if(path==="/fixture"){res.setHeader("Content-Type","text/html");res.end(html)}
 else if(path==="/account/account.css"||path==="/account/account.mjs"){res.setHeader("Content-Type",path.endsWith("css")?"text/css":"text/javascript");res.end(await readFile("."+path))}
 else{res.writeHead(404);res.end()}
}catch{res.writeHead(500);res.end()}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
try{
 const child=spawn(process.env.CHROME_BIN||"google-chrome",["--headless","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--window-size=1600,1000","--virtual-time-budget=18000","--dump-dom","http://127.0.0.1:"+server.address().port]);
 let out="",err="";child.stdout.on("data",b=>out+=b);child.stderr.on("data",b=>err+=b);
 const timer=setTimeout(()=>child.kill(),40000);const n=await new Promise((resolve,reject)=>{child.on("error",reject);child.on("exit",resolve)});clearTimeout(timer);
 assert.equal(n,0,err.slice(-1000));const result=out.match(/<pre id="result">([^<]*)<\/pre>/)?.[1];
 assert.equal(result,"PHASE1_ACCOUNT_BROWSER_PASS",result||"No browser result");console.log(result);
}finally{server.close()}
