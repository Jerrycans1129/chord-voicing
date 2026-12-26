import test from 'node:test';
import assert from 'node:assert/strict';
import {LearningRecognizer,PracticeRecognizer} from '../dist/learning.js';
import {qualities,trainingItems,stages} from '../dist/theory.js';
function chordRecognizer(q){
 const pool=trainingItems(stages.find(stage=>stage.id==='quality-'+q));
 const recognizer=new LearningRecognizer(pool,pool);
 return {recognizer,attack(note,held=[],pc=0){
  const match=recognizer.match(held,note,{pc,q});
  return match&&{pc:match.pc,inv:match.inv};
 }};
}
test('all roots and inversions recognize open voicings',()=>{
 for(let q=0;q<qualities.length;q++)for(let pc=0;pc<12;pc++)for(let inv=0;inv<qualities[q].intervals.length;inv++){
  const r=chordRecognizer(q),tones=qualities[q].intervals;
  const bass=36+pc+tones[inv];let match;
  const sequence=[bass,...tones.filter((_,i)=>i!==inv).map(n=>72+pc+n)];
  for(const n of sequence)match=r.attack(n,[],pc);
  assert.deepEqual(match,{pc,inv},`${q}/${pc}/${inv}`);
 }
});
test('candidates recover independently, without a timeout, and ignore octave repetitions',()=>{
 const r=chordRecognizer(0);
 for(const n of [60,72,64,65,77,69])assert.equal(r.attack(n),null);
 assert.deepEqual(r.attack(72),{pc:5,inv:0});
 assert.ok(r.recognizer.candidates.every(c=>c.hits.size===0));
});
test('held foreign notes prevent success until a new correct attack; sustain is not input',()=>{
 const r=chordRecognizer(0);r.attack(60);r.attack(64);
 assert.equal(r.attack(67,[61,67]),null);
 assert.deepEqual(r.attack(60,[60]),{pc:0,inv:0});
 assert.equal(r.attack(64),null);
});
test('first completion is final and next attack starts a fresh attempt',()=>{
 const r=chordRecognizer(0);r.attack(52);r.attack(55);
 assert.deepEqual(r.attack(60),{pc:0,inv:1});
 assert.equal(r.attack(48),null);
 r.recognizer.reset();assert.ok(r.recognizer.candidates.every(c=>c.hits.size===0));
});
test('ambiguous symmetric chords prefer the selected root',()=>{
 const r=chordRecognizer(17);r.attack(60);r.attack(64);
 assert.deepEqual(r.attack(68,[],4),{pc:4,inv:2});
});

test('practice recognition restricts spellings, inversions and ambiguous chord identities to the selected items',()=>{
 const all=stages.filter(s=>s.kind==='quality').flatMap(trainingItems);
 const pool=all.filter(i=>i.label==='D♭'&&i.inv===1||['Csus2','Gsus4'].includes(i.label));
 const recognizer=new PracticeRecognizer(pool);
 function play(keys){
  recognizer.reset();let matches;
  for(const n of keys)matches=recognizer.attack(n,[n]);
  return matches.map(i=>i.label);
 }
 assert.deepEqual(play([65,68,73]),['D♭']);
 assert.deepEqual(play([61,65,68]),[]);
 assert.deepEqual(play([60,62,67]).sort(),['Csus2','Gsus4']);
});

test('exact tags honor the current pool, bass, voicing and selected enharmonic spelling',()=>{
 const preview=trainingItems(stages.find(s=>s.id==='quality-0'));
 const pool=preview.filter(item=>item.label==='D♭'&&item.inv===1);
 const r=new LearningRecognizer(preview,pool);
 const match=keys=>r.match(keys,undefined,{q:0,pc:1});
 assert.deepEqual(match([65,68,73]).tags.map(tag=>tag.label),['D♭']);
 assert.deepEqual(match([61,65,68]).tags,[]);
 assert.deepEqual(match([65,68,73,77]).tags,[]);
 assert.equal(match([65,68,70,73]),null);
});
test('recognition tags both edge inversions but keeps open voicings as name-only matches',()=>{
 const pool=trainingItems(stages.find(s=>s.id==='quality-0'));
 const recognizer=new LearningRecognizer(pool,pool);
 const match=keys=>recognizer.match(keys,undefined,{q:0,pc:11});
 for(const root of [47,59,71,83]){
  const keys=[root-5,root,root+4];
  const tag=match(keys).tags[0];
  assert.equal(tag.label,'B');assert.equal(tag.inv,2);assert.equal(tag.root,root);
  assert.deepEqual(tag.targets,keys);
 }
 const open=match([47,63,78]);
 assert.equal(open.pc,11);assert.deepEqual(open.tags,[]);
});

test('ninths share the training target keys, and exact in-pool labels beat ambiguous chord names',()=>{
 const ninth=trainingItems(stages.find(s=>s.id==='quality-11'));
 const recognizer=new LearningRecognizer(ninth,ninth);
 const match=keys=>recognizer.match(keys,undefined,{q:11,pc:0});
 assert.equal(match([48,62,76,79,82]).tags[0].label,'C9');
 assert.deepEqual(match([60,62,76,79,82]).tags,[]);
 assert.equal(match([47,61,75,78,81]).tags[0].label,'B9');
 assert.deepEqual(match([59,61,75,78,81]).tags,[]);
 const all=stages.filter(s=>s.kind==='quality').flatMap(trainingItems);
 const both=all.filter(i=>i.label==='Csus2'||i.label==='Gsus4');
 const limited=new LearningRecognizer(both,both.filter(i=>i.label==='Gsus4'));
 assert.equal(limited.match([60,62,67],undefined,{q:3,pc:0}).tags[0].label,'Gsus4');
});

test('answer recognition consumes shared notes while keeping extensions, actual held keys and aliases',()=>{
 const recognizer=id=>new PracticeRecognizer(trainingItems(stages.find(stage=>stage.id===id)));
 const play=(r,keys)=>keys.reduce((_,key)=>r.attack(key,[key]),[]).map(i=>i.label);
 for(const [stage,keys,extra,label] of [
  ['triads-uniform',[60,64,67],71,'C'],
  ['sevenths-inv-0',[70,60,64,67],71,'C7'],
  ['level-5-v2',[70,60,64,67],57,'C7']
 ]){
  const r=recognizer(stage);
  assert.ok(play(r,keys).includes(label));
  assert.deepEqual(play(r,[extra]),[]);
 }
 const mixed=recognizer('level-5-v2');
 assert.deepEqual(play(mixed,[60,64,67]),['C']);
 assert.deepEqual(play(mixed,[70]),['C7']);
 const triads=recognizer('triads-uniform');
 play(triads,[60,64,67]);
 assert.deepEqual(triads.attack(71,[64,67,71]).map(c=>c.label),['Em']);
 assert.deepEqual(play(recognizer('quality-0'),[61,65,68]).sort(),['C♯','D♭']);
});
