import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {createRun,calculateScore} from '../dist/scoring.js';
import {prepareAttempt,stampBoundaries,attackTargets} from '../dist/judgment.js';
import {earlySeconds} from '../dist/performance.js';
let gridCases=0,eventCases=0;
for(const seconds of [0,1,60,300,600,900,1620,1800]){
 let previous=-1;
 for(let correct=0;correct<=10000;correct++){
  const result=calculateScore({...createRun(),started:true,seconds,total:10000,correct});
  const expected=Math.floor(correct*Math.min(600,seconds)/60000);
  assert.ok(Math.abs(result.score-expected)<1e-10);assert.ok(result.score>=previous);previous=result.score;
  gridCases++;
 }
}
for(let i=-10000;i<=10000;i++){
 const seconds=8-earlySeconds(90)+i/100000,progress=seconds*90/240;
 const cards=[prepareAttempt({kind:'chord',root:60,q:0,inv:0}),prepareAttempt({kind:'chord',root:57,q:1,inv:0})];
 stampBoundaries(cards,0,progress,0,90);
 assert.deepEqual(attackTargets(cards,seconds).indices,i<0?[0]:[1]);eventCases++;
}
const examples=[['全对完成',600,100],['全对5分钟退出',300,100],['全对9分钟退出',540,100],['90%正确率完成',600,90]].map(([name,seconds,correct])=>({name,...calculateScore({...createRun(),started:true,seconds,total:100,correct})}));
const report={gridCases,eventCases,assertions:'passed',examples};
writeFileSync(new URL('../reports/scoring-simulation.json',import.meta.url),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
