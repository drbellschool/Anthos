// 5.4: immutable creative inputs, never a daily behavioral score.
const canonical=["title","premise","learningObjective","primarySkill","supportingSkills","boundaries","closureCriteria"];
const guidance=["jackExample","jillExample","jackMotivation","jillMotivation","sceneSetting","sceneStress","sceneTrigger","setting","tone","toneApproach","toneIntensity","toneElement","humorNotes","runningGags","creativeDirection","sophiaIntro","reflectionPrompt","researchNotes","phases","developmentalFlow","scenarioGraph"];
const present=v=>v!=null&&(typeof v==="string"?v.trim().length>0:Array.isArray(v)?v.length>0:typeof v==="object"?Object.keys(v).length>0:true);
const valueAt=(s,k)=>{if(k.startsWith("checkpoints.")){const [,phase,field]=k.split(".");return s.checkpoints?.find(x=>x.afterPhase===phase)?.[field]}return k.split(".").reduce((v,p)=>v?.[p],s)};
export function productionContract54(source){
 const s=source.snapshot||{},locked=(Array.isArray(s.locks)?s.locks:[]).map(path=>({path,value:valueAt(s,path),scope:path.startsWith("checkpoints.")?"adapt-editorial-purpose-no-live-coaching":"preserve-editorial-meaning"})).filter(x=>present(x.value));
 const fields=[...new Set([...canonical,...guidance])].map(path=>({path,value:s[path],classification:canonical.includes(path)?"requirement":path==="researchNotes"?"unverified-research-context":path==="developmentalFlow"||path==="scenarioGraph"||path==="phases"?"flexible-development-guidance":"creative-guidance"})).filter(x=>present(x.value));
 const checkpoints=(Array.isArray(s.checkpoints)?s.checkpoints:[]).filter(x=>present(x.purpose)||present(x.humorCue)).map(x=>({afterPhase:x.afterPhase,purpose:x.purpose,humorCue:x.humorCue}));
 return {version:"5.4",sourceDigest:source.digest,fields,locked,checkpointEditorialCues:checkpoints,retiredRuntimeControls:["checkpoint audience","waitForReply","live branching","soloCoach","simulationSeed"],characterPolicy:"Incorporate, adapt, resist or miss opportunities only when motivated by the character and situation. Resistance is optional, not a quota. Every consequential choice has an observable consequence. Never schedule failure, manufacture stubbornness, or treat consent as a skill to overcome."};
}
export const AUTONOMY54="Plan plausible independent motives and choices. A character may incorporate, adapt, resist or miss an opportunity; resistance is optional. Explain the motivation and consequence in the chapter choice/consequence fields. Do not force conflict, a setback, or a skill label on a reading day. A chapter may contain no coded opportunity. Plan opportunities at the actual panel where behavior occurs; do not award a demonstration for intention alone. Cover the primary skill through at least one enacted demonstration and each assigned supporting skill through an attempt or demonstration somewhere in the week. Developmental curves, six-phase notes and old story graph are editorial guidance, not fixed daily scores or live branches. Preserve locked editorial meaning; legacy checkpoint purposes/humor can be adapted into natural story beats without messaging or waiting. Unverified research notes cannot authorize customer citations.";
export function contractReviewIssues54(report,contract,plan){
 if(!Array.isArray(report?.lockedRequirements))return ["LOCK_REVIEW_MISSING"];
 const issues=[],seen=new Set();
 for(const r of report.lockedRequirements){
  if(!contract.locked.some(x=>x.path===r?.path)||seen.has(r.path)||!["satisfied","adapted","missed"].includes(r.status)||!Number.isInteger(r.day)||r.day<1||r.day>7||!Number.isInteger(r.panel)||r.panel<1||r.panel>6||typeof r.evidence!=="string"||!r.evidence.trim()){issues.push("LOCK_REVIEW_INVALID");continue}
  seen.add(r.path);
  const p=plan.chapters[r.day-1]?.panels[r.panel-1];
  if(!p||![p.action,p.visualBeat].some(x=>typeof x==="string"&&x.includes(r.evidence)))issues.push("LOCK_EVIDENCE_"+r.path);
  if(r.status==="missed"||(r.status==="adapted"&&!r.path.startsWith("checkpoints.")))issues.push("LOCK_UNSATISFIED_"+r.path);
 }
 for(const l of contract.locked)if(!seen.has(l.path))issues.push("LOCK_UNREVIEWED_"+l.path);
 return issues;
}
