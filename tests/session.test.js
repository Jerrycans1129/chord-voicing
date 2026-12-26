import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as learning from '../dist/learning.js';
import * as theory from '../dist/theory.js';
import {BUILD_REVISION} from '../dist/build.js';
import {Scheduler} from '../dist/scheduler.js';
import * as scoring from '../dist/scoring.js';
import * as judgment from '../dist/judgment.js';
import * as performance from '../dist/performance.js';
function session(extras={},connected=true){
 const nodes=new Map(),documentHandlers={},alerts=[];
 const element=()=>({open:false,click(){this.clicked=true;},showModal(){this.open=true;},close(){this.open=false;},style:{setProperty(key,value){this[key]=value;}},dataset:{},hidden:false,textContent:'',value:'',clientHeight:300,setAttribute(key,value){this.attributes??={};this.attributes[key]=value;},children:[],append(...items){this.children.push(...items);},replaceChildren(...items){this.children=[...items];},handlers:{},addEventListener(type,fn){this.handlers[type]=fn;},queries:new Map(),querySelector(selector){if(!this.queries.has(selector))this.queries.set(selector,element());return this.queries.get(selector);},scrollLeft:0,scrollIntoView(){},setPointerCapture(){},hasPointerCapture(){return false;},releasePointerCapture(){}});
 const get=id=>{if(!nodes.has(id)){const node=element();if(id==='performance-frost')node.clientHeight=96;if(id==='strike')node.getBoundingClientRect=()=>({top:202,bottom:204});nodes.set(id,node);}return nodes.get(id);};
 const context=vm.createContext({alert:message=>alerts.push(message),...theory,...learning,BUILD_REVISION,Scheduler,...scoring,...judgment,...performance,now:0,document:{documentElement:element(),getElementById:get,createElement:element,addEventListener(type,fn){documentHandlers[type]=fn;}},localStorage:{getItem(key){return key==='voicing-stage'?'0':key==='voicing-bpm'?'60':null;},setItem(){}},performance:{now:()=>context.now},matchMedia:()=>({addEventListener(){}}),requestAnimationFrame(){},...extras});
 vm.runInContext(readFileSync(new URL('../dist/app.js',import.meta.url),'utf8').replace(/^import .*;\n/gm,''),context);
 // Legacy timeline fixtures use 90 BPM; mode entry tests exercise production defaults.
 vm.runInContext('bpm=90',context);
 if(!extras.localStorage)vm.runInContext("selectNode('level-2')",context);
 if(connected)vm.runInContext("midiInputs.set('fixture',{state:'connected'})",context);
 return {run:code=>vm.runInContext(code,context),nodes,documentHandlers,alerts};
}
// The 300px scene has a 2px upper line spanning y=202 to the top of R2 at y=204.
function tapScene({nodes,documentHandlers},y=260,move=0,keyboard=false){
 const area=nodes.get('instrument').handlers;
 const e={pointerId:7,button:0,isPrimary:true,clientX:100,clientY:y,target:{closest:selector=>keyboard&&selector.includes('#keyboard')}};
 area.pointerdown(e);
 if(move)area.pointermove({...e,clientY:y+move});
 area.pointerup(e);
 documentHandlers.click({...e,detail:1});
}
test('pause excludes elapsed wall time, tempo changes preserve timer, restart resets',()=>{
 const {run,nodes}=session();run('play();now=10000;pause();now=70000;render(now)');assert.equal(nodes.get('training-time').textContent,'09:50');
 run('bpm=120;play();now=75000;render(now)');assert.equal(nodes.get('training-time').textContent,'09:45');
 run('reset()');assert.equal(nodes.get('training-time').textContent,'10:00');assert.equal(run('elapsed'),0);
});
test('screen wake lock is acquired for training and released on pause and completion',async()=>{
 const locks=[];
 const {run}=session({navigator:{wakeLock:{async request(type){
  assert.equal(type,'screen');const lock={released:false,async release(){this.released=true;},addEventListener(){}};locks.push(lock);return lock;
 }}}});
 run('play()');await new Promise(setImmediate);assert.equal(locks.length,1);
 run('pause()');assert.equal(locks[0].released,true);
 run('play()');await new Promise(setImmediate);assert.equal(locks.length,2);
 run('complete()');assert.equal(locks[1].released,true);
});
test('late wake lock requests are released after pausing',async()=>{
 let resolve;const lock={released:false,async release(){this.released=true;},addEventListener(){}};
 const {run}=session({navigator:{wakeLock:{request(){return new Promise(done=>{resolve=done;});}}}});
 run('play();pause()');resolve(lock);await new Promise(setImmediate);
 assert.equal(lock.released,true);assert.equal(run('screenLock'),null);
});
test('wake lock rejection does not interrupt training',async()=>{
 const {run}=session({navigator:{wakeLock:{async request(){throw new Error('Denied');}}}});
 run('play()');await new Promise(setImmediate);assert.equal(run('running'),true);assert.equal(run('screenLock'),null);
});



test('recognition, study, practice, free practice and challenge reuse the same keyboard and lanes',()=>{
 const {run,nodes}=session();
 run('const keys=[...midiKeys.values()],lanes=[...$("lanes").children]');
 const check=()=>{
  assert.equal(nodes.get('keyboard').children.length,48);
  assert.equal(nodes.get('lanes').children.length,28);
  assert.equal(run("document.documentElement.style['--white-keys']"),'28');
  assert.match(nodes.get('instrument').attributes['aria-label'],/F2 至 E6/);
  assert.ok(run('keys.every((key,i)=>midiKeys.get(i+41)===key)&&lanes.every((lane,i)=>$("lanes").children[i]===lane)'));
  assert.ok(run('centers.get(47)===.125&&centers.get(83)===.875&&answerDots.has(41)&&answerDots.has(88)'));
 };
 run("selectNode('quality-0');startLearning()");check();
 run("showHome();selectNode('level-6-v2');startLearning()");check();
 run("complete();startMode('practice')");check();
 run("complete();$('practice-finish').close();showPracticeSummary()");check();
 run("startMode('practice',{name:'自由训练',items:catalogue.slice(0,4)})");check();
 run("complete();selectNode('level-6-v2');startMode('challenge')");check();
 assert.equal(nodes.get('instrument').dataset.challenge,'true');
 assert.equal(nodes.get('instrument').dataset.keysUp,'false');
 run('pause()');check();
 assert.equal(nodes.get('instrument').dataset.keysUp,'false');
});





function midiSession(extras={}){
 const input={id:'keyboard-a',name:'Test keyboard',state:'connected'};
 const access={inputs:new Map([[input.id,input]])};
 const app=session({isSecureContext:true,navigator:{async requestMIDIAccess(options){assert.equal(options.sysex,false);return access;}},...extras},false);
 return {...app,input,access,send:(data,port=input)=>port.onmidimessage({data:Uint8Array.from(data)})};
}
test('MIDI chords display while paused without changing the answer or training progress',async()=>{
 const {run,nodes,send}=midiSession();await run('connectMidi()');
 run('play();now=10000;pause()');
 const answer=run('JSON.stringify([...answerDots].filter(([,dot])=>!dot.hidden).map(([note])=>note))');
 send([0x90,60,100]);send([0x90,64,80]);send([0x90,67,90]);
 assert.equal(run('midiKeys.get(60).dataset.midiPressed'),'true');
 assert.equal(run('midiKeys.get(64).dataset.midiPressed'),'true');
 assert.equal(run('running'),false);assert.ok(Math.abs(run('sessionSeconds')-10)<1e-9);
 assert.equal(run('JSON.stringify([...answerDots].filter(([,dot])=>!dot.hidden).map(([note])=>note))'),answer);
 send([0x80,60,64]);send([0x90,64,0]);
 assert.equal(run('midiKeys.get(60).dataset.midiPressed'),'false');
 assert.equal(run('midiKeys.get(64).dataset.midiPressed'),'false');
 send([0xb0,64,127]);send([0x80,67,0]);
 assert.equal(run('midiKeys.get(67).dataset.midiPressed'),'false');
 assert.equal(run('midiKeys.get(67).dataset.midiSustained'),'true');send([0xb0,64,0]);assert.equal(run('midiKeys.get(67).dataset.midiSustained'),'false');
 send([0xf8]);send([0x90,60]);assert.equal(run('midiKeys.get(60).dataset.midiPressed'),'false');
});
test('MIDI tracks overlapping devices/channels and clears disconnected inputs and background keys',async()=>{
 const {run,send,input,access,documentHandlers}=midiSession();await run('connectMidi()');
 const second={id:'keyboard-b',name:'Second',state:'connected'};
 access.inputs.set(second.id,second);access.onstatechange();
 send([0x90,60,100]);send([0x91,60,100]);send([0x90,60,100],second);
 send([0x80,60,0]);send([0xb1,123,0]);
 assert.equal(run('midiKeys.get(60).dataset.midiPressed'),'true');
 second.state='disconnected';access.onstatechange();
 assert.equal(second.onmidimessage,null);assert.equal(run('midiKeys.get(60).dataset.midiPressed'),'false');
 send([0x90,61,100]);run('play();pause()');assert.equal(run('midiKeys.get(61).dataset.midiPressed'),'true');
 run('document.hidden=true');documentHandlers.visibilitychange();
 assert.equal(run('midiKeys.get(61).dataset.midiPressed'),'false');
 send([0x90,60,100]);assert.equal(run('midiKeys.get(60).dataset.midiPressed'),'false');
 run('document.hidden=false');send([0x90,62,100]);send([0xb0,120,0]);
 assert.equal(run('midiKeys.get(62).dataset.midiPressed'),'false');
 input.state='disconnected';access.onstatechange();assert.equal(run('midiInputs.size'),0);
 input.state='connected';access.onstatechange();send([0x90,63,100]);
 assert.equal(run('midiKeys.get(63).dataset.midiPressed'),'true');
 run('clearMidi()');assert.equal(run('midiKeys.get(63).dataset.midiPressed'),'false');
});
test('MIDI capability and permission failures block training and stay recoverable',async()=>{
 for(const extras of [{isSecureContext:false},{navigator:{}},{navigator:{async requestMIDIAccess(){throw Object.assign(new Error(),{name:'NotAllowedError'});}}}]){
  const {run,nodes}=midiSession(extras);await run('connectMidi()');
  assert.match(nodes.get('midi-status').textContent,/HTTPS|未提供|未获允许/);
  assert.notEqual(nodes.get('midi-connect').disabled,true);
  run('play()');assert.equal(run('running'),false);
 }
 const {run,nodes}=midiSession();
 await new Promise(setImmediate);
 run("navigator.requestMIDIAccess=async()=>{throw new Error('unavailable')}");await run('connectMidi()');
 assert.match(nodes.get('midi-status').textContent,/无法连接/);
 run('navigator.requestMIDIAccess=async()=>({inputs:new Map()})');await run('connectMidi()');
 assert.match(nodes.get('midi-status').textContent,/未发现/);
});
test('MIDI capability works on phone and iPad browser identities and connection clicks do not resume',async()=>{
 for(const userAgent of ['iPhone','iPad','Macintosh Safari']){
  const input={id:'browser-test',state:'connected'};
  const access={inputs:new Map([[input.id,input]])};
  const {run,nodes}=session({isSecureContext:true,navigator:{userAgent,async requestMIDIAccess(){return access;}}});
  let stopped=false;nodes.get('midi-connect').handlers.click({stopPropagation(){stopped=true;}});
  await new Promise(setImmediate);assert.equal(stopped,true);assert.equal(typeof access.onstatechange,'function');
  input.onmidimessage({data:[0x90,60,100]});
  assert.equal(run('midiKeys.get(60).dataset.midiPressed'),'true');assert.equal(run('running'),false);
 }
});

test('unplayed labels stay opaque until bottom contact before fading',()=>{
 const {run}=session();run('play();now=5500;render(now)');
 assert.equal(run('elements[0].style.opacity'),'1');
 run('now=7999;render(now)');assert.equal(run('elements[0].style.opacity'),'1');
 assert.equal(run('cards[0].feedback'),'incomplete');
 run('now=8000;render(now)');assert.equal(run('elements[0].hidden'),false);
 run('now=8200;render(now)');assert.equal(run('elements[0].hidden'),true);
 assert.equal(run('elements[1].style.opacity'),'1');
});

test('automatic connection waits for an input; manual retry enables training without starting it',async()=>{
 let resolveAccess;
 const access={inputs:new Map()};
 const {run,nodes,alerts}=session({navigator:{requestMIDIAccess(){return new Promise(resolve=>{resolveAccess=resolve;});}}},false);
 assert.equal(typeof resolveAccess,'function');
 run('play()');assert.equal(run('running'),false);run("$('midi-warning').close()");
 resolveAccess(access);await new Promise(setImmediate);
 run('play()');assert.equal(run('running'),false);run("$('midi-warning').close()");
 nodes.get('midi-connect').handlers.click({stopPropagation(){}});
 access.inputs.set('keyboard',{id:'keyboard',state:'connected'});
 resolveAccess(access);await new Promise(setImmediate);
 assert.equal(run('running'),false);
 run('play()');assert.equal(run('running'),true);assert.equal(alerts.length,0);
});



test('repeated dismissed MIDI prompts cannot bypass any start entry or create results',()=>{
 const {run,nodes,documentHandlers,alerts}=session({},false);
 const click=id=>nodes.get(id).handlers.click({stopPropagation(){}});
 const entries=[()=>run('play()'),()=>click('challenge-action'),()=>click('learn-action'),()=>{click('practice-action');click('practice-start');}];
 for(let i=0;i<30;i++){
  entries[i%entries.length]();
  assert.equal(nodes.get('midi-warning').open,true);
  assert.equal(run('running'),false);assert.equal(run('run.started'),false);
  assert.equal(run('Object.keys(results).length'),0);assert.equal(run('typeof timingRuns'),'undefined');
  nodes.get('midi-warning-close').handlers.click({stopPropagation(){}});
  documentHandlers.click();assert.equal(run('running'),false);
 }
 run('complete()');assert.equal(run('Object.keys(results).length'),0);assert.equal(alerts.length,0);
});
test('mouse drag scrolls without selecting; click and keyboard activation still select',()=>{
 const {run,nodes}=session();const route=nodes.get('route-surface');
 route.handlers.pointerdown({pointerType:'mouse',button:0,pointerId:1,clientX:300});route.handlers.pointermove({pointerId:1,clientX:100,preventDefault(){}});route.handlers.pointerup({pointerId:1});
 assert.equal(nodes.get('route-surface').scrollLeft,200);let prevented=false;route.handlers.click({detail:1,preventDefault(){prevented=true;},stopPropagation(){}});assert.equal(prevented,true);
 run("stageButtons.get('notes-two').handlers.click()");assert.equal(run('stageIndex'),1);
});

