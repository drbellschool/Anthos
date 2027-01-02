import {normalizeTrip,sameTrip,tripNights,tripPayload,tripOptions,tripLabel,tripDetail,renderTripFields} from "../discovery-pilot/trip-dates.mjs?v=3";
// Couple-facing adventure presentation. Submissions remain scoped to the verified couple.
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
const journeyLabels=["Preferences","Agreement","Explore","Plan","Confirm","Memories"];
const journeyKeys=["preferences","setup","explore","plan","confirm","memory"];
const selection={viewer:null,frontier:null,current:null};
export function journeyProgress(view,now=new Date()){
 const p=view.planning,a=view.concierge,own=normalizeTrip(view.planChoices?.own),partner=normalizeTrip(view.planChoices?.partner);
 const setup=!!p&&p.intakeReady!==false&&p.budgetConfirmed!==false&&!!own&&sameTrip(own,partner)&&(!!a?.finalized||!a?.sharedPreferences?.some(x=>x.budgetBasis!=="whole-adventure"));
 const parts=a?.parts??{},draft=setup&&!!(a?.getaway?.draft||parts.restaurant||parts.activity||parts.logistics),finalized=setup&&!!a?.finalized;
 const confirmed=finalized&&!!a?.confirmations?.length&&a.confirmations.every(x=>x.done);
 const returnDate=own?.returnDate??own?.date;
 const today=now.toISOString().slice(0,10);
 const memories=confirmed&&!!returnDate&&returnDate<=today;
 const frontier=!setup?0:memories?4:finalized?3:draft?2:1;
 return {frontier,complete:[setup,draft&&(!!a?.getaway?.draft||!!parts.restaurant&&!!parts.activity),finalized,confirmed,memories&&!!a?.memory&&!!a?.partnerMemory],returnDate};
}
function journeyRail(parent,view,h){
 const {add,button}=h,p=journeyProgress(view);
 const prefsDone=!!view.planning&&view.planning.intakeReady!==false;
 const frontier=prefsDone?p.frontier+1:0,complete=[prefsDone,...p.complete];
 const viewer=view.name+"|"+view.partnerName;
 if(selection.viewer!==viewer||selection.frontier!==frontier){
  selection.viewer=viewer;selection.frontier=frontier;selection.current=frontier;
 }
 if(selection.current==null||selection.current>frontier)selection.current=frontier;
 const active=selection.current,container=add(parent,"section",undefined,"pc-journey");
 const top=add(container,"div",undefined,"pc-journey-status");
 add(top,"span","Our adventure","pc-eyebrow");
 add(top,"strong",journeyLabels[active]+" · "+(active+1)+" of "+journeyLabels.length);
 const rail=add(container,"nav",undefined,"pc-journey-rail");rail.setAttribute("aria-label","Adventure planning progress");
 const jumpTo=target=>{if(target<=frontier){selection.current=target;h.rerender?.(true)}};
 const jump=target=>jumpTo(target+1);
 journeyLabels.forEach((label,i)=>{
  const b=button(rail,undefined,()=>jumpTo(i),"pc-journey-step"+(complete[i]?" done":"")+(i===active?" active":""),i>frontier);
  // A visible dot shows actual saved progress, not a merely visited screen.
  add(b,"span",complete[i]?"✓":String(i+1),"pc-journey-dot");
  add(b,"span",label,"pc-journey-label");
  b.setAttribute("aria-label",label+(i>frontier?" (locked)":complete[i]?" (complete)":""));
  if(i===active)b.setAttribute("aria-current","step");
 });
 const meter=add(container,"div",undefined,"pc-journey-meter");meter.setAttribute("role","progressbar");meter.setAttribute("aria-valuemin","0");meter.setAttribute("aria-valuemax",String(journeyLabels.length));meter.setAttribute("aria-valuenow",String(complete.filter(Boolean).length));meter.setAttribute("aria-label","Completed planning stages");
 const fill=add(meter,"span");if(fill.style)fill.style.width=(complete.filter(Boolean).length/journeyLabels.length*100)+"%";
 return {key:journeyKeys[active],p,jump,jumpTo};
}
function compactTrip(parent,view,h,stage){
 const {add,button,first,formatDate}=h,p=view.planning,t=normalizeTrip(view.planChoices?.own),c=view.concierge?.context;
 const card=add(parent,"section",undefined,"pc-compact-trip");
 const image=add(card,"img",undefined,"pc-compact-photo");image.src="/paraclete-pilot/hero.webp";image.alt="";
 const copy=add(card,"div",undefined,"pc-compact-copy");
 add(copy,"p",first(view.name)+" & "+first(view.partnerName),"pc-couple");
 add(copy,"h1",tripNights(t)?"Our getaway":"Our date");
 add(copy,"p",tripLabel(t,formatDate)+" · "+money(p.budget)+" all-in","pc-compact-meta");
 if(c?.homeRequired)add(copy,"small","At home","pc-compact-area");else if(c?.area)add(copy,"small",(c.city||("ZIP "+c.zip))+(c.miles?" · "+c.miles+" mi radius":""),"pc-compact-area");
 button(card,"Dates & budget",()=>stage.jump(0),"small ghost pc-compact-edit");
}
export function premiumPlans(view,h){
 const {app,add,button,first,formatDate,mutate,textField,setAlert,openIntake,renderConcierge}=h;
 const p=view.planning,own=normalizeTrip(view.planChoices?.own),partner=normalizeTrip(view.planChoices?.partner);
 const ready=!!p&&p.intakeReady!==false,agreed=ready&&!!own&&sameTrip(own,partner);
 const sharedOptions=tripOptions(p?.dates??[],p?.tripOptions??[]);
 const suggested=ready?(partner||own||sharedOptions[0]):null,dt=dateParts(suggested?.departureDate),c=view.concierge?.context,nights=tripNights(suggested);
 const name=first(view.name),other=first(view.partnerName);
 const stage=journeyRail(app,view,h);
 if(stage.key==="preferences"){
  const hero=add(app,"section",undefined,"pc-hero pc-preference-hero");const image=add(hero,"img",undefined,"pc-hero-photo");image.src="/paraclete-pilot/hero.webp";image.alt="";const copy=add(hero,"div",undefined,"pc-hero-copy");add(copy,"div",name+" & "+other,"pc-couple");add(copy,"h1","Make a little time for us.");
  const section=add(app,"section",undefined,"pc-invitation");add(section,"h2",view.own?.consent?"Your preferences are saved.":"What would you love?");
  const pair=add(section,"div",undefined,"pc-date-status");
  for(const [person,done] of [[name,view.own?.consent],[other,view.partnerSubmitted]]){const status=add(pair,"div",undefined,"pc-person-status");add(status,"span",person);add(status,"strong",done?"✓ Submitted":"In progress")}
  if(view.own?.consent&&!view.partnerSubmitted)add(section,"p","Waiting for "+other+" to finish. You can still review your own preferences.","muted");
  button(section,view.personalPlanDraft?"Resume my preferences":view.own?.consent?"Review my preferences":"Let's begin",()=>openIntake(0),"pc-primary");
  if(ready)button(section,"Continue to agreement",()=>stage.jumpTo(1),"secondary");
  if(view.submittedPreferences?.length){const compare=add(app,"details",undefined,"pc-preferences");add(compare,"summary","Compare submitted preferences");renderCouplePreferences(view,{...h,app:compare})}
  return;
 }
 if(stage.key!=="setup"){
  compactTrip(app,view,h,stage);
  if(view.concierge)renderConcierge(view,{...h,premium:true,journeyStage:stage.key,jumpJourney:stage.jump});
  else add(app,"p","Your planning details are loading.","muted");
  return;
 }
 const hero=add(app,"section",undefined,"pc-hero pc-agreement-hero");
 const image=add(hero,"img",undefined,"pc-hero-photo");image.src="/paraclete-pilot/hero.webp";image.alt="";image.fetchPriority="high";
 const copy=add(hero,"div",undefined,"pc-hero-copy");
 add(copy,"div",name+" & "+other,"pc-couple");
 add(copy,"h1",nights?"A little getaway together.":dt?"Let's make "+dt.weekday+" ours.":"Make a little time for us.");
 add(copy,"p","A date made for the two of you.");
 if(!ready){
  const invitation=add(app,"section",undefined,"pc-invitation");
  add(invitation,"p","A little about you","pc-eyebrow");
  add(invitation,"h2",view.own?.consent?"You're one step closer.":"Let's dream up your date.");
  add(invitation,"p",view.own?.consent?"Your preferences are saved. Once "+other+" finishes, your date can take shape.":"Tell us what feels right for you. Your adventure will come together around both of your preferences.");
  if(!view.own?.consent)button(invitation,view.planBasicsReady?"Choose my adventure interests":"Set my date preferences",()=>openIntake(view.planBasicsReady?1:0),"pc-primary");
  else add(invitation,"p","Waiting for "+other+" to finish.","pc-inline-status");
 }else{
  const invitation=add(app,"section",undefined,"pc-invitation");
  add(invitation,"p",agreed?(nights?"Your getaway dates are set":"Your date is set"):partner&&!sameTrip(own,partner)?other+"’s invitation":own?"Your invitation":"Time for the two of you","pc-eyebrow");
  if(dt){
   if(nights){
    add(invitation,"h2",tripLabel(suggested,formatDate));
    add(invitation,"p",nights+" night"+(nights===1?"":"s")+" together · "+(agreed?"You've both chosen the same dates.":partner&&!sameTrip(own,partner)?other+" proposed this getaway.":own?"Waiting for "+other+" to confirm.":"A getaway that works for both of you."));
    const trip=add(invitation,"div",undefined,"pc-trip-overview");
    for(const [label,date] of [["Leave home",suggested.departureDate],["Main adventure / date night",suggested.date],["Return home",suggested.returnDate]]){const row=add(trip,"div",undefined,"pc-trip-row");add(row,"span",label);add(row,"strong",formatDate(date))}
   }else{
    const row=add(invitation,"div",undefined,"pc-date-display"),tile=add(row,"div",undefined,"pc-date-tile");
    add(tile,"span",dt.month.toUpperCase());add(tile,"strong",dt.day);add(tile,"span",dt.year);
    const words=add(row,"div",undefined,"pc-date-copy");
    add(words,"h2",agreed?dt.weekday+" is yours.":dt.weekday+", "+dt.month+" "+dt.day.replace(/^0/,""));
    add(words,"p",agreed?"You've both chosen this day.":partner&&!sameTrip(own,partner)?other+" would love this day.":own?"Waiting for "+other+" to say yes.":"A day that works for both of you.");
    if(c?.overnightRequested)add(invitation,"p","This is a single calendar day. If you're staying overnight, choose when you leave and return below.","notice-banner");
   }
  }else{
   add(invitation,"h2","When can we escape?");
   add(invitation,"p","Pick a day or a getaway range to invite "+other+".");
  }
  const select=trip=>mutate("plan-date",tripPayload(trip),()=>{},"Adventure dates saved.");
  if(!agreed&&suggested&&!sameTrip(own,suggested))button(invitation,partner?"That works for me":nights?"Let's choose this getaway":"Let's choose this day",()=>select(suggested),"pc-primary");
  const pair=add(invitation,"div",undefined,"pc-date-status");
  for(const [person,value] of [[name,own],[other,partner]]){
   const item=add(pair,"div",undefined,"pc-person-status");add(item,"span",person);add(item,"strong",value?(sameTrip(value,suggested)?"✓ ":"")+tripLabel(value,formatDate):"Not chosen");
   if(value&&tripNights(value))add(item,"small",tripDetail(value,formatDate),"pc-trip-subtitle");
  }
  const alternate=add(invitation,"details",undefined,"pc-alternate");add(alternate,"summary",agreed?"Change our dates":suggested?"Suggest different dates":"Choose our dates");if(!suggested)alternate.open=true;
  const otherOptions=view.concierge?.sharedPreferences?.flatMap(person=>tripOptions(person.dates??[],person.tripOptions??[]))??[];
  const opts=tripOptions([], [...sharedOptions,...otherOptions,...(partner?[partner]:[]),...(own?[own]:[])]);
  if(opts.length){
   add(alternate,"p","Potential dates and getaway ranges","muted");const chips=add(alternate,"div",undefined,"date-chips pc-trip-options");
   for(const t of opts){
    const text=tripLabel(t,formatDate)+(tripNights(t)?" · main date "+formatDate(t.date):"")+(sameTrip(own,t)?" ✓":"");
    const b=button(chips,text,()=>select(t),"pc-date-choice",sameTrip(own,t));b.setAttribute("aria-pressed",String(sameTrip(own,t)));
   }
  }
  const row=add(alternate,"div",undefined,"pc-propose");
  renderTripFields(row,{add,textField,button,setAlert},own??null,select);
  if(own)button(alternate,"Clear my choice",()=>select(null),"small ghost");
  add(alternate,"p","Both of you must choose the same departure, main date and return date before the plan is confirmed.","muted");
  const summary=add(app,"section",undefined,"pc-summary");
  const values=[[view.concierge?.sharedPreferences?.some(x=>x.budgetBasis!=="whole-adventure")?"Budget to review":"Whole-trip budget",money(p.budget)],["Search limit",c?.miles?"Within "+c.miles+" miles":p.hours+" hours"],[nights?"Main-day window":"Day window",c?.start&&c?.end?time(c.start)+" – "+time(c.end):p.hours+" hours"]];
  if(!c?.miles)values.splice(1,1);
  for(const [label,value] of values){const item=add(summary,"div");add(item,"span",label);add(item,"strong",value)}
 }
 if(stage.p.complete[0])button(app,"Continue to adventure discovery",()=>stage.jump(1),"pc-primary");
 if(ready&&view.concierge?.sharedPreferences?.length===2){
  const prefs=view.concierge.sharedPreferences,compare=add(app,"details",undefined,"pc-preferences pc-compare");
  add(compare,"summary","Compare our preferences");
  renderCouplePreferences(view,{...h,app:compare});
  const needsBudget=prefs.some(x=>x.budgetBasis!=="whole-adventure");
  if(needsBudget&&!view.concierge.finalized){
   const notice=add(app,"section",undefined,"pc-budget-check");
   add(notice,"h2","Let's make sure we're budgeting for the same thing.");
   add(notice,"p","Confirm the total for the entire adventure, including lodging if you stay overnight, meals, activities, transportation and childcare.");
   for(const person of prefs){
    const row=add(notice,"div",undefined,"pc-budget-status");add(row,"strong",first(person.name));add(row,"span",person.budgetBasis==="whole-adventure"?"✓ Confirmed":money(person.budget)+" · Needs review");
   }
   if(view.personalPlan?.budgetBasis!=="whole-adventure")button(notice,"Review my total budget",()=>openIntake(0),"pc-primary");
   else add(notice,"p","Waiting for "+other+" to confirm their total.","muted");
   button(notice,"Edit my preferences",()=>openIntake(0),"secondary");
  }
 }
 const pref=add(app,"details",undefined,"pc-preferences");
 add(pref,"summary","Your planning preferences");if(!ready&&!view.own?.consent)pref.open=true;
 const x=view.personalPlan;
 for(const [label,done,n] of [["Time, budget & dates",view.planBasicsReady,0],["Adventure interests & travel",!!x?.adventure,1]]){
  const r=add(pref,"div",undefined,"planning-step"),copy=add(r,"div");add(copy,"strong",label);add(copy,"p",done?"Saved":"Not started","muted");button(r,done?"Edit":"Open",()=>openIntake(n),"small secondary",n===1&&!view.planBasicsReady);
 }
 if(ready){
  const notes=add(pref,"div",undefined,"pc-practical");
  if(c?.homeRequired)add(notes,"p","At home","muted");else if(c?.area)add(notes,"p",(c.city||("ZIP "+c.zip))+" · within "+c.miles+" miles","muted");
  if(c?.childcareCost!=null)add(notes,"p","Childcare estimate: "+money(c.childcareCost),"muted");
  for(const note of p.notes??[])add(notes,"p",note,"muted");
 }

}


