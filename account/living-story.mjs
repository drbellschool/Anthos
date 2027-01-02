// Calendar arithmetic; no completion inference and no dependence on local DST.
const days=(a,b)=>Math.round((Date.parse(b+"T00:00:00Z")-Date.parse(a+"T00:00:00Z"))/86400000);
const dateParts=d=>d.split("-").map(Number);
const iso=(y,m,d)=>new Date(Date.UTC(y,m-1,Math.min(d,new Date(Date.UTC(y,m,0)).getUTCDate()))).toISOString().slice(0,10);
export function marriageStats(wedding,today){
 if(!wedding||!today||wedding>today)return null;
 const [wy,wm,wd]=dateParts(wedding),[ty]=dateParts(today);
 if(![wy,wm,wd,ty].every(Number.isInteger)||wy<1900||ty>2200)return null;
 const thisAnniversary=iso(ty,wm,wd),years=ty-wy-(today<thisAnniversary?1:0);
 const next=today<=thisAnniversary?thisAnniversary:iso(ty+1,wm,wd);
 return {years,days:days(wedding,today),anniversaryDays:days(today,next)};
}
export function monthStoryState({row,currentKey,today,paused=false,waiting=false,unfinished=false}){
 if(row.checkpoints===8)return "Completed";
 if(row.month?.monthKey===currentKey&&paused)return "Paused";
 if(row.month?.monthKey===currentKey&&waiting)return "Waiting together";
 if(unfinished)return "Unfinished";
 if(row.month)return row.assigned===0?"Awaiting learning":"In progress";
 return row.key>today?.slice(0,7)+"-01"?"Upcoming":"Not started";
}
