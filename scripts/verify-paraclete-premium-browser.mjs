// Real browser, synthetic pilot only. No live user data or provider calls.
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {spawn} from "node:child_process";
import {resolve,extname} from "node:path";
import assert from "node:assert/strict";
const root=resolve("."),html=await readFile("discovery-pilot/index.html","utf8");
const fixture=String.raw`
(()=>{
const date="2027-01-09",plan={budget:150,budgetBasis:"whole-adventure",duration:24,dates:[date],childcare:"Not needed",notes:"",adventure:{scope:"An entire day",moods:["Romantic"],interests:["Food experiences"],notes:""},local:{zip:"71854",miles:25,start:"10:00",end:"17:00",childcareCost:0,details:""}};
const v={ok:true,pilotKind:"paraclete",name:"Alex Example",partnerName:"Jamie Example",stateVersion:1,stage:0,survey:{title:"Adventure"},own:{consent:true},partnerSubmitted:true,partnerConsented:true,personalPlan:plan,planBasicsReady:true,planning:{budget:150,hours:24,intakeReady:true,dates:[date],tasks:[],styles:["A shared adventure"],notes:[]},planChoices:{own:{date:null,tasks:{}},partner:{date,tasks:{}}},concierge:{context:{date:null,budget:150,hours:24,styles:["A shared adventure"],start:"10:00",end:"17:00",childcareCost:0,miles:25,area:"71854",zip:"71854",city:null,missing:[false,false],homeRequired:false,adventureReady:true,scopes:["An entire day"],matchingMoods:["Romantic"],matchingInterests:["Food experiences"]},sharedPreferences:[{...plan,name:"Alex Example"},{...plan,name:"Jamie Example",budget:225}],adventureReady:true,ownAdventure:plan.adventure,googleReady:true,sharedTasks:[],parts:{},confirmations:[],callsRemaining:60},expiresAt:"2027-02-01T00:00:00Z"};
const fetchReal=window.fetch.bind(window),calls=[];
window.fetch=async(url,opts)=>{if(url!=="/api/discovery-pilot")return fetchReal(url,opts);const b=JSON.parse(opts.body);calls.push(b);if(b.action==="plan-date"){
 const own={date:b.date,tasks:{},...(b.departureDate?{departureDate:b.departureDate,returnDate:b.returnDate}:{})},p=v.planChoices.partner;
 const n=t=>t.date?[t.departureDate??t.date,t.date,t.returnDate??t.date].join("|"):"";
 v.planChoices.own=own;const match=own.date&&n(own)===n(p);
 v.concierge.context.date=match?own.date:null;v.concierge.context.trip=match?{date:own.date,departureDate:own.departureDate??own.date,returnDate:own.returnDate??own.date}:null;v.concierge.context.overnightRequested=!!(match&&own.departureDate&&own.returnDate!==own.departureDate);v.stateVersion++;delete v.conciergeLive
 }if(b.action==="concierge-research"){v.conciergeLive={curated:[{provider:"google",activity:"test-park",restaurant:"test-food",activityEstimate:null,mealEstimate:52,transportation:18,estimatedTotal:70,originMiles:10,travelMinutes:55,activityMinutes:75,activityStart:"10:20",order:"activity-first",schedule:{activityStart:"10:20",mealStart:"11:50",end:"13:25"},match:{shared:[],individual:[],moods:[],sharedCuisine:false}}],activity:[{id:"test-park",name:"Fixture park",miles:10,rating:null,category:"park",address:"Fixture address",maps:"https://example.com"}],restaurant:[{id:"test-food",name:"Fixture restaurant",cuisines:["american"],cost:52,miles:10,rating:null,website:"https://example.com"}]};}return new Response(JSON.stringify(v),{headers:{"Content-Type":"application/json"}})};
window.__fixture={date,calls,v};
})();
`;
const exercise=String.raw`
document.addEventListener("DOMContentLoaded",async()=>{
 const q=s=>document.querySelector(s),btn=t=>[...document.querySelectorAll("button")].find(b=>b.textContent===t),check=(ok,msg)=>{if(!ok)throw Error(msg)},until=async(fn)=>{for(let i=0;i<100;i++){if(fn())return;await new Promise(r=>setTimeout(r,40))}throw Error("Timed out waiting for fixture")};
 const bounds=()=>check(document.documentElement.scrollWidth<=innerWidth,"Horizontal overflow at "+innerWidth+"px: "+document.documentElement.scrollWidth);
 const click=t=>{const b=btn(t);check(b&&!b.disabled,"Missing enabled button "+t);b.click()};
 try{
  await until(()=>btn("That works for me"));check(location.pathname==="/discovery-pilot/","Legacy invitation did not normalize to the built-in entrypoint");check(document.body.classList.contains("paraclete-premium"),"Authenticated experience theme missing");await until(()=>q(".pc-hero-photo")?.complete&&q(".pc-hero-photo")?.naturalWidth>0);bounds();
  check(!btn("Find adventure ideas")&&q('.pc-journey-rail button[aria-label="Explore (locked)"]')?.disabled,"Research must wait for agreement");
  q(".pc-alternate").open=true;const manual=()=>{const d=q(".pc-propose .pc-calendar-custom:last-child");d.open=true;return d};const manualClick=t=>{const b=[...manual().querySelectorAll("button")].find(b=>b.textContent===t);check(b&&!b.disabled,"Missing manual button "+t);b.click()};const input=manual().querySelector("input[type=date]");input.value="2027-01-16";input.dispatchEvent(new Event("input",{bubbles:true}));bounds();check(input.getBoundingClientRect().right<=innerWidth,"Date input overflows");
  manualClick("Propose this date");await until(()=>window.__fixture.calls.at(-1)?.date==="2027-01-16"&&btn("That works for me")&&!btn("That works for me").disabled);bounds();
  check(!btn("Find adventure ideas")&&q('.pc-journey-rail button[aria-label="Explore (locked)"]')?.disabled,"Conflicting selections must not unlock research");
  click("That works for me");await until(()=>btn("Find adventure ideas"));bounds();check(window.__fixture.calls.at(-1).date===window.__fixture.date,"Existing partner date not selected");
  click("Find adventure ideas");await until(()=>q(".pc-adventure-option"));bounds();check(q(".pc-option-price").textContent.includes("$70.00+"),"Known subtotal must make unknown activity cost visible");check(q(".pc-option-price").textContent.includes("Activity cost not yet included"),"Missing activity cost hidden");q(".pc-option-costs").open=true;bounds();check(q(".pc-option-costs").textContent.includes("Lodging"),"Lodging exclusion missing");
  q("#nav button:last-child").click();await until(()=>q(".pc-budget-pair"));bounds();check(!q("#app").textContent.includes("Withdraw sharing permission"),"Sharing permission is still exposed");check(q("#app").textContent.includes("Jamie"),"Partner answers missing");q("#nav button:first-child").click();await until(()=>btn("Dates & budget"));click("Dates & budget");await until(()=>q(".pc-hero"));
  q(".pc-alternate").open=true;
  const setDate=(field,value)=>{field.value=value;field.dispatchEvent(new Event("input",{bubbles:true}))};
  manual().querySelector("input[type=checkbox]").click();const rangeInputs=manual().querySelectorAll("input[type=date]");
  setDate(rangeInputs[0],"2027-01-09");setDate(rangeInputs[1],"2027-01-10");setDate(rangeInputs[2],"2027-01-09");
  bounds();manualClick("Propose this trip");await until(()=>window.__fixture.calls.at(-1)?.returnDate==="2027-01-10"&&btn("That works for me")&&!btn("That works for me").disabled);bounds();
  check(!btn("Find adventure ideas")&&q('.pc-journey-rail button[aria-label="Explore (locked)"]')?.disabled,"Same main date, different return date must not unlock search");
  check(q(".pc-date-status").textContent.includes("Jan 10"),"Proposal did not display the return date");
  window.__fixture.v.planChoices.partner={date:"2027-01-09",departureDate:"2027-01-08",returnDate:"2027-01-09",tasks:{}};
  q(".pc-alternate").open=true;manualClick("Propose this trip");await until(()=>q(".pc-trip-overview")?.textContent.includes("Jan 8"));bounds();
  click("That works for me");await until(()=>btn("Dates & budget"));bounds();
  check(window.__fixture.calls.at(-1).departureDate==="2027-01-08","Accepting a getaway did not preserve departure date");check(window.__fixture.calls.at(-1).returnDate==="2027-01-09","Accepting a getaway did not preserve return date");
  check(!btn("Find adventure ideas"),"Overnight selection must not silently start a day-only search");
  click("Dates & budget");await until(()=>q(".pc-trip-overview"));check(q(".pc-trip-overview").textContent.includes("Main adventure / date night"),"Main adventure date not shown separately");
  q(".pc-alternate").open=true;click("Clear my choice");await until(()=>btn("That works for me")&&!btn("That works for me").disabled);check(window.__fixture.calls.at(-1).date===null,"Clear date API mismatch");
  q(".pc-preferences:not(.pc-compare)").open=true;click("Edit");await until(()=>q('.pc-thumb-panel[data-step="0"]'));bounds();check(q("#app").textContent.includes("Hotel or Airbnb"),"All-in budget excludes lodging guidance");click("Exit");await until(()=>q(".pc-hero"));bounds();
  parent.postMessage({width:innerWidth,result:"PASS"},"*");
 }catch(e){parent.postMessage({width:innerWidth,result:"FAIL: "+e.message},"*")}
});
`;
const frameHtml=html.replace("<head>","<head><script>"+fixture+"</script>").replace("</body>","<script>"+exercise+"</script></body>");
const demoHTML=await readFile("discovery-pilot/preview.html","utf8");
const demoExercise=String.raw`
document.addEventListener("DOMContentLoaded",async()=>{
 const q=s=>document.querySelector(s),btn=t=>[...document.querySelectorAll("button")].find(b=>b.textContent===t);
 const check=(ok,msg)=>{if(!ok)throw Error(msg)},until=async(fn)=>{for(let i=0;i<100;i++){if(fn())return;await new Promise(r=>setTimeout(r,40))}throw Error("Demo timed out")};
 const click=t=>{const b=btn(t);check(b&&!b.disabled,"Missing demo button "+t);b.click()};
 try{
  await until(()=>btn("That works for me"));check(location.hash==="","Preview requires an invitation token");check(location.pathname==="/discovery-pilot/preview.html","Preview redirected away from the demo");
  check(q("#preview-controls").textContent.includes("Sample couple"),"Sample notice missing");check(q(".pc-date-status").textContent.includes("Jan 8")&&q(".pc-date-status").textContent.includes("Jan 10"),"Conflicting sample dates missing");
  click("That works for me");await until(()=>btn("Dates & budget"));click("Dates & budget");await until(()=>q(".pc-trip-overview"));check(q(".pc-trip-overview").textContent.includes("Jan 10"),"Agreed return date missing");click("Continue to adventure discovery");
  click("Find a few local ideas");await until(()=>q(".pc-discovery-results"));check(q(".pc-discovery-results").textContent.includes("Sample woodland inn"),"Lodging leads missing");check(q(".pc-discovery-results").textContent.includes("Nightly rate & availability: check provider"),"Missing lodging availability caveat");check(!btn("Choose this adventure"),"Read-only getaway search must not silently create a day-only plan");
  click("♡ I like this");await until(()=>btn("♥ Saved to my ideas"));check(q(".pc-discovery-results").textContent.includes("1 saved by you"),"Favorite did not persist.");
  q('.pc-choice-rail button[aria-label="Dine"]').click();await until(()=>q(".pc-cuisine-discovery .cuisine-chip"));const chip=q(".pc-cuisine-discovery .cuisine-chip");chip.click();click("Save my cuisine choices");await until(()=>q(".pc-cuisine-discovery").textContent.includes("Your choices are saved"));

  click("Switch to Jamie");await until(()=>btn("Switch to Alex"));check(q(".pc-compact-meta")?.textContent.includes("Jan 10"),"Shared sample state did not persist between spouses");check(q(".pc-discovery-results").textContent.includes("Your spouse likes this"),"Favorite missing in other spouse view");
  click("Reset sample");await until(()=>btn("That works for me")&&btn("Switch to Jamie"));
  q("#nav button:last-child").click();await until(()=>q(".pc-budget-pair"));check(q("#app").textContent.includes("Sample couple")||q("#app").textContent.includes("These answers are fictional"),"Demo disclosure missing in Us");
  check(document.documentElement.scrollWidth<=innerWidth,"Demo horizontal overflow");parent.postMessage({width:innerWidth,result:"PASS"},"*");
 }catch(e){parent.postMessage({width:innerWidth,result:"FAIL: "+e.message},"*")}
});
`;
const demoFrame=demoHTML.replace("<head>","<head><script>const nativeFetch=window.fetch.bind(window);window.fetch=(url,...args)=>{if(String(url).includes('/api/'))throw Error('Sample attempted a real API request');return nativeFetch(url,...args)}</script>").replace("</body>","<script>"+demoExercise+"</script></body>");
const token="A".repeat(43);
const parentHtml='<!doctype html><html><body><pre id="result">WAIT</pre><script>const got=[];addEventListener("message",e=>{got.push(e.data);if(got.length===3)document.getElementById("result").textContent=got.every(x=>x.result==="PASS")?"PARACLETE_PREMIUM_PASS":JSON.stringify(got)});</script><iframe width="320" height="720" src="/discovery-pilot/#'+token+'"></iframe><iframe width="390" height="844" src="/paraclete-pilot/#'+token+'"></iframe><iframe width="390" height="844" src="/discovery-pilot/preview.html"></iframe></body></html>';
const server=createServer(async(req,res)=>{try{const path=new URL(req.url,"http://localhost").pathname;if(path==="/fixture"||path==="/paraclete-pilot/"||path==="/discovery-pilot/"||path==="/discovery-pilot/preview.html"){res.setHeader("Content-Type","text/html");res.end(path==="/fixture"?parentHtml:path==="/discovery-pilot/preview.html"?demoFrame:frameHtml);return}const file=resolve(root,"."+path);if(!file.startsWith(root+"/")){res.writeHead(403);res.end();return}const types={".mjs":"text/javascript",".css":"text/css",".webp":"image/webp"};res.setHeader("Content-Type",types[extname(file)]||"application/octet-stream");res.end(await readFile(file))}catch{res.writeHead(404);res.end()}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
try{
 const url="http://127.0.0.1:"+server.address().port+"/fixture",child=spawn(process.env.CHROME_BIN||"google-chrome",["--headless","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--window-size=1100,950","--virtual-time-budget=16000","--dump-dom",url]);let out="",err="";
 child.stdout.on("data",b=>out+=b);child.stderr.on("data",b=>err+=b);
 const timer=setTimeout(()=>child.kill(),45000);const code=await new Promise((r,j)=>{child.on("error",j);child.on("exit",r)});clearTimeout(timer);assert.equal(code,0,err.slice(-1000));const result=out.match(/<pre id="result">([^<]*)<\/pre>/)?.[1];assert.equal(result,"PARACLETE_PREMIUM_PASS",result||"No mobile browser result");console.log(result);
}finally{server.close()}
