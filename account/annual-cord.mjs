// Rendering of the approved three-strand rope, with no canvas pixel readback.
// The color layers are deterministic derivatives of rope-original-960.png.
// The public demonstration renderer is intentionally unchanged.
const NS="http://www.w3.org/2000/svg",R=192,months=["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
export const palettes={original:["#df4051","#2c91d4","#21a66a"],heirloom:["#ad695a","#cba777","#8e9c87"],evergreen:["#367b58","#d1b37b","#729c8d"],coastal:["#1d8f9f","#cba777","#7fa28b"],evening:["#594970","#a76671","#d0ad7b"]};
export const isColor=value=>typeof value==="string"&&/^#[a-f0-9]{6}$/i.test(value);
const n=(v,max)=>Number.isInteger(v)&&v>=0&&v<=max?v:0;
let serial=0;
// A certified eighth checkpoint must come from an explicit future verified
// source, not from a pilot chapter, invitation, or inferred completion.
// Today the actual API supplies no verifiedCheckpoints. The sample has them.
export function annualProjection(year){
 const rows=Array.from({length:12},(_,i)=>{
  const month=year?.months?.find(m=>Number(m.monthKey.slice(5,7))===i+1);
  return {name:months[i],month,checkpoints:n(month?.verifiedCheckpoints,8),pilotDone:n(month?.sharedPreview?.done,7),pilotTotal:n(month?.sharedPreview?.total,7)};
 });
 const done=rows.reduce((sum,m)=>sum+m.checkpoints,0);
 return {rows,done,total:96,complete:rows.filter(m=>m.checkpoints===8).length};
}
const point=a=>[280+R*Math.cos(a),280+R*Math.sin(a)];
const arc=(start,end)=>{const [x,y]=point(start),[xx,yy]=point(end);return "M"+x+" "+y+" A192 192 0 "+(end-start>Math.PI?1:0)+" 1 "+xx+" "+yy};
const layer=(name,attrs="")=>'<image href="/experience/cord-texture/'+name+'.png" x="55" y="55" width="450" height="450" '+attrs+'/>';
const matrix=hex=>[1,3,5].map(i=>((parseInt(hex.slice(i,i+2),16)/255)*1.43).toFixed(6)+" 1 0 0 0").join(" ")+" 0 0 0 1 0";
const attrs=(el,obj)=>{for(const [k,v] of Object.entries(obj))el.setAttribute(k,String(v));return el};
function svgEl(tag,obj){return attrs(document.createElementNS(NS,tag),obj)}
export function drawCord(host,{year,rows,done,total=96,colors=palettes.coastal,sample=false,pilot=false,mini=false,onMonth=null}){
 if(!host)return;
 const uid="auth-cord-"+(++serial),label=mini?"Illustrative cord":sample?(pilot?"SAMPLE PILOT CHAPTERS":"SAMPLE YEARLY CORD"):(pilot?"SHARED PILOT CHAPTERS":"THE YEARLY CORD"),safeColors=colors.every(isColor)?colors:palettes.coastal;
 const pct=total?Math.round(done/total*100):0,count=pilot?(total?done+" OF "+total+" ASSIGNED CHAPTERS":"NO PILOT CHAPTERS ASSIGNED"):done+" OF 96 CHECKPOINTS";
 const filters=safeColors.map((color,i)=>'<filter id="'+uid+'-tint-'+i+'" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="'+matrix(color)+'"/></filter>').join("");
 const center=mini?"":'<g pointer-events="none"><text x="280" y="244" text-anchor="middle" fill="#e7c68d" font-size="11" font-weight="700" letter-spacing="2.5">'+label+'</text><text data-cord-value x="280" y="312" text-anchor="middle" fill="#f5e5c9" font-family="Georgia,serif" font-size="72">'+(pilot&&!total?"—":pct+"%")+'</text><text x="280" y="342" text-anchor="middle" font-size="14" fill="#d6c6a8">'+count+'</text><path d="M243 362 H317 M274 362 q6 -10 12 0 q-6 10 -12 0" stroke="#ba9c65" fill="none" stroke-width="1.2"/><text x="280" y="388" text-anchor="middle" fill="#d8dbcd" font-family="Georgia,serif" font-style="italic" font-size="17">'+(Number.isInteger(year)?year:"")+'</text></g>';
 host.innerHTML='<svg xmlns="'+NS+'" viewBox="0 0 560 560" role="img" aria-label="'+label+' · '+count+'"><defs>'+filters+'<mask id="'+uid+'-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="560" height="560"><g data-cord-mask></g></mask></defs>'+layer("unwoven",'opacity=".62" data-rope-layer="unwoven"')+'<g mask="url(#'+uid+'-mask)">'+safeColors.map((_,i)=>layer("strand-"+(i+1),'data-rope-layer="strand-'+(i+1)+'" filter="url(#'+uid+'-tint-'+i+')"')).join("")+'</g><g data-month-markers></g>'+center+'</svg>';
 const mask=host.querySelector("[data-cord-mask]"),markers=host.querySelector("[data-month-markers]");
 const fractionFor=m=>pilot?(m?.pilotTotal?Math.min(1,m.pilotDone/m.pilotTotal):0):Math.min(1,(m?.checkpoints||0)/8);
 for(let i=0;i<12;i++){
  const fraction=fractionFor(rows[i]),start=-Math.PI/2+i*Math.PI/6;
  if(fraction>0){
   const end=start+Math.PI/6*fraction,previous=fractionFor(rows[(i+11)%12]),next=fractionFor(rows[(i+1)%12]),fadeStart=previous!==1,fadeEnd=fraction<1||next===0;
   let stroke="white";
   if(fadeStart||fadeEnd){const [x1,y1]=point(start),[x2,y2]=point(end),id=uid+"-fade-"+i,gradient=svgEl("linearGradient",{id,gradientUnits:"userSpaceOnUse",x1,y1,x2,y2});const feather=Math.min(.35,15/(R*(end-start)));
    for(const [offset,opacity] of [[0,fadeStart?0:1],[feather,1],[1-feather,1],[1,fadeEnd?0:1]])gradient.append(svgEl("stop",{offset,"stop-color":"white","stop-opacity":opacity}));host.querySelector("defs").append(gradient);stroke="url(#"+id+")";
   }
   mask.append(svgEl("path",{d:arc(start,end),stroke,"stroke-width":86,fill:"none","data-live-arc":i+1}));
  }
  if(mini)continue;
  const x=280+236*Math.cos(start),y=280+236*Math.sin(start),circle=svgEl("circle",{cx:x,cy:y,r:18,fill:fraction===1?"#d9bd82":"#294b3c",stroke:fraction>0?"#e7c68d":"#728c7b","stroke-width":1.2}),text=svgEl("text",{x,y:y+4,"text-anchor":"middle",fill:fraction===1?"#16362b":"#dfdfd0","font-family":"system-ui,sans-serif","font-size":11,"font-weight":700});
  text.textContent=months[i];
  if(onMonth){const group=svgEl("g",{tabindex:0,role:"button","aria-label":months[i]+", "+(rows[i]?.status||"View month"),"data-cord-month":i+1});const title=svgEl("title",{});title.textContent=months[i]+" · "+(rows[i]?.status||"View month");group.append(title,circle,text);group.addEventListener("click",()=>onMonth(i));group.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();onMonth(i)}});markers.append(group)}
  else markers.append(circle,text);
 }
 if(onMonth){host.setAttribute("role","group");host.querySelector("svg").setAttribute("role","group")}
 host.setAttribute("aria-label",label+" · "+count+(total?" · "+pct+" percent":""));
}
export function exampleRows(checkpoints){return Array.from({length:12},(_,i)=>({checkpoints:Math.max(0,Math.min(8,checkpoints-8*i))}))}
