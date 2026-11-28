// Existing 4.4 quality contract. No network, storage or new service.
export const QUALITY_REVISION44=1;
const str={type:"string"},bool={type:"boolean"},num={type:"integer",minimum:1,maximum:10};
const obj=properties=>({type:"object",properties,required:Object.keys(properties),additionalProperties:false});
export const QUALITY_PLAN44=obj({primaryBehavior:str,priorCommitment:str,pressureOrProof:str,visualMoment:str,toneTarget:str});
export const QUALITY_KEYS44=["continuity","contributionImpact","skillFidelity","conflictProof","emotionalRealism","humorCharm","relationalPayoff","sophiaTakeaway"];
export const QUALITY_EDITOR44=obj({pass:bool,issues:{type:"array",items:str},quality:obj({scores:obj(Object.fromEntries(QUALITY_KEYS44.map(k=>[k,num]))),skillEvidence:str,commitmentBeat:str,visualMoment:str,revisionSuggestion:str})});
export function qualityPlanIssues44(plan){
 const q=plan?.quality;
 return Object.keys(QUALITY_PLAN44.properties).filter(k=>typeof q?.[k]!=="string"||!q[k].trim()||q[k].length>240).map(k=>"Missing or invalid quality plan field: "+k);
}
export const QUALITY_DIRECTOR_RULES44=" PREMIUM STORYBOOK PLAN: honor the locked primary skill and learning objective from editorial; supporting skills are optional, not substitutes. Specify one concrete primary-skill success, failure, repair or test. Inspect the prior pages for the latest actual commitment; distinguish promise from completed action. If a commitment exists, design a plausible competing priority, temptation, setback or observable follow-through; do not merely discuss the plan again. Never manufacture conflict after a satisfying resolution; a small test or earned proof is enough. Across the chapter aim for two meaningful tests/escalations and an earned payoff, not a formula. Opening has no prior commitment. Fill quality.primaryBehavior, priorCommitment, pressureOrProof, visualMoment (single visible action, setting and key prop), toneTarget (specific relational tone and situational wit). Keep each under 240 characters. Preserve the authors' agency.";
export const QUALITY_WRITER_RULES44=" PREMIUM STORYBOOK: dramatize direction.quality rather than narrating it. Primary skill is the dramatic spine: show a specific success, failure, repair or test through action and natural dialogue. Test a recent promise with plausible pressure or show its concrete fulfillment; don't recycle a disagreement, create a gratuitous argument, or reward chores with owed intimacy. Use distinctive Jack/Jill reactions, a physical prop, an expressive gesture and a memorable line or comic beat where natural. Keep real stakes and an earned emotional payoff. Render the selected visual moment in the prose and artBrief; name key props, action, location, expression and lighting. Dialogue must sound like spouses, not therapists. Sophia identifies the observed behavior and its relational meaning with warmth and situational wit; takeaway supplies a different concrete next action. For takeaway use two concise actionable insights separated by a newline when natural, within the existing character limit.";
export const QUALITY_EDITOR_RULES44=" PREMIUM STORYBOOK AUDIT: compare the locked primary skill, actual previous commitments and direction.quality with the scene. A material omission of the primary skill's observable behavior or a planned pressure/proof that is simply restated is a substantive narrative defect; reject with concrete repair if present. Never require conflict where there is no open commitment or earned resolution is appropriate. Score quality.scores honestly 1–10 across the eight narrative dimensions; do not score art pixels or UI you have not seen. Cite a short actual skill-evidence span, describe the commitment test/proof and selected visual moment, and give one actionable revision suggestion. An 8 means specific, believable, engaging and earned; a 5 is generic, repetitive or emotionally thin. Monday contributionImpact scores the quality of choices offered, not nonexistent prior input. Humor and romance are context-dependent; assess warmth/charm and relational payoff rather than forced jokes or sexual content. These scores are provisional diagnostics, never a human acceptance decision.";
export function normalizeQualityReview44(review){
 const q=review?.quality;
 if(!q||!QUALITY_KEYS44.every(k=>Number.isInteger(q.scores?.[k])&&q.scores[k]>=1&&q.scores[k]<=10))return null;
 const scores=Object.fromEntries(QUALITY_KEYS44.map(k=>[k,q.scores[k]]));
 const clip=v=>typeof v==="string"?v.trim().slice(0,240):"";
 return {scores,mean:Math.round(10*Object.values(scores).reduce((a,b)=>a+b,0)/QUALITY_KEYS44.length)/10,skillEvidence:clip(q.skillEvidence),commitmentBeat:clip(q.commitmentBeat),visualMoment:clip(q.visualMoment),revisionSuggestion:clip(q.revisionSuggestion)};
}
export function qualityRevisionNeeded44(report){return !!report&&(report.mean<8||report.scores.skillFidelity<7||report.scores.conflictProof<7);}

