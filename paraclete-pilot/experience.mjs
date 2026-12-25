// Couple-facing presentation only. All choices and privacy gates use the existing pilot API.
const dateParts=value=>{
 if(!value)return null;
 const d=new Date(value+"T12:00:00");
 if(Number.isNaN(d.getTime()))return null;
 const fmt=options=>new Intl.DateTimeFormat("en-US",options).format(d);
 return {day:fmt({day:"2-digit"}),month:fmt({month:"short"}),weekday:fmt({weekday:"long"}),year:fmt({year:"numeric"})};
};
const time=value=>{
 if(!value)return "";
 const [h,m]=value.split(":").map(Number);
 return (h%12||12)+(m?":"+String(m).padStart(2,"0"):"")+" "+(h<12?"AM":"PM");
};
const money=value=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:Number(value)%1?2:0}).format(value);
export function premiumPlans(view,h){
 const {app,add,button,first,formatDate,mutate,textField,setAlert,openIntake,renderConcierge}=h;
 const p=view.planning,own=view.planChoices?.own?.date,partner=view.planChoices?.partner?.date;
 const ready=!!p&&p.intakeReady!==false,agreed=ready&&!!own&&own===partner;
 const suggested=ready?(partner||own||p.dates?.[0]):null,dt=dateParts(suggested),c=view.concierge?.context;
 const name=first(view.name),other=first(view.partnerName);
 const hero=add(app,"section",undefined,"pc-hero");
 const image=add(hero,"img",undefined,"pc-hero-photo");image.src="/paraclete-pilot/hero.webp";image.alt="";image.fetchPriority="high";
 const copy=add(hero,"div",undefined,"pc-hero-copy");
 add(copy,"div",name+" & "+other,"pc-couple");
 add(copy,"h1",dt?"Let's make "+dt.weekday+" ours.":"Make a little time for us.");
 add(copy,"p","A date made for the two of you.");
 if(!ready){
  const invitation=add(app,"section",undefined,"pc-invitation");
  add(invitation,"p","A little about you","pc-eyebrow");
  add(invitation,"h2",view.own?.consent?"You're one step closer.":"Let's dream up your date.");
  add(invitation,"p",view.own?.consent?"Your preferences are saved. Once "+other+" shares theirs, your date can take shape.":"Tell us what feels right for you. Your adventure will come together around both of your preferences.");
  if(!view.own?.consent)button(invitation,view.planBasicsReady?"Choose my adventure interests":"Set my date preferences",()=>openIntake(view.planBasicsReady?1:0),"pc-primary");
  else add(invitation,"p","Waiting for "+other+"’s shared preferences.","pc-inline-status");
 }else{
  const invitation=add(app,"section",undefined,"pc-invitation");
  add(invitation,"p",agreed?"Your date is set":partner&&own!==partner?other+"’s invitation":own?"Your invitation":"A day for the two of you","pc-eyebrow");
  if(dt){
   const row=add(invitation,"div",undefined,"pc-date-display"),tile=add(row,"div",undefined,"pc-date-tile");
   add(tile,"span",dt.month.toUpperCase());add(tile,"strong",dt.day);add(tile,"span",dt.year);
   const words=add(row,"div",undefined,"pc-date-copy");
   add(words,"h2",agreed?dt.weekday+" is yours.":dt.weekday+", "+dt.month+" "+dt.day.replace(/^0/,""));
   add(words,"p",agreed?"You've both chosen this day.":partner&&own!==partner?other+" would love this day.":own?"Waiting for "+other+" to say yes.":"A day that works for both of you.");
  }else{
   add(invitation,"h2","When can we escape?");
   add(invitation,"p","Pick a date to invite "+other+".");
  }
  const select=date=>mutate("plan-date",{date},()=>{},"Date preference saved.");
  if(!agreed&&suggested&&own!==suggested)button(invitation,partner?"That works for me":"Let's choose this day",()=>select(suggested),"pc-primary");
  const pair=add(invitation,"div",undefined,"pc-date-status");
  for(const [person,value] of [[name,own],[other,partner]]){const item=add(pair,"div",undefined,"pc-person-status");add(item,"span",person);add(item,"strong",value?(value===suggested?"✓ ":"")+formatDate(value):"Not chosen")}
  const alternate=add(invitation,"details",undefined,"pc-alternate");add(alternate,"summary",agreed?"Change our date":suggested?"Suggest a different date":"Choose a date");if(!suggested)alternate.open=true;
  const dates=[...new Set([...(p.dates??[]),...(partner?[partner]:[]),...(own?[own]:[])])].sort();
  if(dates.length){const chips=add(alternate,"div",undefined,"date-chips");for(const d of dates){const b=button(chips,formatDate(d)+(own===d?" ✓":""),()=>select(d),"pc-date-choice",own===d);b.setAttribute("aria-pressed",String(own===d))}}
  const row=add(alternate,"div",undefined,"pc-propose");const input=textField(row,"Another date","",()=>{},"date");
  button(row,"Propose this date",()=>{if(!input.value){setAlert("Choose a date first.");return}select(input.value)},"secondary");
  if(own)button(alternate,"Clear my choice",()=>select(null),"small ghost");
  add(alternate,"p","Your date is confirmed only when both of you choose it.","muted");
  const summary=add(app,"section",undefined,"pc-summary");
  const values=[["Shared ceiling",money(p.budget)],["Search limit",c?.miles?"Within "+c.miles+" miles":p.hours+" hours"],["Day window",c?.start&&c?.end?time(c.start)+" – "+time(c.end):p.hours+" hours"]];
  if(!c?.miles)values.splice(1,1);
  for(const [label,value] of values){const item=add(summary,"div");add(item,"span",label);add(item,"strong",value)}
 }
 if(ready&&view.concierge?.sharedPreferences?.length===2){
  const preferences=view.concierge.sharedPreferences,compare=add(app,"section",undefined,"card concierge-card");
  add(compare,"h3","What you each said");
  for(const person of preferences){
   const item=add(compare,"article",undefined,"venue-card"),adventure=person.adventure,local=person.local;
   add(item,"h3",first(person.name));
   add(item,"strong",adventure?.scope||"Adventure length not selected");
   add(item,"p",[person.budget==null?null:money(person.budget)+" budget",person.duration==null?null:person.duration+" hours",local?.miles?local.miles+" mile radius":null].filter(Boolean).join(" · "),"venue-cost");
   if(local)add(item,"p",time(local.start)+" – "+time(local.end)+" · "+person.childcare+" · "+money(local.childcareCost)+" childcare","muted");
   if(adventure?.moods?.length)add(item,"p","Mood: "+adventure.moods.join(", "));
   if(adventure?.interests?.length)add(item,"p","Interests: "+adventure.interests.join(", "));
   for(const note of [person.notes,adventure?.notes,local?.details].filter(Boolean))add(item,"p","Notes: "+note,"muted");
  }
  const shared=add(compare,"div",undefined,"pc-practical");
  add(shared,"h4","What you have in common");
  const scope=preferences[0].adventure?.scope;
  if(scope&&scope===preferences[1].adventure?.scope)add(shared,"p","Adventure: "+scope);
  if(c?.matchingMoods?.length)add(shared,"p","Mood: "+c.matchingMoods.join(", "));
  if(c?.matchingInterests?.length)add(shared,"p","Interests: "+c.matchingInterests.join(", "));
  add(shared,"h4","Limits to agree on");
  add(shared,"p","Until you update your preferences, Paraclete uses the lower budget ("+money(p.budget)+"), the shorter duration ("+p.hours+" hours)"+(c?.miles?", smaller radius ("+c.miles+" miles)":"")+(c?.start&&c?.end?", and overlapping day window ("+time(c.start)+" – "+time(c.end)+").":"."));
  if(c?.overnightRequested)add(shared,"p","An overnight escape needs lodging and a next-day return. The daytime window is not a complete overnight plan.","notice-banner");
  button(compare,"Edit my budget or duration",()=>openIntake(0),"small secondary");
  button(compare,"Edit my interests or travel radius",()=>openIntake(1),"small secondary");
 }
 const pref=add(app,"details",undefined,"pc-preferences");
 add(pref,"summary","Your planning preferences");if(!ready&&!view.own?.consent)pref.open=true;
 const x=view.personalPlan;
 for(const [label,done,n] of [["Time, budget & dates",view.planBasicsReady,0],["Adventure interests & travel",!!x?.adventure,1]]){
  const r=add(pref,"div",undefined,"planning-step"),copy=add(r,"div");add(copy,"strong",label);add(copy,"p",done?"Saved":"Not started","muted");button(r,done?"Edit":"Open",()=>openIntake(n),"small secondary",n===1&&!view.planBasicsReady);
 }
 if(ready){
  const notes=add(pref,"div",undefined,"pc-practical");
  if(c?.area)add(notes,"p",(c.city||("ZIP "+c.zip))+" · within "+c.miles+" miles","muted");
  if(c?.childcareCost!=null)add(notes,"p","Childcare estimate: "+money(c.childcareCost),"muted");
  for(const note of p.notes??[])add(notes,"p",note,"muted");
 }
 if(agreed)renderConcierge(view,{...h,premium:true});
}
