// Existing Anthos mobile design: display provider data only in the current browser session.
const CUISINES={american:"American",barbecue:"Barbecue",mexican:"Mexican",italian:"Italian",pizza:"Pizza",chinese:"Chinese",japanese:"Japanese",thai:"Thai",indian:"Indian",seafood:"Seafood",steak:"Steakhouse",mediterranean:"Mediterranean",korean:"Korean",vietnamese:"Vietnamese",french:"French",cafe:"Café / casual",other:"Other / local"};
const DIETS=["None","Vegetarian","Vegan","Gluten-free","Food allergies","Halal","Kosher","Other"];
const MILES=[5,10,15,25,40,60];
const money=n=>"$"+Number(n??0).toFixed(2);
const nameFor=(k,p,live)=>p.id==="home"?(k==="restaurant"?"Dinner at home":"An evening together"):live?.[k]?.find(x=>x.id===p.id)?.name||"Saved "+(k==="restaurant"?"restaurant":"activity");
const time=t=>{if(!t)return "Not chosen";const [h,m]=t.split(":").map(Number);return (h%12||12)+":"+String(m).padStart(2,"0")+(h<12?" AM":" PM")};
let live=null,contextStamp="",pilotName="",home=false;const photos={};
function clearPhotos(){for(const key of Object.keys(photos)){URL.revokeObjectURL(photos[key]);delete photos[key]}}
export function acceptConciergeLive(view){
 const c=view.concierge?.context,stamp=JSON.stringify([c?.area,c?.date,c?.miles,c?.start,c?.end,c?.diet,c?.accessible,c?.childcareCost,view.concierge?.researched]);
 if(pilotName!==view.name||contextStamp!==stamp){clearPhotos();live=null;contextStamp=stamp;pilotName=view.name}
 if(view.conciergeLive)live={...live,...view.conciergeLive};
 if(live&&!view.concierge?.verified)delete live.itinerary;
 if(view.memoryPhoto){const {who,jpeg}=view.memoryPhoto;if(photos[who])URL.revokeObjectURL(photos[who]);photos[who]=URL.createObjectURL(new Blob([Uint8Array.from(atob(jpeg),c=>c.charCodeAt(0))],{type:"image/jpeg"}));}
 if(!view.concierge){live=null;clearPhotos()}
}
export function localFields(parent,existing,registeredZip,{add,button,textField,setAlert},save,{optional=false,onResearch,onChange}={}){
 const wrap=add(parent,"div",undefined,"local-fields"),v=existing??{miles:15,diet:["None"],accessible:false,start:"17:00",end:"21:00",childcareCost:0,zip:"",details:""};
 let selected=[...v.diet],access=!!v.accessible;
 const area=textField(wrap,"Where should we look?",v.city||v.zip||registeredZip||"",()=>{},"text",80);
 area.placeholder="ZIP code or city, state";
 const radiusLabel=add(wrap,"label","Distance","field-label"),radius=add(radiusLabel,"select");
 for(const n of MILES){const o=add(radius,"option","Within "+n+" miles");o.value=n}radius.value=String(v.miles);
 const row=add(wrap,"div",undefined,"two-fields"),start=textField(row,"Earliest start",v.start,()=>{},"time"),end=textField(row,"Latest return",v.end,()=>{},"time");
 const dietLabel=add(wrap,"label","Dietary requirements (optional)","field-label"),diet=add(dietLabel,"select");
 for(const d of DIETS){const o=add(diet,"option",d==="None"?"No restrictions":d);o.value=d}diet.value=selected[0]||"None";
 const extras=add(wrap,"div",undefined,"diet-extras");
 const extraChoices=()=>{
  extras.replaceChildren();if(selected.includes("None"))return;
  for(const d of selected.slice(1)){const b=add(extras,"button",d+" ×","date-chip");b.type="button";b.onclick=()=>{selected=selected.filter(x=>x!==d);extraChoices();changed()}}
  const more=add(extras,"select"),blank=add(more,"option","Add another requirement (optional)");blank.value="";
  for(const d of DIETS.filter(d=>d!=="None"&&!selected.includes(d))){const o=add(more,"option",d);o.value=d}more.value="";
  more.setAttribute("aria-label","Add another dietary requirement");more.onchange=()=>{if(more.value){selected.push(more.value);extraChoices();changed()}}
 };
 const child=textField(wrap,"Childcare cost, if any ($)",String(v.childcareCost),()=>{},"number");child.min="0";child.step=".01";
 const more=add(wrap,"details",undefined,"additional-needs");add(more,"summary","Accessibility or other needs (optional)");more.open=access||!!v.details;
 const l=add(more,"label",undefined,"choice"),a=add(l,"input");a.type="checkbox";a.checked=access;add(l,"span","Wheelchair-accessible entrance required","choice-text");
 const details=textField(more,"Anything else to consider?",v.details,()=>{},"textarea",300);
 const collect=()=>{const value=area.value.trim(),isZip=/^\d{5}$/.test(value);
  return {miles:Number(radius.value),diet:selected,accessible:access,start:start.value,end:end.value,childcareCost:child.value===""?0:Number(child.value),zip:isZip&&value!==registeredZip?value:"",...(value&&!isZip?{city:value}:{}),details:details.value,...(v.cuisines?{cuisines:v.cuisines}:{})}};
 const valid=x=>x.start&&x.end&&x.start<x.end&&Number.isFinite(x.childcareCost)&&x.childcareCost>=0&&(!x.city||/^[\p{L}][\p{L} .’'\-]{0,65},\s*[a-zA-Z]{2}$/u.test(x.city));
 const get=()=>{const x=collect();if(!valid(x)){setAlert("Enter a valid ZIP or city and state, time window and childcare estimate.");return null}return x};
 function changed(){const x=collect();onChange?.(x,valid(x))}
 diet.onchange=()=>{const next=diet.value;selected=next==="None"?["None"]:[next,...selected.slice(1).filter(d=>d!==next&&d!=="None")];extraChoices();changed()};
 a.onchange=()=>{access=a.checked;changed()};for(const f of [area,start,end,child,details])f.oninput=changed;radius.onchange=changed;extraChoices();
 if(optional&&onResearch)button(wrap,"Find local cuisines",()=>{const x=get();if(x)onResearch(x)},"secondary");
 else if(!optional)button(wrap,"Save my logistics",()=>{const x=get();if(x)save(x)},"secondary");
 return get;
}
// Week 1 ideas are based on individual constraints, not yet a verified shared itinerary.
// Provider results remain in memory; only tastes chosen by the person are saved.
export function renderDiscoveryCuisine(parent,result,chosen,{add,setAlert},onChoose){
 const options=result?.availableCuisines??chosen;
 if(!result&&!chosen.length)return;
 const card=add(parent,"section",undefined,"local-cuisine-preview");
 add(card,"h3",result?"What sounds good near "+result.areaLabel+"?":"Your saved cuisine interests");
 if(result&&!options.length){add(card,"p","No restaurants matched this search. Try a wider radius or review your budget.","muted");attribution(card,add);return}
 add(card,"p",result?"Tap any cuisines you would enjoy. Paraclete will check both of your limits together later.":"These preferences are saved. Search locally again whenever you want.","muted");
 const selected=new Set(chosen),grid=add(card,"div",undefined,"cuisine-grid");
 for(const key of options){if(!CUISINES[key])continue;const b=add(grid,"button",CUISINES[key],"cuisine-chip"+(selected.has(key)?" selected":""));b.type="button";b.setAttribute("aria-pressed",String(selected.has(key)));
  b.onclick=()=>{if(selected.has(key))selected.delete(key);else if(selected.size>=10){setAlert("Choose up to ten cuisines.");return}else selected.add(key);b.classList.toggle("selected",selected.has(key));b.setAttribute("aria-pressed",String(selected.has(key)));onChoose([...selected])}}
 if(result){
  const unavailable=chosen.filter(k=>!options.includes(k));
  if(unavailable.length){add(card,"p","Previously chosen, not in this local search:","muted");for(const key of unavailable){const b=add(card,"button",CUISINES[key]+" ×","date-chip");b.type="button";b.onclick=()=>{selected.delete(key);b.remove();onChoose([...selected])}}}
  add(card,"p","Examples: "+result.restaurant.slice(0,4).map(p=>p.name).join(" · "),"local-example muted");attribution(card,add)
 }
}
function externalLink(parent,label,url,add){
 if(!url)return;try{const u=new URL(url);if(u.protocol!=="https:")return;const a=add(parent,"a",label,"venue-link");a.href=u.href;a.target="_blank";a.rel="noopener noreferrer"}catch{}
}
function attribution(parent,add){const row=add(parent,"p","Google Maps","maps-attribution");row.setAttribute("aria-label","Place information from Google Maps")}
function venueCard(parent,p,k,ctx,helpers,select){
 const {add,button}=helpers,c=add(parent,"article",undefined,"venue-card");
 add(c,"h3",p.name);if(p.address)add(c,"p",p.address,"muted");
 const meta=[p.rating!==null?p.rating+" ★"+(p.reviews?" ("+p.reviews+")":""):null,p.miles+" mi from area center",p.open===true?"Published hours overlap date window":"Hours need verification"].filter(Boolean);
 add(c,"p",meta.join(" · "),"venue-meta");
 if(k==="restaurant")add(c,"p",p.cuisines.map(x=>CUISINES[x]).join(" · ")+" · "+money(p.cost)+" estimated for two, with tax and tip","venue-cost");
 else add(c,"p","Confirm ticket cost and availability with the venue.","muted");
 if(p.needsDietCheck)add(c,"p","Google cannot verify special dietary needs. Both spouses must confirm directly with the venue before approval.","notice-banner");
 const links=add(c,"div",undefined,"venue-links");externalLink(links,"Business listing",p.maps,add);externalLink(links,"Official website / reservations",p.website,add);
 for(const a of p.attributions??[])if(a.provider){if(a.uri)externalLink(links,a.provider,a.uri,add);else add(c,"small",a.provider)}
 if(select){if(k==="activity"){const cost=helpers.textField(c,"Total ticket / activity cost ($)","",()=>{},"number");cost.min=0;cost.step=".01";button(c,"Propose this activity",()=>{if(cost.value===""||!Number.isFinite(Number(cost.value))||Number(cost.value)<0){helpers.setAlert("Enter the estimated total activity cost (0 if free).");return}select(Number(cost.value))},"small")}else button(c,"Propose this restaurant",select,"small")}
}
export function renderConcierge(view,helpers){
 const {app,add,button,card,pill,sectionTitle,mutate,textField,setAlert,formatDate,first}=helpers;
 const a=view.concierge;if(!a)return;acceptConciergeLive(view);const c=a.context;
 const root=add(app,"section",undefined,"concierge"),act=(action,body={},label="Saved.")=>mutate(action,body,()=>{},label),panel=(cls="")=>add(root,"section",undefined,"card concierge-card "+cls);
 const head=add(root,"div",undefined,"concierge-heading");add(head,"p","Paraclete","kicker");add(head,"h2","Your date, thoughtfully planned");add(head,"p",a.finalized?"Your shared adventure is ready.":"Start with Discovery. Make the choices together.","muted");
 const rail=add(root,"div",undefined,"concierge-steps");for(const [label,done] of [["Discovery",true],["Research",a.researched||a.parts.restaurant?.id==="home"],["Choose",a.approved],["Adventure",!!a.finalized]])add(rail,"span",label,done?"complete":"");
 let x=panel("sand");add(x,"h3","Your shared limits");const metrics=add(x,"div",undefined,"concierge-metrics");for(const [label,val] of [["Total",money(c.budget)],["Time",c.hours+" hours"],["Date",c.date?formatDate(c.date):"Choose above"]]){const m=add(metrics,"div");add(m,"small",label);add(m,"strong",val)}
 add(x,"p",c.styles.join(" · "),"muted");if(c.area)add(x,"p",(live?.areaLabel||c.city||"ZIP "+c.zip)+" · within "+c.miles+" miles","muted");if(c.start)add(x,"p",time(c.start)+" – "+time(c.end)+" · childcare "+money(c.childcareCost),"muted");
 if(c.diet?.length)add(x,"p","Dietary needs: "+c.diet.join(", "));if(c.accessible)add(x,"p","Wheelchair-accessible entrance required");if(c.details?.length)c.details.forEach(d=>add(x,"p",d,"muted"));
 if(a.sharedTasks.length){add(x,"strong","Celebrate what you've accomplished");for(const t of a.sharedTasks)add(x,"p","✓ "+t)}
 if(!view.personalPlan){
 x=panel();add(x,"h3",a.settings?"Planning details":"A few missing logistics");
 if(a.settings){pill(x,a.partnerSettingsReady?"Both sets saved":"Waiting for "+first(view.partnerName),a.partnerSettingsReady?"":"neutral");const detail=add(x,"details");add(detail,"summary","Edit my logistics");localFields(detail,a.settings,c.registeredZip,helpers,settings=>act("concierge-settings",{settings},"Your logistics were saved. Recheck any plans."))}
 else localFields(x,null,c.registeredZip,helpers,settings=>act("concierge-settings",{settings},"Your logistics were saved."));
 }
 if(c.missing.some(Boolean)){add(root,"p","Both spouses need to save travel and practical details above before local research.","muted");return}
 if(!c.homeRequired&&!c.area)add(root,"p","Agree on the same ZIP code or city and state in your logistics to search locally.","muted");
 x=panel();add(x,"h3","What sounds good?");
 if(c.homeRequired||!a.googleReady)home=true;
 const choose=add(x,"div",undefined,"mode-choice");button(choose,"Explore nearby",()=>{home=false;helpers.rerender()},"small secondary",c.homeRequired||!c.area||!a.googleReady);button(choose,"At-home date",()=>{home=true;helpers.rerender()},"small"+(home?"":" secondary"));
 if(!a.googleReady)add(x,"p","Live local discovery is not configured yet. You can plan an at-home adventure or return when local research is available.","notice-banner");
 if(!c.date)add(x,"p","Agree on a date above before researching or building a plan.","muted");
 if(!home&&a.googleReady&&c.area&&c.date){
  button(x,a.researched?"Refresh saved local options":"Find suitable restaurants and activities",()=>act(a.researched?"concierge-options":"concierge-research",{},"Local options are ready."),"secondary");
  if(a.researched)button(x,"Search again for alternatives",()=>act("concierge-research",{},"New local options found."),"small secondary",a.callsRemaining<3);
  add(x,"p","Search results use your area, radius, meal budget, published hours and known accessibility or dietary filters.","muted");
 }
 const available=home?Object.keys(CUISINES):live?.availableCuisines??[];
 if(available.length){
  const selected=new Set(a.cuisines??[]);add(x,"h4","Choose your cuisines privately");
  add(x,"p","Your partner only sees your choices after both of you submit.","muted");
  const grid=add(x,"div",undefined,"cuisine-grid");
  for(const key of available){const b=add(grid,"button",CUISINES[key],"cuisine-chip"+(selected.has(key)?" selected":""));b.type="button";b.setAttribute("aria-pressed",String(selected.has(key)));b.onclick=()=>{if(selected.has(key))selected.delete(key);else if(selected.size<10)selected.add(key);else{setAlert("Choose at most ten cuisines.");return}b.classList.toggle("selected",selected.has(key));b.setAttribute("aria-pressed",String(selected.has(key)))}}
  button(x,a.cuisines?"Update my choices":"Save my cuisine choices",()=>act("concierge-cuisines",{values:[...selected]},"Cuisine preferences saved."));
 }else if(!home&&live?.restaurant&&!live.restaurant.length)add(x,"p","No restaurants met the available filters. Try an at-home dinner, a different date, or revise your limits together.","muted");
 if(a.cuisines){if(!live?.availableCuisines?.length&&!home)add(x,"p","Your saved cuisine interests: "+a.cuisines.map(k=>CUISINES[k]).join(", "),"muted");add(x,"p",a.partnerVoted?"Your partner has submitted too.":"Your choices are saved; waiting for "+first(view.partnerName)+".","muted")}
 if(a.matches!==null){add(x,"h4","Your matches");if(a.matches.length){const g=add(x,"div",undefined,"date-chips");for(const k of a.matches)pill(g,CUISINES[k])}else add(x,"p","No cuisine match yet. Both of you can revise your choices.","muted")}
 if(home&&a.matches?.length)button(x,"Build our at-home itinerary",()=>act("concierge-home",{},"At-home itinerary proposed."));
 if(!home&&live?.restaurant){
  const preferred=a.matches?.length?live.restaurant.filter(p=>p.cuisines.some(k=>a.matches.includes(k))):[];
  x=panel();add(x,"h3",a.matches?.length?"Restaurants you both like near "+(live.areaLabel||c.area):"Available cuisines near "+(live.areaLabel||c.area));
  if(!a.matches?.length)add(x,"p","Complete matching choices to propose a restaurant.","muted");
  else if(!preferred.length)add(x,"p","No live matches for your shared choices. Search again or revise the choices.");
  for(const p of preferred)venueCard(x,p,"restaurant",c,helpers,()=>act("concierge-select",{part:"restaurant",id:p.id,cuisine:p.cuisines.find(k=>a.matches.includes(k)),cost:p.cost},"Restaurant proposal saved."));
  attribution(x,add);
  if(live.activity?.length){x=panel();add(x,"h3","Things to do near "+(live.areaLabel||c.area));for(const p of live.activity)venueCard(x,p,"activity",c,helpers,cost=>act("concierge-select",{part:"activity",id:p.id,cost},"Activity proposal saved."));attribution(x,add)}
 }
 const parts=a.parts,keys=["restaurant","activity","logistics","romance"],labels={restaurant:"Dinner",activity:"Shared activity",logistics:"Time, travel & childcare",romance:"A moment just for you"};
 if(!Object.keys(parts).length)return;
 const title=add(root,"div",undefined,"concierge-heading");add(title,"h2","Our itinerary");add(title,"p","Approve each part or suggest a change. Only changed parts need approval again.","muted");
 if(parts.restaurant?.id&&parts.restaurant.id!=="home"&&a.googleReady)button(title,"Refresh saved venue details",()=>act("concierge-venues",{},"Saved venue details refreshed."),"small secondary");
 for(const k of keys){
  const p=parts[k];if(!p)continue;x=panel(k==="romance"?"sage":"");const row=add(x,"div",undefined,"component-heading");add(row,"h3",labels[k]);pill(row,p.own==="approved"&&p.partner==="approved"?"Both approved":p.own==="change"||p.partner==="change"?"Needs change":p.own==="approved"?"You approved":p.partner==="approved"?first(view.partnerName)+" approved":"Proposed",p.own==="approved"&&p.partner==="approved"?"":"neutral");
  if(k==="restaurant"||k==="activity"){
   add(x,"h4",nameFor(k,p,live));if(k==="restaurant")add(x,"p",CUISINES[p.cuisine]||"");if(p.id==="home"&&k==="activity")add(x,"p","Put on a favorite playlist, take a phone-free walk or play a conversation game together.");
   const v=live?.[k]?.find(z=>z.id===p.id);if(v){const row=add(x,"div",undefined,"venue-links");externalLink(row,"Website / reservations",v.website,add);externalLink(row,"Business listing",v.maps,add);attribution(x,add)}
   add(x,"p",p.needsCost?"Ticket or entry price needs confirmation.":money(p.cost)+" · estimated total for two");
   const cost=textField(x,"Update total estimate ($)",String(p.cost),()=>{},"number");cost.min=0;cost.step=".01";
   button(x,"Save revised estimate",()=>act("concierge-edit",{part:k,version:p.version,cost:cost.value===""?NaN:Number(cost.value)}),"small secondary");
  }else if(k==="logistics"){
   add(x,"p",formatDate(c.date)+" · "+time(p.start)+" · "+(p.mode==="local"?"Out locally":"At home"));
   const start=textField(x,"Start time",p.start,()=>{},"time"),transport=textField(x,"Transportation allowance ($)",String(p.transport),()=>{},"number");
   const travel=p.mode==="local"?textField(x,"Time set aside for travel (total minutes)",String(p.travelMinutes??30),()=>{},"number"):null;if(travel){travel.min=0;travel.max=240;travel.step=5;add(x,"p","Your planning allowance, not a calculated driving time.","muted")}
   const l=add(x,"label",undefined,"choice"),check=add(l,"input");check.type="checkbox";check.checked=p.childcareConfirmed;add(l,"span","Childcare and return time confirmed","choice-text");
   const notes=textField(x,"Logistics / reservation notes",p.notes,()=>{},"textarea",300);
   button(x,"Save logistics",()=>act("concierge-edit",{part:k,version:p.version,start:start.value,transport:transport.value===""?NaN:Number(transport.value),travelMinutes:travel?travel.value===""?null:Number(travel.value):0,childcareConfirmed:check.checked,notes:notes.value}),"small secondary");
  }else{
   add(x,"p",p.note);add(x,"p","Conversation: "+p.conversation);
   const d=add(x,"details");add(d,"summary","Suggest a different moment");const note=textField(d,"Romantic moment or surprise",p.note,()=>{},"textarea",300),conversation=textField(d,"Conversation starter",p.conversation,()=>{},"textarea",350);button(d,"Save idea",()=>act("concierge-edit",{part:k,version:p.version,note:note.value,conversation:conversation.value}),"small secondary");
  }
  if(p.feedback?.some(Boolean))for(const t of p.feedback.filter(Boolean))add(x,"p","Requested change: "+t,"notice-banner");
  const controls=add(x,"div",undefined,"part-actions");button(controls,p.own==="approved"?"Undo my approval":"Approve",()=>{const vote=p.own==="approved"?null:"approved";const needed=k==="restaurant"&&p.id!=="home"&&c.diet?.some(d=>d!=="Vegetarian")&&vote==="approved";if(needed&&!confirm("Have you confirmed the restaurant can meet all shared dietary requirements directly with the venue?"))return;act("concierge-vote",{part:k,version:p.version,vote,dietConfirmed:needed})},"small"+(p.own==="approved"?" secondary":""));
  const changes=add(x,"details");add(changes,"summary","Request a change");const feedback=textField(changes,"What would you like to change?","",()=>{},"textarea",300);button(changes,"Send change request",()=>act("concierge-vote",{part:k,version:p.version,vote:"change",feedback:feedback.value}),"small secondary");
 }
 x=panel("sand");add(x,"h3","Estimated total");
 const [dinner,activity,logistics]=keys.map(k=>parts[k]);const total=(dinner?.cost??0)+(activity?.cost??0)+(logistics?.transport??0)+c.childcareCost;
 for(const [label,val] of [["Meal incl. estimated tax/tip",dinner?.cost],["Activity",activity?.cost],["Travel",logistics?.transport],["Childcare",c.childcareCost],["Total",total]]){const row=add(x,"div",undefined,"cost-row");add(row,"span",label);add(row,"strong",val===undefined?"Pending":money(val))}
 add(x,"p",total>c.budget?"Over budget by "+money(total-c.budget):money(c.budget-total)+" remaining","muted");
 if(a.verified){pill(x,"Verified "+new Date(a.verified.at).toLocaleDateString());if(!live?.itinerary)add(x,"p","Confirm venue hours, availability and actual travel time before leaving.","muted")}
 const it=live?.itinerary??a.verified?.schedule;if(it&&a.verified){const timeline=add(x,"div",undefined,"itinerary-timeline");for(const [t,txt] of [[logistics?.start,"Leave / begin"],[it.mealStart,"Dinner"],[it.activityStart,"Shared activity"],[it.end,"Return / finish"]]){const row=add(timeline,"div");add(row,"strong",time(t));add(row,"span",txt)}
 if(logistics?.mode==="local")add(x,"p",(logistics.travelMinutes??30)+" minutes reserved for travel in your schedule (not a driving-time estimate).","muted")}
 button(x,"Verify schedule & budget",()=>act("concierge-verify",{},"Schedule and budget verified. Review the time blocks and approve logistics together."),"secondary",!keys.every(k=>parts[k])||total>c.budget);
 add(x,"h4","Backup plan");add(x,"p","If weather, hours or reservations change, use a meal at home with a shared activity and your conversation prompt. Confirm cost and childcare together before leaving.");
 add(x,"p","No reservation has been made. Confirm operating hours, menu prices, ticket availability, accessibility and childcare directly.","muted");
 button(x,a.finalized?"Adventure finalized":"Finalize our adventure",()=>act("concierge-finalize",{},"Your adventure is finalized."),"",!a.approved||!a.verified||view.stage!==3||!!a.finalized);
 if(view.stage!==3)add(x,"p","Finalize after both of you complete the Deep Dives.","muted");
 if(a.finalized){x=panel("sage");add(x,"h3","Keep a memory");add(x,"p","After the adventure, save what made it meaningful to you. Your spouse can read your reflection.");const r=textField(x,"My reflection",a.memory?.reflection??"",()=>{},"textarea",1000);button(x,"Save reflection",()=>act("concierge-memory",{reflection:r.value}));if(a.partnerMemory?.reflection)add(x,"p",first(view.partnerName)+": "+a.partnerMemory.reflection);
  for(const [who,entry,caption] of [["own",a.memory,"My photo"],["partner",a.partnerMemory,first(view.partnerName)+"’s photo"]]){
   if(photos[who]){const im=add(x,"img",undefined,"memory-photo");im.src=photos[who];im.alt=caption}
   else if(entry?.hasPhoto)button(x,"View "+caption.toLowerCase(),()=>act("concierge-photo-read",{who},"Photo opened."),"secondary");
  }
  if(!a.memory?.hasPhoto){const l=add(x,"label","Add one photo from your adventure","field-label"),input=add(l,"input");input.type="file";input.accept="image/*";button(x,"Save photo privately",async()=>{if(!input.files?.[0]){setAlert("Choose a photograph.");return}try{const jpeg=await compressPhoto(input.files[0]);act("concierge-photo-upload",{jpeg},"Photo saved privately.")}catch{setAlert("That image could not be prepared. Try a smaller photograph.")}},"secondary");add(x,"p","Photos are resized on your device, stored privately and visible only to your verified spouse and you.","muted")}
 }
}

async function compressPhoto(file){
 if(file.size>15*1024*1024)throw Error("Image too large");
 const url=URL.createObjectURL(file),image=new Image();try{await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src=url});
 const canvas=document.createElement("canvas"),ratio=Math.min(1,960/Math.max(image.naturalWidth,image.naturalHeight));canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio));const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
 for(const q of [.82,.68,.50,.34]){const value=canvas.toDataURL("image/jpeg",q).split(",")[1];if(value.length<=290000)return value}throw Error("Photo too large");
 }finally{URL.revokeObjectURL(url)}
}
