// Calendar-only trip definitions. A legacy single date means leave, adventure, and return on that day.
// "date" remains the main experience date for providers; the range is not a provider booking.
export const validTripDate=value=>typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
export function normalizeTrip(choice){
 if(!choice||!validTripDate(choice.date))return null;
 const hasDeparture=choice.departureDate!==undefined&&choice.departureDate!==null,hasReturn=choice.returnDate!==undefined&&choice.returnDate!==null;
 if(hasDeparture!==hasReturn)return null;
 const departureDate=hasDeparture?choice.departureDate:choice.date,returnDate=hasReturn?choice.returnDate:choice.date;
 if(!validTripDate(departureDate)||!validTripDate(returnDate)||departureDate>choice.date||returnDate<choice.date)return null;
 return {date:choice.date,departureDate,returnDate};
}
export const tripKey=choice=>{const t=normalizeTrip(choice);return t?[t.departureDate,t.date,t.returnDate].join("|"):""};
export const sameTrip=(a,b)=>tripKey(a)===tripKey(b);
export const tripNights=choice=>{const t=normalizeTrip(choice);return t?(Date.parse(t.returnDate)-Date.parse(t.departureDate))/86400000:0};
export function tripPayload(choice){
 const t=normalizeTrip(choice);
 if(!t)return {date:null};
 return tripNights(t)?t:{date:t.date};
}
export const tripOptions=(dates=[],ranges=[])=>[...new Map([...dates.map(date=>({date})),...ranges].map(normalizeTrip).filter(Boolean).map(t=>[tripKey(t),t])).values()].sort((a,b)=>tripKey(a).localeCompare(tripKey(b)));
export function tripLabel(choice,formatDate){
 const t=normalizeTrip(choice);if(!t)return "Not chosen";
 return tripNights(t)?formatDate(t.departureDate)+" – "+formatDate(t.returnDate):formatDate(t.date);
}
export function tripDetail(choice,formatDate){
 const t=normalizeTrip(choice);if(!t)return "";
 const nights=tripNights(t);
 return nights?formatDate(t.date)+" main date · "+nights+" night"+(nights===1?"":"s"):"Same-day outing";
}
const nextDate=value=>{const d=new Date(value+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10)};
// Both the availability survey and the couple proposal use the same unambiguous calendar fields.
function renderManualTripFields(parent,{add,textField,button,setAlert},initial,submit,{label="Propose this date",rangeLabel="Propose this trip",allowSingle=true}={}){
 const t=normalizeTrip(initial),form=add(parent,"div",undefined,"pc-trip-fields");
 const sameDayLabel=add(form,"label",undefined,"pc-range-toggle"),toggle=add(sameDayLabel,"input");toggle.type="checkbox";toggle.checked=!!tripNights(t)||!allowSingle;toggle.disabled=!allowSingle;add(sameDayLabel,"span","Overnight or multi-day trip");
 const depart=textField(form,"Departure date",t?.departureDate??"",()=>{},"date");
 const details=add(form,"div",undefined,"pc-range-details");
 const back=textField(details,"Return home on",t?.returnDate??"",()=>{},"date");
 const main=textField(details,"Main adventure / date night on",t?.date??"",()=>{},"date");
 add(details,"p","Choose the day you want to do the main activity, even if you arrive the night before.","muted");
 const b=button(form,toggle.checked?rangeLabel:label,()=>{
  if(!validTripDate(depart.value)){setAlert("Choose a departure date first.");return}
  if(!toggle.checked){submit({date:depart.value});return}
  const candidate={date:main.value,departureDate:depart.value,returnDate:back.value};
  if(!normalizeTrip(candidate)||tripNights(candidate)<1){setAlert("Choose a return date after departure and a main adventure day within that date range.");return}
  submit(candidate);
 },"secondary");
 function sync(){
  const start=depart.value;
  details.hidden=!toggle.checked;
  b.textContent=toggle.checked?rangeLabel:label;
  if(validTripDate(start)){
   if(toggle.checked){back.min=nextDate(start);if(!validTripDate(back.value)||back.value<=start)back.value=nextDate(start)}
   main.min=start;main.max=back.value;if(!validTripDate(main.value)||main.value<start||main.value>back.value)main.value=start;
  }
 }
 depart.oninput=sync;back.oninput=()=>{if(validTripDate(depart.value)&&validTripDate(back.value)){main.max=back.value;if(main.value>back.value)main.value=depart.value}};toggle.onchange=sync;sync();
 return form;
}



