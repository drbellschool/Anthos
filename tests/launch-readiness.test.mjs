import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {criterionState,readiness,validEvent} from "../admin/launch-readiness-model.mjs";
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),"utf8"));
const roadmap=read("../docs/launch-readiness/ROADMAP.json"),evidence=read("../docs/launch-readiness/EVIDENCE.json"),c=roadmap.criteria[0],sha=evidence.baseline.sha;
const pass={...evidence.events[0],sha,status:"verified",stage:3,blocker:"",testResult:"pass",timestamp:"2028-01-01T00:00:00Z",approval:{by:"Independent reviewer",at:"2028-01-01T00:00:00Z",link:"https://github.com/drbellschool/Anthos/issues/4"}};
test("roadmap preserves all 36 stable IDs, six phases and 16 operational gates",()=>{
 assert.deepEqual(roadmap.criteria.map(c=>c.id),Array.from({length:36},(_,i)=>"R"+String(i+1).padStart(2,"0")));
 assert.deepEqual(roadmap.phases.map(p=>p.id),[0,1,2,3,4,5]);assert.equal(roadmap.workstreams.length,12);
 for(const c of roadmap.criteria){assert.ok(c.acceptance&&c.reference&&c.contract);assert.match(c.priority,/^P[012]$/);assert.ok(roadmap.phases.some(p=>p.id===c.phase))}
 const state=readiness(roadmap,evidence);assert.equal(state.verified,0);assert.equal(state.operationalVerified,2);assert.equal(state.releaseEligible,false);
 assert.deepEqual(state.criteria.slice(0,3).map(c=>c.status),["in-progress","blocked","in-progress"]);assert.equal(state.criteria.slice(3,8).every(c=>c.status==="stale"),true);assert.equal(state.criteria.find(c=>c.id==="R09").status,"in-progress");assert.equal(state.criteria.find(c=>c.id==="R09").stage,2);assert.equal(state.criteria.find(c=>c.id==="R10").status,"in-progress");assert.equal(state.criteria.find(c=>c.id==="R10").stage,2);assert.equal(state.criteria.slice(10).every(c=>c.status==="open"),true);
});
test("verified status requires pass, exact criterion, SHA and explicit approval; new blocker downgrades",()=>{
 assert.equal(validEvent(pass,c),true);
 assert.equal(criterionState(c,[pass],sha).status,"verified");
 for(const event of [{...pass,approval:null},{...pass,testResult:"fail"},{...pass,criterion:"changed"},{...pass,blocker:"unresolved"},{...pass,sha:"f".repeat(40)}])assert.equal(criterionState(c,[event],sha).status,"stale");
 assert.equal(criterionState({...c,acceptance:"new contract"},[pass],sha).status,"stale");
 assert.equal(criterionState(c,[pass,{...pass,status:"blocked",stage:2,blocker:"regression",timestamp:"2028-01-02T00:00:00Z"}],sha).status,"blocked");
});
test("one criterion, closed issue, or an operational gate status alone cannot confer release eligibility",()=>{
 const copy=structuredClone(evidence);copy.events.push(pass);copy.operations.gates[2].status="verified";const result=readiness(roadmap,copy);
 assert.equal(result.verified,1);assert.equal(result.operationalVerified,2);assert.equal(result.releaseEligible,false);
});
test("primary registry mounted with old progress and fidelity panels preserved",()=>{
 const html=readFileSync(new URL("../admin/index.html",import.meta.url),"utf8");assert.ok(html.indexOf('id="anthosLaunchTracker"')<html.indexOf('id="anthos5Fidelity"'));
 assert.match(html,/launch-readiness\.mjs/);assert.match(html,/class="progress-panel launch-archive"/);assert.match(html,/id="productCompletion"/);assert.match(html,/id="featureList"/);
});
test("launch readiness registry renders in a real desktop and narrow mobile browser",{skip:process.env.GITHUB_ACTIONS!=="true",timeout:60000},async()=>{
 const {execFile}=await import("node:child_process");const {promisify}=await import("node:util");
 const result=await promisify(execFile)(process.execPath,["scripts/verify-launch-readiness-browser.mjs"],{timeout:55000});
 assert.match(result.stdout,/LAUNCH_READINESS_BROWSER_PASS/);
});


