import {LearningRecognizer,PracticeRecognizer} from './learning.js';
import {stages,names,qualities,inversionNames,curriculum,routes,currentProgress,trainingItems,exerciseKind,shuffle,STANDARD_RANGE} from './theory.js';
import {BUILD_REVISION} from './build.js';
import {Scheduler} from './scheduler.js';
import {VERSION,TOTAL_SECONDS,PRACTICE_SECONDS,scoreFor,colorFor,masteryPercent,historyStats,normalizeBpm,tempoRange,createRun,calculateScore,cleanResults} from './scoring.js';
import {activeQuestionIndex,prepareAttempt,stampBoundaries,attackTargets,targetForNote,applyAttack,applyStudyInput,applyPracticeInput,updatePracticeState,practiceBlockedIndex,isCorrect,canSettle} from './judgment.js';
import {motionStep,stopProgress,labelGeometry,metronomeBeats,entryProgress,indexAtLine,EARLY_BARS,EPSILON} from './performance.js';
const $=id=>document.getElementById(id);
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
const save=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));}catch{}};
const recordsVersionKey='voicing-records-generation';
function clearStoredRecords(){
 // Only keys owned by this app are removed. Tips and the generation marker survive.
 for(let i=localStorage.length-1;i>=0;i--){
  const key=localStorage.key(i);
  if(key.startsWith('voicing-')&&key!==recordsVersionKey&&key!=='voicing-tips')localStorage.removeItem(key);
 }
}
let generation=read(recordsVersionKey,null);
if(!generation){
 try{clearStoredRecords();generation='routes-v1';save(recordsVersionKey,generation);}catch{generation='routes-v1';}
}
const recordKey=name=>'voicing-'+generation+'-'+name;
// The old two-route edition awarded stars for hand-shape groups as well as Levels.
try{localStorage.removeItem(recordKey('stars'));}catch{}
const results=cleanResults(read(recordKey('level-stars'),{}),stages.filter(s=>s.route==='challenge').map(s=>s.id));
const completed=Object.create(null);
for(const stage of stages){
 const record=read(recordKey('practice-'+stage.id),null);
 if(record&&(record.accuracy===null||Number.isFinite(record.accuracy)&&record.accuracy>=0&&record.accuracy<=1))completed[stage.id]=record;
}
const qualityStages=stages.filter(stage=>stage.kind==='quality');
const qualityOrder=qualityStages.map(stage=>stage.combos[0].q);
const catalogue=qualityStages.flatMap(stage=>trainingItems(stage).sort((a,b)=>a.pc-b.pc||names[a.pc].indexOf(a.name)-names[b.pc].indexOf(b.name)||a.inv-b.inv));
const history=Object.create(null);
let tips=['慢练！慢练！慢练！'];
if(globalThis.fetch)fetch('./practice-tips.txt').then(response=>{
 if(!response.ok)throw Error('读取提示语失败');
 return response.text();
}).then(text=>{tips=text.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);})
 .catch(error=>console.warn('使用备用练琴提示语',error));
