// Extension of existing Episode Studio; no customer or legacy pilot changes.
(()=>{
"use strict";
const $=id=>document.getElementById(id),el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
let selected=null,work=null,compilation=null,busy=false,generation=0;
const keys=["skillAlignment","behavioralEvidence","dramatization","dialogue","illustration","assessment","continuity","resolution","usability"];
const labels=["Skill alignment (25%)","Behavioral evidence (15%)","Dramatization (15%)","Dialogue (10%)","Illustration (10%)","Assessment (10%)","Continuity (5%)","Resolution (5%)","Five-minute usability (5%)"];
const host=()=>$("comic50Workspace");
const say=s=>{$("comic50Status").textContent=s};
const request=async(action,data)=>{const res=await fetch("/api/admin",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json","x-threefold-admin":"1"},body:JSON.stringify({action:"comic-50-"+action,...data})});const result=await res.json().catch(()=>({error:"Invalid response"}));if(!res.ok||!result.ok)throw Error(result.error||"Comic action failed");return result};
function btn(t,fn,disabled=false){const b=el("button",t,"button");b.type="button";b.disabled=disabled||busy;b.onclick=fn;return b}
async function run(action,data={},quiet=false){
 if(busy||!selected)return;busy=true;const token=generation;
 host().querySelectorAll("button,select").forEach(b=>b.disabled=true);
 say("Working on "+action+"…");
 try{const r=await request(action,{...data,...(work&&action!=="create"&&action!=="list"&&action!=="read"?{workspaceId:work.id,revision:work.revision}:{})});if(token!==generation)return;
 if(r.workspace){work=r.workspace;compilation=r.compilation;render()}
 if(!quiet)say(r.editionId?"Compiled draft edition "+r.editionId+" · Not published":"Saved on server · "+action+" complete");return r;
 }catch(e){if(token===generation){say(e.message+" Reload the workspace if a request may have completed.");render()}return null}
 finally{busy=false;if(token===generation)render();else refresh()}
}
async function refresh(){if(!selected||busy)return;const token=generation;const r=await run("list",{id:selected.id},true);if(!r||token!==generation)return;const picker=$("comic50Picker");picker.replaceChildren(new Option("Choose a saved comic workspace",""));for(const w of r.workspaces)picker.append(new Option(new Date(w.updated_at).toLocaleString()+" · "+w.id.slice(0,8),w.id));if(work)picker.value=work.id;say("Choose a saved workspace or create a new plan.");}
function download(){const blob=new Blob([JSON.stringify({workspace:work,compilation},null,2)],{type:"application/json"});const url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download="anthos-comic-"+work.id+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function render(){
 const area=$("comic50Content");if(!area)return;area.replaceChildren();
 $("comic50Create").disabled=busy||!selected;$("comic50Refresh").disabled=busy||!selected;$("comic50Picker").disabled=busy;
 if(!work)return;const w=work.state,read=w.draft.plan,source=w.draft.curriculum;
 area.append(el("h3",read.title),el("p",source.mode+" · curriculum v"+source.curriculumVersion+" · "+source.primarySkill+" / "+source.supportingSkills.join(", ")),el("p",read.dramaticQuestion),el("p","Revision "+work.revision+" · "+Object.keys(w.chapters).length+"/7 chapters · "+compilation.images+"/"+compilation.panels+" illustrations · Draft only"));
 const controls=el("div",undefined,"comic50-controls");controls.append(btn("Reload saved workspace",()=>run("read",{workspaceId:work.id})),btn("Export draft JSON",download));area.append(controls);
 for(const plan of read.chapters){
  const d=plan.day,c=w.chapters[d],a=w.audits[d],section=el("details",undefined,"comic50-day");
  section.append(el("summary","Day "+d+" · "+plan.title+" · "+(c?(a?(a.issues.length?"Audit issues":"Audited"):"Written"):"Planned")));
  const inner=el("div",undefined,"comic50-inner");inner.append(el("p",plan.time+" · "+plan.location),el("p",plan.dramaticEvent+" → "+plan.consequence),el("p","Jack: "+plan.jackChoice),el("p","Jill: "+plan.jillChoice));
  const row=el("div",undefined,"comic50-controls");const canWrite=d===1||!!w.chapters[d-1],later=Object.keys(w.chapters).some(k=>Number(k)>d);
  row.append(btn(c?"Rewrite chapter (clears its audit/art)":"Write chapter",()=>{if(!c||confirm("Replace this chapter and invalidate its art and review?"))run("write",{day:d})},!canWrite||later),btn("Run independent audit",()=>run("audit",{day:d}),!c));inner.append(row);
  if(c){inner.append(el("p","Sophia: "+c.sophiaNote),el("p","Commitment: "+c.commitmentPrompt));for(const p of c.panels){const panel=el("article",undefined,"comic50-panel");panel.append(el("h4","Panel "+p.panelNo),el("p",p.action),el("p",p.narration));for(const l of p.dialogue)panel.append(el("p",l.speaker+": "+l.text,"comic50-dialogue"));panel.append(el("p","Visual direction: "+p.visualBrief,"hint"));const img=w.art[d+":"+p.panelNo];if(img?.state==="ready"){const image=el("img");image.loading="lazy";image.alt=p.altText;image.src="/api/admin?view=comic-art-50&id="+encodeURIComponent(work.id)+"&day="+d+"&panel="+p.panelNo;panel.append(image)}else panel.append(btn(img?.state==="failed"?"Retry illustration":"Generate illustration",()=>run("art",{day:d,panelNo:p.panelNo}),!a||a.issues.length>0),el("p",img?.state||"Artwork not generated","hint"));if(a)for(const e of a.report.evidence.filter(e=>e.panelNo===p.panelNo))panel.append(el("p",e.skillId+" · "+e.character+" · "+e.alignment+" · “"+e.quote+"” — "+e.rationale,"comic50-evidence"));inner.append(panel)}
   if(a){inner.append(el("h4","Independent editorial audit"),el("p",a.issues.length?a.issues.join(" · "):"Structural evidence checks passed; human semantic review required."));for(const v of [...a.report.criticalIssues,...a.report.revisionNotes])inner.append(el("p",v));inner.append(el("h4","Daily assessments"));for(const q of a.report.questions)inner.append(el("p",q.statement+" — "+(q.correctAnswer?"True":"False")+" · "+q.rationale+" · Misconception: "+q.misconception));inner.append(el("p","Reflection: "+a.report.reflectionPrompt))}
  }else for(const p of plan.panels)inner.append(el("p","Planned panel "+p.panelNo+": "+p.action));
  section.append(inner);area.append(section);
 }
 area.append(el("h3","Compile and human review"),el("p",compilation.readyForHumanReview?"All structural compilation checks passed. Inspect the entire draft and every actual image before scoring.":"Unresolved compilation checks: "+compilation.issues.join(" · ")));
 if(w.review){area.append(el("p","Recorded human score: "+w.review.score+"/100 · "+(w.review.accepted?"Editorially accepted":"Revision required")+" · Not published."));if(w.review.accepted&&compilation.readyForHumanReview)area.append(btn("Compile reviewed edition into library draft",()=>run("compile")))}
 if(compilation.readyForHumanReview){const form=el("div",undefined,"comic50-inner"),reviewer=el("input"),notes=el("textarea"),confirmBox=el("input");reviewer.placeholder="Human reviewer name";notes.placeholder="Review findings and any unresolved concerns";confirmBox.type="checkbox";form.append(el("p","Exact edition digest: "+compilation.digest),el("label","Reviewer"),reviewer,el("label","Findings"),notes);const scores={};keys.forEach((k,i)=>{const label=el("label",labels[i]),s=el("select");s.append(new Option("Not scored",""));for(let n=0;n<=10;n++)s.append(new Option(String(n),String(n)));label.append(s);form.append(label);scores[k]=s});const consent=el("label","I personally reviewed every panel, question, skill code and the actual illustrations.");consent.prepend(confirmBox);form.append(consent,btn("Record exact-edition human review",()=>{if(!confirmBox.checked||!reviewer.value.trim()||!notes.value.trim()||keys.some(k=>scores[k].value==="")){say("Complete all review fields.");return}run("review",{review:{digest:compilation.digest,reviewer:reviewer.value,notes:notes.value,confirmed:true,scores:Object.fromEntries(keys.map(k=>[k,Number(scores[k].value)]))}})}));area.append(form)}
}
function init(){if(!host())return;
 $("comic50Refresh").onclick=refresh;
 $("comic50Create").onclick=async()=>{if(!selected)return;const id=selected.id;const data=await requestSource(id).catch(e=>{say(e.message);return null});if(!data||selected?.id!==id)return;if(!confirm("Generate a new draft using the currently saved curriculum, not unsaved edits?"))return;const r=await run("create",{id,content_version:data.scenario.content_version});if(r)refresh()};
 $("comic50Picker").onchange=e=>{const id=e.target.value;if(id)run("read",{workspaceId:id});else{work=null;compilation=null;render()}};
 document.addEventListener("anthos-episode-selected",e=>{selected={id:e.detail.id};generation++;work=null;compilation=null;$("comic50Picker").replaceChildren(new Option("Choose a saved comic workspace",""));render();if(!busy)refresh()});
}
async function requestSource(id){const r=await fetch("/api/admin?view=episode-studio&id="+encodeURIComponent(id),{credentials:"same-origin",cache:"no-store"});if(!r.ok)throw Error("Could not load saved curriculum.");return r.json()}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();