/** H/S. The Hybrid Project — public release candidate based on application V7.5.0. */
const ID = PropertiesService.getScriptProperties().getProperty('HYBRID_SPREADSHEET_ID') || '';
const DAYS = ['Monday','Tuesday','Wednesday','Friday','Saturday'];
const END = ['Complete','Modified','Skipped'];
const LOG = 'HYROX Session Log';
const LOG_HEAD = ['Key','Week','Day','Workout','Status','Started UTC',
  'Finished UTC','Duration seconds','Actual RIR confirmed'];
const LOG_DATE_HEAD='Workout date'; // Optional tenth column; old log schemas remain readable.
const DAY_RE = /^DAY [1-5]\s*\u00b7\s*(MONDAY|TUESDAY|WEDNESDAY|FRIDAY|SATURDAY)\s*[\u2014\u2013-]/i;
let book_, tabs_, log_;
const quick_ = new Map(), schemas_ = new WeakMap(), stores_ = new Map();
let extraMap_, hxFreshHistory_=false;

function doGet(){
  if(!/^[A-Za-z0-9_-]{20,}$/.test(ID))throw Error('No workbook configured. Run createDemoWorkbook from the Apps Script editor or set HYBRID_SPREADSHEET_ID, then run setupV74.');
  const output = HtmlService.createTemplateFromFile('Index').evaluate()
    .setTitle('H/S. The Hybrid Project')
    .addMetaTag('viewport','width=device-width, initial-scale=1, viewport-fit=cover');
  return output;
}
const VERSION='3.0', APP_RELEASE='7.5.4';
const DATA='HYROX V3 Session Data', REQS='HYROX V3 Requests';
function ping(){return 'HYROX '+VERSION;}

// Workbook access
function hxBook_(){if(!/^[A-Za-z0-9_-]{20,}$/.test(ID))throw Error('Configure HYBRID_SPREADSHEET_ID before initializing.');return book_||(book_=SpreadsheetApp.openById(ID));}
function hxTabs_(){return tabs_||(tabs_=hxBook_().getSheets());}
// Week numbers are absolute internally; original Season 01 names are unchanged.
function hxSeason_(name){const m=String(name).match(/^Season\s+(\d+)\s*-\s*(?:Week\s+\d+|Bodyweight)$/i);return m?Number(m[1]):1;}
function hxLocalWeek_(w){return (Number(w)-1)%16+1;}
function hxSeasonOfWeek_(w){return Math.floor((Number(w)-1)/16)+1;}
function hxWeek_(name){
  const m=String(name).match(/^(?:Season\s+(\d+)\s*-\s*)?(?:Week\s*|W\s*)0*([1-9]|1[0-6])$/i);
  return m&&Number(m[1]||1)>0?(Number(m[1]||1)-1)*16+Number(m[2]):null;
}
function hxSeasonTitle_(n){return 'Season '+String(n).padStart(2,'0');}
function hxSeasonCatalog_(){
  const grouped=new Map();for(const s of hxTabs_().filter(hxVisible_)){const k=hxKind_(s.getName());if(!['training','bodyweight'].includes(k))continue;const season=hxSeason_(s.getName());if(!grouped.has(season))grouped.set(season,{number:season,weeks:[],weight:[]});const g=grouped.get(season);if(k==='training')g.weeks.push(hxLocalWeek_(hxWeek_(s.getName())));else g.weight.push(s.getSheetId());}
  const all=[...grouped.values()].sort((a,b)=>a.number-b.number);if(!all.length||all.some((x,i)=>x.number!==i+1||x.weeks.length!==16||new Set(x.weeks).size!==16||x.weight.length!==1))throw Error('Incomplete or duplicate season worksheets. No season changes made.');
  return all.map(x=>({number:x.number,label:hxSeasonTitle_(x.number)}));
}

function hxKind_(name){
  if(hxWeek_(name))return 'training';
  if(/body\s*weight|weigh[ -]?in/i.test(name))return 'bodyweight';
  if(/progress/i.test(name))return 'progress';
  if(/reference|instructions/i.test(name))return 'reference';
  if(/home|dashboard|overview/i.test(name))return 'overview';
  return 'other';
}
function hxVisible_(s){
  return !s.isSheetHidden() && !/^HYROX App Data(?: \d+)?$/.test(s.getName()) && ![LOG,DATA,REQS].includes(s.getName());
}
function hyroxListSheets(){
  const b=hxBook_();
  return {id:b.getId(),name:b.getName(),url:b.getUrl(),seasons:hxSeasonCatalog_(),sheets:hxTabs_().filter(hxVisible_).map(s=>({
    id:s.getSheetId(),name:s.getName(),kind:hxKind_(s.getName()),week:hxWeek_(s.getName()),season:hxSeason_(s.getName())
  }))};
}
function hxSheet_(id){
  const s=hxTabs_().find(x=>x.getSheetId()===Number(id));
  if(!s||!hxVisible_(s))throw Error('Worksheet unavailable. Reload.');
  return s;
}
function hxWeeks_(){
  return hxTabs_().filter(s=>hxVisible_(s)&&hxWeek_(s.getName()))
    .sort((a,b)=>hxWeek_(a.getName())-hxWeek_(b.getName()));
}
function hxNorm_(x){return String(x??'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();}
function hxNumber_(x){
  const s=String(x??'').trim().replace(/,/g,'');
  return /^-?\d+(?:\.\d+)?$/.test(s)&&Number.isFinite(Number(s))?Number(s):null;
}
function hxDayOf_(s){
  const m=String(s??'').trim().match(DAY_RE);
  return m?DAYS.find(d=>d.toUpperCase()===m[1].toUpperCase()):'';
}

// Existing workbook schema (labels retained for draft and backup compatibility)
function hxSchema_(rows,k){
  let day='',mode='',bw=false;
  return rows.map(row=>{
    const n=row.map(hxNorm_), first=String(row[0]||'').trim();
    const exact=a=>a.every((v,i)=>n[i]===v);
    const role=(r='note',fields=[],labels=[],header=false,section=false)=>
      ({role:r,day,fields,labels,header,section});
    if(k==='bodyweight'){
      if(exact(['week','weight lb','change vs week 1 lb','notes'])){
        bw=true;return role('header',[],[],true);
      }
      if(bw&&/^Week (0[1-9]|1[0-6])$/.test(first))return role('weight',
        ['','number','','text'],['Week','Weight (lb)','Change vs Week 1 (lb)','Notes']);
      return role();
    }
    if(k!=='training')return role();
    const d=hxDayOf_(first);
    if(d){
      day=d;mode='';
      return /PRE-RACE REST/i.test(first)?role('rest',[],[],false,true):
        role('status',['','','','','','status'],['Workout','','','','','Workout status']);
    }
    if(day&&exact(['exercise','set','target reps','actual reps','load lb','rir'])){
      mode='strength';return role('header',[],[],true);
    }
    if(day&&exact(['run','target','actual','time','rpe'])){
      mode='run';return role('header',[],[],true);
    }
    if(day&&exact(['step','target','actual','time','load rpe'])){
      mode='hyrox';return role('header',[],[],true);
    }
    if(!day||!first||/^(?:SESSION|CUE|EASY RUN\s*[\u2014\u2013-]|EFFORT RULE|OPEN MEN RACE REF|NO RACE THIS WEEK)/i.test(first))return role();
    if(mode==='strength'&&/^\d+$/.test(String(row[1]||''))&&String(row[2]||'').trim())
      return role('set',['','','','number','number','rir'],
        ['Exercise','Set','Target reps','Actual reps','Load (lb)','RIR (target / actual)']);
    if(mode==='run'&&/^Wednesday easy run$/i.test(first)&&row[1])
      return role('run',['','','quantity','time','effort'],
        ['Run','Target','Actual distance','Time','RPE (target / actual)']);
    if(mode==='hyrox'&&/^(?:RUN \d+|SkiErg|Sled push|Sled pull|Burpee broad jumps|RowErg|Farmers carry|Farmer.s carry|Sandbag lunges|Wall balls)$/i.test(first)&&row[1])
      return role('station',['','','quantity','time','effort'],
        ['Step','Target','Actual distance / reps','Time','Load / RPE (reference / actual)']);
    return role();
  });
}

// Read models and validation
function hxRaw_(x){return x instanceof Date?{date:x.toISOString()}:x;}
function hxHash_(x){
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,JSON.stringify(x),Utilities.Charset.UTF_8));
}
function hxRuleInfo_(rule){
  if(!rule)return null;
  const type=String(rule.getCriteriaType()),a=rule.getCriteriaValues(),strict=!rule.getAllowInvalid();
  if(type==='CHECKBOX')return {type:'checkbox',checked:a.length?hxRaw_(a[0]):true,
    unchecked:a.length>1?hxRaw_(a[1]):a.length?'':false};
  if(type==='VALUE_IN_LIST')return {type:'list',options:(a[0]||[]).map(String),strict};
  if(type==='VALUE_IN_RANGE'&&a[0]&&a[0].getNumRows()*a[0].getNumColumns()<=200)
    return {type:'list',options:[...new Set(a[0].getDisplayValues().flat().filter(Boolean))],strict};
  return {type:'other',criteria:type,strict};
}
function hxModel_(s,saveChanges=null){
  const name=s.getName(),k=hxKind_(name),editable=['training','bodyweight'].includes(k);
  const nr=Math.max(1,s.getLastRow()),nc=Math.max(1,s.getLastColumn());
  if(nr*nc>60000)throw Error('Worksheet too large.');
  const range=s.getRange(1,1,nr,nc),d=range.getDisplayValues(),v=range.getValues(),f=range.getFormulas();
  const meta=hxSchema_(d,k);
  // Read number formats only for time writes. Extra-only saves do not need cell validation data.
  const needTime=Array.isArray(saveChanges)&&saveChanges.some(ch=>meta[Number(ch.r)-1]?.fields[Number(ch.c)-1]==='time');
  const fmt=editable&&needTime?range.getNumberFormats():null;
  const rules=editable&&(saveChanges===null||saveChanges.length>0)?range.getDataValidations():null;
  const merged=new Set();
  range.getMergedRanges().forEach(x=>{
    const a=x.getRow(),b=x.getColumn(),c=x.getLastRow(),e=x.getLastColumn();
    for(let i=a;i<=c;i++)for(let j=b;j<=e;j++)if(i!==a||j!==b)merged.add(i+':'+j);
  });
  return {s,name,k,editable,nr,nc,d,v,f,fmt,rules,merged,meta,tokens:new Map(),identities:new Map(),ruleInfo:new Map()};
}
function hxAllowed_(m,i,j){
  const a=m.meta[i];
  return m.editable&&!a.header&&!a.section&&!m.f[i][j]&&
    !m.merged.has((i+1)+':'+(j+1))&&!!a.fields[j]&&a.fields[j]!=='rir'&&
    m.d[i].some((v,k)=>v!==''&&!a.fields[k]);
}
function hxToken_(m,i){
  if(!m.tokens.has(i))m.tokens.set(i,hxHash_([m.v[i].map(hxRaw_),m.f[i],m.meta[i].labels,m.meta[i].day,m.meta[i].role]));
  return m.tokens.get(i);
}
function hxIdentity_(m,i){
  if(!m.identities.has(i))m.identities.set(i,hxHash_([m.name,m.meta[i].labels,m.d[i].map((v,j)=>
    m.meta[i].fields[j]&&!m.f[i][j]?'':m.f[i][j]||v)]));
  return m.identities.get(i);
}

function hxRuleAt_(m,i,j){const k=i+':'+j;if(!m.ruleInfo.has(k))m.ruleInfo.set(k,hxRuleInfo_(m.rules?.[i]?.[j]));return m.ruleInfo.get(k);}
function hxWeekSchema_(rows){if(!schemas_.has(rows))schemas_.set(rows,hxSchema_(rows,'training'));return schemas_.get(rows);}
// Input validation
function hxSecondsOf_(x){
  const a=String(x??'').trim().split(':');
  if(a.length<2||a.length>3||!a.every(v=>/^\d+$/.test(v))||+a[a.length-1]>=60||(a.length===3&&+a[1]>=60))return null;
  const s=a.reduce((n,v)=>n*60+Number(v),0);return Number.isFinite(s)?s:null;
}
function hxCoerce_(m,i,j,v){
  const f=m.meta[i].fields[j],rule=hxRuleAt_(m,i,j),old=m.v[i][j];
  if(f==='rir')throw Error('RIR is read-only.');
  if(f==='status'&&!['Not started',...END].includes(String(v)))throw Error('Invalid workout status.');
  if(v===null||v==='')return '';
  if(!['string','number','boolean'].includes(typeof v))throw Error('Invalid input.');
  if(typeof v==='string'&&(/^\s*=/.test(v)||v.length>5000))throw Error('Formulas or oversized input not allowed.');
  if(rule?.type==='checkbox'){
    if(typeof v!=='boolean')throw Error('Checkbox expects true or false.');return v?rule.checked:rule.unchecked;
  }
  if(rule?.type==='list'&&rule.strict&&!rule.options.includes(String(v)))throw Error('Invalid dropdown option.');
  if(rule?.type==='other'&&rule.strict&&!/^NUMBER_/.test(rule.criteria))throw Error('Edit this validated field in Sheets.');
  if(old instanceof Date&&f!=='time')throw Error('Edit this date in Sheets.');
  if(f==='quantity'){
    const a=String(v).trim();
    if(!/^\d[\d,]*(?:\.\d+)?(?:\s*(?:m|km|mi|miles?|meters?|metres?|ft|feet|foot|reps?))?$/i.test(a))throw Error('Enter distance or reps, e.g. 400 m, 2.5 mi, or 164 ft.');
    return /^\d+(?:\.\d+)?$/.test(a)?Number(a):a;
  }
  if(f==='time'){
    const s=hxSecondsOf_(v);if(s===null)throw Error('Use mm:ss or hh:mm:ss.');
    return /\[[hms]+\]|h{1,2}:|m{1,2}:s{1,2}/i.test(m.fmt[i][j])?s/86400:String(v).trim();
  }
  if(f==='number'||(rule?.type==='other'&&rule.strict&&/^NUMBER_/.test(rule.criteria))){
    const n=hxNumber_(v);if(n===null||n<0)throw Error('Enter a nonnegative number.');
    if(m.k==='bodyweight'&&f==='number'&&n<=0)throw Error('Bodyweight must be positive.');
    if(m.meta[i].role==='set'&&j===3&&!Number.isInteger(n))throw Error('Reps must be a whole number.');
    if(rule?.type==='other'&&rule.strict){
      const [a,b]=m.rules[i][j].getCriteriaValues().map(Number);
      const tests={NUMBER_BETWEEN:n>=a&&n<=b,NUMBER_NOT_BETWEEN:n<a||n>b,NUMBER_EQUAL_TO:n===a,
        NUMBER_NOT_EQUAL_TO:n!==a,NUMBER_GREATER_THAN:n>a,NUMBER_GREATER_THAN_OR_EQUAL_TO:n>=a,
        NUMBER_LESS_THAN:n<a,NUMBER_LESS_THAN_OR_EQUAL_TO:n<=a};
      if(!tests[rule.criteria])throw Error('Number does not satisfy sheet validation.');
    }
    return n;
  }
  return String(v);
}

