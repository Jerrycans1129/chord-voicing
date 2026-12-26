import test from 'node:test';import assert from 'node:assert/strict';
import {Scheduler} from '../dist/scheduler.js';
import {stages,trainingItems,positions,notes,STUDY_RANGE} from '../dist/theory.js';
import {prepareAttempt,applyStudyInput} from '../dist/judgment.js';
test('historical snapshot and session-specific weakness use independent final outcomes',()=>{
 const stage=stages[0],id=trainingItems(stage)[0].id,history={[id]:[10,0,0,0]};
 const practice=new Scheduler(stage,{history}),challenge=new Scheduler(stage);
 assert.equal(practice.weight(id),12/14);assert.equal(challenge.weight(id),0);
 history[id][0]=0;assert.equal(practice.weight(id),12/14);
 for(const [score,expected] of [[1,0],[0,.5],[0,.75],[1,.375]]){
  challenge.record(id,score);assert.equal(challenge.levels.get(id),expected);
 }
 assert.equal(new Scheduler(stage).weight(id),0);
});
test('three review opportunities per ten with cooldown, legal octaves and balanced coverage',()=>{
 for(const stage of stages){
  const s=new Scheduler(stage,{history:{}}),seen=new Map(),balanced=new Set();
  let slots=0;
  for(let n=0;n<s.items.length*10;n++){
   const c=s.next();slots+=Number(c.reviewSlot);
   assert.ok(positions(c.pc,c.q,c.inv).includes(c.root));
   if(c.source==='review')assert.ok(n-(seen.get(c.id)??-Infinity)>=4);else balanced.add(c.id);
   seen.set(c.id,n);
  }
  assert.equal(slots,3*s.items.length);assert.equal(balanced.size,s.items.length);
 }
});
test('single legal position works even for four distinct selections sharing a bass',()=>{
 const items=stages.filter(s=>s.kind==='quality').flatMap(trainingItems).filter(i=>i.freeOctaves&&i.pc===1).slice(0,4);
 const s=new Scheduler({items},{history:{}});
 const seen=new Set();for(let i=0;i<100;i++){const card=s.next();assert.equal(card.root,49);seen.add(card.id);}
 assert.equal(seen.size,4);
});

test('study reserves three white keys per side for chord tones, with every legal B2–B5 root available',()=>{
 const roots=Array.from({length:37},(_,i)=>47+i);
 for(const stage of stages.filter(s=>s.route!=='learn')){
  const study=new Scheduler(stage,{balancedOnly:true}),timed=new Scheduler(stage);
  for(const item of study.items){
   const legal=roots.filter(root=>root%12===item.pc&&(item.kind==='note'||notes(root,item.q,item.inv).every(n=>n>=41&&n<=88)));
   assert.ok(legal.length>=2,item.id);
   assert.deepEqual(study.positions.get(item.id),legal,item.id);
   assert.deepEqual(timed.positions.get(item.id),positions(item.pc,item.q,item.inv));
  }
 }
 assert.deepEqual(positions(11,undefined,undefined,STUDY_RANGE),[47,59,71,83]);
 assert.deepEqual(positions(0,undefined,undefined,STUDY_RANGE),[48,60,72]);
 assert.deepEqual(positions(11,0,2,STUDY_RANGE),[47,59,71,83]);
 assert.deepEqual(positions(11,0,0,STUDY_RANGE),[47,59,71]);
});

test('study uses complete balanced bags and every pair supports repeating A and advancing to B',()=>{
 for(const stage of stages.filter(s=>s.route==='train'||s.route==='challenge')){
  const items=trainingItems(stage);
  const s=new Scheduler(stage,{balancedOnly:true,history:{[items[0].id]:[50,0,0,0]}});
  let last=null;
  for(let cycle=0;cycle<5;cycle++){
   const ids=new Set();
   for(let i=0;i<items.length;i++){
    const card=prepareAttempt(s.next());
    assert.equal(card.reviewSlot,false);
    assert.equal(card.source,'balanced');
    assert.ok(positions(card.pc,card.q,card.inv,STUDY_RANGE).includes(card.root));
    if(last){
     assert.notEqual(card.root,last.root);
     for(const key of last.targets)assert.equal(applyStudyInput(last,card,key),false);
     for(const [j,key] of card.targets.entries())assert.equal(applyStudyInput(last,card,key),j===card.targets.length-1);
    }
    ids.add(card.id);last=card;s.record(card.id,0);
   }
   assert.equal(ids.size,items.length);
  }
  assert.equal(s.history.size,0);assert.equal(s.levels.size,0);
 }
});

test('only study changes the octave for identical or nested keys, even with one octave left in the bag',()=>{
 const pool=trainingItems(stages.find(s=>s.id==='level-6-v2'));
 const item=(label,inv)=>pool.find(i=>i.label===label&&i.inv===inv);
 const c=item('C',0),am7=item('Am7',1);
 for(const [a,rootA,b,rootB,expected] of [
  [item('Csus2',0),60,item('Gsus4',1),67,55],
  [c,60,am7,69,57],
  [am7,69,c,60,48],
  [c,60,item('Am',1),69,69] // C and E are shared, but G and A distinguish the two.
 ]){
  const stage={items:[a,b],roots:new Map([[a.id,[rootA]],[b.id,[rootB,rootB-12]]])};
  const rng=()=>.99; // Keep the given item and octave order.
  const study=new Scheduler(stage,{balancedOnly:true,rng});
  for(const expectedRoot of [expected,rootB-12]){
   assert.equal(study.next().root,rootA);
   const next=study.next();
   assert.equal(next.id,b.id);
   assert.equal(next.root,expectedRoot);
  }
  const timed=new Scheduler(stage,{rng});
  assert.equal(timed.next().root,rootA);
  assert.equal(timed.next().root,rootB);
 }
});
