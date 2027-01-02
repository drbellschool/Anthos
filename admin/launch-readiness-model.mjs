// A closed issue, design estimate or old build cannot satisfy a launch criterion.
const shaPattern=/^[0-9a-f]{40}$/;
const stages=["Not started","Designed","Implemented / pilot","Current-candidate automated checks","Independent human end-to-end","Customer-ready"];
export const maturityLabel=stage=>stages[stage]??"Unknown";
export const statusLabel=status=>({open:"Open", "in-progress":"In progress",blocked:"Blocked",verified:"Verified",stale:"Retest required"})[status]??"Open";
const validLink=link=>{try{return ["https:"].includes(new URL(link).protocol)}catch{return false}};
export function validEvent(event,criterion){
 return !!event&&event.id===criterion.id&&event.contract===criterion.contract&&event.criterion===criterion.acceptance&&shaPattern.test(event.sha)&&
  ["open","in-progress","blocked","verified"].includes(event.status)&&Number.isInteger(event.stage)&&event.stage>=0&&event.stage<=5&&
  typeof event.environment==="string"&&!!event.environment.trim()&&typeof event.verifier==="string"&&!!event.verifier.trim()&&
  typeof event.result==="string"&&!!event.result.trim()&&validLink(event.link)&&Number.isFinite(Date.parse(event.timestamp))&&
  typeof event.blocker==="string"&&typeof event.nextAction==="string"&&
  (event.status!=="verified"?(event.stage<=2):event.stage>=3&&event.testResult==="pass"&&!event.blocker.trim()&&
   !!event.approval&&typeof event.approval.by==="string"&&!!event.approval.by.trim()&&Number.isFinite(Date.parse(event.approval.at))&&validLink(event.approval.link));
}
export function criterionState(criterion,events,baselineSha){
 const history=events.filter(x=>x.id===criterion.id).sort((a,b)=>String(a.timestamp).localeCompare(String(b.timestamp)));
 const latest=history.at(-1);
 const base={...criterion,history,latest,stage:0,status:"open",nextAction:"Obtain acceptance evidence for this criterion."};
 if(!latest)return base;
 if(!validEvent(latest,criterion)||latest.sha!==baselineSha)return {...base,status:"stale",nextAction:"Re-test against the pinned baseline and current acceptance contract."};
 return {...base,status:latest.status,stage:latest.stage,nextAction:latest.nextAction};
}
export function readiness(roadmap,evidence){
 if(!shaPattern.test(evidence.baseline.sha)||roadmap.schemaVersion!==1||evidence.schemaVersion!==1)throw Error("Unrecognized evidence registry.");
 if(roadmap.criteria.length!==36||new Set(roadmap.criteria.map(x=>x.id)).size!==36)throw Error("Roadmap criterion contract changed; review required.");
 const criteria=roadmap.criteria.map(c=>criterionState(c,evidence.events,evidence.baseline.sha));
 const verified=criteria.filter(c=>c.status==="verified").length;
 const pendingP0=criteria.filter(c=>c.priority==="P0"&&c.status!=="verified").length;
 const gates=evidence.operations.gates;
 if(gates.length!==16||new Set(gates.map(g=>g.id)).size!==16)throw Error("Operational gate denominator changed; review required.");
 const operationalGates=gates.map(g=>{
  const historical=["01","02"].includes(g.id)&&g.status==="verified";
  const e=g.evidence;
  const verified=historical||g.status==="verified"&&e?.sha===evidence.baseline.sha&&e.testResult==="pass"&&validLink(e.link)&&typeof e.verifier==="string"&&!!e.verifier.trim()&&Number.isFinite(Date.parse(e.timestamp))&&e.approval?.by&&validLink(e.approval.link)&&Number.isFinite(Date.parse(e.approval.at));
  return {...g,verified:!!verified};
 });
 const operationalVerified=operationalGates.filter(g=>g.verified).length;
 return {criteria,verified,pendingP0,operationalVerified,operationalGates,workstreams:roadmap.workstreams.map(w=>({...w,stage:Math.min(...w.criteria.map(id=>criteria.find(c=>c.id===id)?.stage??0))})),releaseEligible:pendingP0===0&&operationalVerified===16&&evidence.ci.releaseEligible===true};
}
