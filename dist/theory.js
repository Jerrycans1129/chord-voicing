export const names=[['C'],['C♯','D♭'],['D'],['D♯','E♭'],['E'],['F'],['F♯','G♭'],['G'],['G♯','A♭'],['A'],['A♯','B♭'],['B']];
// Stable quality indices preserve existing item IDs and weakness records.
export const qualities=[
 {name:'大三',suffix:'',intervals:[0,4,7]},
 {name:'小三',suffix:'m',intervals:[0,3,7]},
 {name:'挂四',suffix:'sus4',intervals:[0,5,7]},
 {name:'挂二',suffix:'sus2',intervals:[0,2,7]},
 {name:'属七',suffix:'7',intervals:[0,4,7,10]},
 {name:'小七',suffix:'m7',intervals:[0,3,7,10]},
 {name:'大七',suffix:'maj7',intervals:[0,4,7,11]},
 {name:'属七挂四',suffix:'7sus4',intervals:[0,5,7,10]},
 {name:'加九',suffix:'add9',intervals:[0,2,4,7]},
 {name:'小加九',suffix:'m(add9)',intervals:[0,2,3,7]},
 {name:'大六',suffix:'6',intervals:[0,4,7,9]},
 {name:'属九',suffix:'9',intervals:[0,2,4,7,10],freeOctaves:true},
 {name:'小九',suffix:'m9',intervals:[0,2,3,7,10],freeOctaves:true},
 {name:'大九',suffix:'maj9',intervals:[0,2,4,7,11],freeOctaves:true},
 {name:'减三',suffix:'dim',intervals:[0,3,6]},
 {name:'半减七',suffix:'m7♭5',intervals:[0,3,6,10]},
 {name:'减七',suffix:'dim7',intervals:[0,3,6,9]},
 {name:'增三',suffix:'aug',intervals:[0,4,8]},
 {name:'小六',suffix:'m6',intervals:[0,3,7,9]},
 {name:'小大七',suffix:'mMaj7',intervals:[0,3,7,11]}
];
const noteChildren=[
 {id:'notes-two',kind:'note',name:'2个黑键',pcs:[1,3]},
 {id:'notes-three',kind:'note',name:'3个黑键',pcs:[6,8,10]},
 {id:'notes-black',kind:'note',name:'5个黑键',pcs:[1,3,6,8,10]}
];
const chordChildren=qualities.map((quality,q)=>{
 if(quality.freeOctaves)return {id:`quality-${q}`,kind:'quality',name:quality.name,combos:[{q,inv:0}]};
 const order=Array.from({length:quality.intervals.length-1},(_,i)=>i+1).concat(0);
 return {id:`quality-${q}`,kind:'quality',name:quality.name,combos:order.map(inv=>({q,inv})),mixed:true};
});
const coreTriads=[0,1],coreSevenths=[4,5,6,19],colors=[2,3,8,7,9,10];
export const inversionNames=['原位','第一转位','第二转位','第三转位'];
const core=[...coreTriads,...coreSevenths];
const chordNode=q=>({...chordChildren[q],name:qualities[q].name+'和弦'});
function mixedLevel(level,title,qs){
 return {id:level===2?'level-2':`level-${level}-v2`,name:`Level-${level}\n${title}`,comprehensive:true,
  combos:qs.flatMap(q=>chordChildren[q].combos)};
}
const noteMix={id:'notes-all',name:'Level-1\n全部12个键',kind:'note',pcs:Array.from({length:12},(_,i)=>i),comprehensive:true};
// Pitch classes keep enharmonic spellings together when defining a hand shape.
const allPositions=[0,1,2], inversions=[1,2];
const whiteRoots=[[0,1],[2,0],[4,0],[5,1],[7,1],[9,0]];
const blackRoots=[[1,0],[1,1],[3,0],[6,1],[8,0],[8,1]];
const uniformTriads=[[0,0],[2,1],[4,1],[5,0],[7,0],[9,1],[3,1],[6,0]];
const bTriads=[[11,0],[11,1],[10,0],[10,1]];
function shape(id,name,chords,positions){
 const items=chords.flatMap(([pc,q])=>trainingItems({pcs:[pc],combos:positions.map(inv=>({q,inv}))}));
 return {id,name,items};
}
const shapes=[
 shape('triads-uniform','全白全黑',uniformTriads,allPositions),
 shape('triads-root','原位',[...blackRoots,...whiteRoots],[0]),
 shape('triads-white','白加黑',whiteRoots,inversions),
 shape('triads-black','黑加白',blackRoots,inversions),
 shape('triads-b','B和B♭',bTriads,allPositions)
];
function seventhGroup(id,name,positions){
 return {id,name,ariaLabel:'七和弦'+name,
  combos:coreSevenths.flatMap(q=>positions.map(inv=>({q,inv})))};
}
const seventhGroups=[
 seventhGroup('sevenths-inv-0','7音在远端',[0]),
 seventhGroup('sevenths-inversions','7音在近端',[1,2,3])
];
export const curriculum=[
 {learn:[{...noteMix,id:'learn-notes',name:'单音',comprehensive:false}],train:noteChildren,challenge:[noteMix]},
 {learn:coreTriads.map(chordNode),train:shapes,challenge:[mixedLevel(2,'核心三和弦',coreTriads)]},
 {learn:coreSevenths.map(chordNode),train:seventhGroups,challenge:[mixedLevel(3,'七和弦',coreSevenths)]},
 {learn:colors.map(chordNode),train:[],challenge:[mixedLevel(4,'色彩和弦',colors)]},
 {learn:[],train:[],challenge:[mixedLevel(5,'核心和弦综合',core),mixedLevel(6,'基础和弦综合',[...core,...colors])]},
 {learn:[11,12,13,14,15,16,17,18].map(chordNode),train:[],challenge:[]}
];
export const routes=['learn','train','challenge'];
export const stages=curriculum.flatMap(phase=>routes.flatMap(route=>phase[route].map(node=>Object.assign(node,{route}))));
export function currentProgress(results,completed={}){
 const index=stages.findIndex(node=>node.route==='train'&&!completed[node.id] ||
  node.route==='challenge'&&results[node.id]?.best.stars!==3);
 return index<0?stages.findLastIndex(node=>node.route==='challenge'):index;
}
// inv rotates the sorted, close-position pitch classes; root remains the anchor.
export function notes(root,q,inv){const intervals=qualities[q].intervals;return inv===0?intervals.map(n=>root+n):intervals.slice(inv).map(n=>root+n-12).concat(intervals.slice(0,inv).map(n=>root+n));}
// Study reserves three white keys on each side for chord tones and label margins.
export const STANDARD_RANGE={firstKey:48,lastKey:84,firstRoot:48,lastRoot:84}; // C3–C6
export const STUDY_RANGE={firstKey:41,lastKey:88,firstRoot:47,lastRoot:83}; // F2–E6, roots B2–B5
export function positions(pc,q,inv,range=STANDARD_RANGE){
 if(qualities[q]?.freeOctaves)return [48+pc];
 const {firstRoot,lastRoot,firstKey,lastKey}=range;
 const roots=[];
 for(let root=firstRoot+(pc-firstRoot%12+12)%12;root<=lastRoot;root+=12){
  if(q===undefined||notes(root,q,inv).every(n=>n>=firstKey&&n<=lastKey))roots.push(root);
 }
 return roots;
}
export function shuffle(items,rng=Math.random){for(let i=items.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[items[i],items[j]]=[items[j],items[i]];}return items;}
export function exerciseKind(stage){
 return stage?.kind==='note'||stage?.items?.[0]?.kind==='note'?'note':'chord';
}
export function trainingItems(stage){
 if(stage.items)return stage.items;
 const items=[];
 for(const pc of stage.pcs??names.map((_,i)=>i))for(const name of names[pc]){
  if(stage.kind==='note')items.push({id:`note:${name}`,kind:'note',pc,name,label:name});
  else for(const {q,inv} of stage.combos)items.push({id:`chord:${name}:${q}:${inv}`,kind:'chord',pc,name,q,inv,freeOctaves:!!qualities[q].freeOctaves,label:name+qualities[q].suffix});
 }
 return items;
}
