import {notes} from './theory.js';
import {barSeconds,entryProgress,indexAtLine,EARLY_BARS,EPSILON} from './performance.js';

export function prepareAttempt(card){return {...card,targets:card.kind==='note'?[card.root]:notes(card.root,card.q,card.inv),hits:new Set(),wrong:false,ended:false};}
// Only the opening approach has an anticipatory window. Consecutive questions
// share one contact instant: A ends exclusively and B begins inclusively.
export function stampBoundaries(cards,fromProgress,toProgress,fromSeconds,bpm,spacing=1){
 const boundaryAt=boundary=>fromSeconds+Math.max(0,boundary-fromProgress)*barSeconds(bpm);
 const first=Math.max(0,indexAtLine(fromProgress,spacing)-1);
 const last=Math.min(cards.length-1,Math.max(0,indexAtLine(toProgress,spacing)));
 for(let i=first;i<=last;i++){
  const card=cards[i],entry=entryProgress(i,spacing),start=i===0?entry-EARLY_BARS:entry;
  if(card.startAt===undefined&&toProgress+EPSILON>=start)card.startAt=boundaryAt(start);
  if(card.kind!=='note'&&card.firstBeatCorrect===undefined&&toProgress+EPSILON>=entry+.25){
   card.firstBeatCorrect=isCorrect(card);
   if(!card.firstBeatCorrect&&!card.wrong)card.feedback='incomplete';
  }
  if(card.endAt===undefined&&toProgress+EPSILON>=entry+spacing){
   card.endAt=boundaryAt(entry+spacing);
   if(!isCorrect(card))card.feedback='wrong';
  }
 }
}
export function activeQuestionIndex(cards,seconds){
 return cards.findLastIndex(card=>!card.ended&&card.startAt!==undefined&&seconds+EPSILON>=card.startAt&&(card.endAt===undefined||seconds+EPSILON<card.endAt));
}
export function attackTargets(cards,seconds){
 const index=activeQuestionIndex(cards,seconds);
 return {indices:index<0?[]:[index]};
}
export function targetForNote(card,note){
 if(!card.freeOctaves)return card.targets.includes(note)?note:undefined;
 return card.targets.find(pitch=>pitch===card.root?note===pitch:note%12===pitch%12);
}
export function isCorrect(card){return !card.wrong&&card.targets.every(n=>card.hits.has(n));}
export function canSettle(card,seconds){return !card.ended&&card.endAt!==undefined&&seconds+EPSILON>=card.endAt;}

export function applyAttack(card,note,held=[]){
 if(card.ended)return;
 card.attempted=true;
 const wasCorrect=isCorrect(card);
 const target=targetForNote(card,note);
 if(target===undefined){
  card.wrong=true;
 }else{
  card.hits.add(target);
  if(!card.targets.every(n=>card.hits.has(n)))return;
  card.wrong=held.some(n=>targetForNote(card,n)===undefined);
 }
 if(card.wrong){
  // A complete chord with an extra key held is also a failed attempt.
  card.hits.clear();
  if(wasCorrect)card.lostCorrect=true;
  card.feedback=card.kind==='note'&&!card.practiceClosed?'waiting':'wrong';
 }else{
  card.feedback='correct';
  return true;
 }
}
// At the opening line only A can release the queue. After landing, only B can.
// Finish each repetition with fresh accumulators, retaining A's colour.
export function applyStudyInput(current,next,note,held=[]){
 const matched=applyAttack(current,note,held);
 if(current.wrong)current.feedback='wrong';
 if(matched){
  current.hits.clear();
  next?.hits.clear();
  return !!current.awaitingStart;
 }
 if(current.awaitingStart||!next||!applyAttack(next,note,held))return false;
 next.hits.clear();
 return true;
}
export function practiceBlockedIndex(cards,progress,spacing=1){
 const index=indexAtLine(progress,spacing)-1,card=cards[index];
 return card?.practiceClosed&&!card.practicePassed?index:-1;
}
export function updatePracticeState(cards,progress,spacing=1){
 const index=indexAtLine(progress,spacing)-1,card=cards[index];
 if(!card||card.practiceClosed)return;
 card.practiceClosed=true;
 card.practicePassed=isCorrect(card);
 if(!card.practicePassed){
  card.feedback='wrong';card.hits.clear();
  // B receives a fresh window only after the retry and its preparation beats.
  if(cards[index+1])delete cards[index+1].startAt;
 }
}
export function applyPracticeInput(cards,progress,seconds,note,held=[],spacing=1){
 const blocked=practiceBlockedIndex(cards,progress,spacing);
 const index=blocked>=0?blocked:activeQuestionIndex(cards,seconds);
 const card=cards[index];
 if(!card)return;
 applyAttack(card,note,held);
 if(blocked>=0&&isCorrect(card)){
  card.fadeAt=seconds;card.feedback='wrong';
  return card;
 }
}
