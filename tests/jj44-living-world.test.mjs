import test from "node:test";
import assert from "node:assert/strict";
import {buildStorybook44,writeStorybookPage44} from "../api/jj44-storybook.mjs";
import {directStory44} from "../api/jj44-director.mjs";
import {ADVENTURE_CRITIC44,adventurePlanIssues44,verifiedWorld44,repeatedDialogueIssues44,explicitCallDeferralIssues44,adventureActionIssues44,unifiedVerdict44} from "../api/jj44-adventure.mjs";
import {QUALITY_KEYS44} from "../api/jj44-quality.mjs";
const opening={title:"Holiday Plans",story:"Jack told his mother they would come for Christmas. Jill had already invited her parents. They put the calendar on the table and agreed to host everyone at their home.",sophia:"Two invitations, one calendar. Their agreement needs a real test.",jackPrompt:"How should Jack tell his mother?",jillPrompt:"How should Jill help protect their shared plan?",events:["Both promised Christmas to their parents.","They agree to host."],openThreads:["Jack must tell his mother."],artBrief:"Jack and Jill compare calendars at the kitchen table.",takeaway:"Agree together before committing to relatives."};
const page={...opening,title:"The Pajama Parade",story:"Jack's mother arrived carrying six matching pajamas. “But I set our table already,” she said. Jack took her bag and shook his head. “We agreed to host this year, Mom. Come here for dinner.” Jill set another plate on the table and smiled. His mother sighed, then put the pajamas beside the tree.",events:["Mother arrives with pajamas.","Jack protects their shared plan.","Jill welcomes his mother."],openThreads:["Dinner is ahead."],artBrief:"Jack takes his mother's bag of matching pajamas while Jill sets another plate.",takeaway:"Protect the shared decision while welcoming family."};
const ep={title:"Holiday Plans",primarySkill:"g-influence",learningObjective:"Protect a shared decision respectfully under family pressure.",storybook44:{directorRevision:1,qualityRevision:1,adventureRevision:1,qualityReviews:{0:{world:{centralQuestion:"Where will they spend Christmas?",centralStatus:"progress",location:"Kitchen",commitments:[{action:"Host everyone",status:"open"}]}}}}};
const plan={jack:[{id:"jack-1",intention:"Tell his mother",action:"Protect their plan"}],jill:[{id:"jill-1",intention:"Welcome her",action:"Set a plate"}],time:"Christmas afternoon",location:"Dining room",newEvent:"Mother arrives with pajamas",consequence:"Their plan is tested",ending:"She stays for dinner",quality:{primaryBehavior:"Jack respects the shared decision",priorCommitment:"Host everyone",pressureOrProof:"Mother already set her table",visualMoment:"Mother with pajamas, Jack takes the bag",toneTarget:"Warm situational humor"},adventure:{centralQuestion:"Where will they spend Christmas?",solutionStrength:"credible",skillDepth:"underPressure",worldResponse:"Mother arrives expecting her own plan to be honored",externalActor:"Jack's mother",actorMotivation:"Preserve family tradition",timeAdvance:"Later that afternoon",locationTransition:"Dining room",actionToComplete:"Jack invites mother to stay and Jill sets a plate",payoff:"Mother stays",shot:"medium-action"}};
const rows=[{role:"shared",kind:"scene",phase_index:0,body:JSON.stringify(opening)},{role:"jack",kind:"coach",phase_index:0,body:"Tell Mom we decided to host."},{role:"jill",kind:"coach",phase_index:0,body:"Make her feel welcome."}];
const world={time:"Christmas afternoon",location:"Dining room",centralQuestion:"Where will they spend Christmas?",centralStatus:"progress",completed:[{action:"Mother arrived with pajamas",span:0}],commitments:[{action:"Host everyone",status:"open"}],supportingActors:[{name:"Jack's mother",motivation:"Preserve tradition",knowledge:"They intend to host",nextPressure:"She already set her table"}],objects:[{name:"Pajamas",state:"Beside tree"}],skillDepth:"underPressure",worldResponse:"Mother arrives",shot:"medium-action"};
const report={pass:true,issues:[],quality:{scores:Object.fromEntries(QUALITY_KEYS44.map(k=>[k,9])),skillEvidence:"Jack protected the plan",commitmentBeat:"Mother arrives",visualMoment:"Pajamas",revisionSuggestion:"None"}};
const meta={pass:true,issues:[],jack:[{id:"jack-1",disposition:"incorporated",quote:"We agreed to host this year, Mom. Come here for dinner."}],jill:[{id:"jill-1",disposition:"incorporated",quote:"Jill set another plate on the table and smiled."}],newEventQuote:"Jack's mother arrived carrying six matching pajamas.",world:{time:"Christmas afternoon",location:"Dining room",change:"Mother arrives and is invited to stay",commitments:"Host everyone"},endingQuote:""};
test("new living-world revision is explicit and legacy rooms unchanged",()=>{assert.equal(buildStorybook44({}, {director:true,premiumQuality:true,livingWorld:true}).storybook44.adventureRevision,1);assert.equal(buildStorybook44({}, {director:true,premiumQuality:true}).storybook44.adventureRevision,undefined)});
test("director plans deeper challenge from a supporting actor rather than fixed plot",async()=>{let calls=0;const p=await directStory44({qualityRevision:1,adventureRevision:1,editorial:{primarySkill:ep.primarySkill}},1,async a=>{calls++;assert.ok(a.schema.required.includes("adventure"));assert.match(a.instructions,/independent motive/);return calls===1?{...plan,adventure:{}}:plan});assert.equal(calls,2);assert.equal(adventurePlanIssues44(p).length,0);assert.equal(p.adventure.skillDepth,"underPressure")});
test("actual failed romance replay caught, callback not blindly forbidden",()=>{const prior={story:'Jack grins, “That’s dangerously fun. I love it.” They step out.'};const replay={story:'Jack’s face lights up. “That’s dangerously fun. I love it.” They leave.'};assert.equal(repeatedDialogueIssues44(replay,[prior]).length,1);assert.equal(repeatedDialogueIssues44({story:'Jill remembered his words: “That’s dangerously fun. I love it.”'},[prior]).length,0)});
test("world evidence comes from actual source spans and not fabricated quotes",()=>{const w=verifiedWorld44({pass:true,issues:[],world:{...world,completed:[{action:"Arrival",span:0},{action:"Imaginary concert",span:99}]}},["Mother arrived with pajamas."]);assert.deepEqual(w.completed,[{action:"Arrival",evidence:"Mother arrived with pajamas."}]);assert.equal(w.supportingActors[0].motivation,"Preserve tradition")});
test("committed world reaches director, writer and continuity; accepted snapshot stays private in quality record",async()=>{let saved,checkpoint;const result=await writeStorybookPage44(ep,1,rows,async a=>{if(a.name==="jj44_director"){assert.equal(a.input.committedWorld[0].location,"Kitchen");return plan}if(a.name==="jj44_storyboard"){assert.equal(a.input.direction.adventure.externalActor,"Jack's mother");return page}if(a.name==="jj44_continuity"){assert.match(a.instructions,/SINGLE NARRATIVE AUTHORITY/);assert.match(a.input.candidateSpans[0],/pajamas/);return {...report,world,actionOutcome:"enacted",actionEvidenceSpan:0,newEventSpan:0,endingSpan:-1,jack:[{intent:"Tell mother",disposition:"incorporated",span:a.input.candidateSpans.findIndex(x=>x.includes("We agreed to host"))}],jill:[{intent:"Welcome mother",disposition:"incorporated",span:a.input.candidateSpans.findIndex(x=>x.includes("Jill set another plate"))}]}}throw Error(a.name)},{saveCheckpoint:async x=>{checkpoint=x},recordQuality:async x=>{saved=x}});assert.equal(result.story,page.story);assert.equal(saved.world.supportingActors[0].name,"Jack's mother");assert.equal(checkpoint.quality.world.completed[0].evidence,"Jack's mother arrived carrying six matching pajamas.");assert.equal(result.world,undefined)});
test("Saturday driving to a concert is not a resolved date even if reviewer gives pass",async()=>{const late={...page,title:"Finally Driving",story:"Jack cues their playlist as the car pulls away. Jill smiles and squeezes his hand. They drive toward the concert, looking forward to a night they have not experienced yet.",jackPrompt:"",jillPrompt:"",events:["They drive toward concert."],openThreads:["Concert still ahead."]};const week=Array.from({length:5},(_,i)=>({role:"shared",kind:"scene",phase_index:i,body:JSON.stringify(opening)}));for(const role of ["jack","jill"])week.push({role,kind:"coach",phase_index:4,body:"Enjoy the date."});let authors=0,editors=0;await assert.rejects(writeStorybookPage44(ep,5,week,async a=>{if(a.name==="jj44_director")return plan;if(a.name==="jj44_storyboard"){authors++;return late}if(a.name==="jj44_continuity")return {pass:true,issues:[],world:{...world,centralStatus:"progress"},actionOutcome:"enacted",actionEvidenceSpan:0};if(a.name==="jj44_editor"){editors++;return report}throw Error(a.name)}),/did not pass/);assert.equal(authors,3);assert.equal(editors,0)});
test("critic specifically rejects missing transitions, repeated countdown and unexperienced central outing",()=>{assert.match(ADVENTURE_CRITIC44,/expired countdown/);assert.match(ADVENTURE_CRITIC44,/location\/time contradiction/);assert.match(ADVENTURE_CRITIC44,/preparing to go to a concert is not experiencing the date/)});

