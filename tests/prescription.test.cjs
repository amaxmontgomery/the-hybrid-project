// Test the real frontend functions in a small synthetic, offline environment.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../src/Index.html'),'utf8');
const block=html.slice(html.indexOf('function v751HyroxStation('),html.indexOf('function conditioningCard(r,i)'));
const env=()=>{const c=vm.createContext({});vm.runInContext(`
const S={week:2,model:{conditioning:{}}};let adjustment=null,old=null,programLoad=null;
const adaptiveRow=()=>adjustment,adaptiveAllowed=w=>w!==4,adaptiveDiff=z=>JSON.stringify(z.base)!==JSON.stringify(z.target),conditioningHistory=()=>old;
const gkey=(d,n)=>d+'|'+n.toLowerCase(),h74Key=x=>x.toLowerCase(),adaptiveStationLoad=()=>programLoad;
const seconds=s=>s.split(':').reduce((a,b)=>a*60+Number(b),0);
const adaptiveProgramQuantity=r=>{const m=r.cells[1].t.match(/^(\\d+)\\s*(m|reps)\\b/);return m?{n:Number(m[1]),unit:m[2]}:null};
const row=(target,day='Saturday',role='station')=>({day,role,cells:[{t:'SkiErg'},{t:target},{t:''},{t:''},{t:''}]});
`+block,c);return s=>vm.runInContext(s,c);};
test('HYROX current prescription overrides previous distance and projects time at comparable pace',()=>{
 const r=env();assert.equal(r(`old={quantity:300,unit:'m',seconds:120};S.model.conditioning['Saturday|skierg']=[{week:1,quantity:300,unit:'m',seconds:120}];const p=conditioningPlaceholders(row('400 m'),{n:400,unit:'m'});p.q.n===400&&p.time===160&&!p.historyQty&&!p.historyTime&&p.recommendation.estimated`),true);
});
test('explicit programmed time and adjusted time take priority; quantity changes scale the programmed pace',()=>{
 const r=env();assert.equal(r(`v751RecommendedTime(row('400 m in 02:00'),{n:400,unit:'m'}).seconds`),120);
 assert.equal(r(`adjustment={active:true,base:{qty:400,timeSeconds:120},target:{qty:500,timeSeconds:120}};v751RecommendedTime(row('400 m in 02:00'),{n:500,unit:'m'}).seconds`),150);
 assert.equal(r(`adjustment.target.timeSeconds=100;v751RecommendedTime(row('400 m in 02:00'),{n:400,unit:'m'}).seconds`),100);
});
test('no time invented from unrelated or unverified performance; a duration prescription is supported',()=>{
 const r=env();assert.equal(r(`old={quantity:100,unit:'m',seconds:90};v751RecommendedTime(row('400 m'),{n:400,unit:'m'})`),null);
 assert.equal(r(`programLoad={load:335};S.model.conditioning['Saturday|skierg']=[{week:1,quantity:400,unit:'m',seconds:120,actualLoad:100}];v751RecommendedTime(row('400 m'),{n:400,unit:'m'})`),null);
 assert.equal(r(`v751RecommendedTime(row('5 min easy'),null).seconds`),300);
});
test('separate Wednesday run retains its historical hint behavior',()=>{
 const r=env();assert.equal(r(`old={quantity:300,unit:'m',seconds:120};const p=conditioningPlaceholders(row('400 m','Wednesday','run'),{n:400,unit:'m'});p.q.n===300&&p.time===120&&p.historyQty&&p.historyTime`),true);
});
test('confirmed completion calls summary-only Today navigation; failed summary refresh has a local fallback',async()=>{
 const c=vm.createContext({});const fn=html.match(/async function v751ReturnHome\(\)\{[\s\S]*?\n\}/)?.[0];assert.ok(fn);vm.runInContext(`let args,activated=null,message=null,fail=false;const S={page:'training',week:2,error:''};const v742Boot=async(...p)=>{args=p;if(!fail)S.page='today';else S.error='unavailable'};const activate=(...p)=>{activated=p;S.page=p[0]};const sessionPriority=()=>({first:{week:3}});const setMsg=(m)=>message=m;const window={scrollTo(){}};`+fn,c);await vm.runInContext('v751ReturnHome()',c);assert.equal(vm.runInContext('JSON.stringify(args)',c),'[true,null,true]');assert.equal(vm.runInContext('S.page',c),'today');await vm.runInContext("fail=true;S.page='training';v751ReturnHome()",c);assert.equal(vm.runInContext('JSON.stringify(activated)',c),'["today",null,"All",3]');assert.match(vm.runInContext('message',c),/Workout saved/);
});
