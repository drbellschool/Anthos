// Admin-only durable editorial draft workspace. Existing provider and private art infrastructure.
import {randomUUID,createHash} from "node:crypto";
import {generateComicWeek50,curriculum50} from "./jj50-director.mjs";
import {getScenario} from "./jj2-library.mjs";
import {storySupabaseBase,storySupabaseHeaders,PRODUCTION_URL} from "./jj4-database-config.mjs";
import {ensureArtBucket44,saveArt44,readArt44} from "./jj44-illustration.mjs";
import {generateComicPage51,pageReady51,pageReviewIssues51} from "./jj51-page.mjs";
import {importRecord51,isPendingImport51,reviewImportedPage51,validateComicJpeg51} from "./jj51-import.mjs";
import {writeChapter50,auditChapter50,repairAuditQuestions50,assessCompilation50,humanReview50,digest50,chapterIssues50} from "./jj50-comic.mjs";
const bad=(m,status=400)=>{throw Object.assign(new Error(m),{status})},uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
function enabled(){if(process.env.ANTHOS_COMIC_DRAFTS_ENABLED!=="1")bad("5.0 editorial generation is disabled pending QA.",503);if(process.env.VERCEL_ENV==="preview"&&(process.env.ANTHOS_QA_STRICT_ISOLATION!=="1"||new URL(storySupabaseBase()).origin===PRODUCTION_URL))bad("Preview requires isolated QA storage.",503)}
async function db(params={},method="GET",body){
 const key=process.env.SUPABASE_SECRET_KEY?.trim()||process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();if(!key)bad("Comic workspace storage unavailable.",503);
 const u=new URL(storySupabaseBase()+"anthos_comic_workspaces");for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);
 const res=await fetch(u,{method,headers:storySupabaseHeaders(key),...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)});
 if(!res.ok)bad("Comic workspace storage rejected request ("+res.status+").",res.status===409?409:502);return res.json();
}
async function verifyStoredArt(row){
 await ensureArtBucket44();
 const state=row.state;if(state.renderMode==="page"){for(let d=1;d<=7;d++){const a=state.pageArt?.[d],c=state.chapters[d];if(!c||!pageReady51(a,digest50(c))||pageReviewIssues51(c,a.review).length||!a.path.startsWith("comics51/"+row.id+"/"))bad("Missing or stale comic page.",409);const bytes=await readArt44(a.path);if(createHash("sha256").update(bytes).digest("hex")!==a.digest)bad("Stored comic page digest mismatch.",409)}return}
 const stateLegacy=row.state,all=Object.values(stateLegacy.chapters).flatMap(c=>c.panels.map(p=>({c,p})));
 for(let i=0;i<all.length;i+=6)await Promise.all(all.slice(i,i+6).map(async({c,p})=>{
  const a=state.art[c.day+":"+p.panelNo];if(a?.state!=="ready"||!a.path.startsWith("comics50/"+row.id+"/")||a.panelDigest!==digest50(p))bad("Missing or stale panel art.",409);
  const bytes=await readArt44(a.path);if(createHash("sha256").update(bytes).digest("hex")!==a.digest)bad("Stored artwork digest mismatch; review required.",409);
 }));
}
async function compileRPC(row,digest){
 const key=process.env.SUPABASE_SECRET_KEY?.trim()||process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
 const response=await fetch(storySupabaseBase()+"rpc/anthos_comic_compile_draft",{method:"POST",headers:storySupabaseHeaders(key),body:JSON.stringify({p_workspace:row.id,p_revision:row.revision,p_digest:digest}),signal:AbortSignal.timeout(20000)});
 if(!response.ok)bad("Database compilation rejected; draft retained.",502);
 const editionId=await response.json();if(!uuid.test(editionId||""))bad("Invalid compiled edition response.",502);return editionId;
}
async function get(id){if(!uuid.test(id||""))bad("Invalid workspace.");const rows=await db({id:"eq."+id,select:"*"});if(rows.length!==1)bad("Comic workspace not found.",404);return rows[0]}
async function patch(row,state){const r=await db({id:"eq."+row.id,revision:"eq."+row.revision},"PATCH",{state,revision:row.revision+1,updated_at:new Date().toISOString()});if(r.length!==1)bad("Workspace changed; reload before retry.",409);return r[0]}
function modelGenerate(){const key=process.env.OPENAI_API_KEY?.trim(),model=process.env.ANTHOS_STUDIO_MODEL?.trim()||process.env.OPENAI_MODEL?.trim()||"gpt-4.1-mini";if(!key)bad("Existing AI provider not configured.",503);return async({name,schema,input,instructions})=>{const r=await fetch("https://api.openai.com/v1/responses",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({model,store:false,instructions,input:JSON.stringify(input),max_output_tokens:7500,text:{format:{type:"json_schema",name,strict:true,schema}}}),signal:AbortSignal.timeout(55000)});if(!r.ok)bad("Comic model returned HTTP "+r.status,502);const x=await r.json();if(x.status!=="completed")bad("Comic response incomplete.",502);return JSON.parse((x.output||[]).flatMap(o=>(o.content||[]).filter(c=>c.type==="output_text").map(c=>c.text)).join(""))}}
const asPage=row=>row.state.renderMode==="page"?row:{...row,state:{...row.state,renderMode:"page",pageArt:row.state.pageArt||{},review:null}};
const result=(row,sourceStatus=null)=>{const normalized=asPage(row);return {ok:true,workspace:normalized,compilation:assessCompilation50(normalized.state),sourceStatus}};
const prior=(w,d)=>Array.from({length:d-1},(_,i)=>w.chapters[i+1]).filter(Boolean);
export function applyPanelEdits54(w,d,edits){
 const c=w.chapters[d];if(!Number.isInteger(d)||d<1||d>7||!c||!Array.isArray(edits)||edits.length<1||edits.length>6)bad("Invalid panel edits.");
 if(w.pageArt?.[d]?.state==="generating"&&Date.now()-Date.parse(w.pageArt[d].at)<300000)bad("Page generation is active; reload before editing.",409);
 const seen=new Set(),changes=new Map();
 for(const {panelNo,panel} of edits){
  if(!Number.isInteger(panelNo)||!c.panels[panelNo-1]||seen.has(panelNo)||!panel||typeof panel!=="object")bad("Invalid or duplicate panel edit.");
  seen.add(panelNo);changes.set(panelNo,{panelNo,action:panel.action,narration:panel.narration,dialogue:panel.dialogue,visualBrief:panel.visualBrief,altText:panel.altText});
 }
 const changed={...c,panels:c.panels.map(p=>changes.get(p.panelNo)||p)};
 const issues=chapterIssues50(changed,w.draft.plan.chapters[d-1]);if(issues.length)bad("Panel edits invalid: "+issues.join(", "));
 if(digest50(changed)===digest50(c))return;
 w.chapters[d]=changed;w.pageArt??={};const old=w.pageArt[d];
 if(old){w.pageArt[d]={...old,state:"stale",issues:["SCRIPT_CHANGED"],lease:null};}
 for(const n of seen)delete w.art[d+":"+n];for(let i=d;i<=7;i++)delete w.audits[i];w.review=null;
}
export function displayPage54(a){
 if(a?.path&&a.review?.safe===true&&["ready","needs_review","stale"].includes(a.state))return a;
 if(a?.previous?.path&&a.previous.review?.safe===true)return a.previous;
 return null;
}
// Human-authorized legacy reconciliation: preserve generation provenance and never rewrite art or scripts.
export function curriculumComparison56(w,current){
 const old=w.draft.curriculum,keys=[...new Set([...Object.keys(old.snapshot||{}),...Object.keys(current.snapshot||{})])].sort();
 const changes=keys.filter(k=>digest50(old.snapshot?.[k]??null)!==digest50(current.snapshot?.[k]??null)).map(k=>({field:k,before:old.snapshot?.[k]??null,after:current.snapshot?.[k]??null}));
 const identity=["scenarioId","sourceStoryId","mode","petal","title","primarySkill","supportingSkills"].every(k=>digest50(old[k]??null)===digest50(current[k]??null));
 const issues=assessCompilation50(w).issues.filter(x=>!["EDITORIAL_LEARNING_INTEGRATION_PENDING","V54_RESEARCH_AND_DELIVERY_CERTIFICATION_PENDING","PARACLETE_PLANNER_CERTIFICATION_PENDING"].includes(x));
 const boundarySame=String(old.snapshot?.boundaries||"").trim()===String(current.snapshot?.boundaries||"").trim();
 const canReconcile=old.digest!==current.digest&&!w.draft.contract&&identity&&boundarySame&&!issues.length&&!Object.values(w.pageArt||{}).some(x=>x.state==="generating");
 return {version:current.curriculumVersion,matches:current.digest===old.digest,digest:current.digest,changes,canReconcile,reason:!identity?"Assigned skills or episode identity changed; engineering review required.":!boundarySame?"Relationship boundaries changed; engineering review required.":w.draft.contract?"Newer director contracts require a separate compatibility review.":issues.length?"Resolve comic production issues first.":"Compare the revised guidance with the finished story before confirming."};
}
export function reconcileCurriculum56(w,current,input){
 const status=curriculumComparison56(w,current);
 if(!status.canReconcile||input.confirmed!==true||input.currentDigest!==current.digest)bad("Current curriculum comparison and explicit confirmation required.",409);
 w.draft.originalCurriculum??=structuredClone(w.draft.curriculum);
 w.draft.curriculum=structuredClone(current);
 w.draft.curriculumReconciliation={previousDigest:w.draft.originalCurriculum.digest,currentDigest:current.digest,changedFields:status.changes.map(x=>x.field),confirmedAt:new Date().toISOString(),method:"human confirmation of finished narrative against revised guidance"};
 w.review=null;
 // A changed curriculum invalidates research approval; preserve the draft package.
 if(w.editorialLearning){w.editorialLearning.humanApproval=false;delete w.editorialLearning.researchApproval;w.editorialLearning.runtimeIntegrated=false;}
 const check=assessCompilation50(w).issues.filter(x=>!["EDITORIAL_LEARNING_INTEGRATION_PENDING","V54_RESEARCH_AND_DELIVERY_CERTIFICATION_PENDING","PARACLETE_PLANNER_CERTIFICATION_PENDING"].includes(x));
 if(check.length)bad("Reconciled content failed validation; original draft retained.",409);
 return w;
}
export function researchDigest56(p){const {researchApproval,humanApproval,...content}=p;return digest50(content)}
export function approveResearch56(w,input){
 const p=w.editorialLearning;
 if(!p||!Array.isArray(p.sources)||!p.sources.length||input.confirmed!==true||input.packetDigest!==researchDigest56(p)||!Array.isArray(input.sourceIds)||new Set(input.sourceIds).size!==p.sources.length||input.sourceIds.length!==p.sources.length||!p.sources.every(s=>input.sourceIds.includes(s.id))||typeof input.reviewer!=="string"||input.reviewer.trim().length<2||input.reviewer.length>100)bad("Review every saved research source and confirm the current package.",409);
 p.researchApproval={digest:researchDigest56(p),reviewer:input.reviewer.trim(),sourceIds:[...input.sourceIds],approvedAt:new Date().toISOString()};p.humanApproval=true;w.review=null;return w;
}

