import test from "node:test";
import assert from "node:assert/strict";
import {curriculumComparison56,reconcileCurriculum56,approveResearch56,researchDigest56} from "../api/jj50-workspace.mjs";
import {chapterIssues50,auditIssues50,auditSchemaFor50,repairAuditQuestions50,assessCompilation50,humanReview50,digest50} from "../api/jj50-comic.mjs";
const plan={day:1,panels:Array.from({length:6},(_,i)=>({panelNo:i+1}))};
const chapter={day:1,title:"A decision",sophiaNote:"Notice how they consider each other.",commitmentPrompt:"Name a decision you can discuss.",panels:plan.panels.map(p=>({...p,action:"Jack places the receipt on the counter.",narration:"The kitchen was quiet for a moment.",dialogue:[{speaker:"Jack",text:"Can we talk about this?"}],visualBrief:"Jack holds a receipt beside the kitchen counter.",altText:"Jack holds a receipt"}))};
const source={primarySkill:"s-decisions",supportingSkills:[]};
const evidence={panelNo:1,skillId:"s-decisions",character:"jack",kind:"dialogue",lineNo:1,quote:"Can we talk about this?",alignment:"attempted",rationale:"Invites a joint discussion."};
const questions=[true,false,true].map((correctAnswer,i)=>({panelNo:1,skillId:"s-decisions",statement:"Specific assessment statement "+i,correctAnswer,rationale:"A defensible reason for this statement.",misconception:"Avoid deciding alone."}));
const audit={continuityPass:true,criticalIssues:[],revisionNotes:[],evidence:[evidence],questions,reflectionPrompt:"How could you make room for disagreement?"};
test("chapter and literal evidence validate",()=>{assert.deepEqual(chapterIssues50(chapter,plan),[]);assert.deepEqual(auditIssues50(audit,chapter,source),[])});
test("invented quote and wrong speaker cannot become evidence",()=>{assert.ok(auditIssues50({...audit,evidence:[{...evidence,quote:"invented quote",character:"jill"}]},chapter,source).includes("INVALID_EVIDENCE"))});
test("missing pictures and days cannot compile or be accepted",()=>{const work={draft:{curriculum:source,plan:{chapters:[plan]}},chapters:{1:chapter},audits:{1:{report:audit,issues:[],chapterDigest:digest50(chapter)}},art:{}};const r=assessCompilation50(work);assert.equal(r.readyForHumanReview,false);assert.ok(r.issues.includes("ART_REQUIRED_1_1"));assert.throws(()=>humanReview50(work,{digest:r.digest,confirmed:true}),/Exact complete/)});
test("invalid question balance and duplicate questions rejected",()=>{assert.ok(auditIssues50({...audit,questions:[questions[0],questions[0],questions[0]]},chapter,source).includes("QUESTION_BALANCE"))});

test("complete synthetic draft requires exact human review and nine-category thresholds",()=>{
 const work={draft:{curriculum:source,plan:{chapters:Array.from({length:7},(_,i)=>({...plan,day:i+1}))}},chapters:{},audits:{},art:{}};
 for(let d=1;d<=7;d++){
 const c={...structuredClone(chapter),day:d};work.chapters[d]=c;
 const report={...structuredClone(audit),evidence:[{...evidence,alignment:d===1?"misaligned":d<5?"attempted":"demonstrated"}]};
 work.audits[d]={report,issues:[],chapterDigest:digest50(c)};
 for(const p of c.panels)work.art[d+":"+p.panelNo]={state:"ready",panelDigest:digest50(p),digest:"a".repeat(64),path:"synthetic/"+d+"/"+p.panelNo};
 }
 const compiled=assessCompilation50(work);assert.equal(compiled.readyForHumanReview,true);assert.equal(compiled.images,42);
 const scores=Object.fromEntries(["skillAlignment","behavioralEvidence","dramatization","dialogue","illustration","assessment","continuity","resolution","usability"].map(k=>[k,9]));
 const review={digest:compiled.digest,confirmed:true,reviewer:"Synthetic QA",notes:"Only testing the contract.",scores};
 const result=humanReview50(work,review);assert.equal(result.score,90);assert.equal(result.accepted,true);assert.equal(result.publicationAllowed,false);
 assert.equal(humanReview50(work,{...review,scores:{...scores,skillAlignment:7}}).accepted,false);
 work.chapters[2].panels[0].action="Edited after review";assert.throws(()=>humanReview50(work,review),/Exact complete/);
});

