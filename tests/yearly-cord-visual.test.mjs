import test from "node:test";
import assert from "node:assert/strict";
import {annualProjection,exampleRows,palettes,isColor} from "../account/annual-cord.mjs";
test("a sample with two verified eight-checkpoint months fills 16 of 96, not 100% of the year",()=>{
 const result=annualProjection({months:[{monthKey:"2027-01-01",verifiedCheckpoints:8},{monthKey:"2027-02-01",verifiedCheckpoints:8}]});
 assert.equal(result.done,16);assert.equal(result.total,96);assert.equal(Math.round(result.done/result.total*100),17);assert.equal(result.complete,2);assert.equal(result.rows.length,12);
});
test("draft chapters, monthly milestones and approved page totals cannot manufacture certified checkpoints",()=>{
 const result=annualProjection({months:[{monthKey:"2027-01-01",sharedPreview:{done:7,total:7},approvedSharedPages:{done:7,total:7},milestones:{done:2,total:2}},{monthKey:"2027-02-01",verifiedCheckpoints:12}]});
 assert.equal(result.done,0);assert.equal(result.complete,0);assert.equal(result.rows[0].pilotDone,7);assert.equal(result.rows[1].checkpoints,0);
});
test("all three original-style example rings use the full-year scale and all presets have three valid colors",()=>{
 for(const count of [24,48,96])assert.equal(exampleRows(count).reduce((a,m)=>a+m.checkpoints,0),count);
 for(const colors of Object.values(palettes))assert.ok(colors.length===3&&colors.every(isColor));
});
