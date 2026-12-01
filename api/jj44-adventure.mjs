// 4.4 living-world extension. The accepted prose remains the source of truth.
export const ADVENTURE_REVISION44=1;
const str={type:"string"},arr=items=>({type:"array",items}),obj=properties=>({type:"object",properties,required:Object.keys(properties),additionalProperties:false});
export const ADVENTURE_PLAN44=obj({centralQuestion:str,solutionStrength:{type:"string",enum:["opening","avoidance","partial","credible","strong","proven"]},skillDepth:{type:"string",enum:["understand","communicate","apply","underPressure","integrate"]},worldResponse:str,externalActor:str,actorMotivation:str,timeAdvance:str,locationTransition:str,actionToComplete:str,payoff:str,shot:{type:"string",enum:["establishing","medium-action","reaction-closeup","over-shoulder","environmental-wide","detail"]}});
export const ADVENTURE_REVIEW44=obj({pass:{type:"boolean"},issues:arr(str),actionOutcome:{type:"string",enum:["enacted","adapted","resisted","deferred","opening"]},actionEvidenceSpan:{type:"integer"},world:obj({time:str,location:str,centralQuestion:str,centralStatus:{type:"string",enum:["open","progress","resolved"]},completed:arr(obj({action:str,span:{type:"integer"}})),commitments:arr(obj({action:str,status:{type:"string",enum:["open","fulfilled","changed","abandoned"]}})),supportingActors:arr(obj({name:str,motivation:str,knowledge:str,nextPressure:str})),objects:arr(obj({name:str,state:str})),skillDepth:str,worldResponse:str,shot:str})});
export function adventurePlanIssues44(plan){
 const q=plan?.adventure;
 if(!q)return ["Missing adventure direction."];
 return Object.keys(ADVENTURE_PLAN44.properties).filter(k=>typeof q[k]!=="string"||!q[k].trim()||q[k].length>400||(ADVENTURE_PLAN44.properties[k].enum&&!ADVENTURE_PLAN44.properties[k].enum.includes(q[k]))).map(k=>"Invalid adventure direction: "+k);
}
export const ADVENTURE_DIRECTOR44=` LIVING WORLD: plan the next scene only, not a predetermined week. Read committed prose and committedWorld; each supporting actor may have an independent motive, limited knowledge and previously established commitments. Use one only when natural; a practical obstacle or emotional discovery can be just as effective. Evaluate the latest proposed solution as avoidance, partial, credible, strong or proven. Avoidance has consequences; partial solutions reveal a deeper issue; credible/strong plans are tested by a new plausible development or actual follow-through; proven growth earns relief and payoff. Do not punish effective coaching or manufacture conflict. Move from understanding and communication toward application under pressure and integration. An external complication should test the LOCKED primary skill rather than distract from it. Track fictional time and place, completed actions versus open promises, supporting actors, and objects. The reader-day is not necessarily a fictional day. When a contribution asks for a concrete action now, plan its execution or visible attempt, not a decision to execute it later. A phone call may meet an unexpected response; an outing may meet an obstacle. Do not confuse agreeing to do something with doing it. Move decisively past a solved conversation: show travel, arrival, an action or its consequence, not repeated preparation. If a date, repair or holiday gathering is the central adventure, depict it actually occurring or a credible alternative actually occurring; a promise or departure alone cannot resolve it. By the middle scenes, take the adventure beyond setup; Saturday completes the central question or shows a concrete enacted alternative. A specific agreed plan suffices ONLY when agreement itself is the central dilemma, not when it is a means to an experience. Choose a new visual shot appropriate to the actual event, not a repeated couple portrait. All adventure fields under 400 characters. For absent actor use 'none'.`;
export const ADVENTURE_WRITER44=` LIVING WORLD: enact actionToComplete and worldResponse in this page. When a coach requests an immediate concrete action, show the attempt and a consequence; reaching for the phone, promising to call, or heading toward the door is preparation, not completion. If the action cannot safely occur, dramatize a concrete alternative or credible resistance with consequence. Begin after prior action, not at the same doorway, phone alert or countdown. Show elapsed time, arrival, or a clear transition if needed. Supporting characters act from their own motives, not generic interruptions. A complication makes the primary skill harder to apply, not merely more dialogue. Respect a strong solution with concrete payoff when earned. Show the planned outing, repair, gathering or its actual alternative rather than ending on preparation. Render one actual expressive focal action using the planned shot; if the scene involves private intimacy, use a non-explicit adjacent emotional moment. Do not show private images or readable phone screens. Sophia notices how the skill was tested in action, not just what they intend to do.`;
export const ADVENTURE_CRITIC44=` HARD ARC REVIEW: first read the actual committed prior prose and candidate, ignoring scores and director claims as proof. Fail on material location/time contradiction (including an expired countdown replayed without a reset), already completed action repeated as new, material contribution without a visible consequence, repeated planning after agreement with no new test or action, or Saturday ending before the central experience actually occurs. A callback is acceptable if clearly a memory, not a replay. An agreed plan is sufficient only if agreement itself resolves the actual central question; preparing to go to a concert is not experiencing the date. Distinguish what happened from what was promised, and preserve meaningful open commitments and supporting actor motives. Do not force a new conflict after earned payoff. Independently compare both raw contributions with actual prose before scoring. Set actionOutcome to deferred when a material requested immediate action or actionToComplete is merely discussed, agreed to, prepared for or left for a later page, even when other actions occurred. Set enacted only if the requested action visibly occurs, adapted for an enacted alternative, resisted for visible resistance with actual consequence. For Monday use opening. Supply actionEvidenceSpan pointing to the literal performed action/alternative/consequence (or -1 for opening/deferred); do not select a promise as evidence. For completed list supply only NEW actions actually depicted on this page, with zero-based literal source span indices; never copy prior completed actions with unrelated new evidence. Earlier actions remain in committedWorld. Preserve BOTH spouses’ unresolved commitments. SupportingActors is for people other than Jack and Jill; record only established motives or clearly identify an inference. Return the actual final time and location, relevant objects, actors with knowledge and motives (none if absent), central question and status, commitments and skill depth. Carry unresolved relevant facts from committedWorld; cap lists to eight relevant entries each, concise fields. Monday may introduce the central question without resolution. Do not use the score or polish of prose to excuse a hard failure. A non-explicit adaptation of intimate input is valid if its relational intent is visibly enacted. No private coaching verbatim in the world state. If passing, issues empty. If rejecting, cite the specific actual contradiction or missing advancement in issues.`;
const norm=s=>String(s||"").normalize("NFKC").replace(/[“”]/g,'"').replace(/[‘’]/g,"'").toLowerCase().replace(/\s+/g," ").trim();
export function repeatedDialogueIssues44(page,pages){
 const quotes=s=>[...String(s||"").matchAll(/["“]([^"”\n]{25,180})["”]/g)].map(x=>norm(x[1]));
 const prior=new Set(pages.flatMap(p=>quotes(p.story)));
 const replay=quotes(page.story).find(q=>prior.has(q));
 // Explicitly signaled callbacks are allowed; the critic still judges context.
 return replay&&!/\b(?:remember(?:ed|s|ing)?|earlier|again|quoting|echoed|repeated|callback|reminded)\b/i.test(page.story)?["A distinctive spoken line already occurred in a prior scene. Do not replay the same exchange as a new event."]: [];
}
export function verifiedWorld44(review,spans){
 if(review?.pass!==true||!Array.isArray(review.issues)||review.issues.length||!review.world)return null;
 const w=review.world;
 if(!["open","progress","resolved"].includes(w.centralStatus)||!["time","location","centralQuestion","skillDepth","worldResponse","shot"].every(k=>typeof w[k]==="string"&&w[k].trim()))return null;
 const short=v=>String(v??"").trim().slice(0,240);
 const list=(v,keys)=>Array.isArray(v)?v.slice(0,8).map(x=>Object.fromEntries(keys.map(k=>[k,short(x?.[k])]))):[];
 const completed=Array.isArray(w.completed)?w.completed.slice(0,8).filter(x=>typeof x.action==="string"&&x.action.trim()&&Number.isInteger(x.span)&&typeof spans[x.span]==="string").map(x=>({action:short(x.action),evidence:spans[x.span]})):[];
 // Evidence quotes are selected from the actual candidate, never transcribed.
 return {time:short(w.time),location:short(w.location),centralQuestion:short(w.centralQuestion),centralStatus:w.centralStatus,completed,commitments:list(w.commitments,["action","status"]),supportingActors:list(w.supportingActors,["name","motivation","knowledge","nextPressure"]),objects:list(w.objects,["name","state"]),skillDepth:short(w.skillDepth),worldResponse:short(w.worldResponse),shot:short(w.shot)};
}

// Narrow deterministic safeguard for the observed call-now regression. An
// agreement or dialing preparation is not an external conversation. Require
// an attempt/connection or a concrete refusal/alternative, not a specific plot.
export function immediateCallRequested44(contributions){
 const advice=Object.values(contributions||{}).join(" ");
 return /\b(?:call|ring|phone)\b/i.test(advice)&&/\b(?:rather than (?:leave|wait|put)|not (?:leave|wait|put)|right now|call (?:her|him|them|together) now|make the call now|actually (?:call|ring|phone))\b/i.test(advice);
}
export function explicitCallDeferralIssues44(page,contributions){
 if(!immediateCallRequested44(contributions))return [];
 const story=String(page?.story||"");
 // Do not depend on a particular preparation phrase. The immediate request
 // requires an actual attempt, concrete refusal or enacted alternative.
 const attempt=/\b(?:dial(?:s|ed|ing)?|rang|called|phoned|rings? (?:his|her|their|the)|(?:mom|mother|dad|father|she|he) (?:answers|answered|picks up|picked up)|voicemail|on speaker|on the line|no answer|refus(?:es|ed) to call|instead (?:texts?|texted|messages?|messaged)|(?:mom|mother|dad|father)[’']s voice|(?:call|phone) connects?|(?:call|phone) connected|(?:phone|line) rings?|(?:phone|line) rang|(?:presses|pressed|taps|tapped|hits|hit) (?:the )?call (?:button|icon)|(?:mom|mother|dad|father) (?:says|said|asks|asked|replies|replied) (?:through|over|on) (?:the )?(?:phone|speaker|line))\b/i.test(story);
 return !attempt?["A coach explicitly requested the call now, but the scene lacks an actual attempt. Show the attempt and response, or a concrete enacted alternative."]: [];
}
export function adventureActionIssues44(review,spans,day){
 if(day===0)return [];
 if(review?.actionOutcome==="deferred")return ["A material requested action was only planned or prepared for. Enact it or show concrete resistance/alternative in this scene."];
 if(!["enacted","adapted","resisted"].includes(review?.actionOutcome)||!Number.isInteger(review?.actionEvidenceSpan)||typeof spans[review.actionEvidenceSpan]!=="string")return ["Continuity reviewer must identify the actual enacted action or consequence in the candidate."];
 return [];
}

import {QUALITY_EDITOR44,normalizeQualityReview44} from "./jj44-quality.mjs";
const contributionEvidence44=obj({intent:str,disposition:{type:"string",enum:["incorporated","adapted","resisted","ignored"]},span:{type:"integer"}});
export const UNIFIED_REVIEW44=obj({...ADVENTURE_REVIEW44.properties,quality:QUALITY_EDITOR44.properties.quality,jack:arr(contributionEvidence44),jill:arr(contributionEvidence44),newEventSpan:{type:"integer"},endingSpan:{type:"integer"}});
// Opening has no prior authors' advice or ending to prove. Do not ask the
// model for continuation-only evidence or allow its formatting to block launch.
export const OPENING_REVIEW44=obj({pass:{type:"boolean"},issues:arr(str),quality:QUALITY_EDITOR44.properties.quality,world:ADVENTURE_REVIEW44.properties.world,newEventSpan:{type:"integer"}});
export const OPENING_RULES44="Review only the opening fictional scene against the premise and locked learning objective. No coaching has occurred. Establish a concrete relatable dilemma, distinct perspectives, two consequential author choices, safe content and an accurate non-explicit art brief. Reject genuine material defects with specific issues, not optional world/evidence formatting. If passing, return pass true and empty issues. Extract only facts actually present in the opening; unknown time or place can be 'Not established'. The central question may remain open. Select an actual opening event by zero-based candidateSpans index or -1 if uncertain. Do not invent previous events, author contributions or a resolution. Score quality as provisional diagnostics. Never use a score as proof of continuity.";
export const UNIFIED_RULES44=ADVENTURE_CRITIC44+` SINGLE NARRATIVE AUTHORITY: assess all material intentions in the RAW contributions in context of previousPrompts, not the director's decomposition or imagined embellishments. Merge overlapping intentions; do not require a separate line for every word or optional suggestion. If immediateActionRequirement is present, prioritize that exact requested action. Reject a question such as 'Shall we call?' as evidence of making a call. Each role must have one or more evidence entries on continuation (Monday arrays empty). Use short paraphrased intent labels and zero-based candidateSpans indices; each incorporated, adapted or resisted intent requires literal enacted evidence. A truly omitted or deferred intention is ignored and causes pass false with a specific narrative repair. An actual decision can satisfy advice to discuss or decide; a promise cannot satisfy advice to act now. Select newEventSpan for the actual new development and endingSpan for the actual Saturday resolution (-1 for other days); do not require the director's exact planned event if the authors' intent was visibly addressed. Assess primary skill, believable emotion, progression, supporting actor pressure, coherent time/place, safety, privacy, reader prompts and artwork brief in this SAME verdict. Reject actual material failures, not minor subjective preferences. Welcome consensual non-graphic adult affection and implied private intimacy; do not depict explicit sexual activity, coercion as desirable, or disclose private coach text. Reader prompts address authors in third person. Art brief must depict a safe actual moment, no lettering. Score the eight narrative dimensions honestly as diagnostics; scores cannot override a substantive failure and are never a human acceptance decision. If verdict passes, issues must be empty. Use indices rather than transcribing quotations. Keep world entries concise. Return one structured verdict, not separate competing judgments.`;
export function unifiedVerdict44(review,spans,day){
 if(!review||typeof review.pass!=="boolean"||!Array.isArray(review.issues))return {formatIssues:["Missing review verdict."]};
 if(!review.pass&&review.issues.some(x=>typeof x==="string"&&x.trim()))return {narrativeIssues:review.issues.filter(x=>typeof x==="string"&&x.trim()).slice(0,8)};
 if(!review.pass||review.issues.length)return {formatIssues:["Inconsistent review verdict."]};
 if(day>0&&review.actionOutcome==="deferred")return {narrativeIssues:["Material immediate action was deferred; show actual attempt or adaptation."]};
 if(day===5&&review.world?.centralStatus==="progress"||day===5&&review.world?.centralStatus==="open")return {narrativeIssues:["Resolve the central adventure through an enacted experience or genuine resolution."]};
 if(day===0){
  // Narrative approval is authoritative. Optional opening metadata must not
  // invent advice, source quotes or established world facts.
  const world=verifiedWorld44(review,spans)||{time:"Not established",location:"Not established",centralQuestion:"See opening premise and scene",centralStatus:"open",completed:[],commitments:[],supportingActors:[],objects:[],skillDepth:"understand",worldResponse:"See opening scene",shot:"Not established"};
  const event=Number.isInteger(review.newEventSpan)&&typeof spans[review.newEventSpan]==="string"?spans[review.newEventSpan]:null;
  return {accepted:{...normalizeQualityReview44(review),world,unifiedReview:1,contributionEvidence:{jack:[],jill:[]},newEventEvidence:event,endingEvidence:null}};
 }
 const world=verifiedWorld44(review,spans),formatIssues=[];
 if(!world)formatIssues.push("Missing usable world state.");
 if(day>0)formatIssues.push(...adventureActionIssues44(review,spans,day));
 const literal=i=>Number.isInteger(i)&&typeof spans[i]==="string";
 if(!literal(review.newEventSpan))formatIssues.push("Select a literal new event span.");
 if(day===5&&!literal(review.endingSpan))formatIssues.push("Select a literal central resolution span.");
 const roles={};
 for(const role of ["jack","jill"]){
  const entries=review[role];
  if(!Array.isArray(entries)||(day===0?entries.length!==0:entries.length<1||entries.length>8)){formatIssues.push("Invalid "+role+" contribution evidence.");continue}
  if(entries.some(x=>x.disposition==="ignored"))return {narrativeIssues:["A material "+role+" intention was ignored. Show its enacted effect or credible resistance."]};
  if(entries.some(x=>typeof x.intent!=="string"||!x.intent.trim()||!["incorporated","adapted","resisted"].includes(x.disposition)||!literal(x.span))){formatIssues.push("Select valid "+role+" contribution spans.");continue}
  roles[role]=entries.map(x=>({intent:x.intent.trim().slice(0,200),disposition:x.disposition,evidence:spans[x.span]}));
 }
 if(formatIssues.length)return {formatIssues};
 const quality=normalizeQualityReview44(review);
 return {accepted:{...quality,world,unifiedReview:1,contributionEvidence:roles,newEventEvidence:spans[review.newEventSpan],endingEvidence:day===5?spans[review.endingSpan]:null}};
}
