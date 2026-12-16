import {positions,qualities,shuffle} from './theory.js';
import {prepareAttempt,targetForNote} from './judgment.js';

// Keep the actual MIDI notes of an arpeggio until its candidate completes.
export class LearningRecognizer {
 constructor(preview,pool){
  const groups=new Map();
  const key=item=>item.pc+':'+item.q;
  for(const item of preview){
   if(groups.has(key(item)))continue;
   const intervals=qualities[item.q]?.intervals??[0];
   groups.set(key(item),{pc:item.pc,q:item.q,tones:intervals.map(n=>(item.pc+n)%12),hits:new Set(),labels:[]});
  }
  for(const item of pool){
   const group=groups.get(key(item));
   if(!group)continue;
   for(const root of positions(item.pc,item.q,item.inv)){
    group.labels.push(prepareAttempt({...item,root}));
   }
  }
  this.candidates=[...groups.values()];
  this.reset();
 }
 reset(){
  this.pending=null;
  for(const candidate of this.candidates)candidate.hits.clear();
 }
 match(held,note,preferred){
  const matches=[];
  for(const candidate of this.candidates){
   const {tones,hits,pc,q}=candidate;
   if(note!==undefined){
    if(!tones.includes(note%12)){hits.clear();continue;}
    hits.add(note);
   }
   if(held.some(n=>!tones.includes(n%12)))continue;
   const inHand=tones.every(t=>held.some(n=>n%12===t));
   const played=inHand?held:[...hits,...held];
   if(!inHand&&(note===undefined||!tones.every(t=>played.some(n=>n%12===t))))continue;
   const tags=candidate.labels.filter(card=>{
    const targets=new Set(played.map(n=>targetForNote(card,n)));
    return !targets.has(undefined)&&targets.size===card.targets.length;
   });
   matches.push({pc,q,inv:tags[0]?.inv??tones.indexOf(Math.min(...played)%12),tags,inHand,size:tones.length});
  }
  if(matches.length){
   const finished=new Set(matches.map(match=>match.q));
   for(const candidate of this.candidates)if(finished.has(candidate.q))candidate.hits.clear();
  }
  shuffle(matches).sort((a,b)=>Number(!!b.tags.length)-Number(!!a.tags.length)
   ||Number(b.inHand)-Number(a.inHand)||b.size-a.size
   ||Number(b.q===preferred.q)-Number(a.q===preferred.q)
   ||Number(b.pc===preferred.pc)-Number(a.pc===preferred.pc));
  return matches[0]??null;
 }
}

// Keep only the spellings and bass positions that were selected for this session.
export class PracticeRecognizer {
 constructor(items){
  const groups=new Map();
  for(const item of items){
   const key=item.pc+':'+item.q;
   if(!groups.has(key)){
    const intervals=item.kind==='note'?[0]:qualities[item.q].intervals;
    groups.set(key,{items:[],tones:intervals.map(n=>(item.pc+n)%12),hits:new Set(),bass:Infinity});
   }
   groups.get(key).items.push(item);
  }
  this.groups=[...groups.values()];
 }
 reset(){
  for(const group of this.groups){group.hits.clear();group.bass=Infinity;}
 }
 attack(note,held){
  const matches=[],completed=[];
  for(const group of this.groups){
   const {tones,hits}=group;
   if(!tones.includes(note%12)){hits.clear();group.bass=Infinity;continue;}
   hits.add(note%12);group.bass=Math.min(group.bass,note);
   if(held.some(key=>!tones.includes(key%12))){
    if(hits.size===tones.length){hits.clear();group.bass=Infinity;}
    continue;
   }
   if(tones.every(pc=>held.some(key=>key%12===pc))){
    group.bass=Math.min(...held);
    for(const pc of tones)hits.add(pc);
   }
   if(hits.size!==tones.length)continue;
   const inv=tones.indexOf(group.bass%12);
   const labels=group.items.filter(item=>item.kind==='note'||item.inv===inv);
   if(labels.length){matches.push(...labels);completed.push(tones);}
   hits.clear();group.bass=Infinity;
  }
  // Finish all interpretations of this attack together. Only a strict
  // extension (e.g. C followed by B-flat for C7) may reuse an arpeggio.
  if(completed.length)for(const group of this.groups){
   if(!group.hits.size)continue;
   if(completed.every(tones=>group.tones.length>tones.length&&tones.every(pc=>group.tones.includes(pc))))continue;
   group.hits.clear();group.bass=Infinity;
  }
  return matches;
 }
}