test('empty MIDI discovery never authorizes startup',()=>{
 const {run}=session({},false);run('midiAccess={inputs:new Map()};syncMidiInputs();play()');
 assert.equal(run('running'),false);assert.equal(run('started'),false);
});
test('only explicitly connected input states authorize startup',()=>{
 for(const state of ['disconnected','pending','closed',undefined]){
  const {run}=session({},false);run(`midiInputs.set('stale',{state:${JSON.stringify(state)}});play()`);
  assert.equal(run('running'),false);assert.equal(run('started'),false);
 }
});
test('disconnect blocks every resume entry until a device reconnects',async()=>{
 const {run,nodes,documentHandlers,input,access}=midiSession();await run('connectMidi()');
 run('play();now=10000;render(now)');input.state='disconnected';access.onstatechange();
 assert.equal(run('running'),false);const seconds=run('sessionSeconds');
 for(let i=0;i<12;i++){
  run('play()');assert.equal(nodes.get('midi-warning').open,true);assert.equal(run('running'),false);
  nodes.get('midi-warning-close').handlers.click({stopPropagation(){}});
  documentHandlers.click();assert.equal(run('running'),false);
  nodes.get('midi-warning-close').handlers.click({stopPropagation(){}});
  documentHandlers.keydown({code:'Space',preventDefault(){}});assert.equal(run('running'),false);
  nodes.get('midi-warning-close').handlers.click({stopPropagation(){}});
 }
 assert.equal(run('sessionSeconds'),seconds);
 input.state='connected';access.onstatechange();assert.equal(run('running'),false);
 run('play()');assert.equal(run('running'),true);
});

test('recommendations alone do not enable learning or challenges; selecting a Level allows both',()=>{
 const {run,nodes}=session({localStorage:{getItem(){return null;},setItem(){}}});
 assert.equal(run('stages[stageIndex].id'),'notes-two');
 for(const id of ['learn-action','challenge-action'])assert.equal(nodes.get(id).disabled,true);
 run("for(const stage of curriculum[0].train)completed[stage.id]={accuracy:1};returnToProgress();startLearning()");
 assert.equal(run('stages[stageIndex].id'),'notes-all');
 assert.equal(run('started'),false);
 for(const id of ['learn-action','challenge-action'])assert.equal(nodes.get(id).disabled,true);
 run("selectNode('quality-8');startLearning();startMode('challenge')");
 assert.equal(run('started'),false);assert.equal(run('learningActive'),true);
 assert.equal(nodes.get('learn-action').disabled,false);
 run("showHome();selectNode('notes-all');startLearning()");
 assert.ok(run("running&&mode==='study'&&scheduler.items.length===17"));
 run("complete();startMode('challenge')");
 assert.ok(run("running&&mode==='challenge'"));
 assert.equal(run('scheduler.items.length'),17);
 run('complete()');assert.equal(run("results['notes-all']"),undefined);
 assert.equal(run("results['quality-8']"),undefined);
});
test('merging seventh inversions keeps root progress, item history and Level-3 stars',()=>{
 const records=new Map([
  ['voicing-records-generation','"routes-v1"'],
  ['voicing-routes-v1-practice-sevenths-uniform-outer','{"accuracy":1}'],
  ['voicing-routes-v1-practice-sevenths-inv-0','{"accuracy":0.9,"grade":"yellow"}'],
  ...[1,2,3].map(inv=>['voicing-routes-v1-practice-sevenths-inv-'+inv,'{"accuracy":1}']),
  ['voicing-routes-v1-history-chord:C:4:0','[6,0,0,0]'],
  ['voicing-routes-v1-history-chord:C:4:2','[0,0,0,6]'],
  ['voicing-routes-v1-level-stars','{"level-3-v2":2.5}']
 ]);
 const localStorage={getItem:k=>records.get(k),setItem:(k,v)=>records.set(k,v),removeItem:k=>records.delete(k)};
 const {run}=session({localStorage});
 assert.match(run("stageButtons.get('sevenths-inv-0').attributes['aria-label']"),/^七和弦7音在远端 · 专注训练已完成/);
 assert.equal(run("stageButtons.get('sevenths-inv-0').dataset.grade"),'yellow');
 assert.equal(run("stageButtons.get('sevenths-inversions').attributes['aria-label']"),'七和弦7音在近端');
 assert.equal(run("completed['sevenths-inversions']"),undefined);
 run("selectNode('sevenths-inv-0');startMode('practice')");
 assert.equal(run("scheduler.history.get('chord:C:4:0')"),.8);
 run("complete();selectNode('sevenths-inversions');startMode('practice')");
 assert.equal(run("scheduler.history.get('chord:C:4:2')"),.2);
 run("sessionSeconds=PRACTICE_SECONDS;run.correct=run.total=1;complete()");
 const restored=session({localStorage});
 assert.equal(restored.run("completed['sevenths-inv-0'].accuracy"),.9);
 assert.equal(restored.run("completed['sevenths-inversions'].accuracy"),1);
 for(const inv of [1,2,3]){
  assert.equal(restored.run('stageButtons').has('sevenths-inv-'+inv),false);
  assert.equal(records.get('voicing-routes-v1-practice-sevenths-inv-'+inv),'{"accuracy":1}');
 }
 assert.equal(restored.run("results['level-3-v2'].best.stars"),2.5);
 assert.ok(records.has('voicing-routes-v1-practice-sevenths-uniform-outer'));
});
test('a clean 30-minute inversion session at 60 BPM covers all spellings by 19:40',()=>{
 const {run}=session();
 run(`selectNode('sevenths-inversions');practiceSettings.bpm=60;startMode('practice');
  for(let i=0;i<449;i++){
   now+=4000;render(now);
   for(const key of cards[i].targets)judgeMidi(key);
  }
  now+=4000;render(now)`);
 assert.ok(run('finished&&run.correct===449&&run.total===449'));
 assert.equal(run('new Set(cards.filter(c=>c.endAt<=1180).map(c=>c.id)).size'),204);
});
test('tail cards must touch strictly before the deadline at every tempo',()=>{
 for(const bpm of [40,60,90,120,140]){
  const {run}=session();run(`bpm=${bpm};play();now=580000;render(now)`);
  for(let ms=580100;ms<600000;ms+=100){
   run(`now=${ms};render(now)`);
   assert.equal(run('cards.every((c,i)=>sessionSeconds+(i+2-elapsed)*240/bpm<MAX_SECONDS-1e-9)'),true);
  }
  run('now=600000;render(now)');assert.equal(run('finished'),true);
  run('now=620000;render(now)');assert.equal(run('finished'),true);
 }
});
test('result shows half-star ratings and a numerical score',()=>{
 const {run,nodes}=session();run('showChallengeResult({stars:2.5,total:10,correct:8,accuracy:.8,seconds:300,factors:{pause:1,keyboard:1,speed:1,duration:1}})');
 assert.equal(nodes.get('result-stars').children[1].style.width,`${2.5/3*100}%`);
 const html=readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
 assert.match(html,/id="result-score"/);assert.doesNotMatch(html,/id="result-(accuracy|items)"/);
});

test('training header names stages and tracks active time through pause, resume and restart',()=>{
 const {run,nodes}=session();assert.equal(nodes.get('training-header').hidden,true);
 for(const [id,name] of [['quality-10','大六和弦'],['level-4-v2','Level-4色彩和弦'],['quality-8','加九和弦']]){
  run(`selectNode('${id}');play()`);
  assert.equal(nodes.get('training-name').textContent,name);
  assert.equal(nodes.get('training-header').hidden,false);
  run('complete();reset()');
 }
 run('now=0;play();now=123456;pause()');
 assert.equal(nodes.get('training-time').textContent,'07:57');
 assert.equal(nodes.get('training-header').hidden,false);
 run('now=500000;render(now)');assert.equal(nodes.get('training-time').textContent,'07:57');
 run('play();now=501000;render(now)');assert.equal(nodes.get('training-time').textContent,'07:56');
 run('complete()');assert.equal(nodes.get('training-header').hidden,true);
 run('reset();play()');assert.equal(nodes.get('training-time').textContent,'10:00');
});


test('home practice opens setup directly for recommended and selected nodes',()=>{
 for(const id of [null,...theory.stages.map(stage=>stage.id)]){
  const {run,nodes}=session({localStorage:{getItem(){return null;},setItem(){}}});
  if(id)run(`selectNode('${id}')`);
  assert.ok(!nodes.get('practice-action').disabled);
  nodes.get('practice-action').handlers.click({stopPropagation(){}});
  assert.equal(run('learningActive'),false);assert.equal(run('started'),false);
  assert.equal(nodes.get('settings-dialog').open,true);
  nodes.get('practice-start').handlers.click();
  assert.equal(run('sessionStage.id'),id??'notes-two');assert.equal(run('mode'),'practice');
  assert.equal(run('running'),true);run('pause();complete()');assert.equal(nodes.get('practice-finish').open,true);
 }
});

test('viewing the failed answer rewinds to its entry, never changing the original score',()=>{
 const app=session(),{run}=app;
 run("practiceSettings.bpm=120;startMode('practice');now=2100;judgeMidi(1);now=9000;render(now)");
 assert.equal(run('elapsed'),3);assert.equal(run('sessionSeconds'),4);
 tapScene(app);
 run('now=100000;render(now)');tapScene(app,100);
 assert.ok(run('elapsed===2&&practiceCountIn.beats===0&&run.total===1&&run.correct===0'));
 run('now+=2000;render(now);for(const key of cards[0].targets)judgeMidi(key);now+=2000;render(now)');
 assert.ok(run('sessionSeconds===8&&cards[0].practicePassed&&run.total===1&&run.correct===0'));
 assert.equal(run('historyStats(countsFor(cards[0].id)).total'),1);
});

test('expanded route surface handles touch dragging and wheel without starting a mode',()=>{
 const {run,nodes}=session(),surface=nodes.get('route-surface'),row=nodes.get('route-surface');
 surface.handlers.pointerdown({pointerType:'touch',pointerId:3,clientX:300});
 surface.handlers.pointermove({pointerId:3,clientX:100,preventDefault(){}});
 surface.handlers.pointerup({pointerId:3});assert.equal(row.scrollLeft,200);
 surface.handlers.wheel({deltaX:0,deltaY:40,deltaMode:0,preventDefault(){}});assert.equal(row.scrollLeft,240);
 assert.equal(run('started'),false);
});

test('dragging reverses immediately after reaching the chain edge and capture loss cancels movement',()=>{
 const {run,nodes}=session(),surface=nodes.get('route-surface'),row=nodes.get('route-surface');
 let scroll=0;Object.defineProperty(row,'scrollLeft',{get:()=>scroll,set:value=>{scroll=Math.max(0,Math.min(100,value));}});
 run("selectNode('quality-10')");
 const selected=run('stageIndex');
 surface.handlers.pointerdown({pointerType:'touch',pointerId:5,clientX:300});
 surface.handlers.pointermove({pointerId:5,clientX:0,preventDefault(){}});assert.equal(scroll,100);
 surface.handlers.pointermove({pointerId:5,clientX:20,preventDefault(){}});assert.equal(scroll,80);
 surface.handlers.lostpointercapture({pointerId:5,target:surface});
 surface.handlers.pointermove({pointerId:5,clientX:40,preventDefault(){}});assert.equal(scroll,80);
 assert.equal(run('stageIndex'),selected);assert.equal(run('stages[stageIndex].id'),'quality-10');
});


test('touch capture transferred from a chord or inversion button keeps the drag alive',()=>{
 for(const id of ['quality-10','level-2']){
  const {run,nodes}=session(),surface=nodes.get('route-surface'),row=nodes.get('route-surface');
  run(`selectNode('${id}')`);
  const button=run(`stageButtons.get('${id}')`),selected=run('stageIndex');
  surface.handlers.pointerdown({pointerType:'touch',pointerId:8,clientX:300,target:button});
  surface.handlers.pointermove({pointerId:8,clientX:290,preventDefault(){}});
  assert.equal(row.scrollLeft,10);
  // Mobile browsers implicitly capture the finger on the button first.
  // Its loss event bubbles when the scroll surface takes over capture.
  surface.handlers.lostpointercapture({pointerId:8,target:button});
  surface.handlers.pointermove({pointerId:8,clientX:200,preventDefault(){}});
  assert.equal(row.scrollLeft,100);
  surface.handlers.pointermove({pointerId:8,clientX:100,preventDefault(){}});
  assert.equal(row.scrollLeft,200);assert.equal(run('stageIndex'),selected);
  surface.handlers.pointerup({pointerId:8,target:surface});
  assert.equal(run('routeDrag'),null);
 }
});

test('challenge is fixed at 120 BPM and settings stay unavailable until exit',()=>{
 const {run,nodes}=session();
 run("practiceSettings.bpm=40;startMode('challenge');now=6000;pause()");
 assert.equal(run('bpm'),120);
 assert.equal(nodes.get('pause-screen').hidden,false);
 run('openSettings()');assert.equal(nodes.get('settings-dialog').open,false);
 nodes.get('bpm-decrease').handlers.click({stopPropagation(){}});
 assert.equal(run('bpm'),120);assert.equal(run('practiceSettings.bpm'),40);
 nodes.get('metronome').handlers.click({stopPropagation(){}});
 run('now=66000;play()');assert.equal(run('bpm'),120);
 run("complete();$('result-dialog').close();startMode('practice');now+=13000;render(now);openAnswer()");
 assert.equal(run('bpm'),40);assert.equal(nodes.get('learning').hidden,true);
 nodes.get('paused-settings').handlers.click();assert.equal(nodes.get('settings-dialog').open,true);
});
test('challenge settles when B touches and fades in place only after bottom contact',()=>{
 const {run}=session();run('play();now=7950;render(now)');
 assert.equal(run('run.total'),0);assert.equal(run('elements[0].style.opacity'),'1');
 run('now=8000;render(now)');assert.equal(run('run.total'),1);assert.equal(run('elements[0].style.transform'),'translateY(264px)');
 run('now=8090;render(now)');assert.ok(Math.abs(run('Number(elements[0].style.opacity)')-.5)<1e-8);
 assert.equal(run('elements[0].style.transform'),'translateY(264px)');
 run('now=8190;render(now)');assert.equal(run('elements[0].hidden'),true);
});

