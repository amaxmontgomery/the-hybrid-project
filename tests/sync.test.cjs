// Unified sync coordinator: deterministic server and browser-logic unit tests.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const server=fs.readFileSync(path.join(root,'src/Code.gs'),'utf8');
const html=fs.readFileSync(path.join(root,'src/Index.html'),'utf8');
function env(){const c=vm.createContext({console,PropertiesService:{getScriptProperties:()=>({getProperty:()=>null})}});vm.runInContext(server,c);return s=>vm.runInContext(s,c);}
function result(s){return JSON.parse(s);}
test('mixed batch sends normal save before adjustments with separate acknowledgements',()=>{
 const r=env();assert.deepEqual(result(r(`JSON.stringify((()=>{const calls=[];hxSave_=p=>{calls.push('workout');return {ok:true,items:[{r:1,c:4,display:10}]}};h74Write_=p=>{calls.push('adjustments');return {ok:true,edits:p.edits}};return {calls,out:h75Sync_({workout:{},edits:[{table:'Carryover Exercises',value:['x']}]})}})())`)),{calls:['workout','adjustments'],out:{workout:{ok:true,items:[{r:1,c:4,display:10}]},adjustments:{ok:true,edits:[{table:'Carryover Exercises',value:['x']}]}}});
});
test('normal conflict prevents adjustment write; partial acknowledgement never implies full commit',()=>{
 const r=env();assert.equal(r(`(()=>{let n=0;hxSave_=()=>({ok:false,conflicts:[{r:1}]});h74Write_=()=>{n++;return {ok:true}};const a=h75Sync_({workout:{},edits:[{}]});if(n||a.adjustments!==null||a.workout.ok)return false;hxSave_=()=>({ok:true});h74Write_=()=>{n++;throw Error('temporary connection unavailable')};const b=h75Sync_({workout:{},edits:[{}]});return n===1&&b.workout.ok&&!b.adjustments.ok&&b.adjustments.error.includes('temporary');})()`),true);
});
test('adjustment batch reuses validation model, returns exact acknowledgements, and rejects stale base atomically',()=>{
 const r=env();assert.equal(r(`(()=>{let modelReads=0,writes=0;const old1=['a',7,1,'Monday',3,'i','Squat','Tuesday','Squat','Strength','10','','',false,'',''],old2=['b',7,1,'Monday',4,'j','Squat','Tuesday','Squat','Strength','10','','',false,'',''];const rows=[{row:2,v:old1},{row:3,v:old2}];globalThis.LockService={getScriptLock:()=>({waitLock(){},releaseLock(){}})};globalThis.Sheets={Spreadsheets:{batchUpdate:(x)=>{writes++;}}};h74Table_=n=>({getSheetId:()=>n,getLastRow:()=>3});h74Rows_=n=>n==='Carryover Exercises'?rows:[];hxSheet_=id=>id;hxModel_=(id,ch)=>{modelReads++;return {id}};h74Validate_=(n,v)=>{h75Model_(v[1]);return v;};hxUpdate_=()=>({update:true});hxAppend_=()=>({append:true});const a=old1.slice(),b=old2.slice();a[11]='8';b[11]='9';const edits=[{table:'Carryover Exercises',base:old1,value:a},{table:'Carryover Exercises',base:old2,value:b}];const first=h74Write_({edits,v75:true});if(!first.ok||first.edits.length!==2||modelReads!==1||writes!==1)return false;rows[0].v=a;rows[1].v=b;const repeat=h74Write_({edits,v75:true});if(!repeat.ok||repeat.edits.length!==2||writes!==1)return false;const stale=old1.slice();stale[12]='60';const conflict=h74Write_({edits:[{table:'Carryover Exercises',base:old1,value:stale}],v75:true});return !conflict.ok&&conflict.conflict.key==='a'&&writes===1&&h75Validation_===null;})()`),true);
});
test('newer local carryover edit survives an earlier acknowledgement, including reverting a checked set',()=>{
 const fn=html.match(/^function v75RebaseAck\([^\n]+$/m)?.[0];assert.ok(fn);const c=vm.createContext({});vm.runInContext('const copy=x=>JSON.parse(JSON.stringify(x)),v75Eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);'+fn,c);const run=s=>JSON.parse(vm.runInContext('JSON.stringify('+s+')',c));assert.deepEqual(run("v75RebaseAck({base:['slot',''],value:['slot','12']},['slot','10'],['slot','10'])"),{base:['slot','10'],value:['slot','12']});assert.deepEqual(run("v75RebaseAck({base:['slot',true],value:['slot',true]},['slot',false],['slot',false])"),{base:['slot',false],value:['slot',true]});assert.equal(run("v75RebaseAck({base:['slot',''],value:['slot','10']},['slot','10'],['slot','10'])"),null);
});
test('shared autosave debounce is capped at ten seconds of continuous valid changes',()=>{
 const fn=html.match(/^function v75Schedule\([^\n]+$/m)?.[0];assert.ok(fn);let now=100000,delay;const c=vm.createContext({Date:{now:()=>now},prefs:{autosave:true},navigator:{onLine:true},clearTimeout(){},setTimeout:(fn,ms)=>{delay=ms;return 1}});vm.runInContext('let autoTimer=0,v741Auto=0,v75Problem=null,v75First=0,v75Retries=0,v75RetryAt=0;const v75Pending=()=>1,v75Paint=()=>{},v75EligibleAuto=()=>true;'+fn,c);vm.runInContext('v75Schedule()',c);assert.equal(delay,2500);now+=9000;vm.runInContext('v75Schedule()',c);assert.equal(delay,1000);now+=950;vm.runInContext('v75Schedule()',c);assert.equal(delay,50);
});