const cuisineName=s=>s==="cafe"?"Café / casual":s.charAt(0).toUpperCase()+s.slice(1);
export function renderCouplePreferences(view,h){
 const {app,add,button,first,formatDate,openIntake}=h;
 const c=view.concierge?.context,preferences=view.concierge?.sharedPreferences??view.submittedPreferences;
 if(!preferences?.length)return;
 const compare=add(app,"section",undefined,"pc-shared-preferences");
 add(compare,"h2","Our answers");
 if(h.showTripSummary&&view.planChoices&&(normalizeTrip(view.planChoices.own)||normalizeTrip(view.planChoices.partner))){
  const agreed=normalizeTrip(view.planChoices.own)&&sameTrip(view.planChoices.own,view.planChoices.partner);
  const dates=add(compare,"div",undefined,"pc-trip-overview");
  add(dates,"h3",agreed?"Our agreed dates":"Our proposed dates");
  if(agreed){const t=normalizeTrip(view.planChoices.own);for(const [label,date] of [["Leave home",t.departureDate],["Main adventure",t.date],["Return home",t.returnDate]]){const row=add(dates,"div",undefined,"pc-trip-row");add(row,"span",label);add(row,"strong",formatDate(date))}}
  else for(const [name,choice] of [[view.name,view.planChoices.own],[view.partnerName,view.planChoices.partner]]){const row=add(dates,"div",undefined,"pc-trip-row");add(row,"span",first(name));const t=normalizeTrip(choice);add(row,"strong",tripLabel(t,formatDate)+(tripNights(t)?" · "+tripDetail(t,formatDate):""))}
 }
 const amounts=add(compare,"div",undefined,"pc-budget-pair");
 for(const person of preferences){
  const item=add(amounts,"div");
  add(item,"span",first(person.name));
  add(item,"strong",person.budget==null?"Not set":money(person.budget));
  add(item,"small",person.budgetBasis==="whole-adventure"?"All-in budget":"Budget needs review");
 }
 if(preferences.length===1){const other=add(amounts,"div");add(other,"span",first(preferences[0].name===view.name?view.partnerName:view.name));add(other,"strong","—");add(other,"small","Not submitted yet")}
 if(preferences.length===2&&prefsDiffer(preferences))add(compare,"p","Different budgets are normal. Paraclete plans within the lower confirmed all-in amount, not the sum of your budgets.","muted");
 for(const person of preferences){
  const item=add(compare,"article",undefined,"pc-answer-card"),adventure=person.adventure,local=person.local;
  const head=add(item,"div",undefined,"pc-answer-heading");add(head,"h3",first(person.name));add(head,"span",person.duration==null?"":person.duration+" hours");
  if(adventure?.scope)add(item,"p",adventure.scope,"pc-answer-scope");
  if(adventure?.moods?.length){add(item,"h4","The mood");const tags=add(item,"div",undefined,"pc-tags");for(const tag of adventure.moods)add(tags,"span",tag)}
  if(adventure?.interests?.length){add(item,"h4","What sounds fun");const tags=add(item,"div",undefined,"pc-tags");for(const tag of adventure.interests)add(tags,"span",tag)}
  if(person.cuisines?.length){add(item,"h4","Food preferences");add(item,"p",person.cuisines.map(cuisineName).join(" · "))}
  const options=tripOptions(person.dates??[],person.tripOptions??[]);if(options.length){add(item,"h4","Potential dates & trips");for(const t of options)add(item,"p",tripLabel(t,formatDate)+(tripNights(t)?" · "+tripDetail(t,formatDate):""))}
  if(local){add(item,"h4","Travel & childcare");add(item,"p",[local.destinationMode==="home"?"Stay home":local.area,local.destinationMode==="home"?null:local.miles+" mile radius",time(local.start)+" – "+time(local.end),person.childcare,money(local.childcareCost)+" childcare"].filter(Boolean).join(" · "),"muted")}
  for(const note of [person.notes,adventure?.notes,local?.details].filter(Boolean))add(item,"p","“"+note+"”","pc-answer-note");
 }
 if(c?.matchingMoods?.length||c?.matchingInterests?.length){
  const shared=add(compare,"div",undefined,"pc-common-ground");add(shared,"h3","What you have in common");
  const tags=add(shared,"div",undefined,"pc-tags");for(const tag of [...(c.matchingMoods??[]),...(c.matchingInterests??[])])add(tags,"span",tag);
 }
 if(c?.overnightRequested)add(compare,"p","Overnight trips require lodging and a next-day return. Day-trip suggestions do not include these.","notice-banner");
 button(compare,view.planBasicsReady?"Edit my time & total budget":"Set my time & total budget",()=>openIntake(0),"small secondary");
 if(view.planBasicsReady)button(compare,view.own?.consent?"Edit my interests & travel":"Complete my adventure preferences",()=>openIntake(1),"small secondary");
}
function prefsDiffer(p){return p[0].budget!==p[1].budget}

