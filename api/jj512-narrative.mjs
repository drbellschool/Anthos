export const STORY_RULES512="Reading days are installments, NOT necessarily fictional days. Keep an explicit forward-moving fictional clock. Fulfill imminent opening obligations at the promised time. In the first-date scenario the babysitter arrives during Monday's installment; do not make the same booking arrive again Wednesday or Friday. A genuinely new booking must be established. Give each spouse concrete sympathetic motives proportionate to the stakes: don't invent trauma or turn a preference into a character flaw. For minor disagreements, let resistance soften quickly. Introduce two or more distinct plausible external complications across the arc (arrival, venue change, weather, family need, ordinary mistake, time constraint) that change available choices; avoid arbitrary melodrama. Every chapter must have a new action, consequence, option, choice or payoff. Never recycle the opening disagreement as filler. Show skills in behavior, not therapeutic speeches. Use humor and ordinary tasks. Track completed events, deadlines, objects and promises; reference earlier events without reenacting them. Do not manufacture stubbornness to satisfy skill labels.";
const str={type:"string"},bool={type:"boolean"},obj=properties=>({type:"object",properties,required:Object.keys(properties),additionalProperties:false});
const keys=["openingDeadlineHonored","chronologyCoherent","motivationsProportionate","distinctComplications","causalProgression","characterAgency"];
export const REVIEW_SCHEMA512=obj({...Object.fromEntries(keys.map(k=>[k,bool])),issues:{type:"array",items:obj({day:{type:"integer"},problem:str,repair:str})}});
export function narrativeIssues512(r){
 if(!r||!Array.isArray(r.issues))return ["NARRATIVE_REVIEW_MISSING"];
 return [...keys.filter(k=>r[k]!==true).map(k=>"NARRATIVE_"+k),...r.issues.map(e=>e&&Number.isInteger(e.day)&&e.day>=1&&e.day<=7&&typeof e.problem==="string"&&e.problem.trim()&&typeof e.repair==="string"&&e.repair.trim()?"DAY_"+e.day+": "+e.problem.slice(0,240)+" | repair: "+e.repair.slice(0,240):"NARRATIVE_REVIEW_INVALID")];
}
const content=c=>[c?.dramaticEvent,c?.consequence,...(c?.panels||[]).map(p=>p.action)].filter(Boolean).join(". ");
export function deadlineIssues512(plan,source){
 if(!/babysitter arrives in fifteen minutes/i.test(source?.snapshot?.premise||"")||!Array.isArray(plan?.chapters))return [];
 const arrived=c=>[c?.dramaticEvent,...(c?.panels||[]).map(p=>p.action)].some(t=>typeof t==="string"&&/\b(?:babysitter|sitter)\b[^.!?;]{0,45}\b(?:arrives?\b|rings?\s+(?:the\s+)?doorbell|knocks?\b|shows?\s+up|walks?\s+in|steps?\s+inside)/i.test(t)&&!/\b(?:soon|in fifteen|in 15|expected|due|remember|before|until|tomorrow|had arrived|already arrived)\b/i.test(t));
 const hits=plan.chapters.filter(arrived).map(c=>c.day),out=[];
 if(!hits.includes(1))out.push("DAY_1_OPENING_SITTER_DEADLINE_UNRESOLVED");
 for(const c of plan.chapters.filter(c=>c.day>1&&arrived(c)))if(!/\b(?:new|second|another|rescheduled)\s+(?:babysitter|sitter|booking|date)\b/i.test(content(c)))out.push("DAY_"+c.day+"_SITTER_ARRIVAL_REPEATED_OR_LATE");
 return out;
}
export async function reviewNarrative512(plan,source,generate){
 const report=await generate({name:"anthos_narrative_review_512",schema:REVIEW_SCHEMA512,input:{original:source.snapshot,plan},instructions:"Independently assess the complete plot against the original premise. "+STORY_RULES512+" Mark each criterion true only if supported. Report every material defect by day with a concrete repair; distinguish recall from repeated action. Do not accept repeated conversations or melodramatic reactions merely because skills are mentioned. Return JSON only."});
 return {report,issues:[...deadlineIssues512(plan,source),...narrativeIssues512(report)]};
}
