// Geometry regression on the customer-facing sample at iPhone-sized viewports.
// The actual production CSS and JavaScript are served from the checked-out files.
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {spawn} from "node:child_process";
import assert from "node:assert/strict";
const root=resolve("."),html=await readFile("discovery-pilot/preview.html","utf8");
const exercise=String.raw`
document.addEventListener("DOMContentLoaded",async()=>{
 const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],button=t=>all("button").find(x=>x.textContent===t),wait=async f=>{for(let i=0;i<120;i++){if(f())return;await new Promise(r=>setTimeout(r,40))}throw Error("Timed out")},check=(ok,msg)=>{if(!ok)throw Error(msg)};
 let phase="Explore layout";
 const click=t=>{const b=button(t);check(b&&!b.disabled,"Missing button "+t);b.click()};
 const metrics=()=>{
  const rail=q(".pc-journey-rail"),steps=all(".pc-journey-step"),dots=all(".pc-journey-dot"),r=rail.getBoundingClientRect();
  check(getComputedStyle(rail).display==="grid","Rail CSS missing");
  check(steps.length===6&&steps.every(x=>Math.abs(x.getBoundingClientRect().top-r.top)<2),"Progress steps stacked vertically");
  check(steps.every(x=>x.getBoundingClientRect().width<=innerWidth/4),"Progress buttons oversized");
  check(dots.every(x=>x.getBoundingClientRect().height<=34),"Progress dots oversized");
  check(q(".pc-journey").getBoundingClientRect().height<=100,"Progress rail too tall");
  check(document.documentElement.scrollWidth<=innerWidth,"Horizontal overflow at "+innerWidth);
  const trip=q(".pc-compact-trip");
  if(trip){const image=q(".pc-compact-photo");check(getComputedStyle(image).position==="absolute","Trip photo participates in flow");check(trip.getBoundingClientRect().height<=142,"Trip summary oversized");check(image.getBoundingClientRect().height<=142,"Photo oversized")}
 };
 try{
  await wait(()=>button("That works for me"));metrics();
  click("That works for me");await wait(()=>button("Explore getaway ideas"));metrics();
  check(q("#preview-controls").getBoundingClientRect().height<=82,"Preview controls dominate mobile header");
  click("Explore getaway ideas");await wait(()=>button("♡ I like this"));metrics();
  const cat=q(".pc-choice-rail"),buttons=all(".pc-choice-rail .pc-choice-step");check(getComputedStyle(cat).display==="grid","Category rail CSS missing");check(buttons.length===5&&buttons.every(x=>Math.abs(x.getBoundingClientRect().top-cat.getBoundingClientRect().top)<2),"Category buttons stacked");
  click("♡ I like this");await wait(()=>button("♥ Saved to my ideas"));metrics();
  check(q(".pc-compact-trip").getBoundingClientRect().bottom<480,"Header consumed most of phone screen");
  // No favorites in the new sample: the Plan should still display actual recommendation cards.
  phase="Plan without favorites";click("Reset sample");await wait(()=>button("That works for me"));click("That works for me");await wait(()=>button("I'm done exploring"));
  click("I'm done exploring");await wait(()=>button("Keep exploring"));click("Switch to Jamie");await wait(()=>button("Switch to Alex")&&button("I'm done exploring"));click("I'm done exploring");
  await wait(()=>button("Choose this stay"));metrics();
  check(q(".pc-plan-recommendation").textContent.includes("Sample woodland inn"),"Unfavorited stay did not carry into Plan");
  check(q(".pc-plan-manual")&&!q(".pc-plan-manual").open,"Manual option was opened by default");
  check([...q(".pc-plan-manual").querySelectorAll("input,textarea")].every(x=>x.getBoundingClientRect().height===0),"Manual form visible by default");
  check(q(".pc-plan-recommendation").textContent.includes("Planning allowance"),"Allowance looks like an actual quote");
  phase="Choose a stay";click("Choose this stay");await wait(()=>button("Choose this restaurant"));metrics();
  check(q(".pc-plan-recommendation").textContent.includes("Sample bistro"),"Dining recommendation missing");
  phase="Choose dining";click("Choose this restaurant");await wait(()=>button("Choose this activity"));phase="Choose activity";click("Choose this activity");
  await wait(()=>button("Use this suggestion"));check(q(".pc-plan-heading").textContent.includes("Getting there"),"Travel recommendation did not advance");
  phase="Choose travel";click("Use this suggestion");await wait(()=>button("Approve our plan")&&!button("Approve our plan").disabled);
  phase="Approval";click("Approve our plan");await wait(()=>button("Waiting for your spouse"));click("Switch to Alex");await wait(()=>button("Approve our plan")&&!button("Approve our plan").disabled);click("Approve our plan");
  await wait(()=>q(".pc-journey-rail [aria-current=step]")?.textContent.includes("Confirm"));metrics();
  parent.postMessage({width:innerWidth,result:"PASS"},"*");
 }catch(e){parent.postMessage({width:innerWidth,result:"FAIL ("+phase+"): "+e.message},"*")}
});
`;
const preview=html.replace("</body>","<script>"+exercise+"</script></body>");
const parent='<!doctype html><html><body><pre id="result">WAIT</pre><script>const got=[];addEventListener("message",e=>{got.push(e.data);if(got.length===3)document.getElementById("result").textContent=got.every(x=>x.result==="PASS")?"PARACLETE_JOURNEY_LAYOUT_PASS":JSON.stringify(got)});</script>'+[320,390,428].map(w=>'<iframe width="'+w+'" height="844" src="/discovery-pilot/preview.html"></iframe>').join("")+'</body></html>';
const types={".mjs":"text/javascript",".css":"text/css",".webp":"image/webp"};
const server=createServer(async(req,res)=>{try{const path=new URL(req.url,"http://localhost").pathname;if(path==="/fixture"||path==="/discovery-pilot/preview.html"){res.setHeader("Content-Type","text/html");res.end(path==="/fixture"?parent:preview);return}const file=resolve(root,"."+path);if(!file.startsWith(root+"/")){res.writeHead(403);res.end();return}res.setHeader("Content-Type",types[extname(file)]||"application/octet-stream");res.end(await readFile(file))}catch{res.writeHead(404);res.end()}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
try{
 const url="http://127.0.0.1:"+server.address().port+"/fixture",child=spawn(process.env.CHROME_BIN||"google-chrome",["--headless","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--window-size=1250,950","--virtual-time-budget=18000","--dump-dom",url]);let out="",err="";
 child.stdout.on("data",b=>out+=b);child.stderr.on("data",b=>err+=b);
 const timer=setTimeout(()=>child.kill(),45000);const code=await new Promise((r,j)=>{child.on("error",j);child.on("exit",r)});clearTimeout(timer);assert.equal(code,0,err.slice(-1000));const result=out.match(/<pre id="result">([^<]*)<\/pre>/)?.[1];assert.equal(result,"PARACLETE_JOURNEY_LAYOUT_PASS",result||"No mobile browser result");console.log(result);
}finally{server.close()}

