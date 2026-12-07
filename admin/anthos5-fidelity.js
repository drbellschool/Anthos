(()=>{"use strict";
const host=document.getElementById("anthos5Fidelity");if(!host)return;
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
async function render(){try{
const base="/docs/anthos-5.0/";const [road,evidence]=await Promise.all(["IMPLEMENTATION-ROADMAP.json","ACCEPTANCE-EVIDENCE.json"].map(async n=>{const r=await fetch(base+n,{cache:"no-store",credentials:"same-origin"});if(!r.ok)throw Error("unavailable");return r.json()}));
if(road.version!=="5.0"||road.baseline!==evidence.baseline||road.phases.length!==8)throw Error("version mismatch");
const entries=road.phases.flatMap(p=>p.milestones);if(entries.length!==32||entries.some(m=>!evidence.milestones[m.id]))throw Error("incomplete register");
const levels=["Not started","Specified","Implemented","Technically verified","Operationally verified","Human accepted"];
const level=m=>{const e=evidence.milestones[m.id];let n=0;for(const r of e.records){if(r.level!==n+1||r.level>5)break;n++}return e.blockers.length&&n===5?4:n};
const accepted=entries.filter(m=>level(m)===5).length,maturity=Math.round(entries.reduce((s,m)=>s+level(m),0)/160*1000)/10;
host.replaceChildren(node("h3","Anthos 5.0 — Implementation fidelity"),node("p",accepted+"/32 human-accepted milestones · "+maturity+"% evidence-stage maturity · "+evidence.curriculum.benchmarks.length+"/3 benchmarks · "+evidence.curriculum.certified.length+"/120 certified comics"),node("p","Evidence register dated "+evidence.asOf+". Maturity is not product completion or a release decision.","hint"));
for(const p of road.phases){const d=node("details",undefined,"feature-row");const summary=node("summary",p.id+" · "+p.name+" — "+p.milestones.filter(m=>level(m)===5).length+"/4 accepted","feature-row-head");d.append(summary);const content=node("div",undefined,"feature-detail");
for(const m of p.milestones){const e=evidence.milestones[m.id];content.append(node("h4",m.id+" "+m.title+" — "+levels[level(m)]),node("p",m.acceptance));for(const r of e.records)content.append(node("p",r.kind+": "+r.note+" ["+r.ref+"]","hint"));for(const b of e.blockers)content.append(node("p","Blocker: "+b,"hint"))}d.append(content);host.append(d)}
}catch{host.replaceChildren(node("h3","Anthos 5.0 — Implementation fidelity"),node("p","Evidence register unavailable; no progress inferred.","hint"))}}
render();
})();