function hxQuantity_(actual,target){
  const parse=x=>String(x??'').trim().match(/^(\d[\d,]*(?:\.\d+)?)\s*(km|mi|miles?|m|meters?|metres?|ft|feet|foot|reps?)?$/i);
  const a=parse(actual),b=parse(target);if(!a)return null;
  const n=hxNumber_(a[1]),u=String(a[2]||b?.[2]||'').toLowerCase(),inferred=!a[2]&&!!u;
  if(n===null||n<0)return null;
  if(/^rep/.test(u))return {n,unit:'reps',inferred};
  if(/^(mi|mile)/.test(u))return {n:n*1609.344,unit:'m',inferred};
  if(u==='km')return {n:n*1000,unit:'m',inferred};
  if(/^(ft|feet|foot)$/.test(u))return {n:n*.3048,unit:'m',inferred};
  if(/^m/.test(u))return {n,unit:'m',inferred};return null;
}
function hxLogMap_(){
  if(log_)return log_;
  const s=hxBook_().getSheetByName(LOG);
  if(!s)return (log_=new Map());
  if(s.getRange(1,1,1,LOG_HEAD.length).getDisplayValues()[0].join('|')!==LOG_HEAD.join('|'))
    throw Error(LOG+' has unexpected headers.');
  const result=new Map(),n=s.getLastRow();
  const hasDate=s.getMaxColumns()>LOG_HEAD.length&&s.getRange(1,10).getDisplayValue()===LOG_DATE_HEAD;
  const iso=v=>v instanceof Date?v.toISOString():String(v||'');
  if(n>1)s.getRange(2,1,n-1,LOG_HEAD.length+(hasDate?1:0)).getValues().forEach((r,i)=>{
    const date=hasDate?(r[9] instanceof Date?Utilities.formatDate(r[9],hxBook_().getSpreadsheetTimeZone(),'yyyy-MM-dd'):String(r[9]||'')):'';
    if(r[0])result.set(String(r[0]),{row:i+2,started:iso(r[5]),finished:iso(r[6]),
      seconds:r[7]===''?null:hxNumber_(r[7]),rir:r[8]===true||String(r[8]).toLowerCase()==='true',status:String(r[4]),date:hxValidLogDate_(date)?date:''});
  });
  return (log_=result);
}
function hxTargetRange_(x){
  const a=String(x??'').trim().match(/^(\d+)(?:\s*[-\u2013\u2014]\s*(\d+))?(?:\s*(?:reps?\s*)?(?:\/\s*(?:leg|side)|per\s+(?:leg|side)|each\s+(?:leg|side)))?$/i);
  return a?[+a[1],+(a[2]||a[1])]:null;
}
function hxE1rm_(reps,load){
  return reps!==null&&load!==null&&reps>0&&reps<=12&&load>0?Math.round(load*(1+reps/30)*10)/10:null;
}
function hxGroupKey_(day,name){return day+'|'+hxNorm_(name);}
function hxSetKey_(day,name,set){return hxGroupKey_(day,name)+'|'+String(set);}
// Strip only explicit workout-day suffixes, not meaningful exercise variations.
function hxExerciseName_(name){return String(name??'').replace(/\s*[\u2013\u2014-]\s*(?:Upper|Lower)\s+[AB]\s*$/i,'').trim();}
function hxExerciseKey_(name){return hxNorm_(hxExerciseName_(name));}
// Same-day actuals drive recommendations; lifetime bests still span all earlier training days.
function hxRecoveryWeek_(w){return [4,8,12,15,16].includes(hxLocalWeek_(w));}
function hxPreferredHistory_(entries,w){
  const prior=entries.filter(x=>x.week<w&&x.status!=='Skipped'&&x.status!=='Rest'&&!h74Protected_(x.week,x.day,x.name||x.exercise||'')).sort((a,b)=>b.week-a.week);
  return hxRecoveryWeek_(w)?prior:[...prior.filter(x=>!hxRecoveryWeek_(x.week)),...prior.filter(x=>hxRecoveryWeek_(x.week))];
}
function hxPrevious_(m){
  const w=hxWeek_(m.name),sets={},groups={},bests={},suggestions={};
  if(m.k!=='training'||!w)return {sets,groups,bests,suggestions};
  const history=new Map();
  const wanted=new Set(m.d.filter((r,i)=>m.meta[i].role==='set').map(r=>hxExerciseKey_(r[0])));
  const collect=(rows,meta,pw,status)=>{
    const sessions=new Map();
    rows.forEach((r,i)=>{
      const a=meta[i];if(a.role!=='set')return;
      const name=hxExerciseKey_(r[0]);if(!wanted.has(name))return;
      const k=hxGroupKey_(a.day,r[0]);
      if(!sessions.has(k))sessions.set(k,{name,week:pw,day:a.day,status:status.get(a.day)||'',rows:[]});
      sessions.get(k).rows.push({set:Number(r[1]),reps:hxNumber_(r[3]),load:hxNumber_(r[4]),target:hxTargetRange_(r[2])});
    });
    sessions.forEach(x=>{if(!history.has(x.name))history.set(x.name,[]);history.get(x.name).push(x);});
  };
  const priorWeeks=hxWeeks_().filter(s=>hxWeek_(s.getName())<w);hxLoadHistoryWeeks_(priorWeeks,hxSeasonOfWeek_(w));
  for(const s of priorWeeks){
    const pw=hxWeek_(s.getName()),rows=hxWeekRows_(s);
    collect(rows,hxWeekSchema_(rows),pw,new Map(hxSessions_(s,rows).map(x=>[x.day,x.status])));
  }
  collect(m.d,m.meta,w,new Map(hxSessions_(m.s,m.d).map(x=>[x.day,x.status])));
  const valid=x=>x.reps!==null&&x.reps>0&&x.load!==null&&x.load>=0;
  history.forEach(a=>{a.sort((x,y)=>y.week-x.week||DAYS.indexOf(y.day)-DAYS.indexOf(x.day));for(const x of a){x.validSets=new Map();for(const z of x.rows)if(valid(z)&&!x.validSets.has(z.set))x.validSets.set(z.set,z);x.best=Math.max(0,...x.rows.map(z=>hxE1rm_(z.reps,z.load)||0));}});
  const indexed=new Map();
  m.meta.forEach((a,i)=>{
    if(a.role!=='set')return;
    const r=m.d[i],g=hxGroupKey_(a.day,r[0]),name=hxExerciseKey_(r[0]);
    const cacheKey=a.day+'|'+name;
    if(!indexed.has(cacheKey)){
      const earlier=(history.get(name)||[]).filter(x=>x.week<w||x.week===w&&DAYS.indexOf(x.day)<DAYS.indexOf(a.day));
      const preferred=hxPreferredHistory_(earlier.filter(x=>x.day===a.day),w);
      const bySet=new Map();
      // Keep the newest available actual for each field; never replace it with a maximum.
      for(const x of preferred)for(const z of x.rows){
        if(!Number.isFinite(z.set))continue;
        const validLoad=z.load!==null&&z.load>=0,validReps=z.reps!==null&&z.reps>0&&Number.isInteger(z.reps);
        if(!validLoad&&!validReps)continue;
        let entry=bySet.get(z.set);
        if(!entry){entry={week:x.week,day:x.day};bySet.set(z.set,entry);}
        if(validLoad&&entry.load===undefined){entry.load=String(z.load);entry.loadWeek=x.week;}
        if(validReps&&entry.reps===undefined){entry.reps=String(z.reps);entry.repsWeek=x.week;}
      }
      indexed.set(cacheKey,{bySet,latest:preferred.find(x=>x.rows.some(z=>z.reps>0||z.load!==null&&z.load>=0)),best:Math.max(0,...earlier.map(x=>x.best))});
    }
    const info=indexed.get(cacheKey),old=info.bySet.get(Number(r[1]));if(old)sets[i+1]=old;
    const latest=info.latest;
    if(!Object.prototype.hasOwnProperty.call(groups,g)){
      if(latest){const logged=latest.rows.every(x=>valid(x)&&x.target);
        groups[g]={week:latest.week,day:latest.day,complete:logged,upper:logged&&latest.rows.every(x=>x.reps>=x.target[1]),below:latest.rows.some(x=>x.target&&x.reps!==null&&x.reps<x.target[0]),status:latest.status};}
    }
    const best=info.best;
    if(best>0)bests[g]=best;
  });
  return {sets,groups,bests,suggestions};
}

