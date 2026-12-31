// Actual browser test of the production registry module using repository-only fixtures.
// No authentication bypass, private records, external providers or production writes.
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {spawn} from "node:child_process";
import assert from "node:assert/strict";
const source=await readFile("admin/index.html","utf8");
const mount=source.match(/<section id="anthosLaunchTracker"[^>]*>[\s\S]*?<\/section>/)?.[0];
assert.ok(mount,"Admin tracker mount missing");
const exercise=String.raw`
document.addEventListener("DOMContentLoaded",async()=>{
 const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 try{
  for(let i=0;i<120&&!q(".launch-criterion");i++)await new Promise(r=>setTimeout(r,40));
  check(all(".launch-criterion").length===36,"Expected 36 criteria");
  check(all(".launch-kpis .stat-value").map(x=>x.textContent).join("|")==="0 / 36|31|2 / 16|0","Incorrect headline (expected exact acceptance and operations counts)");
  check(q(".launch-phase").textContent.includes("review")||q(".launch-phase").textContent.includes("candidate"),"Candidate history missing");
  const input=q(".launch-toolbar input"),filter=q(".launch-toolbar select");
  input.value="R23";input.dispatchEvent(new Event("input",{bubbles:true}));check(all(".launch-criterion").length===1&&q(".launch-criterion").textContent.includes("R23"),"Search did not identify R23");
  input.value="";input.dispatchEvent(new Event("input",{bubbles:true}));filter.value="blocked";filter.dispatchEvent(new Event("change",{bubbles:true}));check(all(".launch-criterion").length===1&&q(".launch-criterion").textContent.includes("R02"),"Blocked filter missed R02");
  filter.value="verified";filter.dispatchEvent(new Event("change",{bubbles:true}));check(!q(".launch-criterion")&&q("#anthosLaunchTracker").textContent.includes("No matching"),"Unverified criteria incorrectly shown as verified");
  filter.value="all";filter.dispatchEvent(new Event("change",{bubbles:true}));check(all(".launch-criterion").length===36,"All criteria not restored");
  check(document.documentElement.scrollWidth<=innerWidth,"Horizontal overflow at "+innerWidth);
  parent.postMessage({width:innerWidth,result:"PASS"},"*");
 }catch(e){parent.postMessage({width:innerWidth,result:"FAIL: "+e.message},"*")}
});
`;
const page='<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/admin/admin.css"><script type="module" src="/admin/launch-readiness.mjs"></script></head><body><main class="progress-console">'+mount+'</main><script>'+exercise+'</script></body></html>';
const parent='<!doctype html><html><body><pre id="result">WAIT</pre><script>const results=[];addEventListener("message",e=>{results.push(e.data);if(results.length===2)document.querySelector("#result").textContent=results.every(x=>x.result==="PASS")?"LAUNCH_READINESS_BROWSER_PASS":JSON.stringify(results)});</script><iframe width="390" height="844" src="/fixture"></iframe><iframe width="1120" height="850" src="/fixture"></iframe></body></html>';
const paths=new Set(["/admin/admin.css","/admin/launch-readiness.mjs","/admin/launch-readiness-model.mjs","/docs/launch-readiness/ROADMAP.json","/docs/launch-readiness/EVIDENCE.json"]);
const types={css:"text/css",mjs:"text/javascript",json:"application/json"};
const server=createServer(async(req,res)=>{try{const path=new URL(req.url,"http://localhost").pathname;if(path==="/"){res.setHeader("Content-Type","text/html");res.end(parent)}else if(path==="/fixture"){res.setHeader("Content-Type","text/html");res.end(page)}else if(paths.has(path)){res.setHeader("Content-Type",types[path.split(".").at(-1)]);res.end(await readFile("."+path))}else{res.writeHead(404);res.end()}}catch{res.writeHead(500);res.end()}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
try{
 const child=spawn(process.env.CHROME_BIN||"google-chrome",["--headless","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--window-size=1600,1000","--virtual-time-budget=12000","--dump-dom","http://127.0.0.1:"+server.address().port]);let out="",err="";child.stdout.on("data",b=>out+=b);child.stderr.on("data",b=>err+=b);
 const timer=setTimeout(()=>child.kill(),40000);const code=await new Promise((resolve,reject)=>{child.on("error",reject);child.on("exit",resolve)});clearTimeout(timer);assert.equal(code,0,err.slice(-1000));const result=out.match(/<pre id="result">([^<]*)<\/pre>/)?.[1];assert.equal(result,"LAUNCH_READINESS_BROWSER_PASS",result||"No browser result");console.log(result);
}finally{server.close()}
