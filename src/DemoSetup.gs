/** Optional, editor-run bootstrap. Creates a NEW workbook only; never copies a user's history.
 * The sample is an illustrative software fixture, not an individualized exercise prescription.
 */
function demoWeekRows_(){
  const rows=[], pad=r=>[...r,...Array(Math.max(0,6-r.length)).fill('')].slice(0,6);
  const add=(...r)=>rows.push(pad(r));
  const day=(n,d,title)=>add('DAY '+n+' · '+d.toUpperCase()+' — '+title,'','','','','Not started');
  const strength=(name,sets,target)=>{for(let i=1;i<=sets;i++)add(name,String(i),target,'','','2–3');};
  const header=()=>add('Exercise','Set','Target reps','Actual reps','Load (lb)','RIR');
  day(1,'Monday','Upper A');header();strength('Dumbbell Bench Press',2,'8–12');strength('Seated Cable Row',2,'8–12');strength('Cable Lateral Raise',2,'12–15');add('');
  day(2,'Tuesday','Lower A');header();strength('Hack Squat',2,'8–12');strength('Standing Calf Raise',2,'12–15');strength('Cable Crunch',2,'12–15');add('');
  day(3,'Wednesday','Upper B + Easy Run');header();strength('Lat Pulldown',2,'8–12');strength('Incline Dumbbell Press',2,'8–12');add('Run','Target','Actual','Time','RPE');add('Wednesday easy run','2 mi','','','Easy');add('');
  day(4,'Friday','Lower B');header();strength('Leg Press',2,'8–12');strength('Seated Leg Curl',2,'10–15');strength('Standing Calf Raise',2,'12–15');add('');
  day(5,'Saturday','HYROX Conditioning');add('Step','Target','Actual','Time','Load / RPE');add('RUN 1','400 m','','','Easy');add('SkiErg','250 m','','','Easy');add('RUN 2','400 m','','','Easy');add('RowErg','250 m','','','Easy');add('Wall balls','10 reps','','','Light');
  return rows;
}
function createDemoWorkbook(){
  const lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    const props=PropertiesService.getScriptProperties();
    if(props.getProperty('HYBRID_SPREADSHEET_ID'))throw Error('A workbook is already configured. Use a fresh standalone Apps Script project; nothing was changed.');
    const ss=SpreadsheetApp.create('The Hybrid Project — Sample Programme');
    ss.setSpreadsheetTimeZone('America/Chicago');
    const home=ss.getSheets()[0];home.setName('Home');home.getRange('A1:A3').setValues([['H/S. The Hybrid Project'],['Synthetic 16-week sample; all actuals start blank.'],['Use as a software demonstration, not individualized training advice.']]);
    for(let w=1;w<=16;w++){
      const sheet=ss.insertSheet('Week '+String(w).padStart(2,'0')), rows=demoWeekRows_(),meta=hxSchema_(rows,'training');
      sheet.getRange(1,1,rows.length,6).setNumberFormat('@').setValues(rows);
      sheet.setColumnWidth(1,270);sheet.setColumnWidths(2,5,125);
      meta.forEach((m,i)=>{if(m.role==='status'||m.header)sheet.getRange(i+1,1,1,6).setBackground('#23231f').setFontColor('#ece5d6').setFontWeight('bold');if(m.role==='status')sheet.getRange(i+1,6).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Not started','Complete','Modified','Skipped'],true).setAllowInvalid(false).build());if(m.role==='set')sheet.getRange(i+1,4,1,2).setNumberFormat('0.##');});
    }
    const weights=ss.insertSheet('Bodyweight');const wt=[['Week','Weight (lb)','Change vs Week 1 (lb)','Notes']];for(let w=1;w<=16;w++)wt.push(['Week '+String(w).padStart(2,'0'),'','','']);weights.getRange(1,1,wt.length,4).setValues(wt);weights.setFrozenRows(1);
    for(let i=2;i<=17;i++)weights.getRange(i,3).setFormula('=IF(OR(B'+i+'="",$B$2=""),"",B'+i+'-$B$2)');
    const ref=ss.insertSheet('Reference');ref.getRange(1,1,7,3).setValues([['WEEKLY SPLIT','',''],['Monday','Upper A','45 min'],['Tuesday','Lower A','45 min'],['Wednesday','Upper B + run','60 min'],['Friday','Lower B','45 min'],['Saturday','Conditioning','30 min'],['SET LOGGING','Enter only actual performed results.','']]);
    SpreadsheetApp.flush();props.setProperty('HYBRID_SPREADSHEET_ID',ss.getId());
    Logger.log('Created private sample workbook: '+ss.getUrl()+'. Set HYBRID_ALLOW_LIVE_V74=YES and run setupV74 in a separate execution.');
    return {url:ss.getUrl(),weeks:16,next:'Set HYBRID_ALLOW_LIVE_V74=YES, then run setupV74.'};
  }finally{lock.releaseLock();}
}