// One batched historical read per execution; no persistent server data cache.
function hxLoadWeeks_(selected=hxWeeks_()){
  const ss=selected.filter(s=>!quick_.has(s.getSheetId()));
  for(let offset=0;offset<ss.length;offset+=16){const chunk=ss.slice(offset,offset+16),v=Sheets.Spreadsheets.Values.batchGet(ID,{
    ranges:chunk.map(s=>"'"+s.getName().replace(/'/g,"''")+"'!A:F"),valueRenderOption:'FORMATTED_VALUE'
  }).valueRanges||[];if(v.length!==chunk.length)throw Error('Incomplete programme read. Retry.');
  chunk.forEach((s,i)=>quick_.set(s.getSheetId(),(v[i]?.values||[]).map(r=>Array.from({length:6},(_,j)=>String(r[j]??'')))));}
}
// Best-effort short-lived archive cache. Live saves/status checks NEVER use this cache.
// A revision key prevents an older concurrent read from repopulating a newer cache.
function hxArchiveRevision_(season){return PropertiesService.getScriptProperties().getProperty('HS_ARCHIVE_REV:'+ID+':'+season)||'0';}
function hxBumpArchive_(season){try{PropertiesService.getScriptProperties().setProperty('HS_ARCHIVE_REV:'+ID+':'+season,Utilities.getUuid());}catch(e){Logger.log('Archive cache revision unavailable: '+e.message);}}
function hxLoadHistoryWeeks_(selected,currentSeason){
  const active=selected.filter(s=>hxSeason_(s.getName())>=currentSeason),archived=selected.filter(s=>hxSeason_(s.getName())<currentSeason&&!quick_.has(s.getSheetId()));
  hxLoadWeeks_(active);
  if(!archived.length)return;
  try{
    const c=CacheService.getScriptCache(),revisions=new Map(),key=s=>{const n=hxSeason_(s.getName());if(!revisions.has(n))revisions.set(n,hxArchiveRevision_(n));return 'HS6:'+ID+':'+s.getSheetId()+':'+revisions.get(n);};
    for(let i=0;i<archived.length;i+=16){const chunk=archived.slice(i,i+16),keys=chunk.map(key),hit=hxFreshHistory_?{}:c.getAll(keys),miss=[];
      chunk.forEach((s,j)=>{let a=null;try{a=JSON.parse(hit[keys[j]]||'null');}catch(e){}if(Array.isArray(a)&&a.length)quick_.set(s.getSheetId(),a);else miss.push(s);});
      hxLoadWeeks_(miss);const values={};for(const s of miss){const v=JSON.stringify(quick_.get(s.getSheetId())||[]);if(v.length<24000)values[key(s)]=v;}if(Object.keys(values).length)c.putAll(values,120);
    }
  }catch(e){hxLoadWeeks_(archived);}
}
function hxWeekRows_(s){hxLoadWeeks_([s]);return quick_.get(s.getSheetId())||[];}

function hxSessions_(s,rows){return rows.flatMap((r,i)=>{
  const day=hxDayOf_(r[0]);return day?[{id:s.getSheetId(),week:hxWeek_(s.getName()),day,title:r[0],row:i+1,status:/PRE-RACE REST/i.test(r[0])?'Rest':r[5]||'Not started'}]:[];
});}
function hxSessionsAll_(season=null){const ss=hxWeeks_().filter(s=>season===null||hxSeason_(s.getName())===season);hxLoadWeeks_(ss);return ss.flatMap(s=>hxSessions_(s,hxWeekRows_(s)));}
function hxNext_(all,w=0,d=''){return all.find(x=>(x.week>Number(w)||(x.week===Number(w)&&DAYS.indexOf(x.day)>DAYS.indexOf(d)))&&!END.includes(x.status)&&x.status!=='Rest')||null;}
function hxStats_(all){const p=all.filter(x=>x.status!=='Rest'),n=p.filter(x=>['Complete','Modified'].includes(x.status)).length;return {completed:n,planned:p.length,completion:p.length?Math.round(n/p.length*1000)/10:0};}
const V3_HEAD=['Key','JSON','Updated UTC'], REQUEST_HEAD=['Request','Hash','UTC'];
function hxStore_(name,headers,create=false){
  if(stores_.has(name))return stores_.get(name);
  let s=hxBook_().getSheetByName(name);
  if(!s&&create){s=hxBook_().insertSheet(name);s.getRange(1,1,1,headers.length).setValues([headers]);s.hideSheet();tabs_=null;}
  if(!s||s.getRange(1,1,1,headers.length).getDisplayValues()[0].join('|')!==headers.join('|'))throw Error('Run setupV3; missing or unexpected headers in '+name);
  stores_.set(name,s);return s;
}
function setupV3(){
  if(typeof Sheets==='undefined')throw Error('Enable Google Sheets API under Services first.');
  const lock=LockService.getScriptLock();lock.waitLock(15000);
  try{hxStore_(LOG,LOG_HEAD,true);hxStore_(DATA,V3_HEAD,true);hxStore_(REQS,REQUEST_HEAD,true);SpreadsheetApp.flush();return hyroxBridgeTest();}finally{lock.releaseLock();}
}
function hxExtraMap_(){if(extraMap_)return extraMap_;const s=hxStore_(DATA,V3_HEAD),map=new Map(),n=s.getLastRow();if(n>1)s.getRange(2,1,n-1,2).getValues().forEach((r,i)=>{if(r[0])map.set(String(r[0]),{row:i+2,json:String(r[1]||'{}')});});return (extraMap_=map);}
function hxExtras_(m){const out={};if(m.k==='training'){const map=hxExtraMap_();DAYS.forEach(d=>out[d]=map.get(m.s.getSheetId()+':'+d)?.json||'{}');}return out;}
function hxSessionLogs_(m){
  const out={};if(m.k!=='training')return out;const logs=hxLogMap_();
  for(const x of hxSessions_(m.s,m.d)){const l=logs.get(x.id+':'+x.day);if(l)out[x.day]={seconds:l.seconds,started:l.started,finished:l.finished,status:x.status,date:l.date||''};}
  return out;
}
function hyroxReadSheet(id){
  const m=hxModel_(hxSheet_(id)),p=hxPrevious_(m),conditioning={},conditioningCandidates={},previousConditioning={};
  if(m.k==='training')for(const s of hxWeeks_().filter(s=>hxWeek_(s.getName())<hxWeek_(m.name)).reverse()){
    const rows=hxWeekRows_(s),meta=hxWeekSchema_(rows),extras=hxExtraMap_(),statuses=new Map(hxSessions_(s,rows).map(x=>[x.day,x.status]));rows.forEach((r,i)=>{
      if(!['run','station'].includes(meta[i].role))return;
      const q=hxQuantity_(r[2],r[1]),sec=hxSecondsOf_(r[3]),k=hxGroupKey_(meta[i].day,r[0]),week=hxWeek_(s.getName()),status=statuses.get(meta[i].day)||'';
      if(q&&q.n>0&&sec>0){const z=hxAdaptiveRow_(extras.get(s.getSheetId()+':'+meta[i].day)?.json,i);(conditioning[k]||(conditioning[k]=[])).push({week,quantity:q.n,unit:q.unit,seconds:sec,effort:r[4],actual:r[2],actualLoad:z?.actualLoad??null});}
      if(q?.n>0||sec>0)(conditioningCandidates[k]||(conditioningCandidates[k]=[])).push({week,status,name:r[0],quantity:q?.n>0?q.n:null,unit:q?.n>0?q.unit:null,seconds:sec>0?sec:null});
    });
  }
  if(m.k==='training')m.meta.forEach((a,i)=>{
    if(!['run','station'].includes(a.role))return;
    const k=hxGroupKey_(a.day,m.d[i][0]),w=hxWeek_(m.name),preferred=hxPreferredHistory_(conditioningCandidates[k]||[],w);
    const programme=hxQuantity_(m.d[i][1],m.d[i][1]);
    const compatible=x=>!programme||!x.unit||x.unit===programme.unit;
    const q=preferred.find(x=>x.quantity>0&&compatible(x)),t=preferred.find(x=>x.seconds>0&&compatible(x));
    if(q||t)previousConditioning[i+1]={quantity:q?.quantity??null,unit:q?.unit??null,quantityWeek:q?.week??null,seconds:t?.seconds??null,timeWeek:t?.week??null,timeQuantity:t?.quantity??null,timeUnit:t?.unit??null};
  });
  return {id:m.s.getSheetId(),name:m.name,kind:m.k,week:hxWeek_(m.name),season:hxSeason_(m.name),previousLoads:p.sets,previousSuggestions:p.suggestions,previousGroups:p.groups,priorBests:p.bests,conditioning,previousConditioning,extras:hxExtras_(m),sessionLogs:hxSessionLogs_(m),recommendedSeconds:m.k==='training'?Object.fromEntries(hxSessionDurations_(m.d,hxReferenceDurations_())):{},rows:m.d.map((r,i)=>{
    const a=m.meta[i];return {r:i+1,day:a.day,role:a.role,token:m.editable&&a.fields.some(Boolean)?hxToken_(m,i):null,identity:m.editable?hxIdentity_(m,i):null,cells:r.map((t,j)=>{const edit=hxAllowed_(m,i,j),v=m.v[i][j];return {c:j+1,t,raw:v instanceof Date?t:v,label:a.labels[j]||'',field:a.fields[j]||'',edit,rule:edit&&m.rules[i][j]?hxRuleAt_(m,i,j):null};})};
  })};
}
function hxInitial_(m,i,j){const v=m.v[i][j],f=m.meta[i].fields[j],rule=hxRuleAt_(m,i,j);if(rule?.type==='checkbox')return String(v)===String(rule.checked);return f==='time'||v instanceof Date?m.d[i][j]:typeof v==='number'?String(v):v;}
function hxSame_(a,b){return typeof a==='boolean'||typeof b==='boolean'?a===b:String(a??'')===String(b??'');}
function hxCell_(v){return v===''||v===null?{}:{userEnteredValue:typeof v==='number'?{numberValue:v}:typeof v==='boolean'?{boolValue:v}:{stringValue:String(v)}};}
function hxUpdate_(id,r,c,values){return {updateCells:{start:{sheetId:id,rowIndex:r-1,columnIndex:c-1},rows:values.map(row=>({values:row.map(hxCell_)})),fields:'userEnteredValue'}};}
function hxAppend_(id,row){return {appendCells:{sheetId:id,rows:[{values:row.map(hxCell_)}],fields:'userEnteredValue'}};}
// Merge independent session metadata edits without guessing which device wins.
function hxMergeExtras_(base,local,remote){
  try{
    const obj=s=>{const a=JSON.parse(s||'{}');if(!a||typeof a!=='object'||Array.isArray(a))throw Error('Invalid session data');return a;};
    const sorted=x=>Array.isArray(x)?x.map(sorted):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,sorted(x[k])])):x;
    const eq=(a,b)=>JSON.stringify(sorted(a))===JSON.stringify(sorted(b));
    const rec=(b,l,r,depth)=>{
      const entries=[];
      for(const k of new Set([...Object.keys(r),...Object.keys(l),...Object.keys(b)])){
        const x=b[k],y=l[k],z=r[k];let v;
        if(eq(y,z)||eq(x,y))v=z;else if(eq(x,z))v=y;
        else if(depth===0&&['manualChecks','h74Unchecked','h74AppValues'].includes(k)&&[x,y,z].every(a=>a&&typeof a==='object'&&!Array.isArray(a)))v=rec(x,y,z,1);
        else throw Error('Conflicting session metadata: '+k);
        if(v!==undefined)entries.push([k,v]);
      }
      return Object.fromEntries(entries);
    };
    const b=obj(base),l=obj(local),r=obj(remote),merged=rec(b,l,r,0);
    // Retain the server's exact serialization when the content is already saved.
    return {ok:true,value:eq(merged,r)?String(remote||'{}'):JSON.stringify(merged)};
  }catch(e){return {ok:false,error:e.message};}
}
// Adaptive prescriptions are keyed by sheet row and immutable source identity. No worksheet target is edited.
function hxAdaptiveValid_(p,m,day){
  const obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x),numeric=x=>x==null||typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1000000;
  const target=(x,role)=>obj(x)&&['set','m','reps',''].includes(x.unit)&&['reps','load','qty','timeSeconds'].every(k=>numeric(x[k]))&&(x.timeSeconds==null||Number.isInteger(x.timeSeconds)&&x.timeSeconds>0)&&(x.timeSource===undefined||typeof x.timeSource==='string'&&x.timeSource.length<=100)&&(x.repUnit===undefined||['reps','sec'].includes(x.repUnit))&&(x.reps==null||Number.isInteger(x.reps))&&(x.range===undefined||Array.isArray(x.range)&&x.range.length<=2&&x.range.every(n=>Number.isInteger(n)&&n>0))&&(x.label===undefined||typeof x.label==='string'&&x.label.length<=80)&&(x.protected===undefined||typeof x.protected==='boolean')&&(role==='set'?x.unit==='set':x.unit!=='set');
  if(!obj(p)||p.version!==1||!['original','harder','scale'].includes(p.mode)||!['balanced','endurance','strength','volume','hell','scale'].includes(p.category)||(p.enduranceFocus!==undefined&&!['distance','time'].includes(p.enduranceFocus))||!obj(p.rows)||Object.keys(p.rows).length>200)throw Error('Invalid adaptive workout.');
  for(const [key,z] of Object.entries(p.rows)){
    const i=Number(key)-1,a=m.meta[i];
    if(!/^\d{1,6}$/.test(key)||!a||a.day!==day||!['set','run','station'].includes(a.role)||!obj(z)||z.identity!==hxIdentity_(m,i)||typeof z.active!=='boolean'||!target(z.base,a.role)||!target(z.target,a.role)||z.base.unit!==z.target.unit||typeof z.reason!=='string'||z.reason.length>240||z.mode!==undefined&&!['harder','scale','original'].includes(z.mode)||!numeric(z.actualLoad)||a.role==='set'&&z.actualLoad!=null)throw Error('Invalid or stale adaptive target for row '+key+'. Reload workout.');
  }
  if(p.bonus!==undefined){const b=p.bonus;if(!obj(b)||day!=='Saturday'||!m.meta.some((a,i)=>a.day===day&&a.role==='station'&&m.d[i][0]===b.name&&/^(?:SkiErg|RowErg)$/i.test(b.name))||b.unit!=='m'||!(typeof b.qty==='number'&&b.qty>0&&b.qty<=100)||typeof b.active!=='boolean'||typeof b.complete!=='boolean'||typeof b.actual!=='string'||b.actual.length>20||typeof b.time!=='string'||b.time.length>16||b.complete&&(!(hxNumber_(b.actual)>0)||!(hxSecondsOf_(b.time)>0)))throw Error('Invalid optional bonus station.');}
}
function hxAdaptiveFrom_(raw){try{const x=JSON.parse(raw||'{}').adaptive;return x?.version===1?x:null;}catch(e){return null;}}
function hxAdaptiveRow_(raw,i){return hxAdaptiveFrom_(raw)?.rows?.[i+1]||null;}
function hxAdaptiveSummary_(p){if(!p)return null;const rows=Object.values(p.rows||{}).filter(z=>z.active&&['reps','load','qty','timeSeconds'].some(k=>z.base?.[k]!==z.target?.[k])),modes=new Set(rows.map(z=>z.mode||p.mode));if(p.bonus?.active)modes.add('harder');return {changed:rows.length+(p.bonus?.active?1:0),label:modes.size>1?'Mixed difficulty':modes.has('scale')?'Scaled':modes.has('harder')?'Harder':'Original',category:p.category,bonus:p.bonus?.active?{name:p.bonus.name,qty:p.bonus.qty,actual:p.bonus.actual,time:p.bonus.time,complete:p.bonus.complete}:null};}
function hxExtraValid_(raw,m,day){
  if(typeof raw!=='string'||raw.length>24000)throw Error('Session notes/tools data too large.');
  const a=JSON.parse(raw),groups=new Set(m.meta.flatMap((x,i)=>x.day===day&&x.role==='set'?[m.d[i][0]]:[]));
  if(!a||typeof a!=='object'||Array.isArray(a))throw Error('Invalid session data.');
  const notes=a.notes||{},pairs=a.pairs||[],sets=a.sets||[],laps=a.laps||[];
  if(Object.entries(notes).some(([k,v])=>!groups.has(k)||typeof v!=='string'||v.length>500))throw Error('Invalid exercise note.');
  if(!Array.isArray(pairs)||pairs.length>30||pairs.some(p=>!Array.isArray(p)||p.length!==2||p[0]===p[1]||!p.every(k=>groups.has(k))))throw Error('Invalid superset.');
  if(!Array.isArray(sets)||sets.length>80||sets.some(x=>!groups.has(x.group)||!['warmup','extra'].includes(x.kind)||typeof x.id!=='string'||x.id.length>100||!Number.isInteger(x.reps)||x.reps<1||!Number.isFinite(x.load)||x.load<0))throw Error('Invalid extra/warm-up set.');
  if(!Array.isArray(laps)||laps.length>100||laps.some(x=>!Number.isFinite(x.seconds)||x.seconds<=0||x.seconds>86400||typeof x.label!=='string'||x.label.length>100))throw Error('Invalid lap.');
  if(a.manualChecks!==undefined){const x=a.manualChecks;if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).length>200||Object.entries(x).some(([k,v])=>!/^\d{1,6}:[^\r\n]{1,500}$/.test(k)||typeof v!=='boolean'))throw Error('Invalid set completion data.');}
  if(a.exerciseOrder!==undefined){const x=a.exerciseOrder;if(!Array.isArray(x)||x.length>100||new Set(x).size!==x.length||x.some(k=>typeof k!=='string'||k.length>500||! /^(?:exercise:.+|station:\d+|sled:block)$/.test(k)))throw Error('Invalid exercise order.');}
  if(a.sessionStarted!==undefined&&typeof a.sessionStarted!=='boolean')throw Error('Invalid session activity marker.');
  // V7.2: timer is optional for older sessions; validate the full clock as one atomic metadata value.
  if(a.sessionClock!==undefined){
    const c=a.sessionClock, stamp=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
    if(!c||typeof c!=='object'||Array.isArray(c)||Object.keys(c).some(k=>!['startedAt','elapsed','runningSince','autoStartConsumed'].includes(k))||!Number.isFinite(c.elapsed)||c.elapsed<0||c.elapsed>86400||!stamp(c.startedAt)||!stamp(c.runningSince)||c.runningSince&&(!c.startedAt||c.runningSince<c.startedAt)||c.elapsed>0&&!c.startedAt||typeof c.autoStartConsumed!=='boolean')throw Error('Invalid workout timer.');
    if(a.sessionStarted!==undefined&&a.sessionStarted!==!!(c.startedAt||c.runningSince||c.elapsed))throw Error('Inconsistent workout timer activity.');
  }
  for(const k of ['h74Unchecked','h74AppValues'])if(a[k]!==undefined&&(!a[k]||typeof a[k]!=='object'||Array.isArray(a[k])||Object.keys(a[k]).length>200||Object.values(a[k]).some(v=>typeof v!=='string'||v.length>300)))throw Error('Invalid completion snapshots.');
  if(a.adaptive!==undefined)hxAdaptiveValid_(a.adaptive,m,day);
  return JSON.stringify(a);
}
// Canonical request receipts are stable across object-property reordering in Apps Script RPC.
// Older receipts remain readable; an uncertain legacy receipt is reconciled by the client.
function hxCanonicalRequest_(x){
  if(Array.isArray(x))return x.map(hxCanonicalRequest_);
  if(x&&typeof x==='object')return Object.fromEntries(Object.keys(x).sort().map(k=>[k,hxCanonicalRequest_(x[k])]));
  return x;
}
function hxRequestHash_(p){return 'v2:'+hxHash_(hxCanonicalRequest_(p));}
function hxReceiptResult_(stored,p,canonical){
  if(stored===canonical||(!String(stored).startsWith('v2:')&&stored===hxHash_(p)))return {ok:true,duplicate:true};
  // A receipt exists but we cannot prove identical payloads. Never write/replay here.
  return {ok:false,requestMismatch:true};
}
// Validate every cell and metadata revision before the single atomic commit.
function hxSave_(p){
  if(!p||typeof p.request!=='string'||!/^[a-zA-Z0-9_-]{10,100}$/.test(p.request)||!Array.isArray(p.changes)||p.changes.length>100)throw Error('Invalid save request.');
  const lock=LockService.getScriptLock();lock.waitLock(15000);
  try{
    const ledger=hxStore_(REQS,REQUEST_HEAD),hash=hxRequestHash_(p),last=ledger.getLastRow(),old=last>1?ledger.getRange(2,1,last-1,1).createTextFinder(p.request).matchEntireCell(true).findNext():null;
    if(old)return hxReceiptResult_(String(ledger.getRange(old.getRow(),2).getValue()),p,hash);
    const m=hxModel_(hxSheet_(p.id),p.changes),seen=new Set(),items=[],conflicts=[],requests=[];
    if(!m.editable||m.k==='training'&&!DAYS.includes(p.day))throw Error('Invalid worksheet/day.');
    for(const ch of p.changes){
      const i=Number(ch.r)-1,j=Number(ch.c)-1,k=i+':'+j;
      if(!Number.isInteger(i)||!Number.isInteger(j)||i<0||j<0||i>=m.nr||j>=m.nc||seen.has(k)||!hxAllowed_(m,i,j)||m.k==='training'&&m.meta[i].day!==p.day)throw Error('Protected or invalid cell '+k);
      seen.add(k);const identity=hxIdentity_(m,i),current=hxInitial_(m,i,j),token=hxToken_(m,i),v=hxCoerce_(m,i,j,ch.value);
      if(ch.identity!==identity||(!hxSame_(current,ch.base)&&!hxSame_(current,ch.value))){
        conflicts.push({...ch,current,identity:ch.identity,token,structural:ch.identity!==identity});continue;
      }
      if(!m.s.getRange(i+1,j+1).canEdit())throw Error('Protected range.');
      items.push({r:i+1,c:j+1,value:v,display:m.meta[i].fields[j]==='time'?String(ch.value):v,field:m.meta[i].fields[j]});
    }
    let extraJson=null,extraOld=null;
    if(p.extra){
      if(m.k!=='training')throw Error('Session data only belongs to a workout.');
      extraJson=hxExtraValid_(p.extra.value,m,p.day);extraOld=hxExtraMap_().get(p.id+':'+p.day);
      const current=extraOld?.json||'{}';
      const merged=hxMergeExtras_(p.extra.base,extraJson,current);
      if(!merged.ok)conflicts.push({extra:true,current,value:extraJson});
      else extraJson=hxExtraValid_(merged.value,m,p.day);
    }
    if(conflicts.length)return {ok:false,conflicts};
    items.forEach(x=>requests.push(hxUpdate_(Number(p.id),x.r,x.c,[[x.value]])));
    const now=new Date().toISOString();
    if(extraJson!==null){const s=hxStore_(DATA,V3_HEAD),r=[p.id+':'+p.day,extraJson,now];requests.push(extraOld?hxUpdate_(s.getSheetId(),extraOld.row,1,[r]):hxAppend_(s.getSheetId(),r));}
    const status=items.find(x=>x.field==='status');
    if(status&&(END.includes(status.value)||hxLogMap_().has(p.id+':'+p.day))){
      const s=hxStore_(LOG,LOG_HEAD),k=p.id+':'+p.day,old=hxLogMap_().get(k),secs=Number(p.info?.seconds),start=Number(p.info?.startedAt),valid=secs>0&&secs<=86400&&Number.isFinite(secs)&&start>0&&start<=Date.now();
      const r=[k,hxWeek_(m.name),p.day,m.d[status.r-1][0],status.value,old?.started||(valid?new Date(start).toISOString():''),old?.finished||now,old?.seconds??(valid?Math.round(secs):''),old?.rir===true];
      requests.push(old?hxUpdate_(s.getSheetId(),old.row,1,[r]):hxAppend_(s.getSheetId(),r));
    }
    // Request receipt is committed atomically with the workout and its metadata.
    if(h74Ready_()){const audit=h74Table_('Change History');if(extraJson!==null&&extraJson!==(extraOld?.json||'{}'))requests.push(hxAppend_(audit.getSheetId(),[now,'Web app',DATA,p.id+':'+p.day,JSON.stringify(extraOld?.json||'{}'),JSON.stringify(extraJson)]));for(const x of items){const old=hxInitial_(m,x.r-1,x.c-1);if(!hxSame_(old,x.display))requests.push(hxAppend_(audit.getSheetId(),[now,'Web app',m.name,x.r+':'+x.c,JSON.stringify(old),JSON.stringify(x.display)]));}}
    requests.push(hxAppend_(ledger.getSheetId(),[p.request,hash,now]));
    Sheets.Spreadsheets.batchUpdate({requests},ID);quick_.clear();log_=null;extraMap_=null;if(m.k==='training')hxBumpArchive_(hxSeason_(m.name));
    return {ok:true,items,extra:extraJson,savedAt:now};
  }finally{lock.releaseLock();}
}
// Recommended duration is a display hint, never an actual logged result.
function hxRecommendedDuration_(v){
  const m=String(v??'').trim().match(/^(?:SESSION\s+)?(\d{1,4})(?:\s*[-\u2013\u2014]\s*(\d{1,4}))?\s*(?:min(?:ute)?s?)\b/i);
  if(!m)return null;
  const n=Math.max(Number(m[1]),Number(m[2]||m[1]));
  return n>0&&n<=1440?n*60:null;
}
function hxReferenceDurations_(){
  const out=new Map(),s=hxTabs_().find(s=>hxVisible_(s)&&hxKind_(s.getName())==='reference');
  if(!s)return out;
  const n=Math.min(s.getLastRow(),24);
  if(n<1||s.getMaxColumns()<3)return out;
  let split=false;
  for(const r of s.getRange(1,1,n,3).getDisplayValues()){
    if(/^WEEKLY SPLIT$/i.test(String(r[0]||'').trim())){split=true;continue;}
    if(!split)continue;
    if(/^SET LOGGING$/i.test(String(r[0]||'').trim()))break;
    const day=DAYS.find(d=>new RegExp('\\b'+d+'\\b','i').test(String(r[0]||'')));
    const seconds=hxRecommendedDuration_(r[2]);
    if(day&&seconds!==null&&!out.has(day))out.set(day,seconds);
  }
  return out;
}
function hxSessionDurations_(rows,reference){
  const out=new Map();let day='',rest=false;
  for(const r of rows){
    const first=String(r[0]||'').trim(),next=hxDayOf_(first);
    if(next){day=next;rest=/PRE-RACE REST/i.test(first)||String(r[5]||'')==='Rest';out.set(day,rest?null:(reference.get(day)??null));continue;}
    if(!day||rest||!/^SESSION\s+\d/i.test(first))continue;
    const seconds=hxRecommendedDuration_(first);
    if(seconds!==null)out.set(day,seconds);
  }
  return out;
}
function hyroxAnalytics(){
  const history=[],strength=[],conditioning=[],weights=[],laps=[],logs=hxLogMap_(),extras=hxExtraMap_(),reference=hxReferenceDurations_();
  const allWeeks=hxWeeks_();hxLoadHistoryWeeks_(allWeeks,Math.max(...allWeeks.map(s=>hxSeason_(s.getName()))));
  for(const s of allWeeks){
    const w=hxWeek_(s.getName()),rows=hxWeekRows_(s),meta=hxWeekSchema_(rows),durations=hxSessionDurations_(rows,reference);
    hxSessions_(s,rows).forEach(x=>{const l=logs.get(x.id+':'+x.day),a=l||null;history.push({...x,recommendedSeconds:durations.get(x.day)??null,started:a?.started||'',finished:a?.finished||'',seconds:a?.seconds??null,date:a?.date||'',logExists:!!l,logStatus:l?.status||'',adaptive:hxAdaptiveSummary_(hxAdaptiveFrom_(extras.get(x.id+':'+x.day)?.json))});const z=extras.get(x.id+':'+x.day);if(z){try{const e=JSON.parse(z.json);(e.laps||[]).forEach(l=>{if(Number.isFinite(l.seconds)&&l.seconds>0)laps.push({week:w,day:x.day,label:l.label,seconds:l.seconds});});}catch(err){Logger.log('Invalid session extras: '+x.id+':'+x.day);}}});
    rows.forEach((r,i)=>{const a=meta[i];if(a.role==='set'){
      const reps=hxNumber_(r[3]),load=hxNumber_(r[4]);if(reps>0&&load!==null&&load>=0)strength.push({week:w,day:a.day,name:r[0],set:Number(r[1]),reps,load,e1rm:hxE1rm_(reps,load)});
    }else if(['run','station'].includes(a.role)){const q=hxQuantity_(r[2],r[1]),seconds=hxSecondsOf_(r[3]);if(q&&q.n>0&&seconds>0){const z=hxAdaptiveRow_(extras.get(s.getSheetId()+':'+a.day)?.json,i);conditioning.push({week:w,day:a.day,name:r[0],type:a.role==='run'||/^RUN \d+$/i.test(r[0])?'run':'station',quantity:q.n,unit:q.unit,inferred:q.inferred,seconds,effort:r[4]||'',actual:r[2],actualLoad:z?.actualLoad??null});}}});
  }
  for(const b of hxTabs_().filter(s=>hxVisible_(s)&&hxKind_(s.getName())==='bodyweight'))b.getRange(1,1,b.getLastRow(),4).getDisplayValues().forEach(r=>{if(/^Week \d{2}$/.test(r[0])&&hxNumber_(r[1])>0)weights.push({week:(hxSeason_(b.getName())-1)*16+Number(r[0].slice(-2)),weight:hxNumber_(r[1])});});
  return {history,strength,conditioning,weights,laps};
}
function hyroxV3(version,op,p={}){
  const start=Date.now();if(version!==VERSION)throw Error('Frontend/backend version mismatch. Redeploy both V3.0 files.');if(typeof Sheets==='undefined')throw Error('Enable Google Sheets API in Services.');
  let result;
  h742ReadOnly_=['boot','next','read','v742poll','analytics','v74stats','v74diagnostics','v74today','v74audit','v752weighin'].includes(op);
  if(op==='boot'||op==='next'){
    result=hxSeasonBoot_(p);result.weighin=v752SafeSnapshot_(result.season);if(result.model&&h74Ready_()){result.model.v74=h74Data_(result.model.id);result.model.v74.replacementHistory=h74ReplacementHistory_(result.model.week);}
  }else if(op==='read'||op==='v742poll'){
    hxFreshHistory_=true;const s=hxSheet_(p.id),signature=h742Probe_(s);
    if(op==='v742poll'&&typeof p.signature==='string'&&p.signature===signature){result={unchanged:true,signature};}
    else{const model=hyroxReadSheet(p.id);if(model.kind==='training'&&h74Ready_()){model.v74=h74Data_(p.id);model.v74.replacementHistory=h74ReplacementHistory_(model.week);}model.v742Signature=signature;result=op==='read'?model:{unchanged:false,model,signature};}
  }
  else if(op==='analytics'){hxFreshHistory_=true;result=hyroxAnalytics();if(h74Ready_())h74Analytics_(result);}
  else if(op==='save')result=hxSave_(p);
  else if(op==='editLog')result=hxEditLog_(p);
  else if(op==='createSeason'){result=hxCreateSeason_(p);if(h74Ready_())setupV74();}
  else if(op==='v74write')result=h74Write_(p);
  else if(op==='v75sync')result=h75Sync_(p);
  else if(op==='v752weighin')result=v752SafeSnapshot_(Number(p.season));
  else if(op==='v752weightlog')result=v752Log_(p);
  else if(op==='v74stats')result=h74Stats_(Number(p.season));
  else if(op==='v74diagnostics')result=h74Diagnostics_(p.id);
  else if(op==='v74repair')result=h74Repair_(p.id);
  else if(op==='v74today')result=h74Today_(Number(p.season));
  else if(op==='v74audit')result=h74Rows_('Change History').slice(-30).reverse();
  else if(op==='v74undo')result=h74Undo_(p);
  else throw Error('Unknown action.');
  return {version:VERSION,release:APP_RELEASE,result,ms:Date.now()-start};
}
function hyroxBridgeTest(){const all=hxSessionsAll_();const out={version:VERSION,stats:hxStats_(all),next:hxNext_(all),setup:[LOG,DATA,REQS].every(n=>!!hxBook_().getSheetByName(n))};Logger.log(JSON.stringify(out));return out;}
// Optional: run enableHyroxBackups manually to create daily copies (keep seven).
function enableHyroxBackups(){if(!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='hyroxBackupDaily'))ScriptApp.newTrigger('hyroxBackupDaily').timeBased().everyDays(1).atHour(3).create();hyroxBackupDaily();}
function disableHyroxBackups(){ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='hyroxBackupDaily').forEach(t=>ScriptApp.deleteTrigger(t));}
function hyroxBackupDaily(){const lock=LockService.getScriptLock();lock.waitLock(15000);try{const prop=PropertiesService.getScriptProperties(),ids=JSON.parse(prop.getProperty('HYROX_BACKUPS')||'[]'),f=DriveApp.getFileById(ID).makeCopy('HYROX Backup '+new Date().toISOString());ids.push(f.getId());prop.setProperty('HYROX_BACKUPS',JSON.stringify(ids));while(ids.length>7){const id=ids[0];try{DriveApp.getFileById(id).setTrashed(true);}catch(e){Logger.log(e.message);break;}ids.shift();prop.setProperty('HYROX_BACKUPS',JSON.stringify(ids));}}finally{lock.releaseLock();}}

