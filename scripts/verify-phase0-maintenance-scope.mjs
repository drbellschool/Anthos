// One-time Phase 0 internal maintenance scope, not a commercial-release approval.
// Compare against the pinned live source; deny any customer, API or configuration change.
import {execFileSync} from "node:child_process";
import {pathToFileURL} from "node:url";
export const baseline="52ccca5f98817a73efdc00706248d3724d00679a";
export const allowed=new Set([
 ".github/workflows/anthos.yml",".github/workflows/anthos5-fidelity.yml",
 "admin/admin.css","admin/index.html","admin/launch-readiness-model.mjs","admin/launch-readiness.mjs",
 "docs/launch-readiness/EVIDENCE.json","docs/launch-readiness/LEGACY-SKIP-REGISTER.json",
 "docs/launch-readiness/PHASE-0-RELEASE-CONTROLS.md","docs/launch-readiness/README.md","docs/launch-readiness/ROADMAP.json",
 "scripts/rehearse-phase0-source-recovery.sh","scripts/verify-launch-readiness-browser.mjs",
 "scripts/verify-paraclete-premium-browser.mjs","scripts/verify-production-release.mjs",
 "scripts/verify-test-skips.mjs","scripts/verify-phase0-maintenance-scope.mjs",
 "tests/launch-readiness.test.mjs","tests/phase0-release-safety.test.mjs"
]);
export function check({paths,statuses}) {
 const errors=[];
 if(!paths.length)errors.push("No maintenance diff");
 for(const p of paths)if(!allowed.has(p))errors.push("Outside one-time maintenance scope: "+p);
 for(const name of ["tests","atlas-tests"])if(statuses?.[name]!=="success")errors.push(name+" is "+(statuses?.[name]??"missing"));
 return errors;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const git=(args)=>execFileSync("git",args,{encoding:"utf8"});
 git(["merge-base","--is-ancestor",baseline,"HEAD"]);
 const paths=git(["diff","--name-only","--no-renames","-z",baseline,"HEAD"]).split("\0").filter(Boolean);
 const errors=check({paths,statuses:{tests:process.env.ANTHOS_CI_TESTS,"atlas-tests":process.env.ANTHOS_CI_ATLAS_TESTS}});
 if(errors.length){console.error(errors.join("\n"));process.exit(1)}
 console.log("Phase 0 internal maintenance scope only: "+paths.length+" allowed paths. Exact-SHA fidelity and recovery checks, owner authorization and staged-production inspection are required separately. This is NOT paid-launch eligibility.");
}