test('challenge errors left uncorrected persist until contact and never affect the previous card',()=>{
 const {run}=session();run('play();now=5500;for(const n of cards[0].targets)judgeMidi(n);now=7900;judgeMidi(1);now=7950;render(now)');
 assert.equal(run('run.total'),0);assert.equal(run('cards[0].feedback'),'wrong');
 run('now=8000;judgeMidi(1)');assert.equal(run('run.correct'),0);assert.equal(run('cards[1].wrong'),true);assert.equal(run('run.total'),1);
});

test('exit excludes the unfinished question, including silence and incomplete chords',()=>{
 for(const kind of ['silent','partial','correct','wrong']){
  const {run}=session();run('play();now=5500;render(now)');
  if(kind==='partial')run('judgeMidi(cards[0].targets[0])');
  if(kind==='correct'||kind==='wrong')run('for(const n of cards[0].targets)judgeMidi(n)');
  if(kind==='wrong')run('judgeMidi(1)');
  run('pause();complete()');assert.equal(run('run.total'),0);assert.equal(run('run.correct'),0);
 }
});
test('repeated errors never terminate challenge early or create a failure score',()=>{
 const {run}=session();run('play();now=100000;render(now)');
 assert.equal(run('finished'),false);assert.ok(run('run.total')>8);
 assert.equal(run("'failed' in run"),false);
 run('now=600000;render(now)');assert.equal(run('finished'),true);
  run('now=620000;render(now)');assert.equal(run('finished'),true);assert.equal(run('run.seconds'),600);
});



test('full ten minutes with correct MIDI answers finishes and awards three stars',()=>{
 const {run,nodes}=session();run(`play();for(let i=0;i<223;i++){now=(i+2)*240000/90+1;render(now);for(const n of cards[i].targets)judgeMidi(n);}now=600000;render(now)`);
 assert.equal(run('finished'),true);
 run('now=610000;render(now)');
 assert.equal(run('finished'),true);assert.equal(run('run.seconds'),600);
 assert.equal(run('calculateScore(run).stars'),3);assert.equal(nodes.get('training-time').textContent,'00:00');
});
test('a partial window leaves history untouched and preserves the best rating',()=>{
 const writes=new Map();const {run,nodes}=session({localStorage:{getItem(){return null;},setItem(k,v){writes.set(k,v);}}});
 run("selectNode('notes-all');practiceSettings.metronomeOn=false");
 run('play();now=5500;for(const n of cards[0].targets)judgeMidi(n);pause();complete()');
 assert.deepEqual([...writes.keys()],[run('recordsVersionKey')]);
 const restored=session({localStorage:{getItem(k){return writes.get(k);},setItem(){}}});
 assert.equal(restored.run('bpm'),90);assert.equal(restored.run('typeof timingRuns'),'undefined');
});
test('removed mistake block rules leave no shipped UI or score failure branch',()=>{
 for(const file of ['app.js','style.css','index.html','scoring.js'])assert.doesNotMatch(readFileSync(new URL('../dist/'+file,import.meta.url),'utf8'),/mistakeStacks|mistake-block|run\.failed|堆叠触线/);
});

test('pausing freezes all cards and ignores MIDI; exit excludes the active attempt',()=>{
 const {run,nodes}=session();run('play();now=6000;pause();const position=elements[0].style.transform');
 run('now=60000;for(const n of cards[0].targets)judgeMidi(n);render(now)');
 assert.equal(run('elements[0].style.transform'),run('position'));assert.equal(run('cards[0].hits.size'),0);
 assert.equal(nodes.get('pause-screen').hidden,false);
 run('complete()');assert.equal(run('run.total'),0);
});

test('zero-star home ratings are blank and do not replace previously earned stars',()=>{
 const {run}=session();run('play();results[stages[stageIndex].id]={best:{stars:2.5}};complete()');
 assert.equal(run('results[stages[stageIndex].id].best.stars'),2.5);
 run("$('result-dialog').close();play();complete()");assert.equal(run('results[stages[stageIndex].id].best.stars'),2.5);
});


test('practice uses challenge scheduling, cadence and keyboard-free layout without input feedback',()=>{
 for(const userAgent of ['iPhone','iPad','Macintosh']){
  const {run,nodes}=session({navigator:{userAgent}});run("startMode('practice')");
  assert.equal(run('scheduler instanceof Scheduler'),true);
  assert.equal(run('metronomeOn'),false);assert.equal(run('bpm'),90);
  assert.equal(nodes.get('instrument').dataset.performance,'true');
  assert.equal(nodes.get('instrument').dataset.keysUp,'false');
  assert.equal(nodes.get('keyboard').style.transition,'none');
  assert.equal(nodes.get('instrument').dataset.midiFeedback,'false');
  assert.equal(run('elements[0].style.transform'),'translateY(168px)');
  assert.equal(nodes.get('practice-count-in').textContent,'3');
  run('now=240000/90;render(now)');
  assert.equal(run('cards.length'),3);assert.equal(run('elements[0].style.transform'),'translateY(168px)');
  assert.equal(run('elements[1].style.transform'),'translateY(62px)');
  assert.equal(run('[...answerDots.values()].every(dot=>dot.hidden)'),true);
  run('now+=3000;render(now);openAnswer()');assert.equal(nodes.get('instrument').dataset.midiFeedback,'true');
 }
});

test('a frozen gate stops the clock indefinitely, without revealing answers or dropping the queue',()=>{
 const {run,nodes}=session();
 run("practiceSettings.bpm=120;startMode('practice');now=4100;render(now);const queue=cards.slice();now=7200000;render(now)");
 assert.ok(run("running&&frozenIndex()===0&&elapsed===3&&!answerView&&!draining&&sessionSeconds===4"));
 assert.equal(nodes.get('training-time').textContent,'29:56');
 assert.equal(run('run.total'),1);
 assert.ok(run('queue.length===cards.length&&cards.every((c,i)=>c===queue[i])'));
 assert.ok(run('[...answerDots.values()].every(dot=>dot.hidden)'));
 run('for(const n of cards[0].targets)judgeMidi(n);now+=2000;render(now)');
 assert.equal(nodes.get('training-time').textContent,'29:54');
 assert.ok(run('cards[0].practicePassed&&run.total===1&&run.correct===0'));
});

test('practice correct answers can become wrong and recover during the full measure',()=>{
 const {run}=session();run("startMode('practice');now=3000;render(now);cards[0].targets=[60,64,67];for(const n of cards[0].targets)judgeMidi(n)");
 assert.equal(run('isCorrect(cards[0])'),true);
 run('judgeMidi(1)');assert.equal(run('elements[0].dataset.feedback'),'wrong');
 run('judgeMidi(60);judgeMidi(64)');assert.equal(run('isCorrect(cards[0])'),false);
 run('judgeMidi(67)');assert.equal(run('elements[0].dataset.feedback'),'correct');
 run('now=5500;render(now)');assert.ok(run('elapsed')>3);assert.equal(run('cards[0].practicePassed'),true);
});

test('failed A retries once, fades red and releases B after a full count-in',()=>{
 for(const bpm of [40,90,137,180]){
  const {run}=session();run(`startMode('practice');bpm=${bpm};now=1.1*240000/bpm;render(now);cards[0].targets=[60,64,67];cards[1].targets=[62,65,69];judgeMidi(60);now=(2-1/32)*240000/bpm;render(now)`);
  run('for(const n of cards[0].targets)judgeMidi(n);for(const n of cards[1].targets)judgeMidi(n)');
  assert.equal(run('cards[0].hits.size'),0);assert.equal(run('cards[0].wrong'),true);assert.equal(run('cards[1].hits.size'),0);
  run('now=2*240000/bpm;render(now);for(const n of cards[1].targets)judgeMidi(n)');
  assert.equal(run('cards[1].hits.size'),0);
  run('for(const n of cards[0].targets)judgeMidi(n);const retryAt=now');
  assert.equal(run('practiceCountIn?.beats'),0);
  assert.equal(run('elements[0].dataset.feedback'),'wrong');
  run('judgeMidi(1);now+=90;render(now)');
  assert.ok(Math.abs(run('Number(elements[0].style.opacity)')-.5)<1e-8);
  assert.equal(run('elapsed'),3);
  run('now=retryAt+3.875*60000/bpm-1;render(now);for(const n of cards[1].targets)judgeMidi(n)');
  assert.equal(run('cards[1].hits.size'),0);
  run('now+=1;render(now);for(const n of cards[1].targets)judgeMidi(n)');
  assert.equal(run('isCorrect(cards[1])'),true);
  assert.equal(run('elements[0].hidden'),true);
  run('now=retryAt+4*60000/bpm;render(now)');
  assert.equal(run('cards[0].practicePassed'),true);
  assert.equal(run('elapsed'),3);
  assert.equal(run('strikeFlashAt'),run('sessionSeconds'));
  run('now+=100;render(now)');assert.ok(run('elapsed')>3);
  run('now=retryAt+8*60000/bpm;render(now)');
  assert.equal(run('cards[1].practicePassed'),true);
 }
});

test('both modes accept late corrections until contact and transfer input exactly once',()=>{
 for(const bpm of [90,137,180])for(const mode of ['practice','challenge']){
  const {run}=session();run(`startMode('${mode}');bpm=${bpm};const offset=mode==='practice'?1:0;now=(2-offset-1/32)*240000/bpm-1;render(now);cards[0].targets=[60,64,67]`);
  run('judgeMidi(60)');assert.equal(run('cards[0].hits.size'),0);
  run('now+=1;for(const n of cards[0].targets)judgeMidi(n)');assert.equal(run('cards[0].hits.size'),3);
  run('now=(2-offset)*240000/bpm;render(now)');assert.equal(run('elapsed'),2);
  run('now=(3-offset-1/32)*240000/bpm;judgeMidi(1);now=(3-offset)*240000/bpm-1;for(const n of cards[0].targets)judgeMidi(n)');
  assert.equal(run('run.total'),0);assert.equal(run('cards[1].hits.size'),0);
  run('now+=1;render(now);cards[1].targets=[62,65,69];for(const n of cards[1].targets)judgeMidi(n)');
  assert.equal(run('run.correct'),1);assert.equal(run('run.lateCorrect'),1);
  assert.equal(run('cards[0].wrong'),false);assert.equal(run('cards[1].hits.size'),3);
  run('now=(3.5-offset)*240000/bpm;render(now)');assert.ok(Math.abs(run('elapsed')-3.5)<1e-8);
 }
});
test('extra held keys invalidate the entire attack in both scored modes, including history and retries',async()=>{
 for(const mode of ['practice','challenge']){
  const {run,send}=midiSession();await run('connectMidi()');
  run("practiceSettings.bpm=120;startMode('"+mode+"');now="+(mode==='practice'?2100:4100)+";render(now);cards[0].targets=[60,64,67]");
  const down=n=>send([144,n,90]),up=n=>send([128,n,0]);
  const wrong=()=>{[61,60,64,67].forEach(down);up(61);down(67);[60,64,67].forEach(up);down(67);up(67);};
  wrong();
  assert.ok(run('!isCorrect(cards[0])&&cards[0].hits.size===1'));
  run('now+=2000;render(now)');
  assert.ok(run('run.total===1&&run.correct===0&&countsFor(cards[0].id)[0]===1'));
  if(mode==='practice'){
   wrong();assert.equal(run('frozenIndex()'),0);
   [60,64,67].forEach(down);
   assert.ok(run('practiceCountIn.targetIndex===1&&run.total===1&&run.correct===0'));
  }
 }
});

test('a frozen retry accepts only fresh strikes, survives long rests and keeps its four beats',async()=>{
 const {run,nodes,send}=midiSession();await run('connectMidi()');
 run("startMode('practice');now=35000;render(now);const queue=cards.slice();const stopped=sessionSeconds");
 send([144,1,100]);send([128,1,0]);
 run('now+=90000;render(now)');assert.ok(run('running&&sessionSeconds===stopped&&frozenIndex()===0'));
 run('for(const n of cards[0].targets)judgeMidi(n)');
 assert.ok(run('cards.every((c,i)=>c===queue[i])'));
 for(let beat=0;beat<4;beat++){
  if(beat)run('now+=60000/bpm;render(now)');
  assert.equal(nodes.get('practice-count-in').textContent,['3','2','1','GO!'][beat]);
  assert.equal(run('elapsed'),3);
  run('for(const n of cards[1].targets)judgeMidi(n)');assert.equal(run('cards[1].hits.size'),0);
 }
 run('now+=60000/bpm;render(now);for(const n of cards[1].targets)judgeMidi(n);now+=240000/bpm;render(now)');
 assert.equal(run('cards[1].practicePassed'),true);
 assert.equal(run('elapsed'),4);
});

test('learning replaces free play, works without MIDI and keeps answers after release and errors',async()=>{
 const {run,nodes,send}=midiSession();await run('connectMidi()');
 run("selectNode('quality-5');startLearning()");
 assert.equal(run('learningActive'),true);assert.equal(run('running'),false);
 assert.equal(nodes.get('instrument').dataset.midiFeedback,'true');
 for(const n of [51,55,58,60]){send([0x90,n,100]);send([0x80,n,0]);}
 assert.equal(run('learningState.pc'),0);assert.equal(run('learningState.inv'),1);
 assert.deepEqual(Array.from(run('[...answerDots].filter(([,d])=>!d.hidden).map(([n])=>n)')),[51,55,58,60]);
 assert.equal(run('answerDots.get(60).dataset.root'),'true');
 send([0x90,61,100]);assert.equal(run('midiKeys.get(61).dataset.midiPressed'),'true');
 assert.equal(run('learningState.inv'),1);
 run('now=3600000;render(now)');assert.equal(run('learningState.inv'),1);
 nodes.get('learning-back').handlers.click();assert.equal(run('learningActive'),false);
 assert.equal(nodes.get('overlay').hidden,false);assert.equal(run('Object.keys(results).length'),0);
 const offline=session({},false);offline.run("selectNode('quality-0')");
 assert.equal(offline.nodes.get('practice-action').hidden,false);offline.run('startLearning()');
 assert.equal(offline.run('learningActive'),true);assert.equal(offline.nodes.get('midi-warning').open,false);
});
test('manual choice resets name recognition without a MIDI connection',()=>{
 const {run,nodes}=session({},false);
 run("selectNode('quality-0');startLearning();judgeMidi(60);judgeMidi(64)");
 nodes.get('learning-chords').children.find(b=>b.dataset.pc==='2').handlers.click();
 run('judgeMidi(67)');assert.equal(run('learningState.pc'),2);
 assert.equal(run('recognizer.candidates[0].hits.size'),1);
});
test('every single-note stage shares full-window practice and bottom retry behavior',()=>{
 for(const id of ['notes-two','notes-three','notes-black','learn-notes','notes-all']){
  const {run,nodes}=session();run(`selectNode('${id}');startMode('practice');now=8000;render(now)`);
  assert.equal(run('elapsed'),2.25);assert.equal(run('cards.every(c=>c.targets.length===1)'),true);
  run('judgeMidi(cards[0].root)');assert.equal(run('cards[0].practicePassed'),false);
  run('judgeMidi(cards[1].root);now+=300000/bpm;render(now);openAnswer()');assert.ok(run('elapsed')>2.25);
  assert.equal(nodes.get('instrument').dataset.paused,'true');assert.equal(run('run.total'),2);
 }
});

