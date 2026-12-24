// Viator Basic Access: date-filtered discoveries, not confirmed slots or reservations.
// Keep the provider's tracked productUrl intact. No personal survey answers are sent.
export const VIATOR_MAX_CALLS=5;
const env=()=>process.env.VERCEL_ENV==="preview"?"sandbox":"production";
const key=()=>env()==="sandbox"?process.env.VIATOR_SANDBOX_API_KEY?.trim():process.env.VIATOR_API_KEY?.trim();
// Credentials alone never activate the pilot. Enable only after provider verification.
export const viatorEnabled=()=>process.env.PARACLETE_VIATOR_ENABLED==="1"&&Boolean(key());
const host=()=>env()==="sandbox"?"https://api.sandbox.viator.com/partner":"https://api.viator.com/partner";
const week=7*86400000;
const validCenter=c=>Number.isFinite(c?.latitude)&&Math.abs(c.latitude)<=90&&Number.isFinite(c?.longitude)&&Math.abs(c.longitude)<=180;
const rad=x=>x*Math.PI/180;
function distance(a,b){return 3958.8*2*Math.asin(Math.sqrt(Math.min(1,Math.sin(rad(b.latitude-a.latitude)/2)**2+Math.cos(rad(a.latitude))*Math.cos(rad(b.latitude))*Math.sin(rad(b.longitude-a.longitude)/2)**2)))}
async function request(path,fetcher,body){
 const response=await fetcher(host()+path,{method:body?"POST":"GET",headers:{"exp-api-key":key(),"Accept-Language":"en-US",Accept:"application/json;version=2.0",...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error("Viator unavailable");
 return response.json();
}
function normalizeDestinations(rows){
 if(!Array.isArray(rows)||!rows.length)throw Error("Missing destination list");
 return rows.filter(x=>Number.isSafeInteger(x.destinationId)&&typeof x.name==="string").map(({destinationId,name,type,parentDestinationId,center})=>({destinationId,name,type,parentDestinationId,center}));
}
async function destinations(fetcher,cache){
 if(!cache) return normalizeDestinations((await request("/destinations",fetcher)).destinations);
 const read=await cache.load(env()),now=Date.now();
 if(read?.destinations?.length&&Date.parse(read.refreshed_at)>now-week)return read.destinations;
 const lease=new Date(now+60000).toISOString();
 if(!await cache.claim(env(),new Date(now).toISOString(),lease)) {
  if(read?.destinations?.length)return read.destinations;
  throw Error("Destination refresh in progress");
 }
 try{
  const list=normalizeDestinations((await request("/destinations",fetcher)).destinations);
  await cache.store(env(),lease,list,new Date().toISOString());
  return list;
 }catch(e){
  await cache.release(env(),lease).catch(()=>{});
  if(read?.destinations?.length)return read.destinations;
  throw e;
 }
}
export function regionalDestinations(rows,origin,radius){
 const byId=new Map(rows.map(x=>[x.destinationId,x]));
 function ancestry(x){const a=[],seen=new Set();while(x&&!seen.has(x.destinationId)){seen.add(x.destinationId);a.push(x);x=byId.get(x.parentDestinationId)}return a}
 const cities=rows.filter(x=>x.type==="CITY"&&validCenter(x.center)&&distance(origin,x.center)<=radius&&ancestry(x).some(y=>y.type==="COUNTRY"&&/^(united states( of america)?|usa|u\.s\.a\.)$/i.test(y.name))).map(x=>{
  const region=ancestry(x).slice(1).find(y=>["REGION","STATE","PROVINCE"].includes(y.type));
  return {...x,label:[x.name,region?.name].filter(Boolean).join(", "),miles:Math.round(distance(origin,x.center)),km:distance(origin,x.center)};
 }).sort((a,b)=>a.km-b.km);
 // Avoid consuming all calls on suburbs of one metro; cover up to four areas.
 const picked=[];for(const c of cities){if(picked.every(p=>distance(c.center,p.center)>=30)){picked.push(c);if(picked.length===4)break}}
 return picked;
}
const words={"Food experiences":/food|cook|tast|culinary|wine|chocolate/i,"Outdoor adventures":/hike|kayak|bike|outdoor|garden|boat|sail|nature|horse/i,"Arts & culture":/museum|art|history|historic|architecture|gallery/i,"Live performances":/show|music|theat|comedy|concert|performance/i,"Relaxation & wellness":/spa|wellness|relax|massage/i,"Learning something new":/class|workshop|lesson|learn/i,"Games & entertainment":/escape room|game|entertainment|attraction/i,"Hidden gems":/hidden|local|secret|historic|unique/i};
function score(p,c){return [...(c.matchingInterests??[]),...(c.interests??[])].reduce((s,i)=>s+Number(words[i]?.test(p.name)??false),0)}
function trackedLink(s){try{const u=new URL(s);return u.protocol==="https:"&&(u.hostname==="viator.com"||u.hostname.endsWith(".viator.com"))?s:null}catch{return null}}
function image(s){try{const u=new URL(s);return u.protocol==="https:"&&(/(^|\.)(tacdn\.com|tripadvisor\.com)$/i.test(u.hostname))?s:null}catch{return null}}
function product(p,city,c){
 const website=trackedLink(p.productUrl),price=p.pricing?.summary?.fromPrice,raw=p.duration?.fixedDurationInMinutes;
 if(typeof p.productCode!=="string"||!/^[A-Za-z0-9_-]{1,100}$/.test(p.productCode)||typeof p.title!=="string"||!website||p.pricing?.currency!=="USD"||!Number.isFinite(price)||price<0||price>c.remaining/2||Number.isFinite(raw)&&raw>c.minutes)return null;
 const cover=p.images?.find(i=>i.isCover)??p.images?.[0],variants=Array.isArray(cover?.variants)?cover.variants:[];
 const photo=[...variants].sort((a,b)=>Math.abs(a.width-480)-Math.abs(b.width-480)).map(v=>image(v.url)).find(Boolean)??null;
 return {id:p.productCode,name:p.title,city:city.label,destinationId:city.destinationId,location:city.center,miles:city.miles,fromPrice:price,minutes:Number.isFinite(raw)?raw:null,rating:p.reviews?.combinedAverageRating??null,reviews:p.reviews?.totalReviews??null,website,photo};
}
export async function searchViator(c,origin,fetcher=fetch,cache){
 if(!viatorEnabled())return {experiences:[],viatorConfigured:false};
 if(c.remaining<=0)return {experiences:[],viatorConfigured:true};
 try{
  const cities=regionalDestinations(await destinations(fetcher,cache),origin,c.miles);
  const results=await Promise.allSettled(cities.map(async city=>{
   const response=await request("/products/search",fetcher,{filtering:{destination:String(city.destinationId),startDate:c.date,endDate:c.date,highestPrice:Math.floor(c.remaining*50)/100,...(c.minutes>=30?{durationInMinutes:{from:1,to:c.minutes}}:{})},sorting:{sort:"TRAVELER_RATING",order:"DESCENDING"},pagination:{start:1,count:10},currency:"USD"});
   if(!Array.isArray(response.products))throw Error("Invalid Viator results");
   return response.products.map(p=>product(p,city,c)).filter(Boolean).sort((a,b)=>score(b,c)-score(a,c)||(b.rating??0)-(a.rating??0)).slice(0,3);
  }));
  const list=results.flatMap(r=>r.status==="fulfilled"?r.value:[]),seen=new Set();
  return {experiences:list.filter(p=>!seen.has(p.id)&&seen.add(p.id)).sort((a,b)=>score(b,c)-score(a,c)),viatorConfigured:true,viatorUnavailable:results.some(r=>r.status==="rejected")};
 }catch{return {experiences:[],viatorConfigured:true,viatorUnavailable:true}}
}
