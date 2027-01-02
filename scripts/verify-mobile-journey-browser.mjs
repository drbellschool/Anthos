// Real Chromium layout and interaction fixture; no external providers or customer data.
import {readFile,mkdir} from "node:fs/promises";
import {createServer} from "node:http";
import {spawn} from "node:child_process";
import assert from "node:assert/strict";
const script=String.raw`
let storyWords=[{monthKey:"2027-01-01",quote:"Fixture shared words",name:"Fixture B",mine:false}],storyPhotoReads=0;
const story=()=>({ok:true,names:["Fixture A","Fixture B"],today:"2027-01-02",weddingDate:"2015-06-15",dateState:"saved",adventureCount:1,adventures:[{id:"20000000-0000-0000-0000-000000000002",date:"2027-01-01",photos:[0]}],whispers:storyWords});
let waiting=false,yearly=null,dives=[],state="not-assigned",rev=0,signed=true,offline=false,loseResponse=false,lastCommand=null,mutations=0,replays=0;const alreadyLinked=!!location.hash;
const q=id=>document.getElementById(id),vis=id=>!q(id).hidden;
const ok=b=>Response.json(b),fail=()=>Response.json({error:"Sign in"},{status:401});
const account=()=>({ok:true,name:"Fixture A",pairState:"linked",partnerName:"Fixture B",pairRevision:2,activities:[{kind:"discovery",state:"awaiting-partner"},{kind:"paraclete",state:"continue"}]});
const journey=()=>state==="not-assigned"?{ok:true,monthState:state,activities:[]}:{ok:true,monthState:state,monthKey:"2027-01-01",zone:"America/Chicago",revision:rev,shared:{done:waiting?0:1,total:2},comicAssigned:false,...(yearly?{year:yearly}:{}),deepDives:dives,nextKind:state==="paused"?null:waiting?"discovery":"paraclete",activities:[{kind:"discovery",week:1,state:waiting?"awaiting-partner":"complete",available:true},{kind:"paraclete",week:3,state:"continue",available:true}]};
window.fetch=async(url,opts)=>{const b=JSON.parse(opts.body);if(offline)throw new TypeError("Network unavailable");if(!signed)return fail();if(b.action==="status")return ok(account());if(b.action==="story-status")return ok(story());
if(b.action==="story-share"){check(b.confirm===true&&b.monthKey==="2027-01-01","unconfirmed quote");storyWords=[...storyWords.filter(w=>!w.mine),{monthKey:b.monthKey,quote:b.quote,name:"Fixture A",mine:true}];return ok(story())}
if(b.action==="story-remove"){storyWords=storyWords.filter(w=>!w.mine);return ok(story())}
if(b.action==="story-photo"){storyPhotoReads++;return ok({ok:true,jpeg:"/9j/2Q=="})}
if(b.action==="journey-status")return ok(journey());if(b.action==="journey-start"){if(!b.confirm||!b.zone)throw Error("invalid start");state="assigned";return ok(journey())}if(["journey-pause","journey-unpause"].includes(b.action)){if(lastCommand?.id===b.commandId){check(lastCommand.action===b.action&&lastCommand.revision===b.expectedRevision,"replay changed command");replays++;return ok(journey())}if(b.expectedRevision!==rev||!b.commandId||b.monthKey!=="2027-01-01")throw Error("invalid command");lastCommand={id:b.commandId,action:b.action,revision:b.expectedRevision};state=b.action==="journey-pause"?"paused":"assigned";rev++;mutations++;if(loseResponse){loseResponse=false;throw new TypeError("Response lost")}return ok(journey())}if(b.action==="signout"){signed=false;return ok({ok:true})}return fail()};
const wait=async(fn,msg)=>{for(let i=0;i<160;i++){if(fn())return;await new Promise(r=>setTimeout(r,25))}throw Error(msg)};
const check=(x,m)=>{if(!x)throw Error(m)};
document.addEventListener("DOMContentLoaded",async()=>{try{
 await wait(()=>vis("monthStart")&&!q("startMonth").disabled,"initial unassigned display");if(alreadyLinked)check(!location.hash&&q("notice").textContent.includes("Already signed in"),"old SMS link interrupted valid browser session");check(q("existingActivities").open&&q("monthlyJourney").parentElement===q("monthHome"),"monthly fallback or existing invitations hidden");q("startMonth").click();
 await wait(()=>vis("monthAssigned")&&q("monthTitle").textContent==="January 2027","saved month");
 check(q("progressLabel").textContent==="1 of 2 assigned milestones complete","wrong denominator");
 check(q("monthRail").children.length===4&&q("monthRail").textContent.includes("Unassigned"),"unassigned weeks missing");
 check(getComputedStyle(document.body).getPropertyValue("--paper").trim()==="#10281f"&&getComputedStyle(document.body).getPropertyValue("--gold").trim()==="#e7c68d","Paraclete palette missing");
 check(getComputedStyle(q("monthTitle")).fontFamily.includes("Georgia"),"editorial font missing");
 check(getComputedStyle(q("monthRail")).gridTemplateColumns.trim().split(/\s+/).length===4,"four-stop horizontal rail missing");
 check(document.querySelector('meta[name="theme-color"]').content==="#10281f","mobile theme color");
 check(!q("headerPair").hidden&&q("ownAvatar").textContent==="FA","spouse header");
 const steps=q("monthRail").querySelectorAll("button");
 steps[1].click();check(q("monthDetail").textContent.includes("Not assigned yet")&&!q("monthDetail").querySelector("button"),"unassigned shared activity invented");check(vis("researchInfo")&&q("researchInfo").textContent.includes("Gottman")&&q("researchInfo").textContent.includes("Schnarch")&&q("researchInfo").textContent.includes("Aron"),"research not contextualized");
 steps[2].click();check(q("monthDetail").textContent.includes("Solo Deep Dive · Not assigned yet")&&q("monthDetail").querySelector("button"),"planning and solo state");
 steps[0].click();check(!vis("researchInfo"),"research leaked into Discovery");check(q("monthDetail").textContent.includes("Both submissions complete")&&q("monthDetail").querySelector("button"),"existing completed activity");
 steps[2].click();
 check(q("nextUp").textContent.includes("Paraclete"),"next activity");
 waiting=true;q("refresh").click();await wait(()=>vis("waitingHelp")&&!q("refresh").disabled,"waiting guidance");
 check(q("waitingHelp").textContent.includes("Waiting together")&&q("waitingHelp").textContent.includes("See Paraclete")&&q("progressLabel").textContent==="0 of 2 assigned milestones complete"&&mutations===0,"waiting fabricated completion or skipped prerequisites");
 waiting=false;q("refresh").click();await wait(()=>!vis("waitingHelp")&&!q("refresh").disabled,"waiting resolved");
 check(document.documentElement.scrollWidth<=innerWidth,"overflow "+innerWidth);
 q("journeySettings").open=true;q("togglePause").click();await wait(()=>q("monthState").textContent==="Paused","pause");
 check(q("nextUp").hidden,"paused next item");
 q("togglePause").click();await wait(()=>q("monthState").textContent==="Active","resume");
 // A command can reach the server even when its response is lost. Retry
 // the identical key, not a second mutation or an opposite command.
 loseResponse=true;q("togglePause").click();await wait(()=>vis("syncStatus")&&!q("togglePause").disabled,"lost response marked stale");
 check(q("monthState").textContent==="Active"&&state==="paused"&&mutations===3,"unconfirmed command claimed complete");
 q("togglePause").click();await wait(()=>q("monthState").textContent==="Paused"&&!vis("syncStatus"),"idempotent retry");
 check(mutations===3&&replays===1,"duplicate command");
 // A spouse can change the same month while this browser is offline.
 const currentStep=q("monthRail").querySelector('button[data-week="3"]');currentStep.click();currentStep.focus();
 offline=true;window.dispatchEvent(new Event("offline"));state="assigned";rev++;
 await wait(()=>vis("syncStatus"),"offline indicator");
 check(q("monthState").textContent==="Paused"&&q("progressLabel").textContent==="1 of 2 assigned milestones complete","offline lost last confirmed status");
 q("refresh").click();await wait(()=>!q("refresh").disabled,"failed refresh settled");
 check(vis("syncStatus")&&q("monthState").textContent==="Paused","failed request fabricated status");
 currentStep.focus();offline=false;window.dispatchEvent(new Event("online"));
 await wait(()=>q("monthState").textContent==="Active"&&!vis("syncStatus"),"reconnect sync");
 check(q("monthDetail").textContent.includes("Solo Deep Dive & planning")&&q("monthRail").querySelector('button[data-week="3"]').getAttribute("aria-pressed")==="true","selection lost on sync");
 check(document.activeElement?.dataset?.week==="3","keyboard rail focus lost on sync");
 check(q("journeySettings").open,"settings collapsed on sync");
 // Source-backed preview statuses do not change the certified milestone counter.
 dives=[{kind:"shared-preview",state:"continue",available:true,completedChapters:3,totalChapters:7},{kind:"solo-preview",state:"waiting-shared",available:false,completedChapters:null,totalChapters:null}];
 q("refresh").click();await wait(()=>q("monthRail").textContent.includes("Preview"),"preview source refresh");
 q("monthRail").querySelector('button[data-week="2"]').click();
 check(q("monthDetail").textContent.includes("3 of 7")&&q("monthDetail").textContent.includes("final comic edition not published")&&q("monthDetail").querySelector("button").textContent.includes("Shared Deep Dive preview"),"shared preview and explicit draft labeling");
 q("monthRail").querySelector('button[data-week="3"]').click();
 check(q("monthDetail").textContent.includes("Finish the Shared Deep Dive together first")&&!q("monthDetail").textContent.includes("Continue Solo Deep Dive preview"),"solo lock");
 check(q("progressLabel").textContent==="1 of 2 assigned milestones complete","draft advanced certified progress");
 // The original textured Cord is now backed by the actual year projection.
 yearly={year:2027,assignedMonths:1,milestones:{done:1,total:2},sharedPreview:{done:2,total:7},soloPreview:{done:1,total:7},approvedSharedPages:{done:0,total:0},months:[{monthKey:"2027-01-01",milestones:{done:1,total:2},sharedPreview:{done:2,total:7,mine:3},soloPreview:{done:1,total:7},approvedSharedPages:{done:0,total:0}}]};
 q("refresh").click();await wait(()=>vis("yearlyCord")&&q("liveCord").querySelector("svg"),"real Yearly Cord");
 const layers=[...q("liveCord").querySelectorAll("[data-rope-layer]")];check(layers.length===4,"authentic rope layers absent");
 await Promise.all(layers.map(el=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>img.naturalWidth===960&&img.naturalHeight===960?resolve():reject(Error("wrong rope dimensions"));img.onerror=()=>reject(Error("rope layer missing"));img.src=el.getAttribute("href")})));
 check(q("yearMonthRail").children.length===12&&document.querySelectorAll("[data-cord-mini] svg").length===3,"full yearly layout missing");
 check(q("monthlyJourney").parentElement===q("monthSlot")&&q("monthHome").children.length===0,"live month not integrated");
 const covenant=document.querySelector(".yearly-left");
 check(covenant.textContent.includes("Fixture A")&&covenant.textContent.includes("Fixture B")&&covenant.textContent.includes("God")&&!covenant.textContent.includes("Gottman")&&!covenant.textContent.includes("Husband"),"incorrect personal covenant");
 check(!q("cordGuide").open&&q("cordGuide").textContent.includes("Braid Units")&&q("cordGuide").textContent.includes("Progress at a Glance"),"math or examples removed or open by default");
 q("cordGuide").open=true;check(q("cordGuide").open,"guide inaccessible");q("cordGuide").open=false;
 check(q("actualMonthNotice").hidden===(innerWidth===390),"live month sample distinction missing");
 if(innerWidth!==390){check(vis("yearSampleNotice")&&q("liveCord").textContent.includes("SAMPLE YEARLY CORD"),"sample deep link not honored");q("toggleYearSample").click()}else check(!vis("toggleYearSample")&&!vis("yearSampleNotice"),"sample leaked into normal account");
 check(q("liveCord").textContent.includes("0 OF 96 CHECKPOINTS")&&q("yearCheckpointCount").textContent==="0 / 96","fictional denominator");
 check(q("yearSummary").textContent.includes("1 / 2")&&q("monthChapterStats").textContent.includes("3 / 7"),"actual year and own monthly counts");
 await wait(()=>q("lifeStats").textContent.includes("11 years")&&!q("refresh").disabled,"actual marriage stats");
 check(q("lifeStats").textContent.includes("4,219")&&q("lifeMoments").textContent.includes("Fixture shared words")&&q("lifeMoments").textContent.includes("Our adventure"),"actual story details not rendered");
 check(!q("yearHistory").open&&!q("yearMilestoneTitle").parentElement.open,"technical progress exposed by default");
 q("yearMonthRail").querySelector('[data-month-key="2027-01-01"]').click();
 check(vis("monthMemory")&&q("memoryTitle").textContent.includes("January")&&q("memoryQuotes").textContent.includes("Fixture shared words")&&q("memoryDetails").textContent.includes("pilot chapters"),"month recap not backed by actual record");
 q("liveCord").querySelector('[data-cord-month="2"]').dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}));
 check(q("memoryTitle").textContent.includes("February")&&q("memoryLabel").textContent.includes("Upcoming"),"rope month marker not interactive");
 q("closeMemory").click();
 q("lifeMoments").querySelector("button").click();await wait(()=>storyPhotoReads===1&&q("lifeMoments").querySelector("img")&&!q("refresh").disabled,"private photo button");
 document.querySelector('[data-account-nav="whispers"]').click();check(vis("whisperInfo"),"whisper form not shown");
 q("whisperText").value="My explicitly shared fixture words";q("whisperConsent").checked=true;q("whisperForm").dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}));
 await wait(()=>q("lifeStats").textContent.includes("2Love Whispers")&&!q("refresh").disabled,"shared quote not saved");
 q("yearMonthRail").querySelector('[data-month-key="2027-01-01"]').click();
 check(q("memoryQuotes").textContent.includes("My explicitly shared fixture words"),"saved quote missing");
 q("memoryQuotes").querySelector(".story-quote button").click();await wait(()=>!q("memoryQuotes").textContent.includes("My explicitly shared fixture words")&&!q("refresh").disabled,"own quote not removed");
 q("closeMemory").click();

 const cordWidth=q("liveCord").getBoundingClientRect().width,columns=getComputedStyle(q("journey")).gridTemplateColumns;
 check(cordWidth>220&&cordWidth<=innerWidth,"responsive ring size "+cordWidth);
 if(innerWidth>=1050)check(cordWidth>400&&getComputedStyle(document.querySelector(".yearly-layout")).gridTemplateColumns.trim().split(/\s+/).length===3,"desktop cord lacks expanded three-column layout");
 else check(cordWidth<innerWidth&&!document.querySelector("[data-adaptive-panel]").open,"phone cord not compact");
 const cordRect=document.querySelector(".yearly-center").getBoundingClientRect(),monthRect=q("monthlyJourney").getBoundingClientRect(),leftRect=document.querySelector(".yearly-left").getBoundingClientRect();
 if(innerWidth>=1050)check(monthRect.left>cordRect.right&&Math.abs(monthRect.top-cordRect.top)<5,"monthly card not alongside cord");
 else check(monthRect.top>=cordRect.bottom&&q("lifeTogether").getBoundingClientRect().top>=monthRect.bottom&&leftRect.top>=q("lifeTogether").getBoundingClientRect().bottom,"phone monthly and life cards not before supplemental controls");
 q("previewCord").click();check(q("liveCord").textContent.includes("2 OF 7 ASSIGNED CHAPTERS")&&q("liveCord").querySelectorAll("[data-live-arc]").length===1,"actual pilot section missing");
 check(document.documentElement.scrollWidth<=innerWidth,"yearly cord overflow");
 q("approvedCord").click();check(q("liveCord").querySelectorAll("[data-live-arc]").length===0,"pilot completion leaked into approved cord");
 if(innerWidth!==390){
 const beforeSample=mutations,actualMonth=q("monthChapterStats").textContent;
 q("toggleYearSample").click();
 check(vis("yearSampleNotice")&&q("liveCord").textContent.includes("SAMPLE YEARLY CORD")&&q("liveCord").textContent.includes("16 OF 96 CHECKPOINTS")&&q("liveCord").textContent.includes("17%"),"two-month sample values");
 check(q("liveCord").querySelectorAll("[data-live-arc]").length===2&&!q("yearHistory").open&&q("yearMonths").textContent.includes("January")&&q("yearMonths").textContent.includes("February"),"sample calendar sectors and history");
 check(q("yearCheckpointCount").textContent==="16 / 96"&&q("yearSummary").textContent.includes("3 / 4")&&q("monthChapterStats").textContent===actualMonth&&q("progressLabel").textContent==="1 of 2 assigned milestones complete"&&mutations===beforeSample,"sample mutated real progress");
 const beforeFilter=q("liveCord").querySelector("feColorMatrix").getAttribute("values");document.querySelector("[data-cord-palette=original]").click();check(q("liveCord").querySelector("feColorMatrix").getAttribute("values")!==beforeFilter&&document.querySelector('.covenant-swatch[data-strand-swatch="0"]').style.backgroundColor!=="" ,"color palette did not tint rope");
 document.querySelector("[data-cord-palette=coastal]").click();
 document.querySelector("[data-account-nav=dives]").click();check(q("monthDetail").textContent.includes("Shared Deep Dive"),"Deep Dives navigation");
 document.querySelector("[data-account-nav=dates]").click();check(q("monthDetail").textContent.includes("Solo Deep Dive & planning"),"Date Adventures navigation");
 document.querySelector("[data-account-nav=story]").click();check(!q("yearHistory").open,"story navigation exposed technical record");
 q("yearMonthRail").querySelector('[data-month-key="2027-01-01"]').click();check(q("memoryLabel").textContent.includes("ILLUSTRATIVE")&&q("memoryQuotes").textContent.includes("Sample Love Whisper")&&!q("memoryQuotes").textContent.includes("Fixture shared words"),"sample memory mixed with actual quotes");q("closeMemory").click();
 check(new URLSearchParams(location.search).get("view")==="sample"&&document.documentElement.scrollWidth<=innerWidth,"sample URL or overflow");
 q("toggleYearSample").click();
 check(!vis("yearSampleNotice")&&!new URLSearchParams(location.search).has("view")&&q("yearSummary").textContent.includes("1 / 2")&&q("liveCord").querySelectorAll("[data-live-arc]").length===0,"real progress not restored");
 }
 // A malformed or absent annual projection must not hide the live month.
 const savedYear=yearly;yearly=null;q("refresh").click();await wait(()=>!vis("yearlyCord")&&q("monthlyJourney").parentElement===q("monthHome"),"missing year fallback");
 check(vis("monthAssigned")&&q("monthRail").querySelectorAll("button").length===4&&q("progressLabel").textContent==="1 of 2 assigned milestones complete","live month lost when year unavailable");
 yearly=savedYear;q("refresh").click();await wait(()=>vis("yearlyCord")&&q("monthlyJourney").parentElement===q("monthSlot"),"year return did not remount monthly");
 // Revocation on refresh must clear the signed-in DOM just like signout.
 if(innerWidth===430){signed=false;window.dispatchEvent(new Event("online"));await wait(()=>vis("login"),"revoked session")}
 else{q("accountSettings").open=true;q("signout").click();await wait(()=>vis("login"),"signout")}
 check(!q("monthRail").textContent&&!q("progressLabel").textContent&&!q("greeting").textContent&&!q("monthDetail").textContent&&!q("ownAvatar").textContent&&q("headerPair").hidden&&q("yearlyCord").hidden&&!q("liveCord").textContent&&!q("lifeStats").textContent&&!q("lifeMoments").textContent&&!q("memoryQuotes").textContent&&!q("whisperText").value&&!document.querySelector('[data-strand-name="0"]').textContent.includes("Fixture"),"private state remains");
 parent.postMessage({kind:"mobile",width:innerWidth,result:"PASS"},"*");
 }catch(e){parent.postMessage({kind:"mobile",width:innerWidth,result:"FAIL "+e.message},"*")}});
`;
const html=(await readFile("account/index.html","utf8")).replace("</body>","<script>"+script+"</script></body>");
// Keyboard focus is document-wide; concurrent frames steal it from each
// other. Exercise the full interaction in one active browser frame at a time.
const parent='<html><body><pre id="result">WAIT</pre><script>const r=[],widths=[360,390,430,1120];let current;function next(){if(current)current.remove();if(r.length===widths.length){document.querySelector("#result").textContent=r.every(x=>x.result==="PASS")?"MOBILE_JOURNEY_BROWSER_PASS":JSON.stringify(r);return}const w=widths[r.length];current=document.createElement("iframe");current.width=w;current.height=850;current.src="/fixture"+(w!==390?"?view=sample":"")+(w===360||w===390?"#s="+"a".repeat(43):"");document.body.append(current)}addEventListener("message",e=>{if(e.data?.kind!=="mobile"||e.source!==current?.contentWindow)return;r.push(e.data);next()});next()</script></body></html>';
const visualScript=String.raw`
const realFetch=window.fetch.bind(window);
window.fetch=async(url,opts)=>{
 if(url!=="/api/customer-account")return realFetch(url,opts);
 const {action}=JSON.parse(opts.body);if(action==="status")return Response.json({ok:true,name:"Sample Partner",partnerName:"Sample Spouse",pairState:"linked",pairRevision:2,activities:[]});
 if(action==="story-status")return Response.json({ok:true,names:["Sample Partner","Sample Spouse"],today:"2027-01-02",weddingDate:"2015-06-15",dateState:"saved",adventureCount:1,adventures:[{id:"20000000-0000-0000-0000-000000000002",date:"2027-01-01",photos:[0]}],whispers:[{monthKey:"2027-01-01",quote:"I am grateful we made time for each other.",name:"Sample Partner",mine:true}]});
 if(action==="journey-status")return Response.json({ok:true,monthState:"assigned",monthKey:"2027-01-01",zone:"America/Chicago",revision:1,shared:{done:1,total:2},activities:[{kind:"discovery",week:1,state:"complete",available:true},{kind:"paraclete",week:3,state:"continue",available:true}],deepDives:[],nextKind:"paraclete",year:{year:2027,assignedMonths:1,milestones:{done:1,total:2},sharedPreview:{done:2,total:7},soloPreview:{done:1,total:7},approvedSharedPages:{done:0,total:0},months:[{monthKey:"2027-01-01",milestones:{done:1,total:2},sharedPreview:{done:2,total:7,mine:3},soloPreview:{done:1,total:7},approvedSharedPages:{done:0,total:0}}]}});
 return Response.json({error:"Read-only fixture"},{status:401});
};
`;
const visualHtml=(await readFile("account/index.html","utf8")).replace("</body>","<script>"+visualScript+"</script></body>");
const server=createServer(async(req,res)=>{try{const path=new URL(req.url,"http://localhost").pathname;if(path==="/"){res.setHeader("Content-Type","text/html");res.end(parent)}else if(path==="/visual"){res.setHeader("Content-Type","text/html");res.end(visualHtml)}else if(path==="/fixture"){res.setHeader("Content-Type","text/html");res.end(html)}else if(["/account/account.css","/account/account.mjs","/discovery-pilot/pilot.css","/paraclete-pilot/experience.css","/paraclete-pilot/journey.css","/account/annual-cord.mjs","/account/living-story.mjs","/experience/cord-texture/unwoven.png","/experience/cord-texture/strand-1.png","/experience/cord-texture/strand-2.png","/experience/cord-texture/strand-3.png"].includes(path)){res.setHeader("Content-Type",path.endsWith("css")?"text/css":path.endsWith("png")?"image/png":"text/javascript");res.end(await readFile("."+path))}else{res.writeHead(404);res.end()}}catch{res.writeHead(500);res.end()}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
try{const child=spawn(process.env.CHROME_BIN||"google-chrome",["--headless","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--window-size=1600,1000","--virtual-time-budget=20000","--dump-dom","http://127.0.0.1:"+server.address().port]);let out="",err="";child.stdout.on("data",b=>out+=b);child.stderr.on("data",b=>err+=b);const timer=setTimeout(()=>child.kill(),40000);const code=await new Promise((r,j)=>{child.on("error",j);child.on("exit",r)});clearTimeout(timer);assert.equal(code,0,err.slice(-1000));const result=out.match(/<pre id="result">([^<]*)<\/pre>/)?.[1];assert.equal(result,"MOBILE_JOURNEY_BROWSER_PASS",result);console.log(result);
 await mkdir("artifacts/cord-visual",{recursive:true});
 for(const [label,size] of [["desktop","1536,1000"],["desktop-full","1536,1800"],["phone","390,900"],["phone-full","390,3200"]]){
  const capture=spawn(process.env.CHROME_BIN||"google-chrome",["--headless","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--hide-scrollbars","--window-size="+size,"--force-device-scale-factor=1","--virtual-time-budget=5000","--screenshot=artifacts/cord-visual/"+label+".png","http://127.0.0.1:"+server.address().port+"/visual?view=sample"]);
  let feedback="";capture.stderr.on("data",d=>feedback+=d);const timer=setTimeout(()=>capture.kill(),30000);const exit=await new Promise((r,j)=>{capture.on("error",j);capture.on("exit",r)});clearTimeout(timer);assert.equal(exit,0,feedback.slice(-1000));const file=await readFile("artifacts/cord-visual/"+label+".png");console.log("Visual capture",label,file.length,"bytes");assert.equal(file.subarray(1,4).toString(),"PNG",label+" capture format");assert.ok(file.readUInt32BE(16)>=390&&file.readUInt32BE(20)>=850,label+" capture dimensions");assert.ok(file.length>20000,label+" visual capture too small");
 }
}finally{server.close()}
