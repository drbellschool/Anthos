/* Anthos Yearly Cord — shared, iframe-free textured braid renderer.
   Design preview only. Uses the approved three-strand source texture, not generated segments.
   Exposes window.AnthosCord.mount(host, {colors,checkpoints,compact}).
*/
(() => {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const R = 192;
  const CIRCUMFERENCE = 2 * Math.PI * R;
  const DEFAULT = ["#df4051","#2c91d4","#21a66a"];
  const valid = v => typeof v === "string" && /^#[a-f0-9]{6}$/i.test(v);
  const clamp = v => Math.min(96, Math.max(0, Math.round(Number(v) || 0)));
  const nodes = new WeakMap();
  const tintCache = new Map();
  let serial = 0;
  let sourcePromise;
  function byId(container, id) { return container.querySelector('[data-cord-id="' + id + '"]'); }
  function imageSource() {
    if (sourcePromise) return sourcePromise;
    sourcePromise = new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
          const context = canvas.getContext("2d", { willReadFrequently: true });
          if (!context) throw new Error("Canvas 2D unavailable");
          context.drawImage(image, 0, 0);
          resolve({width:canvas.width,height:canvas.height,pixels:context.getImageData(0,0,canvas.width,canvas.height).data});
        } catch (error) { reject(error); }
      };
      image.onerror = () => reject(new Error("Approved braid texture is unavailable"));
      image.src = "/experience/rope-original-960.png";
    });
    return sourcePromise;
  }
  const rgb = hex => [1,3,5].map(i => parseInt(hex.slice(i,i+2),16));

  async function tinted(colors) {
    const key = colors.join("|").toLowerCase();
    if (tintCache.has(key)) return tintCache.get(key);
    const task = (async () => {
      const {width,height,pixels} = await imageSource();
      const palette = colors.map(rgb);
      const neutral = ["#b5a28c","#b5a28c","#b5a28c"].map(rgb);
      const baseline = [225,195,183];
      function paint(target) {
        const canvas = document.createElement("canvas"); canvas.width=width;canvas.height=height;
        const context = canvas.getContext("2d", {willReadFrequently:true});
        if (!context) throw new Error("Canvas 2D unavailable");
        const image = context.createImageData(width,height), data=image.data;
        for(let i=0;i<data.length;i+=4) {
          const alpha=pixels[i+3]; if(alpha<1){data[i+3]=0;continue;}
          const k=pixels[i]<113?0:pixels[i]<188?1:2;
          const light=Math.max(.35,Math.min(1.43,pixels[i+1]/baseline[k]));
          const glint=Math.max(0,(145-pixels[i+2])/145)*.13;
          for(let c=0;c<3;c++) data[i+c] = Math.max(0,Math.min(255,
            Math.round(target[k][c]*light*(1-glint)+255*glint)));
          data[i+3]=alpha;
        }
        context.putImageData(image,0,0);
        return canvas.toDataURL("image/png");
      }
      return {faded:paint(neutral),colored:paint(palette)};
    })();
    tintCache.set(key,task);
    if(tintCache.size>7) tintCache.delete(tintCache.keys().next().value);
    return task;
  }
  function svgMarkup(uid, compact) {
    const mainText = compact ? "" : [
      '<g pointer-events="none">',
      '<text x="280" y="246" text-anchor="middle" fill="#987854" font-family="system-ui,sans-serif" font-size="11" font-weight="700" letter-spacing="3">THE YEARLY CORD</text>',
      '<text data-cord-id="percent" x="280" y="313" text-anchor="middle" fill="#672932" font-family="Georgia,serif" font-size="70">75%</text>',
      '<text data-cord-id="count" x="280" y="347" text-anchor="middle" fill="#8c7268" font-family="system-ui,sans-serif" font-size="13">72 OF 96 CHECKPOINTS</text>',
      '<path d="M243 366 H317" fill="none" stroke="#b38b55" stroke-width="1.2"/>',
      '<path d="M274 366 q6 -10 12 0 q-6 10 -12 0" fill="none" stroke="#b38b55" stroke-width="1.4"/>',
      '<text x="280" y="394" text-anchor="middle" fill="#886b5f" font-family="Georgia,serif" font-style="italic" font-size="15">YEAR ONE</text>',
      '</g>'
    ].join("");
    return '<svg class="anthos-cord-svg" viewBox="0 0 560 560" role="img" aria-label="A genuine three strand braided rope growing around a yearly circle" xmlns="' + NS + '">'+
      '<defs>'+
      '<linearGradient id="' + uid + '-fade-in" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="white" stop-opacity="0"/><stop offset="1" stop-color="white" stop-opacity="1"/></linearGradient>'+
      '<linearGradient id="' + uid + '-fade-out" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="white" stop-opacity="1"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient>'+
      '<mask id="' + uid + '"><circle data-cord-id="reveal" cx="280" cy="280" r="192" fill="none" stroke="white" stroke-width="76" transform="rotate(-90 280 280)" stroke-linecap="butt" stroke-dasharray="0 1207"/>'+
      '<path data-cord-id="fade-in" fill="none" stroke="url(#' + uid + '-fade-in)" stroke-width="76" stroke-linecap="butt"/>'+
      '<path data-cord-id="fade-out" fill="none" stroke="url(#' + uid + '-fade-out)" stroke-width="76" stroke-linecap="butt"/></mask></defs>'+
      '<circle cx="280" cy="280" r="192" fill="none" stroke="#8e735b" stroke-width="43" opacity=".07"/>'+
      '<image data-cord-id="faded" x="55" y="55" width="450" height="450" preserveAspectRatio="xMidYMid meet" opacity=".27"/>'+
      '<g mask="url(#' + uid + ')"><image data-cord-id="colored" x="55" y="55" width="450" height="450" preserveAspectRatio="xMidYMid meet"/></g>'+
      (compact ? '' : '<g data-cord-id="markers"></g>')+
      mainText+'</svg>';
  }
  // Feather ONLY the colored/unfinished transitions in the SVG mask.
  // The original 960px braid, its colors, size, and month geometry remain unchanged.
  function featherMask(host, length, full) {
    const circle=byId(host,"reveal");
    const fadeIn=byId(host,"fade-in"),fadeOut=byId(host,"fade-out");
    if(!circle||!fadeIn||!fadeOut)return;
    if(full||length<=0){
      circle.setAttribute("stroke-dasharray",(full?CIRCUMFERENCE:0).toFixed(4)+" "+(CIRCUMFERENCE+1).toFixed(4));
      circle.setAttribute("stroke-dashoffset","0");
      fadeIn.removeAttribute("d");fadeOut.removeAttribute("d");
      return;
    }
    // 12px at the fixed January starting seam; 28px at the moving endpoint.
    // These short gradients fade image opacity, not individual rope pixels.
    const first=Math.min(12,length*.5);
    const last=Math.min(28,(length-first));
    const solid=Math.max(0,length-first-last);
    circle.setAttribute("stroke-dasharray",solid.toFixed(4)+" "+(CIRCUMFERENCE+1).toFixed(4));
    circle.setAttribute("stroke-dashoffset",(-first).toFixed(4));
    const point=arcLength=>{
      const angle=-Math.PI/2+arcLength/R;
      return {x:280+R*Math.cos(angle),y:280+R*Math.sin(angle)};
    };
    const place=(path,start,end,gradientId)=>{
      if(end<=start+0.001){path.removeAttribute("d");return;}
      const p1=point(start),p2=point(end);
      path.setAttribute("d","M"+p1.x.toFixed(5)+" "+p1.y.toFixed(5)+" A192 192 0 0 1 "+p2.x.toFixed(5)+" "+p2.y.toFixed(5));
      const gradient=host.querySelector('[id="'+gradientId+'"]');
      if(gradient){
        gradient.setAttribute("x1",String(p1.x));gradient.setAttribute("y1",String(p1.y));
        gradient.setAttribute("x2",String(p2.x));gradient.setAttribute("y2",String(p2.y));
      }
    };
    const uid=circle.closest("mask")?.id;
    if(!uid)return;
    place(fadeIn,0,first,uid+"-fade-in");
    place(fadeOut,first+solid,length,uid+"-fade-out");
  }
  function showProgress(host, value) {
    const total=clamp(value), length=CIRCUMFERENCE*total/96;
    const reveal=byId(host,"reveal");
    if(!reveal)return;
    featherMask(host,length,total>=96);
    // Keep the original prototype's precise SVG month positions, not CSS percentages.
    const markers=byId(host,"markers");
    if(markers){
      markers.replaceChildren();
      const labels=["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
      for(let m=0;m<12;m++){
        const angle=(-90+m*30)*Math.PI/180, c=Math.cos(angle),sin=Math.sin(angle);
        const x=280+236*c,y=280+236*sin,done=total>=(m+1)*8;
        const line=document.createElementNS(NS,"line");
        for(const [key,value] of Object.entries({x1:280+212*c,y1:280+212*sin,x2:280+218*c,y2:280+218*sin,stroke:"#bb9b78","stroke-width":"1.2"}))line.setAttribute(key,String(value));
        const circle=document.createElementNS(NS,"circle");
        for(const [key,value] of Object.entries({cx:x,cy:y,r:16,fill:done?"#713c48":"#fff3dd",stroke:done?"#d0a66b":"#d9b99b","stroke-width":"1.4"}))circle.setAttribute(key,String(value));
        const text=document.createElementNS(NS,"text");
        for(const [key,value] of Object.entries({x,y:y+3.5,"text-anchor":"middle",fill:done?"#fff8e9":"#99765d","font-size":"9.5","font-weight":"700","font-family":"system-ui,sans-serif"}))text.setAttribute(key,String(value));
        text.textContent=labels[m];
        markers.append(line,circle,text);
      }
    }
    const pct=byId(host,"percent"),count=byId(host,"count");
    if(pct)pct.textContent=Math.round(total/96*100)+"%";
    if(count)count.textContent=total+" OF 96 CHECKPOINTS";
    host.setAttribute("aria-label",total+" of 96 yearly checkpoints. "+Math.round(total/96*100)+" percent complete.");
  }
  function mount(host, options={}) {
    if(!host)return;
    const colors=Array.isArray(options.colors)&&options.colors.length===3&&options.colors.every(valid)
      ?options.colors.slice():DEFAULT.slice();
    const checkpoints=clamp(options.checkpoints);
    let item=nodes.get(host);
    if(!item||!byId(host,"reveal")){
      const uid="anthos-cord-mask-"+(++serial);
      host.innerHTML=svgMarkup(uid,Boolean(options.compact));
      item={colors:[],revision:0};
      nodes.set(host,item);
    }
    showProgress(host,checkpoints);
    const key=colors.join("|");
    if(item.colors.join("|")===key)return;
    item.colors=colors;
    const revision=++item.revision;
    tinted(colors).then(({faded,colored})=>{
      if(revision!==item.revision||!host.isConnected)return;
      byId(host,"faded")?.setAttribute("href",faded);
      byId(host,"colored")?.setAttribute("href",colored);
      host.classList.add("cord-loaded");
    }).catch(error=>{
      if(revision!==item.revision)return;
      console.error("Anthos cord failed to render:",error);
      host.classList.add("cord-error");
      host.setAttribute("aria-label","Threefold cord image unavailable; progress data is still displayed.");
    });
  }
  // Live annual mode: twelve fixed month sectors with evidence-based assigned
  // page denominators. The old 96-checkpoint demonstration remains unchanged.
  function mountLive(host,{months=[],year,mode="approved",sample=false,colors=["#1d8f9f","#cba777","#7fa28b"]}={}){
    mount(host,{colors,checkpoints:0,compact:false});
    const reveal=byId(host,"reveal"), mask=reveal?.closest("mask");
    if(!mask)return;
    mask.querySelectorAll("[data-live-arc]").forEach(x=>x.remove());
    const metric=mode==="preview"?"sharedPreview":"approvedSharedPages";
    const byMonth=new Map(months.map(m=>[Number(m.monthKey?.slice(5,7)),m[metric]]));
    const count=months.reduce((sum,m)=>({done:sum.done+(m[metric]?.done||0),total:sum.total+(m[metric]?.total||0)}),{done:0,total:0});
    const point=a=>[280+R*Math.cos(a),280+R*Math.sin(a)];
    for(let i=0;i<12;i++){
      const m=byMonth.get(i+1),fraction=m?.total?Math.max(0,Math.min(1,m.done/m.total)):0;
      if(fraction>0){
        const start=-Math.PI/2+i*Math.PI/6,end=start+Math.PI/6*fraction;
        const [x,y]=point(start),[xx,yy]=point(end);
        const path=document.createElementNS(NS,"path");path.dataset.liveArc="true";path.setAttribute("d","M"+x+" "+y+" A192 192 0 0 1 "+xx+" "+yy);path.setAttribute("fill","none");path.setAttribute("stroke","white");path.setAttribute("stroke-width","76");mask.append(path);
      }
      const markers=byId(host,"markers"),circle=markers?.querySelectorAll("circle")[i],label=markers?.querySelectorAll("text")[i];
      if(circle){circle.setAttribute("r","19");circle.setAttribute("fill",m?.total&&m.done===m.total?"#c8a86e":"#244438");circle.setAttribute("stroke",m?.total?"#d2b780":"#637b6d")}
      if(label){label.setAttribute("font-size","13");label.setAttribute("fill",m?.total&&m.done===m.total?"#10281f":"#e4d9bd")}
    }
    const pct=byId(host,"percent"),caption=byId(host,"count");
    if(pct){pct.textContent=count.total?Math.round(count.done/count.total*100)+"%":"—";pct.setAttribute("fill","#f5e5c9");pct.setAttribute("font-size","72")}
    if(caption){caption.textContent=count.total?count.done+" OF "+count.total+" ASSIGNED "+(mode==="preview"?"PREVIEW CHAPTERS":"PAGES"):"NO "+(mode==="preview"?"PREVIEW CHAPTERS":"APPROVED PAGES")+" ASSIGNED";caption.setAttribute("fill","#d6c6a8");caption.setAttribute("font-size","15")}
    const text=host.querySelectorAll("g[pointer-events='none'] text");if(text[0]){text[0].textContent=sample?(mode==="preview"?"SAMPLE PILOT CHAPTERS":"SAMPLE YEARLY CORD"):mode==="preview"?"SHARED PREVIEW":"THE YEARLY CORD";text[0].setAttribute("fill","#d6b77e");text[0].setAttribute("font-size","14")}
    if(text[3]){text[3].textContent=String(year||"");text[3].setAttribute("fill","#cdd5c6");text[3].setAttribute("font-size","19")}
    host.setAttribute("aria-label",(sample?"Sample ":"")+String(year)+" "+(mode==="preview"?"shared preview chapters":"approved shared pages")+": "+(count.total?count.done+" of "+count.total+" assigned completed":"none assigned"));
  }
  window.AnthosCord={mount,mountLive};
})();
