// Extension of existing Episode Studio; no customer or legacy pilot changes.
(()=>{
"use strict";
const $=id=>document.getElementById(id),el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const staged=new Map();let studioSection="comic",researchData=null;
let sourceStatus=null,learningDigest=null,completionTask=null,compiledEdition=null;let selected=null,work=null,compilation=null,busy=false,generation=0,batch=false,cancelBatch=false,activeDay=1,activePanel=1,activeTab="dialogue",reviewOpen=false,activeRequest=null,canvasStatus="";
const keys=["skillAlignment","behavioralEvidence","dramatization","dialogue","illustration","assessment","continuity","resolution","usability"];
const labels=["Skill alignment (25%)","Behavioral evidence (15%)","Dramatization (15%)","Dialogue (10%)","Illustration (10%)","Assessment (10%)","Continuity (5%)","Resolution (5%)","Five-minute usability (5%)"];
const host=()=>$("comic50Workspace");
const say=s=>{canvasStatus=s;$("comic50Status").textContent=s;const x=$("comic51CanvasStatus");if(x)x.textContent=s};
const request=async(action,data)=>{const imported=action==="import-page",url=imported?"/api/admin?"+new URLSearchParams({view:"comic-page-import-51",id:data.workspaceId,day:String(data.day),revision:String(data.revision)}):"/api/admin";const res=await fetch(url,{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":imported?"image/jpeg":"application/json","x-threefold-admin":"1"},body:imported?data.blob:JSON.stringify({action:"comic-50-"+action,...data})});const result=await res.json().catch(()=>({error:"Invalid response"}));if(!res.ok||!result.ok)throw Error(result.error||"Comic action failed");return result};
function btn(t,fn,disabled=false){const b=el("button",t,"button");b.type="button";b.disabled=disabled||busy||batch;b.onclick=fn;return b}
async function run(action,data={},quiet=false){
 if(busy||!selected)return;busy=true;activeRequest={action,day:data.day};const token=generation;
 host().querySelectorAll("button,select").forEach(b=>{if(b.dataset.batchStop!=="1")b.disabled=true});
 say(action==="page"?"Generating and visually reviewing "+dayNames[data.day-1]+" comic page…":action==="import-page"?"Uploading "+dayNames[data.day-1]+" comic page…":"Working on "+action+"…");if(work)render();
 try{const r=await request(action,{...data,...(work&&action!=="create"&&action!=="list"&&action!=="read"?{workspaceId:work.id,revision:work.revision}:{})});if(token!==generation)return;
 if(r.workspace){work=r.workspace;compilation=r.compilation;sourceStatus=r.sourceStatus||sourceStatus;learningDigest=r.learningDigest||learningDigest;if(r.editionId)compiledEdition={id:r.editionId,digest:compilation.digest};else if(compiledEdition?.digest!==compilation.digest)compiledEdition=null;if(action==="edit-panels")staged.delete(data.day);render()}
 if(!quiet)say(r.editionId?"Compiled draft edition "+r.editionId+" · Not published":action==="import-page"?"Imported and saved · Review the artwork before approval.":action==="review-imported-page"?"Imported artwork review saved · Chapter audit and edition approval remain separate.":"Saved on server · "+action+" complete");return r;
 }catch(e){if(token===generation){if(action==="page"&&work){try{const saved=await request("read",{workspaceId:work.id});if(token===generation){work=saved.workspace;compilation=saved.compilation}}catch{}}say(e.message);render()}return null}
 finally{busy=false;activeRequest=null;if(token===generation)render();else refresh()}
}
async function refresh(){if(!selected||busy)return;const token=generation;const r=await run("list",{id:selected.id},true);if(!r||token!==generation)return;const picker=$("comic50Picker");const rows=[...r.workspaces].sort((a,b)=>Date.parse(b.updated_at)-Date.parse(a.updated_at));picker.replaceChildren(new Option("Choose a saved comic workspace",""));for(const w of rows)picker.append(new Option(new Date(w.updated_at).toLocaleString()+" · "+w.id.slice(0,8),w.id));if(work){picker.value=work.id;if(staged.size){say("Draft list refreshed. Save or discard staged panel edits before reloading.");return}const id=work.id;const loaded=await run("read",{workspaceId:id});if(token===generation&&loaded)say("Current saved workspace reloaded · Revision "+work.revision);}else if(rows.length){const id=rows[0].id;picker.value=id;const loaded=await run("read",{workspaceId:id});if(token===generation&&loaded)say("Latest saved workspace loaded. Choose another revision if needed.");}else say("No saved workspace. Create a new plan.");}
function reloadCurrent(){if(!work||busy||batch)return;if(staged.size&&!confirm("Discard unsaved panel edits and reload?"))return;staged.clear();return run("read",{workspaceId:work.id})}
function download(){const blob=new Blob([JSON.stringify({workspace:work,compilation},null,2)],{type:"application/json"});const url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download="anthos-comic-"+work.id+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
async function pilotRequest(action,body={}){const r=await fetch("/api/admin",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json","x-threefold-admin":"1"},body:JSON.stringify({action,...body})});const x=await r.json();if(!r.ok||!x.ok)throw Error(x.error||"Pilot action failed.");return x}
async function openComicPilot(){const slot=$("comicPilotLaunch");if(!slot)return;slot.replaceChildren(el("h3","5.2 · Start comic SMS pilot"),el("p","Uses this saved seven-page draft. Existing older SMS coaching for this couple will stop. No customer publication."));try{const [eligible,history]=await Promise.all([pilotRequest("episode-studio-sms-eligible"),pilotRequest("comic-pilot-list",{workspaceId:work.id})]);const select=el("select");select.append(new Option("Choose verified couple",""));for(const c of eligible.couples)select.append(new Option(c.label,c.husbandCustomerId));slot.append(select);const start=btn("Start Pilot",async()=>{if(!select.value||!confirm("Send the private pilot links to this verified, opted-in couple? Both spouses can see submitted answers. This replaces older Deep Dive texts."))return;start.disabled=true;try{const r=await pilotRequest("comic-pilot-start",{workspaceId:work.id,revision:work.revision,husbandCustomerId:select.value,confirmed:true});say(r.message+" Accepted: "+r.delivery.accepted+"; uncertain/failed: "+r.delivery.failed);await openComicPilot()}catch(e){say(e.message);start.disabled=false}},!eligible.enabled);slot.append(start);for(const p of history.pilots){const c=el("div",undefined,"comic50-inner");c.append(el("p",(p.active?"Active":p.pending?"Setup pending":"Closed")+" · "+new Date(p.created_at).toLocaleString()+" · "+p.members.map(m=>m.name+": "+m.progress+"/8, SMS "+m.delivery).join(" | ")));if(p.active||p.pending)c.append(btn("Stop pilot",async()=>{if(!confirm("Stop reminders and retire these links?"))return;try{await pilotRequest("comic-pilot-stop",{pilotId:p.id});await openComicPilot()}catch(e){say(e.message)}}));c.append(btn("View shared date ideas",async()=>{try{const x=await pilotRequest("comic-pilot-ideas",{pilotId:p.id});c.append(el("p",x.ideas.map(a=>a.name+": "+(a.ideas.join(" · ")||"No ideas yet")).join(" | ")))}catch(e){say(e.message)}}));slot.append(c)}}catch(e){slot.append(el("p",e.message,"comic50-error"))}}
const dayNames=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
function chooseDay(d){activeDay=d;activePanel=1;render()}
function choosePanel(n){activePanel=n;render()}
function tab(t){activeTab=t;render()}
function artUrl(d,n,img){return "/api/admin?view=comic-art-50&id="+encodeURIComponent(work.id)+"&day="+d+"&panel="+n+"&v="+encodeURIComponent(img.digest||"")}
function imageNode(d,p,img){const image=el("img");image.loading="lazy";image.alt=p.altText||"Comic panel "+p.panelNo;image.src=artUrl(d,p.panelNo,img);image.onerror=()=>{image.replaceWith(el("span","Artwork could not load. Reload draft.","comic50-placeholder"))};return image}
function selectBtn(t,fn,on){const b=btn(t,fn);b.classList.toggle("is-active",on);b.setAttribute("aria-pressed",String(on));return b}
function draftPanel(day,p){return staged.get(day)?.get(p.panelNo)||p}
function stagePanel(day,p){if(!staged.has(day))staged.set(day,new Map());staged.get(day).set(p.panelNo,p);const notice=$("comic54Pending");if(notice)notice.textContent=staged.get(day).size+" panel edit(s) staged · save before regenerating";}
async function saveStaged(day){const edits=[...(staged.get(day)||new Map())].map(([panelNo,panel])=>({panelNo,panel}));if(!edits.length)return true;return !!await run("edit-panels",{day,edits})}
function pendingImport(img){return img?.origin==="manual_upload"&&!!img.path&&["imported","stale"].includes(img.state)&&img.review?.safe!==true}
function pageDisplay(img){return pendingImport(img)||img?.path&&img.review?.safe===true&&["ready","needs_review","stale"].includes(img.state)?img:img?.previous?.review?.safe===true?img.previous:null}
async function preparePageUpload(file){
 if(!file||!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>25*1024*1024)throw Error("Choose a PNG, JPG or WebP image under 25 MB.");
 const url=URL.createObjectURL(file),image=new Image();
 try{
  image.src=url;await image.decode();const w=image.naturalWidth,h=image.naturalHeight;
  if(w<480||h<720||w>=h||w*h>50000000)throw Error("Choose a portrait comic page at least 480 × 720 pixels.");
  const scale=Math.min(1,1600/w,2400/h),canvas=el("canvas");canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
  if(canvas.width<480||canvas.height<720)throw Error("This page is too narrow. Use a standard portrait comic layout.");
  const ctx=canvas.getContext("2d");if(!ctx)throw Error("Image preparation is unavailable in this browser.");
  ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
  for(const quality of [.96,.92,.88,.82,.74]){const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",quality));if(blob?.type==="image/jpeg"&&blob.size<=3*1024*1024)return blob}
  throw Error("The image could not be reduced to the 3 MB storage limit.");
 }finally{URL.revokeObjectURL(url)}
}
function importPageButton(d,img){
 return btn(img?.path?"Replace with uploaded page":"Upload comic page",()=>{
  if(staged.get(d)?.size){say("Save the selected chapter's text changes before importing.");return}
  const id=work.id,revision=work.revision,token=generation,day=d;
  const file=el("input");file.type="file";file.accept="image/png,image/jpeg,image/webp";file.hidden=true;host().append(file);
  file.addEventListener("cancel",()=>file.remove(),{once:true});
  file.addEventListener("change",async()=>{
   const selectedFile=file.files?.[0];file.remove();if(!selectedFile)return;
   if(img?.path&&!confirm("Import a replacement for "+dayNames[day-1]+"? The previous reviewed artwork is retained, and the new image requires review."))return;
   try{
    say("Preparing the selected image…");const blob=await preparePageUpload(selectedFile);
    if(busy||batch||token!==generation||work?.id!==id||work.revision!==revision||activeDay!==day||staged.get(day)?.size){say("The selected chapter changed. Select your image again.");return}
    activeTab="artwork";await run("import-page",{day,blob});
   }catch(e){say(e.message||"Could not prepare the selected image.")}
  },{once:true});file.click();
 });
}
function manualPageReview(inspector,chapter,img,d){
 const box=el("section",undefined,"comic50-inner comic51-import-review");
 box.append(el("h4","Review imported artwork"),el("p","Compare the visible page to these exact lines and actions. This is a manual visual review, not an AI check. Leave the page unapproved if anything differs.","comic50-hint"));
 const checks=[],checked=(text)=>{const label=el("label"),input=el("input");input.type="checkbox";label.append(input,document.createTextNode(" "+text));box.append(label);checks.push(input);return input};
 const title=checked("The chapter title is correct."),layout=checked("All "+chapter.panels.length+" panels are present in reading order."),safe=checked("The artwork is appropriate and safe for the intended audience.");
 const panelChecks=chapter.panels.map(p=>{const lines=[p.narration,...p.dialogue.map(l=>l.speaker+": "+l.text)].filter(Boolean);box.append(el("strong","Panel "+p.panelNo),el("p",lines.join(" · ")||"No lettering."),el("p",p.action,"comic50-hint"));return [p.panelNo,checked("Every word, speaker, lettering and visible action matches this panel.")]});
 const approve=btn("Approve imported artwork",()=>{if(!checks.every(c=>c.checked)){say("Confirm each review item after inspecting the actual page.");return}run("review-imported-page",{day:d,digest:img.digest,titleCorrect:title.checked,layoutCorrect:layout.checked,safe:safe.checked,confirmedPanels:panelChecks.filter(([,c])=>c.checked).map(([n])=>n)})},true);
 for(const c of checks)c.addEventListener("change",()=>{approve.disabled=busy||batch||!checks.every(item=>item.checked)});box.append(approve);inspector.append(box);
}
function fullUrl(d,img){return "/api/admin?view=comic-page-51&id="+encodeURIComponent(work.id)+"&day="+d+"&v="+encodeURIComponent(img.digest)}
function cropPanel(d,n,img){const box=el("div",undefined,"comic54-crop"),image=el("img");image.src=fullUrl(d,img);image.alt="Magnified panel "+n+" (approximate grid crop)";box.style.setProperty("--col",String((n-1)%2));box.style.setProperty("--row",String(Math.floor((n-1)/2)));box.append(image);return box}
async function loadResearch(){if(researchData)return researchData;const base="/docs/anthos-5.0/sophia/";const [mapping,catalog,books]=await Promise.all(["SCENARIO-RESEARCH-MAP.json","RESEARCH-CANDIDATES.json","BOOKSHELF.json"].map(async name=>{const r=await fetch(base+name,{cache:"no-store"});if(!r.ok)throw Error("Research catalog unavailable");return r.json()}));researchData={mapping,catalog,books};return researchData}
function external(label,url){const a=el("a",label);a.href=url;a.target="_blank";a.rel="noopener noreferrer";return a}
function researchInspector(inspector,source,day){const slot=el("section",undefined,"comic54-research");slot.append(el("h4","Research & optional reading"),el("p","Editorial candidates only — no customer citations approved.","comic50-hint"));inspector.append(slot);loadResearch().then(({mapping,catalog,books})=>{if(!slot.isConnected)return;const m=mapping.scenarios.find(x=>x.scenarioId===source.scenarioId);for(const row of m?.skillCandidates||[]){slot.append(el("strong",row.skill));for(const id of row.freeTextCandidateIds||[]){const p=catalog.papers.find(x=>x.id===id);if(p?.access?.fullTextUrl){const item=el("p");item.append(external(p.title+" ("+p.year+") · free full text",p.access.fullTextUrl));slot.append(item,el("p",p.scope,"comic50-hint"))}}}const strand=source.primarySkill.startsWith("a-")?"Aron":source.primarySkill.startsWith("s-")?"Schnarch":"Gottman";const book=books.books.find(b=>b.strand===strand);if(book){slot.append(el("h4","Optional book candidate"),el("p",book.title+" — "+book.authors),external("Amazon affiliate link",book.affiliateUrl),el("p","As an Amazon Associate I earn from qualifying purchases.","comic50-hint"))}}).catch(e=>slot.append(el("p",e.message,"comic50-error")))}
async function statsView(slot){slot.append(el("h3","User Stats & Responses"),el("p","Private pilot participation; not a marriage-health score."));try{const x=await pilotRequest("comic-pilot-list",{workspaceId:work.id});if(!slot.isConnected)return;const members=x.pilots.flatMap(p=>p.members);const summary=el("div",undefined,"comic55-review-grid");for(const [label,value] of [["Recent pilots",x.pilots.length],["Participants",members.length],["Completed",members.filter(m=>m.progress>=8).length],["Both finished",x.pilots.filter(p=>p.members.length===2&&p.members.every(m=>m.progress>=8)).length]]){const m=el("div",undefined,"comic55-metric");m.append(el("strong",String(value)),el("small",label));summary.append(m)}slot.append(summary,el("p",x.pilots.length+" recent pilots · "+members.length+" participants · "+members.filter(m=>m.progress>=8).length+" completed"),el("p","Reading time and retention events are not instrumented. No estimated analytics shown.","comic50-hint"));for(const p of x.pilots){const c=el("div",undefined,"comic50-inner");c.append(el("p",(p.active?"Active":"Closed")+" · "+new Date(p.created_at).toLocaleString()));for(const [i,m] of p.members.entries())c.append(el("p","Participant "+(i+1)+": "+m.progress+"/8 · SMS "+m.delivery));c.append(btn("View shared date ideas",async()=>{try{const x=await pilotRequest("comic-pilot-ideas",{pilotId:p.id});c.append(el("p",x.ideas.map(a=>a.name+": "+(a.ideas.join(" · ")||"No ideas yet")).join(" | ")))}catch(e){say(e.message)}}));slot.append(c)}}catch(e){slot.append(el("p",e.message,"comic50-error"))}}
function reviewIssueLabel(code){
 const match=/^(AUDIT_REQUIRED|PAGE_ART_REQUIRED|MISSING_DAY)_(\d)$/.exec(code);
 if(match)return (dayNames[Number(match[2])-1]||"Chapter "+match[2])+": "+({AUDIT_REQUIRED:"chapter audit needs attention",PAGE_ART_REQUIRED:"comic artwork needs review",MISSING_DAY:"script not written"}[match[1]]);
 if(code==="PRIMARY_DEMONSTRATED")return "Primary skill needs an accepted demonstration.";
 if(code.startsWith("SUPPORTING_"))return "Supporting skill evidence missing: "+code.slice(11);
 if(code==="V54_RESEARCH_AND_DELIVERY_CERTIFICATION_PENDING"||code==="EDITORIAL_LEARNING_INTEGRATION_PENDING")return "Sophia’s research and customer-learning integration are not yet certified.";
 return code;
}
function goSection(key){document.querySelector('.episode-side-tab[data-panel="'+key+'"]')?.click()}
function revealTask(key){completionTask=completionTask===key?null:key;render();if(completionTask)document.getElementById("comic56-resolution")?.scrollIntoView({block:"nearest",behavior:"smooth"})}
function detailText(value){return value===null||value===undefined||value===""?"Not specified":typeof value==="string"?value:JSON.stringify(value,null,2)}
function renderResolution(box,w,task){
 const panel=el("section",undefined,"comic56-resolution");panel.id="comic56-resolution";
 const p=w.editorialLearning,ready=compilation.readyForHumanReview&&sourceStatus?.matches===true;
 const close=btn("Close details",()=>revealTask(task));panel.append(close);
 if(task==="sync"){
  const rec=w.draft.curriculumReconciliation,original=w.draft.originalCurriculum?.curriculumVersion??w.draft.curriculum.curriculumVersion;
  panel.append(el("h4","Curriculum synchronization"),el("p","Generation curriculum v"+original+" · Current saved curriculum v"+(sourceStatus?.version??"unknown")));
  if(sourceStatus?.matches){
   panel.append(el("strong","✓ Synchronized — no action required"));
   for(const finding of rec?.findings||[])panel.append(el("p",finding));
   if(rec)panel.append(el("p","Original generation snapshot retained. Existing scripts, artwork and audit records were not rewritten. This is not final human certification.","comic50-hint"));
  }else{
   panel.append(el("p",sourceStatus?.reason||"Reload to retrieve the current curriculum comparison."));
   const names={premise:"Story premise",learningObjective:"Learning objective",jackExample:"Jack’s perspective",jillExample:"Jill’s perspective",jackMotivation:"Jack’s motivation",jillMotivation:"Jill’s motivation",sceneSetting:"Setting and chronology",sceneTrigger:"Opening situation",closureCriteria:"Ending criteria",reflectionPrompt:"Reflection",researchNotes:"Research guidance",tone:"Creative tone",boundaries:"Relationship boundaries"};
   const changes=sourceStatus?.changes||[],technical=changes.filter(c=>!names[c.field]),editorial=changes.filter(c=>names[c.field]);
   panel.append(el("p",editorial.length+" editorial fields changed · "+technical.length+" configuration fields changed. Review the story implications, not the raw settings."));
   for(const change of editorial){const item=el("div",undefined,"comic56-source");item.append(el("strong",names[change.field]),el("p",detailText(change.after)));const previous=el("details");previous.append(el("summary","Previous guidance"),el("p",detailText(change.before)));item.append(previous);panel.append(item)}
   if(technical.length){const advanced=el("details");advanced.append(el("summary","Technical configuration details ("+technical.length+")"));for(const change of technical){const d=el("details"),grid=el("div",undefined,"comic56-diff");d.append(el("summary",change.field));for(const [label,val] of [["Original",change.before],["Current",change.after]]){const part=el("div");part.append(el("strong",label),el("pre",detailText(val)));grid.append(part)}d.append(grid);advanced.append(d)}panel.append(advanced)}
   if(sourceStatus?.canReconcile){const check=el("input");check.type="checkbox";const label=el("label"," I confirm the finished story still reflects the revised guidance, assigned skills and boundaries.");label.prepend(check);panel.append(label,btn("Synchronize saved curriculum",()=>{if(!check.checked){say("Confirm the story alignment first.");return}run("reconcile-curriculum",{confirmed:true,currentDigest:sourceStatus.digest})},!!staged.size),el("p","No script or artwork regeneration. Original generation snapshot is retained; affected approvals are reset.","comic50-hint"))}
   else panel.append(el("p","Engineering review required. Do not change the story just to clear this check."));
  }
 }else if(task==="learning"||task==="delivery"){
  const approved=p?.humanApproval===true&&!!learningDigest&&p.researchApproval?.digest===learningDigest;
  panel.append(el("h4","Sophia · research and learning"));
  if(p){
   panel.append(el("p",approved?"✓ Research approval saved. No further source review is required for this revision.":"Review the saved sources and confirm their claims. Your authenticated studio session records the approval.",approved?"comic56-done":"comic50-hint"));
   if(approved)panel.append(el("p","Approved by "+p.researchApproval.reviewer+" · "+new Date(p.researchApproval.approvedAt).toLocaleString(),"comic50-hint"));
   const sources=el("details");sources.open=!approved&&task==="learning";sources.append(el("summary",(p.sources||[]).length+" research sources"));const checks=[];
   for(const src of p.sources||[]){const row=el("div",undefined,"comic56-source"),c=el("input");c.type="checkbox";c.checked=approved;c.disabled=approved;const l=el("label"," Reviewed this source and its claim");l.prepend(c);checks.push([src.id,c]);row.append(el("strong",src.title),el("p",src.authors||""),el("p",src.claim||""),el("p",src.limit||"Review source scope."));if(typeof src.url==="string"&&src.url.startsWith("https://"))row.append(external("Open free research source",src.url));row.append(l);sources.append(row)}panel.append(sources);
   if(!approved){const message=el("p","","comic50-hint");const save=btn("Approve reviewed research",()=>{if(!checks.every(([,c])=>c.checked)){message.textContent="Review all sources before approving.";return}run("approve-research",{confirmed:true,packetDigest:learningDigest,sourceIds:checks.map(([id])=>id)})},!sourceStatus?.matches||!learningDigest||!checks.length||!!staged.size);panel.append(save,message)}
   if(p.delivery?.reflection||p.reflection)panel.append(el("h4","Saturday reflection"),el("p",p.delivery?.reflection||p.reflection));
   if(p.delivery){panel.append(el("h4","Customer activities"));const questions=p.delivery.questions||{};for(const day of [1,2,3,4,5,6,7,8]){const q=questions[day],row=el("div",undefined,"comic56-activity");row.append(el("strong",day===8?"Saturday · Sophia reflection":dayNames[day-1]+" · chapter "+day));row.append(el("p",q?(q.kind==="thought"?"True / false · ":q.kind==="idea"?"Optional written response · ":"")+q.text:"Comic only · no question"));if(q?.kind==="thought")row.append(el("p","Answer: "+(q.answer===true?"True":"False")+(q.feedback?" — "+q.feedback:""),"comic50-hint"));panel.append(row)}if(p.delivery.sharing)panel.append(el("p",p.delivery.sharing,"comic50-hint"))}
   panel.append(el("p",compilation.readerReady?"Approved activities, source references and reflection connected to the reader snapshot. No further editorial action required.":"Engineering pending: saved learning package has not passed reader validation.","comic56-wait"));
  }else panel.append(el("p","No saved episode-specific learning package."));
  panel.append(btn("Open Sophia & Learning",()=>goSection("sophia")));
 }else if(task==="paraclete"){
  panel.append(el("h4","Paraclete · shared responses"),el("p",p?.delivery?.paraclete||p?.paraclete||"No edition-specific planning instructions saved."),btn("Open user stats & shared date ideas",()=>goSection("stats")),el("p","The automatic handoff to the planner is not yet implemented or certified. Viewing responses does not mark it complete."));
 }else if(task==="human"){
  panel.append(el("h4","Human editorial review"),el("p",ready?"The scoring form below records approval against the exact edition digest.":"The review form is locked until curriculum and learning integration checks pass."));
  if(ready)panel.append(btn("Go to review form",()=>document.getElementById("comic56-human-form")?.scrollIntoView({block:"start",behavior:"smooth"})));else panel.append(btn("Review remaining checks",()=>document.querySelector(".comic55-review")?.scrollIntoView({block:"nearest"})));
 }else if(task==="compile"){
  const can=ready&&w.review?.accepted&&w.review.digest===compilation.digest;panel.append(el("h4","Compile episode"),el("p",compiledEdition?"Compiled draft edition "+compiledEdition.id:"Compilation creates a library draft, not public publication."),btn("Compile approved edition",()=>run("compile"),!can),el("p",can?"Exact-edition approval recorded.":"Complete technical checks and human certification first."));
 }
 box.append(panel);
}
function renderCompletion(area,w){
 const p=w.editorialLearning,issues=compilation.issues||[],contentIssues=issues.filter(x=>!["V54_RESEARCH_AND_DELIVERY_CERTIFICATION_PENDING","EDITORIAL_LEARNING_INTEGRATION_PENDING","PARACLETE_PLANNER_CERTIFICATION_PENDING"].includes(x)),synced=sourceStatus?.matches===true;
 const box=el("section",undefined,"comic56-completion"),header=el("div",undefined,"comic56-completion-head");header.append(el("h3","Finish this episode"),btn("Reload latest server data",reloadCurrent));box.append(header,el("p","Saved workspace revision "+work.revision+" · "+(work.updated_at?new Date(work.updated_at).toLocaleString():"Current server response"),"comic50-hint"));
 const rows=[
 ["Comic production",Object.keys(w.chapters).length===7&&compilation.images===7,"Seven scripts and seven current full-page illustrations.","Open comic",()=>goSection("comic")],
 ["Chapter audits & skill coverage",Object.keys(w.chapters).length===7&&!contentIssues.some(x=>/AUDIT_REQUIRED|PRIMARY_DEMONSTRATED|SUPPORTING_|MISSING_DAY|^\d:/.test(x)),"Review actual chapter audit and skill evidence.","Open audits",()=>goSection("sophia")],
 ["Curriculum synchronization",synced,sourceStatus?("Generation curriculum v"+(w.draft.originalCurriculum?.curriculumVersion??w.draft.curriculum.curriculumVersion)+" · current saved v"+sourceStatus.version+(synced?" · matched":" · compare changes and confirm")):"Current curriculum comparison unavailable.","Compare & synchronize",()=>revealTask("sync")],
 ["Sophia · research approval",p?.humanApproval===true&&!!learningDigest&&p.researchApproval?.digest===learningDigest,p?.humanApproval&&p.researchApproval?.digest===learningDigest?"All saved sources approved.":"Review saved source claims.","Review research",()=>revealTask("learning")],
 ["Sophia · customer reader",compilation.readerReady===true,compilation.readerReady?"Approved edition mapped to the customer reader; all seven pages current.":"Engineering pending — saved activities and reflection have not passed reader validation.","View activities",()=>revealTask("delivery")],
 ["Paraclete handoff",false,"Automatic edition-specific handoff has not been certified.","View handoff",()=>revealTask("paraclete")],
 ["Human editorial review",w.review?.accepted===true&&w.review.digest===compilation.digest,"Human approval of the exact completed edition is required.","Review & approve",()=>revealTask("human")],
 ["Compile episode",!!compiledEdition,"Compile only after technical checks and human review.","Compile details",()=>revealTask("compile")]];
 for(const [label,ok,detail,action,fn] of rows){const row=el("div",undefined,"comic56-task");const mark=el("span",ok?"✓":"○",ok?"comic56-done":"comic56-wait");const body=el("div");body.append(el("strong",label),el("p",detail));row.append(mark,body,btn(ok?"Complete":"Pending",fn),btn(action,fn));box.append(row)}
 if(completionTask)renderResolution(box,w,completionTask);area.append(box);
}
function render(){
 const area=$("comic50Content");if(!area)return;area.replaceChildren();
 $("comic50Create").disabled=busy||batch||!selected;$("comic50Refresh").disabled=busy||batch||!selected;$("comic50Picker").disabled=busy||batch;
 if(!work){document.dispatchEvent(new CustomEvent("anthos-comic-summary",{detail:null}));area.append(el("p","Select a saved comic workspace to continue.","comic50-hint"));return}const w=work.state,read=w.draft.plan,source=w.draft.curriculum;
 document.dispatchEvent(new CustomEvent("anthos-comic-summary",{detail:{scenarioId:source.scenarioId,chapters:Object.keys(w.chapters).length,pages:compilation?.images??0,audits:Object.values(w.audits||{}).filter(a=>Array.isArray(a.issues)&&a.issues.length===0).length,titles:read.chapters.map(c=>c.title),ready:!!compilation?.readyForHumanReview}}));
 const plan=read.chapters[activeDay-1];if(!plan){activeDay=1;return render()}
 const d=activeDay,c=w.chapters[d],a=w.audits[d],panels=c?.panels||plan.panels;
 if(!panels.some(p=>p.panelNo===activePanel))activePanel=panels[0]?.panelNo||1;
 const p=draftPanel(d,panels.find(p=>p.panelNo===activePanel)),img=w.pageArt?.[d],display=pageDisplay(img);
 const dayArt=img?.state==="ready"?1:0,total=7;
 const title=el("header",undefined,"comic50-title");title.append(el("h2",read.title),el("p",source.mode+" · Curriculum v"+source.curriculumVersion+" · Revision "+work.revision));area.append(title);
 const status=el("div",undefined,"comic50-banner");status.append(el("span",Object.keys(w.chapters).length+"/7 chapters written · "+compilation.images+"/"+total+" comic pages · Draft production"),el("span","Customer publication locked"));area.append(status);
 const controls=el("div",undefined,"comic50-controls");controls.append(btn("Reload draft",reloadCurrent),btn("Write & audit week",()=>runBatch("script")),btn("Generate missing pages",()=>runBatch("art")),btn("Export draft",download),btn(host().classList.contains("comic50-expanded")?"Exit expanded view":"Expand editor",()=>{host().classList.toggle("comic50-expanded");render()}));
 if(batch){const stop=el("button","Stop after current request","button");stop.type="button";stop.dataset.batchStop="1";stop.onclick=()=>{cancelBatch=true;say("Will stop after the active request.")};controls.append(stop)}if(studioSection==="comic")area.append(controls);const pilotSlot=el("section",undefined,"comic50-inner");pilotSlot.id="comicPilotLaunch";area.append(pilotSlot);
 if(studioSection==="stats"){statsView(pilotSlot);return}
 if(studioSection==="certify"){renderCompletion(area,w);const reviewGrid=el("div",undefined,"comic55-review-grid");for(const [title,value] of [["Written chapters",Object.keys(w.chapters).length+"/7"],["Current comic pages",compilation.images+"/7"],["Passing chapter audits",Object.values(w.audits||{}).filter(a=>a.issues.length===0).length+"/7"],["Human review",w.review?(w.review.accepted?"Recorded acceptance":"Revision required"):"Not recorded"]]){const box=el("div",undefined,"comic55-metric");box.append(el("strong",value),el("small",title));reviewGrid.append(box)}area.append(reviewGrid);pilotSlot.append(el("h3","Private pilot"),el("p","Separate from public certification. Existing eligibility and consent checks still apply."),btn("Start Pilot",openComicPilot));}
 if(reviewOpen||studioSection==="certify"){
 const review=el("section",undefined,"comic55-review");review.append(el("h3","Final review checklist"),el("p",compilation.readyForHumanReview?"Structural checks passed. Human review is still required.":"Publication remains locked; resolve the checks below."));const issues=el("ul");for(const issue of compilation.issues||[])issues.append(el("li",reviewIssueLabel(issue)));if(sourceStatus?.matches!==true)issues.append(el("li","Curriculum reconciliation must be completed before review or compilation."));review.append(issues);area.append(review);
 if(w.review){area.append(el("p","Recorded human score: "+w.review.score+"/100 · "+(w.review.accepted?"Editorially accepted":"Revision required")+" · Not published."));if(w.review.accepted&&compilation.readyForHumanReview&&sourceStatus?.matches===true)area.append(btn("Compile reviewed edition into library draft",()=>run("compile")))}
  if(compilation.readyForHumanReview&&sourceStatus?.matches===true){const form=el("div",undefined,"comic50-inner"),reviewer=el("input"),notes=el("textarea"),confirmBox=el("input");form.id="comic56-human-form";reviewer.placeholder="Human reviewer name";notes.placeholder="Review findings and any unresolved concerns";confirmBox.type="checkbox";form.append(el("p","Exact edition digest: "+compilation.digest),el("label","Reviewer"),reviewer,el("label","Findings"),notes);const scores={};keys.forEach((k,i)=>{const label=el("label",labels[i]),s=el("select");s.append(new Option("Not scored",""));for(let n=0;n<=10;n++)s.append(new Option(String(n),String(n)));label.append(s);form.append(label);scores[k]=s});const consent=el("label","I personally reviewed every panel, question, skill code and the actual illustrations.");consent.prepend(confirmBox);form.append(consent,btn("Record exact-edition human review",()=>{if(!confirmBox.checked||!reviewer.value.trim()||!notes.value.trim()||keys.some(k=>scores[k].value==="")){say("Complete all review fields.");return}run("review",{review:{digest:compilation.digest,reviewer:reviewer.value,notes:notes.value,confirmed:true,scores:Object.fromEntries(keys.map(k=>[k,Number(scores[k].value)]))}})}));area.append(form)}
 return;
 }
 const layout=el("div",undefined,"comic50-editor");
 const side=el("aside",undefined,"comic50-sidebar");side.append(el("h4","WEEKLY CHAPTERS"));
 for(const dp of read.chapters){const cc=w.chapters[dp.day],aa=w.audits[dp.day],count=w.pageArt?.[dp.day]?.state==="ready"?1:0;const b=selectBtn("",()=>chooseDay(dp.day),dp.day===d);b.classList.add("comic50-day-choice");b.append(el("span",String(dp.day),"comic50-day-num"));const words=el("span");words.append(el("strong",dayNames[dp.day-1]),el("small",cc?cc.title:dp.title),el("small","Script "+(cc?"✓":"○")+"  ·  Page "+(count?"✓":w.pageArt?.[dp.day]?.path?"!":"○")+"  ·  Audit "+(aa?(aa.issues.length?"!":"✓"):"○"),"comic54-day-status"));b.append(words);side.append(b)}
 side.append(el("p","One finished page per day. Panel scripts and audits remain editable.","comic50-hint"));layout.append(side);
 const canvas=el("section",undefined,"comic50-canvas");canvas.setAttribute("aria-label","Comic canvas");const bar=el("div",undefined,"comic50-canvas-bar");bar.append(el("strong",dayNames[d-1]+" · "+(c?.title||plan.title).replace(new RegExp("^"+dayNames[d-1]+":\\s*","i"),"")),el("span","Page "+d+" / 7"));canvas.append(bar);
 const progress=el("p",canvasStatus,"comic51-canvas-status");progress.id="comic51CanvasStatus";progress.setAttribute("role","status");canvas.append(progress);
 if(c){const importRow=el("div",undefined,"comic51-import-controls");importRow.append(importPageButton(d,img),el("small","PNG, JPG or WebP · no AI generation","comic50-hint"));canvas.append(importRow)}
 const spread=el("div",undefined,"comic51-spread");
 const script=el("section",undefined,"comic51-script-page");script.append(el("p","SCRIPT · "+dayNames[d-1].toUpperCase(),"comic50-kicker"),el("h3",c?.title||plan.title));
 const grid=el("div",undefined,"comic50-grid");
 for(const original of panels){const pp=draftPanel(d,original);const cell=selectBtn("",()=>{activePanel=pp.panelNo;activeTab="dialogue";render()},pp.panelNo===activePanel);cell.classList.add("comic50-cell","comic51-script-cell");cell.append(el("span","PANEL "+pp.panelNo,"comic51-script-number"));if(c){if(pp.narration)cell.append(el("span",pp.narration,"comic51-script-caption"));for(const l of pp.dialogue)cell.append(el("span",l.speaker+": "+l.text,"comic51-script-dialogue"));if(!pp.dialogue.length&&!pp.narration)cell.append(el("span",pp.action,"comic51-script-caption"))}else cell.append(el("span",pp.action,"comic51-script-caption"));grid.append(cell)}script.append(grid);if(!display)spread.append(script);
 const page=el("div",undefined,"comic50-page");
 if(display){
  const image=el("img");image.className="comic51-full-page";image.alt=dayNames[d-1]+": "+c.title+" — finished comic page";image.src=fullUrl(d,display);image.onerror=()=>say("Could not load stored comic page. Reload draft.");const sheet=el("div",undefined,"comic54-sheet");sheet.append(image);const overlay=el("div",undefined,"comic54-overlay");for(const pp of panels){const b=selectBtn("Panel "+pp.panelNo,()=>{activePanel=pp.panelNo;render()},pp.panelNo===activePanel);b.setAttribute("aria-label","Inspect panel "+pp.panelNo);overlay.append(b)}sheet.append(overlay);page.append(sheet);
 }else{
  page.append(el("p",dayNames[d-1].toUpperCase()+" · CHAPTER "+String(d).padStart(2,"0"),"comic50-kicker"),el("h3",c?.title||plan.title));
  const placeholder=el("div",undefined,"comic51-page-placeholder");placeholder.append(el("strong",activeRequest?.action==="page"&&activeRequest.day===d?"Generating and reviewing full page…":img?.state==="failed"?"Page generation failed: "+img.error:img?.state==="generating"?"Generating full comic page…":"Full comic page not generated"),el("p",c?"Your existing script is ready for a single illustrated page.":"Write this chapter first."));
  if(c)placeholder.append(btn("Generate full comic page",()=>{activeTab="artwork";run("page",{day:d})}));page.append(placeholder);
 }
 if(img?.state==="needs_review")page.append(el("p","Draft candidate · visual review needs corrections","comic50-error"));
 if(pendingImport(img))page.append(el("p",img.state==="stale"?"Imported draft · script changed; reimport before reviewing.":"Imported draft · manual review required. Not customer-facing.","comic54-warning"));
 if(display)spread.append(page);else if(c)spread.append(page);if(img?.state==="stale"||display&&img?.state==="failed"||display&&img?.state==="generating")spread.append(el("p","Previous artwork · not current with the script or generation attempt.","comic54-warning"));canvas.append(spread);layout.append(canvas);
 const inspector=el("aside",undefined,"comic50-inspector");inspector.append(el("h4","Panel "+String(activePanel).padStart(2,"0")+" · Inspector"));
 const tabs=el("div",undefined,"comic50-tabs");for(const [key,title] of [["dialogue","Dialogue"],["artwork","Artwork"],["audit","Sophia"]])tabs.append(selectBtn(title,()=>tab(key),activeTab===key));inspector.append(tabs);
 if(!c){inspector.append(el("p",plan.dramaticEvent),el("p",plan.consequence),el("p",p?.action),btn("Write this chapter",()=>run("write",{day:d}),d>1&&!w.chapters[d-1]));}
 else if(p){
 if(display)inspector.append(cropPanel(d,activePanel,display),el("p","Selected panel · approximate crop","comic50-hint"));
 if(activeTab==="dialogue"){const inputs={};for(const [key,title] of [["action","Visible action"],["narration","Narration"],["visualBrief","Visual direction"],["altText","Accessibility text"]]){const label=el("label",title),input=el("textarea");input.value=p[key];input.rows=2;label.append(input);inspector.append(label);inputs[key]=input}const dlg=el("textarea"),dl=el("label","Dialogue · one Speaker: text per line");dlg.value=p.dialogue.map(l=>l.speaker+": "+l.text).join("\n");dlg.rows=5;dl.append(dlg);inspector.append(dl);const stage=()=>{const dialogue=dlg.value.split("\n").filter(l=>l.trim()).map(l=>{const n=l.indexOf(":");return {speaker:n>0?l.slice(0,n).trim():"",text:n>0?l.slice(n+1).trim():""}});stagePanel(d,{panelNo:p.panelNo,...Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value])),dialogue})};for(const input of [...Object.values(inputs),dlg])input.addEventListener("input",stage);
 const notice=el("p",staged.get(d)?.size?staged.get(d).size+" panel edit(s) staged · save before regenerating":"Edit any panel, then select another. Save all staged edits together.","comic50-hint");notice.id="comic54Pending";inspector.append(notice,btn("Save page text changes",()=>saveStaged(d),false));
 const why=el("section",undefined,"comic54-research");why.append(el("h4","Why this panel was planned"),el("p","Original plan: "+(plan.panels[p.panelNo-1]?.action||"")),el("p","Visual beat: "+(plan.panels[p.panelNo-1]?.visualBeat||"")),el("p","Chapter consequence: "+plan.consequence));if(plan.jackDisposition)why.append(el("p","Jack: "+plan.jackDisposition+" · "+plan.jackChoice),el("p","Jill: "+plan.jillDisposition+" · "+plan.jillChoice));for(const o of (plan.opportunities||[]).filter(o=>o.panelNo===p.panelNo))why.append(el("p",o.skillId+" · planned "+o.alignment+" · "+o.plannedBehavior));inspector.append(why)}

 if(activeTab==="artwork"){inspector.append(el("h4","Full-page artwork"),el("p","Import a finished portrait PNG, JPG or WebP. No image generation request is made."),el("p",img?.state==="failed"?"Provider / storage error: "+img.error:img?.state==="imported"?"Imported · awaiting manual review":img?.state||"Not generated"));if(img?.issues?.length&&!pendingImport(img))inspector.append(el("p",img.issues.join(" · "),"comic50-error"));for(const note of img?.review?.issues||[])inspector.append(el("p",note));if(img?.origin==="manual_upload"&&img.reviewMethod==="human_attestation")inspector.append(el("p","Manually reviewed · "+new Date(img.reviewedAt).toLocaleString(),"comic50-hint"));if(img?.state==="imported"&&pendingImport(img))manualPageReview(inspector,c,img,d);inspector.append(el("p","Artwork review, curriculum audit and final editorial approval are separate.","comic50-hint"))}
 if(activeTab==="audit"){inspector.append(el("p","Sophia: "+c.sophiaNote),el("p","Commitment: "+c.commitmentPrompt));if(a){inspector.append(el("p",a.issues.length?a.issues.join(" · "):"Structural audit passed"));for(const e of a.report.evidence.filter(e=>e.panelNo===p.panelNo))inspector.append(el("p",e.skillId+" · "+e.character+" · "+e.alignment+" · "+e.quote+" — "+e.rationale,"comic50-evidence"));for(const e of a.report.choiceEvidence||[])if(e.panelNo===p.panelNo)inspector.append(el("p",e.character+" · "+e.disposition+" · "+e.quote+" — "+e.reason+"; consequence: "+e.consequence,"comic50-evidence"));for(const v of [...a.report.criticalIssues,...a.report.revisionNotes])inspector.append(el("p",v));for(const q of a.report.questions)inspector.append(el("p",q.skillId+" · "+q.statement+" — "+(q.correctAnswer?"True":"False")+" · "+q.rationale));inspector.append(el("p","Reflection: "+a.report.reflectionPrompt))}else inspector.append(el("p","Independent audit not yet run."));inspector.append(el("p","Audit questions above are an internal question bank, not necessarily customer prompts.","comic50-hint"));const pilotPrompts=source.primarySkill==="a-new"&&read.title==="The Romance We Haven't Invented Yet"?{2:"T/F: Trying something new together means we have to give up the traditions we already love.",4:"Written: What is something you would enjoy trying together, even if neither of you is good at it yet?",7:"Final reflection: What familiar tradition would you like to keep, and what new experience would you like Paraclete to help you plan?"}:{};inspector.append(el("h4","Customer interaction · romance pilot template"),el("p",pilotPrompts[d]||"No prompt configured for this chapter."));researchInspector(inspector,source,d)}
 const actions=el("div",undefined,"comic50-inspector-actions");actions.append(btn(img?.path?"Regenerate full comic page":img?.state==="failed"?"Retry full comic page":"Generate full comic page",async()=>{if(display&&!confirm("Save staged text and regenerate this entire page? This uses another image request."))return;if(!await saveStaged(d))return;activeTab="artwork";run("page",{day:d,regenerate:true})}),btn("Run chapter audit",async()=>{if(!await saveStaged(d))return;activeTab="audit";run("audit",{day:d})}),btn("Rewrite chapter",()=>{if(confirm("Replace this chapter and invalidate its page?"))run("write",{day:d})},Object.keys(w.chapters).some(k=>Number(k)>d)));if(a?.issues?.length&&a.issues.every(x=>x==="INVALID_QUESTION"||x==="THREE_QUESTIONS_REQUIRED"||x==="PRIMARY_QUESTION_MISSING"||x==="QUESTION_BALANCE"||x.startsWith("QUESTION_")))actions.append(btn("Repair assessment questions only",()=>{activeTab="audit";run("repair-questions",{day:d})}));inspector.append(actions);
 if(img?.state==="failed")inspector.append(el("p","Error: "+img.error,"comic50-error"));
 }
 layout.append(inspector);area.append(layout);
}
async function runBatch(mode,onlyDay=null){
 if(busy||batch||!work)return;
 if(staged.size){say("Save staged page edits before starting a batch.");return}
 const token=generation,id=work.id;
 if(mode==="art"){const pending=Object.values(work.state.chapters).filter(c=>!onlyDay||c.day===onlyDay).filter(c=>work.state.pageArt?.[c.day]?.state!=="ready"&&!pendingImport(work.state.pageArt?.[c.day])).length;
 if(!pending){say("No missing pages to generate. Review any imported drafts manually.");return}
 if(!confirm("Request up to "+pending+" comic pages using the configured image provider? Retries may also be charged. Keep this workspace open; stop after any failure."))return}
 batch=true;cancelBatch=false;render();let stopped=false;
 try{
 for(let day=onlyDay||1;day<=(onlyDay||7);day++){
  if(cancelBatch||token!==generation||work?.id!==id){stopped=true;break}
  if(mode==="script"){
   if(!work.state.chapters[day]&&!await run("write",{day},true)){stopped=true;break}
   if(token!==generation||cancelBatch){stopped=true;break}
   if(!work.state.audits[day]&&!await run("audit",{day},true)){stopped=true;break}
   if(work.state.audits[day]?.issues.length&&work.state.audits[day].issues.every(x=>x==="INVALID_QUESTION"||x==="THREE_QUESTIONS_REQUIRED"||x==="PRIMARY_QUESTION_MISSING"||x==="QUESTION_BALANCE"||x.startsWith("QUESTION_"))){if(!await run("repair-questions",{day},true)){stopped=true;break}}
   if(work.state.audits[day]?.issues.length){say("Day "+day+" has audit issues. Correct it before continuing.");stopped=true;break}
  }else{
   const chapter=work.state.chapters[day];
   if(!chapter||pendingImport(work.state.pageArt?.[day]))continue;
   activeDay=day;activePanel=1;activeTab="artwork";
   if(work.state.pageArt?.[day]?.state!=="ready"){const r=await run("page",{day,regenerate:!!work.state.pageArt?.[day]?.path},true);if(!r||work.state.pageArt?.[day]?.state!=="ready"){say("Day "+day+" page requires inspection or retry. Other pages retained.");stopped=true;break}}
   if(stopped)break;
  }
 }
 if(!stopped&&token===generation)say(mode==="script"?"Seven days written and independently audited. Review before requesting artwork.":"All requested comic pages saved. Inspect the actual panels and score the edition.");
 }finally{batch=false;render();if(token!==generation)refresh()}
}
function init(){if(!host())return;
 $("comic50Refresh").onclick=refresh;
 $("comic50Create").onclick=async()=>{if(!selected)return;const id=selected.id;const data=await requestSource(id).catch(e=>{say(e.message);return null});if(!data||selected?.id!==id)return;if(!confirm("Generate a new draft using the currently saved curriculum, not unsaved edits?"))return;const r=await run("create",{id,content_version:data.scenario.content_version});if(r)refresh()};
 $("comic50Picker").onchange=e=>{if(staged.size&&!confirm("Discard unsaved panel edits?")){e.target.value=work?.id||"";return}staged.clear();const id=e.target.value;completionTask=null;compiledEdition=null;learningDigest=null;sourceStatus=null;if(id)run("read",{workspaceId:id});else{work=null;compilation=null;render()}};
 document.addEventListener("anthos-studio-section",e=>{studioSection=e.detail.section;reviewOpen=false;if(studioSection==="sophia")activeTab="audit";else if(studioSection==="comic")activeTab="dialogue";render();if(studioSection==="certify"&&work&&!busy&&!batch&&!staged.size)run("read",{workspaceId:work.id})});window.addEventListener("beforeunload",e=>{if(staged.size){e.preventDefault();e.returnValue=""}});
 document.addEventListener("anthos-episode-selected",e=>{staged.clear();selected={id:e.detail.id};generation++;cancelBatch=true;work=null;compilation=null;sourceStatus=null;learningDigest=null;completionTask=null;compiledEdition=null;activeDay=1;activePanel=1;activeTab="dialogue";reviewOpen=false;$("comic50Picker").replaceChildren(new Option("Choose a saved comic workspace",""));render();if(!busy)refresh()});
}
async function requestSource(id){const r=await fetch("/api/admin?view=episode-studio&id="+encodeURIComponent(id),{credentials:"same-origin",cache:"no-store"});if(!r.ok)throw Error("Could not load saved curriculum.");return r.json()}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
