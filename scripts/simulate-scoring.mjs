import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {createRun,calculateScore} from '../dist/scoring.js';
import {prepareAttempt,stampBoundaries,attackTargets} from '../dist/judgment.js';

let gridCases=0,eventCases=0;
for(const duration of [600,1800])for(const seconds of [0,1,duration/2,duration*.9,duration,duration+1]){
 for(let correct=0;correct<=100;correct++){
  for(let fast=0;fast<=correct;fast++){
   const run={...createRun(),started:true,seconds,total:100,correct,lateCorrect:correct-fast};
   const result=calculateScore(run,duration);
   const sum=100*fast+95*(correct-fast);
   const expected=Math.floor(Math.min(sum,correct<95?8900:10000)*Math.min(duration,seconds)/(100*duration));
   assert.equal(result.score,expected);
   if(seconds>=duration)assert.equal(result.stars===3,correct>=95);
   assert.equal(result.score===100,fast===100&&seconds>=duration);
   gridCases++;
  }
  const note=calculateScore({...createRun('note'),started:true,seconds,total:100,correct},duration);
  assert.equal(note.score,Math.floor(correct*Math.min(duration,seconds)/duration));
  gridCases++;
 }
}
for(const kind of ['note','chord'])for(const bpm of kind==='note'?[30,90,120]:[40,120,180]){
 const spacing=kind==='note'?0.25:1;
 for(let i=-10000;i<=10000;i++){
  const seconds=(2+spacing)*240/bpm+i/100000;
  const cards=[60,57].map(root=>prepareAttempt({kind,root,q:0,inv:0}));
  stampBoundaries(cards,0,seconds*bpm/240,0,bpm,spacing);
  assert.deepEqual(attackTargets(cards,seconds).indices,i<0?[0]:[1]);
  if(i>=0)assert.equal(cards[0].endAt,cards[1].startAt);
  eventCases++;
 }
}
const examples=[
 ['95题补齐、5题错',600,95,95],['94题首拍弹齐、6题错',600,94,0],['全题补齐',600,100,100],
 ['全题首拍弹齐',600,100,0],['全题满分、5分钟退出',300,100,0],['全题满分、9分钟退出',540,100,0]
].map(([name,seconds,correct,lateCorrect])=>({name,...calculateScore({...createRun(),started:true,seconds,total:100,correct,lateCorrect})}));
const report={gridCases,eventCases,assertions:'passed',examples};
writeFileSync(new URL('../reports/scoring-simulation.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(gridCases+' score combinations and '+eventCases+' boundary inputs passed');
