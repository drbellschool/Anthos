// Real Chromium, actual admin markup/scripts, synthetic server responses. No credentials or production writes.
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {spawn} from "node:child_process";
import {resolve,extname} from "node:path";
import assert from "node:assert/strict";
const root=resolve("."),html=await readFile("admin/index.html","utf8");
const bootstrap=String.raw`
(() => {
const copy=v=>JSON.parse(JSON.stringify(v)),scenarioId="00000000-0000-4000-8000-000000000054";
const chapter={day:1,title:"Fixture chapter",sophiaNote:"Notice the choice.",commitmentPrompt:"Try a new idea together.",panels:Array.from({length:6},(_,i)=>({panelNo:i+1,action:"Visible action "+(i+1),narration:"Caption "+(i+1),dialogue:[{speaker:i%2?"Jill":"Jack",text:"Dialogue "+(i+1)}],visualBrief:"A warm kitchen scene.",altText:"A comic panel"}))};
const plan={title:"Fixture",chapters:Array.from({length:7},(_,i)=>({day:i+1,title:"Chapter "+(i+1),dramaticEvent:"New event",consequence:"New consequence",panels:chapter.panels.map(p=>({panelNo:p.panelNo,action:p.action,visualBeat:p.visualBrief})),opportunities:[]}))};
let work={id:"00000000-0000-4000-8000-000000000055",revision:1,state:{draft:{plan,curriculum:{scenarioId,primarySkill:"a-new",supportingSkills:[],mode:"shared",curriculumVersion:1}},chapters:{1:chapter},audits:{},art:{},pageArt:{1:{state:"ready",path:"fixture.jpg",digest:"abc",review:{safe:true},issues:[]}},review:null}};
const compilation={images:1,readyForHumanReview:false,issues:["Fixture pending"],digest:"fixture"};
const calls=[],native=window.fetch.bind(window);window.confirm=()=>true;
window.fetch=async (url,opts={})=>{
 if(url.startsWith("/api/admin?view=episode-studio&")&&opts.method==="GET"){const phases=["hook","conflict","discovery","reattempt","outcome","reflection"];return new Response(JSON.stringify({ok:true,scenario:{petal_slug:"romance-courtship",mode:"shared",status:"draft",content_version:1,episode_saved:true},studio:{title:"Fixture",premise:"A shared story with a meaningful decision and a new opportunity for the couple.",learningObjective:"Try something new together",primarySkill:"a-new",supportingSkills:[],phases:Object.fromEntries(phases.map(p=>[p,""])),checkpoints:phases.slice(0,-1).map(afterPhase=>({afterPhase,audience:"none",purpose:"",humorCue:"",waitForReply:false})),locks:[],toneApproach:"balanced",toneIntensity:3},skills:[{id:"a-new",title:"Try something new together",researcher:"Aron",description:"Share a new experience."}],phases:phases.map(id=>({id,title:id,hint:""}))}),{headers:{"Content-Type":"application/json"}})}
 if(url!=="/api/admin"||opts.method!=="POST")return native(url,opts);
 const b=JSON.parse(opts.body);calls.push(b);let response={ok:true};
 if(b.action==="comic-50-list")response.workspaces=[{id:work.id,updated_at:"2026-12-07"}];
 else if(b.action==="comic-pilot-list")response.pilots=[{id:"fixture",active:true,created_at:"2026-12-07",members:[{progress:8,delivery:"accepted"},{progress:3,delivery:"accepted"}]}];
 else if(b.action==="comic-50-read"){response.workspace=copy(work);response.compilation=compilation;response.sourceStatus={version:2,matches:!!work.state.editorialLearning};if(work.state.editorialLearning)response.learningDigest="fixture-learning"}
 else if(b.action==="comic-50-approve-research"){if(b.reviewer||b.packetDigest!=="fixture-learning"||!b.confirmed||b.sourceIds.join(",")!=="r1")return new Response(JSON.stringify({error:"Invalid approval"}),{status:409});work.state.editorialLearning.humanApproval=true;work.state.editorialLearning.researchApproval={digest:"fixture-learning",reviewer:"Authenticated studio administrator",sourceIds:["r1"],approvedAt:"2026-12-13T12:00:00Z"};work.revision++;response.workspace=copy(work);response.compilation=compilation;response.sourceStatus={version:2,matches:true};response.learningDigest="fixture-learning"}
 else if(b.action==="comic-50-edit-panels"){for(const e of b.edits)work.state.chapters[b.day].panels[e.panelNo-1]=e.panel;work.revision++;work.state.pageArt[1].state="stale";response.workspace=copy(work);response.compilation={...compilation,images:0}}
 else return new Response(JSON.stringify({error:"Unexpected fixture request"}),{status:400});
 return new Response(JSON.stringify(response),{headers:{"Content-Type":"application/json"}});
};
window.__fixture={calls,scenarioId,workId:work.id,bump:()=>{work.revision++},learning:()=>{work.state.editorialLearning={humanApproval:false,runtimeIntegrated:false,sources:[{id:"r1",title:"Fixture research",claim:"Bounded claim"}],reflection:"Fixture reflection",delivery:{questions:{2:{kind:"thought",text:"Fixture question",answer:false}}}}}};
})();
`;
const exercise=String.raw`
document.addEventListener("DOMContentLoaded",async()=>{
 const result=document.createElement("pre");result.id="anthos-smoke-result";document.body.append(result);
 const until=async(fn)=>{for(let i=0;i<50;i++){const v=fn();if(v)return v;await new Promise(r=>setTimeout(r,40))}throw Error("Timed out waiting for fixture state")};
 const check=(ok,message)=>{if(!ok)throw Error(message)};
 const q=s=>document.querySelector(s),click=s=>{const b=q(s);check(b,"Missing "+s);b.click()};
 const button=t=>[...document.querySelectorAll("#comic50Content button")].find(b=>b.textContent===t);
 const edit=(panel,text)=>{click('.comic54-overlay button[aria-label="Inspect panel '+panel+'"]');const t=[...document.querySelectorAll(".comic50-inspector textarea")].at(-1);check(t,"Dialogue field missing");t.value=text;t.dispatchEvent(new Event("input",{bubbles:true}))};
 try{
  const f=window.__fixture;const studio=document.getElementById("episodeStudio");for(let node=studio;node;node=node.parentElement)node.hidden=false;document.getElementById("jj2Browse").hidden=true;studio.closest("[data-studio-page]")?.classList.add("studio-editing");
  await until(()=>q('.episode-side-tab[data-panel="comic"]'));
  check(document.querySelectorAll('.episode-side-tab').length===6,"Expected home, four production workspaces and stats");click('.episode-side-tab[data-panel="design"]');check(q("#episode-panel-design").hidden===false,"Design overview inaccessible");click('[data-design="foundation"]');check(q("#episode-panel-foundation").hidden===false,"Curriculum missing");click('[data-design="story"]');check(q("#episode-panel-story").hidden===false,"Story design missing");click('[data-design="flow"]');check(q("#episode-panel-flow").hidden===false,"Story arc missing");
  click('.episode-side-tab[data-panel="home"]');
  document.dispatchEvent(new CustomEvent("anthos-episode-open",{detail:{id:f.scenarioId,petal:"romance-courtship",mode:"shared"}}));
  await until(()=>q(".episode56-workspace"));await until(()=>q(".episode55-home").textContent.includes("1/7 scripts"));
  const homeCards=[...document.querySelectorAll(".episode56-workspace")];check(homeCards.length===4,"Four home cards required");await until(()=>homeCards.every(c=>c.querySelector("img").complete&&c.querySelector("img").naturalWidth>0));
  const top=homeCards[0].getBoundingClientRect().top;check(homeCards.every(c=>Math.abs(c.getBoundingClientRect().top-top)<3),"Four illustrated home cards must share one desktop row");
  check(new Set(homeCards.map(c=>getComputedStyle(c.querySelector("button")).backgroundColor)).size===4,"Workspace button colors must be distinct");
  check(q(".episode56-summary")&&q(".episode56-progress")&&q(".episode56-masthead"),"Missing approved home visual elements");
  check(f.calls.filter(x=>x.action==="comic-50-read").length===1,"Latest saved draft must load once");
  click('.episode-side-tab[data-panel="comic"]');
  await until(()=>q(".comic54-overlay button"));await until(()=>!q(".comic54-overlay button").disabled);
  check(!q(".comic51-script-page"),"Duplicate script page should not be visible with artwork");
  check(document.querySelectorAll(".comic54-overlay button").length===6,"Expected six selectable panels");
  await until(()=>q(".comic51-full-page").complete&&q(".comic51-full-page").naturalWidth>0);
  const bounds=s=>q(s).getBoundingClientRect();const canvas=bounds(".comic50-canvas"),days=bounds(".comic50-sidebar"),inspector=bounds(".comic50-inspector");check(canvas.width>0&&days.width>0&&inspector.width>0,"Editor geometry must be visible");check(Math.abs(canvas.top-days.top)<3,"Comic canvas is vertically displaced: "+(canvas.top-days.top));if(bounds(".comic50-editor").width>650){check(Math.abs(inspector.top-days.top)<3,"Inspector is vertically displaced");check(canvas.left>days.left&&inspector.left>canvas.left,"Desktop columns out of order")}check(bounds(".comic54-crop").height<230,"Inspector crop is too tall");check(canvas.top-bounds("#comic50Workspace").top<240,"Workspace header consumes too much vertical space");
  edit(2,"Jill: A revised line");edit(4,"Jill: Another revision");
  check(q("#comic54Pending").textContent.includes("2 panel edit"),"Staged changes lost when selecting a panel");
  button("Save page text changes").click();
  await until(()=>q(".comic54-warning"));
  const edits=f.calls.filter(x=>x.action==="comic-50-edit-panels");check(edits.length===1&&edits[0].edits.length===2,"Expected exactly one atomic edit request");
  check(q(".comic51-full-page"),"Previous art disappeared");
  click('.episode-side-tab[data-panel="sophia"]');await until(()=>q(".comic54-research"));
  click('.episode-side-tab[data-panel="stats"]');await until(()=>document.getElementById("comic50Content").textContent.includes("2 participants"));
  f.bump();click('.episode-side-tab[data-panel="certify"]');await until(()=>q(".comic56-completion")?.textContent.includes("revision 3"));check(q(".comic56-completion").textContent.includes("current saved v2"),"Curriculum mismatch must be visible");check(q(".comic56-completion").textContent.includes("Paraclete"),"Completion handoff missing");await until(()=>!button("Reload latest server data").disabled);f.bump();button("Reload latest server data").click();await until(()=>q(".comic56-completion")?.textContent.includes("revision 4"));await until(()=>!document.getElementById("comic50Refresh").disabled);f.bump();document.getElementById("comic50Refresh").click();await until(()=>q(".comic56-completion")?.textContent.includes("revision 5"));for(const [label,expected] of [["Compare & synchronize","Curriculum synchronization"],["Review research","Sophia · research and learning"],["View handoff","Paraclete · shared responses"],["Review & approve","Human editorial review"],["Compile details","Compile episode"]]){button(label).click();check(q("#comic56-resolution")?.textContent.includes(expected),"Missing resolution for "+label);button("Close details").click()}f.learning();f.bump();button("Reload latest server data").click();await until(()=>q(".comic56-completion")?.textContent.includes("revision 6")&&!button("Reload latest server data").disabled);button("Review research").click();check(!q('#comic56-resolution input[placeholder="Your name"]'),"Redundant name field");check(q(".comic56-activity")&&q("#comic56-resolution").textContent.includes("Fixture question"),"Readable customer activities missing");q('#comic56-resolution input[type="checkbox"]').click();button("Approve reviewed research").click();await until(()=>q("#comic56-resolution")?.textContent.includes("Research approval saved"));check(q(".comic56-completion").textContent.includes("All saved sources approved."),"Approval status not updated");check(q(".comic56-completion").textContent.includes("Engineering pending"),"Reader blocker hidden");check(!button("Approve reviewed research"),"Repeat approval offered");button("Close details").click();check(!button("Compile reviewed edition into library draft"),"Blocked fixture must not compile");click('.episode-side-tab[data-panel="design"]');click('[data-design="foundation"]');check(q("#episode-panel-foundation").hidden===false,"Original foundation no longer accessible");click('.episode-side-tab[data-panel="home"]');check(q("#episode-panel-home").hidden===false,"Studio home inaccessible");
  result.textContent="ANTHOS_BROWSER_SMOKE_PASS";
 }catch(e){result.textContent="ANTHOS_BROWSER_SMOKE_FAIL: "+e.message}
});
`;
const fixture=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,m=>/src="\/admin\/(?:comic50|episode-studio)\.js/.test(m)?m:"").replace("<head>","<head><script>"+bootstrap+"</script>").replace("</body>","<script>"+exercise+"</script></body>");
const server=createServer(async(req,res)=>{try{const path=new URL(req.url,"http://localhost").pathname;if(path==="/fixture"){res.setHeader("Content-Type","text/html");res.end(fixture);return}if(path==="/api/admin"){res.setHeader("Content-Type","image/svg+xml");res.end('<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1536"><rect width="100%" height="100%" fill="beige"/></svg>');return}const file=resolve(root,"."+path);if(!file.startsWith(root+"/")){res.writeHead(403);res.end();return}const bytes=await readFile(file);res.setHeader("Content-Type",extname(file)===".js"?"application/javascript":extname(file)===".css"?"text/css":extname(file)===".json"?"application/json":extname(file)===".webp"?"image/webp":"application/octet-stream");res.end(bytes)}catch{res.writeHead(404);res.end()}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
try{const url="http://127.0.0.1:"+server.address().port+"/fixture";const child=spawn(process.env.CHROME_BIN||"google-chrome",["--headless","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--window-size="+(process.env.ANTHOS_SMOKE_VIEWPORT||"1514,930"),"--virtual-time-budget=12000","--dump-dom",url]);let out="",err="";child.stdout.on("data",b=>out+=b);child.stderr.on("data",b=>err+=b);const timer=setTimeout(()=>child.kill(),45000);const code=await new Promise((r,j)=>{child.on("error",j);child.on("exit",r)});clearTimeout(timer);assert.equal(code,0,err.slice(-1000));const result=out.match(/<pre id="anthos-smoke-result">([^<]*)<\/pre>/)?.[1];assert.equal(result,"ANTHOS_BROWSER_SMOKE_PASS",result||"No browser result; check initialization.");console.log(result)}finally{server.close()}
