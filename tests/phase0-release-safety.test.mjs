import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {auditSkips,readRegister} from "../scripts/verify-test-skips.mjs";
import {collectReleaseBlockers,engineeringFailures,checkRelease} from "../scripts/verify-production-release.mjs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const register=readRegister();
test("all eleven historical skip assertions are retained, classified and mapped to executable replacement coverage",()=>{
 assert.equal(register.skips.length,11);
 assert.equal(new Set(register.skips.map(r=>r.title)).size,11);
 for(const row of register.skips){
  assert.ok(read(row.file).includes('test.skip("'+row.title+'"'),row.title+" original must remain");
  assert.ok(read(row.replacement.file).includes('test("'+row.replacement.title+'"'),row.title+" replacement must be executable");
  assert.ok(row.reason.length>20&&row.remainingVerification.length>20&&row.remainingCriteria.length>0);
 }
 // Actual served route is the successor, not the archived browser app.
 const html=read("pilot/index.html"),client=read("pilot/jj3.js");
 assert.match(html,/\/pilot\/jj3\.js/);assert.doesNotMatch(html,/\/pilot\/app\.js/);
 assert.match(html,/Previous Jack &amp; Jill pilot links are retired/);
 assert.match(client,/fetch\("\/api\/jack-jill-v3"/);
 assert.match(client,/x-anthos-pilot-token/);
 // Server-side legacy handler remains; do not mistake the retired UI for safe cutover.
 assert.match(read("api/pilot.mjs"),/from "\.\/pilot-core\.mjs"/);
 assert.match(read("api/admin.mjs"),/legacy-pilot-create-disabled/);
});
test("runtime skip audit rejects additions, missing skips, and malformed summary",()=>{
 const exact=register.skips.map((r,i)=>"ok "+(i+1)+" - "+r.title+" # SKIP").join("\n");
 assert.equal(auditSkips(exact+"\n# skipped 11",register).passed,true);
 for(const report of [exact+"\nok 12 - important auth test # SKIP\n# skipped 12",exact+"\n# skipped 12",exact,"# skipped 0",exact.replace(register.skips[0].title,"new case")+"\n# skipped 11"])assert.equal(auditSkips(report,register).passed,false);
});
test("release eligibility fails closed on failed, skipped, cancelled or missing required jobs",()=>{
 const green={"tests":"success","atlas-tests":"success","atlas-release-gate":"success"};
 assert.deepEqual(collectReleaseBlockers({statuses:green,atlas:true,software:true,registry:true}),[]);
 for(const value of ["failure","skipped","cancelled",undefined])assert.equal(engineeringFailures({...green,tests:value}).length,1);
 for(const key of ["atlas","software","registry"])assert.equal(collectReleaseBlockers({statuses:green,atlas:true,software:true,registry:true,[key]:false}).length,1);
 assert.ok(collectReleaseBlockers({statuses:{},atlas:false,software:false,registry:false}).length>=6);
});
test("actual release check refuses absent CI job evidence regardless of certification status",()=>{
 // No provider requests or production environment mutations: original verifiers read local evidence.
 const blockers=checkRelease({statuses:{}});
 for(const name of ["tests","atlas-tests","atlas-release-gate"])assert.ok(blockers.includes(name+" is missing"));
});

test("one-time admin maintenance scope is fail-closed; never treats customer or config changes as maintenance",async()=>{
 const {check}=await import("../scripts/verify-phase0-maintenance-scope.mjs");
 const statuses={tests:"success","atlas-tests":"success"};
 assert.deepEqual(check({paths:["admin/index.html","docs/launch-readiness/ROADMAP.json"],statuses}),[]);
 for(const path of ["api/admin.mjs","vercel.json","index.html","discovery-pilot/pilot.mjs","api/billing.mjs","supabase/migrations/new.sql","admin/episode-studio.js"])assert.ok(check({paths:[path],statuses}).length);
 for(const state of ["skipped","failure","cancelled",undefined])assert.ok(check({paths:["admin/index.html"],statuses:{...statuses,tests:state}}).length);
 assert.ok(check({paths:[],statuses}).length);
});
