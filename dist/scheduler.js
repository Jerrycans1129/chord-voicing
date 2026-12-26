import {trainingItems,positions,notes,shuffle,STANDARD_RANGE,STUDY_RANGE} from './theory.js';
import {historyStats} from './scoring.js';

// In study, either chord can be played first. Each needs at least one
// key of its own so completing one cannot also complete the other.
function distinctVoicings(a,b){
 return a.some(key=>!b.includes(key))&&b.some(key=>!a.includes(key));
}

export class Scheduler{
 constructor(stage,{history=null,rng=Math.random,balancedOnly=false}={}){
  this.balancedOnly=balancedOnly;
  this.lastStudyChord=null;
  this.items=stage.items??trainingItems(stage);
  this.history=new Map(balancedOnly?[]:this.items.map(item=>[item.id,history?historyStats(history[item.id]).weakness:0]));
  this.levels=new Map();
  this.range=balancedOnly?STUDY_RANGE:STANDARD_RANGE;
  this.positions=new Map(this.items.map(item=>[item.id,stage.roots?.get(item.id)??positions(item.pc,item.q,item.inv,this.range)]));
  this.rng=rng;this.slots=[];this.bag=[];this.rootBags=new Map();this.lastSeen=new Map();this.index=0;this.lastRoot=null;
 }
 record(id,score){
  if(!this.history.has(id)||(score!==0&&score!==1))return;
  this.levels.set(id,((this.levels.get(id)??0)+1-score)/2);
 }
 weight(id){return this.history.get(id)+2*(this.levels.get(id)??0);}
 next(){
  if(!this.balancedOnly&&!this.slots.length)this.slots=shuffle([false,false,false,false,false,false,false,true,true,true],this.rng);
  const reviewSlot=!this.balancedOnly&&this.slots.pop();
  const canUse=(item,root)=>root!==this.lastRoot&&
   (!this.lastStudyChord||distinctVoicings(this.lastStudyChord,notes(root,item.q,item.inv)));
  const eligible=item=>this.positions.get(item.id).some(root=>canUse(item,root));
  let item,source='balanced';
  if(reviewSlot){
   const candidates=this.items.filter(i=>this.weight(i.id)>0&&this.index-(this.lastSeen.get(i.id)??-Infinity)>=4&&eligible(i));
   const total=candidates.reduce((sum,i)=>sum+this.weight(i.id),0);
   if(total){let ticket=this.rng()*total;item=candidates.find(i=>(ticket-=this.weight(i.id))<0);source='review';}
  }
  if(!item){
   if(!this.bag.length)this.bag=shuffle([...this.items],this.rng);
   let at=this.bag.findIndex(i=>eligible(i)&&this.lastSeen.get(i.id)!==this.index-1);
   if(at<0)at=this.bag.findIndex(eligible);
   if(at<0)at=Math.max(0,this.bag.findIndex(i=>this.lastSeen.get(i.id)!==this.index-1));
   [item]=this.bag.splice(at,1);
  }
  const legal=this.positions.get(item.id);
  let roots=this.rootBags.get(item.id);
  if(!roots?.length){roots=shuffle([...legal],this.rng);this.rootBags.set(item.id,roots);}
  const allowed=root=>canUse(item,root);
  const at=roots.findIndex(allowed);
  const root=at>=0?roots.splice(at,1)[0]:legal.find(allowed)??roots.pop();
  if(this.balancedOnly&&item.kind==='chord')this.lastStudyChord=notes(root,item.q,item.inv);
  this.lastRoot=root;this.lastSeen.set(item.id,this.index++);
  return {...item,root,source,reviewSlot};
 }
}
