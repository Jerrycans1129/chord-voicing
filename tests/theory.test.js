import test from 'node:test';
import assert from 'node:assert/strict';
import {stages,curriculum,qualities,trainingItems,notes,positions,currentProgress} from '../dist/theory.js';
const perfect={best:{stars:3}};
test('recommend the first incomplete group or unfinished Level, in phase order',()=>{
 assert.equal(qualities.length,20);
 assert.deepEqual(curriculum.map(p=>[p.learn.length,p.train.length,p.challenge.length]),[[1,3,1],[2,5,1],[4,8,1],[6,0,1],[0,0,2],[8,0,0]]);
 const results={},completed={};
 const route=stages.filter(s=>s.route!=='learn');
 for(const stage of route){
  assert.equal(stages[currentProgress(results,completed)],stage);
  if(stage.route==='train')completed[stage.id]={accuracy:null};
  else{
   results[stage.id]={best:{stars:2.5}};
   assert.equal(stages[currentProgress(results,completed)],stage);
   results[stage.id]=perfect;
  }
 }
 assert.equal(stages[currentProgress(results,completed)],route.at(-1));
});
test('five shape pools partition Level-2 by spelling and by physical voicing',()=>{
 const groups=curriculum[1].train.slice(0,5).map(trainingItems);
 assert.deepEqual(groups.map(items=>items.length),[30,18,12,24,18]);
 assert.deepEqual(groups.map(items=>new Set(items.map(i=>[i.pc,i.q,i.inv].join())).size),[24,12,12,12,12]);
 assert.deepEqual(groups.flat().map(i=>i.id).sort(),trainingItems(curriculum[1].challenge[0]).map(i=>i.id).sort());
});
test('eight seventh groups partition Level-3 and preserve the Level-2 triad shapes',()=>{
 const {learn,train,challenge:[level]}=curriculum[2];
 assert.equal(level.name,'Level-3\n七和弦');
 assert.deepEqual(learn.map(s=>s.id),['quality-4','quality-5','quality-6','quality-19']);
 assert.equal(stages.filter(s=>s.id==='quality-19').length,1);
 assert.equal(trainingItems(level).find(i=>i.id==='chord:C:19:0').label,'CmMaj7');
 const groups=train.map(trainingItems);
 assert.deepEqual(groups.map(g=>g.length),[40,40,24,24,48,48,24,24]);
 assert.deepEqual(groups.map(g=>new Set(g.map(i=>[i.pc,i.q,i.inv].join())).size),[32,32,24,24,24,24,16,16]);
 assert.deepEqual(groups.flat().map(i=>i.id).sort(),trainingItems(level).map(i=>i.id).sort());
 for(const [index,items] of groups.entries()){
  const base=curriculum[1].train[[0,2,3,4][Math.floor(index/2)]];
  for(const q of [4,5,6,19])assert.equal(items.filter(i=>i.q===q).length,items.length/4);
  for(const {pc,name,q,inv} of items){
   assert.ok((index%2?[1,2]:[0,3]).includes(inv));
   const triad=q===4||q===6?0:1;
   assert.ok(base.items.some(i=>i.name===name&&i.q===triad));
   const keys=notes(60+pc,q,inv);
   keys.splice(3-inv,1);
   assert.deepEqual(keys,notes(60+pc,triad,inv%3));
  }
 }
});
test('all voicings are sorted, unique, close-position and fit C3–C6 for every spelling',()=>{
 for(const stage of stages){
  const items=trainingItems(stage);assert.equal(new Set(items.map(i=>i.id)).size,items.length);
  for(const i of items){
   const roots=positions(i.pc,i.q,i.inv);assert.ok(roots.length);
   for(const root of roots){
    const pitches=i.kind==='note'?[root]:notes(root,i.q,i.inv);
    assert.ok(pitches.every(n=>n>=48&&n<=84));assert.deepEqual(pitches,[...pitches].sort((a,b)=>a-b));
    assert.equal(new Set(pitches).size,pitches.length);assert.ok(pitches.at(-1)-pitches[0]<12);
   }
  }
 }
});
test('existing voicings and quality indices stay compatible',()=>{
 assert.deepEqual(notes(60,0,0),[60,64,67]);assert.deepEqual(notes(60,0,1),[52,55,60]);assert.deepEqual(notes(60,0,2),[55,60,64]);
 assert.deepEqual([1,2,3,0].map(inv=>notes(60,8,inv)),[[50,52,55,60],[52,55,60,62],[55,60,62,64],[60,62,64,67]]);
 assert.deepEqual(qualities.slice(0,9).map(q=>q.intervals),[[0,4,7],[0,3,7],[0,5,7],[0,2,7],[0,4,7,10],[0,3,7,10],[0,4,7,11],[0,5,7,10],[0,2,4,7]]);
});
test('comprehensive stages contain exactly their declared qualities',()=>{
 const levels=stages.filter(s=>s.comprehensive&&s.kind!=='note');
 assert.deepEqual(levels.map(s=>[...new Set(s.combos.map(c=>c.q))]),[[0,1],[4,5,6,19],[2,3,8,7,9,10],[0,1,4,5,6,19],[0,1,4,5,6,19,2,3,8,7,9,10]]);
 assert.deepEqual(levels.map(s=>s.id),['level-2','level-3-v2','level-4-v2','level-5-v2','level-6-v2']);
});
test('ninth chords have one free-octave node and roots only in the leftmost octave',()=>{
 for(const q of [11,12,13]){
  const node=stages.find(s=>s.id===`quality-${q}`);
  assert.equal(node.children,undefined);
  for(const item of trainingItems(node)){
   assert.equal(item.freeOctaves,true);assert.equal(item.inv,0);
   assert.deepEqual(positions(item.pc,item.q,item.inv),[48+item.pc]);
  }
 }
});
