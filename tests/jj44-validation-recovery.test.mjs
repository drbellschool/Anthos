import test from "node:test";
import assert from "node:assert/strict";
import {writeStorybookPage44,parsePage44} from "../api/jj44-storybook.mjs";
const opening={title:"The Envelope",story:"Jack set the envelope on the kitchen table. Jill frowned at the unopened bill, then fetched a pen. Neither was ready to decide how much they should save.",sophia:"That envelope has quite a presence tonight.",jackPrompt:"Should Jack open the bill?",jillPrompt:"Should Jill bring her budget?",events:["The envelope arrived."],openThreads:["The bill remains unopened."],artBrief:"A watercolor kitchen with an envelope on the table.",takeaway:"A shared question is worth asking."};
const page={...opening,title:"A Number on Paper",story:"Jack opened the envelope and read the total aloud. Jill spread her budget on the table and circled the savings column. Jack laughed at his own calculator skills, then moved his chair closer to hers.",events:["Jack opened the envelope.","Jill shared her budget."],openThreads:["They have not agreed on savings."]};
const plan={jack:[{id:"bad",intention:"Open bill",action:"Jack opens envelope"}],jill:[{id:"bad",intention:"Bring budget",action:"Jill shares budget"}],time:"Tuesday evening",location:"Kitchen",newEvent:"Open bill",consequence:"Budget discussed",ending:"Still deciding"};
const metadata={pass:true,issues:[],jack:[{id:"jack-1",disposition:"incorporated",quote:"Jack opened the envelope and read the total aloud."}],jill:[{id:"jill-1",disposition:"incorporated",quote:"Jill spread her budget on the table"}],newEventQuote:"Jack opened the envelope and read the total aloud.",world:{time:"Tuesday evening",location:"Kitchen",change:"Bill opened and budget shared",commitments:"Savings decision still outstanding"},endingQuote:""};
const rows=[{kind:"scene",role:"shared",phase_index:0,body:JSON.stringify(opening)},{kind:"coach",role:"jack",phase_index:0,body:"Yes"},{kind:"coach",role:"jill",phase_index:0,body:"Bring it"}];
const episode={storybook44:{directorRevision:1},title:"Synthetic savings"};
function run(sequence,{rejectOnce=false,confirmIgnored=false}={}){
 let calls=[],reviews=0,authored=0,metadataCalls=0;
 const promise=writeStorybookPage44(episode,1,rows,async args=>{
  calls.push(args.name);
  if(args.name==="jj44_director")return plan;
  if(args.name==="jj44_storyboard"){authored++;return page}
  if(args.name==="jj44_editor"){reviews++;return (rejectOnce&&reviews===1||confirmIgnored&&reviews===2)?{pass:false,issues:["Material contribution missing."]}:{pass:true,issues:[]}}
  if(args.name==="jj44_metadata"){assert.equal(args.input.candidate.story,page.story);const result=sequence[Math.min(metadataCalls++,sequence.length-1)];if(args.schema.required.includes("commitments"))return result.world;if(args.schema.required.some(k=>/^(jack|jill)-\d+$/.test(k)))return Object.fromEntries(args.schema.required.flatMap(k=>{const x=[...result.jack,...result.jill].find(x=>x.id===k);if(!x)return [];const index=args.input.spans.findIndex(span=>span.includes(x.quote)||x.quote.includes(span));return [[k,{disposition:x.disposition,index}]]}));return result}
  throw Error("Unexpected call "+args.name);
 });
 return {promise,calls,counts:()=>({authored,metadataCalls,reviews})};
}
for(const [label,broken] of [
 ["missing intent",{...metadata,jack:[]}],
 ["incorrect ID",{...metadata,jack:[{...metadata.jack[0],id:"jack-9"}]}],
 ["fabricated quote",{...metadata,jack:[{...metadata.jack[0],quote:"This quotation never occurred."}]}],
 ["overlong world",{...metadata,world:{...metadata.world,location:"x".repeat(49)}}]
])test(label+" repairs metadata without regenerating the story",async()=>{const r=run([broken,metadata]);const result=await r.promise;assert.equal(result.story,page.story);assert.equal(r.counts().authored,1);assert.equal(r.counts().metadataCalls,2);assert.ok(parsePage44(JSON.stringify(result),1))});
test("metadata exhaustion is bounded without narrative regeneration",async()=>{const r=run([{...metadata,jack:[]}]);await assert.rejects(r.promise,/METADATA_REPAIR_EXHAUSTED/);assert.deepEqual(r.counts(),{authored:1,metadataCalls:6,reviews:1})});
test("genuine editor rejection regenerates the narrative",async()=>{const r=run([metadata],{rejectOnce:true});await r.promise;assert.equal(r.counts().authored,2)});
test("ignored contribution confirmed by editor regenerates narrative",async()=>{const r=run([{...metadata,jack:[{...metadata.jack[0],disposition:"ignored"}]},metadata],{confirmIgnored:true});await r.promise;assert.equal(r.counts().authored,2)});
test("unsupported ignored verdict retries metadata without rewriting",async()=>{const r=run([{...metadata,jack:[{...metadata.jack[0],disposition:"ignored"}]},metadata]);await r.promise;assert.equal(r.counts().authored,1)});

test("persisted approved checkpoint resumes after metadata exhaustion without author or director",async()=>{
 let saved=null;
 const generator=async args=>{
  if(args.name==="jj44_director")return plan;
  if(args.name==="jj44_storyboard")return page;
  if(args.name==="jj44_editor")return {pass:true,issues:[]};
  if(args.name==="jj44_metadata")return {...metadata,jack:[]};
  throw Error("Unexpected call "+args.name);
 };
 await assert.rejects(writeStorybookPage44(episode,1,rows,generator,{saveCheckpoint:async value=>{saved=value}}),/METADATA_REPAIR_EXHAUSTED/);
 assert.equal(saved.page.story,page.story);
 const calls=[];
 const published=await writeStorybookPage44(episode,1,rows,async args=>{calls.push(args.name);assert.equal(args.input.candidate.story,page.story);return metadata},{checkpoint:saved});
 assert.deepEqual(calls,["jj44_metadata"]);assert.equal(published.story,page.story);
});

test("live new event quote mismatch repairs by selecting a literal source span",async()=>{
 let authors=0,selects=0;
 const result=await writeStorybookPage44(episode,1,rows,async args=>{
  if(args.name==="jj44_director")return plan;
  if(args.name==="jj44_storyboard"){authors++;return page}
  if(args.name==="jj44_editor")return {pass:true,issues:[]};
  if(args.schema.required.includes("eventIndex")){
   selects++;assert.equal(args.input.spans[0],"Jack opened the envelope and read the total aloud.");
   return {eventIndex:0,endingIndex:-1};
  }
  return {...metadata,newEventQuote:"Jack opened the envelope and shared the amount."};
 });
 assert.equal(result.story,page.story);assert.equal(authors,1);assert.equal(selects,1);
});