test("question schema excludes incidental skills and repairs questions without altering evidence",async()=>{const source2={primarySkill:"s-decisions",supportingSkills:["g-influence"]};assert.deepEqual(auditSchemaFor50(source2).properties.questions.items.properties.skillId.enum,["s-decisions","g-influence"]);const original={...audit,questions:[questions[0],questions[1],{...questions[2],skillId:"g-repair"}]};const priorAudit={report:original,chapterDigest:digest50(chapter),issues:["INVALID_QUESTION"]};const repaired=await repairAuditQuestions50({curriculum:source2},chapter,priorAudit,async req=>{assert.deepEqual(req.schema.properties.questions.items.properties.skillId.enum,["s-decisions","g-influence"]);return {questions}});assert.deepEqual(repaired.issues,[]);assert.deepEqual(repaired.report.evidence,original.evidence);assert.equal(repaired.report.reflectionPrompt,original.reflectionPrompt);assert.equal(original.questions[2].skillId,"g-repair");assert.ok(auditIssues50(original,chapter,source2).includes("QUESTION_3_UNASSIGNED_SKILL_g-repair"))});

test("legacy quiet chapter may have supporting or incidental evidence only",()=>{const s={...source,supportingSkills:["g-influence"]};const r={...audit,evidence:[{...evidence,skillId:"g-influence",alignment:"demonstrated"}]};assert.deepEqual(auditIssues50(r,chapter,s),[]);assert.deepEqual(auditIssues50({...r,evidence:[]},chapter,s),[]);assert.ok(auditIssues50({...r,evidence:[{...r.evidence[0],quote:"invented words"}]},chapter,s).includes("INVALID_EVIDENCE"));assert.ok(auditIssues50({...r,continuityPass:false},chapter,s).includes("SEMANTIC_REVIEW_FAILED"))});
test("episode coverage still requires primary demonstration and assigned supporting evidence; only obsolete saved code is ignored",()=>{const s={...source,supportingSkills:["g-influence"]};const w={draft:{curriculum:s,plan:{chapters:Array.from({length:7},(_,i)=>({...plan,day:i+1}))}},chapters:{},audits:{},art:{}};for(let d=1;d<=7;d++){const c={...structuredClone(chapter),day:d};w.chapters[d]=c;const report={...structuredClone(audit),evidence:d===4?[{...evidence,alignment:"demonstrated"}]:d===6?[{...evidence,skillId:"g-influence",alignment:"demonstrated"}]:[]};w.audits[d]={report,issues:d===6?["PRIMARY_EVIDENCE_MISSING"]:[],chapterDigest:digest50(c)};for(const p of c.panels)w.art[d+":"+p.panelNo]={state:"ready",panelDigest:digest50(p),digest:"a".repeat(64),path:"synthetic/"+d+"/"+p.panelNo};}assert.deepEqual(assessCompilation50(w).issues,[]);w.audits[6].issues.push("SEMANTIC_REVIEW_FAILED");assert.ok(assessCompilation50(w).issues.includes("AUDIT_REQUIRED_6"));assert.ok(assessCompilation50(w).issues.includes("SUPPORTING_g-influence"));w.audits[6].issues=["PRIMARY_EVIDENCE_MISSING"];w.audits[4].report.evidence[0].alignment="attempted";assert.ok(assessCompilation50(w).issues.includes("PRIMARY_DEMONSTRATED"));w.audits[4].report.evidence[0].alignment="demonstrated";w.audits[6].chapterDigest="wrong";assert.ok(assessCompilation50(w).issues.includes("AUDIT_REQUIRED_6"))});

