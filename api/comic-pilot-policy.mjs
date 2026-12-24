// Customer delivery policy. Reading is self-paced; no mandatory quizzes.
export const RESEARCH=[{name:"Gottman",strand:"Connection",color:"#a52f49"},{name:"Schnarch",strand:"Growth",color:"#286c9e"},{name:"Aron",strand:"Discovery",color:"#248050"}];
export const schedule=[1,2,3,4,5,8,8]; // Mon-Fri one, Saturday chapters 6/7 + reflection, Sunday catch-up.
const day=(ms)=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/Chicago",year:"numeric",month:"2-digit",day:"2-digit"}).format(ms);
export function localDay(ms=Date.now()){const parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(ms);const get=k=>parts.find(p=>p.type===k).value;return get("year")+"-"+get("month")+"-"+get("day")}
export function pace(start,now=Date.now()){const a=Date.parse(localDay(Date.parse(start))+"T00:00:00Z");const b=Date.parse(localDay(now)+"T00:00:00Z");const offset=new Date(a).getUTCDay()===0?1:0;const i=Math.floor((b-a)/86400000)-offset;return i<0?0:schedule[Math.min(6,i)]}
export function shouldRemind(m,start,now=Date.now()){if(m.stopped||m.progress>=8||m.lastSmsDay===localDay(now)||(m.delivery==="sending"&&!m.lastSmsDay))return false;if(!m.lastSmsDay)return true;const hour=Number(new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",hour:"2-digit",hourCycle:"h23"}).format(now));return hour>=9&&hour<20&&m.progress<pace(start,now)}
export function nextProgress(current,step){if(!Number.isInteger(step)||step<1||step>8||step>current+1)throw Error("Complete chapters in sequence.");return Math.max(current,step)}
export function sharedResponses(members){return members.filter(m=>m.sharing===true).map(m=>({name:m.name,responses:m.responses||{}}))}
export function panelRegion(n){if(!Number.isInteger(n)||n<1||n>6)throw Error("Invalid panel.");return {column:(n-1)%2,row:Math.floor((n-1)/2)}}
