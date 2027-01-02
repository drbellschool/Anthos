import {tripOptions,tripLabel,tripDetail,tripNights,sameTrip,renderTripFields} from "../discovery-pilot/trip-dates.mjs?v=3";
import {MOODS,INTERESTS,SCOPES,localFields} from "../discovery-pilot/paraclete.mjs?v=22";
const titles=["Budget","Time","Childcare","Dates","Destination","Mood","Interests","Details","Ready"];
let lastStep=null;
const amounts=[50,100,150,250,350,500,750,1000];
const durationLabels={2:"A little time",4:"An evening",8:"A full day",12:"A long day",24:"One night",48:"Two days",72:"A long weekend"};
const scopeFor=n=>n===2?SCOPES[0]:n===4?SCOPES[1]:n>=48?SCOPES[4]:n>=24?SCOPES[3]:SCOPES[2];
const formatMoney=v=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(v);
const fieldsValid=p=>p.budget>=1&&p.duration&&p.childcare&&p.local&&p.adventure;
export function renderThumbPreferences(h,p,step){
 const {app,add,button,textField,setAlert,save,submit,exit,formatDate,registeredZip,view}=h;
 p.dates??=[];p.tripOptions??=[];
 const stage=add(app,"section",undefined,"pc-journey pc-intake-journey");
 const rail=add(stage,"nav",undefined,"pc-journey-rail");rail.setAttribute("aria-label","Adventure planning progress");
 ["Preferences","Agreement","Explore","Plan","Confirm","Memories"].forEach((name,i)=>{const b=button(rail,undefined,()=>{}, "pc-journey-step"+(i===0?" active":""),i!==0);add(b,"span",i===0?"✧":String(i+1),"pc-journey-dot");add(b,"span",name,"pc-journey-label")});
 const top=add(app,"div",undefined,"pc-intake-top");add(top,"span","Your preferences","pc-eyebrow");add(top,"strong",(step+1)+" / "+titles.length);
 const sub=add(app,"nav",undefined,"pc-intake-rail");sub.setAttribute("aria-label","Preference panels");titles.forEach((name,i)=>{const b=button(sub,name,()=>save(i),"small secondary"+(i===step?" active":""),i>step);b.setAttribute("aria-current",i===step?"step":"false")});sub.querySelector(".active")?.scrollIntoView({block:"nearest",inline:"center"});
 const panel=add(app,"section",undefined,"pc-thumb-panel"+(lastStep!==null&&step<lastStep?" pc-thumb-back":""));lastStep=step;panel.dataset.step=String(step);
 const next=()=>save(Math.min(step+1,8));
 const homeZip=Object.hasOwn(view,"homeZip")?view.homeZip:registeredZip;
 const destination=l=>l?.destinationMode==="home"?"Stay home":l?.city||l?.zip||homeZip||"Near home";
 const prev=()=>step?save(step-1):exit();
 const heading=(title,copy)=>{add(panel,"h1",title);if(copy)add(panel,"p",copy,"muted")};
 const grid=()=>add(panel,"div",undefined,"pc-thumb-choices");
 function option(g,label,sub,selected,fn){const b=button(g,undefined,fn,"pc-thumb-choice"+(selected?" selected":""));add(b,"strong",label);if(sub)add(b,"small",sub);b.setAttribute("aria-pressed",String(selected));return b}
 function custom(label){const d=add(panel,"details",undefined,"pc-thumb-custom");add(d,"summary","＋ "+label);return d}
 function selectMulti(items,key){p.adventure??={scope:scopeFor(p.duration),moods:[],interests:[],notes:""};const g=grid();for(const item of items)option(g,item,null,p.adventure[key].includes(item),()=>{p.adventure[key]=p.adventure[key].includes(item)?p.adventure[key].filter(x=>x!==item):[...p.adventure[key],item];save(step)});const d=custom("Enter my own");const note=textField(d,"Any other preference (saved with your adventure notes)",p.adventure.notes??"",()=>{},"textarea",500);button(d,"Save note",()=>{p.adventure.notes=note.value;save(step)},"small secondary")}
 function local(){return p.local??={miles:25,start:p.duration>=8?"10:00":"17:00",end:p.duration>=8?"20:00":"21:00",childcareCost:0,zip:"",details:""}}
 let canContinue=true;
 if(step===0){
  heading("Make it wonderful. Not expensive.","What is your all-in budget for both of you?");
  const g=grid();for(const value of amounts)option(g,formatMoney(value),null,p.budget===value&&p.budgetBasis==="whole-adventure",()=>{p.budget=value;p.budgetBasis="whole-adventure";next()});
  const d=custom("Enter my own amount"),input=textField(d,"Total budget ($)",p.budget??"",()=>{},"number");input.min=1;input.max=10000;input.step=".01";button(d,"Use this amount",()=>{const n=Number(input.value);if(!Number.isFinite(n)||n<1||n>10000||Math.abs(n*100-Math.round(n*100))>.000001){setAlert("Choose an amount from $1 to $10,000.");return}p.budget=n;p.budgetBasis="whole-adventure";next()},"small");
  add(panel,"p","Includes Hotel or Airbnb (if overnight), food, activities, travel and childcare.","pc-thumb-footnote");canContinue=!!p.budget&&p.budgetBasis==="whole-adventure";
 }else if(step===1){
  heading("How much time is ours?","Choose the time you can comfortably set aside.");
  const g=grid();for(const n of [2,4,8,12,24,48,72])option(g,durationLabels[n],n+" hours",p.duration===n,()=>{p.duration=n;p.adventure??={moods:[],interests:[],notes:""};p.adventure.scope=scopeFor(n);next()});canContinue=!!p.duration;
 }else if(step===2){
  heading("Who’s with the kids?","We’ll include childcare in your shared plan.");
  const g=grid();for(const value of ["Not needed","Arranged","Needs coordination","Prefer at-home"])option(g,value,null,p.childcare===value,()=>{p.childcare=value;next()});canContinue=!!p.childcare;
 }else if(step===3){
  heading("When can we escape?","Tap one day or two dates for a getaway. Add more than one possibility.");
  renderTripFields(panel,h,null,t=>{const all=tripOptions(p.dates,p.tripOptions);if(all.some(x=>sameTrip(x,t))){setAlert("That option is already saved.");return}if(all.length>=14){setAlert("Choose up to 14 options.");return}if(tripNights(t))p.tripOptions.push(t);else p.dates.push(t.date);save(step)},{label:"Add date option",rangeLabel:"Add getaway option",monthHint:tripOptions(p.dates,p.tripOptions).at(-1)?.departureDate});
  const choices=add(panel,"div",undefined,"pc-thumb-saved");for(const t of tripOptions(p.dates,p.tripOptions))button(choices,tripLabel(t,formatDate)+(tripNights(t)?" · "+tripDetail(t,formatDate):"")+" ×",()=>{p.dates=p.dates.filter(v=>!sameTrip({date:v},t));p.tripOptions=p.tripOptions.filter(v=>!sameTrip(v,t));save(step)},"small secondary");
 }else if(step===4){
  heading("Where would you like to go?","A special moment doesn't have to be far from home.");
  const l=local(),g=grid(),mode=l.destinationMode??(l.city?"city":l.zip||homeZip?"nearby":null);
  function chooseDestination(kind,value=""){l.destinationMode=kind;delete l.city;l.zip="";if(kind==="city")l.city=value;else l.zip=value;next()}
  option(g,"Stay home","Make the familiar feel extraordinary",mode==="home",()=>chooseDestination("home",homeZip||""));
  let zipBox,cityBox;
  option(g,"Explore near home",homeZip?"Near your saved ZIP · "+homeZip:"Choose a nearby ZIP",mode==="nearby",()=>{if(homeZip)chooseDestination("nearby",homeZip);else{zipBox.open=true;zipBox.querySelector("input")?.focus()}});
  option(g,"Go somewhere new",l.city||"Choose a city",mode==="city",()=>{cityBox.open=true;cityBox.querySelector("input")?.focus()});
  cityBox=custom("Enter a destination city");
  const city=textField(cityBox,"City, state",l.city||"",()=>{},"text",80);city.placeholder="e.g. Hot Springs, AR";
  button(cityBox,"Use this city",()=>{const value=city.value.trim(),m=value.match(/^([\p{L}][\p{L} .’'\-]{0,65}),\s*([a-zA-Z]{2})$/u);if(!m||!new Set("AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ")).has(m[2].toUpperCase())){setAlert("Enter the city and two-letter state, such as Hot Springs, AR.");return}chooseDestination("city",m[1].trim()+", "+m[2].toUpperCase())},"small");
  zipBox=custom("Customize nearby ZIP");const z=textField(zipBox,"ZIP code",l.zip||homeZip||"",()=>{},"text",5);z.inputMode="numeric";
  button(zipBox,"Use this ZIP",()=>{if(!/^\d{5}$/.test(z.value.trim())){setAlert("Enter a five-digit ZIP code.");return}chooseDestination("nearby",z.value.trim())},"small");
  canContinue=!!(l.destinationMode||l.city||l.zip||homeZip);
  if(!l.destinationMode&&canContinue){l.destinationMode=mode;if(mode==="nearby")l.zip=l.zip||homeZip||""}
 }else if(step===5){heading("What should it feel like?","Choose as many moods as you like.");selectMulti(MOODS,"moods")
 }else if(step===6){heading("What sounds fun?","Pick the experiences that catch your eye.");selectMulti(INTERESTS,"interests")
 }else if(step===7){
  heading("Make it yours.","Use the suggested timing or customize your practical details.");
  const l=local();const box=add(panel,"div",undefined,"pc-thumb-review");
  for(const [label,val] of [["Destination",destination(l)],["Travel radius",l.destinationMode==="home"?"Not needed":l.miles+" mi"],["Main-day window",l.start+" – "+l.end],["Childcare",formatMoney(l.childcareCost)],["Preferred getaway",p.adventure?.scope??scopeFor(p.duration)]]){const row=add(box,"div");add(row,"span",label);add(row,"strong",val)}
  const d=custom("Customize travel or timing");const get=localFields(d,l,homeZip,h,()=>{},{optional:true,showPractical:true,mainDay:true});button(d,"Save my details",()=>{const v=get();if(!v)return;if(v.childcareCost>p.budget){setAlert("Childcare exceeds your total budget.");return}p.local=v;save(step)},"small");
  const kind=custom("Customize type of getaway"),choices=add(kind,"div",undefined,"pc-thumb-choices");p.adventure??={scope:scopeFor(p.duration),moods:[],interests:[],notes:""};for(const v of SCOPES)option(choices,v,null,p.adventure.scope===v,()=>{p.adventure.scope=v;save(step)});
  const notes=custom("Add a schedule note");const field=textField(notes,"Anything about your schedule?",p.notes??"",()=>{},"textarea",300);button(notes,"Save note",()=>{p.notes=field.value;save(step)},"small secondary");
 }else{
  heading("A date made for you two.","Your preferences are ready to share with "+h.first(view.partnerName)+".");
  const box=add(panel,"div",undefined,"pc-thumb-review");for(const [label,value,i] of [["Total budget",formatMoney(p.budget),0],["Time",p.duration+" hours",1],["Childcare",p.childcare,2],["Date options",String(tripOptions(p.dates,p.tripOptions).length),3],["Destination",destination(p.local),4],["Mood",p.adventure?.moods?.join(", ")||"Open",5],["Interests",p.adventure?.interests?.join(", ")||"Open",6]]){const row=add(box,"div");add(row,"span",label);add(row,"strong",value);button(row,"Edit",()=>save(i),"small ghost")}
  add(panel,"p","Both of you can see the submitted answers. Your shared plan uses the lower confirmed budget.","pc-thumb-footnote");canContinue=!!fieldsValid(p);
 }
 const bottom=add(app,"div",undefined,"pc-thumb-dock");button(bottom,step?"‹ Back":"Exit",prev,"secondary");button(bottom,step===8?"Share my preferences":step===3?"Continue":"Continue ›",step===8?submit:next,"pc-primary",!canContinue);
}