test('sustain follows each device and channel, clears on reset/disconnect, and does not judge released keys',async()=>{
 const {run,send,input,access}=midiSession();await run('connectMidi()');run("startMode('practice')");
 send([0xb0,64,127]);send([0x90,60,100]);send([0x80,60,0]);
 assert.equal(run('midiKeys.get(60).dataset.midiSustained'),'true');assert.equal(run("midiHeld.get('keyboard-a').get(0).size"),0);
 send([0x91,60,100]);send([0xb0,64,0]);assert.equal(run('midiKeys.get(60).dataset.midiPressed'),'true');
 send([0x81,60,0]);assert.equal(run('midiKeys.get(60).dataset.midiPressed'),'false');
 send([0xb0,64,127]);send([0x90,62,100]);send([0x80,62,0]);send([0xb0,121,0]);
 assert.equal(run('midiKeys.get(62).dataset.midiSustained'),'false');
 send([0xb0,64,127]);send([0x90,64,100]);send([0x80,64,0]);input.state='disconnected';access.onstatechange();
 assert.equal(run('midiKeys.get(64).dataset.midiSustained'),'false');
});
test('settings separate BPM and metronome from MIDI without a timing recorder',()=>{
 const html=readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
 const settings=html.split('<dialog id="settings-dialog"')[1].split('</dialog>')[0];
 assert.deepEqual([...settings.matchAll(/<button id="([^"]+)"/g)].map(m=>m[1]),['scope-action','bpm-decrease','bpm-increase','metronome','settings-close','practice-start']);
 const app=readFileSync(new URL('../dist/app.js',import.meta.url),'utf8');
 assert.doesNotMatch(app,/recordTimingAttack|createTimingRun|timing-export/);
});



test('practice tempo buttons step by ten, clamp at both ends and preserve the choice',()=>{
 const {run,nodes}=session();run("openSettings()");
 const click=id=>nodes.get(id).handlers.click({stopPropagation(){}});
 for(let i=0;i<8;i++)click('bpm-decrease');
 assert.equal(run('practiceSettings.bpm'),40);assert.equal(nodes.get('bpm-decrease').disabled,true);
 assert.equal(nodes.get('bpm').textContent,'40');
 run("$('settings-dialog').close();startMode('practice');now=12000;render(now);openAnswer();openSettings()");
 assert.equal(run('bpm'),40);
 for(let value=50;value<=180;value+=10){click('bpm-increase');assert.equal(run('bpm'),value);}
 assert.equal(nodes.get('bpm-increase').disabled,true);click('bpm-increase');assert.equal(run('bpm'),180);
 click('bpm-decrease');assert.equal(run('bpm'),170);
 run("$('settings-dialog').close();play();const phase=elapsed;now+=240000/bpm+1000;render(now)");
 assert.ok(Math.abs(run('elapsed-phase')-170/240)<1e-8);
 run("complete();$('result-dialog').close();startMode('challenge')");assert.equal(run('bpm'),120);
 run("complete();$('result-dialog').close();startMode('practice')");assert.equal(run('bpm'),170);
});
test('answer settings change the replay tempo, preserving the single original result',()=>{
 const {run,nodes}=session();run("startMode('practice');now=6000;render(now);openAnswer();const start=cards[0].startAt,stopped=sessionSeconds");
 for(let i=0;i<9;i++)nodes.get('bpm-increase').handlers.click({stopPropagation(){}});
 run('play();now+=240000/bpm;render(now);for(const n of cards[0].targets)judgeMidi(n);now+=240000/bpm;render(now)');
 assert.ok(run('cards[0].startAt>start'));
 assert.ok(Math.abs(run('cards[0].endAt-(stopped+2*240/180)'))<1e-8);
 assert.equal(run('cards[0].endAt'),run('cards[1].startAt'));
 assert.ok(run('run.total===1&&run.correct===0&&cards[0].practicePassed'));
});

test('practice can play 100 consecutive early answers without freezing and records closed windows',()=>{
 for(const bpm of [90,180]){
  const {run}=session();run(`startMode('practice');bpm=${bpm};
   for(let i=0;i<100;i++){
    now=(i+1)*240000/bpm;render(now);
    for(const note of cards[i].targets)judgeMidi(note);
    now=(i+1.1)*240000/bpm;render(now);
    if(Math.abs(elapsed-(i+2.1))>1e-8)throw Error('Unexpected freeze at '+i);
   }`);
  assert.equal(run('run.total'),99);assert.equal(run('running'),true);
 }
});
function audioFixture(){
 const events=[],contexts=[],windowHandlers={};
 const makeAudio=()=>({currentTime:0,state:'running',resume(){return Promise.resolve();},close(){this.state='closed';return Promise.resolve();},destination:{},createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}};},createOscillator(){const oscillator={frequency:{setValueAtTime(value){oscillator.pitch=value;}},connect(){},disconnect(){},stop(){},start(at){events.push({at,oscillator:this});}};return oscillator;}});
 const audio=makeAudio();
 const app=session({AudioContext:function(){const context=contexts.length?makeAudio():audio;contexts.push(context);return context;},addEventListener(type,fn){windowHandlers[type]=fn;}});
 return {...app,events,audio,contexts,windowHandlers};
}
test('paused practice rebuilds audio after a day in the background without advancing training',()=>{
 for(const event of ['visibilitychange','pagehide']){
  const {run,audio,contexts,events,documentHandlers,windowHandlers}=audioFixture();
  run("startMode('practice');now=8000;render(now);openAnswer()");
  const seconds=run('sessionSeconds');
  run('document.hidden=true');
  (documentHandlers[event]??windowHandlers[event])();
  assert.equal(audio.state,'closed');assert.equal(run('audioContext'),null);
  run('now+=86400000;document.hidden=false');
  documentHandlers.visibilitychange();
  assert.equal(contexts.length,1);assert.equal(run('running'),false);
  run('play()');
  assert.equal(contexts.length,2);assert.equal(run('elapsed'),2);assert.equal(run('sessionSeconds'),seconds);
  run('scheduleMetronome()');
  assert.ok(events.length>0);assert.equal(run('metronomeOn'),true);
 }
});
test('resume replaces interrupted, suspended and closed contexts but reuses healthy audio',()=>{
 for(const state of ['interrupted','suspended','closed','running']){
  const {run,audio,contexts,events}=audioFixture();
  run('play();pause()');audio.state=state;
  // Simulate an old context whose resume would never settle.
  audio.resume=()=>new Promise(()=>{});
  run('play();scheduleMetronome()');
  assert.equal(contexts.length,state==='running'?1:2);assert.ok(events.length>0);
 }
});
test('failed resume preserves preference and late failures cannot discard replacement audio',async()=>{
 const {run,audio,contexts,documentHandlers}=audioFixture();
 let reject;audio.resume=()=>new Promise((_,fail)=>{reject=fail;});
 run('play();document.hidden=true');documentHandlers.visibilitychange();
 run('document.hidden=false;play()');
 reject(new Error('Old context interrupted'));await new Promise(setImmediate);
 assert.equal(run('audioContext'),contexts[1]);assert.equal(run('metronomeOn'),true);
 contexts[1].resume=()=>Promise.reject(new Error('Interrupted'));
 run('pause();play()');await new Promise(setImmediate);
 assert.equal(run('audioContext'),null);assert.equal(run('metronomeOn'),true);
 run('pause();play();scheduleMetronome()');assert.equal(contexts.length,3);
});
test('background recovery preserves a muted metronome and does not create audio on return',()=>{
 const {run,contexts,documentHandlers}=audioFixture();
 run("practiceSettings.metronomeOn=false;startMode('practice');document.hidden=true");
 documentHandlers.visibilitychange();run('document.hidden=false;play()');
 assert.equal(run('metronomeOn'),false);assert.equal(contexts.length,0);
});
test('practice defaults to audible count-in with one accent on release and respects mute',()=>{
 for(const muted of [false,true]){
  const {run,nodes,events,audio}=audioFixture();
  run("startMode('practice')");assert.equal(run('metronomeOn'),true);
  if(muted)nodes.get('metronome').handlers.click({stopPropagation(){}});
  audio.currentTime=8;run('now=8000;render(now)');
  const before=events.length;
  run('cards[0].targets=[60];cards[1].targets=[62];judgeMidi(60)');
  for(let beat=1;beat<=4;beat++){
   audio.currentTime=8+beat*60/90;
   run(`now=8000+${beat}*60000/bpm;render(now)`);
  }
  const count=events.slice(before);
  assert.deepEqual(count.map(e=>e.oscillator.pitch),muted?[]:[1400,1000,1000,1000,1400]);
  if(!muted)for(let i=0;i<count.length;i++)assert.ok(Math.abs(count[i].at-(8+i*60/90))<1e-8);
  assert.equal(run('cards[0].practicePassed'),true);
  assert.equal(run('elapsed'),3);
  run('render(now)');assert.equal(events.length,before+count.length);
 }
});
test('unresolved practice stops before the next downbeat and line flash, then keeps the full count-in',()=>{
 for(const tempo of [40,90,137,180]){
  const {run,events,audio,nodes}=audioFixture();
  run(`startMode('practice');bpm=${tempo};now=1*240000/bpm;render(now);cards[0].targets=[60];judgeMidi(61)`);
  assert.ok(Math.abs(run('strikeFlashAt-sessionSeconds'))<1e-9);
  run('now=1.75*240000/bpm;render(now)');
  assert.ok(events.some(e=>e.oscillator.scheduledBeat===11));
  // Include lookahead just before contact: suppressing only the frozen frame
  // would be too late, because the downbeat could already be queued.
  run('now=2*240000/bpm-50;render(now);now=2*240000/bpm;render(now)');
  assert.equal(run('elapsed'),3);
  assert.equal(nodes.get('strike').style['--strike-flash'],'0');
  assert.equal(events.some(e=>e.oscillator.scheduledBeat>=12),false);
  const before=events.length;
  run('now+=20000;render(now)');
  assert.equal(events.length,before);assert.equal(run('elapsed'),3);
  assert.equal(nodes.get('strike').style['--strike-flash'],'0');
  run('judgeMidi(60);const recoveryAt=now');
  for(let beat=1;beat<=4;beat++){
   audio.currentTime+=60/tempo;
   run(`now=recoveryAt+${beat}*60000/bpm;render(now)`);
  }
  assert.deepEqual(events.slice(before).map(e=>e.oscillator.pitch),[1400,1000,1000,1000,1400]);
  assert.equal(run('cards[0].practicePassed'),true);
  assert.ok(Math.abs(Number(nodes.get('strike').style['--strike-flash'])-1)<1e-9);
 }
});
test('passed practice answers and challenge still signal the next bar at contact',()=>{
 for(const mode of ['practice','challenge']){
  const {run,events,nodes}=audioFixture();
  run(`startMode('${mode}');const first=mode==='practice'?1:2;now=first*240000/bpm;render(now);cards[0].targets=[60];judgeMidi(60);now=(first+1)*240000/bpm;render(now)`);
  assert.ok(events.some(e=>e.oscillator.scheduledBeat===12));
  assert.equal(nodes.get('strike').style['--strike-flash'],'1');
 }
});
test('system interruptions preserve progress through a retry, with no duplicate beat or answer',()=>{
 const {run,events}=audioFixture();
 run("startMode('practice');now=8000;render(now);for(const n of cards[0].targets)judgeMidi(n)");
 run('now+=60000/bpm;pause();const beats=practiceCountIn.beats;now+=60000;render(now)');
 assert.ok(Math.abs(run('beats')-1)<1e-8);
 assert.ok(run('!answerView&&practiceCountIn.beats===beats'));
 run('play();render(now)');const count=events.length;
 run('render(now)');assert.equal(events.length,count);
 run('now+=300000/bpm/2;render(now)');assert.ok(Math.abs(run('practiceCountIn.beats')-3.5)<1e-8);
 run('now+=30000/bpm;render(now)');assert.equal(run('practiceCountIn'),null);
 run('reset()');assert.equal(run('audioBarOffset'),0);assert.equal(run('practiceCountIn'),null);
});

test('identical A and B require separate attacks across the count-in',()=>{
 const {run}=session();run("startMode('practice');now=8000;render(now);cards[0].targets=[60];cards[1].targets=[60];judgeMidi(60)");
 assert.equal(run('practiceCountIn?.beats'),0);
 assert.equal(run('isCorrect(cards[1])'),false);
 run('now+=3.875*60000/bpm;judgeMidi(60)');assert.equal(run('isCorrect(cards[1])'),true);
});
test('a correct answer followed by a wrong note before close freezes, while partial answers never pass',()=>{
 for(const attempt of ['correct-then-wrong','partial','silent']){
  const {run}=session();run("startMode('practice');now=3300;render(now)");
  if(attempt==='correct-then-wrong')run('for(const n of cards[0].targets)judgeMidi(n);judgeMidi(1)');
  if(attempt==='partial')run('judgeMidi(cards[0].targets[0])');
  run('now=16000;render(now)');assert.equal(run('elapsed'),3);
  assert.equal(run('elements[0].dataset.feedback'),'wrong');
 }
});


test('both modes stop exactly at deadline even inside practice count-in',()=>{
 for(const mode of ['challenge','practice']){
  const {run,nodes}=session();run(`startMode('${mode}');sessionSeconds=${mode==='challenge'?599:1799}`);
  if(mode==='practice')run('startPracticeCountIn()');
  run('now=999;render(now)');assert.equal(run('running'),true);
  run('now=1100;render(now)');assert.equal(run('finished'),true);assert.equal(nodes.get('training-time').textContent,'00:00');
 }
});

test('a skip counts in the summary only, even after a frozen retry',()=>{
 const {run}=session();run("startMode('practice');now=8000;render(now);for(const n of cards[0].targets)judgeMidi(n);now=11000;complete()");
 assert.equal(run('run.total'),1);assert.equal(run('run.correct'),0);assert.equal(run('historyStats(countsFor(cards[0].id)).total'),0);
});

