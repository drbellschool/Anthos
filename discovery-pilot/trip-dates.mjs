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
export function renderTripFields(parent,{add,textField,button,setAlert},initial,submit,{label="Propose this date",rangeLabel="Propose this trip",allowSingle=true}={}){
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
