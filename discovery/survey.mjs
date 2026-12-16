// Anthos Discovery & Direction: authored benchmark, not a validated assessment.
// This module contains no personal information or network access.
export const survey=Object.freeze({
 version:"money-stewardship-draft-1", title:"Money & Stewardship", status:"draft",
 questions:[
 {id:"windfall",title:"Financial priorities",prompt:"An unexpected $500 arrives. Your regular bills are covered. What would feel most worthwhile?",options:["Set it aside for emergencies","Take a memorable trip together","Finish a household project","Pay down debt"],purpose:"Discover priorities when there is financial breathing room.",reflection:"What would help each of you feel that the money was well spent?"},
 {id:"saturday",title:"Use of shared time",prompt:"You both wake up with an entirely free Saturday. Which ending to the day would feel most satisfying?",options:["A neglected project finally finished","A new place explored together","A peaceful day without an agenda","A practical plan for the coming month"],purpose:"Explore how each spouse values time and household effort.",reflection:"How might you create room for both accomplishment and rest?"},
 {id:"purchase",title:"Spending decisions",prompt:"Something you have wanted for months is on sale, but you did not plan to buy it. What would you prefer to do?",options:["Talk together before deciding","Wait a few days and reconsider","Use my agreed personal spending money","Find a lower-cost alternative"],purpose:"Explore shared and individual decision boundaries.",reflection:"What spending agreements would give both of you freedom and reassurance?"},
 {id:"work",title:"Recognition of contributions",prompt:"Which everyday contribution would you most like your spouse to notice?",options:["Keeping track of bills and appointments","Earning or saving money","Maintaining the home and belongings","Making everyday life enjoyable"],purpose:"Identify overlooked contributions without assigning blame.",reflection:"Name one contribution you appreciate that might otherwise go unnoticed."},
 {id:"repair",title:"Repair and replacement decisions",prompt:"A household appliance breaks. Neither option is urgent. Which consideration matters most to you?",options:["Keep the total cost as low as practical","Avoid losing more time to repairs","Choose something durable","Decide together after comparing options"],purpose:"Surface tradeoffs between time, cost and durability.",reflection:"How would you decide when time is worth spending money to save?"},
 {id:"pressure",title:"Managing financial stress",prompt:"An unexpected expense puts pressure on your plans. What response would help you feel supported?",options:["Sit down and make a practical plan","Hear reassurance before discussing numbers","Take a short break before deciding","Find one manageable action we can take together"],purpose:"Identify preferred support under ordinary financial stress.",reflection:"Ask each other what kind of support is useful before offering a solution."},
 {id:"generosity",title:"Generosity",prompt:"You have a little room in the budget to do something good for someone. Which would you most enjoy?",options:["Help a person who needs it","Give toward a cause we value","Host or treat someone we love","Save toward a larger act of generosity"],purpose:"Explore meaningful stewardship and generosity.",reflection:"What is one way to be generous that fits both your values and your means?"},
 {id:"future",title:"Future aspirations",prompt:"What would make you feel proudest of the life you have built together?",options:["Greater financial security","A collection of meaningful memories","A home and projects we built together","A simpler life with less pressure"],purpose:"Explore long-term aspirations rather than evaluate compatibility.",reflection:"What small step could honor both of your hopes this month?"}
 ],
 taskOptions:["Review our household budget","Repair something rather than replace it","Cancel an unused subscription","Sell or donate unused belongings","Set a savings goal together","Compare costs for a planned household purchase"],
 adventureOptions:["A relaxed evening","An outdoor adventure","A creative or hands-on experience","A special meal","A local discovery","Surprise me"],
 budgets:[25,50,100,150,250], durations:[2,4,8],
});
export function validateResponse(r){
 const errors=[];
 for(const q of survey.questions){
  const a=r.answers?.[q.id];
  if(!a || !Number.isInteger(a.own)||!Number.isInteger(a.pred)||a.own<0||a.pred<0||a.own>=q.options.length||a.pred>=q.options.length) errors.push(q.id);
 }
 if(!Array.isArray(r.tasks)||r.tasks.length>3||r.tasks.some(t=>!survey.taskOptions.includes(t))) errors.push("tasks");
 if(typeof r.custom!=="string"||r.custom.length>200) errors.push("custom");
 if(!survey.adventureOptions.includes(r.style)) errors.push("style");
 if(!survey.budgets.includes(r.budget)) errors.push("budget");
 if(!survey.durations.includes(r.duration)) errors.push("duration");
 if(!Array.isArray(r.dates)||!r.dates.length||r.dates.some(d=>typeof d!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)) errors.push("dates");
 if(typeof r.childcare!=="string"||!["Not needed","Arranged","Needs coordination","Prefer at-home"].includes(r.childcare)) errors.push("childcare");
 if(typeof r.notes!=="string"||r.notes.length>300) errors.push("notes");
 return errors;
}
export function reveal(a,b){
 if(!a?.submitted||!b?.submitted||a.consent!==true||b.consent!==true||validateResponse(a).length||validateResponse(b).length) return null;
 return survey.questions.map(q=>({id:q.id,title:q.title,ownA:q.options[a.answers[q.id].own],guessA:q.options[a.answers[q.id].pred],ownB:q.options[b.answers[q.id].own],guessB:q.options[b.answers[q.id].pred],aKnew:a.answers[q.id].pred===b.answers[q.id].own,bKnew:b.answers[q.id].pred===a.answers[q.id].own,reflection:q.reflection}));
}
export function planningBrief(a,b){
 if(!reveal(a,b))return null;
 const ta=[...new Set([...a.tasks,...(a.custom.trim()?[a.custom.trim()]:[])])],tb=[...new Set([...b.tasks,...(b.custom.trim()?[b.custom.trim()]:[])])];
 return {tasks:[...new Set([...ta,...tb])].map(title=>({title,proposedBy:ta.includes(title)&&tb.includes(title)?"Both":ta.includes(title)?"Spouse A":"Spouse B",status:"proposed"})),adventure:{styles:[...new Set([a.style,b.style])],budgetCeiling:Math.min(a.budget,b.budget),maxHours:Math.min(a.duration,b.duration),dates:[...new Set(a.dates.filter(d=>b.dates.includes(d)))].sort(),childcare:[a.childcare,b.childcare],status:"needs_joint_approval"}};
}
export function blank(){return {answers:{},tasks:[],custom:"",style:"",budget:null,duration:null,dates:[],childcare:"",notes:"",submitted:false,consent:false};}
export function fictionalSpouse(){const a=blank();survey.questions.forEach((q,i)=>a.answers[q.id]={own:[0,2,0,2,1,1,2,3][i],pred:[2,0,1,0,0,0,1,2][i]});return {...a,tasks:[survey.taskOptions[0],survey.taskOptions[4]],custom:"",style:"A relaxed evening",budget:100,duration:4,dates:["2027-01-23","2027-01-30"],childcare:"Needs coordination",submitted:true,consent:true};}
