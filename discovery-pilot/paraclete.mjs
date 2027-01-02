import {ideaKinds,ideaLabels,suggestedPlanDetail} from "./getaway-flow.mjs?v=3";
// Existing Anthos mobile design: display provider data only in the current browser session.
const CUISINES={american:"American",barbecue:"Barbecue",mexican:"Mexican",italian:"Italian",pizza:"Pizza",chinese:"Chinese",japanese:"Japanese",thai:"Thai",indian:"Indian",seafood:"Seafood",steak:"Steakhouse",mediterranean:"Mediterranean",korean:"Korean",vietnamese:"Vietnamese",french:"French",cafe:"Café / casual",other:"Other / local"};
const MILES=[5,10,15,25,40,50,60,75,100,150,200,250,350];
export const SCOPES=["A few hours","An evening out","An entire day","An overnight escape","A weekend getaway","Open to anything"];
export const MOODS=["Romantic","Playful","Adventurous","Elegant","Relaxing","Spontaneous","Something new","Nostalgic","Intimate","Celebratory"];
export const INTERESTS=["Live performances","Food experiences","Outdoor adventures","Arts & culture","Relaxation & wellness","Hidden gems","Games & entertainment","Learning something new","Unique accommodations","Anything surprising"];
const money=n=>"$"+Number(n??0).toFixed(2);
const providerList=(p,live)=>p.provider==="ticketmaster"?live?.events:p.provider==="viator"?live?.experiences:live?.activity;
const selectedVenue=(k,p,live)=>k==="restaurant"?live?.restaurant?.find(x=>x.id===p.id):providerList(p,live)?.find(x=>x.id===p.id)??live?.activity?.find(x=>x.id===p.id&&(!p.provider||p.provider==="google"||x.provider===p.provider));
const nameFor=(k,p,live)=>p.id==="home"?(k==="restaurant"?"Dinner at home":"An evening together"):selectedVenue(k,p,live)?.name||"Saved "+(k==="restaurant"?"restaurant":"activity");
const time=t=>{if(!t)return "Not chosen";const [h,m]=t.split(":").map(Number);return (h%12||12)+":"+String(m).padStart(2,"0")+(h<12?" AM":" PM")};
let live=null,contextStamp="",pilotName="",home=false;const photos={},getawayOpen=new Set(["lodging"]);
let categoryIndex=0,curatedIndex=0,partIndex=null,wholeIndex=null,manualIndex=0,confirmIndex=null;const wholeSub={},wholePages={};const categoryPages={};
function clearPhotos(){for(const key of Object.keys(photos)){URL.revokeObjectURL(photos[key]);delete photos[key]}}
export function acceptConciergeLive(view){
 const c=view.concierge?.context,stamp=JSON.stringify([c?.area,c?.date,c?.trip,c?.miles,c?.start,c?.end,c?.childcareCost,c?.budget,c?.hours,c?.interests,c?.moods,c?.dayPlanAgreed,c?.homeRequired,view.concierge?.researched]);
 if(pilotName!==view.name||contextStamp!==stamp){clearPhotos();live=null;getawayOpen.clear();getawayOpen.add("lodging");categoryIndex=0;curatedIndex=0;partIndex=null;wholeIndex=null;manualIndex=0;confirmIndex=null;for(const k of Object.keys(wholeSub))delete wholeSub[k];for(const k of Object.keys(wholePages))delete wholePages[k];for(const k of Object.keys(categoryPages))delete categoryPages[k];contextStamp=stamp;pilotName=view.name;home=!!c?.homeRequired}
 if(view.conciergeLive){if(view.conciergeLive.researchUnavailable)live={...live,researchUnavailable:true};else live=view.conciergeLive.discoveryOnly||live?.discoveryOnly?{...view.conciergeLive}:{...live,...view.conciergeLive,researchUnavailable:false}}
 if(live&&!view.concierge?.verified)delete live.itinerary;
 if(view.memoryPhoto){const {who,jpeg}=view.memoryPhoto;if(photos[who])URL.revokeObjectURL(photos[who]);photos[who]=URL.createObjectURL(new Blob([Uint8Array.from(atob(jpeg),c=>c.charCodeAt(0))],{type:"image/jpeg"}));}
 if(!view.concierge){live=null;clearPhotos()}
}
export function localFields(parent,existing,registeredZip,{add,button,textField,setAlert},save,{optional=false,onChange,showPractical=false,mainDay=false}={}){
 const wrap=add(parent,"div",undefined,"local-fields"),v=existing??{miles:25,start:"17:00",end:"21:00",childcareCost:0,zip:"",details:""};
 const radiusLabel=add(wrap,"label","How far are you willing to travel?","field-label"),radius=add(radiusLabel,"select");
 for(const n of MILES){const o=add(radius,"option","Within "+n+" miles");o.value=n}radius.value=String(v.miles);
 add(wrap,"p","Maximum distance from your city or ZIP, not driving mileage.","muted");
 const more=add(wrap,"details",undefined,"additional-needs");add(more,"summary","Location, time window & childcare estimate");if(mainDay)add(more,"p","These times are for the main activity day, not overnight departure or return travel.","muted");more.open=showPractical||!existing||!(v.city||v.zip||registeredZip);
 const area=textField(more,"Search from",v.city||v.zip||registeredZip||"",()=>{},"text",80);area.placeholder="ZIP code or city, state";
 const row=add(more,"div",undefined,"two-fields"),start=textField(row,mainDay?"Earliest main-day start":"Earliest start",v.start,()=>{},"time"),end=textField(row,mainDay?"Latest main-day finish":"Latest return",v.end,()=>{},"time");
 const child=textField(more,"Childcare cost, if any ($)",String(v.childcareCost),()=>{},"number");child.min="0";child.step=".01";
 const collect=()=>{const value=area.value.trim(),isZip=/^\d{5}$/.test(value);return {miles:Number(radius.value),start:start.value,end:end.value,childcareCost:child.value===""?0:Number(child.value),zip:isZip&&(v.destinationMode||value!==registeredZip)?value:"",...(value&&!isZip?{city:value}:{}),...(v.destinationMode?{destinationMode:value&&!isZip?"city":v.destinationMode==="home"?"home":"nearby"}:{}),details:v.details??"",...(v.cuisines?{cuisines:v.cuisines}:{})}};
 const valid=x=>MILES.includes(x.miles)&&x.start&&x.end&&x.start<x.end&&Number.isFinite(x.childcareCost)&&x.childcareCost>=0&&(!x.city||/^[\p{L}][\p{L} .’'\-]{0,65},\s*[a-zA-Z]{2}$/u.test(x.city));
 const get=()=>{const x=collect();if(!valid(x)){setAlert("Enter a valid ZIP or city and state, time window and childcare estimate.");return null}return x};
 function changed(){const x=collect();onChange?.(x,valid(x))}for(const f of [area,start,end,child])f.oninput=changed;radius.onchange=changed;
 if(!optional)button(wrap,"Save my travel details",()=>{const x=get();if(x)save(x)},"secondary");return get;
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
 const links=add(c,"div",undefined,"venue-links");externalLink(links,"Business listing",p.maps,add);externalLink(links,"Official website / reservations",p.website,add);
 for(const a of p.attributions??[])if(a.provider){if(a.uri)externalLink(links,a.provider,a.uri,add);else add(c,"small",a.provider)}
 if(select){if(k==="activity"){const cost=helpers.textField(c,"Total ticket / activity cost ($)","",()=>{},"number");cost.min=0;cost.step=".01";button(c,"Propose this activity",()=>{if(cost.value===""||!Number.isFinite(Number(cost.value))||Number(cost.value)<0){helpers.setAlert("Enter the estimated total activity cost (0 if free).");return}select(Number(cost.value))},"small")}else button(c,"Propose this restaurant",select,"small")}
 return c;
}
function cuisineDiscovery(parent,a,helpers,act){
 if(!live?.availableCuisines?.length||Object.keys(a.parts).length)return;
 const {add,button,setAlert}=helpers;
 const section=add(parent,"section",undefined,"pc-cuisine-discovery");
 let chosen=[...(a.cuisines??[])];
 renderDiscoveryCuisine(section,live,chosen,{add,setAlert},values=>{chosen=values});
 button(section,"Save my cuisine choices",()=>{if(!chosen.length){setAlert("Choose at least one cuisine you would enjoy.");return}act("concierge-cuisines",{values:chosen},"Your cuisine preferences are saved.")},"secondary");
 if(a.cuisines&&a.partnerVoted)add(section,"p",a.matches?.length?"Both of you chose "+a.matches.map(k=>CUISINES[k]||k).join(", ")+".":"No shared cuisine yet; Paraclete can still suggest alternatives.","muted");
 else if(a.cuisines)add(section,"p","Your choices are saved. Waiting for the other spouse.","muted");
}
// Rails navigate, never imply availability or a saved approval just because a card was viewed.
function choiceRail(parent,items,index,helpers,onChoose,label){
 const {add,button}=helpers,rail=add(parent,"nav",undefined,"pc-choice-rail");
 rail.setAttribute("aria-label",label);
 items.forEach((item,i)=>{
  const b=button(rail,item.label,()=>onChoose(i),"pc-choice-step"+(index===i?" active":"")+(item.done?" done":""),!!item.disabled);
  b.setAttribute("aria-label",item.label);
  if(item.detail!=null)add(b,"small",item.detail,"pc-choice-detail");
  if(index===i)b.setAttribute("aria-current","step");
 });
 return rail;
}
function pager(parent,index,count,helpers,onChoose,label="idea"){
 const {add,button}=helpers;
 if(count<2)return;
 let startX=0,startY=0;
 parent.addEventListener?.("touchstart",e=>{startX=e.changedTouches[0].clientX;startY=e.changedTouches[0].clientY},{passive:true});
 parent.addEventListener?.("touchend",e=>{const dx=e.changedTouches[0].clientX-startX,dy=e.changedTouches[0].clientY-startY;if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.6){const next=index+(dx<0?1:-1);if(next>=0&&next<count)onChoose(next)}},{passive:true});
 const bar=add(parent,"div",undefined,"pc-pager");
 const back=button(bar,"‹",()=>onChoose(index-1),"small secondary",index===0);back.setAttribute("aria-label","Previous "+label);
 add(bar,"span",(index+1)+" of "+count,"pc-pager-count");
 const next=button(bar,"›",()=>onChoose(index+1),"small secondary",index>=count-1);next.setAttribute("aria-label","Next "+label);
}
// A couple can use any idea, including their own bookings or an entirely manual adventure.
function manualIdea(parent,a,kind,h,act){
 const {add,button,textField,setAlert}=h,g=a.getaway;
 const box=add(parent,"details",undefined,"pc-preferences pc-manual-idea");add(box,"summary","＋ Enter my own "+ideaLabels[kind].toLowerCase());
 const name=textField(box,"Name or idea","",()=>{},"text",150);
 const cost=textField(box,"Estimated total for the whole trip ($, optional)","",()=>{},"number");cost.min=0;cost.step=".01";
 button(box,"Save manual idea",()=>{if(!name.value.trim()){setAlert("Enter your own idea first.");return}act("concierge-getaway-manual",{kind,name:name.value,cost:cost.value===""?null:Number(cost.value)},"Your idea is saved.")},"small");
 for(const [who,list] of [["You",g?.manual?.own??[]],["Your spouse",g?.manual?.partner??[]]])for(const x of list.filter(x=>x.kind===kind)){
  const item=add(parent,"div",undefined,"venue-card");add(item,"strong",x.name);add(item,"p",who+" · Manual idea"+(x.cost===null?"":" · "+money(x.cost)),"muted");
  if(who==="You")button(item,"Remove my manual idea",()=>act("concierge-getaway-remove",{id:x.id},"Idea removed."),"small secondary");
 }
}
function finishExploring(parent,a,h,act){
 const {add,button,first}=h,g=a.getaway;
 const box=add(parent,"section",undefined,"card concierge-card");
 add(box,"h3","Ready to plan?");
 add(box,"p",g?.ready?.own?(g.ready.partner?"Both ready.":"Your choices are saved. Waiting for your spouse to finish exploring."):"Let’s build something wonderful with what you already know. Live ideas are optional.","muted");
 button(box,g?.ready?.own?"Keep exploring":"Ready to plan",()=>act("concierge-getaway-ready",{ready:!g?.ready?.own},"Exploration status saved."),"pc-primary");
}
function manualExplore(parent,a,h,act,{finish=true}={}){
 const {add,button}=h,box=add(parent,"section",undefined,"card concierge-card");
 add(box,"h3","Bring your own ideas");
 choiceRail(box,ideaKinds.map(k=>({label:ideaLabels[k],done:!!a.getaway?.manual?.own?.some(x=>x.kind===k)})),manualIndex,h,i=>{manualIndex=i;h.rerender?.()},"Manual entry categories");
 manualIdea(box,a,ideaKinds[manualIndex],h,act);if(finish)finishExploring(parent,a,h,act);
}
function candidateRecord(kind,id){
 const list={lodging:live?.lodging,restaurant:live?.restaurant,activity:live?.activity,event:live?.events,experience:live?.experiences}[kind];
 return list?.find(x=>x.id===id)??(kind==="activity"?[...(live?.events??[]),...(live?.experiences??[])].find(x=>x.id===id):null);
}
function candidateName(kind,id){return candidateRecord(kind,id)?.name}
const requiredPlanKind=(kind,c)=>kind==="restaurant"||kind==="travel"||kind==="lodging"&&c.trip.departureDate!==c.trip.returnDate;

function recommendationAmount(kind,x,g){
 const allowance=g.allowances?.[kind]??0;
 const known=kind==="restaurant"?x?.cost:kind==="event"?x?.minimum:kind==="experience"?x?.fromPrice!=null?x.fromPrice*2:null:null;
 return Number.isFinite(known)?Math.max(allowance,Math.ceil(known*100)/100):allowance;
}
function wholeAdventurePlan(root,view,h,act){
 const {add,button,textField,formatDate}=h,a=view.concierge,c=a.context,g=a.getaway;
 const groups=[["Stay",["lodging"]],["Dine",["restaurant"]],["Do",["activity","event","experience"]],["Timing",["travel","other","moment"]],["Total",[]]];
 if(wholeIndex==null){const ix=groups.findIndex(([,ks])=>ks.some(k=>!g.draft[k]?.saved));wholeIndex=ix<0?4:ix}
 add(root,"h2","Our whole adventure");
 const timeline=add(root,"div",undefined,"pc-discovery-meta");
 add(timeline,"span",formatDate(c.trip.departureDate)+" · Leave");add(timeline,"span",formatDate(c.trip.date)+" · Main date");add(timeline,"span",formatDate(c.trip.returnDate)+" · Return");
 choiceRail(root,groups.map(([label,ks],i)=>({label,done:i===4?g.approved.own&&g.approved.partner:ks.every(k=>g.draft[k]?.saved)})),wholeIndex,h,i=>{wholeIndex=i;h.rerender?.()},"Whole adventure review");
 if(wholeIndex<4){
  const [,ks]=groups[wholeIndex],section=add(root,"section",undefined,"pc-plan-section");
  const firstPending=ks.findIndex(k=>!g.draft[k]?.saved);
  const activeSub=Math.min(wholeSub[wholeIndex]??Math.max(0,firstPending),ks.length-1);
  if(ks.length>1)choiceRail(section,ks.map(k=>({label:ideaLabels[k],done:g.draft[k].saved})),activeSub,h,i=>{wholeSub[wholeIndex]=i;h.rerender?.()},"Plan category");
  const kind=ks[activeSub],p=g.draft[kind],providerKind=ideaKinds.includes(kind),options=g.candidates[kind]??[],required=requiredPlanKind(kind,c),canResearch=providerKind&&a.googleReady&&c.area&&c.date&&!c.homeRequired&&!c.missing?.some(Boolean);
  const visible=options.filter(x=>x.manual||candidateRecord(kind,x.id)),simpleSuggestion=suggestedPlanDetail(kind,c);
  const initialPage=Math.max(0,visible.findIndex(x=>p.id===x.id||x.manual&&p.detail===x.name));
  const page=Math.min(wholePages[kind]??initialPage,Math.max(0,visible.length-1));
  const chosen=visible[page];
  const advance=()=>{const remaining=ks.findIndex(k=>k!==kind&&!g.draft[k].saved);if(remaining>=0)wholeSub[wholeIndex]=remaining;else wholeIndex=Math.min(wholeIndex+1,4);};
  const choose=(choice,id,cost)=>act("concierge-getaway-choose",{kind,version:g.version,choice,...(id?{id}:{}),...(cost===undefined?{}:{cost})},"Added to your shared plan.",advance);
  const heading=add(section,"div",undefined,"pc-plan-heading");
  add(heading,"h3",{lodging:"Where to stay",restaurant:"Where to dine",activity:"What to do together",event:"A special event",experience:"A bookable experience",travel:"Getting there and back",other:"Anything else?",moment:"A romantic touch"}[kind]);
  if(p.saved)add(heading,"span","✓ Saved","pc-plan-status");
  if(p.saved&&(p.detail||p.id)){const saved=add(section,"div",undefined,"pc-plan-current");add(saved,"strong",p.detail||candidateName(kind,p.id)||"Your selected recommendation");add(saved,"span",money(p.cost)+(p.costBasis==="allowance"?" allowance":""),"muted")}
  if(chosen){
   const x=chosen.manual?null:candidateRecord(kind,chosen.id),amount=chosen.manual?(chosen.cost??g.allowances?.[kind]??0):recommendationAmount(kind,x,g);
   const card=add(section,"article",undefined,"pc-plan-recommendation");
   if(x?.photo){const im=add(card,"img",undefined,"pc-plan-photo");im.src=x.photo;im.alt="";im.loading="lazy";im.referrerPolicy="no-referrer"}
   const copy=add(card,"div",undefined,"pc-plan-recommendation-copy");
   add(copy,"p",chosen.manual?"Your saved idea":chosen.likedBy===2?"♥ Both of you liked this":chosen.likedBy===1?"♥ A saved favorite":"Paraclete's recommendation","pc-eyebrow");
   add(copy,"h3",chosen.manual?chosen.name:x.name);
   if(x){const desc=[x.city||x.address,x.miles!=null?x.miles+" mi from your area":null,x.rating?x.rating+" ★":null].filter(Boolean).join(" · ");if(desc)add(copy,"p",desc,"muted");
    const links=add(copy,"div",undefined,"venue-links");externalLink(links,"View details",x.website||x.maps,add);
    if(kind==="restaurant"&&Number.isFinite(x.cost))add(copy,"small",money(x.cost)+" estimated for one meal for two. Allow for other meals.","muted");
    if(kind==="event"&&Number.isFinite(x.minimum))add(copy,"small","Tickets from "+money(x.minimum)+" for two; verify fees.","muted");
    if(kind==="experience"&&Number.isFinite(x.fromPrice))add(copy,"small","From "+money(x.fromPrice)+" per person; verify dates and fees.","muted");
   }
   const budget=add(copy,"div",undefined,"pc-plan-allowance");add(budget,"span",chosen.manual&&chosen.cost!=null?"Your estimate":"Suggested whole-trip allowance");add(budget,"strong",money(amount));
   if(!(chosen.manual&&chosen.cost!=null))add(copy,"small","Planning allowance, not a confirmed price.","muted");
   button(copy,"Choose this "+({lodging:"stay",restaurant:"restaurant",activity:"activity",event:"event",experience:"tour"}[kind]??ideaLabels[kind].toLowerCase()),()=>choose(chosen.manual?"manual":"provider",chosen.id,amount),"pc-primary");
   pager(copy,page,visible.length,h,i=>{wholePages[kind]=i;h.rerender?.()},"recommendation");
   if(!chosen.manual){if(["lodging","restaurant","activity"].includes(kind))attribution(copy,add);else if(kind==="event")add(copy,"small","Ticketmaster","muted");else if(kind==="experience")add(copy,"small","Viator · Anthos may earn a commission on qualifying bookings.","muted")}
  }else if(providerKind&&canResearch){
   const card=add(section,"article",undefined,"pc-plan-recommendation");add(card,"h3",options.length?"Bring back your recommendations":"Let Paraclete find ideas");add(card,"p","Find options for your dates, preferences and search area.","muted");button(card,"Find local ideas",()=>act("concierge-plan-options",{},"Options updated."),"small secondary",a.callsRemaining<4);if(live?.researchUnavailable)add(card,"p","No new suggestions right now. You can still plan your own.","muted");
   if(a.callsRemaining<4)add(card,"p","Your research limit has been reached.","muted");
  }else if(providerKind&&!canResearch&&!simpleSuggestion){
   add(section,"p",c.homeRequired?"You're planning time at home.":"No live recommendations are available for this category.","muted");
  }
  if(simpleSuggestion){
   const suggestion=add(section,"article",undefined,"pc-plan-recommendation");
   add(suggestion,"p","Paraclete's suggestion","pc-eyebrow");add(suggestion,"h3",simpleSuggestion);
   if(kind==="travel")add(suggestion,"p",formatDate(c.trip.departureDate)+" → "+formatDate(c.trip.returnDate),"muted");

   const budget=add(suggestion,"div",undefined,"pc-plan-allowance");add(budget,"span","Whole-trip allowance");add(budget,"strong",money(g.allowances?.[kind]??0));
   button(suggestion,"Use this suggestion",()=>choose("suggested"),"pc-primary");
  }
  // Prefer one tap on a recommended/previously saved option. No manual input is visible until requested.
  if(!required)button(section,kind==="lodging"?"No lodging needed":"Skip this category",()=>choose("skip"),"small secondary pc-plan-skip");
  if(p.saved)button(section,"Keep saved choice & continue",()=>{advance();h.rerender?.(true)},"small secondary");
  if(providerKind&&visible.length&&canResearch)button(section,"Find more recommendations",()=>act("concierge-plan-options",{},"Recommendations are ready."),"small ghost pc-more-ideas",a.callsRemaining<4);
  const custom=add(section,"details",undefined,"pc-preferences pc-plan-manual");add(custom,"summary","＋ Enter my own "+ideaLabels[kind].toLowerCase());
  const name=textField(custom,"Name or idea",p.id?"":p.detail??"",()=>{},"text",150),cost=textField(custom,"Total for the whole trip ($)",p.id?"":p.cost===null?"":String(p.cost),()=>{},"number"),notes=textField(custom,"Timing or reservation notes (optional)",p.id?"":p.notes??"",()=>{},"textarea",500);cost.min=0;cost.step=".01";
  button(custom,"Save my own choice",()=>{if(cost.value===""||required&&kind!=="travel"&&!name.value.trim()){h.setAlert("Enter a name and the whole-trip amount.");return}act("concierge-getaway-edit",{kind,version:g.version,id:null,detail:name.value,cost:Number(cost.value),notes:notes.value},"Shared plan updated.",advance)},"small");
  if(p.saved&&(p.id||p.detail||kind==="travel")){
   const adjustment=add(section,"details",undefined,"pc-preferences pc-plan-manual");add(adjustment,"summary","Adjust saved budget or timing");
   const amount=textField(adjustment,"Whole-trip amount ($)",String(p.cost),()=>{},"number");amount.min=0;amount.step=".01";
   const note=textField(adjustment,"Timing or reservation notes",p.notes??"",()=>{},"textarea",500);
   button(adjustment,"Save adjustment",()=>{if(amount.value===""){h.setAlert("Enter a total amount.");return}act("concierge-getaway-edit",{kind,version:g.version,id:p.id,detail:p.detail,cost:Number(amount.value),notes:note.value},"Shared plan updated.")},"small");
  }
 }else{
  const box=add(root,"section",undefined,"card concierge-card");add(box,"h3","Your all-in budget plan");
  for(const [kind,p] of Object.entries(g.draft)){if(p.saved&&p.cost===0&&!p.detail&&!p.id&&!requiredPlanKind(kind,c))continue;const row=add(box,"div",undefined,"cost-row");add(row,"span",ideaLabels[kind]+(p.detail?" · "+p.detail:p.id&&candidateName(kind,p.id)?" · "+candidateName(kind,p.id):""));add(row,"strong",p.saved?money(p.cost):"Review")}
  const child=add(box,"div",undefined,"cost-row");add(child,"span","Childcare");add(child,"strong",money(c.childcareCost));
  const row=add(box,"div",undefined,"cost-row");add(row,"strong","Total");add(row,"strong",money(g.total));
  const meter=add(box,"div",undefined,"pc-budget-meter"+(g.total>c.budget?" over":""));const fill=add(meter,"span");if(fill.style)fill.style.width=Math.min(100,g.total/c.budget*100)+"%";meter.setAttribute("aria-label","Estimated budget used");
  add(box,"p",g.total>c.budget?"Over budget by "+money(g.total-c.budget):money(c.budget-g.total)+" remaining","muted");
  add(box,"p","Suggested amounts are budget allowances, not booking prices. Confirm final costs and actual availability before making arrangements.","muted");
  const all=Object.values(g.draft).every(p=>p.saved),within=g.total<=c.budget;
  if(!all)add(box,"p","Review all remaining sections before approving.","notice-banner");
  button(box,g.approved.own?"Waiting for your spouse":"Approve our plan",()=>act("concierge-getaway-approve",{version:g.version},"Approval saved."),"pc-primary",!all||!within||g.approved.own);
  if(g.approved.partner)add(box,"p","✓ Your spouse approved this version.","pc-favorite-match");
 }
 const nav=add(root,"div",undefined,"pc-stage-controls");button(nav,"‹ Previous detail",()=>{wholeIndex--;h.rerender?.()},"small secondary",wholeIndex===0);button(nav,"Next detail ›",()=>{wholeIndex++;h.rerender?.()},"small",wholeIndex===4);
}
// A changed preference must never silently hide the route back to local research.
function destinationRecovery(parent,view,helpers,act){
 const {add,button,openIntake}=helpers,a=view.concierge,c=a.context,settings=a.settings;
 if(!c.homeRequired&&c.area)return;
 const ownHome=settings?.destinationMode==="home",childcareHome=c.childcare?.includes("Prefer at-home");
 const partnerHome=a.sharedPreferences?.some(p=>p.name!==view.name&&p.local?.destinationMode==="home");
 if(c.homeRequired)add(parent,"p",ownHome?"You chose Stay home, so local suggestions are paused.":"Your shared preferences include time at home, so local suggestions are paused.","muted");
 else add(parent,"p","To find local ideas, agree on one destination. You can still make your own plan.","muted");
 const zip=Object.hasOwn(view,"homeZip")?view.homeZip:c.registeredZip;
 const ideasSaved=!!(a.getaway?.manual?.own?.length||a.getaway?.manual?.partner?.length||a.discoveryLikes?.own?.length||a.discoveryLikes?.partner?.length||Object.keys(a.parts??{}).length);
 if(ownHome&&!childcareHome&&!partnerHome&&!ideasSaved&&/^\d{5}$/.test(zip||"")){
  button(parent,"Explore near home instead",()=>{const next={...settings,destinationMode:"nearby",zip};delete next.city;act("concierge-settings",{settings:next},"Nearby exploration is available again.")},"small secondary");
 }
 if(openIntake)button(parent,childcareHome?"Review my childcare & destination":"Change my destination",()=>openIntake(childcareHome?2:4),"small ghost");
}
function renderGetawayDiscovery(parent,view,helpers,act){
 const {add,button,formatDate}=helpers,a=view.concierge,c=a.context;
 const box=add(parent,"section",undefined,live?.discoveryOnly?"pc-discovery-start pc-search-compact":"pc-discovery-start");
 const canSearch=a.googleReady&&c.area&&c.date&&!c.homeRequired&&!c.missing.some(Boolean);
 if(!live?.discoveryOnly){
  add(box,"h2",c.homeRequired?"Make home feel like a getaway":c.area?"A getaway near "+c.area:"A getaway of your own");
  add(box,"p",suggestedPlanDetail("moment",c),"muted");
 }
 if(canSearch)button(box,live?.discoveryOnly?"Refresh local ideas":"Find a few local ideas",()=>act("concierge-discover",{},"Options updated."),"small secondary",a.callsRemaining<4);
 if(!canSearch)destinationRecovery(box,view,helpers,act);
 if(live?.researchUnavailable)add(box,"p","No new suggestions right now. You can still make this your own.","muted");
 const saved=a.discoveryLikes??{own:[],partner:[]};
 if(!live?.discoveryOnly){if(saved.own.length||saved.partner.length)add(box,"p",saved.own.length+" favorites by you · "+saved.partner.length+" by your spouse","pc-favorite-match");add(box,"small","Lodging rates and availability still need confirmation.","muted");}
 if(!live?.discoveryOnly){finishExploring(parent,a,helpers,act);const manual=add(parent,"details",undefined,"pc-preferences");add(manual,"summary","＋ Add your own ideas");manual.open=!!a.getaway?.manual?.own?.length;manualExplore(manual,a,helpers,act,{finish:false});return;}
 const results=add(parent,"section",undefined,"pc-discovery-results");
 add(results,"h2","Discover "+(live.areaLabel||c.area));
 const liked=a.discoveryLikes??{own:[],partner:[]};
 add(results,"p",liked.own.length+" saved by you · "+liked.partner.length+" by your spouse","pc-discovery-meta");
 const favorite=(v,item,kind)=>{
  const mine=liked.own.some(x=>x.kind===kind&&x.id===item.id), theirs=liked.partner.some(x=>x.kind===kind&&x.id===item.id);
  if(theirs)add(v,"p",mine?"♥ You both like this":"♥ Your spouse likes this","pc-favorite-match");
  const b=button(v,mine?"♥ Saved to my ideas":"♡ I like this",()=>act("concierge-discovery-like",{kind,id:item.id,liked:!mine},mine?"Idea removed.":"Idea saved for both of you."),"small secondary");
  b.setAttribute("aria-pressed",String(mine));
 };
 const groups=[
  ["Places to stay",live.lodging??[],"lodging","Confirm exact nights, room rate, taxes and availability directly."],
  ["Dining",live.restaurant??[],"restaurant","Meal estimates for two; lodging, travel and other meals are not included."],
  ["Things to do",live.activity??[],"activity","Check opening hours, ticket costs and availability for your main day."],
  ["Live events",live.events??[],"event","Published events on your main date; ticket inventory and fees are unverified."],
  ["Bookable experiences",live.experiences??[],"experience","Check the provider for the exact date, price and time."],
 ];
 const focus=!!helpers.premium;
 if(focus){
  categoryIndex=Math.max(0,Math.min(categoryIndex,groups.length-1));
  const navLabels=["Stay","Dine","Do","Events","Tours"];
  choiceRail(results,groups.map((g,i)=>({label:navLabels[i],detail:g[1].length,done:liked.own.some(x=>x.kind===g[2])})),categoryIndex,helpers,i=>{categoryIndex=i;helpers.rerender?.()},"Browse getaway categories");
 }
 for(const [groupIndex,[label,items,kind,description]] of groups.entries()){
  if(focus&&groupIndex!==categoryIndex)continue;
  const detail=add(results,focus?"section":"details",undefined,"pc-discovery-category"+(focus?" pc-discovery-focused":""));
  if(!focus){detail.open=getawayOpen.has(kind);detail.ontoggle=()=>{if(detail.open)getawayOpen.add(kind);else getawayOpen.delete(kind)}};
  const summary=add(detail,focus?"div":"summary",undefined,"pc-category-title");add(summary,"strong",label);add(summary,"span",String(items.length)+" found");
  add(detail,"p",description,"muted");
  if(!items.length){add(detail,"p","No leads returned from this search.","muted");manualIdea(detail,a,kind,helpers,act);continue}
  const page=Math.max(0,Math.min(categoryPages[kind]??0,items.length-1));
  for(const item of (focus?[items[page]]:items)){
   if(kind==="restaurant"||kind==="activity"){favorite(venueCard(detail,item,kind,c,helpers),item,kind);continue}
   const v=add(detail,"article",undefined,"venue-card");
   add(v,"h4",item.name);add(v,"p",[item.city||item.address,item.miles!=null?item.miles+" mi from search center":null].filter(Boolean).join(" · "),"muted");
   if(kind==="lodging")add(v,"p","Nightly rate & availability: check provider","venue-cost");
   if(kind==="event")add(v,"p",time(item.time)+(item.minimum==null?" · price pending":" · from "+money(item.minimum)+" for two"),"venue-cost");
   const links=add(v,"div",undefined,"venue-links");externalLink(links,"Official website / details",item.website,add);externalLink(links,"Business listing",item.maps,add);
   if(kind==="experience"){if(item.fromPrice!=null)add(v,"p","From "+money(item.fromPrice)+" per person; verify fees and dates.","venue-cost");add(v,"small","Viator · Anthos may earn a commission on qualifying bookings.","muted");}
   favorite(v,item,kind);
  }
  if(["lodging","restaurant","activity"].includes(kind))attribution(detail,add);
  if(kind==="event")add(detail,"small","Event information from Ticketmaster.","muted");
  if(focus)pager(detail,page,items.length,helpers,i=>{categoryPages[kind]=i;helpers.rerender?.()},kind==="lodging"?"stay":"idea");
  manualIdea(detail,a,kind,helpers,act);
 }
 if(!focus||groups[categoryIndex][2]==="restaurant")cuisineDiscovery(results,a,helpers,act);
 if(focus){
  const controls=add(results,"div",undefined,"pc-stage-controls");
  button(controls,"‹ Previous category",()=>{categoryIndex--;helpers.rerender?.()},"small secondary",categoryIndex===0);
  button(controls,categoryIndex===groups.length-1?"Finish exploring":"Next category ›",()=>{if(categoryIndex===groups.length-1){if(!a.getaway?.ready?.own)act("concierge-getaway-ready",{ready:true},"Exploration status saved.");return;}categoryIndex++;helpers.rerender?.()},"small",categoryIndex===groups.length-1&&!!a.getaway?.ready?.own);
 }
 finishExploring(parent,a,helpers,act);
}
export function renderConcierge(view,helpers){
 const {app,add,button,card,pill,sectionTitle,mutate,textField,setAlert,formatDate,first}=helpers;
 const a=view.concierge;if(!a)return;acceptConciergeLive(view);const c=a.context;
 const root=add(app,"section",undefined,"concierge");let panelParent=root;const stage=helpers.journeyStage,explore=stage?stage==="explore":!a.getaway?.draft,plan=stage?stage==="plan":!a.finalized,confirm=!stage||stage==="confirm",memory=!stage||stage==="memory";
 const act=(action,body={},label="Saved.",after)=>mutate(action,body,()=>{after?.();if(stage&&["concierge-home","concierge-select","concierge-curated","concierge-proposal"].includes(action)){partIndex=null;helpers.jumpJourney?.(2)}},label);
 const panel=(cls="")=>add(panelParent,"section",undefined,"card concierge-card "+cls);
 if(!stage){
  const head=add(root,"div",undefined,"concierge-heading");if(!helpers.premium)add(head,"p","Paraclete","kicker");add(head,"h2",helpers.premium?(a.finalized?(a.finalized.dayOnly?"Your main-day plan is ready.":"Your adventure, ready to enjoy."):"Make it unforgettable."):"Your date, thoughtfully planned");add(head,"p",a.finalized?(a.finalized.dayOnly?"This covers your main adventure day only, not lodging or your whole getaway.":"Your shared adventure is ready."):"Discover something you’ll both love, then confirm the details together.","muted");
  const rail=add(root,"div",undefined,"concierge-steps");for(const [label,done] of [["Dates",!!c.date],["Discover",!!live?.discoveryOnly||a.researched||Object.keys(a.parts).length>0],["Choose",!!a.finalized],["Confirm",!!a.finalized&&a.confirmations?.every(x=>x.done)]])add(rail,"span",label,done?"complete":"");
 }
 let x;
 if(a.getaway?.draft&&plan){if(a.finalized){add(root,"h2","Your plan is approved");for(const [kind,p] of Object.entries(a.getaway.draft)){const row=add(root,"div",undefined,"cost-row");add(row,"span",ideaLabels[kind]+(p.detail?" · "+p.detail:p.id&&candidateName(kind,p.id)?" · "+candidateName(kind,p.id):""));add(row,"strong",money(p.cost));if(p.notes)add(root,"p",p.notes,"muted")}add(root,"strong","Whole trip "+money(a.getaway.total));button(root,"Reopen plan to make changes",()=>act("concierge-getaway-reopen",{version:a.getaway.version},"Plan reopened for both spouses.",()=>{wholeIndex=null}),"secondary");}else wholeAdventurePlan(root,view,helpers,act);if(stage)return;}
 if(explore){
 x=stage?add(root,"div",undefined,"pc-context-slim"):panel(helpers.premium?"pc-context":"sand");if(!helpers.premium){add(x,"h3","Your shared limits");const metrics=add(x,"div",undefined,"concierge-metrics");for(const [label,val] of [["Total",money(c.budget)],["Time",c.hours+" hours"],["Date",c.date?formatDate(c.date):"Choose above"]]){const m=add(metrics,"div");add(m,"small",label);add(m,"strong",val)}
 add(x,"p",c.styles.join(" · "),"muted");if(c.area)add(x,"p",(live?.areaLabel||c.city||"ZIP "+c.zip)+" · within "+c.miles+" miles","muted");if(c.start)add(x,"p",time(c.start)+" – "+time(c.end)+" · childcare "+money(c.childcareCost),"muted");}
 if(c.deadline){const late=c.deadline<new Date().toISOString().slice(0,10);add(x,"p",a.finalized?"Planned for "+formatDate(c.date):late?"Your date is less than two weeks away. Finalize as soon as possible.":"Choose your adventure by "+formatDate(c.deadline)+" for a two-week booking window.",late&&!a.finalized?"notice-banner":"muted");}
 if(c.adventureReady){add(x,"p",[...(c.matchingMoods??[]),...(c.matchingInterests??[])].join(" · ")||"Explore both sets of interests.","muted");}
 if(!a.adventureReady&&!Object.keys(a.parts).length){add(x,"p",a.ownAdventure?"Waiting for "+first(view.partnerName)+" to finish Adventure Discovery.":"Complete your Adventure Discovery above to unlock shared research.","muted");return;}
 if(a.getaway?.draft){add(root,"p","Your exploration is complete. Your ideas are in the shared plan.","muted");button(root,"Open our plan",()=>helpers.jumpJourney?.(2),"pc-primary");return;}
 if(c.overnightRequested&&!a.finalized){
  if(!c.dayPlanAgreed)renderGetawayDiscovery(root,view,helpers,act);
  x=stage?add(root,"details",undefined,"pc-preferences pc-overnight-note"):panel("sand");
  add(x,stage?"summary":"h3",c.dayPlanAgreed?"Main-day adventure only":"Your overnight getaway");
  add(x,"p","Your getaway dates stay saved. Review lodging rates and the full trip in your shared plan.");
  if(!c.dayPlanAgreed)add(x,"p",a.dayPlanConsent?.own?"Waiting for "+first(view.partnerName)+" to agree to main-day-only planning.":"Optional: if you both want to plan just the main date now, you can do that separately. Lodging and return travel remain unplanned.","muted");
  const optional=add(x,"details");add(optional,"summary","Main-day-only planning (optional)");
  button(optional,a.dayPlanConsent?.own?"Withdraw my day-trip approval":"Explore day-trip alternatives instead",()=>act("concierge-day-alternative",{agree:!a.dayPlanConsent?.own},"Day-trip preference saved."),"secondary");
  if(!c.dayPlanAgreed)return;
 }
 if(a.sharedTasks.length){add(x,"strong","Celebrate what you've accomplished");for(const t of a.sharedTasks)add(x,"p","✓ "+t)}
 if(!view.personalPlan){
 x=panel();add(x,"h3",a.settings?"Planning details":"A few missing logistics");
 if(a.settings){pill(x,a.partnerSettingsReady?"Both sets saved":"Waiting for "+first(view.partnerName),a.partnerSettingsReady?"":"neutral");const detail=add(x,"details");add(detail,"summary","Edit my logistics");localFields(detail,a.settings,c.registeredZip,helpers,settings=>act("concierge-settings",{settings},"Your logistics were saved. Recheck any plans."))}
 else localFields(x,null,c.registeredZip,helpers,settings=>act("concierge-settings",{settings},"Your logistics were saved."));
 }
 if(c.missing.some(Boolean)){add(root,"p","Both spouses need to save travel and practical details above before local research.","muted");return}
 x=stage&&live?.curated?.length?add(root,"details",undefined,"pc-preferences pc-search-compact"):panel(helpers.premium?"pc-discovery-start":"");if(stage&&live?.curated?.length)add(x,"summary","Search options");else add(x,"h2","What sounds good?");
 if(c.homeRequired)home=true;
 const choose=add(x,"div",undefined,"mode-choice");button(choose,"Explore nearby",()=>{home=false;helpers.rerender()},"small"+(home||!helpers.premium?" secondary":""),c.homeRequired||!c.area||!a.googleReady);button(choose,"At-home date",()=>{home=true;helpers.rerender()},"small"+(home?"":" secondary"));
 destinationRecovery(x,view,helpers,act);
 if(live?.researchUnavailable)add(x,"p","No new suggestions right now. You can still make this your own.","muted");
 if(!c.date)add(x,"p","Agree on a date above before researching or building a plan.","muted");
 if(!home&&a.googleReady&&c.area&&c.date){
  button(x,a.researched?"Refresh saved local options":"Find adventure ideas",()=>act(a.researched?"concierge-options":"concierge-research",{},"Options updated."),"small secondary");
  if(a.researched)button(x,"Search again for alternatives",()=>act("concierge-research",{},"New local options found."),"small secondary",a.callsRemaining<4);
  add(x,"p","Ideas are matched to your location, time and all-in budget. Prices and travel times are estimates until verified.","muted");
 }
 if(home&&c.date&&(!stage||Object.keys(a.parts).length))button(x,"Build our at-home itinerary",()=>act("concierge-home",{},"At-home itinerary proposed."),"secondary");
 if(stage&&c.date&&(!c.overnightRequested||c.dayPlanAgreed)&&!Object.keys(a.parts).length){add(x,"p",suggestedPlanDetail("moment",c),"muted");finishExploring(root,a,helpers,act);const manual=add(root,"details",undefined,"pc-preferences");add(manual,"summary","＋ Add your own ideas");manual.open=!!a.getaway?.manual?.own?.length;manualExplore(manual,a,helpers,act,{finish:false});}
 if(!home&&!live?.discoveryOnly&&live?.availableCuisines?.length&&!Object.keys(a.parts).length)cuisineDiscovery(root,a,helpers,act);
 if(!home&&live?.curated?.length){
  x=panel(helpers.premium?"pc-adventure-gallery":"sage");add(x,"h3",live.curated.length===3?"Three ways to make the day yours":"Your adventure ideas");
  add(x,"p","Choose the experience that feels most like you two. Each includes an activity and a meal, with an estimated budget for both.","muted");
  const choices=live.curated;
  if(stage){curatedIndex=Math.min(curatedIndex,choices.length-1);choiceRail(x,choices.map((_,i)=>({label:"Idea "+(i+1)})),curatedIndex,helpers,i=>{curatedIndex=i;helpers.rerender?.()},"Compare curated adventures")}
  for(const p of (stage?[choices[curatedIndex]]:choices)){
   const a=(p.provider==="ticketmaster"?live.events:p.provider==="viator"?live.experiences:live.activity)?.find(z=>z.id===p.activity),d=live.restaurant?.find(z=>z.id===p.restaurant);if(!a||!d)continue;
   const v=add(x,"article",undefined,helpers.premium?"venue-card pc-adventure-option":"venue-card");
   const heading=helpers.premium?add(v,"div",undefined,"pc-option-hero"):v;
   if(a.photo){const im=add(heading,"img",undefined,helpers.premium?"pc-option-photo":"viator-photo");im.src=a.photo;im.alt=a.name;im.loading="lazy";im.referrerPolicy="no-referrer";if(!helpers.premium)im.style.cssText="width:100%;height:160px;object-fit:cover;border-radius:10px";}
   const intro=helpers.premium?add(heading,"div",undefined,"pc-option-intro"):heading;
   if(helpers.premium){
    const category=p.provider==="ticketmaster"?"Live event":p.provider==="viator"?"Bookable experience":a.category?a.category.replace(/_/g," "):"Local experience";
    add(intro,"p",category,"pc-option-type");
   }
   add(intro,"h3",a.name);add(intro,"p",[a.city||a.address,p.originMiles+" mi from your area"+(p.approximateLocation?" (city estimate)":"")].filter(Boolean).join(" · "),"muted");
   if(helpers.premium){
    const price=add(v,"div",undefined,"pc-option-price");
    add(price,"span",p.activityEstimate===null?"Known subtotal · for two":"Estimated total · for two");
    add(price,"strong",money(p.estimatedTotal)+(p.activityEstimate===null?"+":""));
    add(price,"small",p.activityEstimate===null?"Activity cost not yet included":p.provider==="google"?"Final prices to confirm":"Starting prices; fees may change");
   }

   if(p.match){
    const reasons=add(v,"details",undefined,"pc-practical pc-option-details");
    add(reasons,"summary","Why Paraclete picked this");
    if(p.match.shared.length)add(reasons,"p","Shared interests: "+p.match.shared.join(", "));
    if(p.match.individual.length)add(reasons,"p","One of you selected: "+p.match.individual.join(", "));
    if(p.match.moods.length)add(reasons,"p","Possible mood fit: "+p.match.moods.join(", "));
    if(p.match.sharedCuisine)add(reasons,"p","Meal: a shared preference for "+(CUISINES[p.cuisine]||p.cuisine)+".");
    if(!p.match.shared.length&&!p.match.individual.length&&!p.match.moods.length)add(reasons,"p","No direct activity preference match; an alternative within your current planning limits.","muted");
    if(!p.match.sharedCuisine)add(reasons,"p","Meal: nearby and within the estimated budget; not a confirmed shared cuisine.","muted");
   }
   const schedule=[{t:p.schedule.mealStart,label:d.name},{t:p.schedule.activityStart,label:a.name}].sort((a,b)=>a.t.localeCompare(b.t));
   if(helpers.premium)add(v,"h4","Your time together","pc-option-label");
   const line=add(v,"div",undefined,"itinerary-timeline");for(const stop of schedule){const z=add(line,"div");add(z,"strong",time(stop.t));const copy=add(z,"span",stop.label);if(helpers.premium)add(copy,"small",stop.label===d.name?"Meal for two":"Experience","pc-stop-kind")}const z=add(line,"div");add(z,"strong",time(p.schedule.end));add(z,"span",c.trip?.departureDate!==c.trip?.returnDate&&c.trip?"End of main-day plan":"Head home");
   const costs=helpers.premium?add(v,"details",undefined,"pc-option-details pc-option-costs"):v;
   if(helpers.premium){
    add(costs,"summary","See the budget breakdown");
    for(const [label,amount] of [["Meal for two",money(p.mealEstimate)],["Activity for two",p.activityEstimate===null?"Not confirmed":money(p.activityEstimate)],["Estimated fuel",money(p.transportation)],["Childcare",money(c.childcareCost)],["Lodging","Not included · day plan"]]){const row=add(costs,"div",undefined,"pc-option-cost-row");add(row,"span",label);add(row,"strong",amount)}
    add(costs,"p","Remaining before unconfirmed costs: "+money(Math.max(0,c.budget-p.estimatedTotal)),"muted");
   }else{add(costs,"p",money(p.estimatedTotal)+(p.activityEstimate===null?" + activity cost still to confirm":" estimated from starting prices for two"),"venue-cost");add(costs,"p",money(p.mealEstimate)+" meal · "+money(p.transportation)+" estimated fuel · "+money(c.childcareCost)+" childcare"+(p.activityEstimate!==null?" · "+money(p.activityEstimate)+" activity estimate":""),"muted");}
   if(p.travelBasis){const t=p.travelBasis;add(costs,"p","Fuel estimate: "+t.estimatedMiles+" straight-line miles (all legs) ÷ "+t.mpg+" mpg × "+money(t.fuelPrice)+"/gal. Parking, tolls and actual driving mileage are not included.","muted")}
   add(costs,"p",p.travelMinutes+" minutes set aside for travel. "+(p.approximateLocation?"Restaurant is near the destination city; check the exact meeting point. ":"")+"Confirm actual travel time, activity length and availability before booking.","muted");
   const links=add(v,"div",undefined,"venue-links");externalLink(links,"Explore "+(p.provider==="google"?"activity":"tickets"),a.website||a.maps,add);externalLink(links,"View restaurant",d.website||d.maps,add);
   if(p.provider==="viator")add(v,"small","Experience by Viator. Anthos may earn a commission on qualifying bookings.","muted");
   if(p.provider==="ticketmaster")add(v,"small","Event information from Ticketmaster.","muted");
   button(v,"Choose this adventure",()=>act("concierge-curated",{provider:p.provider,activity:p.activity,restaurant:p.restaurant,cuisine:p.cuisine,mealEstimate:p.mealEstimate,activityEstimate:p.activityEstimate,activityMinutes:p.activityMinutes,activityStart:p.activityStart,order:p.order,travelMinutes:p.travelMinutes,transportation:p.transportation},"Adventure proposed. Check the activity time and total for two before approving."),helpers.premium?"pc-primary":"small");
  }
  if(stage)pager(x,curatedIndex,choices.length,helpers,i=>{curatedIndex=i;helpers.rerender?.()},"adventure");
  attribution(x,add);
  const more=add(root,"details",undefined,"card concierge-card");add(more,"summary","Explore other restaurants and experiences");panelParent=more;
 }
 if(!home&&live?.events?.length){x=panel();add(x,"h3","Live events on your date");add(x,"p","Discover performances farther afield. These are additional event leads; confirm ticket prices and timing.","muted");for(const e of live.events){const v=add(x,"article",undefined,"venue-card");add(v,"h3",e.name);add(v,"p",[e.venue,e.city,time(e.time),e.miles+" mi from your area"].filter(Boolean).join(" · "),"muted");if(e.minimum!==null)add(v,"p","From "+money(e.minimum)+" for two, before fees.");externalLink(v,"Explore tickets",e.website,add)}add(x,"small","Event information from Ticketmaster.","muted");}
 if(live?.eventsUnavailable)add(x,"p","Live event research is temporarily unavailable. Your local options are still available.","muted");
 if(!home&&live?.viatorConfigured){
  x=panel("sage");add(x,"h3","Something memorable, a little farther afield");
  if(live.viatorUnavailable)add(x,"p","Some experience searches are temporarily unavailable. Local ideas are still available.","muted");
  if(!live.experiences?.length&&!live.viatorUnavailable)add(x,"p","No bookable experiences found in the searched cities for this date and budget.","muted");
  for(const e of live.experiences??[]){
   const v=add(x,"article",undefined,"venue-card");if(e.photo){const im=add(v,"img",undefined,"viator-photo");im.src=e.photo;im.alt=e.name;im.loading="lazy";im.referrerPolicy="no-referrer";im.style.cssText="width:100%;height:160px;object-fit:cover;border-radius:10px";}
   add(v,"h3",e.name);add(v,"p",[e.city,e.miles+" mi to city center",e.minutes?e.minutes+" min":null,e.rating?e.rating+" ★":null].filter(Boolean).join(" · "),"muted");
   add(v,"p","Published price from "+money(e.fromPrice)+" · Check total for two, taxes and your preferred time.","venue-cost");
   add(v,"p","Listed for your selected date; exact availability is not confirmed.","muted");
   externalLink(v,"View experience & availability",e.website,add);
   button(v,a.viatorSaved?.id===e.id?"Remove saved idea":"Save as an adventure idea",()=>act("concierge-viator-save",{id:a.viatorSaved?.id===e.id?null:e.id},"Shared experience preference saved."),"small secondary");
  }
  add(x,"small","Experiences by Viator. Anthos may earn a commission on qualifying bookings. Saved individual ideas can inspire your curated itinerary.","muted");
 }
 if(!home&&a.viatorSaved&&!live?.experiences?.some(e=>e.id===a.viatorSaved.id)){x=panel();add(x,"p","You have a saved experience idea. Refresh local options to view current details.","muted");button(x,"Remove saved idea",()=>act("concierge-viator-save",{id:null}),"small secondary");}
 if(!home&&!live?.curated?.length&&live?.proposals?.length){
  x=panel("sage");add(x,"h3","Adventure ideas for the two of you");add(x,"p","Start with an experience, then enjoy a nearby meal. Activity price and reservations need confirmation.","muted");
  for(const p of live.proposals){const dinner=live.restaurant.find(d=>d.id===p.restaurant),activity=live.activity.find(d=>d.id===p.activity);if(!dinner||!activity)continue;
   const opt=add(x,"article",undefined,"venue-card");add(opt,"h3",activity.name);add(opt,"p",activity.address,"muted");add(opt,"p","Pair it with "+dinner.name+" · "+p.nearbyMiles+" miles apart (straight line)");add(opt,"p",money(p.mealEstimate)+" estimated meal for two; activity, travel and childcare extra.","venue-cost");
   externalLink(opt,"Explore the experience",activity.website,add);externalLink(opt,"Restaurant website",dinner.website,add);button(opt,"Choose this adventure",()=>act("concierge-proposal",{restaurant:dinner.id,activity:activity.id,mealEstimate:p.mealEstimate,cuisine:dinner.cuisines[0]},"Adventure proposed. Edit the activity cost and travel allowance before approving."),"small");
  }attribution(x,add);
 }
 if(!home&&live?.restaurant){
  const preferred=[...live.restaurant].sort((p,q)=>Number(q.cuisines.some(k=>a.matches?.includes(k)))-Number(p.cuisines.some(k=>a.matches?.includes(k))));
  x=panel();add(x,"h3","Restaurants near "+(live.areaLabel||c.area));
  if(!preferred.length)add(x,"p","No restaurants met your current limits. Try another search area or an at-home dinner.","muted");
  const restaurantRail=stage?add(x,"div",undefined,"pc-venue-rail"):x;for(const p of preferred)venueCard(restaurantRail,p,"restaurant",c,helpers,()=>act("concierge-select",{part:"restaurant",id:p.id,cuisine:p.cuisines.find(k=>a.matches?.includes(k))??p.cuisines[0],cost:p.cost},"Restaurant proposal saved."));
  attribution(x,add);
  if(live.activity?.length){x=panel();add(x,"h3","Things to do near "+(live.areaLabel||c.area));const activityRail=stage?add(x,"div",undefined,"pc-venue-rail"):x;for(const p of live.activity)venueCard(activityRail,p,"activity",c,helpers,cost=>act("concierge-select",{part:"activity",id:p.id,cost},"Activity proposal saved."));attribution(x,add)}
 }
 }
 panelParent=root;
 if(stage&&explore)return;
 const parts=a.parts,keys=["restaurant","activity","logistics","romance"],labels={restaurant:"Dinner",activity:"Shared activity",logistics:"Time, travel & childcare",romance:"A moment just for you"};
 if(!Object.keys(parts).length&&!a.getaway?.draft)return;
 if(plan&&!a.getaway?.draft){
 const title=add(root,"div",undefined,"concierge-heading");add(title,"h2","Our itinerary");add(title,"p","Approve each part together. Only changed parts need approval again.","muted");
 if(stage&&!a.finalized)button(title,"Customize with manual entry",()=>act("concierge-getaway-convert",{},"Your itinerary is ready for manual changes.",()=>{wholeIndex=null}),"small secondary");
 if(parts.restaurant?.id&&parts.restaurant.id!=="home"&&a.googleReady)button(title,"Refresh saved venue details",()=>act("concierge-venues",{},"Saved venue details refreshed."),"small secondary");
 const planTabs=[...keys,"budget"];
 if(stage){
  const ownPending=keys.findIndex(k=>parts[k]?.own!=="approved");
  if(partIndex==null)partIndex=ownPending<0?4:ownPending;
  choiceRail(root,planTabs.map((k,i)=>({label:["Meal","Activity","Timing","Moment","Total"][i],detail:k==="budget"?(a.verified?"Checked":"Review"):!parts[k]?"Missing":parts[k].own==="approved"&&parts[k].partner==="approved"?"✓ Both":parts[k].own==="approved"?"✓ You":"Review",done:k==="budget"?!!a.verified:parts[k]?.own==="approved"&&parts[k]?.partner==="approved"})),partIndex,helpers,i=>{partIndex=i;helpers.rerender?.()},"Itinerary review progress");
  if(partIndex<4&&!parts[planTabs[partIndex]]){
   x=panel();add(x,"h3",labels[planTabs[partIndex]]);add(x,"p","This part hasn't been selected yet.","muted");button(x,"Return to discovery",()=>helpers.jumpJourney?.(1),"pc-primary");
  }
 }
 for(const k of keys){
  if(stage&&k!==planTabs[partIndex])continue;
  const p=parts[k];if(!p)continue;x=panel(k==="romance"?"sage":"");const row=add(x,"div",undefined,"component-heading");add(row,"h3",labels[k]);pill(row,p.own==="approved"&&p.partner==="approved"?"Both approved":p.own==="change"||p.partner==="change"?"Needs change":p.own==="approved"?"You approved":p.partner==="approved"?first(view.partnerName)+" approved":"Proposed",p.own==="approved"&&p.partner==="approved"?"":"neutral");
  if(k==="restaurant"||k==="activity"){
   add(x,"h4",nameFor(k,p,live));if(k==="restaurant")add(x,"p",CUISINES[p.cuisine]||"");if(p.id==="home"&&k==="activity")add(x,"p","Put on a favorite playlist, take a phone-free walk or play a conversation game together.");
   const v=selectedVenue(k,p,live);if(v){const row=add(x,"div",undefined,"venue-links");externalLink(row,"Website / reservations",v.website,add);externalLink(row,"Business listing",v.maps,add);if(p.provider==="viator")add(x,"small","Viator · Anthos may earn a commission on qualifying bookings.","muted");else if(p.provider==="ticketmaster")add(x,"small","Event information from Ticketmaster.","muted");else attribution(x,add)}
   add(x,"p",p.needsCost?"Ticket or entry price needs confirmation.":money(p.cost)+" · estimated total for two");
   const cost=textField(x,"Update total estimate ($)",String(p.cost),()=>{},"number");cost.min=0;cost.step=".01";
   const starts=k==="activity"&&p.curated?textField(x,"Activity start",p.start,()=>{},"time"):null,minutes=k==="activity"&&p.curated?textField(x,"Activity duration (minutes)",String(p.minutes),()=>{},"number"):null;
   if(minutes){minutes.min=15;minutes.max=720;minutes.step=5;add(x,"p","Check the provider's exact start, duration and total for two. These are planning estimates.","muted")}
   button(x,p.curated?"Confirm activity time & estimate":"Save revised estimate",()=>act("concierge-edit",{part:k,version:p.version,cost:cost.value===""?NaN:Number(cost.value),...(starts?{activityStart:starts.value,activityMinutes:Number(minutes.value)}:{})}),"small secondary");
  }else if(k==="logistics"){
   add(x,"p",formatDate(c.date)+" · "+time(p.start)+" · "+(p.mode==="local"?"Out locally":"At home"));
   const start=textField(x,"Start time",p.start,()=>{},"time"),transport=textField(x,"Your travel allowance ($)",String(p.transport),()=>{},"number");
   if(p.mode==="local")add(x,"p","Adjust this allowance for your actual fuel, parking and tolls. Enter 0 if you do not want to count transportation in the date budget.","muted");
   const travel=p.mode==="local"?textField(x,"Time set aside for travel (total minutes)",String(p.travelMinutes??30),()=>{},"number"):null;if(travel){travel.min=0;travel.max=720;travel.step=5;add(x,"p","Your planning allowance, not a calculated driving time.","muted")}
   
   let order=null;if(p.order){const label=add(x,"label","Order of the adventure","field-label");order=add(label,"select");for(const [value,label] of [["meal-first","Meal, then activity"],["activity-first","Activity, then meal"]]){const o=add(order,"option",label);o.value=value}order.value=p.order}
   const notes=textField(x,"Logistics / reservation notes",p.notes,()=>{},"textarea",300);
   button(x,"Save logistics",()=>act("concierge-edit",{part:k,version:p.version,start:start.value,transport:transport.value===""?NaN:Number(transport.value),travelMinutes:travel?travel.value===""?null:Number(travel.value):0,childcareConfirmed:p.childcareConfirmed??false,notes:notes.value,...(order?{order:order.value}:{})}),"small secondary");
  }else{
   add(x,"p",p.note);add(x,"p","Conversation: "+p.conversation);
   const d=add(x,"details");add(d,"summary","Suggest a different moment");const note=textField(d,"Romantic moment or surprise",p.note,()=>{},"textarea",300),conversation=textField(d,"Conversation starter",p.conversation,()=>{},"textarea",350);button(d,"Save idea",()=>act("concierge-edit",{part:k,version:p.version,note:note.value,conversation:conversation.value}),"small secondary");
  }
  if(p.feedback?.some(Boolean))for(const t of p.feedback.filter(Boolean))add(x,"p","Requested change: "+t,"notice-banner");
  const controls=add(x,"div",undefined,"part-actions");button(controls,p.own==="approved"?"Undo my approval":"Approve",()=>{const vote=p.own==="approved"?null:"approved";act("concierge-vote",{part:k,version:p.version,vote},"Approval saved.",()=>{if(stage&&vote==="approved")partIndex=null})},"small"+(p.own==="approved"?" secondary":""));
  const changes=add(x,"details");add(changes,"summary","Request a change");const feedback=textField(changes,"What would you like to change?","",()=>{},"textarea",300);button(changes,"Send change request",()=>act("concierge-vote",{part:k,version:p.version,vote:"change",feedback:feedback.value}),"small secondary");
 }
 if(stage){
  const nav=add(root,"div",undefined,"pc-stage-controls");button(nav,"‹ Previous detail",()=>{partIndex--;helpers.rerender?.()},"small secondary",partIndex===0);
  button(nav,"Next detail ›",()=>{partIndex++;helpers.rerender?.()},"small",partIndex===4);
 }
 if(!stage||partIndex===4){
 x=panel("sand");add(x,"h3","Estimated total");
 const [dinner,activity,logistics]=keys.map(k=>parts[k]);const total=(dinner?.cost??0)+(activity?.cost??0)+(logistics?.transport??0)+c.childcareCost;
 for(const [label,val] of [["Meal incl. estimated tax/tip",dinner?.cost],["Activity",activity?.cost],["Travel",logistics?.transport],["Childcare",c.childcareCost],["Total",total]]){const row=add(x,"div",undefined,"cost-row");add(row,"span",label);add(row,"strong",val===undefined?"Pending":money(val))}
 const meter=add(x,"div",undefined,"pc-budget-meter"+(total>c.budget?" over":""));const fill=add(meter,"span");if(fill.style)fill.style.width=Math.min(100,total/c.budget*100)+"%";meter.setAttribute("aria-label","Estimated budget used");
 add(x,"p",total>c.budget?"Over budget by "+money(total-c.budget):money(c.budget-total)+" remaining","muted");
 if(a.verified){pill(x,"Budget & schedule checked "+new Date(a.verified.at).toLocaleDateString());if(a.verified.providerBookingPending)add(x,"p","The experience listing and meal hours were rechecked. Exact provider availability, meeting place, time and price still require booking confirmation.","muted");if(!live?.itinerary)add(x,"p","Confirm venue hours, availability and actual travel time before leaving.","muted")}
 const it=live?.itinerary??a.verified?.schedule;if(it&&a.verified){const timeline=add(x,"div",undefined,"itinerary-timeline");for(const [t,txt] of [[logistics?.start,"Leave / begin"],[it.mealStart,"Dinner"],[it.activityStart,"Shared activity"],[it.end,"Return / finish"]].sort((a,b)=>String(a[0]).localeCompare(String(b[0])))){const row=add(timeline,"div");add(row,"strong",time(t));add(row,"span",txt)}
 if(logistics?.mode==="local")add(x,"p",(logistics.travelMinutes??30)+" minutes reserved for travel in your schedule (not a driving-time estimate).","muted")}
 button(x,"Verify schedule & budget",()=>act("concierge-verify",{},"Schedule and budget verified. Review the time blocks and approve logistics together."),"secondary",!keys.every(k=>parts[k])||total>c.budget);
 add(x,"h4","Backup plan");add(x,"p","If weather, hours or reservations change, use a meal at home with a shared activity and your conversation prompt. Confirm cost and childcare together before leaving.");
 add(x,"p","No reservation has been made. Confirm prices, availability and childcare directly.","muted");
 button(x,a.finalized?(a.finalized.dayOnly?"Main-day plan finalized":"Adventure finalized"):c.trip?.departureDate!==c.trip?.returnDate&&c.trip?"Finalize our main-day plan":"Finalize our adventure",()=>act("concierge-finalize",{},c.trip?.departureDate!==c.trip?.returnDate&&c.trip?"Your main-day plan is finalized; lodging and return travel are not included.":"Your adventure is finalized."),"",!a.approved||!a.verified||!!a.finalized);

 }
 }
 if(confirm&&a.finalized){x=panel("sage");add(x,"h3","Get the arrangements confirmed");
  add(x,"p",a.confirmations?.every(y=>y.done)?"You're all set. Enjoy your time together!":"Check off arrangements as you complete them. Either spouse can update these.","muted");
  if(a.finalized.dayOnly)add(x,"p","Main-day plan only. Lodging and return travel still need separate arrangements.","notice-banner");
  if(stage){const count=(a.confirmations??[]).filter(y=>y.done).length,total=(a.confirmations??[]).length;add(x,"p",count+" of "+total+" arrangements confirmed","pc-favorite-match");button(x,"Review our itinerary",()=>helpers.jumpJourney?.(2),"small secondary");}
  const checks=a.confirmations??[];
  if(stage&&checks.length){if(confirmIndex==null||confirmIndex>=checks.length)confirmIndex=Math.max(0,checks.findIndex(z=>!z.done));choiceRail(x,checks.map((item,i)=>({label:String(i+1),done:item.done})),confirmIndex,helpers,i=>{confirmIndex=i;helpers.rerender?.()},"Arrangement progress")}
  for(const item of stage&&checks.length?[checks[confirmIndex]]:checks){const label=add(x,"label",undefined,"choice"),check=add(label,"input");check.type="checkbox";check.checked=item.done;add(label,"span",item.label,"choice-text");check.onchange=()=>act("concierge-confirm",{key:item.key,version:item.version,date:c.date,done:check.checked},"Arrangements updated.",()=>{if(check.checked)confirmIndex=null});}
 }
 if(confirm&&a.finalized&&stage&&a.confirmations?.length){const count=a.confirmations.filter(z=>z.done).length;const controls=add(root,"div",undefined,"pc-stage-controls");button(controls,"‹ Previous",()=>{confirmIndex=Math.max(0,(confirmIndex??0)-1);helpers.rerender?.()},"small secondary",(confirmIndex??0)===0);button(controls,"Next ›",()=>{confirmIndex=Math.min(a.confirmations.length-1,(confirmIndex??0)+1);helpers.rerender?.()},"small",(confirmIndex??0)>=a.confirmations.length-1);if(count===a.confirmations.length)add(root,"p","✧ All arrangements confirmed. Enjoy your adventure!","pc-celebration") }
 if(memory&&a.finalized&&(c.trip?.returnDate??c.date)<=new Date().toISOString().slice(0,10)){x=panel("sage");add(x,"h3","Keep a memory");add(x,"p","After the adventure, save what made it meaningful to you. Your spouse can read your reflection.");const r=textField(x,"My reflection",a.memory?.reflection??"",()=>{},"textarea",1000);button(x,"Save reflection",()=>act("concierge-memory",{reflection:r.value}));if(a.partnerMemory?.reflection)add(x,"p",first(view.partnerName)+": "+a.partnerMemory.reflection);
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