test("actual holiday pilot call-now contribution rejects preparation but permits an actual attempt or alternative",()=>{
 const advice={jack:"Suggest inviting both families to their home.",jill:"Ask Jack to call his mother together rather than leave it for later."};
 assert.equal(explicitCallDeferralIssues44({story:"Jack nods. “Let’s ring my mom together and see what she thinks.” They reach for the phone, ready to blend holiday traditions."},advice).length,1);
 assert.equal(explicitCallDeferralIssues44({story:"Jack dials Mom and she answers. “We are hosting this year,” he says. Mom goes quiet."},advice).length,0);
 assert.equal(explicitCallDeferralIssues44({story:"They reach for the phone, ready to discuss the call tomorrow."},{jack:"Discuss whether to call tomorrow."}).length,0);
 assert.equal(adventureActionIssues44({actionOutcome:"deferred",actionEvidenceSpan:0},["They agree to call."],1).length,1);
 assert.equal(adventureActionIssues44({actionOutcome:"enacted",actionEvidenceSpan:1},["They agree to call.","Jack dials."],1).length,0);
});

test("unified reviewer proves raw material intentions without matching artificial director IDs",()=>{
 const spans=["Jack called his mother and she answered.","Jill welcomed her to dinner."];
 const v=unifiedVerdict44({...report,world,actionOutcome:"enacted",actionEvidenceSpan:0,newEventSpan:0,endingSpan:-1,jack:[{intent:"Make the call",disposition:"incorporated",span:0}],jill:[{intent:"Welcome her",disposition:"incorporated",span:1}]},spans,1);
 assert.equal(v.accepted.unifiedReview,1);assert.equal(v.accepted.contributionEvidence.jack[0].evidence,spans[0]);
 assert.equal(unifiedVerdict44({...report,world,actionOutcome:"deferred"},spans,1).narrativeIssues.length,1);
});
test("unified reviewer repairs malformed span on same candidate; no competing reviewer or rewrite",async()=>{
 let authors=0,reviews=0,saved;
 const result=await writeStorybookPage44(ep,1,rows,async a=>{
  if(a.name==="jj44_director")return plan;
  if(a.name==="jj44_storyboard"){authors++;return page}
  if(a.name==="jj44_continuity"){
   reviews++;if(reviews===2)assert.ok(a.input.formatFeedback.length);
   return {...report,world,actionOutcome:"enacted",actionEvidenceSpan:0,newEventSpan:reviews===1?999:0,endingSpan:-1,jack:[{intent:"Tell mother",disposition:"incorporated",span:a.input.candidateSpans.findIndex(x=>x.includes("We agreed to host"))}],jill:[{intent:"Welcome mother",disposition:"incorporated",span:a.input.candidateSpans.findIndex(x=>x.includes("Jill set another plate"))}]};
  }throw Error("Unexpected competing stage: "+a.name);
 },{saveCheckpoint:async x=>{saved=x}});
 assert.equal(authors,1);assert.equal(reviews,2);assert.equal(result.story,page.story);
 let recovered=false;const resumed=await writeStorybookPage44(ep,1,rows,async()=>{throw Error("Approved checkpoint must not invoke AI")},{checkpoint:saved,recordQuality:async q=>{recovered=q.unifiedReview===1}});
 assert.equal(resumed.story,page.story);assert.equal(recovered,true);
});