export async function comicWorkspace50(action,b){
 enabled();
 if(action==="list"){if(!uuid.test(b.id||""))bad("Invalid scenario.");return {ok:true,workspaces:await db({scenario_id:"eq."+b.id,select:"id,revision,created_at,updated_at",order:"updated_at.desc",limit:"50"})}}
 if(action==="create"){
  const p=await generateComicWeek50(b);const state={renderMode:"page",draft:p.draft,chapters:{},audits:{},art:{},pageArt:{},review:null};
  const rows=await db({},"POST",{scenario_id:p.draft.curriculum.scenarioId,state});if(rows.length!==1)bad("Workspace could not be saved.",502);return result(rows[0]);
 }
 let row=await get(b.workspaceId);const current=curriculum50(await getScenario(row.scenario_id));const status=curriculumComparison56(asPage(row).state,current);
 if(action==="read"){const r=result(row,status);if(row.state.editorialLearning)r.learningDigest=researchDigest56(row.state.editorialLearning);return r}
 if(b.revision!==row.revision)bad("Reload workspace before editing.",409);
 let w=structuredClone(asPage(row).state);w.pageArt??={};const d=b.day;
 // All mutable actions bind to original live curriculum version.
 if(action==="reconcile-curriculum"){reconcileCurriculum56(w,current,b);const r=result(await patch(row,w),curriculumComparison56(w,current));if(w.editorialLearning)r.learningDigest=researchDigest56(w.editorialLearning);return r}
 if(action==="approve-research"){if(!status.matches)bad("Synchronize curriculum before research approval.",409);approveResearch56(w,{...b,reviewer:"Authenticated studio administrator"});const r=result(await patch(row,w),curriculumComparison56(w,current));r.learningDigest=researchDigest56(w.editorialLearning);return r}
 if(!status.matches)bad("Curriculum changed; open Review & Launch to compare versions.",409);
 if(action==="compile"){
  const c=assessCompilation50(w);if(!c.readyForHumanReview||!w.review?.accepted||w.review.digest!==c.digest)bad("A complete exact-edition human review is required.",409);
  await verifyStoredArt(row);
  const editionId=await compileRPC(row,c.digest);return {...result(row),editionId,note:"Normalized draft compiled; not published."};
 }
 if(action==="write"){
  if(!Number.isInteger(d)||d<1||d>7||prior(w,d).length!==d-1)bad("Write chapters in order.");
  if(Object.keys(w.chapters).some(k=>Number(k)>d))bad("Later chapters exist; start a new workspace for upstream rewrite.",409);
  const c=await writeChapter50(w.draft,d,prior(w,d),modelGenerate());
  w.chapters[d]=c;delete w.pageArt[d];delete w.audits[d];for(const k of Object.keys(w.art))if(k.startsWith(d+":"))delete w.art[k];w.review=null;
 }else if(action==="edit-panel"||action==="edit-panels"){
  applyPanelEdits54(w,d,action==="edit-panel"?[{panelNo:b.panelNo,panel:b.panel}]:b.edits);
 }else if(action==="repair-questions"){
  if(!w.chapters[d]||!w.audits[d])bad("Run chapter audit first.");
  w.audits[d]=await repairAuditQuestions50(w.draft,w.chapters[d],w.audits[d],modelGenerate());w.review=null;
 }else if(action==="audit"){
  if(!w.chapters[d])bad("Write chapter first.");
  w.audits[d]=await auditChapter50(w.draft,w.chapters[d],prior(w,d),modelGenerate());w.review=null;
 }else if(action==="import-page"){
  const c=w.chapters[d];if(!Number.isInteger(d)||d<1||d>7||!c||chapterIssues50(c,w.draft.plan.chapters[d-1]).length)bad("Write a structurally valid chapter first.");
  const old=w.pageArt[d];if(old?.state==="generating"&&Date.now()-Date.parse(old.at)<300000)bad("Page generation is active; reload before importing.",409);
  const bytes=b.bytes;validateComicJpeg51(bytes);
  const cd=digest50(c),lease=randomUUID(),digest=createHash("sha256").update(bytes).digest("hex"),path="comics51/"+row.id+"/"+d+"-"+digest+"-"+lease+".jpg";
  // Validate and store first, then CAS the exact workspace revision. On a
  // failed import the existing page remains untouched. No model is invoked.
  await ensureArtBucket44();await saveArt44(path,bytes);
  w.pageArt[d]=importRecord51({previous:old,bytes,chapterDigest:cd,path,lease});w.review=null;
 }else if(action==="review-imported-page"){
  const c=w.chapters[d],page=w.pageArt[d];if(!Number.isInteger(d)||d<1||d>7||!c||!isPendingImport51(page)||page.state!=="imported"||!page.path.startsWith("comics51/"+row.id+"/"))bad("Current imported comic page required.",409);
  const bytes=await readArt44(page.path);
  w.pageArt[d]=reviewImportedPage51(page,c,digest50(c),b,bytes);w.review=null;
 }else if(action==="art"){bad("This studio now generates a complete page. Refresh to use the new page controls.",409);
 }else if(action==="page"){
  const c=w.chapters[d];if(!Number.isInteger(d)||d<1||d>7||!c||chapterIssues50(c,w.draft.plan.chapters[d-1]).length)bad("Write a structurally valid chapter first.");
  const old=w.pageArt[d],cd=digest50(c);
  if(pageReady51(old,cd)&&!b.regenerate)return result(row);
  if(old?.state==="generating"&&Date.now()-Date.parse(old.at)<300000)bad("This page is already generating.",409);
  const attempts=old?.chapterDigest===cd?(old.attempts||0):0;
  if(attempts>=6)bad("Page retry limit reached. Revise the chapter before continuing.",409);
  const lease=randomUUID();w.pageArt[d]={state:"generating",chapterDigest:cd,lease,at:new Date().toISOString(),attempts:attempts+1,previous:(()=>{const p=displayPage54(old);return p?{path:p.path,digest:p.digest,review:p.review,chapterDigest:p.chapterDigest}:null})()};w.review=null;row=await patch(row,w);
  let stage="BUCKET";
  try{
   await ensureArtBucket44();stage="REFERENCES";
   const previous=Object.entries(w.pageArt).filter(([day,p])=>Number(day)<d&&p.state==="ready"&&p.path.startsWith("comics51/"+row.id+"/")).sort(([a],[b])=>Number(b)-Number(a))[0]?.[1];
   const refs=previous?[await readArt44(previous.path)]:[];stage="IMAGE";
   const feedback=(old?.issues||[]).join("; ")+" "+(old?.review?.issues||[]).join("; ");
   const candidate=await generateComicPage51({chapter:c,references:refs,feedback,apiKey:process.env.OPENAI_API_KEY?.trim(),imageModel:process.env.ANTHOS_COMIC_IMAGE_MODEL?.trim()||"gpt-image-2"});
   stage="STORAGE";const digest=createHash("sha256").update(candidate.bytes).digest("hex"),path="comics51/"+row.id+"/"+d+"-"+digest+"-"+lease+".jpg";await saveArt44(path,candidate.bytes);
   w.pageArt[d]={...w.pageArt[d],state:candidate.issues.length?"needs_review":"ready",digest,path,review:candidate.review,issues:candidate.issues};stage="SAVE";return result(await patch(row,w));
  }catch(e){const code=String(e.artCode||stage+"_FAILED").replace(/[^A-Z0-9_]/g,"").slice(0,80);console.warn("Anthos comic page failure",JSON.stringify({workspaceId:row.id,day:d,stage,code}));w.pageArt[d]={...w.pageArt[d],state:"failed",error:code};try{await patch(row,w)}catch{}bad("Day "+d+" page: "+code+". Script and previous stored artwork retained.",502)}
 }else if(action==="review"){w.review=humanReview50(w,b.review)}
 else bad("Unknown comic action.");
 return result(await patch(row,w));
}
export async function comicArt50(id,day,panel){enabled();const r=await get(id),a=r.state.art[day+":"+panel];if(a?.state!=="ready"||!a.path.startsWith("comics50/"+id+"/"))bad("Artwork unavailable.",404);return readArt44(a.path)}

export async function comicPage51(id,day,requestedDigest){enabled();const r=await get(id),current=r.state.pageArt?.[day],a=isPendingImport51(current)?current:displayPage54(current);if(!Number.isInteger(day)||day<1||day>7||!a?.path.startsWith("comics51/"+id+"/")||requestedDigest&&a.digest!==requestedDigest)bad("Comic page unavailable; reload the draft.",404);return readArt44(a.path)}