test('silent and partial chords turn yellow at beat one, notes wait, and both turn red at their bottom',()=>{
 for(const mode of ['challenge','practice'])for(const kind of ['note','silent-chord','partial-chord'])for(const tempo of [40,90,120]){
  const {run}=session();
  if(kind==='note')run("selectNode('notes-all')");
  run(`startMode('${mode}');bpm=${tempo};const first=mode==='practice'?1:2;now=first*240000/bpm;render(now)`);
  if(kind==='partial-chord')run('judgeMidi(cards[0].targets[0])');
  if(kind==='note')run('judgeMidi(1)');
  run('now=(first+.25)*240000/bpm-1;render(now)');
  assert.equal(run('elements[0].dataset.feedback'),'waiting');
  run('now+=1;render(now)');
  assert.equal(run('elements[0].dataset.feedback'),kind==='note'?'wrong':'incomplete');
  if(kind==='note')assert.equal(run('cards[0].firstBeatCorrect'),undefined);
  run('now=(first+labelBars)*240000/bpm;render(now)');
  assert.equal(run('elements[0].style.transform'),'translateY(264px)');
  assert.equal(run('elements[0].dataset.feedback'),'wrong');
  run('now+=200;render(now)');assert.equal(run('elements[0].hidden'),mode==='challenge');
  if(mode==='practice'){
   assert.equal(run('elapsed'),run('topOf(1)'));
   run('for(const note of cards[0].targets)judgeMidi(note)');
   assert.equal(run('practiceCountIn?.beats'),0);
  }
 }
});


test('both checkpoints determine challenge credit and practice passage',()=>{
 for(const mode of ['challenge','practice'])for(const early of [false,true])for(const final of [false,true]){
  const {run}=session();
  run(`startMode('${mode}');bpm=120;const shift=mode==='practice'?2000:0;now=3937.5-shift;render(now);cards[0].targets=[60,64];judgeMidi(60)`);
  if(early)run('now=4499-shift;judgeMidi(64)');
  run('now=4500-shift;render(now)');
  assert.equal(run('elements[0].dataset.feedback'),early?'correct':'incomplete');
  run('judgeMidi(64)');
  assert.equal(run('elements[0].dataset.feedback'),'correct');
  run('judgeMidi(61);judgeMidi(60)');
  assert.equal(run('elements[0].dataset.feedback'),'wrong');
  if(final)run('now=5999-shift;judgeMidi(64)');
  run('now=6000-shift;render(now)');
  assert.equal(run('isCorrect(cards[0])'),final);
  if(mode==='challenge'){
   assert.equal(run('run.total'),1);
   assert.equal(run('run.correct'),Number(final));assert.equal(run('run.lateCorrect'),Number(final));
  }else assert.equal(run('cards[0].practicePassed'),final);
 }
});

test('successive recoveries survive delayed frames and give B a fresh full window',()=>{
 const {run}=session();run("startMode('practice');now=20000;render(now)");
 for(let i=0;i<3;i++){
  assert.equal(run('elapsed'),i+3);
  run(`for(const n of cards[${i}].targets)judgeMidi(n);constOrigin=now`);
  run('now+=240000/bpm+100;render(now)');
  assert.ok(run('elapsed')>i+3);
  assert.equal(run('audioBarOffset'),i+1);
  run('now=constOrigin+2*240000/bpm;render(now)');
  assert.equal(run('elapsed'),i+4);
  assert.ok(Math.abs(run(`cards[${i+1}].endAt-cards[${i+1}].startAt`)-(1+1/32)*240/90)<1e-8);
 }
});


test('visual count-in shows 3 2 1 GO on four beats even when muted',()=>{
 for(const tempo of [40,90,180])for(const muted of [true,false]){
  const {run,nodes}=audioFixture();
  run(`practiceSettings.bpm=${tempo};startMode('practice');metronomeOn=${!muted};now=3*240000/bpm;render(now)`);
  assert.equal(nodes.get('practice-count-in').hidden,true);
  run('for(const n of cards[0].targets)judgeMidi(n);const retryAt=now');
  for(let beat=0;beat<4;beat++){
   run(`now=retryAt+${beat}*60000/bpm;render(now)`);
   assert.equal(nodes.get('practice-count-in').hidden,false);
   assert.equal(nodes.get('practice-count-in').textContent,['3','2','1','GO!'][beat]);
   assert.equal(run('elapsed'),3);
  }
  run('now=retryAt+4*60000/bpm;render(now)');
  assert.equal(nodes.get('practice-count-in').hidden,true);
  assert.equal(run('cards[0].practicePassed'),true);
 }
});
test('visual count-in hides on interruption and exit, resumes in place and clears on reset',()=>{
 const {run,nodes}=session();
 run("startMode('practice');now=8000;render(now);for(const n of cards[0].targets)judgeMidi(n);now+=60000/bpm;pause()");
 assert.equal(nodes.get('practice-count-in').hidden,true);
 run('now+=60000;play()');assert.equal(nodes.get('practice-count-in').textContent,'2');
 assert.equal(nodes.get('practice-count-in').hidden,false);
 run('complete()');assert.equal(nodes.get('practice-count-in').hidden,true);
 run("startMode('practice')");assert.equal(nodes.get('practice-count-in').hidden,false);
 run('reset()');assert.equal(nodes.get('practice-count-in').hidden,true);
});


test('opening cues occupy the last four approach beats and the first input window opens only a thirty-second note before contact',()=>{
 for(const mode of ['practice','challenge'])for(const stage of (mode==='practice'?['notes-two','notes-all','triads-root']:['notes-all','level-2']))for(const tempo of mode==='practice'?[40,90,180]:[120]){
  const {run,nodes}=session();
  run(`selectNode('${stage}')`);
  run(`practiceSettings.bpm=${tempo};startMode('${mode}');judgeMidi(cards[0].targets[0]);judgeMidi(1)`);
  assert.equal(run('cards[0].startAt'),undefined);
  assert.equal(run('cards[0].hits.size'),0);assert.equal(run('cards[0].wrong'),false);
  const lead=mode==='practice'?0:4;
  assert.equal(nodes.get('practice-count-in').hidden,mode==='challenge');
  if(lead)run('metronomeOn=false;now=240000/bpm-1;render(now)');
  for(let beat=0;beat<4;beat++){
   run(`now=(${lead}+${beat})*60000/bpm;render(now);judgeMidi(cards[0].targets[0]);judgeMidi(1)`);
   assert.equal(nodes.get('practice-count-in').hidden,false);
   assert.equal(nodes.get('practice-count-in').textContent,['3','2','1','GO!'][beat]);
   assert.equal(run('cards[0].hits.size'),0);assert.equal(run('cards[0].wrong'),false);
  }
  run(`now=(${lead}+4-1/8)*60000/bpm-1;judgeMidi(cards[0].targets[0])`);
  assert.equal(run('cards[0].hits.size'),0);
  run('now+=1;judgeMidi(cards[0].targets[0])');
  assert.equal(run('cards[0].hits.size'),1);
  assert.equal(nodes.get('practice-count-in').textContent,'GO!');
  run(`now=(${lead}+4)*60000/bpm;render(now)`);assert.equal(nodes.get('practice-count-in').hidden,true);
 }
});
test('a system interruption in the opening cannot show answers, change tempo or create a score',()=>{
 const {run,nodes}=session();run("startMode('practice');now=60000/bpm;pause();openSettings()");
 assert.equal(nodes.get('practice-count-in').hidden,true);
 assert.equal(nodes.get('settings-dialog').open,false);
 assert.ok(run('!answerView&&run.total===0'));
 run('now+=60000;play()');assert.equal(nodes.get('practice-count-in').textContent,'2');
 run('now+=60000/bpm;render(now)');assert.equal(nodes.get('practice-count-in').textContent,'1');
});

test('learning ignores transport shortcuts and clears input on visibility loss',()=>{
 const {run,nodes,documentHandlers}=session({},false);
 run("selectNode('quality-0');startLearning();judgeMidi(60)");
 documentHandlers.keydown({code:'Space'});
 assert.equal(run('running'),false);assert.equal(nodes.get('midi-warning').open,false);
 run('document.hidden=true');documentHandlers.visibilitychange();
 assert.equal(run('recognizer.candidates[0].hits.size'),0);assert.equal(run('learningActive'),true);
});

test('learning selects both enharmonic labels and marks their tones across the keyboard',()=>{
 const {run,nodes}=session({},false);run("selectNode('quality-5');startLearning()");
 const buttons=nodes.get('learning-chords').children;
 buttons.find(b=>b.dataset.pc==='1'&&b.dataset.spelling==='0').handlers.click();
 assert.equal(buttons.filter(b=>b.attributes['aria-pressed']==='true').length,2);
 assert.ok(buttons.filter(b=>b.attributes['aria-pressed']==='true').every(b=>b.dataset.pc==='1'));
 assert.equal(run('answerDots.get(84).hidden'),true);
 assert.ok(run('[49,61,73,85].every(n=>!answerDots.get(n).hidden&&answerDots.get(n).dataset.root==="true")'));
 run('judgeMidi(49);judgeMidi(53);judgeMidi(56);judgeMidi(58)');
 assert.equal(run('learningState.pc'),10);
 assert.equal(buttons.filter(b=>b.attributes['aria-pressed']==='true').length,2);
 assert.ok(buttons.filter(b=>b.attributes['aria-pressed']==='true').every(b=>b.dataset.pc==='10'));
});

test('answer view retains exact answer dots, explores the MIDI pool and resumes the same question',async()=>{
 const {run,nodes,send,documentHandlers}=midiSession();await run('connectMidi()');
 run("selectNode('quality-0');startMode('practice');now=6000;render(now);const original=cards[0]");
 tapScene({nodes,documentHandlers});assert.equal(nodes.get('learning').hidden,true);
 const dots=()=>run('[...answerDots].filter(([,d])=>!d.hidden).map(([n])=>n).join()');
 assert.equal(dots(),run('original.targets.join()'));
 for(const n of [61,65,68])send([144,n,100]);
 const cue=nodes.get('practice-count-in');
 assert.deepEqual(new Set(cue.textContent.split('\n')),new Set(['D♭','C♯']));
 send([144,73,100]);send([176,64,127]);
 for(const n of [61,65,68])send([128,n,0]);
 assert.equal(cue.hidden,false);
 send([144,73,0]);assert.equal(cue.hidden,true);
 for(const n of [61,65,68])send([144,n,100]);
 assert.equal(cue.hidden,false);
 send([144,62,100]);assert.equal(cue.hidden,true);
 for(const n of [61,65,68,62])send([128,n,0]);
 assert.equal(dots(),run('original.targets.join()'));
 nodes.get('paused-settings').handlers.click();assert.equal(nodes.get('settings-dialog').open,true);
 assert.equal(nodes.get('practice-start').hidden,true);
 run("now+=60000;render(now);$('settings-dialog').close()");
 assert.ok(Math.abs(run('sessionSeconds')-480/90)<1e-8);tapScene({nodes,documentHandlers},260,0,true);
 assert.equal(run('running&&cards[0]===original&&practiceCountIn.targetIndex===0'),true);
 assert.equal(dots(),'');
});

test('single-note practice pause shows and recognizes individual pitch classes',()=>{
 const {run,nodes}=session();
 run("selectNode('notes-two');startMode('practice');now=6000;render(now);openAnswer();judgeMidi(61)");
 assert.ok(nodes.get('practice-count-in').textContent.includes('D♭'));
 assert.deepEqual(Array.from(run('[...answerDots].filter(([,dot])=>!dot.hidden).map(([n])=>n)')),Array.from(run('cards[0].targets')));
});

test('home space cannot launch a session after leaving chord learning or practice',()=>{
 for(const connected of [false,true]){
  const {run,nodes,documentHandlers}=session({},connected);
  const click=id=>nodes.get(id).handlers.click({stopPropagation(){}});
  const space=()=>documentHandlers.keydown({code:'Space',preventDefault(){}});
  const checkHome=()=>{
   space();
   assert.equal(nodes.get('overlay').hidden,false);
   assert.equal(nodes.get('midi-warning').open,false);
   assert.equal(run('running'),false);
  };
  run("selectNode('quality-0');document.activeElement={tagName:'BODY'}");
  checkHome();
  click('learn-action');
  space();
  assert.equal(run('learningActive'),true);
  click('learning-back');
  checkHome();
  if(connected){
   run("selectNode('quality-0')");
   click('practice-action');click('practice-start');space();
   assert.ok(run('running&&!answerView'));
   run('now+=6000;render(now)');space();assert.ok(run('answerView'));
   space();assert.equal(run('running'),true);
   click('session-exit');click('summary-home');checkHome();
   run("selectNode('level-2')");click('learn-action');click('session-exit');checkHome();
   click('challenge-action');space();space();assert.ok(run("running&&mode==='challenge'"));
  }
 }
});

