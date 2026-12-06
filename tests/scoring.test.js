import test from 'node:test';import assert from 'node:assert/strict';
import {createRun,calculateScore,starsFor,scoreFor,colorFor,normalizeBpm,cleanResults,VERSION} from '../dist/scoring.js';
const run=(changes={})=>({...createRun(),started:true,seconds:600,total:100,correct:100,minBpm:90,...changes});
test('no attempt is blank; an initiated empty attempt is a finite zero-star score',()=>{
 assert.equal(calculateScore(createRun()),null);
 const score=calculateScore(run({seconds:0,total:0,correct:0}));assert.equal(score.score,0);assert.equal(score.stars,0);
});
test('half-star thresholds are exact and never round a near miss upward',()=>{
 assert.equal(starsFor(0),0);assert.equal(starsFor(.000001),.5);
 for(const [threshold,stars] of [[20,1],[40,1.5],[60,2],[75,2.5],[90,3]]){
  assert.equal(starsFor(threshold),stars);assert.equal(starsFor(threshold-.00001),stars-.5);
 }
});
test('pause and training settings do not reduce fixed challenge scores',()=>{
 for(const changes of [{},{paused:true,shownKeyboard:true},{minBpm:40}])assert.equal(calculateScore(run(changes)).score,100);
 assert.equal(calculateScore(run({seconds:300})).stars,1.5);
 assert.equal(calculateScore(run({seconds:540})).stars,3);
});
test('only finite half-star ratings are restored, with no run parameters',()=>{
 const saved=cleanResults({a:2.5,b:3,c:0,d:4,e:1.2,f:{best:{stars:3}}},['a','b','c','d','e','f']);
 assert.deepEqual({...saved},{a:{best:{stars:2.5}},b:{best:{stars:3}},c:{best:{stars:0}}});
 assert.equal(normalizeBpm(80),80);
});

test('BPM is clamped to steps of ten from 40–180 and does not change ratings',()=>{
 for(const [input,expected] of [[0,40],[39,40],[40,40],[89,90],[91,90],[137,140],[179.8,180],[999,180],['',40],['bad',90]])assert.equal(normalizeBpm(input),expected);
 for(let bpm=90;bpm<=180;bpm++)assert.equal(calculateScore(run({bpm})).stars,3);
});

test('integer scores and colors share the whole-star thresholds',()=>{
 for(const [points,total,score,color] of [[249.75,250,99,'green'],[29,50,58,'red'],[0,0,0,'red'],[59.75,100,59,'red'],[60,100,60,'yellow'],[89.75,100,89,'yellow'],[90,100,90,'green'],[10,10,100,'green']]){
  assert.equal(scoreFor(points,total),score);assert.equal(colorFor(score),color);
 }
});

test('early exits scale accuracy by the active fraction of either session before flooring',()=>{
 for(const duration of [600,1800]){
  for(const [seconds,expected] of [[5,0],[duration/2,50],[duration-.1,99],[duration,100],[duration+3,100]]){
   const result=calculateScore(run({seconds,total:1,correct:1}),duration);
   assert.equal(result.score,expected);assert.equal(result.accuracy,1);
  }
  assert.equal(calculateScore(run({total:4,correct:3,lateCorrect:1,seconds:duration*.8}),duration).score,59);
 }
});

test('final chord accuracy gates three stars before the duration penalty; late and interrupted answers earn 95',()=>{
 for(const [correct,lateCorrect,seconds,score] of [
  [95,95,600,90],[94,0,600,89],[94,0,300,44],[60,0,600,60],
  [100,100,600,95],[100,1,600,99],[100,0,600,100],[95,95,300,45]
 ]){
  assert.equal(calculateScore(run({correct,lateCorrect,seconds})).score,score);
 }
 assert.equal(calculateScore(run({kind:'note',correct:90})).stars,3);
 assert.equal(calculateScore(run({kind:'note',correct:89})).score,89);
 assert.equal(normalizeBpm(10,'note'),30);assert.equal(normalizeBpm(135,'note'),120);
});