test("saved editorial learning remains blocked pending edition integration",()=>{const w={draft:{curriculum:source,plan:{chapters:[]}},chapters:{},audits:{},art:{},editorialLearning:{status:"editorial-draft",runtimeIntegrated:false,humanApproval:false}};assert.ok(assessCompilation50(w).issues.includes("EDITORIAL_LEARNING_INTEGRATION_PENDING"));});

function reconciliationFixture56(){
 const old={...source,scenarioId:"fixture",sourceStoryId:"story",mode:"shared",petal:"money",title:"A decision",curriculumVersion:3,digest:"old",snapshot:{premise:"Original guidance",boundaries:""}};
 const current={...structuredClone(old),curriculumVersion:5,digest:"new",snapshot:{premise:"Reconciled guidance",boundaries:"",jackMotivation:"Clarified motivation"}};
 const w={draft:{curriculum:old,plan:{chapters:Array.from({length:7},(_,i)=>({...plan,day:i+1}))}},chapters:{},audits:{},art:{},editorialLearning:{sources:[{id:"r1",claim:"A bounded claim"},{id:"r2",claim:"Another claim"}],runtimeIntegrated:false,humanApproval:false}};
 for(let d=1;d<=7;d++){const c={...structuredClone(chapter),day:d};w.chapters[d]=c;w.audits[d]={report:{...structuredClone(audit),evidence:[{...evidence,alignment:"demonstrated"}]},issues:[],chapterDigest:digest50(c)};for(const p of c.panels)w.art[d+":"+p.panelNo]={state:"ready",panelDigest:digest50(p),digest:"a".repeat(64),path:"synthetic/"+d+"/"+p.panelNo}}
 return {w,current};
}
test("legacy curriculum comparison permits only a confirmed current digest with unchanged identity, skills and boundaries; retains production",()=>{
 const {w,current}=reconciliationFixture56(),original=structuredClone(w.draft.curriculum),content=digest50({chapters:w.chapters,audits:w.audits,art:w.art});
 const cmp=curriculumComparison56(w,current);assert.equal(cmp.canReconcile,true);assert.equal(cmp.changes.length,2);
 assert.throws(()=>reconcileCurriculum56(w,current,{confirmed:false,currentDigest:"new"}),/confirmation/);
 assert.throws(()=>reconcileCurriculum56(w,current,{confirmed:true,currentDigest:"old"}),/confirmation/);
 assert.equal(curriculumComparison56(w,{...current,primarySkill:"a-new"}).canReconcile,false);
 assert.equal(curriculumComparison56(w,{...current,snapshot:{...current.snapshot,boundaries:"Changed boundary"}}).canReconcile,false);
 w.draft.contract={version:"5.4"};assert.equal(curriculumComparison56(w,current).canReconcile,false);delete w.draft.contract;
 reconcileCurriculum56(w,current,{confirmed:true,currentDigest:"new"});assert.deepEqual(w.draft.originalCurriculum,original);assert.equal(w.draft.curriculum.digest,"new");assert.equal(curriculumComparison56(w,current).matches,true);assert.equal(digest50({chapters:w.chapters,audits:w.audits,art:w.art}),content);assert.ok(assessCompilation50(w).issues.includes("EDITORIAL_LEARNING_INTEGRATION_PENDING"));
});
test("research approval is human-authored, complete, digest bound, and does not certify runtime",()=>{
 const {w}=reconciliationFixture56(),p=w.editorialLearning,d=researchDigest56(p);
 assert.throws(()=>approveResearch56(w,{confirmed:true,packetDigest:d,reviewer:"Editor",sourceIds:["r1"]}),/every saved/);
 assert.throws(()=>approveResearch56(w,{confirmed:true,packetDigest:"stale",reviewer:"Editor",sourceIds:["r1","r2"]}),/every saved/);
 approveResearch56(w,{confirmed:true,packetDigest:d,reviewer:"Editor",sourceIds:["r1","r2"]});
 assert.equal(p.researchApproval.digest,d);assert.equal(p.humanApproval,true);assert.equal(p.runtimeIntegrated,false);assert.ok(assessCompilation50(w).issues.includes("EDITORIAL_LEARNING_INTEGRATION_PENDING"));
});
