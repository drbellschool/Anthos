import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {MAX_COMIC_UPLOAD51,validateComicJpeg51,readComicUpload51,importRecord51,isPendingImport51,reviewImportedPage51} from "../api/jj51-import.mjs";
import {pageReady51,pageReviewIssues51} from "../api/jj51-page.mjs";
// Real, minimal 480 by 720 JPEG fixture.
const jpg=Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/wAALCALQAeABAREA/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAA/ALMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/2Q==","base64");
const chapter={day:1,title:"The Weather Report",panels:[{panelNo:1,narration:"6:15 entryway",dialogue:[{speaker:"Jill",text:"Okay. Ready."}],action:"Jill walks in."},{panelNo:2,narration:"",dialogue:[{speaker:"Jack",text:"Where are my keys?"}],action:"Jack checks his phone."}]};
const digest=createHash("sha256").update(jpg).digest("hex"),cd="a".repeat(64),path="comics51/workspace/1-"+digest+"-lease.jpg";
const record=(previous=null)=>importRecord51({previous,bytes:jpg,chapterDigest:cd,path,lease:"lease"});
const ack={digest,safe:true,layoutCorrect:true,titleCorrect:true,confirmedPanels:[1,2]};
test("bounded real portrait JPEG accepted; corrupt and oversize files rejected",()=>{
 assert.deepEqual(validateComicJpeg51(jpg),{width:480,height:720});
 assert.throws(()=>validateComicJpeg51(Buffer.from([255,216,0,255,217])),/valid JPEG/);
 assert.throws(()=>validateComicJpeg51(Buffer.concat([jpg,Buffer.alloc(MAX_COMIC_UPLOAD51)])),/valid JPEG/);
 const truncated=Buffer.concat([jpg.subarray(0,35),Buffer.from([255,217])]);
 assert.throws(()=>validateComicJpeg51(truncated));
 const wrong=Buffer.from(jpg),sof=wrong.indexOf(Buffer.from([255,192]));assert.ok(sof>0);wrong.writeUInt16BE(300,sof+7);
 assert.throws(()=>validateComicJpeg51(wrong),/portrait comic/);
});
test("binary request MIME and bounded size are enforced",async()=>{
 assert.deepEqual(await readComicUpload51(new Request("https://example.test",{method:"POST",headers:{"content-type":"image/jpeg"},body:jpg})),jpg);
 await assert.rejects(readComicUpload51(new Request("https://example.test",{method:"POST",headers:{"content-type":"image/png"},body:jpg})),e=>e.status===415);
 await assert.rejects(readComicUpload51(new Request("https://example.test",{method:"POST",headers:{"content-type":"image/jpeg","content-length":String(MAX_COMIC_UPLOAD51+1)},body:jpg})),e=>e.status===413);
 await assert.rejects(readComicUpload51(new Request("https://example.test",{method:"POST",headers:{"content-type":"image/jpeg"},body:Buffer.alloc(MAX_COMIC_UPLOAD51+1)})),e=>e.status===413);
});
test("import is an unreviewed draft and never counts as ready",()=>{
 const page=record();assert.equal(page.state,"imported");assert.equal(page.digest,digest);assert.equal(page.review,null);assert.ok(isPendingImport51(page));assert.equal(pageReady51(page,cd),false);assert.deepEqual(page.issues,["MANUAL_REVIEW_REQUIRED"]);
});
test("replacement preserves previous safe reviewed art without nested history",()=>{
 const old={state:"ready",path:"old.jpg",digest:"b".repeat(64),chapterDigest:cd,review:{safe:true},issues:[],previous:{path:"older"}};
 const next=record(old);assert.equal(next.previous.path,"old.jpg");assert.equal(next.previous.previous,undefined);assert.equal(record(next).previous.path,"old.jpg");
});
test("manual review must attest every check against exact stored image and script",()=>{
 const page=record();
 for(const input of [{...ack,confirmedPanels:[1]},{...ack,confirmedPanels:[1,1]},{...ack,safe:false},{...ack,titleCorrect:false},{...ack,layoutCorrect:false},{...ack,digest:"b".repeat(64)}])assert.throws(()=>reviewImportedPage51(page,chapter,cd,input,jpg));
 assert.throws(()=>reviewImportedPage51(page,chapter,"b".repeat(64),ack,jpg),/changed/);
 assert.throws(()=>reviewImportedPage51({...page,state:"stale"},chapter,cd,ack,jpg),/changed/);
 assert.throws(()=>reviewImportedPage51(page,chapter,cd,ack,Buffer.concat([jpg,Buffer.from([1])])),/digest/);
 const ready=reviewImportedPage51(page,chapter,cd,ack,jpg);
 assert.equal(ready.reviewMethod,"human_attestation");assert.equal(ready.review.panels[0].transcription,"6:15 entryway Okay. Ready.");assert.deepEqual(pageReviewIssues51(chapter,ready.review),[]);assert.ok(pageReady51(ready,cd));assert.equal(pageReady51(ready,"b".repeat(64)),false);
});