// High-confidence one-time packaging transitions. Do not treat doors, repeated
// ordinary activities or newly/re-sealed packaging as irreversible events.
const narration44=s=>String(s||"").toLowerCase().replace(/["“][^"”]*["”]/g," ");
const genericPackageWords44=new Set(["sealed","new","old","open","closed","heavy","cardboard","the","her","his","their","this","that","same","half-open","unopened","empty","partly","small","large","a"]);
const packageNames44=s=>new Set([...s.matchAll(/\b([a-z][a-z-]{2,})\s+(box|package|parcel|envelope)\b/g)].filter(x=>!genericPackageWords44.has(x[1])).map(x=>x[1]+" "+x[2]));
const tapeAction44=s=>/\b(?:peels|peeled|pulls|pulled|cuts|cut|removes|removed|rips|ripped|tears|tore)\b[^.!?;\n]{0,65}\b(?:tape|seal)\b/.test(s);
const contentsRevealed44=s=>/\b(?:inside|reveals|revealed|unpacks|unpacked|lifts?[^.!?;\n]{0,50}\bout)\b/.test(s);
const resetPackage44=s=>/\b(?:reseals?|resealed|re-seals?|re-sealed|repacks?|repacked|re-tapes?|retapes?|retaped|another box|second box|different box|taped (?:it|the box) shut)\b/.test(s);
export function oneTimePackagingIssues44(page,pages){
 const current=narration44(page?.story),names=packageNames44(current);
 if(!tapeAction44(current)||resetPackage44(current)||!names.size)return [];
 for(let i=pages.length-1;i>=0;i--){
  const previous=narration44(pages[i]?.story);
  if(resetPackage44(previous))break;
  const shared=[...packageNames44(previous)].filter(x=>names.has(x));
  if(shared.length&&tapeAction44(previous)&&contentsRevealed44(previous))return ["The same named package was already opened and its contents revealed in an earlier committed scene. Do not repeat the opening unless the story explicitly establishes resealing or replacement; show a genuinely new consequence."];
 }
 return [];
}
export const CONTINUITY_CRITIC_RULES44="Review actual prior committed prose and the candidate ONLY for material continuity and contribution failures. Do not trust a plan, metadata or score as proof of an event. Identify the completed physical actions, actual promises and their status; distinguish a promise to call, buy, open or install from doing it. A completed one-time action cannot occur again as if new: a box already opened cannot be unsealed again unless explicitly re-sealed or replaced; a purchase, return, installation, delivery or decision cannot be repeated or silently undone. Check elapsed time, object states, known prices and character knowledge. Compare both raw author contributions in context of their prior prompts: each material action needs a visible effect, adaptation or credible enacted resistance; related words or another promise are not enough. Reject a substantial contradiction, replay or ignored contribution with a concise specific correction grounded in the actual text. Do not reject incidental details, imperfect humor, consensual affection, a minor change of setting or a new recurring activity that genuinely advances the story. If no material problem, pass true and empty issues. No scores or fabricated evidence.";
