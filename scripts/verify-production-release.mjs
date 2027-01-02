// Deliberately fail closed. This script never deploys or changes production.
// The native GitHub/Vercel promotion policy must require this check for the deployed commit.
import {spawnSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath,pathToFileURL} from "node:url";
import {readiness} from "../admin/launch-readiness-model.mjs";
const root=fileURLToPath(new URL("../",import.meta.url));
const read=p=>JSON.parse(readFileSync(new URL("../"+p,import.meta.url),"utf8"));
export const requiredEngineering=["tests","atlas-tests","atlas-release-gate"];
export function engineeringFailures(statuses){
 return requiredEngineering.filter(name=>statuses?.[name]!=="success").map(name=>name+" is "+(statuses?.[name]??"missing"));
}
export function collectReleaseBlockers({statuses,atlas,software,registry}){
 const blockers=engineeringFailures(statuses);
 if(atlas!==true)blockers.push("Legacy Atlas certification has not passed");
 if(software!==true)blockers.push("Anthos 5.x software certification has not passed");
 if(registry!==true)blockers.push("2027 P0/operational release register is not accepted");
 return blockers;
}
export function checkRelease({statuses}={}){
 const run=(script,args=[])=>spawnSync(process.execPath,[script,...args],{cwd:root,encoding:"utf8",timeout:30000}).status===0;
 let registry=false;try{registry=readiness(read("docs/launch-readiness/ROADMAP.json"),read("docs/launch-readiness/EVIDENCE.json")).releaseEligible===true}catch{}
 const atlas=run("scripts/verify-atlas-release.mjs"),software=run("scripts/verify-anthos5-fidelity.mjs",["--release","software"]);
 return collectReleaseBlockers({statuses,atlas,software,registry});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const statuses={"tests":process.env.ANTHOS_CI_TESTS,"atlas-tests":process.env.ANTHOS_CI_ATLAS_TESTS,"atlas-release-gate":process.env.ANTHOS_CI_ATLAS_RELEASE};
 const blockers=checkRelease({statuses});
 if(blockers.length){console.error("Production release BLOCKED:\n- "+blockers.join("\n- "));process.exit(1)}
 console.log("Release gate passed. Exact-SHA platform deployment checks, owner acceptance and rollback review remain mandatory.");
}