// Calendar-date metadata is intentionally separate from the original UTC timestamps.
function hxValidLogDate_(v){
  if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||Number(v.slice(0,4))<1900)return false;
  const d=new Date(v+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;
}
function hxLogGrid_(){
  // Direct Sheets API read: avoid SpreadsheetApp's same-execution read cache after a write.
  const r=Sheets.Spreadsheets.Values.get(ID,"'"+LOG.replace(/'/g,"''")+"'!A:J",{valueRenderOption:'UNFORMATTED_VALUE'}).values||[];
  if((r[0]||[]).slice(0,9).join('|')!==LOG_HEAD.join('|'))throw Error('Unexpected session log headers. No changes made.');
  const header=String(r[0]?.[9]||'');
  if(header!==LOG_DATE_HEAD&&(header||r.slice(1).some(a=>a[9]!==undefined&&a[9]!=='')))throw Error('Session log column J is already in use. No changes made.');
  return {rows:r,hasDate:header===LOG_DATE_HEAD};
}
function hxLogEditRecord_(g,key){
  const matches=g.rows.flatMap((r,i)=>i>0&&String(r[0])===key?[{r,i}]:[]);
  if(matches.length>1)throw Error('Duplicate session log entries. Resolve them before editing.');
  if(!matches.length)return null;
  const {r,i}=matches[0],date=g.hasDate?(typeof r[9]==='number'?new Date(Date.UTC(1899,11,30)+Math.round(r[9])*86400000).toISOString().slice(0,10):String(r[9]||'')):'';
  return {row:i+1,status:String(r[4]||''),started:String(r[5]||''),finished:String(r[6]||''),seconds:r[7]===undefined||r[7]===''?null:hxNumber_(r[7]),date:hxValidLogDate_(date)?date:''};
}
function hxEditLog_(p){
  if(!p||!DAYS.includes(p.day)||!Number.isInteger(Number(p.id))||!hxValidLogDate_(p.date)||!(p.seconds===null||Number.isInteger(p.seconds)&&p.seconds>0&&p.seconds<=86400))throw Error('Enter a valid date and an elapsed time up to 24 hours.');
  const lock=LockService.getScriptLock();lock.waitLock(15000);
  try{
    const s=hxSheet_(p.id),session=hxSessions_(s,hxWeekRows_(s)).find(x=>x.day===p.day);
    if(!session||!END.includes(session.status))throw Error('Mark the workout Complete, Modified or Skipped before editing its log.');
    const log=hxStore_(LOG,LOG_HEAD),key=s.getSheetId()+':'+p.day,grid=hxLogGrid_(),old=hxLogEditRecord_(grid,key);
    
    if(p.status!==session.status)throw Error('Workout status changed. Reload the Log and try again.');
    const same=old&&old.date===p.date&&old.seconds===p.seconds;
    const base=p.base||{};
    if(!same&&(base.exists!==!!old||String(base.date||'')!==(old?.date||'')||(base.seconds??null)!==(old?.seconds??null)))throw Error('This log was updated elsewhere. Reload the Log before editing.');
    const result=l=>({...session,started:l.started,finished:l.finished,seconds:l.seconds,date:l.date,logExists:true,logStatus:session.status});
    if(same)return {ok:true,entry:result(old),unchanged:true};
    const requests=[];
    if(log.getMaxColumns()<10)requests.push({appendDimension:{sheetId:log.getSheetId(),dimension:'COLUMNS',length:10-log.getMaxColumns()}});
    if(!grid.hasDate)requests.push(hxUpdate_(log.getSheetId(),1,10,[[LOG_DATE_HEAD]]));
    if(old){
      // Do not rewrite the timestamps, original status, RIR flag or any workout cell.
      requests.push(hxUpdate_(log.getSheetId(),old.row,5,[[session.status]]),hxUpdate_(log.getSheetId(),old.row,8,[[p.seconds]]),hxUpdate_(log.getSheetId(),old.row,10,[[p.date]]));
    }else{
      // A manually logged completed workout may not have a session-log row yet.
      requests.push(hxAppend_(log.getSheetId(),[key,session.week,session.day,session.title,session.status,'','',p.seconds,false,p.date]));
    }
    Sheets.Spreadsheets.batchUpdate({requests},ID);log_=null;
    const saved=hxLogEditRecord_(hxLogGrid_(),key);
    if(!saved||saved.date!==p.date||saved.seconds!==p.seconds)throw Error('Log write could not be confirmed. Reload the Log before retrying.');
    return {ok:true,entry:result(saved)};
  }finally{lock.releaseLock();}
}
// V6.0: Season registry is derived from validated worksheet names and stable IDs.
function hxHasSessionActivity_(raw){try{const a=JSON.parse(raw||'{}');return !!(a?.sessionStarted===true||Object.values(a?.manualChecks||{}).some(v=>v===true)||a?.adaptive?.bonus?.complete===true);}catch(e){return false;}}
function hxSeasonBoot_(p={}){
  const book=hyroxListSheets(),latest=book.seasons.at(-1).number,season=p.season==null?latest:Number(p.season);
  if(!book.seasons.some(x=>x.number===season))throw Error('Season unavailable. Reload the app.');
  const extras=hxExtraMap_(),all=hxSessionsAll_(season).map(x=>({...x,hasActivity:!END.includes(x.status)&&x.status!=='Rest'&&hxHasSessionActivity_(extras.get(x.id+':'+x.day)?.json)})),next=hxNext_(all,p.week||0,p.day||'');
  return {book,season,latestSeason:latest,finished:all.length>0&&all.every(x=>END.includes(x.status)||x.status==='Rest'),stats:hxStats_(all),sessions:all,next,model:next&&!p.summaryOnly?hyroxReadSheet(next.id):null};
}
// Clone only the first season's programme structure. No original cell or log is modified.
// One atomic Sheets API batch creates all 17 sheets and clears the copied actuals.
function hxSeasonRequests_(number,templates,used){
  const requests=[];for(const t of templates){
    let id;do{id=1+Math.floor(Math.random()*2000000000);}while(used.has(id));used.add(id);
    const title=hxSeasonTitle_(number)+' - '+(t.kind==='training'?'Week '+String(t.week).padStart(2,'0'):'Bodyweight');
    requests.push({duplicateSheet:{sourceSheetId:t.id,newSheetId:id,newSheetName:title}});
    // Contiguous runs of like columns become one update; formatting/validation remain intact.
    const blocks=[];const add=(r,c,values)=>{const last=blocks.at(-1);if(last&&last.c===c&&last.values[0].length===values.length&&last.r+last.values.length===r)last.values.push(values);else blocks.push({r,c,values:[values]});};
    t.meta.forEach((a,i)=>{
      let c=0,v=[];if(a.role==='status'){c=6;v=['Not started'];}
      else if(a.role==='set'){c=4;v=['',''];}
      else if(a.role==='run'||a.role==='station'){c=3;v=['',''];}
      else if(a.role==='weight'){if(t.formulas[i]?.[1]||t.formulas[i]?.[3])throw Error('Unexpected weigh-in formula. No season created.');add(i+1,2,['']);add(i+1,4,['']);return;}
      if(c){if(v.some((_,j)=>t.formulas[i]?.[c+j-1]))throw Error('Unexpected formula in a logging cell. No season created.');add(i+1,c,v);}
    });
    for(const x of blocks)requests.push(hxUpdate_(id,x.r,x.c,x.values));
  }return requests;
}
function hxCreateSeason_(p){
  const source=Number(p?.from),target=source+1;if(!Number.isInteger(source)||source<1)throw Error('Invalid season request.');
  const lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    tabs_=null;quick_.clear();const catalog=hxSeasonCatalog_(),latest=catalog.at(-1).number;
    // A repeated request after a committed create is read-only and returns the same season.
    if(catalog.some(s=>s.number===target))return hxSeasonBoot_({season:target,summaryOnly:true});
    if(source!==latest)throw Error('Only the latest season can be continued. Reload the app.');
    const sessions=hxSessionsAll_(source);if(!sessions.length||sessions.some(x=>!END.includes(x.status)&&x.status!=='Rest'))throw Error('Finish, modify or skip each remaining workout before starting the next season.');
    const sheets=hxTabs_().filter(s=>hxVisible_(s)&&hxSeason_(s.getName())===1&&['training','bodyweight'].includes(hxKind_(s.getName())));
    const templates=sheets.map(s=>{const k=hxKind_(s.getName()),range=s.getRange(1,1,s.getLastRow(),s.getLastColumn()),d=range.getDisplayValues(),meta=hxSchema_(d,k);if(k==='training'&&meta.filter(x=>x.role==='status'||x.role==='rest').length!==5||k==='bodyweight'&&meta.filter(x=>x.role==='weight').length!==16)throw Error('Unexpected template layout: '+s.getName());return {id:s.getSheetId(),kind:k,week:hxWeek_(s.getName()),meta,formulas:range.getFormulas()};});
    const requests=hxSeasonRequests_(target,templates,new Set(hxTabs_().map(s=>s.getSheetId())));
    const cells=hxTabs_().reduce((n,s)=>n+s.getMaxRows()*s.getMaxColumns(),0)+sheets.reduce((n,s)=>n+s.getMaxRows()*s.getMaxColumns(),0);if(cells>10000000)throw Error('Workbook cell capacity reached. Archive older seasons before continuing.');
    Sheets.Spreadsheets.batchUpdate({requests},ID);
    // Return just the target number; browser reboots in a fresh execution, avoiding stale SpreadsheetApp reads.
    tabs_=null;quick_.clear();return {created:true,season:target};
  }finally{lock.releaseLock();}
}
// V7.4: additive, spreadsheet-backed training adjustments. Original programme cells stay intact.
const H74={
 'Exercise Library':['Exercise','Mode','Default target','Conservative start','Cue'],
 'Exercise Alternatives':['Original exercise','Alternative','Mode','Target override','Quality'],
 'Exercise Swaps':['Key','Sheet ID','Week','Origin day','Origin row','Origin identity','Original exercise','Destination day','Performed exercise','Mode','Target','Actual A','Actual B','Completed','Notes','Performed UTC'],
 'Carryover Exercises':['Key','Sheet ID','Week','Origin day','Origin row','Origin identity','Original exercise','Destination day','Performed exercise','Mode','Target','Actual A','Actual B','Completed','Notes','Performed UTC'],
 'Swap Preferences':['Key','Original exercise','Preferred exercise'],
 'Session Modifications':['Key','Sheet ID','Week','Day','Exercise','Reasons','Severity','Progression','Notes','Readiness'],
 'Movement Restrictions':['Key','Exercise','Active','Notes'],
 'Season Goals':['Season','Realistic target','Acceptable threshold','Start Monday'],
 'Change History':['UTC','Source','Sheet','Key / range','Before JSON','After JSON'],
 'Substitution Results':['Key','Week','Origin day','Performed exercise','Mode','Actual A','Actual B','Completed','Performed UTC']
};
const H74_REASONS=['Tired','Injured','Illness','Equipment','Time constraint','Performance','Other'];
const H74_DAYS=[...DAYS,'Sunday'];
let h74Tables_={};
let h742ReadOnly_=false,h742ReadyCache_;const h742RowsCache_=new Map();
function h74Table_(name,create=false){
 if(!H74[name])throw Error('Unknown V7.4 table.');
 if(h74Tables_[name])return h74Tables_[name];
 const b=hxBook_(),head=H74[name];let s=b.getSheetByName(name);
 if(!s&&create){s=b.insertSheet(name);s.getRange(1,1,1,head.length).setValues([head]).setFontWeight('bold').setBackground('#23231f').setFontColor('#ece5d6');s.setFrozenRows(1);s.setTabColor('#85a7ac');s.setColumnWidths(1,head.length,145);s.setColumnWidth(1,240);}
 if(!s||s.getRange(1,1,1,head.length).getDisplayValues()[0].join('|')!==head.join('|'))throw Error('Run setupV74; missing or unexpected headers in '+name);
 return h74Tables_[name]=s;
}
function h74Rows_(name){if(h742ReadOnly_&&h742RowsCache_.has(name))return h742RowsCache_.get(name);const s=h74Table_(name),n=s.getLastRow(),cols=H74[name].length;const rows=n<2?[]:s.getRange(2,1,n-1,cols).getValues().map((r,i)=>({row:i+2,v:r.map(x=>x instanceof Date?Utilities.formatDate(x,'America/Chicago','yyyy-MM-dd'):x)})).filter(x=>String(x.v[0])!=='');if(h742ReadOnly_)h742RowsCache_.set(name,rows);return rows;}
function h74AppendRows_(name,rows){if(!rows.length)return;const s=h74Table_(name),start=s.getLastRow()+1,need=start+rows.length-1;if(need>s.getMaxRows())s.insertRowsAfter(s.getMaxRows(),need-s.getMaxRows());s.getRange(start,1,rows.length,H74[name].length).setValues(rows);}
function h74Role_(role){return role==='set'?'Strength':'Conditioning';}
function h74Name_(x){return hxExerciseName_(String(x)).replace(/^RUN \d+$/i,'Run').replace(/^Wednesday easy run$/i,'Run');}
function h74Catalog_(){return [
 [/hack squat|leg press|belt squat|\bsquat\b/i,['Leg Press','Smith Machine Squat','Barbell Squat','Goblet Squat','Hack Squat']],
 [/romanian deadlift|\brdl\b|good morning/i,['Dumbbell RDL','Barbell RDL','Smith Machine RDL','Cable Pull Through']],
 [/leg extension/i,['Leg Extension','Supported Sissy Squat','Reverse Nordic Curl']],
 [/leg curl|hamstring curl/i,['Seated Leg Curl','Lying Leg Curl','Standing Leg Curl']],
 [/calf/i,['Standing Calf Raise','Seated Calf Raise','Leg Press Calf Raise','Dumbbell Calf Raise']],
 [/incline.*press/i,['Incline Dumbbell Press','Incline Smith Machine Press','Incline Machine Chest Press']],
 [/chest press|bench press|push.?up/i,['Dumbbell Bench Press','Barbell Bench Press','Machine Chest Press','Push-up']],
 [/chest fly|pec deck(?!.*reverse)|cable fly/i,['Cable Chest Fly','Pec Deck','Dumbbell Fly']],
 [/reverse pec|rear delt|face pull/i,['Reverse Pec Deck','Cable Rear Delt Fly','Dumbbell Rear Delt Fly','Face Pull']],
 [/lateral raise/i,['Dumbbell Lateral Raise','Cable Lateral Raise','Machine Lateral Raise']],
 [/overhead.*press|shoulder press/i,['Dumbbell Shoulder Press','Machine Shoulder Press','Smith Shoulder Press']],
 [/pulldown|pull.?up|chin.?up/i,['Lat Pulldown','Assisted Pull-up','Neutral Grip Pulldown']],
 [/lat pullover|straight.arm/i,['Straight Arm Cable Pulldown','Cable Lat Pullover','Dumbbell Pullover']],
 [/\brow\b/i,['Seated Cable Row','Chest Supported Row','One Arm Dumbbell Row','Machine Row']],
 [/triceps.*overhead|overhead.*triceps/i,['Overhead Cable Triceps Extension','Dumbbell Overhead Extension']],
 [/triceps|pushdown|pressdown/i,['Rope Pushdown','Cable Triceps Extension','Machine Triceps Extension']],
 [/curl/i,['Dumbbell Curl','EZ-bar Curl','Cable Curl','Preacher Curl']],
 [/crunch|leg raise|ab wheel|plank|abdominal/i,['Cable Crunch','Machine Crunch','Weighted Crunch','Hanging Knee Raise','Captain\'s Chair Leg Raise']],
 [/lunge|split squat|step.up/i,['Dumbbell Walking Lunge','Reverse Lunge','Split Squat','Step-up']],
 [/hip thrust|glute bridge/i,['Barbell Hip Thrust','Machine Hip Thrust','Glute Bridge']],
 [/hip abduction/i,['Hip Abduction Machine','Cable Hip Abduction','Band Hip Abduction']],
 [/hip adduction/i,['Hip Adduction Machine','Cable Hip Adduction']],
 [/back extension/i,['45 Degree Back Extension','Machine Back Extension']],
 [/\bdeadlift\b/i,['Trap Bar Deadlift','Barbell Deadlift','Dumbbell Deadlift']]
 ];}
function h74StationAlternatives_(name){const n=h74Name_(name).toLowerCase();if(n==='run')return [['Treadmill Run','Conditioning','','Close'],['Stationary Bike','Conditioning','5 min easy','Approximation'],['Elliptical','Conditioning','5 min easy','Approximation']];
 const a={'skierg':[['Cable Ski Pull','Strength','15 reps','Approximation'],['Elliptical','Conditioning','5 min moderate','Approximation']], 'rowerg':[['Stationary Bike','Conditioning','5 min moderate','Approximation'],['Elliptical','Conditioning','5 min moderate','Approximation']], 'sled push':[['Leg Press','Strength','10 reps','Approximation'],['Incline Treadmill Walk','Conditioning','3 min moderate','Approximation']], 'sled pull':[['Standing Rope Cable Pull','Strength','12 reps','Approximation'],['Seated Cable Row','Strength','12 reps','Approximation']], 'burpee broad jumps':[['Burpee Forward Jump','Conditioning','','Close'],['Burpees','Strength','10 reps','Approximation']], 'farmers carry':[['Dumbbell Farmers Carry','Conditioning','','Close'],['Farmers Hold','Conditioning','60 sec','Approximation']], "farmer's carry":[['Dumbbell Farmers Carry','Conditioning','','Close']], 'sandbag lunges':[['Dumbbell Walking Lunge','Conditioning','','Close'],['Goblet Reverse Lunge','Strength','12 reps','Approximation']], 'wall balls':[['Dumbbell Thruster','Strength','15 reps','Approximation'],['Medicine Ball Squat to Press','Strength','15 reps','Approximation']]};return a[n]||[];}
function h74Slot_(m,i){const a=m.meta[i],r=m.d[i];return [String(m.s.getSheetId())+':'+(i+1),m.s.getSheetId(),hxWeek_(m.name),a.day,i+1,hxIdentity_(m,i),r[0],'', '',h74Role_(a.role),a.role==='set'?r[2]:r[1],'','',false,'',''];}
function setupV74(){
 if(typeof Sheets==='undefined')throw Error('Enable Google Sheets API first.');const cfg=PropertiesService.getScriptProperties();if(!ID||cfg.getProperty('HYBRID_ALLOW_LIVE_V74')!=='YES')throw Error('Safety stop: configure HYBRID_SPREADSHEET_ID and explicitly set HYBRID_ALLOW_LIVE_V74=YES for the intended workbook.');const l=LockService.getScriptLock();l.waitLock(30000);
 try{const p=PropertiesService.getScriptProperties(),key='HS74_MIGRATION:'+ID;
 if(!p.getProperty(key)){const copy=DriveApp.getFileById(ID).makeCopy('Hybrid Project pre-V7.4 backup '+new Date().toISOString().slice(0,10));p.setProperty(key,copy.getId());}
 hxStore_(LOG,LOG_HEAD,true);hxStore_(DATA,V3_HEAD,true);hxStore_(REQS,REQUEST_HEAD,true);SpreadsheetApp.flush();
 Object.keys(H74).forEach(n=>h74Table_(n,true));
 const existing=new Set(h74Rows_('Exercise Library').map(x=>hxExerciseKey_(x.v[0]))),lib=[],alts=[],seenAlt=new Set(h74Rows_('Exercise Alternatives').map(x=>hxExerciseKey_(x.v[0])+'|'+hxExerciseKey_(x.v[1])));
 const addLib=(name,mode,target='')=>{const k=hxExerciseKey_(name);if(existing.has(k))return;existing.add(k);lib.push([name,mode,target,mode==='Strength'?(/dumbbell/i.test(name)?'5 lb per dumbbell or lighter; warm up and reassess':/bodyweight|push-up|plank|hanging|captain/i.test(name)?'Bodyweight / 0 added lb; use assistance if needed':'Lightest practical load; ramp up to 3-4 RIR'):'Easy effort; build gradually','']);};
 const slots=[],mods=[],existingSlots=new Set(h74Rows_('Exercise Swaps').map(x=>String(x.v[0]))),existingCarry=new Set(h74Rows_('Carryover Exercises').map(x=>String(x.v[0]))),existingMods=new Set(h74Rows_('Session Modifications').map(x=>String(x.v[0]))),seenGroups=new Set(),seenExercises=new Set();
 const all=hxWeeks_();for(const s of all){const m=hxModel_(s,[]);m.meta.forEach((a,i)=>{if(a.role==='status'){const k=s.getSheetId()+':'+a.day;if(!existingMods.has(k)){mods.push([k,s.getSheetId(),hxWeek_(m.name),a.day,'','','','Normal','','']);existingMods.add(k);}return;}
 if(!['set','run','station'].includes(a.role))return;const row=h74Slot_(m,i);slots.push(row);const group=s.getSheetId()+':'+a.day+':'+m.d[i][0];if(!seenGroups.has(group)&&!existingMods.has(group)){mods.push([group,s.getSheetId(),hxWeek_(m.name),a.day,m.d[i][0],'','','Normal','','']);seenGroups.add(group);existingMods.add(group);}
 const name=h74Name_(m.d[i][0]),k=hxExerciseKey_(name);if(seenExercises.has(k))return;seenExercises.add(k);addLib(name,h74Role_(a.role));let candidates=a.role==='set'?(h74Catalog_().find(x=>x[0].test(name))?.[1]||[]).map(x=>[x,'Strength','','Close']):h74StationAlternatives_(name);
 for(const [alt,mode,target,quality] of candidates){const ak=k+'|'+hxExerciseKey_(alt);if(hxExerciseKey_(alt)===k||seenAlt.has(ak))continue;seenAlt.add(ak);addLib(alt,mode,target);alts.push([name,alt,mode,target,quality]);}
 });}
 h74AppendRows_('Exercise Library',lib);h74AppendRows_('Exercise Alternatives',alts);h74AppendRows_('Exercise Swaps',slots.filter(x=>!existingSlots.has(x[0])).map(x=>{const a=x.slice();a[7]=a[3];return a;}));h74AppendRows_('Carryover Exercises',slots.filter(x=>!existingCarry.has(x[0])));h74AppendRows_('Session Modifications',mods);
 const goalSet=new Set(h74Rows_('Season Goals').map(x=>Number(x.v[0]))),logs=hxLogMap_();for(const season of hxSeasonCatalog_()){const n=season.number;if(goalSet.has(n))continue;const first=all.find(s=>hxWeek_(s.getName())===(n-1)*16+1),log=first&&logs.get(first.getSheetId()+':Monday');let monday=log?.date||'';if(!monday&&log?.started&&Number.isFinite(Date.parse(log.started)))monday=Utilities.formatDate(new Date(log.started),'America/Chicago','yyyy-MM-dd');if(monday&&new Date(monday+'T12:00:00Z').getUTCDay()!==1)monday='';h74AppendRows_('Season Goals',[[n,90,80,monday]]);}
 // Dropdowns allow a custom value but the web app checks its mode/targets before logging.
 for(const name of ['Exercise Swaps','Carryover Exercises']){const s=h74Table_(name),n=s.getLastRow()-1;if(n>0){s.getRange(2,8,n,1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(H74_DAYS,true).setAllowInvalid(false).build());s.getRange(2,9,n,1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(h74Table_('Exercise Library').getRange('A2:A'),true).setAllowInvalid(true).build());s.getRange(2,10,n,1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Strength','Conditioning'],true).setAllowInvalid(false).build());s.getRange(2,14,n,1).setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().setAllowInvalid(false).build());s.getRange(2,12,n,2).setNumberFormat('@');}}
 const m=h74Table_('Session Modifications');if(m.getLastRow()>1)m.getRange(2,8,m.getLastRow()-1,1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Normal','Protected','Rebaseline'],true).setAllowInvalid(false).build());
 const view=h74Table_('Substitution Results');if(view.getLastRow()===1)view.getRange('A2').setFormula('=IFERROR(FILTER({\'Exercise Swaps\'!A2:A,\'Exercise Swaps\'!C2:C,\'Exercise Swaps\'!D2:D,\'Exercise Swaps\'!I2:I,\'Exercise Swaps\'!J2:J,\'Exercise Swaps\'!L2:L,\'Exercise Swaps\'!M2:M,\'Exercise Swaps\'!N2:N,\'Exercise Swaps\'!P2:P},\'Exercise Swaps\'!I2:I<>""),"")');
 hxBook_().getSheetByName(LOG).showSheet();p.setProperty('HS74_READY:'+ID,'1');if(!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='hyroxV74OnEdit'))ScriptApp.newTrigger('hyroxV74OnEdit').forSpreadsheet(ID).onEdit().create();return {backup:p.getProperty(key),slots:slots.length,library:existing.size,alternatives:seenAlt.size};
 }finally{l.releaseLock();}
}
function h74Ready_(){if(h742ReadOnly_&&h742ReadyCache_!==undefined)return h742ReadyCache_;const ready=PropertiesService.getScriptProperties().getProperty('HS74_READY:'+ID)==='1';if(h742ReadOnly_)h742ReadyCache_=ready;return ready;}
function h74OriginalDone_(row,role){return role==='set'?hxNumber_(row[3])>0&&Number.isInteger(hxNumber_(row[3]))&&hxNumber_(row[4])!==null&&hxNumber_(row[4])>=0:!!(hxQuantity_(row[2],row[1])?.n>0&&hxSecondsOf_(row[3])>0);}
function h74ResultDone_(v){if(!v[8]||!v[7]||v[13]!==true||!H74_DAYS.includes(v[7]))return false;if(v[9]==='Strength')return Number.isInteger(hxNumber_(v[11]))&&hxNumber_(v[11])>0&&hxNumber_(v[12])!==null&&hxNumber_(v[12])>=0;if(v[9]==='Conditioning')return !!h74Quantity_(v[11],v[10])&&hxSecondsOf_(v[12])>0;return false;}
function h74Restricted_(name,restrictions){return restrictions.some(x=>x.v[2]===true&&hxExerciseKey_(x.v[1])===hxExerciseKey_(name));}
function h74Data_(id){if(!h74Ready_())return {ready:false};const s=hxSheet_(id),w=hxWeek_(s.getName()),season=hxSeasonOfWeek_(w);return {ready:true,swaps:h74Rows_('Exercise Swaps').filter(x=>Number(x.v[1])===Number(id)),carry:h74Rows_('Carryover Exercises').filter(x=>Number(x.v[1])===Number(id)),mods:h74Rows_('Session Modifications').filter(x=>Number(x.v[1])===Number(id)),library:h74Rows_('Exercise Library'),alternatives:h74Rows_('Exercise Alternatives'),preferences:h74Rows_('Swap Preferences'),restrictions:h74Rows_('Movement Restrictions'),goal:h74Rows_('Season Goals').find(x=>Number(x.v[0])===season)||null,today:Utilities.formatDate(new Date(),'America/Chicago','yyyy-MM-dd')};}
function h74Same_(a,b){return JSON.stringify(a)===JSON.stringify(b);}
function h74Deadline_(start,week){if(!hxValidLogDate_(String(start||'')))return '';const d=new Date(start+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+((week-1)%16)*7+6);return d.toISOString().slice(0,10);}
let h75Validation_=null;
function h75Model_(id){if(!h75Validation_)return hxModel_(hxSheet_(id),[]);const key=Number(id);if(!h75Validation_.models.has(key))h75Validation_.models.set(key,hxModel_(hxSheet_(id),[]));return h75Validation_.models.get(key);}
function h75Rows_(name){if(!h75Validation_)return h74Rows_(name);if(!h75Validation_.tables.has(name))h75Validation_.tables.set(name,h74Rows_(name));return h75Validation_.tables.get(name);}
function h74Validate_(name,v,old){if(v.length!==H74[name].length||v.some(x=>!['number','string','boolean'].includes(typeof x)||typeof x==='string'&&x.length>4000||typeof x==='number'&&!Number.isFinite(x)))throw Error('Invalid V7.4 record.');
 if(['Exercise Swaps','Carryover Exercises'].includes(name)){
  const m=h75Model_(v[1]),i=Number(v[4])-1,a=m.meta[i];if(!a||!['set','run','station'].includes(a.role)||a.day!==v[3]||v[5]!==hxIdentity_(m,i)||m.d[i][0]!==v[6]||Number(v[2])!==hxWeek_(m.name))throw Error('Source row changed. Run the integrity check; do not reuse this record.');
  if(old&&!h74Same_(v.slice(0,7),old.slice(0,7)))throw Error('Source identity is immutable.');
  if(!old&&name==='Exercise Swaps')throw Error('Run setupV74 to register new programme rows.');
  if(!old&&name==='Carryover Exercises'&&!String(v[0]).startsWith('extra:'))throw Error('Run setupV74 to register new programme rows.');
  if(v[8]&&(!v[7]||!H74_DAYS.includes(v[7])||!['Strength','Conditioning'].includes(v[9])||!String(v[10]).trim()))throw Error('Choose movement, destination, mode and target.');
  if(v[8]&&h74Restricted_(v[8],h75Rows_('Movement Restrictions'))&&(!old||old[8]!==v[8]))throw Error('Active movement restriction.');
  if(v[8]&&name==='Exercise Swaps'&&v[7]!==v[3])throw Error('Swap must stay in the original session.');
  if(v[8]&&name==='Exercise Swaps'&&h74OriginalDone_(m.d[i],a.role)&&(v[13]===true||!old||!old[8]||old[8]!==v[8]))throw Error('Original set already has results. Clear/correct them explicitly before swapping.');
  if(v[8]&&name==='Carryover Exercises'){if(H74_DAYS.indexOf(v[7])<=H74_DAYS.indexOf(v[3]))throw Error('Choose a later session in the same week.');const goal=h75Rows_('Season Goals').find(x=>Number(x.v[0])===hxSeasonOfWeek_(v[2])),deadline=h74Deadline_(goal?.v[3],v[2]);if(!deadline)throw Error('Set the season start Monday in Season Goals first.');const today=Utilities.formatDate(new Date(),'America/Chicago','yyyy-MM-dd');if(today>deadline&&(!old||!old[8]||old[7]!==v[7]))throw Error('Carryover expired at Sunday. Historical corrections remain possible.');if(!old||!old[8]){const ss=hxSessions_(m.s,m.d).find(x=>x.day===v[3]);if(!ss||!END.includes(ss.status))throw Error('Finish or mark the source session modified first.');}if(h74Restricted_(v[8],h75Rows_('Movement Restrictions'))&&(!old||!old[8]))throw Error('Active movement restriction: review and clear it before adding carryover.');}
  if(v[13]===true&&!h74ResultDone_(v))throw Error('Completed results need valid actual values.');
  if(v[13]===true&&!v[15])v[15]=new Date().toISOString();if(!v[8]&&(v[11]!==''||v[12]!==''||v[13]===true))throw Error('Clear actuals and completion explicitly before removing an adjustment.');
 }else if(name==='Session Modifications'){const m=h75Model_(v[1]);if(!DAYS.includes(v[3])||Number(v[2])!==hxWeek_(m.name)||v[5]&&String(v[5]).split(',').map(x=>x.trim()).some(x=>!H74_REASONS.includes(x))||!['Normal','Protected','Rebaseline'].includes(v[7]))throw Error('Invalid modification.');if(old&&!h74Same_(v.slice(0,5),old.slice(0,5)))throw Error('Modification identity is immutable.');}
 else if(name==='Season Goals'){if(!Number.isInteger(Number(v[0]))||!(Number(v[1])>=Number(v[2])&&Number(v[2])>=0&&Number(v[1])<=100)||v[3]&&(!hxValidLogDate_(String(v[3]))||new Date(v[3]+'T12:00:00Z').getUTCDay()!==1))throw Error('Enter valid season goals and Monday start date.');}
 else if(name==='Movement Restrictions'){if(!String(v[1]).trim()||typeof v[2]!=='boolean')throw Error('Enter a movement and restriction state.');}
 else if(name==='Swap Preferences'){if(!String(v[1]).trim()||typeof v[2]!=='string')throw Error('Invalid swap preference.');}
 else throw Error('Table is edited in Google Sheets.');return v;}
function h74Write_(p){
 if(!p||!Array.isArray(p.edits)||!p.edits.length||p.edits.length>100)throw Error('Invalid adjustment request.');
 const l=LockService.getScriptLock();l.waitLock(15000);
 try{
  h75Validation_={models:new Map(),tables:new Map()};const req=[],audit=h74Table_('Change History'),seen=new Set(),ack=[],appendAt=new Map();
  for(const e of p.edits){const n=e.table;if(!['Exercise Swaps','Carryover Exercises','Session Modifications','Movement Restrictions','Season Goals','Swap Preferences'].includes(n))throw Error('Unsupported adjustment table.');
   if(!Array.isArray(e.value)||e.value[0]===undefined||e.value[0]==='')throw Error('Invalid adjustment record.');
   const k=String(e.value[0]),key=n+'|'+k;if(seen.has(key))throw Error('Duplicate adjustment.');seen.add(key);
   const matches=h75Rows_(n).filter(x=>String(x.v[0])===k);if(matches.length>1)throw Error('Duplicate record in '+n);const old=matches[0],v=e.value.slice();
   if(old&&h74Same_(old.v,v)){ack.push({table:n,key:k,row:old.row,v:old.v});continue;}
   if(!h74Same_(old?.v||null,e.base??null)){if(p.v75===true)return {ok:false,conflict:{table:n,key:k,current:old?.v??null,row:old?.row??null}};throw Error('Changed in Google Sheets. Reload and review '+n+' before saving.');}
   h74Validate_(n,v,old?.v);const s=h74Table_(n);let row=old?.row;
   if(!row){row=(appendAt.get(n)||s.getLastRow())+1;appendAt.set(n,row);}
   req.push(old?hxUpdate_(s.getSheetId(),old.row,1,[v]):hxAppend_(s.getSheetId(),v));req.push(hxAppend_(audit.getSheetId(),[new Date().toISOString(),'Web app',n,k,JSON.stringify(old?.v||null),JSON.stringify(v)]));ack.push({table:n,key:k,row,v});
  }
  if(req.length)Sheets.Spreadsheets.batchUpdate({requests:req},ID);return {ok:true,edits:ack,savedAt:new Date().toISOString()};
 }finally{h75Validation_=null;l.releaseLock();}
}
// A single transport for the two existing validated save paths. Each path has its
// own commit boundary; never describe a partially acknowledged batch as atomic.
function h75Sync_(p){
 if(!p||(!p.workout&&(!Array.isArray(p.edits)||!p.edits.length)))throw Error('Empty synchronization batch.');
 if(p.edits!==undefined&&(!Array.isArray(p.edits)||p.edits.length>100))throw Error('Invalid synchronization adjustments.');
 const out={workout:null,adjustments:null};
 if(p.workout){try{out.workout=hxSave_(p.workout);}catch(e){out.workout={ok:false,error:String(e.message||e)};}if(!out.workout.ok)return out;}
 if(p.edits?.length){try{out.adjustments=h74Write_({edits:p.edits,v75:true});}catch(e){out.adjustments={ok:false,error:String(e.message||e)};}}
 return out;
}

// One canonical weekly status; the log is a synchronized projection, retaining dates/duration.
function h74RepairLog_(id,day){const m=hxModel_(hxSheet_(id),[]),s=hxSessions_(m.s,m.d).find(x=>x.day===day);if(!s||s.status==='Rest')return;const log=hxStore_(LOG,LOG_HEAD),old=hxLogMap_().get(id+':'+day);if(old&&old.status!==s.status){Sheets.Spreadsheets.batchUpdate({requests:[hxUpdate_(log.getSheetId(),old.row,5,[[s.status]])]},ID);log_=null;}else if(!old&&END.includes(s.status)){Sheets.Spreadsheets.batchUpdate({requests:[hxAppend_(log.getSheetId(),[id+':'+day,s.week,day,s.title,s.status,'','','',false])]},ID);log_=null;}}
function hyroxV74OnEdit(e){if(!e?.range||e.source.getId()!==ID||!h74Ready_())return;const lock=LockService.getScriptLock();lock.waitLock(15000);try{const r=e.range,s=r.getSheet(),name=s.getName();if(name==='Change History'||name==='Substitution Results')return;if(hxKind_(name)==='training'||name===LOG||H74[name]){const after=r.getNumRows()*r.getNumColumns()<=200?r.getValues():[['Large paste; inspect sheet history']];h74AppendRows_('Change History',[[new Date().toISOString(),'Google Sheets',name,r.getA1Notation(),e.oldValue===undefined?'Unknown / bulk edit':JSON.stringify(e.oldValue),JSON.stringify(after)]]);}
 if(hxKind_(name)==='training'){hxBumpArchive_(hxSeason_(name));const m=hxModel_(s,[]),checks=[];for(let i=r.getRow()-1;i<r.getLastRow();i++){const a=m.meta[i];if(a?.role==='status'&&r.getColumn()<=6&&r.getLastColumn()>=6)h74RepairLog_(s.getSheetId(),a.day);else if(a&&['set','run','station'].includes(a.role)){const required=a.role==='set'?[4,5]:[3,4];if(required.some(c=>r.getColumn()<=c&&r.getLastColumn()>=c))checks.push(i);}}if(checks.length)h74DirectChecks_(m,checks);}
 if(name==='Exercise Swaps'&&r.getColumn()===9&&r.getNumColumns()===1){const alts=h74Rows_('Exercise Alternatives');for(let i=Math.max(2,r.getRow());i<=r.getLastRow();i++){const v=s.getRange(i,1,1,16).getValues()[0];if(v[11]!==''||v[12]!==''||v[13]===true)continue;const match=alts.find(x=>hxExerciseKey_(x.v[0])===hxExerciseKey_(h74Name_(v[6]))&&hxExerciseKey_(x.v[1])===hxExerciseKey_(v[8]));if(match){s.getRange(i,8).setValue(v[3]);s.getRange(i,10).setValue(match.v[2]);if(match.v[3])s.getRange(i,11).setValue(match.v[3]);}}}
 if(['Exercise Swaps','Carryover Exercises'].includes(name)&&r.getColumn()<=14&&r.getLastColumn()>=12){for(let i=Math.max(2,r.getRow());i<=r.getLastRow();i++){const v=s.getRange(i,1,1,16).getValues()[0];const test=v.slice();test[13]=true;const manual=r.getColumn()===14&&r.getLastColumn()===14,ok=h74ResultDone_(test)&&(!manual||v[13]===true);s.getRange(i,14).setValue(ok);if(ok&&!v[15])s.getRange(i,16).setValue(new Date().toISOString());if(!ok)s.getRange(i,16).clearContent();}}
 if(name===LOG&&r.getColumn()<=5&&r.getLastColumn()>=5){for(let i=Math.max(2,r.getRow());i<=r.getLastRow();i++){const row=s.getRange(i,1,1,5).getValues()[0],parts=String(row[0]).split(':'),day=parts[1],st=String(row[4]);if(!DAYS.includes(day)||!['Not started',...END].includes(st))continue;const m=hxModel_(hxSheet_(Number(parts[0])),[]),q=hxSessions_(m.s,m.d).find(x=>x.day===day);if(q&&q.status!=='Rest')m.s.getRange(q.row,6).setValue(st);}}
 }finally{lock.releaseLock();}}
function h74Stats_(season){const all=hxWeeks_().filter(s=>hxSeason_(s.getName())===season),sw=h74Rows_('Exercise Swaps'),ca=h74Rows_('Carryover Exercises'),mods=h74Rows_('Session Modifications'),goal=h74Rows_('Season Goals').find(x=>Number(x.v[0])===season),today=Utilities.formatDate(new Date(),'America/Chicago','yyyy-MM-dd'),weeks=[],start=goal?.v[3]||'';let total=0,done=0,recovered=0,due=0,dueDone=0,eligible=0,eligibleDone=0,groups=0,groupCredit=0,attendance=0,planned=0,flags=0,expiredMissed=0;hxLoadWeeks_(all);
 const swm=new Map(sw.filter(x=>x.v[8]).map(x=>[String(x.v[0]),x.v])),cam=new Map(ca.filter(x=>x.v[8]).map(x=>[String(x.v[0]),x.v])),sources=h74Sources_(),extras=hxExtraMap_();
 for(const s of all){const rows=hxWeekRows_(s),meta=hxWeekSchema_(rows),w=hxWeek_(s.getName()),id=s.getSheetId(),status=new Map(hxSessions_(s,rows).map(x=>[x.day,x.status])),g=new Map();let t=0,d=0,rec=0;const sessionCredit=new Map();for(let i=0;i<rows.length;i++){const a=meta[i],r=rows[i];if(!['set','station','run'].includes(a.role)||status.get(a.day)==='Rest')continue;const k=id+':'+(i+1),original=h74OriginalDone_(r,a.role)&&!h74Unchecked_(extras.get(id+':'+a.day)?.json,i+1,sources.get(k)?.identity,r,a.role),swap=swm.get(k),carry=cam.get(k),valid=(v)=>v&&v[6]===r[0]&&v[3]===a.day&&v[5]===sources.get(k)?.identity&&h74ResultDone_(v),direct=original||valid(swap)&&swap[7]===a.day,makeup=!direct&&valid(carry)&&H74_DAYS.indexOf(carry[7])>H74_DAYS.indexOf(a.day)&&h74Creditable_(carry,goal?.v[3]),credit=direct||makeup,day=a.day;let isDue=END.includes(status.get(day));if(start&&hxValidLogDate_(String(start))){const dt=new Date(start+'T12:00:00Z');dt.setUTCDate(dt.getUTCDate()+((w-1)%16)*7+['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].indexOf(day));isDue=isDue||dt.toISOString().slice(0,10)<=today;}
 const reason=mods.filter(x=>Number(x.v[1])===id&&x.v[3]===day&&(!x.v[4]||x.v[4]===r[0])).map(x=>String(x.v[5])).join(',');const excused=!credit&&(/\b(Injured|Illness)\b/.test(reason)||mods.some(x=>Number(x.v[1])===id&&x.v[3]===day&&x.v[4]===r[0]&&/\bTired\b/.test(String(x.v[5]))&&String(x.v[8]).includes('[SKIPPED]')));t++;total++;if(!credit&&h74Deadline_(start,w)&&today>h74Deadline_(start,w))expiredMissed++;if(credit){d++;done++;}if(makeup){rec++;recovered++;}if(isDue){due++;if(credit)dueDone++;if(!excused){eligible++;if(credit)eligibleDone++;}}const gk=day+'|'+(a.role==='set'?r[0]:i);const z=g.get(gk)||[0,0];z[0]++;if(credit)z[1]++;g.set(gk,z);if(direct)sessionCredit.set(day,true);}
 for(const z of g.values()){groups++;groupCredit+=z[1]/z[0];}for(const [day,st] of status){if(st!=='Rest'){planned++;if(sessionCredit.get(day))attendance++;}}weeks.push({week:w,total:t,done:d,recovered:rec});}
 flags=mods.filter(x=>hxSeasonOfWeek_(x.v[2])===season&&!x.v[4]&&String(x.v[5]).includes('Tired')).length;return {total,done,recovered,due,dueDone,eligible,eligibleDone,groups,groupCredit,attendance,planned,flags,weeks,goal:goal?.v||[season,90,80,''],maxFinal:total?100*(total-expiredMissed)/total:0};}
function h74Diagnostics_(id){const data=h74Data_(id);if(!data.ready)return ['Run setupV74 first.'];const m=hxModel_(hxSheet_(id),[]),issues=[];for(const name of ['swaps','carry']){const seen=new Set();for(const x of data[name]){const v=x.v,i=Number(v[4])-1;if(seen.has(v[0]))issues.push('Duplicate '+name+' key '+v[0]);seen.add(v[0]);if(v[8]&&(!m.meta[i]||v[5]!==hxIdentity_(m,i)))issues.push('Stale source identity '+v[0]);if(v[13]===true&&!h74ResultDone_(v))issues.push('Incomplete logged result '+v[0]);if(v[8]&&h74OriginalDone_(m.d[i]||[],m.meta[i]?.role)&&name==='swaps')issues.push('Both original and replacement have results '+v[0]);}}for(const x of hxSessions_(m.s,m.d)){const l=hxLogMap_().get(id+':'+x.day);if(l&&l.status!==x.status)issues.push(x.day+' log status differs from weekly sheet');}return issues;}
function h74Repair_(id){const l=LockService.getScriptLock();l.waitLock(15000);try{for(const day of DAYS)h74RepairLog_(Number(id),day);return {ok:true};}finally{l.releaseLock();}}

let h74ModCache_;
function h74Protected_(week,day,name=''){if(!h74Ready_())return false;if(!h74ModCache_)h74ModCache_=h74Rows_('Session Modifications');const applicable=h74ModCache_.filter(x=>Number(x.v[2])===Number(week)&&x.v[3]===day&&(!x.v[4]||hxExerciseKey_(x.v[4])===hxExerciseKey_(name)));return applicable.some(x=>x.v[7]==='Protected'||x.v[7]!=='Rebaseline'&&/\b(Tired|Injured|Illness)\b/.test(String(x.v[5])));}
function h74ReplacementHistory_(week){
  const a=[],prior=hxWeeks_().filter(s=>hxWeek_(s.getName())<=week);hxLoadHistoryWeeks_(prior,hxSeasonOfWeek_(week));
  // Ordinary strength results need only displayed rows, not formula identities.
  for(const s of prior){const w=hxWeek_(s.getName()),rows=hxWeekRows_(s),meta=hxWeekSchema_(rows);for(let i=0;i<rows.length;i++){const r=rows[i],m=meta[i];if(m.role!=='set'||!h74OriginalDone_(r,m.role)||h74Protected_(w,m.day,r[0]))continue;a.push({name:r[0],mode:'Strength',week:w,day:m.day,reps:hxNumber_(r[3]),load:hxNumber_(r[4]),utc:''});}}
  // Validate immutable source identities only for performed, eligible adjustments.
  const candidates=['Exercise Swaps','Carryover Exercises'].flatMap(n=>h74Rows_(n)).map(x=>x.v).filter(v=>Number(v[2])<=week&&h74ResultDone_(v)&&!h74Protected_(v[2],v[3],v[6])&&!h74Protected_(v[2],v[7],v[8]));
  const src=candidates.length?h74Sources_(new Set(candidates.map(v=>Number(v[1])))):new Map();
  for(const v of candidates){const s=src.get(String(v[1])+':'+v[4]);if(!s||s.identity!==v[5]||s.row[0]!==v[6]||s.day!==v[3]||s.week!==Number(v[2]))continue;a.push({name:v[8],mode:v[9],week:Number(v[2]),day:v[7],reps:v[9]==='Strength'?hxNumber_(v[11]):null,load:v[9]==='Strength'?hxNumber_(v[12]):null,actual:v[11],time:v[12],utc:v[15]});}
  const counts=new Map();return a.sort((x,y)=>y.week-x.week||String(y.utc).localeCompare(String(x.utc))).filter(x=>{const k=hxExerciseKey_(x.name)+'|'+x.mode,n=counts.get(k)||0;counts.set(k,n+1);return n<12;});
}
function h74Analytics_(a){const seen=new Set();for(const n of ['Exercise Swaps','Carryover Exercises'])for(const x of h74Rows_(n)){const v=x.v,k=n+'|'+v[0];if(seen.has(k)||!h74ValidSource_(v)||!h74ResultDone_(v))continue;seen.add(k);const w=Number(v[2]),day=v[7],name=v[8],protectedResult=h74Protected_(w,v[3],v[6])||h74Protected_(w,day,name);if(v[9]==='Strength'){const reps=hxNumber_(v[11]),load=hxNumber_(v[12]);a.strength.push({week:w,day,name,set:Number(h74Sources_().get(String(v[1])+':'+v[4])?.row[1])||1,reps,load,e1rm:hxE1rm_(reps,load),adjustment:n,protected:protectedResult});}else{const q=h74Quantity_(v[11],v[10]),sec=hxSecondsOf_(v[12]);if(q&&sec>0)a.conditioning.push({week:w,day,name,type:/run/i.test(name)?'run':'station',quantity:q.n,unit:q.unit,seconds:sec,actual:v[11],effort:'',adjustment:n,protected:protectedResult});}}for(const x of a.strength)if(!x.adjustment)x.protected=h74Protected_(x.week,x.day,x.name);for(const x of a.history){const m=h74ModCache_?.filter(z=>Number(z.v[1])===Number(x.id)&&z.v[3]===x.day&&z.v[5])||[];x.modificationReasons=[...new Set(m.flatMap(z=>String(z.v[5]).split(',').map(s=>s.trim())))];}}

function h74Quantity_(a,t){const q=hxQuantity_(a,t);if(q&&q.n>0)return q;const m=String(a??'').trim().match(/^(\d+(?:\.\d+)?)\s*(min(?:utes?)?|sec(?:onds?)?|s)$/i);if(m&&Number(m[1])>0)return {n:Number(m[1])*(/^min/i.test(m[2])?60:1),unit:'sec'};return null;}
let h74SourceCache_;
function h74Sources_(ids=null){if(h74SourceCache_)return h74SourceCache_;const map=new Map(),all=hxWeeks_().filter(s=>!ids||ids.has(Number(s.getSheetId())));hxLoadWeeks_(all);for(let offset=0;offset<all.length;offset+=16){const ss=all.slice(offset,offset+16),formulas=Sheets.Spreadsheets.Values.batchGet(ID,{ranges:ss.map(s=>"'"+s.getName().replace(/'/g,"''")+"'!A:F"),valueRenderOption:'FORMULA'}).valueRanges||[];for(let j=0;j<ss.length;j++){const s=ss[j],rows=hxWeekRows_(s),meta=hxWeekSchema_(rows),fv=formulas[j]?.values||[];for(let i=0;i<rows.length;i++){const a=meta[i],r=rows[i];if(!['set','run','station'].includes(a.role))continue;const identity=hxHash_([s.getName(),a.labels,r.map((v,k)=>{const f=String(fv[i]?.[k]??'');return a.fields[k]&&!f.startsWith('=')?'':f.startsWith('=')?f:v;})]);map.set(s.getSheetId()+':'+(i+1),{identity,week:hxWeek_(s.getName()),day:a.day,role:a.role,row:r});}}}if(!ids)h74SourceCache_=map;return map;}
function h74ValidSource_(v){const s=h74Sources_().get(String(v[1])+':'+v[4]);return !!s&&s.identity===v[5]&&s.row[0]===v[6]&&s.day===v[3]&&s.week===Number(v[2]);}
function h74Unchecked_(raw,row,identity,r,role){try{const a=JSON.parse(raw||'{}'),sig=JSON.stringify((role==='set'?[r[3],r[4]]:[r[2],r[3]]).map(v=>String(v??'')));const k=row+':'+identity;return a.h74Unchecked?.[k]===sig||(a.manualChecks?.[k]!==true&&a.h74AppValues?.[k]===sig);}catch(e){return false;}}
function h74Creditable_(v,start){const end=h74Deadline_(start,v[2]);if(!end)return false;const stamp=new Date(v[15]);const date=hxValidLogDate_(String(v[15]||''))?String(v[15]):v[15]&&Number.isFinite(+stamp)?Utilities.formatDate(stamp,'America/Chicago','yyyy-MM-dd'):'';return !!date&&date<=end;}
function h74Today_(season){if(!h74Ready_())return null;const g=h74Rows_('Season Goals').find(x=>Number(x.v[0])===season),start=g?.v[3];if(!hxValidLogDate_(String(start||'')))return null;const today=Utilities.formatDate(new Date(),'America/Chicago','yyyy-MM-dd'),dt=new Date(today+'T12:00:00Z');if(dt.getUTCDay()!==0)return null;const w=Math.floor((dt-new Date(start+'T12:00:00Z'))/604800000)+1;if(w<1||w>16)return null;const s=hxWeeks_().find(x=>hxWeek_(x.getName())===(season-1)*16+w);if(!s)return null;const rows=hxWeekRows_(s),meta=hxWeekSchema_(rows),data=h74Data_(s.getSheetId()),status=new Map(hxSessions_(s,rows).map(x=>[x.day,x.status]));const n=data.carry.filter(x=>{const v=x.v,i=Number(v[4])-1;if(v[8])return v[7]==='Sunday';if(!END.includes(status.get(v[3]))||h74OriginalDone_(rows[i]||[],meta[i]?.role)||h74Restricted_(v[6],data.restrictions))return false;const swap=data.swaps.find(z=>z.v[0]===v[0]);return !swap||!h74ResultDone_(swap.v);}).length;return n?{id:s.getSheetId(),week:hxWeek_(s.getName()),count:n}:null;}
function h74Undo_(p){const x=h74Rows_('Change History').find(r=>r.row===Number(p.row));if(!x||!h74Same_(x.v,p.base)||x.v[1]!=='Web app')throw Error('Audit record changed or is not eligible for automatic undo.');const [utc,source,name,k,b,a]=x.v,before=JSON.parse(b),after=JSON.parse(a);if(H74[name]&&Array.isArray(before)&&Array.isArray(after)){const current=h74Rows_(name).find(z=>String(z.v[0])===String(k));if(!current||!h74Same_(current.v,after))throw Error('Value changed after this edit; undo would overwrite newer data.');return h74Write_({edits:[{table:name,base:after,value:before}]});}const s=hxBook_().getSheetByName(name),mch=String(k).match(/^(\d+):(\d+)$/);if(!s||!mch||!['training','bodyweight'].includes(hxKind_(name)))throw Error('Use the audit information to correct this record manually.');const r=Number(mch[1]),col=Number(mch[2]),m=hxModel_(s,[{r,c:col}]),i=r-1,j=col-1;if(!m.meta[i]||!hxAllowed_(m,i,j)||!hxSame_(hxInitial_(m,i,j),after))throw Error('Cell changed or is not editable.');const z=hxSave_({id:s.getSheetId(),day:m.meta[i].day||'All',request:Utilities.getUuid(),changes:[{r,c:col,identity:hxIdentity_(m,i),token:hxToken_(m,i),base:hxInitial_(m,i,j),value:before}],extra:null,info:{},advance:false});if(!z.ok)throw Error('Undo conflict; nothing was overwritten.');return z;}

function h74DirectChecks_(m,indices){const grouped=new Map(),map=hxExtraMap_(),s=hxStore_(DATA,V3_HEAD),req=[];for(const i of indices){const a=m.meta[i],k=m.s.getSheetId()+':'+a.day;if(!grouped.has(k)){const old=map.get(k);grouped.set(k,{day:a.day,old,obj:JSON.parse(old?.json||'{}')});}const o=grouped.get(k).obj,ck=(i+1)+':'+hxIdentity_(m,i);o.manualChecks=o.manualChecks||{};if(o.h74Unchecked)delete o.h74Unchecked[ck];if(o.h74AppValues)delete o.h74AppValues[ck];if(h74OriginalDone_(m.d[i],a.role))o.manualChecks[ck]=true;else delete o.manualChecks[ck];}for(const [k,x] of grouped){const json=hxExtraValid_(JSON.stringify(x.obj),m,x.day),v=[k,json,new Date().toISOString()];req.push(x.old?hxUpdate_(s.getSheetId(),x.old.row,1,[v]):hxAppend_(s.getSheetId(),v));}if(req.length)Sheets.Spreadsheets.batchUpdate({requests:req},ID);extraMap_=null;}

// V7.4.2: lightweight change detection. It is an optimization only, never a write authority.
function h742Probe_(s){
 const k=hxKind_(s.getName()),week=hxWeek_(s.getName()),ranges=[],seen=new Set(),tabs=hxTabs_(),quote=n=>"'"+n.replace(/'/g,"''")+"'";
 const put=(sheet,range,weekRow=false)=>{if(!sheet)return;const a=quote(sheet.getName())+'!'+range;if(seen.has(a))return;seen.add(a);ranges.push({a,sheet,weekRow});};
 if(k==='training'){
  hxWeeks_().filter(w=>hxWeek_(w.getName())<=week).forEach(w=>put(w,'A:F',true));
  put(tabs.find(t=>hxKind_(t.getName())==='reference'),'A1:C24');
  put(tabs.find(t=>t.getName()===DATA),'A:B');put(tabs.find(t=>t.getName()===LOG),'A:J');
  if(h74Ready_())for(const name of ['Exercise Library','Exercise Alternatives','Exercise Swaps','Carryover Exercises','Swap Preferences','Session Modifications','Movement Restrictions','Season Goals']){const sh=tabs.find(t=>t.getName()===name);if(!sh)throw Error('Missing '+name+'; run setupV74.');put(sh,'A:'+String.fromCharCode(64+H74[name].length));}
 }else put(s,'A1:'+String.fromCharCode(64+Math.min(26,Math.max(1,s.getLastColumn())))+Math.max(1,s.getLastRow()));
 const fingerprints=[];
 for(let i=0;i<ranges.length;i+=40){const part=ranges.slice(i,i+40),got=Sheets.Spreadsheets.Values.batchGet(ID,{ranges:part.map(x=>x.a),valueRenderOption:'FORMATTED_VALUE'}).valueRanges||[];if(got.length!==part.length)throw Error('Incomplete synchronization check. Retry.');for(let j=0;j<part.length;j++){const r=part[j],v=got[j].values||[];fingerprints.push([r.a,hxHash_(v)]);if(r.weekRow)quick_.set(r.sheet.getSheetId(),v.map(row=>Array.from({length:6},(_,n)=>String(row[n]??''))));}}
 return hxHash_([ID,k,s.getSheetId(),Utilities.formatDate(new Date(),'America/Chicago','yyyy-MM-dd'),fingerprints]);
}

// Weekly weigh-in: calendar-aligned, single-cell saves using the existing validated receipt path.
function v752Week_(start,today){
 if(!hxValidLogDate_(start)||!hxValidLogDate_(today))return 0;
 const first=new Date(start+'T12:00:00Z');if(first.getUTCDay()!==1)return 0;
 const w=Math.floor((new Date(today+'T12:00:00Z')-first)/604800000)+1;return w>=1&&w<=16?w:0;
}
function v752WeightRows_(sheet){
 const values=Sheets.Spreadsheets.Values.get(ID,"'"+sheet.getName().replace(/'/g,"''")+"'!A:D",{valueRenderOption:'UNFORMATTED_VALUE'}).values||[];
 const rows=values.map(r=>Array.from({length:4},(_,i)=>String(r[i]??''))),schema=hxSchema_(rows,'bodyweight');
 const result=rows.flatMap((r,i)=>{if(schema[i].role!=='weight')return [];const raw=values[i]?.[1],n=typeof raw==='number'?raw:typeof raw==='string'?hxNumber_(raw):null;return [{week:Number(r[0].slice(-2)),row:i+1,value:Number.isFinite(n)&&n>0?n:null,empty:raw===undefined||raw===null||raw===''}];});
 if(result.length!==16||new Set(result.map(r=>r.week)).size!==16)throw Error('Unexpected Bodyweight layout. Check the sixteen weekly rows in Sheets.');
 return result.sort((a,b)=>a.week-b.week);
}
function v752Snapshot_(season){
 const sheets=hxTabs_().filter(s=>hxVisible_(s)&&hxKind_(s.getName())==='bodyweight').sort((a,b)=>hxSeason_(b.getName())-hxSeason_(a.getName())),latest=sheets.length?hxSeason_(sheets[0].getName()):0;
 const today=Utilities.formatDate(new Date(),'America/Chicago','yyyy-MM-dd');
 if(!latest||Number(season)!==latest)return {season:Number(season),today,active:false};
 if(!h74Ready_())return {season:latest,today,active:false};
 const start=String(h74Rows_('Season Goals').find(x=>Number(x.v[0])===latest)?.v[3]||'');
 if(!hxValidLogDate_(start)||new Date(start+'T12:00:00Z').getUTCDay()!==1)return {season:latest,today,active:false,configuration:true};
 const week=v752Week_(start,today),sheet=sheets[0],weights=v752WeightRows_(sheet);let previousSeason=null;
 if(week&&!weights.some(r=>r.week<week&&r.value!==null)&&weights.find(r=>r.week===week)?.empty){for(const old of sheets.slice(1)){const prior=v752WeightRows_(old).filter(r=>r.value!==null).at(-1);if(prior){previousSeason=prior.value;break;}}}
 return {season:latest,today,start,week,active:!!week,id:sheet.getSheetId(),weights,previousSeason};
}
function v752SafeSnapshot_(season){try{return v752Snapshot_(season);}catch(e){return {season:Number(season),error:String(e.message||e)};}}
function v752Log_(p){
 const weight=typeof p.weight==='number'?p.weight:null;
 if(!Number.isFinite(weight)||weight<=0||typeof p.request!=='string'||!/^[a-zA-Z0-9_-]{10,100}$/.test(p.request))throw Error('Enter a valid positive bodyweight in lb.');
 const current=v752Snapshot_(Number(p.season));
 if(!current.active||p.start!==current.start||Number(p.week)!==current.week)return {ok:false,expired:true,snapshot:current};
 const slot=current.weights.find(r=>r.week===current.week);
 if(!slot?.empty)return {ok:slot?.value===weight,conflict:slot?.value!==weight,snapshot:current};
 const m=hxModel_(hxSheet_(current.id),[{r:slot.row,c:2}]),i=slot.row-1;
 if(m.k!=='bodyweight'||m.meta[i]?.role!=='weight'||Number(String(m.d[i][0]).slice(-2))!==current.week||!hxAllowed_(m,i,1))throw Error('Weekly weight cell changed or is protected. Review Bodyweight in Sheets.');
 // An occupied value, including a concurrent direct edit, is never overwritten.
 const save=hxSave_({id:current.id,day:'All',request:p.request,changes:[{r:slot.row,c:2,identity:hxIdentity_(m,i),base:'',value:weight}],extra:null,info:{},advance:false});
 // Read the actual cell through the Sheets API after the receipt; a duplicate receipt alone is not confirmation.
 const snapshot=v752Snapshot_(Number(p.season)),confirmed=snapshot.start===p.start&&snapshot.weights?.find(r=>r.week===Number(p.week))?.value===weight;
 return {ok:!!confirmed,conflict:!confirmed&&(!save.ok||!snapshot.weights?.find(r=>r.week===Number(p.week))?.empty),snapshot,requestMismatch:!!save.requestMismatch};
}
