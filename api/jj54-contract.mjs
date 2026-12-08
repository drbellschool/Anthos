// 5.4: immutable creative inputs, never a daily behavioral score.
const canonical=["title","premise","learningObjective","primarySkill","supportingSkills","boundaries","closureCriteria"];
const guidance=["jackExample","jillExample","jackMotivation","jillMotivation","sceneSetting","sceneStress","sceneTrigger","setting","tone","toneApproach","toneIntensity","toneElement","humorNotes","runningGags","creativeDirection","sophiaIntro","reflectionPrompt","researchNotes","phases","developmentalFlow","scenarioGraph"];
const present=v=>v!=null&&(typeof v==="string"?v.trim().length>0:Array.isArray(v)?v.length>0:typeof v==="object"?Object.keys(v).length>0:true);
const valueAt=(s,k)=>{if(k.startsWith("checkpoints.")){const [,phase,field]=k.split(".");return s.checkpoints?.find(x=>x.afterPhase===phase)?.[field]}return k.split(".").reduce((v,p)=>v?.[p],s)};
export function productionContract54(source){
 const s=source.snapshot||{},locked=(Array.isArray(s.locks)?s.locks:[]).map(path=>({path,value:valueAt(s,path),reviewStage:["researchNotes","sophiaIntro"].includes(path)?"sophia":"plan",scope:path.startsWith("checkpoints.")?"adapt-editorial-purpose-no-live-coaching":"preserve-editorial-meaning"})).filter(x=>present(x.value));
 const fields=[...new Set([...canonical,...guidance])].map(path=>({path,value:s[path],classification:canonical.includes(path)?"requirement":path==="researchNotes"?"unverified-research-context":path==="developmentalFlow"||path==="scenarioGraph"||path==="phases"?"flexible-development-guidance":"creative-guidance"})).filter(x=>present(x.value));
 const checkpoints=(Array.isArray(s.checkpoints)?s.checkpoints:[]).filter(x=>present(x.purpose)||present(x.humorCue)).map(x=>({afterPhase:x.afterPhase,purpose:x.purpose,humorCue:x.humorCue}));
 return {version:"5.4",sourceDigest:source.digest,fields,locked,checkpointEditorialCues:checkpoints,retiredRuntimeControls:["checkpoint audience","waitForReply","live branching","soloCoach","simulationSeed"],characterPolicy:"Incorporate, adapt, resist or miss opportunities only when motivated by the character and situation. Resistance is optional, not a quota. Every consequential choice has an observable consequence. Never schedule failure, manufacture stubbornness, or treat consent as a skill to overcome."};
}
export const AUTONOMY54="Plan plausible independent motives and choices. A character may incorporate, adapt, resist or miss an opportunity; resistance is optional. Explain the motivation and consequence in the chapter choice/consequence fields. Do not force conflict, a setback, or a skill label on a reading day. A chapter may contain no coded opportunity. Plan opportunities at the actual panel where behavior occurs; do not award a demonstration for intention alone. Cover the primary skill through at least one enacted demonstration and each assigned supporting skill through an attempt or demonstration somewhere in the week. Developmental curves, six-phase notes and old story graph are editorial guidance, not fixed daily scores or live branches. Preserve locked editorial meaning; legacy checkpoint purposes/humor can be adapted into natural story beats without messaging or waiting. Unverified research notes cannot authorize customer citations.";
export function contractReviewIssues54(report,contract,plan){
 if(!Array.isArray(report?.lockedRequirements))return ["LOCK_REVIEW_MISSING"];
 const issues=[],seen=new Set(),locks=contract.locked.filter(l=>l.reviewStage!=="sophia");
 if(locks.some(l=>l.path==="title"&&l.value!==plan.title))issues.push("LOCKED_TITLE_CHANGED");
 for(const r of report.lockedRequirements){
  if(!locks.some(x=>x.path===r?.path)||seen.has(r.path)||!["satisfied","adapted","missed"].includes(r.status)||!Number.isInteger(r.day)||r.day<0||r.day>7||!Number.isInteger(r.panel)||r.panel<0||r.panel>6||(r.day===0&&r.panel!==0)||typeof r.evidence!=="string"||!r.evidence.trim()){issues.push("LOCK_REVIEW_INVALID");continue}
  seen.add(r.path);
  const chapter=plan.chapters[r.day-1],p=chapter?.panels[r.panel-1];
  const candidates=r.day===0?[plan.title,plan.dramaticQuestion,plan.jackMotivation,plan.jillMotivation,plan.settingBible,plan.resolution,plan.closingReflection]:r.panel===0?[chapter?.title,chapter?.time,chapter?.location,chapter?.dramaticEvent,chapter?.consequence,chapter?.jackChoice,chapter?.jillChoice,chapter?.ending]:[p?.action,p?.visualBeat];
  if(!candidates.some(x=>typeof x==="string"&&x.includes(r.evidence)))issues.push("LOCK_EVIDENCE_"+r.path);
  if(r.status==="missed"||(r.status==="adapted"&&!r.path.startsWith("checkpoints.")))issues.push("LOCK_UNSATISFIED_"+r.path);
 }
 for(const l of locks)if(!seen.has(l.path))issues.push("LOCK_UNREVIEWED_"+l.path);
 return issues;
}

export const DISPOSITIONS54=["incorporated","adapted","resisted","missed-opportunity","not-applicable"];
export function choiceEvidenceIssues54(a,c){
 if(!Array.isArray(a?.choiceEvidence)||a.choiceEvidence.length!==2)return ["CHARACTER_CHOICE_REVIEW_REQUIRED"];
 const issues=[],seen=new Set();for(const e of a.choiceEvidence){if(!["jack","jill"].includes(e?.character)||seen.has(e.character)||!DISPOSITIONS54.includes(e.disposition)||typeof e.reason!=="string"||!e.reason.trim()){issues.push("CHARACTER_CHOICE_INVALID");continue}seen.add(e.character);if(e.disposition==="not-applicable"){if(e.panelNo!==0||e.quote!==""||e.consequence!=="")issues.push("CHARACTER_CHOICE_INVALID");continue}const p=c.panels[e.panelNo-1];const literal=p&&[p.action,...p.dialogue.filter(l=>l.speaker.toLowerCase()===e.character).map(l=>l.text)].some(t=>typeof t==="string"&&e.quote&&t.includes(e.quote));if(!literal||typeof e.consequence!=="string"||!e.consequence.trim())issues.push("CHARACTER_CHOICE_EVIDENCE_"+e.character)}return [...new Set(issues)]
}
