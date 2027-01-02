import {createServer} from "node:http";
import {readFileSync,existsSync} from "node:fs";
import {resolve,extname} from "node:path";
import {spawn} from "node:child_process";
import {themeTemplates} from "../docs/launch-readiness/discovery/theme-templates.mjs";
const root=resolve(new URL("..",import.meta.url).pathname);
const survey=themeTemplates[0].draft;
const baseHtml=readFileSync(resolve(root,"discovery-pilot/index.html"),"utf8");
const fixture=String.raw`
let version=1,saves=0,submits=0;
let data={ok:true,pilotKind:"discovery",name:"Fixture A",partnerName:"Fixture B",survey:SURVEY,revision:1,stateVersion:1,discoveryVersion:"1",own:null,draft:null,partnerSubmitted:false,partnerConsented:false,stage:0,reveal:null,progress:{shared:0,solo:0},partnerProgress:null,shared:null,solo:null,planning:null,planChoices:null,expiresAt:"2099-01-01"};
const original=window.fetch;
window.fetch=async(u,o)=>{
 if(u!=="/api/discovery-pilot")return original(u,o);
 const b=JSON.parse(o.body);
 await new Promise(r=>setTimeout(r,10));
 if(b.action==="save-draft"||b.action==="submit"){
  if(b.expectedVersion!==String(version))return Response.json({ok:false,error:"Stale fixture write"},{status:409});
  if(b.action==="save-draft"){saves++;data.draft={response:{...b.response,consent:false},step:b.step,phase:b.phase,deferred:b.deferred}}
  else {submits++;data.own={...b.response,submittedAt:"2099-01-01"};data.draft=null;}
  version++;data.stateVersion=version;data.discoveryVersion=String(version);
 }
 return Response.json(data);
};
const check=(v,m)=>{if(!v)throw Error(m)};
const wait=async(fn,m)=>{for(let i=0;i<200;i++){if(fn())return;await new Promise(r=>setTimeout(r,20))}throw Error(m)};
const find=t=>[...document.querySelectorAll("button")].find(b=>b.textContent===t&&!b.disabled);
const click=async t=>{await wait(()=>find(t),"missing "+t);find(t).click()};
const status=()=>document.querySelector("#discoverySaveStatus")?.textContent;
const note=()=>document.querySelector(".survey-top .progress-note")?.textContent||"";
const radio=()=>document.querySelector('input[type=radio]');
(async()=>{
 try{
  await click("Begin Discovery");
  await wait(()=>radio(),"question 1");
  radio().click();
  await wait(()=>saves>0&&status()==="Saved privately on Anthos","answer not autosaved before continuing");
  check(data.draft.response.answers[SURVEY.questions[0].id].own===0,"wrong saved answer");
  await click("Continue to optional prediction");
  await wait(()=>note().includes("Optional prediction"),"optional prediction");
  await click("Skip prediction");
  await wait(()=>note().includes("Question 2 of 8")&&note().includes("Your answer"),"question two");
  radio().click();
  await click("Save for later");
  await wait(()=>find("Resume Discovery"),"deferred entry");
  check(data.draft.deferred&&data.draft.step===1&&data.draft.phase==="own","defer position");
  await click("Resume Discovery");
  await wait(()=>note().includes("Question 2 of 8")&&radio()?.checked,"saved answer restored");
  check(document.documentElement.scrollWidth<=innerWidth,"survey overflow at "+innerWidth);
  await click("Skip prediction");
  for(let i=2;i<8;i++){
   await wait(()=>note().includes("Question "+(i+1)+" of 8")&&radio()&&!radio().disabled,"question "+(i+1));
   radio().click();await click("Skip prediction");
  }
  await wait(()=>note().includes("Shared tasks"),"task section");
  const text=document.querySelector('input[type=text]');text.value="A fixture idea";text.dispatchEvent(new Event("input",{bubbles:true}));
  await wait(()=>data.draft?.response.custom==="A fixture idea"&&status()==="Saved privately on Anthos","text autosave");
  await click("Continue");
  await wait(()=>note().includes("Adventure interests")&&radio(),"adventure");
  radio().click();await click("Continue");
  await wait(()=>find("Submit privately"),"explicit review");
  check(!document.querySelector('input[type=checkbox]').checked,"consent prechecked");
  check(document.documentElement.scrollWidth<=innerWidth,"review overflow at "+innerWidth);
  await click("Submit privately");
  await wait(()=>document.querySelector("#app").textContent.includes("Your responses are private"),"private submission");
  check(submits===1&&data.own.consent===false&&Object.keys(data.own.answers).length===8,"invalid submission: "+JSON.stringify({submits,consent:data.own?.consent,answers:Object.keys(data.own?.answers||{})}));
  check(Object.values(data.own.answers).every(a=>a.pred===null),"predictions not optional");
  parent.postMessage({ok:true,width:innerWidth,saves,submits},"*");
 }catch(e){parent.postMessage({ok:false,width:innerWidth,error:e.message},"*")}
})();
`.replaceAll("SURVEY",JSON.stringify(survey));
const server=createServer((req,res)=>{
 const url=new URL(req.url,"http://localhost");
 if(url.pathname==="/"){res.setHeader("Content-Type","text/html");res.end('<html><body><pre id="result">WAIT</pre><iframe width="390" height="850" src="/discovery-pilot/#'+ "a".repeat(43)+'"></iframe><iframe width="1120" height="850" src="/discovery-pilot/#'+"b".repeat(43)+'"></iframe><script>const results=[];onmessage=e=>{if(typeof e.data?.ok!=="boolean")return;results.push(e.data);if(results.length===2)document.getElementById("result").textContent=results.every(x=>x.ok)?"R10_BROWSER_PASS "+JSON.stringify(results):"R10_BROWSER_FAIL "+JSON.stringify(results)}</script></body></html>');return}
 if(url.pathname==="/discovery-pilot/"){res.setHeader("Content-Type","text/html");res.end(baseHtml.replace("</body>","<script>"+fixture+"</script></body>"));return}
 const path=resolve(root,"."+url.pathname);
 if(!path.startsWith(root+"/")||!existsSync(path)){res.writeHead(404);res.end();return;}
 res.setHeader("Content-Type",({".mjs":"text/javascript",".js":"text/javascript",".css":"text/css",".webp":"image/webp"})[extname(path)]||"application/octet-stream");
 res.end(readFileSync(path));
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const chrome=process.env.CHROME_BIN||["/usr/bin/google-chrome","/usr/bin/chromium","/usr/bin/chromium-browser"].find(existsSync)||"google-chrome";
try{
 const result=await new Promise((resolve,reject)=>{
  const p=spawn(chrome,["--headless","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--virtual-time-budget=30000","--dump-dom","http://127.0.0.1:"+server.address().port+"/"]);let stdout="",stderr="";
  p.stdout.on("data",d=>stdout+=d);p.stderr.on("data",d=>stderr+=d);p.on("error",reject);p.on("close",code=>resolve({code,stdout,stderr}));const timer=setTimeout(()=>p.kill("SIGKILL"),45000);p.on("close",()=>clearTimeout(timer));
 });
 const actual=result.stdout.match(/<pre id="result">([^<]*)<\/pre>/)?.[1]||"no browser result";
 if(result.code!==0||!actual.startsWith("R10_BROWSER_PASS"))throw Error(actual+" "+result.stderr.slice(-500));
 console.log(actual);
}finally{server.close()}
