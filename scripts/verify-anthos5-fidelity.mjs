import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
const read=n=>JSON.parse(fs.readFileSync(new URL('../docs/anthos-5.0/'+n,import.meta.url),'utf8'));
const kinds=['','specification','implementation','technical-test','deployed-test','human-acceptance'];
const nonempty=v=>typeof v==='string'&&v.trim().length>0;
export function evaluate(roadmap,evidence,trace){
 const errors=[];const assert=(ok,msg)=>{if(!ok)errors.push(msg)};
 const ms=roadmap.phases.flatMap(p=>p.milestones), ids=new Set(ms.map(m=>m.id)), levels={};
 assert(roadmap.version==='5.0'&&evidence.version==='5.0'&&roadmap.baseline===evidence.baseline,'Version/baseline mismatch');
 assert(roadmap.phases.length===8&&roadmap.phases.every((p,i)=>p.id==='P'+(i+1)&&p.milestones.length===4&&p.milestones.every((m,j)=>m.id===p.id+'.'+(j+1)))&&ids.size===32,'Expected 8 ordered phases, 32 unique milestones');
 assert(Object.keys(evidence.milestones).length===32&&Object.keys(evidence.milestones).every(id=>ids.has(id)),'Evidence IDs mismatch');
 for(const m of ms){
  const e=evidence.milestones[m.id];let level=0;
  assert(nonempty(m.title)&&nonempty(m.acceptance)&&Array.isArray(m.dependsOn)&&m.dependsOn.every(d=>ids.has(d)&&d!==m.id),'Invalid specification '+m.id);
  if(!e||!Array.isArray(e.records)||!Array.isArray(e.blockers)){errors.push('Missing evidence '+m.id);continue}
  for(const r of e.records){
   const next=level+1;const ok=r.level===next&&r.kind===kinds[next]&&next<=5&&nonempty(r.ref)&&nonempty(r.note)&&(next===1||(/^\d{4}-\d{2}-\d{2}$/.test(r.date||'')&&nonempty(r.revision)))&&(next!==5||r.approved===true&&nonempty(r.reviewer));
   if(!ok){errors.push('Invalid/out-of-order evidence '+m.id+' level '+r.level);break}level=next;
  }
  levels[m.id]=level;
  if(level===5&&e.blockers.length)errors.push('Accepted milestone has blockers '+m.id);
 }
 for(const m of ms)if(levels[m.id]===5&&m.dependsOn.some(d=>levels[d]!==5))errors.push('Unaccepted prerequisite '+m.id);
 const coverage=new Set();
 assert(Array.isArray(trace)&&trace.length>0&&new Set(trace.map(t=>t.id)).size===trace.length,'Invalid traceability IDs');
 for(const t of trace){assert(nonempty(t.requirement)&&nonempty(t.verification)&&Array.isArray(t.milestones)&&t.milestones.length>0&&t.milestones.every(x=>ids.has(x)),'Invalid trace '+t.id);for(const x of t.milestones)coverage.add(x)}
 assert(coverage.size===32,'Traceability does not cover all milestones');
 const cert=evidence.curriculum.certified,bench=evidence.curriculum.benchmarks;
 const unique=a=>new Set(a).size===a.length;
 const validCert=c=>nonempty(c.scenarioId)&&nonempty(c.editionId)&&nonempty(c.digest)&&nonempty(c.reviewer)&&nonempty(c.ref)&&/^\d{4}-\d{2}-\d{2}$/.test(c.date||'')&&c.approved===true;
 assert(Array.isArray(cert)&&cert.length<=120&&cert.every(validCert)&&unique(cert.map(c=>c.scenarioId)),'Invalid certification evidence');
 assert(Array.isArray(bench)&&bench.length<=3&&unique(bench)&&bench.every(id=>cert.some(c=>c.scenarioId===id)),'Invalid benchmark evidence');
 const accepted=Object.values(levels).filter(l=>l===5).length;
 const releaseKeys=['criticalRegressions','privacyFailures','unauthorizedPublicationPaths','readingLiveAIDependencies'];
 assert(releaseKeys.every(k=>evidence.release[k]===null||Number.isInteger(evidence.release[k])&&evidence.release[k]>=0),'Invalid release metrics');
 const software=errors.length===0&&ms.filter(m=>m.id!=='P8.4').every(m=>levels[m.id]===5)&&bench.length===3&&releaseKeys.every(k=>evidence.release[k]===0);
 return {errors,levels,accepted,maturity:Math.round(Object.values(levels).reduce((s,v)=>s+v,0)/160*1000)/10,benchmarks:bench.length,certified:cert.length,software,library:software&&accepted===32&&cert.length===120};
}
export function load(){return evaluate(read('IMPLEMENTATION-ROADMAP.json'),read('ACCEPTANCE-EVIDENCE.json'),read('TRACEABILITY-MATRIX.json'))}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const result=load();console.log(JSON.stringify(result,null,2));
 const mode=process.argv[2]==='--release'?process.argv[3]:null;
 if(result.errors.length||process.argv.length>2&&(!['software','library'].includes(mode)||!result[mode]))process.exitCode=1;
}
