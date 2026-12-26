// Musical progress is measured in 4/4 bars. The approach always lasts two bars.
export const BEATS_PER_BAR=4;
export const EARLY_BARS=1/32;
export const LABEL_HEIGHT=36;
export const EPSILON=1e-9;
export const barSeconds=bpm=>240/bpm;
export const entryProgress=(index,spacing=1)=>2+index*spacing;
export const indexAtLine=(progress,spacing=1)=>Math.floor((progress-2+EPSILON)/spacing);
export function stopProgress(cards,mode,spacing=1,progress=0){
 if(mode==='study')return entryProgress(cards[0]?.awaitingStart?0:1,spacing);
 if(mode!=='practice')return Infinity;
 for(let i=Math.max(0,indexAtLine(progress,spacing)-1);i<cards.length;i++){
  if(!cards[i].practicePassed)return entryProgress(i+1,spacing);
 }
 return Infinity;
}
export function motionStep(progress,seconds,bpm,stop=Infinity){
 const boundary=(Math.floor((progress+EPSILON)*BEATS_PER_BAR)+1)/BEATS_PER_BAR;
 const next=Math.min(progress+seconds/barSeconds(bpm),boundary,stop);
 const snapped=Math.abs(next-boundary)<EPSILON?boundary:next;
 return {progress:snapped,movingSeconds:Math.max(0,(snapped-progress)*barSeconds(bpm)),frozen:snapped>=stop-EPSILON};
}
export function labelGeometry(index,progress,height,zoneHeight,spacing=1){
 const phase=progress-index*spacing,line=height-zoneHeight;
 const y=phase<2?-LABEL_HEIGHT-8+phase/2*(line+8):line-LABEL_HEIGHT+Math.min(1,(phase-2)/spacing)*zoneHeight;
 return {y,landed:phase>=2,hidden:phase<0};
}
// A frozen gate excludes the beat that would start the next question.
export function metronomeBeats(progress,bpm,nextBeat,stop=Infinity,horizon=.12){
 const beat=progress*BEATS_PER_BAR,period=60/bpm;
 let next=nextBeat??Math.ceil(beat-EPSILON);
 if(next<beat-.1)next=Math.ceil(beat-EPSILON);
 const events=[];
 while((next-beat)*period<horizon&&next<stop*BEATS_PER_BAR-EPSILON){
  events.push({beat:next,delay:Math.max(0,(next-beat)*period),accent:next%BEATS_PER_BAR===0});next++;
 }
 return {events,nextBeat:next};
}
