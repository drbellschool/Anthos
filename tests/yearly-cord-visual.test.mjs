import test from "node:test";
import assert from "node:assert/strict";
import {annualProjection,palettes,isColor} from "../account/annual-cord.mjs";
const m=(monthKey,pages,closing)=>({monthKey,approvedSharedPages:{done:pages,total:7},approvedClosing:{done:closing,total:1}});
test("two mutually verified months fill 16 of the fixed 96 goal, not the entire year",()=>{
 const result=annualProjection({months:[m("2027-01-01",7,1),m("2027-02-01",7,1)]});
 assert.equal(result.done,16);assert.equal(result.total,96);assert.equal(result.assigned,16);assert.equal(Math.round(result.done/result.total*100),17);assert.equal(result.complete,2);assert.equal(result.rows.length,12);
});
test("draft chapters, incomplete metric pairs, fake counts, and premature closing cannot manufacture certified checkpoints",()=>{
 const result=annualProjection({months:[{monthKey:"2027-01-01",sharedPreview:{done:7,total:7},approvedSharedPages:{done:7,total:7},milestones:{done:2,total:2}},{monthKey:"2027-02-01",verifiedCheckpoints:8},m("2027-03-01",3,1)]});
 assert.equal(result.done,0);assert.equal(result.assigned,0);assert.equal(result.complete,0);assert.equal(result.rows[0].pilotDone,7);
});
test("partial month tracks only shared evidence; seven pages alone are not a completed dive",()=>{
 const result=annualProjection({months:[m("2027-01-01",7,0),m("2027-03-01",3,0)]});
 assert.equal(result.done,10);assert.equal(result.assigned,16);assert.equal(result.complete,0);assert.equal(result.rows[1].checkpoints,0);
 for(const colors of Object.values(palettes))assert.ok(colors.length===3&&colors.every(isColor));
});
