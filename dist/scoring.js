export const VERSION='0.5.0';
export const TOTAL_SECONDS=600;
export const PRACTICE_SECONDS=1800;
export function normalizeBpm(value){
 const number=Number(value);
 return Number.isFinite(number)?Math.max(40,Math.min(180,Math.round(number/10)*10)):90;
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
export function createRun(){return {started:false,seconds:0,total:0,correct:0};}
export function calculateScore(run,duration=TOTAL_SECONDS){
 if(!run.started)return null;
 const accuracy=run.total>0?run.correct/run.total:0;
 const seconds=Math.max(0,Math.min(duration,run.seconds));
 const score=run.total?Math.floor(100*run.correct*seconds/(run.total*duration)):0;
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

export const grades=[0,.5,.75,1];
export function questionScore(first,last){
 if(first)return last?1:.75;
 return last?0.5:0;
}
export function historyStats(counts){
 const valid=Array.isArray(counts)&&counts.length===4&&counts.every(n=>Number.isSafeInteger(n)&&n>=0);
 const total=valid?counts.reduce((sum,n)=>sum+n,0):0;
 const points=valid?counts.reduce((sum,n,i)=>sum+n*grades[i],0):0;
 return {total,accuracy:total?points/total:null,weakness:(total-points+2)/(total+4)};
}
