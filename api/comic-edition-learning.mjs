// Approved editorial packets are projected into immutable customer snapshots.
// Do not silently substitute legacy benchmark content if an approved packet is invalid.
export function buildEditionLearning(state,digest,skills){
 const p=state?.editorialLearning, reject=()=>{throw Object.assign(new Error("The saved Sophia learning packet is missing, invalid or not approved for this edition."),{status:409})};
 const text=(v,n=4000)=>typeof v==="string"&&v.trim().length>0&&v.length<=n;
 if(!p||p.humanApproval!==true||!p.researchApproval)reject();
 const {researchApproval,humanApproval,...content}=p;
 if(researchApproval.digest!==digest(content)||!Array.isArray(p.sources)||!p.sources.length||!Array.isArray(researchApproval.sourceIds))reject();
 const ids=new Set(p.sources.map(x=>x?.id));
 if(ids.size!==p.sources.length||researchApproval.sourceIds.length!==ids.size||new Set(researchApproval.sourceIds).size!==ids.size||!researchApproval.sourceIds.every(x=>ids.has(x)))reject();
 const sources=p.sources.map(s=>{
  if(!text(s.id,100)||!text(s.title,500)||!text(s.authors,500)||!text(s.claim)||!text(s.url,2000)||!s.url.startsWith("https://"))reject();
  return {id:s.id,title:s.title,authors:s.authors,claim:s.claim,limit:s.limit||"",url:s.url};
 });
 const delivery=p.delivery,reflection=delivery?.reflection??p.reflection;
 if(!delivery||!text(reflection)||!text(delivery.paraclete)||!delivery.questions||typeof delivery.questions!=="object"||Array.isArray(delivery.questions))reject();
 const questions={};
 for(const [step,q] of Object.entries(delivery.questions)){
  if(!/^[1-8]$/.test(step)||!text(q?.text,1000)||!["thought","idea"].includes(q.kind))reject();
  if(q.kind==="thought"&&(typeof q.answer!=="boolean"||!text(q.feedback,1000)))reject();
  questions[step]=q.kind==="thought"?{kind:q.kind,text:q.text,answer:q.answer,feedback:q.feedback}:{kind:q.kind,text:q.text};
 }
 if(!Array.isArray(p.panelConnections)||!p.panelConnections.length)reject();
 const assigned=new Set([state.draft?.curriculum?.primarySkill,...(state.draft?.curriculum?.supportingSkills||[])]);
 const evidence=p.panelConnections.map(e=>{
  const panel=state.chapters?.[e.day]?.panels?.find(x=>x.panelNo===e.panel),skill=skills.find(x=>x.id===e.skillId);
  if(!Number.isInteger(e.day)||e.day<1||e.day>7||!Number.isInteger(e.panel)||e.panel<1||e.panel>6||!panel||!skill||!assigned.has(e.skillId)||!["attempted","demonstrated"].includes(e.stage)||!text(e.explanation)||!Array.isArray(e.sourceIds)||!e.sourceIds.length||!e.sourceIds.every(id=>ids.has(id)))reject();
  const quote=panel.dialogue?.map(l=>l.text).filter(x=>text(x)).join(" / ")||panel.narration||panel.action;
  if(!text(quote))reject();
  return {day:e.day,panel:e.panel,skill:skill.title,researcher:skill.researcher,stage:e.stage==="attempted"?"Attempt":"Demonstration",quote,note:e.explanation,sourceIds:[...e.sourceIds]};
 });
 return {learningDigest:researchApproval.digest,sources,evidence,questions,reflection,paraclete:{instructions:delivery.paraclete,steps:Object.entries(questions).filter(([,q])=>q.kind==="idea").map(([k])=>Number(k))}};
}
