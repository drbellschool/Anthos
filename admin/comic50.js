// Extension of existing Episode Studio; no customer or legacy pilot changes.
(()=>{
"use strict";
const $=id=>document.getElementById(id),el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
let selected=null,work=null,compilation=null,busy=false,generation=0,batch=false,cancelBatch=false,activeDay=1,activePanel=1,activeTab="dialogue",reviewOpen=false;
const keys=["skillAlignment","behavioralEvidence","dramatization","dialogue","illustration","assessment","continuity","resolution","usability"];
const labels=["Skill alignment (25%)","Behavioral evidence (15%)","Dramatization (15%)","Dialogue (10%)","Illustration (10%)","Assessment (10%)","Continuity (5%)","Resolution (5%)","Five-minute usability (5%)"];
const host=()=>$("comic50Workspace");
const say=s=>{$("comic50Status").textContent=s};
const request=async(action,data)=>{const res=await fetch("/api/admin",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json","x-threefold-admin":"1"},body:JSON.stringify({action:"comic-50-"+action,...data})});const result=await res.json().catch(()=>({error:"Invalid response"}));if(!res.ok||!result.ok)throw Error(result.error||"Comic action failed");return result};
function btn(t,fn,disabled=false){const b=el("button",t,"button");b.type="button";b.disabled=disabled||busy||batch;b.onclick=fn;return b}
async function run(action,data={},quiet=false){
 if(busy||!selected)return;busy=true;const token=generation;
 host().querySelectorAll("button,select").forEach(b=>{if(b.dataset.batchStop!=="1")b.disabled=true});
 say("Working on "+action+"…");
 try{const r=await request(action,{...data,...(work&&action!=="create"&&action!=="list"&&action!=="read"?{workspaceId:work.id,revision:work.revision}:{})});if(token!==generation)return;
 if(r.workspace){work=r.workspace;compilation=r.compilation;render()}
 if(!quiet)say(r.editionId?"Compiled draft edition "+r.editionId+" · Not published":"Saved on server · "+action+" complete");return r;
 }catch(e){if(token===generation){if(action==="art"&&work){try{const saved=await request("read",{workspaceId:work.id});if(token===generation){work=saved.workspace;compilation=saved.compilation}}catch{}}say(e.message);render()}return null}
 finally{busy=false;if(token===generation)render();else refresh()}
}
async function refresh(){if(!selected||busy)return;const token=generation;const r=await run("list",{id:selected.id},true);if(!r||token!==generation)return;const picker=$("comic50Picker");picker.replaceChildren(new Option("Choose a saved comic workspace",""));for(const w of r.workspaces)picker.append(new Option(new Date(w.updated_at).toLocaleString()+" · "+w.id.slice(0,8),w.id));if(work)picker.value=work.id;say("Choose a saved workspace or create a new plan.");}
function download(){const blob=new Blob([JSON.stringify({workspace:work,compilation},null,2)],{type:"application/json"});const url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download="anthos-comic-"+work.id+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
const dayNames=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
function chooseDay(d){activeDay=d;activePanel=1;activeTab="dialogue";render()}
function choosePanel(n){activePanel=n;render()}
function tab(t){activeTab=t;render()}
function artUrl(d,n,img){return "/api/admin?view=comic-art-50&id="+encodeURIComponent(work.id)+"&day="+d+"&panel="+n+"&v="+encodeURIComponent(img.digest||"")}
function imageNode(d,p,img){const image=el("img");image.loading="lazy";image.alt=p.altText||"Comic panel "+p.panelNo;image.src=artUrl(d,p.panelNo,img);image.onerror=()=>{image.replaceWith(el("span","Artwork could not load. Reload draft.","comic50-placeholder"))};return image}
function selectBtn(t,fn,on){const b=btn(t,fn);b.classList.toggle("is-active",on);b.setAttribute("aria-pressed",String(on));return b}
function render(){
 const area=$("comic50Content");if(!area)return;area.replaceChildren();
 $("comic50Create").disabled=busy||batch||!selected;$("comic50Refresh").disabled=busy||batch||!selected;$("comic50Picker").disabled=busy||batch;
 if(!work)return;const w=work.state,read=w.draft.plan,source=w.draft.curriculum;
 const plan=read.chapters[activeDay-1];if(!plan){activeDay=1;return render()}
 const d=activeDay,c=w.chapters[d],a=w.audits[d],panels=c?.panels||plan.panels;
 if(!panels.some(p=>p.panelNo===activePanel))activePanel=panels[0]?.panelNo||1;
 const p=panels.find(p=>p.panelNo===activePanel),img=w.art[d+":"+activePanel];
 const dayArt=c?.panels.filter(p=>w.art[d+":"+p.panelNo]?.state==="ready").length||0,total=read.chapters.reduce((n,c)=>n+c.panels.length,0);
 const title=el("header",undefined,"comic50-title");title.append(el("p","ANTHOS / DEEP DIVE STUDIO / COMIC PRODUCTION","comic50-kicker"),el("h2",read.title),el("p",source.mode+" · Curriculum v"+source.curriculumVersion+" · Revision "+work.revision));area.append(title);
 const status=el("div",undefined,"comic50-banner");status.append(el("span",Object.keys(w.chapters).length+"/7 chapters written · "+compilation.images+"/"+total+" illustrations · Draft production"),el("span","Customer publication locked"));area.append(status);
 const controls=el("div",undefined,"comic50-controls");controls.append(btn("Reload draft",()=>run("read",{workspaceId:work.id})),btn("Write and audit remaining week",()=>runBatch("script")),btn("Generate missing illustrations",()=>runBatch("art")),btn("Export draft",download),btn(reviewOpen?"Back to comic":"Review & compile",()=>{reviewOpen=!reviewOpen;render()}),btn(host().classList.contains("comic50-expanded")?"Exit expanded view":"Expand editor",()=>{host().classList.toggle("comic50-expanded");render()}));
 if(batch){const stop=el("button","Stop after current request","button");stop.type="button";stop.dataset.batchStop="1";stop.onclick=()=>{cancelBatch=true;say("Will stop after the active request.")};controls.append(stop)}area.append(controls);
 if(reviewOpen){
 area.append(el("h3","Compile and human review"),el("p",compilation.readyForHumanReview?"All structural checks passed. Inspect all actual images and evidence before scoring.":"Unresolved checks: "+compilation.issues.join(" · ")));
 if(w.review){area.append(el("p","Recorded human score: "+w.review.score+"/100 · "+(w.review.accepted?"Editorially accepted":"Revision required")+" · Not published."));if(w.review.accepted&&compilation.readyForHumanReview)area.append(btn("Compile reviewed edition into library draft",()=>run("compile")))}
  if(compilation.readyForHumanReview){const form=el("div",undefined,"comic50-inner"),reviewer=el("input"),notes=el("textarea"),confirmBox=el("input");reviewer.placeholder="Human reviewer name";notes.placeholder="Review findings and any unresolved concerns";confirmBox.type="checkbox";form.append(el("p","Exact edition digest: "+compilation.digest),el("label","Reviewer"),reviewer,el("label","Findings"),notes);const scores={};keys.forEach((k,i)=>{const label=el("label",labels[i]),s=el("select");s.append(new Option("Not scored",""));for(let n=0;n<=10;n++)s.append(new Option(String(n),String(n)));label.append(s);form.append(label);scores[k]=s});const consent=el("label","I personally reviewed every panel, question, skill code and the actual illustrations.");consent.prepend(confirmBox);form.append(consent,btn("Record exact-edition human review",()=>{if(!confirmBox.checked||!reviewer.value.trim()||!notes.value.trim()||keys.some(k=>scores[k].value==="")){say("Complete all review fields.");return}run("review",{review:{digest:compilation.digest,reviewer:reviewer.value,notes:notes.value,confirmed:true,scores:Object.fromEntries(keys.map(k=>[k,Number(scores[k].value)]))}})}));area.append(form)}
 return;
 }
 const layout=el("div",undefined,"comic50-editor");
 const side=el("aside",undefined,"comic50-sidebar");side.append(el("h4","WEEKLY CHAPTERS"));
 for(const dp of read.chapters){const cc=w.chapters[dp.day],aa=w.audits[dp.day],count=cc?.panels.filter(p=>w.art[dp.day+":"+p.panelNo]?.state==="ready").length||0;const b=selectBtn("",()=>chooseDay(dp.day),dp.day===d);b.classList.add("comic50-day-choice");b.append(el("span",String(dp.day),"comic50-day-num"));const words=el("span");words.append(el("strong",dayNames[dp.day-1]),el("small",cc?cc.title:dp.title),el("small",cc?(aa?(aa.issues.length?"Audit needs review":"Audited"):"Written")+" · "+count+"/"+cc.panels.length+" art":"Not written"));b.append(words);side.append(b)}
 side.append(el("p","Draft illustrations can be generated before the curriculum audit.","comic50-hint"));layout.append(side);
 const canvas=el("main",undefined,"comic50-canvas");const bar=el("div",undefined,"comic50-canvas-bar");bar.append(el("strong","COMIC CANVAS"),el("span",dayArt+"/"+panels.length+" illustrations"));canvas.append(bar);
 const page=el("div",undefined,"comic50-page");page.append(el("p",dayNames[d-1].toUpperCase()+" · CHAPTER "+String(d).padStart(2,"0"),"comic50-kicker"),el("h3",c?.title||plan.title));
 const grid=el("div",undefined,"comic50-grid");
 for(const panel of panels){const art=w.art[d+":"+panel.panelNo],cell=selectBtn("",()=>choosePanel(panel.panelNo),panel.panelNo===activePanel);cell.classList.add("comic50-cell");const stage=el("div",undefined,"comic50-stage");stage.append(el("span",String(panel.panelNo),"comic50-number"));if(art?.state==="ready")stage.append(imageNode(d,panel,art));else stage.append(el("span",art?.state==="failed"?"Art failed: "+art.error:art?.state==="generating"?"Generating…":c?"Illustration pending":"Planned panel","comic50-placeholder"));cell.append(stage);const words=el("span",undefined,"comic50-panel-text");if(c){if(panel.narration)words.append(el("small",panel.narration));for(const l of panel.dialogue)words.append(el("span",l.speaker+": "+l.text));if(!panel.narration&&!panel.dialogue.length)words.append(el("small",panel.action))}else words.append(el("small",panel.action));cell.append(words);grid.append(cell)}
 page.append(grid,el("p","ANTHOS · "+String(d).padStart(2,"0"),"comic50-page-footer"));canvas.append(page);
 const film=el("div",undefined,"comic50-film");for(const pp of panels){const ai=w.art[d+":"+pp.panelNo],b=selectBtn("Panel "+pp.panelNo,()=>choosePanel(pp.panelNo),pp.panelNo===activePanel);if(ai?.state==="ready")b.prepend(imageNode(d,pp,ai));film.append(b)}canvas.append(film);layout.append(canvas);
 const inspector=el("aside",undefined,"comic50-inspector");inspector.append(el("h4","Panel "+String(activePanel).padStart(2,"0")+" · Inspector"));
 const tabs=el("div",undefined,"comic50-tabs");for(const [key,title] of [["dialogue","Dialogue"],["artwork","Artwork"],["audit","Audit"]])tabs.append(selectBtn(title,()=>tab(key),activeTab===key));inspector.append(tabs);
 if(!c){inspector.append(el("p",plan.dramaticEvent),el("p",plan.consequence),el("p",p?.action),btn("Write this chapter",()=>run("write",{day:d}),d>1&&!w.chapters[d-1]));}
 else if(p){
 if(activeTab==="dialogue"){const inputs={};for(const [key,title] of [["action","Visible action"],["narration","Narration"],["visualBrief","Visual direction"],["altText","Accessibility text"]]){const label=el("label",title),input=el("textarea");input.value=p[key];input.rows=2;label.append(input);inspector.append(label);inputs[key]=input}const dlg=el("textarea"),dl=el("label","Dialogue · one Speaker: text per line");dlg.value=p.dialogue.map(l=>l.speaker+": "+l.text).join("\n");dlg.rows=5;dl.append(dlg);inspector.append(dl,btn("Save panel revision",()=>{if(!confirm("Save this panel? Its illustration and dependent audits will be invalidated."))return;const dialogue=dlg.value.split("\n").filter(l=>l.trim()).map(l=>{const n=l.indexOf(":");return {speaker:n>0?l.slice(0,n).trim():"",text:n>0?l.slice(n+1).trim():""}});run("edit-panel",{day:d,panelNo:p.panelNo,panel:{...Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value])),dialogue}})}))}
 if(activeTab==="artwork"){inspector.append(el("p",p.visualBrief),el("p",img?.state==="failed"?"Provider / storage error: "+img.error:img?.state||"Not generated"));if(img?.state==="ready")inspector.append(imageNode(d,p,img));inspector.append(el("p","Illustration is a draft until the full episode is audited and reviewed.","comic50-hint"))}
 if(activeTab==="audit"){inspector.append(el("p","Sophia: "+c.sophiaNote),el("p","Commitment: "+c.commitmentPrompt));if(a){inspector.append(el("p",a.issues.length?a.issues.join(" · "):"Structural audit passed"));for(const e of a.report.evidence.filter(e=>e.panelNo===p.panelNo))inspector.append(el("p",e.skillId+" · "+e.character+" · "+e.alignment+" · "+e.quote+" — "+e.rationale,"comic50-evidence"));for(const v of [...a.report.criticalIssues,...a.report.revisionNotes])inspector.append(el("p",v));for(const q of a.report.questions)inspector.append(el("p",q.statement+" — "+(q.correctAnswer?"True":"False")+" · "+q.rationale));inspector.append(el("p","Reflection: "+a.report.reflectionPrompt))}else inspector.append(el("p","Independent audit not yet run."))}
 const actions=el("div",undefined,"comic50-inspector-actions");actions.append(btn(img?.state==="failed"?"Retry panel artwork":img?.state==="ready"?"Artwork saved":"Generate panel artwork",()=>{activeTab="artwork";run("art",{day:d,panelNo:p.panelNo})},img?.state==="ready"),btn("Generate this chapter's artwork",()=>runBatch("art",d)),btn("Run chapter audit",()=>{activeTab="audit";run("audit",{day:d})}),btn("Rewrite chapter",()=>{if(confirm("Replace this chapter and invalidate its art?"))run("write",{day:d})},Object.keys(w.chapters).some(k=>Number(k)>d)));inspector.append(actions);
 if(img?.state==="failed")inspector.append(el("p","Error: "+img.error,"comic50-error"));
 }
 layout.append(inspector);area.append(layout);
}
async function runBatch(mode,onlyDay=null){
 if(busy||batch||!work)return;
 const token=generation,id=work.id;
 if(mode==="art"){const pending=Object.values(work.state.chapters).filter(c=>!onlyDay||c.day===onlyDay).reduce((n,c)=>n+c.panels.filter(p=>work.state.art[c.day+":"+p.panelNo]?.state!=="ready").length,0);
 if(!pending){say("No missing illustrations in the written chapters.");return}
 if(!confirm("Request up to "+pending+" new illustrations using the configured image provider? Retries may also be charged. Keep this workspace open; stop after any failure."))return}
 batch=true;cancelBatch=false;render();let stopped=false;
 try{
 for(let day=onlyDay||1;day<=(onlyDay||7);day++){
  if(cancelBatch||token!==generation||work?.id!==id){stopped=true;break}
  if(mode==="script"){
   if(!work.state.chapters[day]&&!await run("write",{day},true)){stopped=true;break}
   if(token!==generation||cancelBatch){stopped=true;break}
   if(!work.state.audits[day]&&!await run("audit",{day},true)){stopped=true;break}
   if(work.state.audits[day]?.issues.length){say("Day "+day+" has audit issues. Correct it before continuing.");stopped=true;break}
  }else{
   const chapter=work.state.chapters[day];
   if(!chapter)continue;
   for(const p of chapter.panels){if(cancelBatch||token!==generation||work?.id!==id){stopped=true;break}
    activeDay=day;activePanel=p.panelNo;activeTab="artwork";if(work.state.art[day+":"+p.panelNo]?.state!=="ready"&&!await run("art",{day,panelNo:p.panelNo},true)){stopped=true;break}
   }
   if(stopped)break;
  }
 }
 if(!stopped&&token===generation)say(mode==="script"?"Seven days written and independently audited. Review before requesting artwork.":"All requested illustrations saved. Inspect the actual panels and score the edition.");
 }finally{batch=false;render();if(token!==generation)refresh()}
}
function init(){if(!host())return;
 $("comic50Refresh").onclick=refresh;
 $("comic50Create").onclick=async()=>{if(!selected)return;const id=selected.id;const data=await requestSource(id).catch(e=>{say(e.message);return null});if(!data||selected?.id!==id)return;if(!confirm("Generate a new draft using the currently saved curriculum, not unsaved edits?"))return;const r=await run("create",{id,content_version:data.scenario.content_version});if(r)refresh()};
 $("comic50Picker").onchange=e=>{const id=e.target.value;if(id)run("read",{workspaceId:id});else{work=null;compilation=null;render()}};
 document.addEventListener("anthos-episode-selected",e=>{selected={id:e.detail.id};generation++;cancelBatch=true;work=null;compilation=null;activeDay=1;activePanel=1;activeTab="dialogue";reviewOpen=false;$("comic50Picker").replaceChildren(new Option("Choose a saved comic workspace",""));render();if(!busy)refresh()});
}
async function requestSource(id){const r=await fetch("/api/admin?view=episode-studio&id="+encodeURIComponent(id),{credentials:"same-origin",cache:"no-store"});if(!r.ok)throw Error("Could not load saved curriculum.");return r.json()}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();