// Calendar taps choose one date or a range; confirmation is intentional to avoid accidental proposals.
export function renderTripFields(parent,h,initial,submit,options={}){
 const {add,button,setAlert}=h,{label="Propose this date",rangeLabel="Propose this trip",allowSingle=true,monthHint=null}=options;
 const t=normalizeTrip(initial),wrap=add(parent,"div",undefined,"pc-calendar");
 const d=new Date(),today=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
 let a=t?.departureDate??null,b=t&&tripNights(t)?t.returnDate:null,main=t?.date??null;
 let month=new Date((a??(validTripDate(monthHint)?monthHint:today)).slice(0,7)+"-01T12:00:00Z");
 const fmt=v=>new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric",timeZone:"UTC"}).format(new Date(v+"T12:00:00Z"));
 const controls=add(wrap,"div",undefined,"pc-calendar-nav");
 const head=add(controls,"strong","");const prev=button(controls,"‹",()=>changeMonth(-1),"small secondary");prev.setAttribute("aria-label","Previous month");const next=button(controls,"›",()=>changeMonth(1),"small secondary");next.setAttribute("aria-label","Next month");
 const weekdays=add(wrap,"div",undefined,"pc-calendar-grid pc-calendar-week");for(const day of ["S","M","T","W","T","F","S"])add(weekdays,"span",day);
 const grid=add(wrap,"div",undefined,"pc-calendar-grid");grid.setAttribute("aria-label","Choose departure and return dates");
 const summary=add(wrap,"div",undefined,"pc-calendar-summary");summary.setAttribute("aria-live","polite");
 const extra=add(wrap,"details",undefined,"pc-calendar-custom");add(extra,"summary","Customize main adventure day");const mainInput=h.textField(extra,"Main adventure day","",v=>{if(a&&b&&v>=a&&v<=b){main=v;paint()}else setAlert("Choose a main day within your getaway.")},"date");
 const choose=button(wrap,label,()=>{if(!a||!b&&!allowSingle){setAlert("Choose your dates first.");return}submit(b?{date:main,departureDate:a,returnDate:b}:{date:a})},"pc-primary");
 const clear=button(wrap,"Clear selection",()=>{a=b=main=null;paint()},"small ghost");
 const manual=add(wrap,"details",undefined,"pc-calendar-custom");add(manual,"summary","Enter dates manually");renderManualTripFields(manual,h,t,submit,options);
 function changeMonth(delta){month.setUTCMonth(month.getUTCMonth()+delta);paint()}
 function select(value){if(!a||b){a=value;b=null;main=value}else if(value===a){a=b=main=null}else{b=value;if(b<a)[a,b]=[b,a];main=a}paint()}
 function paint(){
  head.textContent=new Intl.DateTimeFormat("en-US",{month:"long",year:"numeric",timeZone:"UTC"}).format(month);grid.replaceChildren();
  const first=new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth(),1,12)),last=new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth()+1,0,12));
  for(let i=0;i<first.getUTCDay();i++)add(grid,"span");
  for(let i=1;i<=last.getUTCDate();i++){const value=new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth(),i,12)).toISOString().slice(0,10),selected=value===a||value===b,inRange=!!a&&!!b&&value>=a&&value<=b;
   const day=button(grid,String(i),()=>select(value),"pc-calendar-day"+(selected?" selected":"")+(inRange?" in-range":""),value<today&&value!==a&&value!==b);day.setAttribute("aria-label",fmt(value)+(selected?" selected":""));day.setAttribute("aria-pressed",String(selected));}
  summary.replaceChildren();add(summary,"strong",a?(b?fmt(a)+" – "+fmt(b):fmt(a)):"Tap your first date");
  add(summary,"small",a?(b?tripNights({date:main,departureDate:a,returnDate:b})+(tripNights({date:main,departureDate:a,returnDate:b})===1?" night":" nights")+" · Main adventure "+fmt(main):"Single day · tap another date for a getaway"):"One date for a day out, two for a getaway.");
  extra.hidden=!b;mainInput.min=a??"";mainInput.max=b??"";mainInput.value=main??"";choose.textContent=b?rangeLabel:label;choose.disabled=!a||!b&&!allowSingle;clear.hidden=!a;
 }
 paint();return wrap;
}
