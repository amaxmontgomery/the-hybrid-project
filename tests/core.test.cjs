// Offline tests: no Google account, real workbook, or network access required.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const crypto=require('node:crypto');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const server=read('src/Code.gs'),demo=read('src/DemoSetup.gs'),html=read('src/Index.html');
function environment(){
 const context=vm.createContext({console,Logger:{log(){}},PropertiesService:{getScriptProperties:()=>({getProperty:()=>null})},Utilities:{DigestAlgorithm:{SHA_256:'SHA256'},Charset:{UTF_8:'UTF8'},computeDigest:(a,s)=>[...crypto.createHash('sha256').update(s).digest()],base64EncodeWebSafe:a=>Buffer.from(a).toString('base64url'),formatDate:(date,tz)=>new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).format(date)}});
 vm.runInContext(server+'\n'+demo,context);return s=>vm.runInContext(s,context);
}
test('server, demo and templated browser JavaScript parse',()=>{
 new vm.Script(server);new vm.Script(demo);const js=html.slice(html.indexOf('<script>')+8,html.lastIndexOf('</script>')).replace('<?!= JSON.stringify(ID) ?>','"DEMO_ONLY"');new vm.Script(js);
});
test('manifest restricts deployment to owner; configuration has no fallback workbook',()=>{
 const m=JSON.parse(read('src/appsscript.json'));assert.equal(m.webapp.access,'MYSELF');assert.equal(m.webapp.executeAs,'USER_DEPLOYING');assert.equal(m.dependencies.enabledAdvancedServices[0].serviceId,'sheets');assert.equal(environment()('ID'),'');assert.throws(()=>environment()('hxBook_()'),/Configure HYBRID_SPREADSHEET_ID/);
});
test('synthetic weekly template has five days, one easy run, strength and conditioning',()=>{
 const r=environment(),stats=JSON.parse(r(`JSON.stringify(hxSchema_(demoWeekRows_(),'training').reduce((a,x)=>(a[x.role]=(a[x.role]||0)+1,a),{}))`));assert.equal(stats.status,5);assert.equal(stats.run,1);assert.equal(stats.station,5);assert.equal(stats.set,22);assert.equal(r(`demoWeekRows_().every(x=>x.length===6)`),true);assert.equal(r(`demoWeekRows_().filter((x,i)=>hxSchema_(demoWeekRows_(),'training')[i].role==='set').every(x=>x[3]===''&&x[4]==='')`),true);
});
test('canonical request hash independent of object key order',()=>{assert.equal(environment()(`hxRequestHash_({a:{x:1,y:2},b:3})===hxRequestHash_({b:3,a:{y:2,x:1}})`),true)});
test('metadata merges independent checkmarks and rejects conflicting field changes',()=>{
 const r=environment();assert.equal(r(`hxMergeExtras_('{"manualChecks":{"1":true}}','{"manualChecks":{"1":true,"2":true}}','{"manualChecks":{"1":true,"3":true}}').ok`),true);assert.equal(r(`hxMergeExtras_('{"a":1}','{"a":2}','{"a":3}').ok`),false);
});
test('valid actuals, zero-load bodyweight sets, and invalid values',()=>{
 const r=environment();assert.equal(r(`h74OriginalDone_(['Exercise',1,'10',10,0,'2'],'set')`),true);assert.equal(r(`h74OriginalDone_(['Exercise',1,'10',10,'','2'],'set')`),false);assert.equal(r(`h74ResultDone_(['k',1,2,'Monday',4,'i','Hack Squat','Monday','Leg Press','Strength','10','10','100',true,'',''])`),true);assert.equal(r(`h74ResultDone_(['k',1,2,'Monday',4,'i','Hack Squat','Monday','Leg Press','Strength','10','10','',true,'',''])`),false);assert.equal(r(`h74ResultDone_(['k',1,2,'Monday',4,'i','SkiErg','Monday','Bike','Conditioning','5 min','nonsense','05:00',true,'',''])`),false);
});
test('carryover expires at local Sunday midnight (winter and summer)',()=>{
 const r=environment();assert.equal(r(`h74Deadline_('2030-01-07',2)`),'2030-01-20');
 for(const [start,day,before,after] of [['2030-01-07','2030-01-13','2030-01-14T05:59:59Z','2030-01-14T06:00:00Z'],['2030-07-01','2030-07-07','2030-07-08T04:59:59Z','2030-07-08T05:00:00Z']]){
  assert.equal(r(`h74Deadline_('${start}',1)`),day);for(const [stamp,want] of [[before,true],[after,false]])assert.equal(r(`h74Creditable_(['k',1,1,'Monday',4,'i','Calf Raise','Sunday','Calf Raise','Strength','10','10','5',true,'','${stamp}'],'${start}')`),want);
 }
});
test('one original slot receives one credit; expired or extra repeats add none',()=>{
 const r=environment();const result=JSON.parse(r(`JSON.stringify((()=>{const rows=[['DAY 1 · MONDAY — UPPER A','','','','','Modified'],['EXERCISE','SET','TARGET REPS','ACTUAL REPS','LOAD (LB)','RIR'],['Hack Squat','1','10','10','100','2'],['Hack Squat','2','10','','','2'],['Hack Squat','3','10','','','2'],['Cable Crunch','1','12','','','2'],['Cable Crunch','2','12','','','2'],['DAY 3 · WEDNESDAY — UPPER B','','','','','Complete'],['EXERCISE','SET','TARGET REPS','ACTUAL REPS','LOAD (LB)','RIR'],['Cable Row','1','10','10','80','2']];const s={getName:()=> 'Week 02',getSheetId:()=>123};const sources=new Map(rows.flatMap((r,i)=>[2,3,4,5,6,9].includes(i)?[['123:'+(i+1),{identity:'i'+(i+1)}]]:[]));const v=(i,name,dest,performed,stamp)=>({v:['123:'+i,123,2,'Monday',i,'i'+i,name,dest,performed,'Strength','10','10','100',true,'',stamp]});const sw=[v(4,'Hack Squat','Monday','Leg Press','2030-01-14T20:00:00Z')],carry=[v(3,'Hack Squat','Sunday','Hack Squat','2030-01-20T20:00:00Z'),v(5,'Hack Squat','Wednesday','Hack Squat','2030-01-16T20:00:00Z'),v(6,'Cable Crunch','Sunday','Cable Crunch','2030-01-21T06:00:00Z'),{v:['extra:x',123,2,'Monday',5,'i5','Hack Squat','Sunday','Hack Squat','Strength','10','10','100',true,'','2030-01-20T20:00:00Z']}];const tables={'Exercise Swaps':sw,'Carryover Exercises':carry,'Session Modifications':[],'Season Goals':[{v:[1,90,80,'2030-01-07']}]};hxWeeks_=()=>[s];hxLoadWeeks_=()=>{};hxWeekRows_=()=>rows;h74Rows_=n=>tables[n]||[];h74Sources_=()=>sources;hxExtraMap_=()=>new Map();return h74Stats_(1)})())`));assert.equal(result.total,6);assert.equal(result.done,4);assert.equal(result.recovered,1);assert.equal(result.planned,2);assert.ok(result.done<=result.total);
});
test('lightweight synchronization checks prior edits, ignores future weeks and avoids model rebuild on unchanged data',()=>{
 const r=environment();assert.equal(r(`(()=>{const ss=[1,2,3,4].map(w=>({getName:()=> 'Week '+String(w).padStart(2,'0'),getSheetId:()=>w}));const rows=new Map(ss.map(s=>[s.getSheetId(),[['Hack Squat','1','6-10','10','20','2']]]));hxTabs_=()=>ss;hxWeeks_=()=>ss;hxSheet_=id=>ss.find(s=>s.getSheetId()===Number(id));h74Ready_=()=>false;let count=0;hyroxReadSheet=id=>{count++;return {id,week:id,kind:'training',rows:[]}};globalThis.Sheets={Spreadsheets:{Values:{batchGet:(id,opts)=>({valueRanges:opts.ranges.map(a=>({values:rows.get(Number(a.match(/Week (\\d+)/)?.[1]||0))||[]}))})}}};const a=h742Probe_(ss[1]);rows.get(4)[0][4]='99';if(h742Probe_(ss[1])!==a)return false;const no=hyroxV3('3.0','v742poll',{id:2,signature:a});if(!no.result.unchanged||count)return false;rows.get(1)[0][4]='55';const yes=hyroxV3('3.0','v742poll',{id:2,signature:a});return !yes.result.unchanged&&count===1;})()`),true);
});