test("live unified holiday replay cannot pass a call proposal as a completed call",()=>{
 const advice={jack:"Suggest inviting both families to their home.",jill:"Ask Jack to call his mother together rather than leave it for later."};
 const live={story:"Jack nods, a spark of relief in his eyes. “That works. Shall we call my mom together? I don’t want her to feel left out or surprised.” They lean toward Jack's phone, the Christmas tree lights twinkling above as they prepare to weave their families’ hopes into one joyful celebration."};
 assert.equal(explicitCallDeferralIssues44(live,advice).length,1);
 assert.equal(explicitCallDeferralIssues44({story:"Jack taps the call button. Mom’s voice fills the living room. She says she already set the table."},advice).length,0);
});

test("fresh Monday unified review has no contribution or resolution fields and does not stall on optional evidence",async()=>{
 let calls=[],saved;
 const first={...plan,jack:[],jill:[],adventure:{...plan.adventure,solutionStrength:"opening",skillDepth:"understand"}};
 const result=await writeStorybookPage44(ep,0,[],async a=>{
  calls.push(a.name);
  if(a.name==="jj44_director")return first;
  if(a.name==="jj44_storyboard")return opening;
  if(a.name==="jj44_continuity"){
   assert.ok(!a.schema.required.includes("jack"));
   assert.ok(!a.schema.required.includes("jill"));
   assert.ok(!a.schema.required.includes("endingSpan"));
   assert.match(a.instructions,/No coaching has occurred/);
   return {...report,world:{...world,time:"",location:""},newEventSpan:-1};
  }
  throw Error(a.name);
 },{recordQuality:async q=>{saved=q}});
 assert.deepEqual(calls,["jj44_director","jj44_storyboard","jj44_continuity"]);
 assert.equal(result.story,opening.story);
 assert.deepEqual(saved.contributionEvidence,{jack:[],jill:[]});
 assert.equal(saved.newEventEvidence,null);
 assert.equal(saved.world.time,"Not established");
 assert.equal(unifiedVerdict44({pass:false,issues:["Opening contradicts premise."]},[],0).narrativeIssues.length,1);
});