let selection=null,sessionStage=null,practiceSource=null;
const freeSelection=new Set();
function countsFor(id){
 const counts=read(recordKey('history-'+id),history[id]);
 return historyStats(counts).total?counts:[0,0,0,0];
}
function remember(id,score){
 const epoch=generation;
 const update=()=>{if(read(recordsVersionKey,generation)!==epoch)return;const counts=countsFor(id);counts[score===1?3:0]++;history[id]=counts;save(recordKey('history-'+id),counts);};
 if(globalThis.navigator?.locks)void navigator.locks.request('voicing-history-'+id,update);
 else update();
}
let stageIndex=currentProgress(results,completed);
let selectedRoute=null;
let scheduler,settled=0,run=createRun();
let mode='challenge';
let learningActive=false,learningState=null,recognizer=null;
let bpm=120;
const practiceSettings={metronomeOn:true,bpm:90,noteBpm:90};
let labelBars=1;
const topOf=index=>entryProgress(index,labelBars);
const lineIndex=progress=>indexAtLine(progress,labelBars);
function practiceTempoKey(stage){return exerciseKind(stage)==='note'?'noteBpm':'bpm';}
let cards=[],elements=[],firstPainted=0,elapsed=0,previous=0,running=false,started=false,finished=false;
let sessionSeconds=0,strikeFlashAt=-Infinity;
let practiceCountIn=null,draining=false,queueClosed=false,lastContact=-1;
let answerView=null,answerReturn=null;
let reviewRecognizer=null,reviewMatches=[];
const KEYBOARD_MS=250;
const LABEL_FADE_SECONDS=.18;
const MAX_SECONDS=TOTAL_SECONDS;
let screenLock=null,screenLockGeneration=0;
function releaseScreenLock(){
 screenLockGeneration++;
 const lock=screenLock;screenLock=null;
 if(lock)void lock.release().catch(()=>{});
}
async function keepScreenAwake(){
 const wakeLock=globalThis.navigator?.wakeLock;
 if(!running||document.hidden||!wakeLock)return;
 const generation=++screenLockGeneration;
 try{
  const lock=await wakeLock.request('screen');
  // A request may finish after pause, restart, or leaving the page.
  if(generation!==screenLockGeneration||!running||document.hidden){await lock.release();return;}
  screenLock=lock;
  lock.addEventListener('release',()=>{if(screenLock===lock)screenLock=null;});
 }catch{/* Unsupported or denied wake locks must not interrupt practice. */}
}
// Prefer explicit phone signals; screen size (not window size) avoids treating
// a narrow tablet or desktop window as a phone. The fallback is touch-only.
function isPhoneDevice(){
 const nav=globalThis.navigator||{},ua=nav.userAgent||'';
 if(/iPad/i.test(ua)||(/Macintosh/i.test(ua)&&nav.maxTouchPoints>1))return false;
 if(nav.userAgentData?.mobile||/iPhone|iPod|Android.*Mobile/i.test(ua))return true;
 const screen=globalThis.screen;
 return !!(screen&&Math.min(screen.width,screen.height)>0&&Math.min(screen.width,screen.height)<=500&&matchMedia('(pointer: coarse)').matches);
}
const phoneLayout=isPhoneDevice();
$('instrument').dataset.phone=String(phoneLayout);
let keyboardBlurOn=true;
function updateKeyboardBlur(){
 $('instrument').dataset.running=String(running);
 const scene=mode!=='challenge'&&started;
 $('instrument').dataset.practiceScene=String(scene);
 $('instrument').dataset.study=String(mode==='study'&&started);
 $('instrument').dataset.keysUp=String(!!answerView||(scene&&finished));
 // Enter study with the keyboard already down. Only answer previews move it.
 $('keyboard').style.transition=mode==='study'&&!answerView&&!answerReturn?'none':'';
 $('instrument').dataset.midiFeedback=String(!scene||!!answerView||finished);
 $('instrument').dataset.performance=String(!learningActive&&started&&(!finished||scene));
 $('instrument').dataset.challenge=String(mode==='challenge'&&started&&!finished);
 $('instrument').dataset.paused=String(started&&!finished&&!running);
 $('instrument').dataset.hideKeys=String(phoneLayout&&keyboardBlurOn);
 $('keyboard').dataset.obscured=String(running&&keyboardBlurOn&&!phoneLayout);
 $('keyboard-frost').hidden=phoneLayout||!keyboardBlurOn;
 $('keyboard-frost').dataset.obscured=String(running&&keyboardBlurOn&&!phoneLayout);

}
let metronomeOn=true;
let audioContext=null,nextAudioBeat=null,lastAudioBeat=-1,audioBarOffset=0;
const clicks=new Set();
function updateMetronome(){
 $('metronome').textContent=metronomeOn?'开':'关';
 $('metronome').setAttribute('aria-pressed',String(metronomeOn));
}
function stopMetronome(){
 for(const oscillator of clicks){if(oscillator.scheduledAt<=audioContext.currentTime)lastAudioBeat=Math.max(lastAudioBeat,oscillator.scheduledBeat);oscillator.cancelled=true;oscillator.stop();oscillator.disconnect();}
 clicks.clear();nextAudioBeat=null;
}
function releaseAudio(){
 stopMetronome();
 const context=audioContext;audioContext=null;
 // iOS can retain a silent/interrupted context after screen lock, even when
 // resume() resolves. Recreate it inside the next play/toggle user gesture.
 if(context&&context.state!=='closed')try{void context.close().catch(()=>{});}catch{}
}
function unlockAudio(){
 if(!metronomeOn)return;
 try{
  const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(!Audio){metronomeOn=false;updateMetronome();return;}
  if(audioContext&&audioContext.state!=='running')releaseAudio();
  audioContext??=new Audio();
  const context=audioContext;
  context.resume().catch(()=>{
   // A late rejection from a discarded context must not stop its replacement.
   if(audioContext===context)releaseAudio();
  });
 }catch{releaseAudio();}
}
function scheduleMetronome(){
 if(!running||!metronomeOn||audioContext?.state!=='running')return;
 const recovery=practiceCountIn?.beats;
 // The count-in advances audio while the falling labels remain stationary.
 const audioProgress=elapsed+audioBarOffset+(recovery??0)/4;
 let stop=stopProgress(cards,mode,labelBars,elapsed);
 // Audio is scheduled ahead of rendering. Exclude the next bar's downbeat as
 // soon as the final card is known, including the approach to the deadline.
 if(mode==='practice'&&!canReachLine(lastContact+1))stop=Math.min(stop,topOf(lastContact+1));
 const audioStop=recovery===undefined?stop+audioBarOffset:elapsed+audioBarOffset+1;
 const schedule=metronomeBeats(audioProgress,bpm,nextAudioBeat??Math.max(Math.ceil(audioProgress*4-EPSILON),lastAudioBeat+1),audioStop);
 nextAudioBeat=schedule.nextBeat;
 for(const {beat,delay,accent} of schedule.events){
  const time=audioContext.currentTime+delay;
  const oscillator=audioContext.createOscillator(),gain=audioContext.createGain();
  oscillator.frequency.setValueAtTime(accent?1400:1000,time);
  gain.gain.setValueAtTime(0,time);
  gain.gain.linearRampToValueAtTime(accent?.22:.15,time+.002);
  gain.gain.exponentialRampToValueAtTime(.001,time+.055);
  oscillator.connect(gain);gain.connect(audioContext.destination);
  clicks.add(oscillator);
  const context=audioContext;
  oscillator.onended=()=>{if(!oscillator.cancelled&&context===audioContext&&oscillator.scheduledAt<=context.currentTime)lastAudioBeat=Math.max(lastAudioBeat,beat);clicks.delete(oscillator);oscillator.disconnect();gain.disconnect();};
  oscillator.scheduledBeat=beat;oscillator.scheduledAt=time;
  oscillator.start(time);oscillator.stop(time+.06);
 }
}
updateMetronome();
function updateTimer(){
 $('training-time').hidden=mode==='study';
 if(mode==='study')return;
 const seconds=Math.max(0,Math.ceil((mode==='challenge'?MAX_SECONDS:PRACTICE_SECONDS)-sessionSeconds));
 $('training-time').textContent=`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
}

const whitePC=[0,2,4,5,7,9,11],centers=new Map(),keyBounds=new Map(),answerDots=new Map(),midiKeys=new Map();
let keyboardRange;
function setKeyboardRange(range){
 if(keyboardRange===range)return;
 keyboardRange=range;
 const {firstKey,lastKey}=range;
 const pitches=Array.from({length:lastKey-firstKey+1},(_,i)=>firstKey+i);
 const isWhite=midi=>whitePC.includes(midi%12);
 const whiteCount=pitches.filter(isWhite).length;
 const pitchName=midi=>names[midi%12][0]+(Math.floor(midi/12)-1);
 $('instrument').setAttribute('aria-label',`和弦掉落区和 ${pitchName(firstKey)} 至 ${pitchName(lastKey)} 参照键盘`);
 $('instrument').style.setProperty('--white-keys',String(whiteCount));
 centers.clear();keyBounds.clear();answerDots.clear();midiKeys.clear();
 $('keyboard').replaceChildren();$('lanes').replaceChildren();
 let column=0;
 for(const midi of pitches){
  const white=isWhite(midi),x=(column+(white ? .5 : 0))/whiteCount;
  centers.set(midi,x);
  const width=(white?1:.58)/whiteCount,left=x-width/2;
  keyBounds.set(midi,{left,right:left+width});
  const key=document.createElement('div');key.className=`key ${white?'white':'black'}`;key.style.left=`${left*100}%`;key.style.width=`${width*100}%`;
  const dot=document.createElement('span');dot.className='answer-dot';dot.hidden=true;dot.setAttribute('aria-hidden','true');key.append(dot);answerDots.set(midi,dot);
  key.dataset.midi=String(midi);midiKeys.set(midi,key);
  $('keyboard').append(key);
  if(white){const lane=document.createElement('div');lane.className=`lane ${midi%12===0?'octave':''}`;lane.style.left=`${column/whiteCount*100}%`;$('lanes').append(lane);column++;}
 }
 paintMidi();
}
// MIDI is input-only: track physical keys separately for each device/channel.
// Sustain affects visual sounding notes only, never answer recognition.
let midiAccess=null,midiConnecting=false;
const midiInputs=new Map(),midiHeld=new Map(),midiPedals=new Map();
// A held key stays lit across a mode change, but only fresh attacks enter its recognizer.
const ignoredAttacks=new WeakMap();
function isolateMidiInput(){
 for(const channels of midiHeld.values())for(const keys of channels.values())ignoredAttacks.set(keys,new Set(keys));
}
function heldForRecognition(){
 return [...midiHeld.values()].flatMap(channels=>[...channels.values()].flatMap(keys=>[...keys].filter(note=>!ignoredAttacks.get(keys)?.has(note))));
}
function includesReviewTone(item,note){
 const interval=(note%12-item.pc+12)%12;
 return item.kind==='note'?interval===0:qualities[item.q].intervals.some(tone=>tone%12===interval);
}
function paintMidi(){
 if(answerView&&reviewMatches.length){
  const held=heldForRecognition();
  const remaining=reviewMatches.filter(item=>held.some(note=>includesReviewTone(item,note)));
  if(remaining.length!==reviewMatches.length){reviewMatches=remaining;paintScene();}
 }
 const held=new Set([...midiHeld.values()].flatMap(channels=>[...channels.values()].flatMap(keys=>[...keys])));
 const sustained=new Set([...midiPedals.values()].flatMap(channels=>[...channels.values()].flatMap(state=>[...state.notes])));
 for(const [note,key] of midiKeys){key.dataset.midiPressed=String(held.has(note));key.dataset.midiSustained=String(sustained.has(note)&&!held.has(note));}
}
function clearMidi(){midiHeld.clear();midiPedals.clear();recognizer?.reset();reviewRecognizer?.reset();paintMidi();}
function receiveMidi(id,event){
 if(document.hidden||!midiInputs.has(id))return;
 const data=event.data;
 if(!data||!data.length)return;
 const [status,note,velocity]=data;
 if(status===0xff){clearMidi();return;}
 if(data.length<3||status<0x80||status>=0xf0||note>127||velocity>127)return;
 const command=status&0xf0,channel=status&0x0f;
 if(![0x80,0x90,0xb0].includes(command))return;
 let channels=midiHeld.get(id);if(!channels){channels=new Map();midiHeld.set(id,channels);}
 let keys=channels.get(channel);if(!keys){keys=new Set();channels.set(channel,keys);}
 let pedals=midiPedals.get(id);if(!pedals){pedals=new Map();midiPedals.set(id,pedals);}
 let pedal=pedals.get(channel);if(!pedal){pedal={down:false,notes:new Set()};pedals.set(channel,pedal);}
 const heldBefore=keys.size;
 const learningKeys=learningActive&&!learningDialogOpen()?new Set(heldForRecognition()):null;
 if(command===0x90&&velocity>0){
  const fresh=!keys.has(note);keys.add(note);pedal.notes.delete(note);
  if(fresh){
   ignoredAttacks.get(keys)?.delete(note);
   if(!learningKeys?.has(note))judgeMidi(note,id);
  }
 }
 else if(command===0x80||command===0x90){if(keys.delete(note)&&pedal.down)pedal.notes.add(note);}
 else if(note===64){pedal.down=velocity>=64;if(!pedal.down)pedal.notes.clear();}
 else if(note===121){pedal.down=false;pedal.notes.clear();}
 else if(note===120){keys.clear();pedal.notes.clear();}
 else if(note===123||(note>=124&&note<=127)){if(pedal.down)for(const key of keys)pedal.notes.add(key);keys.clear();}
 else return;
 if(learningKeys&&keys.size<heldBefore){
  const remaining=new Set(heldForRecognition());
  if(remaining.size<learningKeys.size)recognizeLearning();
 }
 paintMidi();
}
function judgeMidi(note,deviceId){
 if(reviewRecognizer){
  reviewMatches=reviewMatches.filter(item=>includesReviewTone(item,note));
  if(learningDialogOpen())return;
  const held=heldForRecognition();
  const matches=reviewRecognizer.attack(note,held);
  if(matches.length){
   const current=cards[answerView.index].id;
   reviewMatches=matches.sort((a,b)=>Number(b.id===current)-Number(a.id===current));
  }
  paintScene();
  return;
 }
 if(learningActive){
  if(learningDialogOpen())return;
  recognizeLearning(note);
  return;
 }
 if(!running)return;
 advance(performance.now());
 if(!running)return;
 const held=heldForRecognition();
 if(mode==='study'){
  const next=frozenIndex()===0?cards[1]:null;
  if(applyStudyInput(cards[0],next,note,held))advanceStudy();
  paintScene();
  return;
 }
 const active=cards[activeQuestionIndex(cards,sessionSeconds)];
 if(active&&deviceId){active.devices??=new Set();active.devices.add(deviceId);}
 if(mode==='practice'){
  if(practiceCountIn){
   const target=cards[practiceCountIn.targetIndex];
   if(target?.startAt!==undefined)applyAttack(target,note,held);
  }else{
   const corrected=applyPracticeInput(cards,elapsed,sessionSeconds,note,held,labelBars);
   if(corrected){
    // A correction needs four full preparation beats before the next contact.
    const index=cards.indexOf(corrected);
    if(index>=lastContact&&(draining||sessionSeconds+240/bpm>=PRACTICE_SECONDS-EPSILON)){
     queueClosed=true;trimTail(index+1);
     corrected.practicePassed=true;
     if(draining)complete();
    }else startPracticeCountIn(corrected);
   }
  }
 }else for(const index of attackTargets(cards,sessionSeconds).indices){
  const card=cards[index];applyAttack(card,note,held);
 }

 paintScene();
}

function syncMidiInputs(){
 const hadInput=midiInputs.size>0;
 const connected=new Map([...midiAccess.inputs.values()].filter(input=>input.state==='connected').map(input=>[input.id,input]));
 for(const [id,input] of midiInputs){
  if(connected.get(id)!==input){if(running)advance(performance.now());input.onmidimessage=null;midiInputs.delete(id);recognizer?.reset();reviewRecognizer?.reset();midiHeld.delete(id);midiPedals.delete(id);const active=cards[activeQuestionIndex(cards,sessionSeconds)];if(active&&(!connected.size||active.devices?.has(id)))active.invalidated=true;}
 }
 for(const [id,input] of connected){
  if(midiInputs.has(id))continue;
  midiInputs.set(id,input);input.onmidimessage=event=>receiveMidi(id,event);
 }
 if(learningActive&&(hadInput||midiInputs.size))$('learning-disconnected').hidden=midiInputs.size>0;
 if(started&&!finished&&running&&!midiInputs.size)pause();
 $('midi-status').textContent=midiInputs.size?`已连接：${[...midiInputs.values()].map(input=>input.name||'MIDI 输入设备').join('、')}`:'已启用 · 未发现 MIDI 输入，请连接键盘';
 $('settings-toggle').dataset.connected=String(midiInputs.size>0);
 $('settings-toggle').setAttribute('aria-label','系统设置，'+(midiInputs.size?'MIDI 已连接':'MIDI 未连接'));
 paintMidi();
}
function midiAvailability(){
 if(globalThis.isSecureContext===false)return 'MIDI 需要 HTTPS 或本机 localhost，局域网 HTTP 不支持';
 if(typeof globalThis.navigator?.requestMIDIAccess!=='function')return '当前浏览器未提供 Web MIDI，请使用支持 MIDI 的浏览器或扩展';
 return '';
}
async function connectMidi(){
 if(midiConnecting)return;
 const unavailable=midiAvailability();
 if(unavailable){$('midi-status').textContent=unavailable;return;}
 midiConnecting=true;$('midi-connect').disabled=true;$('midi-status').textContent='正在请求 MIDI 访问…';
 try{
  midiAccess=await navigator.requestMIDIAccess({sysex:false});
  midiAccess.onstatechange=syncMidiInputs;syncMidiInputs();
  $('midi-connect').textContent='刷新 MIDI 设备';
 }catch(error){
  $('midi-status').textContent=error.name==='NotAllowedError'||error.name==='SecurityError'?'MIDI 访问未获允许，请检查网站权限后重试':'无法连接 MIDI，请检查设备后重试';
 }finally{midiConnecting=false;$('midi-connect').disabled=false;}
}
$('midi-connect').addEventListener('click',event=>{event.stopPropagation();void connectMidi();});
$('midi-warning').addEventListener('click',event=>event.stopPropagation());
$('midi-warning-close').addEventListener('click',event=>{event.stopPropagation();$('midi-warning').close();});
$('midi-warning-connect').addEventListener('click',async event=>{
 event.stopPropagation();
 await connectMidi();
 if(midiInputs.size)$('midi-warning').close();
 else $('midi-warning-description').textContent=$('midi-status').textContent;
});
void connectMidi();
paintMidi();
const stageButtons=new Map();
function setStars(element,value){
 element.replaceChildren();element.setAttribute('role','img');element.setAttribute('aria-label',value===undefined?'':`${value} 星`);
 if(value===undefined)return;
 const base=document.createElement('span');base.className='stars-base';base.textContent='★★★';base.setAttribute('aria-hidden','true');
 const fill=document.createElement('span');fill.className='stars-fill';fill.textContent='★★★';fill.setAttribute('aria-hidden','true');fill.style.width=`${value/3*100}%`;
 element.append(base,fill);
}
const surface=$('route-surface');
for(const phase of curriculum){
 const group=document.createElement('div');group.className='route-phase';
 for(const route of routes){
  const row=document.createElement('div');row.className='phase-row '+route;
  for(const stage of phase[route]){
   const button=document.createElement('button');button.type='button';button.className='route-node';
   button.dataset.id=stage.id;button.dataset.comprehensive=String(!!stage.comprehensive);
   const dot=document.createElement('span');dot.className='route-dot';
   const label=document.createElement('span');label.className='route-name';label.textContent=stage.name;
   dot.append(label);button.append(dot);
   if(route==='challenge'){const stars=document.createElement('span');stars.className='stars';button.append(stars);}
   button.addEventListener('click',()=>selectNode(stage.id));
   stageButtons.set(stage.id,button);row.append(button);
  }
  group.append(row);
 }
 surface.append(group);
}
function updateRoute(){
 const recommended=stages[currentProgress(results,completed)];
 for(const stage of stages){
  const button=stageButtons.get(stage.id);
  button.setAttribute('aria-current',selectedRoute&&stage===stages[stageIndex]?'step':'false');
  button.dataset.recommended=String(stage===recommended);
  const record=completed[stage.id],rate=record?.accuracy;
  button.dataset.grade=Number.isFinite(rate)?(record.grade??colorFor(rate*100)):'';
  const completion=record?' · 专注训练已完成'+(Number.isFinite(rate)?' '+percent(rate):''):'';
  button.setAttribute('aria-label',(stage.ariaLabel??stage.name)+completion+(stage===recommended?' · 推荐练习':''));
  if(stage.route==='challenge')setStars(button.querySelector('.stars'),results[stage.id]?.best.stars);
 }
 for(const [id,route] of [['learn-action','learn'],['challenge-action','challenge']]){
  const available=route==='learn'?selectedRoute!==null:route===selectedRoute;
  $(id).disabled=!available;
  $(id).setAttribute('aria-pressed',String(available));
 }
}
function focusCurrentStage(){routeMotion=null;stageButtons.get(stages[stageIndex].id).scrollIntoView?.({block:'nearest',inline:'center'});}
function returnToProgress(){
 selectedRoute=null;selection=null;sessionStage=null;practiceSource=null;
 stageIndex=currentProgress(results,completed);
 reset();focusCurrentStage();
}
function selectNode(id){
 if(started&&!finished)return;
 const index=stages.findIndex(stage=>stage.id===id);
 if(index<0)return;
 stageIndex=index;selectedRoute=stages[index].route;
 selection=null;sessionStage=null;practiceSource=null;mode='challenge';reset();focusCurrentStage();
}
$('version').textContent=`v${VERSION}+${BUILD_REVISION}`;
// Estimate release velocity in CSS pixels/ms. A held finger cancels momentum.
function sampleStart(position){return {position,time:performance.now(),speed:0};}
function sampleSpeed(drag,position){
 const time=performance.now(),dt=time-drag.time;
 const speed=(position-drag.position)/Math.max(8,dt);
 drag.speed=dt>100?0:Math.max(-4,Math.min(4,drag.speed*.3+speed*.7));
 drag.position=position;drag.time=time;
}
function releaseSpeed(drag){
 return performance.now()-drag.time>80||Math.abs(drag.speed)<.08||
  matchMedia('(prefers-reduced-motion: reduce)').matches?0:drag.speed;
}
function glide(from,to,speed,index){
 if(Math.abs(to-from)<EPSILON||matchMedia('(prefers-reduced-motion: reduce)').matches)return null;
 const duration=speed?Math.min(650,Math.max(110,3*Math.abs((to-from)/speed))):180;
 return {from,to,at:performance.now(),duration,index};
}
function stepGlide(motion,now,place){
 const t=Math.min(1,Math.max(0,(now-motion.at)/motion.duration));
 place(motion.from+(motion.to-motion.from)*(1-(1-t)**3));
 return t===1;
}
let routeMotion=null;
function advanceRoute(now){
 if(routeMotion&&stepGlide(routeMotion,now,x=>{surface.scrollLeft=x;}))routeMotion=null;
}
// Capture horizontal gestures across the content surface after a real drag.
let routeDrag=null,suppressRouteClick=false;
surface.addEventListener('pointerdown',e=>{
 suppressRouteClick=false;
 if(e.pointerType==='mouse'&&e.button!==0)return;
 const coordinate=e.clientX;
 routeDrag={id:e.pointerId,x:coordinate,last:coordinate,moved:false,stop:!!routeMotion,...sampleStart(coordinate)};
 routeMotion=null;
});
surface.addEventListener('pointermove',e=>{
 if(!routeDrag||routeDrag.id!==e.pointerId)return;
 const coordinate=e.clientX;
 sampleSpeed(routeDrag,coordinate);
 const dx=coordinate-routeDrag.x;
 if(!routeDrag.moved&&Math.abs(dx)>6){routeDrag.moved=true;surface.setPointerCapture(e.pointerId);surface.dataset.dragging='true';}
 if(routeDrag.moved){
  e.preventDefault();
  const delta=routeDrag.last-coordinate;
  surface.scrollLeft+=delta;
  routeDrag.last=coordinate;
 }
});
function endRouteDrag(e){
 if(!routeDrag||routeDrag.id!==e.pointerId)return;
 const speed=-releaseSpeed(routeDrag);
 if(e.type==='pointerup'&&routeDrag.moved&&speed){
  const to=Math.max(0,Math.min(surface.scrollWidth-surface.clientWidth,surface.scrollLeft+speed*180));
  routeMotion=glide(surface.scrollLeft,to,speed);
 }
 suppressRouteClick=routeDrag.moved||routeDrag.stop;routeDrag=null;surface.dataset.dragging='false';
 if(surface.hasPointerCapture(e.pointerId))surface.releasePointerCapture(e.pointerId);
}
surface.addEventListener('pointerup',endRouteDrag);surface.addEventListener('pointercancel',endRouteDrag);
surface.addEventListener('lostpointercapture',e=>{
 // Ignore a child button's implicit capture being transferred to this surface.
 if(e.target===surface)endRouteDrag(e);
});
surface.addEventListener('click',e=>{if(suppressRouteClick&&e.detail!==0){e.preventDefault();e.stopPropagation();suppressRouteClick=false;}},true);
surface.addEventListener('wheel',e=>{
 routeMotion=null;if(e.ctrlKey)return;
 const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
 if(!delta)return;
 e.preventDefault();surface.scrollLeft+=delta*(e.deltaMode===1?16:e.deltaMode===2?surface.clientWidth:1);
},{passive:false});
document.addEventListener('dragstart',e=>e.preventDefault());
function hidePauseControls(){
 $('free-action').hidden=true;$('settings-toggle').hidden=true;
 for(const dot of answerDots.values())dot.hidden=true;
}
function inPracticeSession(){return mode!=='challenge'&&started&&!finished;}
function openSettings(){
 if($('settings-dialog').open||(started&&!finished&&!answerView))return;
 recognizer?.reset();reviewRecognizer?.reset();
 updateMetronome();updateTempoControls();
 const stage=inPracticeSession()?sessionStage:selection;
 $('settings-title').textContent=mode==='study'?'学习设置':'30分钟专注训练设置';
 $('scope-action').textContent=mode==='study'?'学习范围':'训练范围';
 $('scope-action').hidden=!['train','challenge'].includes(stage?.route);
 $('practice-start').hidden=inPracticeSession();
 $('settings-dialog').showModal();
}

function openPracticeSettings(stage=stages[stageIndex]){
 if(started&&!finished)return;
 selection=stage;mode='practice';bpm=practiceSettings[practiceTempoKey(stage)];metronomeOn=practiceSettings.metronomeOn;
 openSettings();
}

function closeLearning(){
 qualityDrag=qualityMotion=null;
 learningActive=false;recognizer=null;learningState=null;$('learning').hidden=true;$('instrument').dataset.learning='false';
}
function showHome(){
 closeLearning();
 $('practice-count-in').hidden=true;
 $('pause-screen').hidden=true;updateKeyboardBlur();hidePauseControls();$('overlay').hidden=false;$('settings-toggle').hidden=false;$('free-action').hidden=false;updateRoute();
}
// Predict upper-line contacts in active time, including a four-beat preparation.
function canReachLine(index){
 if(mode==='study')return true;
 const practice=mode==='practice';
 const limit=practice?PRACTICE_SECONDS:MAX_SECONDS;
 if(practice&&index<=lastContact)return true;
 if(queueClosed)return false;
 const beatsLeft=practiceCountIn?4-practiceCountIn.beats:0;
 if(answerView){
  return !draining&&sessionSeconds+(topOf(index)+1-answerView.to)*240/bpm<limit-EPSILON;
 }
 return !draining&&sessionSeconds+((topOf(index)-elapsed)*4+beatsLeft)*60/bpm<limit-EPSILON;
}
function fadeAndRemove(el){
 if(el.animate&&!el.hidden){
  const fade=el.animate([{opacity:1},{opacity:0}],{duration:LABEL_FADE_SECONDS*1000,fill:'forwards'});
  fade.onfinish=()=>el.remove();
 }else el.remove?.();
}
function trimTail(length){
 while(cards.length>length){cards.pop();fadeAndRemove(elements.pop());}
}
// Rebase the untimed queue at every transition. Keeping the corresponding
// audio offset preserves the four-beat accents across one-beat note cards.
function advanceStudy(){
 if(cards[0].awaitingStart)cards[0].awaitingStart=false;
 else{
  const el=elements.shift();
  el.dataset.feedback=cards.shift().feedback;
  el.style.top='auto';el.style.bottom='0';el.style.transform='none';
  fadeAndRemove(el);
  elapsed=topOf(0);
  audioBarOffset+=labelBars;
 }
 strikeFlashAt=sessionSeconds;
 answerReturn=null;
 scheduleMetronome();
}
function syncCards(recheck=false){
 if(!scheduler)return;
 if(mode==='challenge'||recheck){
  let length=cards.length;
  while(length>settled&&!canReachLine(length-1)&&length-1>lastContact&&
    (mode==='practice'||cards[length-1].startAt===undefined&&topOf(length-1)>elapsed))length--;
  trimTail(length);
 }
 while(elapsed+EPSILON>=cards.length*labelBars&&canReachLine(cards.length))appendCard();
}
function updateTrainingHeader(){
 $('training-header').hidden=learningActive||!started||finished;
 $('session-exit').hidden=!inPracticeSession();
 const stage=sessionStage??stages[stageIndex];
 $('training-name').textContent=stage?.name.replace(/\n/g,'')??'';
}
function showChallengeResult(result){
 $('result-title').textContent=result.seconds>=TOTAL_SECONDS?'闯关成绩':'提前退出 · 参考星级';
 $('result-node').textContent=(sessionStage??stages[stageIndex]).name.replace(/\n/g,' ');
 $('result-stars').hidden=false;$('score-row').hidden=false;
 setStars($('result-stars'),result.stars);
 $('result-score').textContent=String(result.score);
 const seconds=Math.floor(result.seconds);
 $('result-duration').textContent=`${Math.floor(seconds/60)} 分 ${seconds%60} 秒`;
 $('result-tip').textContent=tips[Math.floor(Math.random()*tips.length)]??'';
 $('result-dialog').showModal();
}
let summary=null;
function isWeakRow({item,points,total}){return total>0&&scoreFor(points,total)<masteryPercent(item.kind);}
function showPracticeSummary(){
 const rows=shuffle([...run.items.values()].filter(row=>row.total>0&&row.points<row.total))
  .sort((a,b)=>a.points/a.total-b.points/b.total);
 $('summary-empty').hidden=rows.length>0;
 $('summary-empty').textContent=run.total?'本次已练标签全部正确':'本次暂无有效训练记录';
 summary={rows,step:0,offset:0,index:null,motion:null,drag:null,wheelEnd:null};
 const sequence=$('summary-sequence');
 const tiles=rows.map(({item,points,total})=>{
  const tile=cardElement(item);
  tile.style.left=`${centers.get(item.root)*100}%`;
  tile.style.setProperty('--key-x',centers.get(item.root)*100+'cqw');
  const accuracy=percent(points/total);
  const rate=document.createElement('span');
  rate.className='summary-rate';rate.textContent=accuracy;tile.append(rate);
  const position=item.kind==='chord'&&!item.freeOctaves?inversionNames[item.inv]:'';
  tile.setAttribute('aria-label',item.label+position+'，根音 '+item.name+(Math.floor(item.root/12)-1)+'，正确率 '+accuracy);
  return tile;
 });
 sequence.replaceChildren(...tiles);
 $('summary-weak').disabled=!rows.some(isWeakRow);
 $('practice-summary').hidden=false;
 measureSummary();selectSummaryRow(0);updateKeyboardBlur();
}
function measureSummary(){
 if(!summary)return;
 const sequence=$('summary-sequence'),oldStep=summary.step;
 const rate=sequence.firstElementChild?.querySelector('.summary-rate');
 summary.step=36+(rate?.offsetHeight||18)+4;
 for(let i=0;i<sequence.children.length;i++)sequence.children[i].style.bottom=i*summary.step+'px';
 if(oldStep&&oldStep!==summary.step){
  summary.drag=null;summary.motion=null;
  snapSummaryRow(summary.index??Math.ceil(summary.offset/oldStep),false);
 }

}
function setSummaryOffset(offset){
 const max=Math.max(0,summary.rows.length-1)*summary.step;
 summary.offset=Math.min(max,Math.max(0,offset));
 $('summary-sequence').style.transform='translateY('+summary.offset+'px)';
}
function selectSummaryRow(index){
 const item=summary.rows[index]?.item;
 summary.index=item?index:null;
 paintAnswer(item);
}
function moveSummary(offset){
 summary.motion=null;summary.index=null;paintAnswer(null);setSummaryOffset(offset);
}
function snapSummaryRow(index=Math.ceil(summary.offset/summary.step-EPSILON),animate=true,speed=0){
 if(!summary.rows.length)return;
 index=Math.max(0,Math.min(summary.rows.length-1,index));
 const to=index*summary.step;
 if(!animate||Math.abs(to-summary.offset)<EPSILON||matchMedia('(prefers-reduced-motion: reduce)').matches){
  summary.motion=null;setSummaryOffset(to);selectSummaryRow(index);return;
 }
 summary.index=null;paintAnswer(null);
 summary.motion=glide(summary.offset,to,speed,index);
}
function advanceSummary(now){
 if(summary.wheelEnd!==null&&now>=summary.wheelEnd){summary.wheelEnd=null;snapSummaryRow();}
 const motion=summary.motion;
 if(!motion)return;
 if(stepGlide(motion,now,setSummaryOffset)){summary.motion=null;selectSummaryRow(motion.index);}
}
const summarySurface=$('summary-items');
summarySurface.addEventListener('pointerdown',event=>{
 if(!summary?.rows.length||event.button!==0||!event.isPrimary)return;
 summary.motion=null;summary.wheelEnd=null;
 summary.drag={id:event.pointerId,start:event.clientY,offset:summary.offset,...sampleStart(event.clientY)};
 summarySurface.setPointerCapture(event.pointerId);
});
summarySurface.addEventListener('pointermove',event=>{
 if(summary?.drag?.id!==event.pointerId)return;
 sampleSpeed(summary.drag,event.clientY);
 moveSummary(summary.drag.offset+event.clientY-summary.drag.start);
});
function finishSummaryDrag(event){
 if(summary?.drag?.id!==event.pointerId)return;
 if(event.type==='pointerup')setSummaryOffset(summary.drag.offset+event.clientY-summary.drag.start);
 const speed=event.type==='pointerup'?releaseSpeed(summary.drag):0;
 summary.drag=null;
 snapSummaryRow(Math.ceil((summary.offset+speed*180)/summary.step-EPSILON),true,speed);
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])summarySurface.addEventListener(type,finishSummaryDrag);
summarySurface.addEventListener('wheel',event=>{
 if(!summary?.rows.length||event.ctrlKey||summary.drag)return;
 event.preventDefault();
 moveSummary(summary.offset-event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?summarySurface.clientHeight:1));
 summary.wheelEnd=performance.now()+100;
},{passive:false});
summarySurface.addEventListener('keydown',event=>{
 if(!summary?.rows.length||!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
 event.preventDefault();
 const index=summary.motion?.index??summary.index??Math.ceil(summary.offset/summary.step);
 const next=event.key==='Home'?0:event.key==='End'?summary.rows.length-1:index+(event.key==='ArrowUp'?1:-1);
 summary.wheelEnd=null;snapSummaryRow(next);
});
$('summary-weak').addEventListener('click',event=>{
 event.stopPropagation();
 if(!summary)return;
 const roots=new Map();
 for(const row of summary.rows){
  if(!isWeakRow(row))continue;
  const {item}=row;
  if(!roots.has(item.id))roots.set(item.id,[]);
  roots.get(item.id).push(item.root);
 }
 if(!roots.size)return;
 const items=trainingItems(practiceSource).filter(item=>roots.has(item.id));
 startMode('practice',{name:practiceSource.name.replace(/\n/g,' ')+' · 薄弱项',items,roots},practiceSource);
});
function fitPracticeMessage(){
 const cue=$('practice-count-in');
 if(cue.hidden||cue.dataset.message!=='true')return;
 cue.style.fontSize='';
 if(!cue.clientWidth)return;
 const style=getComputedStyle(cue),size=parseFloat(style.fontSize);
 const probe=document.createElement('span');probe.textContent=cue.textContent;
 probe.style.cssText='position:absolute;visibility:hidden;white-space:pre;width:max-content;line-height:inherit';
 cue.append(probe);
 const bounds=probe.getBoundingClientRect();probe.remove();
 const scale=Math.min(1,(cue.clientWidth-24)/bounds.width,cue.clientHeight/bounds.height);
 if(scale<1)cue.style.fontSize=Math.floor(size*scale)+'px';
}
globalThis.addEventListener?.('resize',()=>{measureSummary();fitPracticeMessage();fitTip();if(learningActive)resetPicker();});
function percent(value){return (value*100).toFixed(1)+'%';}
function cardElement(card){
  const el=document.createElement('div');el.className='card';el.dataset.inv=card.inv;el.dataset.freeOctaves=String(!!card.freeOctaves);el.dataset.size=card.kind==='note'?1:qualities[card.q].intervals.length;

  if(card.kind!=='note'){
   const bounds=keyBounds.get(card.root??48);
   const halo=document.createElement('span');halo.className='halo';
   // Keep the label centered while anchoring the halo to the actual key edge.
   const halfKeyWidth=(bounds.right-bounds.left)*50;
   if(!card.freeOctaves&&card.inv===0)halo.style.left=`calc(50% - ${halfKeyWidth}cqw)`;
   if(!card.freeOctaves&&card.inv===1)halo.style.right=`calc(50% - ${halfKeyWidth}cqw)`;
   el.append(halo);
  }
  const chord=document.createElement('span');chord.className='chord';chord.textContent=card.label;
  el.append(chord);
  if(card.freeOctaves){
   el.setAttribute('aria-label',`${card.label}，根音在最左八度，其余四音可跨八度，五音齐全`);
  }
 return el;
}
function appendCard(){
 const card=prepareAttempt(scheduler.next());
 const el=cardElement(card);el.style.left=`${centers.get(card.root)*100}%`;el.hidden=true;
  $('falling').append(el);elements.push(el);cards.push(card);
}
function reset(){
 draining=false;queueClosed=false;lastContact=-1;answerView=null;answerReturn=null;reviewRecognizer=null;reviewMatches=[];summary=null;
 $('practice-finish').close();
 $('practice-tools').hidden=true;$('practice-summary').hidden=true;
 practiceCountIn=null;
 releaseScreenLock();stopMetronome();lastAudioBeat=-1;audioBarOffset=0;
 running=false;started=false;finished=false;$('pause-screen').hidden=true;elapsed=0;previous=0;sessionSeconds=0;settled=0;
 const stage=sessionStage??stages[stageIndex];
 run=createRun(exerciseKind(stage));run.items=new Map();
 labelBars=run.kind==='note'?0.25:1;
 if(stage&&mode==='practice')for(const item of stage.items??trainingItems(stage))history[item.id]=countsFor(item.id);
 scheduler=stage?new Scheduler(stage,{history:mode==='practice'?history:null,balancedOnly:mode==='study'}):null;
 setKeyboardRange(scheduler?.range??STANDARD_RANGE);
 updateTrainingHeader();$('result-dialog').close();strikeFlashAt=-Infinity;$('strike').style.setProperty('--strike-flash','0');
 cards=[];elements=[];firstPainted=0;$('falling').replaceChildren();if(scheduler)appendCard();updateTimer();showHome();
}
// A stopped sequence still accepts MIDI. Answer viewing and system
// interruptions both stop transport, but only the former reveals any keys.
function frozenIndex(){
 if(practiceCountIn||mode==='challenge')return -1;
 if(mode==='study')return elapsed+EPSILON>=stopProgress(cards,mode,labelBars)?0:-1;
 return practiceBlockedIndex(cards,elapsed,labelBars);
}
function clearPartialInput(){
 for(const card of cards)if(!isCorrect(card))card.hits.clear();
 isolateMidiInput();
}
function pause(){
 if(!running)return;
 advance(performance.now());
 if(!running)return;
 if(mode!=='challenge')clearPartialInput();
 running=false;strikeFlashAt=-Infinity;
 releaseScreenLock();stopMetronome();
 $('pause-screen').hidden=false;
 updateKeyboardBlur();paintScene();
}
function openAnswer(next=false){
 const index=frozenIndex();
 if(!running||index<0||next&&mode!=='study')return;
 if(cards[index].awaitingStart)next=false;
 const target=index+Number(next);
 running=false;strikeFlashAt=-Infinity;
 releaseScreenLock();stopMetronome();clearPartialInput();
 answerView={index:target,from:elapsed,to:topOf(target),at:performance.now(),shown:!next};
 answerReturn=null;
 reviewMatches=[];reviewRecognizer=new PracticeRecognizer(scheduler.items);
 if(!next)paintAnswer(cards[target]);
 $('paused-settings').textContent=mode==='study'?'学习设置':'训练设置';
 $('practice-tools').hidden=false;$('settings-toggle').hidden=false;
 updateKeyboardBlur();paintScene();
}
function answerPosition(motion,now){
 const t=Math.min(1,Math.max(0,(now-motion.at)/KEYBOARD_MS));
 return motion.from+(motion.to-motion.from)*t;
}
function replayFrozenCard(index){
 // Reset only the failed attempt. Its original score and history stay final.
 const card=cards[index];
 elapsed=topOf(index);
 card.hits.clear();card.wrong=false;
 for(const field of ['startAt','endAt','firstBeatCorrect','feedback','lostCorrect','practiceClosed','practicePassed','attempted','devices'])delete card[field];
 audioBarOffset=0;
 startPracticeCountIn();
}
function startPracticeCountIn(correctedCard=null){
 practiceCountIn={beats:0,targetIndex:lineIndex(elapsed),correctedCard};
 stopMetronome();lastAudioBeat=-1;scheduleMetronome();
}
function canStartTraining(nextMode=mode){
 if(portrait.matches||$('midi-warning').open||$('settings-dialog').open||$('result-dialog').open)return false;
 if([...midiInputs.values()].some(input=>input.state==='connected'))return true;
 $('midi-warning-description').textContent=nextMode==='study'?'请先连接 MIDI 设备，再开始学习。':'请先连接 MIDI 设备，再开始训练。';
 $('midi-warning').showModal();return false;
}
function play(){
 if(running){if(mode==='challenge')pause();return;}
 if(!canStartTraining())return;
 if(finished)reset();
 const opening=mode!=='challenge'&&!started;
 const answer=answerView;
 if(opening){
  elapsed=topOf(0);
  if(mode==='study')cards[0].awaitingStart=true;
  else audioBarOffset=-1;
 }
 if(mode!=='challenge')isolateMidiInput();
 answerView=null;reviewRecognizer=null;reviewMatches=[];
 $('practice-tools').hidden=true;
 if(learningActive)closeLearning();
 keyboardBlurOn=mode==='challenge';
 $('pause-screen').hidden=true;
 run.started=true;started=true;running=true;
 previous=performance.now();
 if(opening&&mode==='practice')startPracticeCountIn();
 if(answer){
  if(mode==='practice')replayFrozenCard(answer.index);
  else answerReturn={from:answerPosition(answer,previous),to:elapsed,at:previous};
 }
 syncCards(true);
 if(mode==='challenge')stampBoundaries(cards,elapsed,elapsed,sessionSeconds,bpm,labelBars);
 updateTimer();
 hidePauseControls();updateKeyboardBlur();unlockAudio();
 if(practiceCountIn)scheduleMetronome();
 void keepScreenAwake();$('overlay').hidden=true;
 paintScene();
}
function complete(){
 if(!started||finished)return;
 running=false;finished=true;releaseScreenLock();stopMetronome();
 $('pause-screen').hidden=true;
 if(mode==='study'){
  selectNode(sessionStage.id);
  return;
 }
 if(mode==='practice'){
  answerView=null;reviewRecognizer=null;reviewMatches=[];
  updateTrainingHeader();
  $('practice-tools').hidden=true;hidePauseControls();
  elements.forEach(el=>{el.hidden=true;});
  run.seconds=Math.min(sessionSeconds,PRACTICE_SECONDS);
  savePracticeCompletion();
  $('finish-score').textContent='训练得分'+calculateScore(run,PRACTICE_SECONDS).score+'，点击屏幕继续';
  $('finish-tip').textContent=tips[Math.floor(Math.random()*tips.length)]??'';
  $('practice-finish').showModal();fitTip();
  updateKeyboardBlur();paintScene();return;
 }
 run.seconds=sessionSeconds;
 const result=calculateScore(run);
 if(result.seconds>=TOTAL_SECONDS&&(sessionStage??stages[stageIndex]).route==='challenge'&&read(recordsVersionKey,generation)===generation){
  const id=(sessionStage??stages[stageIndex]).id;
  const saved=read(recordKey('level-stars'),{});
  const best=Math.max(result.stars,Number(saved?.[id])||0,results[id]?.best.stars||0);
  results[id]={best:{stars:best}};save(recordKey('level-stars'),{...saved,[id]:best});
 }
 if($('settings-dialog').open)$('settings-dialog').close();
 elements.forEach(el=>{el.hidden=true;});updateTrainingHeader();
 strikeFlashAt=-Infinity;$('strike').style.setProperty('--strike-flash','0');showHome();focusCurrentStage();showChallengeResult(result);
}
function savePracticeCompletion(){
 if(!sessionStage?.route||sessionSeconds<PRACTICE_SECONDS-EPSILON||read(recordsVersionKey,generation)!==generation)return;
 const percentCorrect=scoreFor(run.correct,run.total);
 const grade=percentCorrect>=masteryPercent(run.kind)?'green':colorFor(Math.min(89,percentCorrect));
 const record={accuracy:run.total?run.correct/run.total:null,grade};
 completed[sessionStage.id]=record;save(recordKey('practice-'+sessionStage.id),record);
}
function settleCard(card){
 if(card.recorded)return;
 card.recorded=true;
 if(mode==='challenge')card.ended=true;
 if(card.invalidated)return;
 const passed=Number(Boolean(card.attempted)&&isCorrect(card));
 run.total++;run.correct+=passed;
 if(passed&&card.kind!=='note'&&(!card.firstBeatCorrect||card.lostCorrect))run.lateCorrect++;
 if(mode==='practice'){
  const key=card.id+'@'+card.root;
  const entry=run.items.get(key)??{item:card,total:0,points:0};
  entry.total++;entry.points+=passed;run.items.set(key,entry);
 }
 if(card.attempted){scheduler.record(card.id,passed);remember(card.id,passed);}
}
function settleAnswers(){
 while(settled<cards.length&&canSettle(cards[settled],sessionSeconds))settleCard(cards[settled++]);
}
// Only count-ins and actual motion consume active time. Discard any
// remaining frame time once a label stops, including after delayed frames.
function advance(now){
 if(!running){previous=now;return;}
 const limit=mode==='study'?Infinity:mode==='practice'?PRACTICE_SECONDS:MAX_SECONDS;
 const wallSeconds=Math.max(0,(now-previous)/1000);
 let remaining=draining?wallSeconds:Math.min(limit-sessionSeconds,wallSeconds);
 const afterDeadline=wallSeconds-remaining;
 previous=now;
 while(remaining>EPSILON){
  syncCards();
  if(practiceCountIn){
   const consumed=Math.min(remaining,(4-practiceCountIn.beats)*60/bpm);
   const before=practiceCountIn.beats;
   practiceCountIn.beats=Math.min(4,before+consumed*bpm/60);
   const next=cards[practiceCountIn.targetIndex];
   if(next&&next.startAt===undefined&&practiceCountIn.beats>=(4-EARLY_BARS*4)-EPSILON){
    next.startAt=sessionSeconds+Math.max(0,(4-EARLY_BARS*4)-before)*60/bpm;
   }
   sessionSeconds+=consumed;remaining=Math.max(0,remaining-consumed);
   if(practiceCountIn.beats>=4-EPSILON){
    if(practiceCountIn.correctedCard)practiceCountIn.correctedCard.practicePassed=true;
    if(next&&sessionSeconds<limit-EPSILON)lastContact=Math.max(lastContact,practiceCountIn.targetIndex);
    practiceCountIn=null;
    audioBarOffset++;strikeFlashAt=sessionSeconds;
   }
   continue;
  }
  const fromProgress=elapsed,fromSeconds=sessionSeconds;
  const step=motionStep(elapsed,remaining,bpm,stopProgress(cards,mode,labelBars,elapsed));
  elapsed=step.progress;
  if(step.frozen&&step.movingSeconds<=EPSILON)break;
  const consumed=Math.min(remaining,step.movingSeconds);
  sessionSeconds+=consumed;remaining=Math.max(0,remaining-consumed);
  syncCards();
  if(mode==='study')continue;
  stampBoundaries(cards,fromProgress,elapsed,fromSeconds,bpm,labelBars);
  settleAnswers();
  if(mode==='practice'){
   updatePracticeState(cards,elapsed,labelBars);
   const index=lineIndex(elapsed);
   if(cards[index]&&sessionSeconds<limit-EPSILON&&(index===0||cards[index-1].practicePassed))lastContact=Math.max(lastContact,index);
   if(draining&&elapsed>=topOf(lastContact+1)-EPSILON&&cards[lastContact]?.practicePassed){complete();break;}
  }
  // Each motion step crosses at most one upper/lower contact.
  const outgoing=lineIndex(elapsed)-1,card=cards[outgoing];
  if(card&&card.fadeAt===undefined&&(mode==='challenge'||card.practicePassed)){
   card.fadeAt=fromSeconds+Math.max(0,topOf(outgoing+1)-fromProgress)*240/bpm;
  }
  const contact=lineIndex(elapsed);
  if(contact>=0&&contact>lineIndex(fromProgress)&&cards[contact]&&elapsed<stopProgress(cards,mode,labelBars,elapsed)-EPSILON){
   strikeFlashAt=fromSeconds+(topOf(contact)-fromProgress)*240/bpm;
  }
 }
 if(mode==='study')return;
 run.seconds=Math.min(sessionSeconds,limit);
 if(!draining&&sessionSeconds>=limit-EPSILON){
  sessionSeconds=limit;
  if(mode==='challenge')complete();
  else{
   draining=true;trimTail(lastContact+1);savePracticeCompletion();
   if(lastContact<0||(elapsed>=topOf(lastContact+1)-EPSILON&&
     (cards[lastContact].practicePassed||practiceCountIn?.correctedCard===cards[lastContact])))complete();
   else if(afterDeadline>EPSILON){previous=now-afterDeadline*1000;advance(now);}
  }
 }
 updateTimer();
}
function paintScene(){
 updateTrainingHeader();
 // Opening labels travel for eight beats; cue the final bar before contact.
 const openingBeats=mode==='challenge'&&elapsed>=1-EPSILON&&elapsed<2-EPSILON?Math.max(0,(elapsed-1)*4):undefined;
 const cueBeats=practiceCountIn?.beats??openingBeats;
 const countIn=$('practice-count-in');
 const reviewing=!!answerView&&reviewMatches.length>0;
 const message=reviewing?[...new Set(reviewMatches.map(item=>item.label))].join('\n'):'';
 countIn.dataset.review=String(reviewing);
 countIn.dataset.message=String(!!message);
 if(message){
  const changed=countIn.hidden||countIn.textContent!==message;
  countIn.hidden=false;
  if(changed){countIn.textContent=message;fitPracticeMessage();}
 }else{
  countIn.hidden=!running||finished||cueBeats===undefined||cueBeats>=4-EPSILON;
  if(!countIn.hidden){
   countIn.style.fontSize='';
   const label=['3','2','1','GO!'][Math.min(3,Math.floor(cueBeats+EPSILON))];
   if(countIn.textContent!==label)countIn.textContent=label;
  }
 }
 const flash=running&&!finished?Math.max(0,1-(sessionSeconds-strikeFlashAt)/.18):0;
 $('strike').style.setProperty('--strike-flash',String(flash));
 if(!started||finished)return;
 syncCards();
 const height=$('falling').clientHeight,zoneHeight=$('performance-frost').clientHeight;
 const blocked=frozenIndex();
 const now=performance.now(),motion=answerView??answerReturn;
 const position=motion?answerPosition(motion,now):elapsed;
 const arrived=motion&&now-motion.at>=KEYBOARD_MS;
 if(arrived&&answerView&&!answerView.shown){
  paintAnswer(cards[answerView.index]);answerView.shown=true;
 }
 if(arrived)answerReturn=null;
 // Study fades the queue on contact and switches to the chosen answer as
 // the keyboard starts to rise. Timed practice waits until the keys arrive.
 const reviewingAnswer=answerView&&(mode==='study'||arrived);
 const lastVisible=mode==='study'&&blocked>=0?(cards[0].awaitingStart?0:1):Infinity;
 // Only the last fading card and the upcoming labels can be visible.
 const first=Math.max(0,lineIndex(position)-1);
 for(let i=firstPainted;i<first&&i<elements.length;i++)elements[i].hidden=true;
 firstPainted=first;
 for(let index=first;index<cards.length;index++){
  const card=cards[index],el=elements[index],geometry=labelGeometry(index,position,height,zoneHeight,labelBars);
  const opacity=card.fadeAt===undefined?1:Math.max(0,1-(sessionSeconds-card.fadeAt)/LABEL_FADE_SECONDS);
  el.hidden=geometry.hidden||opacity<=EPSILON;
  const fade=reviewingAnswer?index!==answerView.index:index>lastVisible;
  if(el.dataset.pauseFade!==String(fade)){
   el.dataset.pauseFade=String(fade);
   el.setAttribute('aria-hidden',String(fade));
  }
  el.dataset.landed=String(geometry.landed);
  const waiting=mode==='study'?index>0:blocked>=0&&index>blocked;
  el.dataset.feedback=waiting?'waiting':card.feedback||'waiting';
  el.style.opacity=String(opacity);el.style.transform=`translateY(${geometry.y}px)`;
 }
}
function render(now){
 advanceQuality(now);advanceRoute(now);
 if(summary)advanceSummary(now);
 if(recognizer?.pending&&now>=recognizer.pending.after){
  const {match}=recognizer.pending;recognizer.pending=null;
  if(!learningDialogOpen())showLearningMatch(match);
 }
 advance(now);
 scheduleMetronome();
 paintScene();
 requestAnimationFrame(render);
}
function updateTempoControls(){
 const stage=inPracticeSession()?sessionStage:selection??stages[stageIndex];
 const [min,max]=tempoRange(exerciseKind(stage)),tempo=practiceSettings[practiceTempoKey(stage)];
 $('tempo-range').textContent=min+'–'+max+' · 每次 10';
 $('bpm').textContent=String(tempo);
 $('bpm-decrease').disabled=tempo<=min;
 $('bpm-increase').disabled=tempo>=max;
}
for(const [id,delta] of [['bpm-decrease',-10],['bpm-increase',10]])$(id).addEventListener('click',e=>{
 e.stopPropagation();
 if(running||(mode==='challenge'&&started&&!finished))return;
 const stage=inPracticeSession()?sessionStage:selection??stages[stageIndex];
 const key=practiceTempoKey(stage);
 practiceSettings[key]=normalizeBpm(practiceSettings[key]+delta,exerciseKind(stage));
 if(mode!=='challenge')bpm=practiceSettings[key];
 updateTempoControls();stopMetronome();syncCards(true);paintScene();
});
$('metronome').addEventListener('click',e=>{
 e.stopPropagation();if(mode==='challenge'&&started&&!finished)return;metronomeOn=!metronomeOn;
 if(mode!=='study')practiceSettings.metronomeOn=metronomeOn;
 stopMetronome();if(metronomeOn)unlockAudio();updateMetronome();
});
function startMode(nextMode,stage=selection??stages[stageIndex],source=stage){
 if(started&&!finished)return;
 if(nextMode==='challenge'&&stage.route!=='challenge')return;
 if(nextMode==='study'&&!['train','challenge'].includes(stage.route))return;
 if(!canStartTraining(nextMode))return;
 sessionStage=stage;practiceSource=nextMode==='practice'?source:null;
 mode=nextMode;
 if(mode!=='challenge'){bpm=practiceSettings[practiceTempoKey(stage)];keyboardBlurOn=false;metronomeOn=mode==='practice'&&practiceSettings.metronomeOn;}
 else{bpm=exerciseKind(stage)==='note'?90:120;keyboardBlurOn=true;metronomeOn=true;}
 reset();play();
}
$('pause-screen').addEventListener('click',e=>e.stopPropagation());
$('pause-resume').addEventListener('click',e=>{e.stopPropagation();play();});

function startLearning(stage=stages[stageIndex]){
 if(stage.route!==selectedRoute)return;
 if(stage.route!=='learn')return startMode('study',stage);
 if(started&&!finished)return;
 selection=stage;sessionStage=null;practiceSource=null;mode='practice';
 started=false;finished=false;bpm=practiceSettings[practiceTempoKey(stage)];metronomeOn=practiceSettings.metronomeOn;
 const item=(stage.items??trainingItems(stage))[0];
 openLearning(item.q,item.pc,item.inv??0,names[item.pc].indexOf(item.name));
}
function openLearning(q,pc,inv,spelling){
 const kinds=q===undefined?[]:qualityOrder;
 learningState={q,pc,inv,spelling,kinds,active:false,tags:[]};
 isolateMidiInput();configureLearningRecognizer();
 learningActive=true;keyboardBlurOn=false;updateKeyboardBlur();
 $('instrument').dataset.learning='true';$('overlay').hidden=true;$('learning').hidden=false;$('settings-toggle').hidden=true;
 $('learning-disconnected').hidden=true;$('free-action').hidden=true;
 $('learning-title').textContent=q===undefined?'单音识别':qualities[q].name+'和弦';
 $('learning-title').hidden=kinds.length>1;
 $('quality-picker').hidden=kinds.length<2;
 buildPicker();
 const buttons=[];
 const whiteColumns=[1,3,5,7,9,11,13],blackColumns={1:2,3:4,6:8,8:10,10:12};
 names.forEach((spellings,pc)=>spellings.forEach((name,spelling)=>{
  const button=document.createElement('button');button.className='learning-chord';
  button.style.gridColumn=String(blackColumns[pc]??whiteColumns[[0,2,4,5,7,9,11].indexOf(pc)]);
  button.style.gridRow=String(blackColumns[pc]?spelling+1:3);
  button.dataset.pc=String(pc);button.dataset.spelling=String(spelling);
  button.addEventListener('click',()=>{Object.assign(learningState,{pc,spelling,active:true,tags:[]});recognizer.reset();paintLearning();});buttons.push(button);
 }));
 $('learning-chords').replaceChildren(...buttons);
 paintLearning();
}
function configureLearningRecognizer(){
 const pool=trainingItems(selection);
 recognizer=new LearningRecognizer(pool,pool);
}
function recognizeLearning(note){
 const now=performance.now(),pending=recognizer.pending;
 // Coalesce rapid releases so lifting a seventh together does not leave a transient triad.
 if(pending&&now>=pending.after)showLearningMatch(pending.match);
 const match=recognizer.match(heldForRecognition(),note,learningState);
 recognizer.pending=null;
 if(!match)return;
 if(note===undefined)recognizer.pending={match,after:now+55};
 else showLearningMatch(match);
}
function showLearningMatch(match){
 if(!match)return;
 const q=learningState.q;
 Object.assign(learningState,{q,pc:match.pc,inv:match.inv,active:true,tags:match.tags});
 paintLearning();
}
function paintAnswer(card){
 for(const [note,dot] of answerDots){
  dot.hidden=!card||targetForNote(card,note)===undefined;
  dot.dataset.root=String(!!card&&note%12===card.pc);
 }
}
function paintLearning(){
 if(!learningActive)return;
 const {q,pc,tags,active}=learningState;
 for(const button of $('learning-chords').children){
  const root=Number(button.dataset.pc);
  const name=names[root][Number(button.dataset.spelling)],label=name+(qualities[q]?.suffix??'');
  const tag=tags.find(item=>item.name===name);
  button.textContent=label;
  if(tag)button.replaceChildren(cardElement(tag));
  button.dataset.tag=String(!!tag);
  button.setAttribute('aria-label',label+(tag?.kind==='chord'&&!tag.freeOctaves?' '+inversionNames[tag.inv]:''));
  button.dataset.length=String(label.length);
  button.setAttribute('aria-pressed',String(active&&root===pc));
 }
 if(tags.length){paintAnswer(tags[0]);return;}
 const tones=new Set((qualities[q]?.intervals??[0]).map(interval=>(pc+interval)%12));
 for(const [note,dot] of answerDots){
  const pitchClass=note%12;
  dot.hidden=!active||!tones.has(pitchClass);
  dot.dataset.root=String(pitchClass===pc);
 }
}
$('learning').addEventListener('click',e=>e.stopPropagation());
$('learning-back').addEventListener('click',showHome);
function openSystem(event){
 event.stopPropagation();recognizer?.reset();reviewRecognizer?.reset();$('system-dialog').showModal();
}
$('scope-action').addEventListener('click',()=>{
 const stage=inPracticeSession()?sessionStage:selection,groups=new Map();
 for(const item of trainingItems(stage)){
  const key=item.pc+':'+item.q;
  if(!groups.has(key))groups.set(key,{labels:new Set(),positions:new Set()});
  const group=groups.get(key);
  group.labels.add(item.label);
  if(item.kind==='chord')group.positions.add(item.inv);
 }
 const note=stage.kind==='note';
 $('scope-title').textContent=stage.name.replace(/\n/g,' ')+(stage.items?'手型说明':'范围说明');
 $('scope-name').textContent=note?'音名':'和弦';
 $('scope-position').hidden=note;
 const rows=[];
 for(const {labels,positions} of groups.values()){
  const row=document.createElement('tr'),name=document.createElement('td');
  name.textContent=[...labels].join(' / ');row.append(name);
  if(!note){
   const cell=document.createElement('td');
   cell.textContent=[...positions].sort((a,b)=>a-b).map(i=>inversionNames[i]).join('、');
   row.append(cell);
  }
  rows.push(row);
 }
 $('scope-rows').replaceChildren(...rows);
 recognizer?.reset();$('scope-dialog').showModal();
});
$('scope-close').addEventListener('click',()=>$('scope-dialog').close());
const picker=$('quality-picker'),track=$('quality-track');
let qualityDrag=null,qualityMotion=null,qualityOffset=0;
function pitch(){return track.firstElementChild?.getBoundingClientRect().width||160;}
function limitQuality(x){return Math.max(0,Math.min((learningState.kinds.length-1)*pitch(),x));}
function placeQuality(x){
 qualityOffset=limitQuality(x);
 track.style.transform='translateX('+(-qualityOffset)+'px)';
}
function resetPicker(){
 qualityDrag=qualityMotion=null;
 if(!learningState?.kinds.length)return;
 const index=learningState.kinds.indexOf(learningState.q);
 picker.dataset.expanded='false';
 Array.from(track.children).forEach((button,i)=>{
  button.setAttribute('aria-pressed',String(i===index));
  button.tabIndex=i===index?0:-1;
 });
 placeQuality(index*pitch());
}
function buildPicker(){
 track.replaceChildren(...learningState.kinds.map((q,i)=>{
  const button=document.createElement('button');
  button.textContent=qualities[q].name+'和弦';
  button.addEventListener('click',event=>{if(!event.detail)goQuality(i);});
  return button;
 }));
 resetPicker();
}
function chooseQuality(index){
 const q=learningState.kinds[index];
 if(q!==learningState.q){
  stageIndex=stages.findIndex(stage=>stage.kind==='quality'&&stage.combos[0].q===q);
  selection=stages[stageIndex];
  Object.assign(learningState,{q,inv:0,active:false,tags:[]});
  configureLearningRecognizer();paintLearning();
 }
 resetPicker();
}
function goQuality(index,speed=0){
 picker.dataset.expanded='true';
 const to=limitQuality(index*pitch());
 qualityMotion=glide(qualityOffset,to,speed,Math.round(to/pitch()));
 if(!qualityMotion)chooseQuality(Math.round(to/pitch()));
}
function advanceQuality(now){
 if(!qualityMotion)return;
 const {index}=qualityMotion;
 if(stepGlide(qualityMotion,now,placeQuality))chooseQuality(index);
}
picker.addEventListener('keydown',event=>{
 if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
 event.preventDefault();
 const index=(qualityMotion?.index??learningState.kinds.indexOf(learningState.q))+(event.key==='ArrowLeft'?-1:1);
 goQuality(index);
 track.children[Math.round(limitQuality(index*pitch())/pitch())].focus?.({preventScroll:true});
});
picker.addEventListener('pointerdown',event=>{
 if(!event.isPrimary||event.button!==0)return;
 qualityDrag={id:event.pointerId,x:event.clientX,offset:qualityOffset,stop:!!qualityMotion,
  index:Array.from(track.children).indexOf(event.target),...sampleStart(event.clientX)};
 qualityMotion=null;picker.dataset.expanded='true';
 picker.setPointerCapture(event.pointerId);
});
picker.addEventListener('pointermove',event=>{
 if(qualityDrag?.id!==event.pointerId)return;
 const dx=event.clientX-qualityDrag.x;
 sampleSpeed(qualityDrag,event.clientX);
 if(Math.abs(dx)>5)qualityDrag.moved=true;
 if(qualityDrag.moved)placeQuality(qualityDrag.offset-dx);
});
function finishQualityDrag(event){
 const drag=qualityDrag;
 if(drag?.id!==event.pointerId)return;
 qualityDrag=null;
 const up=event.type==='pointerup';
 if(up&&!drag.moved&&!drag.stop&&drag.index>=0){goQuality(drag.index);return;}
 const speed=up&&drag.moved?-releaseSpeed(drag):0;
 goQuality(Math.round((qualityOffset+speed*180)/pitch()),speed);
}
for(const type of ['pointerup','pointercancel','lostpointercapture']){
 picker.addEventListener(type,event=>{if(type!=='lostpointercapture'||event.target===picker)finishQualityDrag(event);});
}

$('pause-exit').addEventListener('click',e=>{e.stopPropagation();complete();});
$('learn-action').addEventListener('click',e=>{e.stopPropagation();startLearning();});
$('practice-action').addEventListener('click',e=>{e.stopPropagation();openPracticeSettings();});
$('challenge-action').addEventListener('click',e=>{
 e.stopPropagation();
 if(selectedRoute==='challenge')startMode('challenge',stages[stageIndex]);
});
$('practice-tools').addEventListener('click',e=>e.stopPropagation());
$('paused-settings').addEventListener('click',openSettings);
$('session-exit').addEventListener('click',event=>{
 event.stopPropagation();
 if(!inPracticeSession())return;
 if(running)advance(performance.now());
 complete();
});
$('practice-finish').addEventListener('cancel',event=>event.preventDefault());
function fitTip(){
 const tip=$('finish-tip');
 if(!$('practice-finish').open||!tip.clientWidth||!tip.textContent)return;
 tip.style.fontSize='';
 const lines=()=>Math.round(tip.getBoundingClientRect().height/parseFloat(getComputedStyle(tip).lineHeight));
 const count=lines();
 if(count<=1)return;
 const range=document.createRange(),node=tip.firstChild;
 let tail=0,last;
 for(let end=node.length;end>0&&tail<5;){
  const start=end-(/[\uDC00-\uDFFF]/.test(node.data[end-1])?2:1);
  range.setStart(node,start);range.setEnd(node,end);
  const y=range.getBoundingClientRect().top;
  if(last!==undefined&&Math.abs(last-y)>2)break;
  last=y;tail++;end=start;
 }
 const target=Math.min(3,count-Number(tail<5));
 if(count<=target)return;
 const size=parseFloat(getComputedStyle(tip).fontSize);
 for(let px=Math.ceil(size)-1;px>=16;px--){
  tip.style.fontSize=px+'px';
  if(lines()<=target)return;
 }
 if(count<=3)tip.style.fontSize='';
}
function continuePractice(event){
 event.stopPropagation();
 if(!$('practice-finish').open)return;
 $('practice-finish').close();showPracticeSummary();$('summary-items').focus?.();
}
$('practice-finish').addEventListener('click',continuePractice);
$('practice-finish').addEventListener('keydown',event=>{
 if(!event.repeat&&['Enter','Space'].includes(event.code)){event.preventDefault();continuePractice(event);}
});
$('summary-retry').addEventListener('click',e=>{e.stopPropagation();startMode('practice',practiceSource);});
$('summary-home').addEventListener('click',e=>{e.stopPropagation();returnToProgress();});
$('settings-toggle').addEventListener('click',openSystem);
$('settings-dialog').addEventListener('click',e=>e.stopPropagation());
$('settings-close').addEventListener('click',e=>{e.stopPropagation();$('settings-dialog').close();});
$('result-dialog').addEventListener('click',e=>e.stopPropagation());
$('result-dialog').addEventListener('cancel',e=>{e.preventDefault();returnToProgress();});
$('result-home').addEventListener('click',e=>{e.stopPropagation();$('result-dialog').close();returnToProgress();});
$('result-retry').addEventListener('click',e=>{e.stopPropagation();$('result-dialog').close();startMode('challenge');});
$('overlay').addEventListener('click',e=>e.stopPropagation());
// A drag, even one that returns to its starting point, is never a tap.
const instrument=$('instrument');
let tap=null;
instrument.addEventListener('pointerdown',event=>{
 tap=null;
 if(!inPracticeSession()||!event.isPrimary||event.button!==0||event.target.closest('button,dialog'))return;
 if(answerView||running&&frozenIndex()>=0){
  tap={id:event.pointerId,x:event.clientX,y:event.clientY,answer:answerView,card:cards[frozenIndex()]};
 }
});
function checkTap(event){
 if(tap?.id===event.pointerId&&Math.hypot(event.clientX-tap.x,event.clientY-tap.y)>8)tap=null;
}
instrument.addEventListener('pointermove',checkTap);
instrument.addEventListener('pointerup',checkTap);
instrument.addEventListener('pointercancel',()=>{tap=null;});
document.addEventListener('click',event=>{
 if($('midi-warning').open||learningDialogOpen()||$('result-dialog').open)return;
 if(mode==='challenge'){
  if(running)pause();
  return;
 }
 const start=tap;tap=null;
 if(!inPracticeSession()||event?.target?.closest('button,dialog'))return;
 if(event?.detail&&(!start||start.answer!==answerView||start.card!==cards[frozenIndex()]))return;
 if(answerView){play();return;}
 if(!running||frozenIndex()<0)return;
 const line=$('performance-frost').getBoundingClientRect().top;
 openAnswer(event.clientY<line);
});
function backgroundSession(){pause();clearMidi();releaseAudio();}
document.addEventListener('visibilitychange',()=>{if(document.hidden)backgroundSession();});
globalThis.addEventListener?.('pagehide',backgroundSession);
const portrait=matchMedia('(orientation: portrait) and (max-width: 1100px) and (any-pointer: coarse)');portrait.addEventListener('change',e=>{if(e.matches)pause();});
document.addEventListener('keydown',e=>{
 if(!started||finished||e.repeat)return;
 if($('midi-warning').open||learningDialogOpen()||$('result-dialog').open)return;
 if(e.code!=='Space'||['INPUT','SELECT','BUTTON'].includes(document.activeElement?.tagName))return;
 e.preventDefault();
 if(mode==='challenge'||!running)play();
 else openAnswer();
});
function itemLabel(item){
 const wrap=document.createElement('span');wrap.className='item-label';wrap.append(cardElement(item));return wrap;
}
function option(value,text){
 const el=document.createElement('option');el.value=String(value);el.textContent=text;return el;
}
function learningDialogOpen(){return $('settings-dialog').open||$('scope-dialog').open||$('system-dialog').open;}
function filteredItems(){
 const query=$('free-filter').value.trim().replace(/^([A-Ga-g])b/, '$1♭').replaceAll('#','♯').toLowerCase();
 const quality=$('free-quality').value,inv=$('free-inv').value;
 return catalogue.filter(i=>(!quality||String(i.q)===quality)&&(!inv||(!i.freeOctaves&&String(i.inv)===inv))&&i.label.toLowerCase().includes(query));
}
function renderFree(){
 const groups=new Map();
 for(const item of filteredItems()){
  const row=groups.get(item.label)??[];row[item.inv]=item;groups.set(item.label,row);
 }
 const head=document.createElement('thead'),titles=document.createElement('tr');
 for(const title of ['和弦',...inversionNames]){const th=document.createElement('th');th.textContent=title;titles.append(th);}
 head.append(titles);const body=document.createElement('tbody');
 for(const [label,items] of groups){
  const row=document.createElement('tr'),name=document.createElement('th');name.textContent=label;row.append(name);
  for(let inv=0;inv<4;inv++){
   const cell=document.createElement('td'),item=items[inv];row.append(cell);
   if(!item)continue;
   const button=document.createElement('button');button.className='item-choice';button.append(itemLabel(item));
   const rate=document.createElement('small'),accuracy=historyStats(history[item.id]).accuracy;
   rate.textContent=accuracy===null?'—':percent(accuracy);button.append(rate);
   button.setAttribute('aria-label',[label,item.freeOctaves?'':inversionNames[inv],rate.textContent].filter(Boolean).join(' '));
   button.setAttribute('aria-pressed',String(freeSelection.has(item.id)));
   button.addEventListener('click',()=>{
    if(freeSelection.has(item.id))freeSelection.delete(item.id);else freeSelection.add(item.id);
    button.setAttribute('aria-pressed',String(freeSelection.has(item.id)));updateFreeNext();
   });
   cell.append(button);if(item.freeOctaves){cell.colSpan=4;break;}
  }
  body.append(row);
 }
 $('free-table').replaceChildren(head,body);updateFreeNext();
}
function updateFreeNext(){
 $('free-next').disabled=freeSelection.size<4;
 $('free-next').textContent=freeSelection.size<4?`训练（${freeSelection.size}/4）`:`训练（${freeSelection.size}）`;
}
function setupPracticeControls(){
 $('free-quality').replaceChildren(option('','全部和弦'),...qualityOrder.map(q=>option(q,qualities[q].name)));
 $('free-inv').replaceChildren(option('','全部转位'),...inversionNames.map((name,i)=>option(i,name)));
 $('free-action').addEventListener('click',()=>{
  for(const item of catalogue)history[item.id]=countsFor(item.id);
  renderFree();$('free-dialog').showModal();
 });
 $('free-filter').addEventListener('input',renderFree);
 for(const id of ['free-quality','free-inv'])$(id).addEventListener('change',renderFree);
 $('free-lowest').addEventListener('click',()=>{
  const ranked=filteredItems().map(i=>({i,...historyStats(history[i.id])})).filter(row=>row.total);
  ranked.sort((a,b)=>a.accuracy-b.accuracy||b.total-a.total);
  freeSelection.clear();ranked.slice(0,12).forEach(({i})=>freeSelection.add(i.id));renderFree();
 });
 $('free-next').addEventListener('click',()=>{
  if(freeSelection.size<4)return;
  $('free-dialog').close();openPracticeSettings({name:'自由训练',items:catalogue.filter(i=>freeSelection.has(i.id))});
 });
 $('free-close').addEventListener('click',()=>$('free-dialog').close());
 $('system-close').addEventListener('click',()=>$('system-dialog').close());
 $('reset-records').addEventListener('click',()=>$('reset-dialog').showModal());
 $('reset-cancel').addEventListener('click',()=>$('reset-dialog').close());
 $('reset-confirm').addEventListener('click',()=>{
  generation='routes-'+Date.now();save(recordsVersionKey,generation);
  try{clearStoredRecords();}catch{/* Browser storage may be unavailable. Reset in-memory progress too. */}
  for(const cache of [results,history,completed])for(const key of Object.keys(cache))delete cache[key];
  freeSelection.clear();selectedRoute=null;selection=null;sessionStage=null;
  stageIndex=currentProgress(results,completed);practiceSource=null;mode='challenge';
  $('reset-dialog').close();$('system-dialog').close();reset();focusCurrentStage();
 });
 $('practice-start').addEventListener('click',()=>{
  $('settings-dialog').close();startMode('practice');
 });
}
globalThis.addEventListener?.('storage',event=>{
 if(event.key===recordsVersionKey&&event.newValue!==JSON.stringify(generation))location.reload();
});
setupPracticeControls();reset();focusCurrentStage();requestAnimationFrame(render);
