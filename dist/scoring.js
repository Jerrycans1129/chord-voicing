export const VERSION='0.12.0';
export const TOTAL_SECONDS=600;
export const PRACTICE_SECONDS=1800;
export const tempoRange=kind=>kind==='note'?[30,120]:[40,180];
export function normalizeBpm(value,kind){
 const [min,max]=tempoRange(kind);
 const number=Number(value);
 return Number.isFinite(number)?Math.max(min,Math.min(max,Math.round(number/10)*10)):90;
}
export function starsFor(score){
 if(score<=0)return 0;
 return score>=90?3:score>=75?2.5:score>=60?2:score>=40?1.5:score>=20?1:.5;
}
export function scoreFor(points,total){return total?Math.floor(points*100/total):0;}
export function colorFor(score){
 const stars=starsFor(score);
 return stars===3?'green':stars>=2?'yellow':'red';
}
export const masteryPercent=kind=>kind==='chord'?95:90;
export function createRun(kind='chord'){return {kind,started:false,seconds:0,total:0,correct:0,lateCorrect:0};}
export function calculateScore(run,duration=TOTAL_SECONDS){
 if(!run.started)return null;
 const accuracy=run.total>0?run.correct/run.total:0;
 const seconds=Math.max(0,Math.min(duration,run.seconds));
 // Use integer points throughout so an exact threshold survives rounding.
 let points=100*run.correct;
 if(run.kind==='chord'){
  points-=5*(run.lateCorrect??0);
  if(100*run.correct<masteryPercent(run.kind)*run.total)points=Math.min(points,89*run.total);
 }
 const score=run.total?Math.floor(points*seconds/(run.total*duration)):0;
 return {...run,accuracy,score,stars:starsFor(score)};
}
export function cleanResults(value,stageIds){
 const results=Object.create(null);
 for(const id of stageIds){
  const stars=value?.[id];
  if(Number.isFinite(stars)&&stars>=0&&stars<=3&&Number.isInteger(stars*2))results[id]={best:{stars}};
 }
 return results;
}

// Historical four-bin records keep their original weights. New independent
// attempts use the failed or passed bin, according to the final checkpoint.
const grades=[0,.5,.75,1];
export function historyStats(counts){
 const valid=Array.isArray(counts)&&counts.length===4&&counts.every(n=>Number.isSafeInteger(n)&&n>=0);
 const total=valid?counts.reduce((sum,n)=>sum+n,0):0;
 const points=valid?counts.reduce((sum,n,i)=>sum+n*grades[i],0):0;
 return {total,accuracy:total?points/total:null,weakness:(total-points+2)/(total+4)};
}
