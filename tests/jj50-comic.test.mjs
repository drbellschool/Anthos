import test from "node:test";
import assert from "node:assert/strict";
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