test('single notes use the final checkpoint, with skips included only in the session in both modes',()=>{
 for(const mode of ['practice','challenge']){
  const data=new Map();const localStorage={getItem:key=>data.get(key),setItem:(key,v)=>data.set(key,v)};
  const {run}=session({localStorage});
  run(`selectNode('notes-all');startMode('${mode}');const sample=cards[0];
   for(const [first,last,attempted] of [[true,true,true],[true,false,true],[false,true,true],[false,false,true],[false,false,false]]){
    const card=prepareAttempt(sample);card.attempted=attempted;card.firstBeatCorrect=first;
    if(last)for(const n of card.targets)applyAttack(card,n);
    settleCard(card);settleCard(card);
   }`);
  assert.equal(run('run.correct/run.total'),.4);
  assert.deepEqual(Array.from(run('countsFor(sample.id)')),[2,0,0,2]);
  assert.equal(session({localStorage}).run(`historyStats(countsFor('${run('sample.id')}')).accuracy`),.5);
 }
});
test('upgrade and confirmed reset clear records once and preserve custom tips',()=>{
 const data=new Map([['voicing-stars','{"notes-two":3}'],['voicing-history-note:C','[4,0,0,0]'],['voicing-tips','["慢练"]'],['unrelated','keep']]);
 const localStorage={get length(){return data.size;},key:i=>[...data.keys()][i],getItem:key=>data.get(key),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const {run,nodes}=session({localStorage});
 assert.equal(data.has('voicing-stars'),false);assert.equal(data.has('voicing-history-note:C'),false);
 run("remember('note:C',1);save(recordKey('stars'),{'notes-two':3})");
 const reload=session({localStorage});
 assert.equal(reload.run("stages[stageIndex].id"),'notes-two');
 assert.equal(data.has(run("recordKey('stars')")),false);
 assert.equal(reload.run("historyStats(countsFor('note:C')).total"),1);
 nodes.get('reset-records').handlers.click();nodes.get('reset-cancel').handlers.click();
 assert.equal(run("historyStats(countsFor('note:C')).total"),1);
 nodes.get('reset-records').handlers.click();nodes.get('reset-confirm').handlers.click();
 assert.equal(run("historyStats(countsFor('note:C')).total"),0);
 assert.equal(session({localStorage}).run('stages[stageIndex].id'),'notes-two');
 assert.equal(data.get('voicing-tips'),'["慢练"]');assert.equal(data.get('unrelated'),'keep');
});
test('filtered lowest selection excludes unplayed items, respects ties and restricts the free session',()=>{
 const data=new Map();const localStorage={getItem:key=>data.get(key),setItem:(key,v)=>data.set(key,v)};
 const {run,nodes}=session({localStorage});
 run("catalogue.filter(i=>i.q===0).slice(0,15).forEach((i,n)=>save(recordKey('history-'+i.id),[n+1,0,0,0]));");
 nodes.get('free-action').handlers.click();
 nodes.get('free-quality').value='0';nodes.get('free-lowest').handlers.click();
 assert.equal(run('freeSelection.size'),12);
 assert.equal(run('freeSelection.has(catalogue[0].id)'),false);
 nodes.get('free-next').handlers.click();nodes.get('practice-start').handlers.click();
 assert.equal(run('scheduler.items.length'),12);
 assert.ok(run('scheduler.items.every(i=>freeSelection.has(i.id)&&i.q===0)'));
});

test('learning title changes the focus pool while MIDI stays on the selected quality',()=>{
 const {run,nodes}=session();
 run("selectNode('quality-0');startLearning();judgeMidi(60);judgeMidi(63);judgeMidi(67)");
 assert.equal(run('learningState.q'),0);
 assert.equal(run('learningState.kinds.length'),20);
 run('goQuality(1);now+=200;render(now)');
 assert.equal(run('selection.id'),'quality-1');
 assert.equal(run('learningActive'),true);
 run("startMode('practice')");
 assert.equal(run('scheduler.items.length'),51);
 assert.ok(run('scheduler.items.every(i=>i.q===1)'));
});
test('training scope lists every playable spelling with its actual inversions',()=>{
 const {run,nodes}=session();
 for(const stage of theory.stages.filter(s=>s.route!=='learn')){
  run(`selectNode('${stage.id}');openPracticeSettings()`);
  nodes.get('scope-action').handlers.click();
  if(stage.id.startsWith('sevenths-')){
   assert.equal(nodes.get('scope-title').textContent,stage.name+'范围说明');
   assert.equal(nodes.get('scope-rows').children.length,48);
  }
  const notes=stage.kind==='note',actual=[];
  for(const row of nodes.get('scope-rows').children){
   const [label,positions]=row.children;
   for(const name of label.textContent.split(' / ')){
    if(notes)actual.push(name);
    else for(const position of positions.textContent.split('、'))actual.push(name+position);
   }
  }
  const expected=theory.trainingItems(stage).map(i=>notes?i.label:i.label+['原位','第一转位','第二转位','第三转位'][i.inv]);
  assert.deepEqual(actual.sort(),expected.sort(),stage.name);
  nodes.get('scope-close').handlers.click();nodes.get('settings-dialog').close();
 }
});

test('practice admits only strict pre-deadline contacts and credits the final instant to A',()=>{
 for(const slack of [0,.001]){
  const {run}=session();
  run(`practiceSettings.bpm=120;startMode('practice');now=2000;render(now);sessionSeconds=PRACTICE_SECONDS-2-${slack}`);
  assert.equal(run('canReachLine(1)'),slack>0);
  run('for(const n of cards[0].targets)judgeMidi(n);now=3990;render(now);for(const n of cards[0].targets)judgeMidi(n);now=4010;render(now)');
  assert.equal(run('cards.length'),slack?2:1);
  assert.equal(run('finished'),!slack);
  assert.equal(run('run.total'),1);
 }
});
test('a frozen final question survives zero, idle waiting and replay, then ends without another count-in',()=>{
 const {run,nodes}=session();
 run("practiceSettings.bpm=120;startMode('practice');now=3000;render(now);sessionSeconds=PRACTICE_SECONDS-.5;now+=1000;render(now)");
 assert.equal(run('draining&&!finished&&cards.length===1'),true);
 assert.equal(nodes.get('training-time').textContent,'00:00');
 run('now+=30000;render(now)');assert.ok(run('running&&!answerView&&frozenIndex()===0'));run('openAnswer()');
 run('play();now+=2000;render(now);for(const n of cards[0].targets)judgeMidi(n);now+=2000;render(now)');
 assert.equal(run('finished'),true);assert.equal(run('run.total'),1);assert.equal(run('run.correct'),0);
 assert.equal(run('run.seconds'),1800);assert.equal(run('practiceCountIn'),null);
 assert.equal(nodes.get('practice-summary').hidden,true);
 run('now+=60000;render(now)');assert.equal(nodes.get('finish-score').textContent,'训练得分0，点击屏幕继续');
 assert.equal(nodes.get('practice-summary').hidden,true);
 nodes.get('practice-finish').handlers.click({stopPropagation(){}});
 run('now+=1000;render(now)');assert.equal(nodes.get('practice-summary').hidden,false);
 run('for(const n of cards[0].targets)judgeMidi(n)');
 assert.equal(run('summary.index'),0);assert.equal(run('reviewRecognizer'),null);
 assert.equal(nodes.get('summary-sequence').children.length,1);
 nodes.get('summary-retry').handlers.click({stopPropagation(){}});
 assert.equal(run('running&&sessionSeconds===0&&bpm===120'),true);
});
test('a bottom correction after zero completes immediately with the original grade',()=>{
 const {run}=session();
 run("practiceSettings.bpm=120;startMode('practice');now=3000;render(now);sessionSeconds=PRACTICE_SECONDS-.2;now+=1200;render(now)");
 assert.equal(run('draining&&!finished&&lastContact===0'),true);
 run('for(const n of cards[0].targets)judgeMidi(n)');
 assert.equal(run('finished&&practiceCountIn===null'),true);
 assert.equal(run('run.total'),1);assert.equal(run('run.correct'),0);
});

test('practice freezes on a later A, fades C onward and isolates A as the keyboard starts rising',()=>{
 for(const [id,duration] of [['notes-all',500],['level-2',2000]]){
  const app=session(),{run,nodes}=app;
  run(`selectNode('${id}');practiceSettings.bpm=practiceSettings.noteBpm=120;startMode('practice');
   now=2000;for(const key of cards[0].targets)judgeMidi(key);
   now+=2*${duration}-1;render(now);`);
  assert.ok(run("frozenIndex()===-1&&elements.every(el=>el.dataset.pauseFade==='false')"));
  run('now++;render(now);const [a,b]=cards.slice(1)');
  assert.ok(run("frozenIndex()===1&&elements.length>=4&&elements.every((el,i)=>el.dataset.pauseFade===String(i>2))"));
  assert.equal(nodes.get('instrument').dataset.keysUp,'false');
  tapScene(app,201);
  assert.ok(run('running&&!answerView&&frozenIndex()===1'));
  tapScene(app,202); // The top pixel of L1 belongs to R2.
  assert.equal(nodes.get('instrument').dataset.keysUp,'true');
  assert.ok(run("answerView.index===1&&elements.slice(1).every((el,i)=>el.dataset.pauseFade===String(i!==0))"));
  run('now+=250;render(now);play()');
  assert.ok(run("practiceCountIn.targetIndex===1&&practiceCountIn.beats===0&&elements.every(el=>el.dataset.pauseFade==='false')"));
  run(`now+=2000+${duration};render(now)`);
  assert.ok(run("cards[1]===a&&cards[2]===b&&frozenIndex()===1&&elements[3].dataset.pauseFade==='true'"));
  run('for(const key of a.targets)judgeMidi(key)');
  assert.ok(run("practiceCountIn.targetIndex===2&&elements[3].dataset.pauseFade==='false'&&run.total===2&&run.correct===1"));
 }
});

test('paused arpeggios clear when the last physical octave is released or disconnected',async()=>{
 const {run,nodes,send,input,access}=midiSession();await run('connectMidi()');
 run("selectNode('quality-0');startMode('practice');now=6000;render(now);openAnswer()");
 const cue=nodes.get('practice-count-in');
 for(const n of [60,64]){send([144,n,100]);send([128,n,0]);}
 send([144,67,100]);assert.equal(cue.textContent,'C');assert.equal(cue.hidden,false);
 send([145,79,100]);send([176,123,0]);assert.equal(cue.hidden,false);
 input.state='disconnected';access.onstatechange();assert.equal(cue.hidden,true);
});

test('learning keeps the most recent hit, distinguishes exact tags, and lets manual selection replace them',async()=>{
 const {run,nodes,send}=midiSession();await run('connectMidi()');
 run("selectNode('quality-0');startLearning()");
 const down=n=>send([144,n,100]),up=n=>send([128,n,0]);
 const dots=()=>Array.from(run('[...answerDots].filter(([,dot])=>!dot.hidden).map(([note])=>note)'));
 const tags=()=>Array.from(run('learningState.tags.map(tag=>[tag.root,tag.inv].join())'));
 assert.equal(run('learningState.active'),false);
 for(const n of [60,64,67])down(n);
 assert.deepEqual(tags(),['60,0']);assert.deepEqual(dots(),[60,64,67]);
 down(66);assert.deepEqual(tags(),['60,0']);up(66);
 down(76);assert.deepEqual(tags(),[]);assert.equal(run('learningState.pc'),0);
 assert.ok(dots().includes(48));
 up(76);run('now+=60;render(now)');assert.deepEqual(tags(),['60,0']);
 for(const n of [60,64,67])up(n);
 run('now+=60;render(now)');assert.deepEqual(tags(),['60,0']);
 nodes.get('learning-chords').children.find(b=>b.dataset.pc==='2').handlers.click();
 assert.equal(run('learningState.pc'),2);assert.deepEqual(tags(),[]);
 for(const n of [64,67,72]){down(n);up(n);}
 assert.deepEqual(tags(),['72,1']);assert.deepEqual(dots(),[64,67,72]);
});

test('only full on-node sessions advance progress, including a scoreless completion',()=>{
 const data=new Map(),localStorage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const {run}=session({localStorage});
 const finish=(seconds,total,points)=>run(`selectNode('notes-two');startMode('practice');sessionSeconds=${seconds};run.total=${total};run.correct=${points};complete();returnToProgress()`);
 finish(1799,10,6);assert.equal(run('stages[stageIndex].id'),'notes-two');
 for(const [points,grade] of [[0,'red'],[5.975,'red'],[6,'yellow'],[7.975,'yellow'],[8,'yellow'],[9,'green'],[10,'green']]){
  finish(1800,10,points);
  assert.equal(run("stageButtons.get('notes-two').dataset.grade"),grade);
  assert.equal(run('stages[stageIndex].id'),'notes-three');
 }
 finish(1800,0,0);
 const reload=session({localStorage});
 assert.equal(reload.run('stages[stageIndex].id'),'notes-three');
 assert.equal(reload.run("stageButtons.get('notes-two').dataset.grade"),'');
 run("selectNode('notes-three');startMode('practice');sessionSeconds=1799.9;now=200;render(now);pause();complete()");
 assert.ok(run("completed['notes-three']"));
});

test('position summaries snap down only after the drag and repeated weak runs return to the full bank',()=>{
 const {run,nodes}=session();run(`selectNode('learn-notes');startMode('practice');
  const original=sessionStage,bItem=scheduler.items.find(i=>i.name==='B');
  function grade(root,first,last){const card=prepareAttempt({...bItem,root});card.attempted=true;card.firstBeatCorrect=first;
   if(last)applyAttack(card,root);settleCard(card);}
  grade(47,true,true);grade(59,false,true);grade(59,false,false);grade(71,false,false);
  for(let i=0;i<5;i++)grade(83,i!==0,i!==0);
  sessionSeconds=900;complete();`);
 nodes.get('practice-finish').handlers.click({stopPropagation(){}});
 assert.deepEqual(Array.from(run('summary.rows.map(r=>r.item.root)')),[71,59,83]);
 assert.equal(nodes.get('finish-score').textContent,'训练得分33，点击屏幕继续');
 assert.equal(nodes.get('summary-sequence').children.length,3);
 assert.equal(run('answerDots.get(71).hidden'),false);
 const surface=nodes.get('summary-items');
 surface.handlers.pointerdown({pointerId:1,isPrimary:true,button:0,clientY:30});
 surface.handlers.pointermove({pointerId:1,clientY:48});
 assert.equal(run('summary.offset'),18);assert.equal(run('summary.index'),null);
 assert.ok(run('[...answerDots.values()].every(dot=>dot.hidden)'));
 run('now+=100'); // Hold before release to suppress momentum.
 surface.handlers.pointerup({type:'pointerup',pointerId:1,clientY:48});
 run('now+=60;render(now)');assert.ok(run('summary.offset>18&&summary.index===null'));
 run('now+=150;render(now)');assert.equal(run('summary.index'),1);assert.equal(run('answerDots.get(59).hidden'),false);
 const click=id=>nodes.get(id).handlers.click({stopPropagation(){}});
 click('summary-weak');
 assert.deepEqual(new Set(Array.from(run('Array.from({length:30},()=>scheduler.next().root)'))),new Set([59,71,83]));
 assert.equal(run('scheduler.items.length'),1);assert.equal(run('cards[0].recorded'),undefined);
 run('grade(71,false,false);complete()');click('practice-finish');click('summary-weak');
 assert.ok(run('Array.from({length:10},()=>scheduler.next()).every(i=>i.root===71)'));
 run('grade(71,true,true);complete()');click('practice-finish');
 assert.equal(nodes.get('summary-weak').disabled,true);
 click('summary-retry');assert.ok(run('sessionStage===original&&scheduler.items.length===17'));
});

test('only stationary taps operate the two zones, and no gesture can recall a previous label',()=>{
 for(const mode of ['study','practice']){
  const app=session(),{run}=app;
  run("selectNode('triads-uniform');practiceSettings.bpm=120;startMode('"+mode+"')");
  for(const y of [100,260]){
   tapScene(app,y);
   if(mode==='study'){
    assert.equal(run('answerView.index'),0);
    tapScene(app,y);
   }
   tapScene(app,y,-60);tapScene(app,y,60);
  }
  assert.ok(run("running&&!answerView&&(mode==='study'?!practiceCountIn:practiceCountIn.beats===0)"));
  run('now=2500;render(now);for(const key of cards[0].targets)judgeMidi(key)');
  tapScene(app);tapScene(app,150,-80);
  assert.ok(run('running&&!answerView&&run.total===0'));
  run("now=4500;render(now);if(mode==='study')for(const key of cards[1].targets)judgeMidi(key);now=6500;render(now);const stopped=elapsed");
  assert.ok(run('frozenIndex()>=0'));
  for(const y of [100,260])for(const move of [-80,-9,9,70])tapScene(app,y,move);
  assert.ok(run('running&&!answerView&&elapsed===stopped'));
  tapScene(app,120);
  if(mode==='practice')assert.ok(run('running&&!answerView'));
  else{assert.ok(run('answerView.index===1'));tapScene(app,260,0,true);}
  tapScene(app,260,-8);
  assert.ok(run('!running&&answerView.index===frozenIndex()'));
  tapScene(app,260,-70,true);tapScene(app,110,50);
  assert.ok(run('!running&&answerView.index===frozenIndex()'));
  tapScene(app,260,0,true);
  assert.ok(run("running&&!answerView&&(mode==='study'?elapsed===stopped:practiceCountIn.targetIndex===1)"));
 }
});

test('the final metronome beat rings without ever scheduling the following downbeat',()=>{
 for(const bpm of [40,90,120,180]){
  const {run,audio,events}=audioFixture();
  const bar=240000/bpm;
  run(`PRACTICE_SECONDS=${bar*1.85/1000};practiceSettings.bpm=${bpm};startMode('practice')`);
  for(let ms=0;ms<=bar*2+17;ms+=17){
   audio.currentTime=ms/1000;run(`now=${ms};render(now)`);
   if(ms>=bar&&ms<bar+17)run('for(const n of cards[0].targets)judgeMidi(n)');
  }
  assert.equal(run('finished'),true);
  assert.deepEqual(events.slice(-4).map(e=>e.oscillator.scheduledBeat),[8,9,10,11]);
 }
});

test('exit at a count-in, in motion, when frozen or in answer view only counts settled questions',()=>{
 for(const time of [0,3000,6000,7000]){
  const app=session(),{run,nodes}=app;
  run("startMode('practice');now="+time+";render(now)");
  if(time===7000)tapScene(app);
  assert.equal(nodes.get('session-exit').hidden,false);
  nodes.get('session-exit').handlers.click({stopPropagation(){}});
  assert.equal(run('run.total'),Number(time>=6000));assert.equal(run('run.correct'),0);
  assert.equal(nodes.get('session-exit').hidden,true);
  assert.equal(nodes.get('practice-finish').open,true);
 }
});

test('a system interruption cannot reveal an answer, consume time or award an assisted zero',async()=>{
 for(const mode of ['practice','study'])for(const reason of ['disconnect','background']){
  const {run,nodes,input,access,send,documentHandlers}=midiSession();await run('connectMidi()');
  run("selectNode('triads-uniform');startMode('"+mode+"');now=3000;render(now)");
  send([144,run('cards[0].targets[0]'),100]);
  if(reason==='disconnect'){input.state='disconnected';access.onstatechange();}
  else{run('document.hidden=true');documentHandlers.visibilitychange();}
  assert.equal(nodes.get('pause-screen').hidden,false);
  assert.ok(run('!running&&!answerView&&run.total===0&&cards[0].hits.size===0&&[...answerDots.values()].every(dot=>dot.hidden)'));
  run('const old=elapsed;now+=60000;document.hidden=false;render(now)');
  if(reason==='disconnect'){input.state='connected';access.onstatechange();}
  assert.ok(run("!running&&elapsed===old&&sessionSeconds===(mode==='study'?0:3)"));
  nodes.get('pause-resume').handlers.click({stopPropagation(){}});
  run('for(const key of cards[0].targets)judgeMidi(key);now+=240000/bpm;render(now)');
  assert.equal(run('run.total'),Number(mode==='practice'&&reason==='background'));
  assert.equal(run('run.correct'),run('run.total'));
 }
});

test('notes have their own training tempo across normal settings and weak retries, and Level-1 runs at 90',()=>{
 const {run,nodes}=session(),click=id=>nodes.get(id).handlers.click({stopPropagation(){}});
 run("practiceSettings.bpm=170;selectNode('notes-black')");click('practice-action');
 assert.equal(nodes.get('tempo-range').textContent,'30–120 · 每次 10');
 for(let i=0;i<10;i++)click('bpm-decrease');
 assert.equal(nodes.get('bpm').textContent,'30');assert.equal(nodes.get('bpm-decrease').disabled,true);
 for(let i=0;i<10;i++)click('bpm-increase');
 assert.equal(nodes.get('bpm').textContent,'120');assert.equal(nodes.get('bpm-increase').disabled,true);
 click('practice-start');
 assert.equal(run('bpm'),120);run('now=2500;render(now);complete()');
 click('practice-finish');click('summary-weak');assert.equal(run('bpm'),120);assert.equal(run('labelBars'),.25);
 run("complete();returnToProgress();selectNode('notes-all');startMode('challenge')");
 assert.equal(run('bpm'),90);assert.equal(run('labelBars'),.25);
 run("complete();returnToProgress();selectNode('level-2');startMode('practice')");
 assert.equal(run('bpm'),170);assert.equal(run('labelBars'),1);
});

test('full-length note runs settle every beat through the deadline at each mode’s tempo',()=>{
 for(const mode of ['challenge','practice']){
  const {run}=session();
  run(`selectNode('notes-all');practiceSettings.noteBpm=120;startMode('${mode}');
   const lead=mode==='practice'?4:8,duration=mode==='practice'?PRACTICE_SECONDS:TOTAL_SECONDS;
   const expected=duration*bpm/60-lead;
   for(let i=0;i<expected;i++){
    now=(lead+i)*60000/bpm+1;render(now);
    if(run.total!==i||cards[i].firstBeatCorrect!==undefined)throw Error('Wrong checkpoint at '+i);
    judgeMidi(cards[i].root);
   }
   now=duration*1000;render(now);`);
  assert.equal(run('finished'),true);
  assert.equal(run('run.total'),run('expected'));assert.equal(run('run.correct'),run('expected'));
  assert.equal(run('run.lateCorrect'),0);assert.equal(run('calculateScore(run,duration).score'),100);
  assert.ok(Math.abs(run('cards[99].endAt-cards[99].startAt')-60/run('bpm'))<1e-8);
 }
});

test('an unreliable challenge attempt is excluded when the MIDI disconnects without revealing an answer',async()=>{
 const {run,input,access,send}=midiSession();await run('connectMidi()');
 run("startMode('challenge');now=4100;render(now)");
 send([144,run('cards[0].root'),100]);input.state='disconnected';access.onstatechange();
 assert.equal(run('running'),false);assert.equal(run('cards[0].invalidated'),true);
 input.state='connected';access.onstatechange();run('play();now=6000;render(now)');
 assert.equal(run('run.total'),0);assert.equal(run('cards[0].recorded'),true);
});

test('holding a shared pitch through contact never answers both adjacent labels',async()=>{
 const {run,send}=midiSession();await run('connectMidi()');
 run("selectNode('notes-all');startMode('challenge');now=5999;render(now);cards[0].targets=[60];cards[1].targets=[60]");
 send([144,60,100]);
 assert.equal(run('isCorrect(cards[0])'),true);assert.equal(run('cards[1].hits.size'),0);
 run('now=6000;render(now)');send([144,60,100]);
 assert.equal(run('run.correct'),1);assert.equal(run('cards[1].hits.size'),0);
 send([128,60,0]);send([144,60,100]);run('now=6667;render(now)');
 assert.equal(run('run.total'),2);assert.equal(run('run.correct'),2);
});

test('the existing chord learning page consumes matches made on release exactly once',async()=>{
 const {run,send}=midiSession();await run('connectMidi()');
 run("selectNode('quality-0');startLearning()");
 const press=n=>send([144,n,100]),release=n=>send([128,n,0]);
 [66,60,64,67].forEach(press);release(66);run('now+=60;render(now)');
 assert.ok(run('learningState.tags.length===1&&learningState.tags[0].root===60'));
 [60,64,67].forEach(release);press(72);
 assert.ok(run('learningState.tags.length===1&&learningState.tags[0].root===60'));
});

test('all selected nodes enable learning and Level study preserves grades and stars',()=>{
 const {run,nodes}=session();
 for(const stage of theory.stages){
  run(`selectNode('${stage.id}')`);
  assert.equal(nodes.get('learn-action').disabled,false);
  assert.equal(nodes.get('learn-action').attributes['aria-pressed'],'true');
  assert.equal(nodes.get('challenge-action').disabled,stage.route!=='challenge');
  for(const hits of [98,55]){
   run(`startMode('practice');sessionSeconds=1800;run.total=100;run.correct=${hits};complete();selectNode('${stage.id}')`);
   assert.equal(run(`stageButtons.get('${stage.id}').dataset.grade`),hits===98?'green':'red');
  }
 }
 run("selectNode('level-2')");
 for(const hits of [100,50]){
  nodes.get('challenge-action').handlers.click({stopPropagation(){}});
  assert.ok(run("running&&mode==='challenge'&&!learningActive"));
  run(`sessionSeconds=600;run.total=100;run.correct=${hits};complete();selectNode('level-2')`);
  nodes.get('learn-action').handlers.click({stopPropagation(){}});
  assert.ok(run("running&&mode==='study'"));
  run('now+=6000;render(now);complete()');
  assert.equal(run("results['level-2'].best.stars"),3);
  assert.equal(run("stageButtons.get('level-2').dataset.grade"),'red');
 }
});

test('quality picker is finite and keeps curriculum order across momentum and both ends',()=>{
 const {run,nodes}=session();
 run("selectNode('quality-0');startLearning();goQuality(-1)");
 assert.equal(run('learningState.q'),0);
 const picker=nodes.get('quality-picker');
 picker.handlers.pointerdown({pointerId:1,isPrimary:true,button:0,clientX:300});
 run('now+=25');picker.handlers.pointermove({pointerId:1,clientX:160});
 picker.handlers.pointerup({pointerId:1,type:'pointerup'});
 assert.ok(run('qualityMotion.index>1'));
 run('now+=800;render(now);goQuality(200);now+=800;render(now)');
 assert.equal(run('learningState.q'),18);
 assert.equal(picker.dataset.expanded,'false');
 assert.equal(nodes.get('quality-track').children.length,20);
});

test('home momentum can be stopped without selecting, summary momentum hides answers until snap',()=>{
 const {run,nodes}=session();
 const home=nodes.get('route-surface');
 home.scrollWidth=2800;home.clientWidth=700;
 home.handlers.pointerdown({pointerId:1,clientX:340});
 run('now+=32');
 home.handlers.pointermove({pointerId:1,clientX:260,preventDefault(){}});
 home.handlers.pointerup({pointerId:1,type:'pointerup'});
 run('now+=80;render(now)');
 const stop=home.scrollLeft;
 assert.ok(stop>80);
 home.handlers.pointerdown({pointerId:2,clientX:260});
 home.handlers.pointerup({pointerId:2,type:'pointerup'});
 run('now+=800;render(now)');assert.equal(home.scrollLeft,stop);
 run("startMode('practice');for(const item of scheduler.items.slice(0,12))settleCard(prepareAttempt({...item,root:scheduler.positions.get(item.id)[0]}));complete()");
 nodes.get('practice-finish').handlers.click({stopPropagation(){}});
 const list=nodes.get('summary-items');
 list.handlers.pointerdown({isPrimary:true,button:0,pointerId:2,clientY:100});
 run('now+=20');list.handlers.pointermove({pointerId:2,clientY:140});
 list.handlers.pointerup({pointerId:2,clientY:140,type:'pointerup'});
 run('now+=100;render(now)');
 assert.ok(run('summary.offset>40&&summary.index===null&&[...answerDots.values()].every(d=>d.hidden)'));
 run('now+=700;render(now)');
 assert.ok(run('summary.index>1&&summary.offset===summary.index*summary.step&&[...answerDots.values()].some(d=>!d.hidden)'));
});

test('score page raises keys and empty summaries distinguish all correct from no data',()=>{
 for(const played of [true,false]){
  const {run,nodes}=session();
  run("startMode('practice')");
  if(played)run('const card=cards[0];for(const n of card.targets)applyAttack(card,n);settleCard(card)');
  run('complete()');
  assert.equal(nodes.get('instrument').dataset.keysUp,'true');
  nodes.get('practice-finish').handlers.keydown({code:'Enter',preventDefault(){},stopPropagation(){}});
  assert.equal(nodes.get('summary-empty').textContent,played?'本次已练标签全部正确':'本次暂无有效训练记录');
  assert.equal(nodes.get('summary-empty').hidden,false);
  assert.equal(nodes.get('summary-weak').disabled,true);
  assert.ok(run('summary.rows.length===0&&summary.index===null'));
 }
});

test('training nodes and Levels offer full-pool, untimed study without history, completion or results',()=>{
 const writes=[],reads=[];
 const storage={getItem(key){reads.push(key);return null;},setItem(key){writes.push(key);}};
 const {run,nodes}=session({localStorage:storage});
 const click=id=>nodes.get(id).handlers.click({stopPropagation(){}});
 writes.length=0;reads.length=0;
 for(const stage of theory.stages.filter(s=>s.route==='train'||s.route==='challenge')){
  run("selectNode('"+stage.id+"')");click('learn-action');
  assert.ok(run("running&&mode==='study'&&!practiceCountIn&&!metronomeOn"));
  assert.equal(nodes.get('training-time').hidden,true);
  assert.equal(nodes.get('practice-count-in').hidden,true);
  assert.equal(nodes.get('settings-dialog').open,false);
  assert.equal(nodes.get('session-exit').hidden,false);
  run('now+=7200000;render(now)');
  assert.ok(run("frozenIndex()===0&&running&&!answerView&&sessionSeconds===0&&elapsed===topOf(0)&&elements[0].dataset.feedback==='waiting'"));
  run('for(const key of cards[0].targets)judgeMidi(key);now+=10000;render(now)');
  assert.ok(run('frozenIndex()===0&&elapsed===topOf(1)'));
  const items=theory.trainingItems(stage),ids=new Set();
  for(let i=0;i<items.length;i++){
   ids.add(run('cards[0].id'));
   run('for(const key of cards[1].targets)judgeMidi(key);now+=10000;render(now)');
  }
  assert.deepEqual(ids,new Set(items.map(item=>item.id)));
  assert.ok(run("run.total===0&&run.items.size===0&&!scheduler.levels.size&&[...scheduler.history.values()].every(v=>v===0)"));
  click('session-exit');
  assert.equal(run('stages[stageIndex].id'),stage.id);
  assert.ok(run('!started&&!running&&selectedRoute===stages[stageIndex].route'));
  assert.equal(nodes.get('learn-action').disabled,false);
  assert.equal(nodes.get('challenge-action').disabled,stage.route!=='challenge');
  assert.equal(nodes.get('overlay').hidden,false);
  assert.equal(nodes.get('result-dialog').open,false);
  assert.equal(nodes.get('practice-finish').open,false);
  assert.equal(nodes.get('practice-summary').hidden,true);
 }
 assert.deepEqual(writes,[]);
 assert.ok(!reads.some(key=>key.includes('history-')));
});

test('training and Level study require MIDI while name learning does not',()=>{
 const {nodes,run}=session({},false);
 for(const id of ['notes-two','notes-all','level-2']){
  run(`selectNode('${id}');startLearning()`);
  assert.ok(!run('started||learningActive'));
  assert.equal(nodes.get('midi-warning').open,true);
  assert.equal(nodes.get('midi-warning-description').textContent,'请先连接 MIDI 设备，再开始学习。');
  nodes.get('midi-warning-close').handlers.click({stopPropagation(){}});
 }
 run("selectNode('learn-notes');startLearning()");
 assert.ok(run('learningActive&&!started'));
 assert.equal(nodes.get('midi-warning').open,false);
});

test('study waits for a complete first chord at the upper line, including after a Space preview',async()=>{
 const {run,send,nodes,documentHandlers}=midiSession();await run('connectMidi()');
 run("selectNode('sevenths-inv-0');startLearning();const [a,b]=cards");
 const play=notes=>{for(const n of notes){send([144,n,100]);send([128,n,0]);}};
 const space=()=>documentHandlers.keydown({code:'Space',preventDefault(){}});
 const notes=Array.from(run('a.targets'));
 play(run('b.targets'));
 assert.ok(run("a.awaitingStart&&a.feedback==='wrong'&&!b.hits.size&&!b.attempted"));
 play([1]); // Clear any shared tones that followed B's last non-target note.
 play(notes.slice(0,-1));
 run('now=60000;render(now)');
 assert.ok(run("sessionSeconds===0&&elements[0].style.transform==='translateY(168px)'&&cards[0]===a"));
 assert.equal(nodes.get('practice-count-in').hidden,true);
 space();
 assert.ok(run('answerView.index===0&&!a.hits.size&&a.targets.every(n=>!answerDots.get(n).hidden)'));
 play(notes);
 space();
 play(notes.slice(-1));
 assert.ok(run("a.awaitingStart&&a.hits.size===1&&a.feedback==='wrong'&&!answerView&&!practiceCountIn"));
 play(notes.slice(0,-1));
 assert.ok(run("cards[0]===a&&!a.awaitingStart&&a.feedback==='correct'&&!a.hits.size&&frozenIndex()===-1&&strikeFlashAt===0"));
 run('now+=10;render(now)');
 assert.ok(run('elapsed>topOf(0)&&elapsed<topOf(1)'));
});

test('study fades the entire tail on contact, then accepts B immediately, for single notes and chords',()=>{
 for(const [id,duration] of [['notes-all',500],['level-2',2000]]){
  const {run,nodes}=session();
  run(`selectNode('${id}');practiceSettings.noteBpm=practiceSettings.bpm=120;startLearning();const [a,b,c]=cards`);
  const visible=count=>run(`elements.every((el,i)=>el.dataset.pauseFade===String(i>=${count}))`);
  assert.ok(visible(1));
  run('for(const key of a.targets)judgeMidi(key)');
  assert.ok(visible(Infinity));
  run(`now=${duration-1};render(now)`);
  assert.ok(visible(Infinity));
  run('now++;render(now)');
  assert.ok(visible(2));
  assert.equal(nodes.get('instrument').dataset.keysUp,'false');
  assert.ok(run("elements[0].style.transform==='translateY(264px)'&&elements[1].style.transform==='translateY(168px)'"));
  run('for(const key of a.targets)judgeMidi(key)');
  assert.ok(visible(2));
  run('for(const key of b.targets)judgeMidi(key)');
  assert.ok(run('cards[0]===b&&cards[1]===c&&elapsed===topOf(0)&&frozenIndex()===-1'));
  assert.ok(visible(Infinity));
  run(`now+=${duration};render(now)`);
  assert.ok(visible(2));
 }
});

test('F2 and E6 chord tones are playable across modes and visible in study and practice answers',async()=>{
 for(const mode of ['study','practice','challenge'])for(const [label,inv,root,tones] of [['Csus4',1,48,[41,43,48]],['A',0,81,[81,85,88]]]){
  const app=midiSession(),{run,send}=app;await run('connectMidi()');
  run(`selectNode('level-6-v2');practiceSettings.bpm=120;
   const stage=stages[stageIndex],item=trainingItems(stage).find(i=>i.label==='${label}'&&i.inv===${inv});
   startMode('${mode}',{...stage,items:[item],roots:new Map([[item.id,[${root}]]])});
   const a=cards[0];`);
  if(mode==='practice')run('now=4000;render(now)');
  if(mode!=='challenge'){
   tapScene(app,260);
   assert.deepEqual(Array.from(run('[...answerDots].filter(([,dot])=>!dot.hidden).map(([n])=>n)')),tones);
   tapScene(app,260);
  }
  run("now+=mode==='challenge'?4000:mode==='practice'?2000:0;render(now)");
  for(const n of tones)send([144,n,90]);
  assert.ok(run("frozenIndex()===-1&&a.feedback==='correct'"));
  for(const n of tones)send([128,n,0]);
  run('now+=2000;render(now)');
  if(mode==='study')assert.ok(run('frozenIndex()===0&&cards[0]===a'));
  if(mode==='practice')assert.ok(run('a.practicePassed&&run.total===1&&run.correct===0'));
  if(mode==='challenge')assert.ok(run('run.total===1&&run.correct===1'));
 }
});

test('free practice answers and replays keep B ninth roots on B2 and allow the other tones across octaves',()=>{
 for(const label of ['B9','Bm9','Bmaj9']){
  const app=session(),{run}=app;
  run(`const item=catalogue.find(i=>i.label==='${label}');
   practiceSettings.bpm=120;startMode('practice',{name:'自由训练',items:[item]});
   const a=cards[0];now=4000;render(now)`);
  assert.equal(run('a.root'),47);
  tapScene(app,260);
  assert.ok(run("!answerDots.get(47).hidden&&[59,71,83].every(n=>answerDots.get(n).hidden)"));
  assert.ok(run('a.targets.slice(1).every(n=>!answerDots.get(n).hidden&&!answerDots.get(n+24).hidden)'));
  tapScene(app,260);
  run('now+=2000;judgeMidi(59)');
  assert.equal(run('a.wrong'),true);
  run('judgeMidi(47);for(const pitch of a.targets.slice(1))judgeMidi(pitch+24);now+=2000;render(now)');
  assert.ok(run('a.practicePassed&&run.total===1&&run.correct===0'));
 }
});

test('study waits even after success, accepts fresh A repetitions and fades A red on B without counting in',async()=>{
 const {run,send}=midiSession();await run('connectMidi()');
 run("selectNode('sevenths-inv-0');practiceSettings.bpm=120;startLearning();cards[0].targets=[60,64,67,70];cards[1].targets=[60,64,67,71];const a=cards[0],b=cards[1],el=elements[0]");
 const play=keys=>{for(const n of keys){send([144,n,90]);send([128,n,0]);}};
 run('now=2000');play([60,64,67,70]);
 run('now=2200;render(now)');play([71,60,64,67]);
 assert.ok(run('cards[0]===a&&b.hits.size===0'));
 play([60,64,67,70]);run('now=4100;render(now)');
 assert.ok(run("frozenIndex()===0&&a.feedback==='correct'&&a.hits.size===0"));
 play([59]);assert.equal(run('el.dataset.feedback'),'wrong');
 play([70,60,64,67]);assert.equal(run('el.dataset.feedback'),'correct');
 play([71]);assert.ok(run("cards[0]===a&&el.dataset.feedback==='wrong'"));
 // Lead with A's exclusive note to cancel the newly started B arpeggio.
 play([70,60,64,67]);assert.equal(run('el.dataset.feedback'),'correct');
 play([60,64,67,71]);
 assert.ok(run("cards[0]===b&&el.dataset.feedback==='wrong'&&!practiceCountIn&&elapsed===2"));
 run('now+=1000;render(now)');
 assert.ok(run("elapsed===2.5&&elements[0].dataset.feedback==='correct'"));
 run('now+=200000;render(now)');
 assert.ok(run("frozenIndex()===0&&cards[0]===b&&b.feedback==='correct'&&run.total===0"));
});

test('study previews B only when the keys arrive and returns to the untouched frozen A from either answer',async()=>{
 const app=midiSession(),{run,nodes,send}=app;await run('connectMidi()');
 run("selectNode('triads-uniform');startLearning();for(const n of cards[0].targets)judgeMidi(n);now=6000;render(now);judgeMidi(1);const a=cards[0],b=cards[1],original=elements.map(e=>e.style.transform)");
 const dots=()=>Array.from(run('[...answerDots].filter(([,d])=>!d.hidden).map(([n])=>n)'));
 for(const next of [true,false]){
  tapScene(app,next?201:203);
  assert.equal(run('answerView.index'),Number(next));
  assert.equal(nodes.get('instrument').dataset.keysUp,'true');
  assert.ok(run("elements.every((el,i)=>el.dataset.pauseFade===String(i!==answerView.index))"));
  run('now+=249;render(now)');
  if(next)assert.deepEqual(dots(),[]);
  run('now+=1;render(now)');
  assert.deepEqual(dots(),Array.from(run(next?'b.targets':'a.targets')));
  assert.equal(run('elements[answerView.index].style.transform'),run('original[1]'));
  assert.ok(run("elements.every((el,i)=>el.dataset.pauseFade===String(i!==answerView.index))"));
  for(const n of run('b.targets'))send([144,n,100]);
  tapScene(app,260,0,true);
  for(const n of run('b.targets'))send([128,n,0]);
  run('now+=250;render(now)');
  assert.ok(run("running&&!answerView&&!practiceCountIn&&frozenIndex()===0&&cards[0]===a&&cards[1]===b"));
  assert.ok(run("elements[0].dataset.feedback==='wrong'&&elements.every((el,i)=>el.style.transform===original[i]&&el.dataset.pauseFade===String(i>=2))"));
  assert.deepEqual(dots(),[]);
 }
 assert.equal(nodes.get('practice-tools').hidden,true);
});

test('study waits for B after every single note, with immediate feedback and bounded memory past 30 minutes',()=>{
 const {run}=session();
 run(`selectNode('notes-two');practiceSettings.noteBpm=30;startLearning();
  now=8500;render(now);judgeMidi(1);
  if(elements[0].dataset.feedback!=='wrong')throw Error('Wrong note was not shown');
  judgeMidi(cards[0].root);now+=2000;render(now);
  for(let i=0;i<1000;i++){
   const current=cards[0],next=cards[1];
   judgeMidi(current.root);
   if(cards[0]!==current||frozenIndex()!==0)throw Error('Advanced on current note');
   judgeMidi(next.root);
   if(cards[0]!==next||elapsed!==2||practiceCountIn)throw Error('Did not advance on next note');
   now+=2000;render(now);
   if(cards.length!==10||elements.length!==10)throw Error('Queue grew beyond viewport');
  }`);
 assert.ok(run('sessionSeconds>1800&&running&&!finished&&!draining&&!run.total'));
});

test('study metronome is opt-in, silent while waiting and independent of the training setting',()=>{
 const app=audioFixture(),{run,nodes,contexts,events}=app;
 const click=id=>nodes.get(id).handlers.click({stopPropagation(){}});
 run("selectNode('notes-three');practiceSettings.noteBpm=120;practiceSettings.metronomeOn=false;startLearning();now=2500;render(now)");
 assert.equal(contexts.length,0);
 tapScene(app);click('paused-settings');
 assert.equal(nodes.get('settings-title').textContent,'学习设置');
 assert.equal(nodes.get('practice-start').hidden,true);
 click('metronome');click('settings-close');tapScene(app);
 assert.ok(run('metronomeOn&&!practiceSettings.metronomeOn'));
 run('now+=60000;render(now)');assert.equal(events.length,0);
 run('judgeMidi(cards[0].root)');
 assert.equal(events.length,1);
 assert.equal(events[0].oscillator.pitch,1400);
 run('now+=500;render(now);now+=60000;render(now)');
 assert.equal(events.length,1);
 run('judgeMidi(cards[1].root);now+=500;render(now);now+=60000;render(now)');
 assert.equal(events.length,2);
 assert.equal(events[1].oscillator.pitch,1000);
 click('session-exit');click('learn-action');
 assert.equal(run('metronomeOn'),false);
 click('session-exit');click('practice-action');
 assert.equal(nodes.get('settings-title').textContent,'30分钟专注训练设置');
 assert.equal(nodes.get('metronome').textContent,'关');
});

test('leaving a system interruption hides the blocking overlay on the summary and on the home screen',()=>{
 for(const mode of ['study','practice']){
  const {run,nodes}=session();
  run("selectNode('notes-two');startMode('"+mode+"');now=6000;render(now);pause()");
  assert.equal(nodes.get('pause-screen').hidden,false);
  nodes.get('pause-exit').handlers.click({stopPropagation(){}});
  if(mode==='practice')nodes.get('practice-finish').handlers.click({stopPropagation(){}});
  assert.equal(nodes.get('pause-screen').hidden,true);
  assert.equal(nodes.get(mode==='practice'?'practice-summary':'overlay').hidden,false);
 }
});

test('practice can retry a later A more than once without changing its first grade or the future sequence',()=>{
 const app=session(),{run}=app;
 run("practiceSettings.bpm=120;startMode('practice');now=2100;render(now);for(const note of cards[0].targets)judgeMidi(note);now=4100;judgeMidi(1);now=6000;render(now);const a=cards[1],b=cards[2],historyBefore=countsFor(a.id).join()");
 for(const correct of [false,true]){
  tapScene(app);run('now+=3000;render(now)');tapScene(app);
  assert.ok(run('practiceCountIn.targetIndex===1&&cards[1]===a&&cards[2]===b'));
  run('now+=2000;render(now)');
  if(correct)run('for(const note of a.targets)judgeMidi(note)');
  run('now+=2000;render(now)');
  assert.ok(run('run.total===2&&run.correct===1&&countsFor(a.id).join()===historyBefore'));
  assert.equal(run('frozenIndex()'),correct?-1:1);
 }
 run('for(const note of b.targets)judgeMidi(note);now+=2000;render(now)');
 assert.ok(run('run.total===3&&run.correct===2&&sessionSeconds===16'));
});
