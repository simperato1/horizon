// Run with: node --test tests.mjs   (uses a simulated clock and made-up data)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from './logic.js';
import { workoutFor, phaseFor, trainedMuscles } from './plan.js';
import {dailyProgress,annualRecap,archivedYears,revealDay} from './recap.js';

const e = (date, time, place) => ({ id: date + time, type: 'poop', date, time, place });
const data = [e('2026-12-31', '23:59', 'A'), e('2027-01-01', '00:00', 'A'), e('2027-01-31', '23:59', 'a'), e('2027-02-01', '08:00', 'B'), e('2027-12-31', '23:59', 'B'), e('2028-01-01', '00:00', 'C')];

test('month totals open only after the month ends', () => {
  assert.equal(L.monthClosed(2027, 0, new Date(2027, 0, 31, 23, 59, 59)), false);
  assert.equal(L.monthClosed(2027, 0, new Date(2027, 1, 1)), true);
});
test('wrapped is hidden until December 31 local midnight and excludes other years', () => {
  assert.equal(L.wrapped(data, 2026, new Date(2027,0,1)), null);
  assert.equal(L.yearUnlocked(2026, new Date(2028,0,1)),false);
  assert.equal(L.wrapped(data, 2027, new Date(2027, 11, 30, 23, 59, 59)), null);
  assert.equal(L.wrapped(data, 2027, new Date(2027, 11, 31, 0, 0)).total,4);
  const w = L.wrapped(data, 2027, new Date(2028, 0, 1));
  assert.equal(w.total, 4);
  assert.equal(w.days, 365);
  assert.deepEqual([w.months[0], w.months[1], w.months[11]], [2, 1, 1]);
  assert.equal(w.unique, 2);
  assert.deepEqual(w.busiestMonth.names, ['January']);
  assert.equal(w.busiestDay.names.length, 4);
  assert.equal(w.places.reduce((s, p) => s + p.pct, 0), 100);
});
test('empty year is handled', () => {
  const w = L.wrapped([], 2027, new Date(2028, 0, 2));
  assert.equal(w.total, 0);
  assert.deepEqual(w.busiestMonth.names, []);
});
test('suggestions match typed text and ignore case', () => {
  assert.deepEqual(L.suggest([e('2027-01-01', '01:00', 'Library'), e('2027-01-02', '01:00', 'library'), e('2027-01-03', '01:00', 'Gym')], 'lib'), ['library']);
});
test('quick add', () => {
  const now = new Date(2027, 0, 12, 9, 0); // a Tuesday
  assert.deepEqual(L.parseQuick('water 16', now), { type: 'water', oz: 16 });
  assert.equal(L.parseQuick('spent 12 on lunch', now).amount, 1200);
  const g = L.parseQuick('Gym Friday at 5', now);
  assert.deepEqual([g.title, g.date, g.time, g.kind], ['Gym', '2027-01-15', '17:00', 'event']);
  const d = L.parseQuick('Dentist tomorrow 1:30pm', now);
  assert.deepEqual([d.title, d.date, d.time], ['Dentist', '2027-01-13', '13:30']);
  assert.equal(L.parseQuick('Call the sunday league', now).title, 'Call the league');
  assert.equal(L.parseQuick('Buy saturn poster', now).title, 'Buy saturn poster');
  assert.equal(L.parseQuick('Dentist tomorrow',now).kind,'event');
  assert.equal(L.parseQuick('task buy milk',now).kind,'task');
  assert.equal(L.parseQuick('task buy milk',now).title,'buy milk');
});
test('backup validation and merge without duplicates', () => {
  const good = { app: 'horizon', version: 1, records: data };
  assert.equal(L.checkBackup(good), good);
  assert.throws(() => L.checkBackup({ app: 'other' }));
  assert.throws(() => L.checkBackup({ ...good, records: [{ id: 'x', type: 'poop' }] }));
  assert.equal(L.mergeRecords(data, data).length, data.length);
});
test('gym plan phases and rest days', () => {
  assert.deepEqual(['2027-02-28', '2027-03-01', '2027-05-17'].map(phaseFor), [0, 1, 2]);
  assert.equal(workoutFor('2027-01-04').title, 'Full body A');
  assert.equal(workoutFor('2027-01-07').items.length, 0);
});
test('muscle map uses checked exercises from the selected day or selected week',()=>{
  const monday={type:'gym',date:'2027-01-04',done:['Chest press machine','Leg press']};
  const earlier={type:'workout',date:'2027-01-02',muscle:'back'};
  const later={type:'gym',date:'2027-01-06',done:['Dumbbell shoulder press']};
  assert.deepEqual([...trainedMuscles([monday,earlier,later],'2027-01-04')],['chest','arms','legs']);
  assert.deepEqual([...trainedMuscles([monday,earlier,later],'2027-01-04',7)],['chest','back','arms','legs']);
  assert.deepEqual([...trainedMuscles([{...monday,done:['Leg press']}],'2027-01-04')],['legs']);
  assert.deepEqual([...trainedMuscles([later],'2027-01-04')],[]);
});
test('daily steps use a 10,000 default and preserve a per-day goal',()=>{
  assert.deepEqual(L.stepSummary(null),{count:null,goal:10000,progress:0,remaining:10000});
  assert.deepEqual(L.stepSummary({count:6000,goal:8000},10000),{count:6000,goal:8000,progress:.75,remaining:2000});
  assert.deepEqual(L.stepSummary({count:12000,goal:10000}),{count:12000,goal:10000,progress:1,remaining:0});
  assert.equal(L.stepSummary({count:0}).count,0);
  assert.equal(L.validStepCount(-1),false);
  assert.equal(L.validStepCount(1000.5),false);
  assert.doesNotThrow(()=>L.checkBackup({app:'horizon',version:1,settings:{stepGoal:10000},records:[{id:'steps-2027-01-04',type:'steps',date:'2027-01-04',count:5100,goal:10000}]}));
});
test('weight tracking shows latest actual weigh-in and meaningful goal progress',()=>{
  const one={date:'2027-01-04',lb:180},two={date:'2027-01-06',lb:178};
  assert.equal(L.weightSummary([],180,160).latest,null);
  const s=L.weightSummary([two,one],180,160);
  assert.equal(s.latest.lb,178);assert.equal(s.change,-2);
  assert.equal(s.remaining,18);assert.equal(s.progress,.1);
  assert.equal(L.weightSummary([{date:'2027-01-04',lb:159}],180,160).progress,1);
});

const calendar=(lines)=>['BEGIN:VCALENDAR','VERSION:2.0',...lines,'END:VCALENDAR'].join('\r\n');
const event=(lines)=>['BEGIN:VEVENT',...lines,'END:VEVENT'];

test('calendar named zones convert to the device local time and recur across DST',()=>{
  const file=calendar(event(['UID:check-zone','SUMMARY:Training','DTSTART;TZID=America/New_York:20270307T100000','DTEND;TZID=America/New_York:20270307T110000','RRULE:FREQ=WEEKLY;COUNT=3']));
  const rows=L.parseICS(file,'2027-03-01','2027-03-31');
  assert.equal(rows.length,3);
  const instants=['2027-03-07T15:00:00Z','2027-03-14T14:00:00Z','2027-03-21T14:00:00Z'];
  assert.deepEqual(rows.map(r=>[r.date,r.time]),instants.map(t=>[L.dateKey(new Date(t)),L.timeKey(new Date(t))]));
  assert.deepEqual(rows.map(r=>r.id),['ics-check-zone-2027-03-07','ics-check-zone-2027-03-14','ics-check-zone-2027-03-21']);
});
test('calendar preserves all-day boundaries and replaces an exception by original date',()=>{
  const file=calendar([
    ...event(['UID:trip','SUMMARY:Weekend','DTSTART;VALUE=DATE:20270610','DTEND;VALUE=DATE:20270613']),
    ...event(['UID:meeting','SUMMARY:Meeting','DTSTART:20270601T100000','RRULE:FREQ=WEEKLY;COUNT=3','EXDATE:20270608T100000']),
    ...event(['UID:meeting','RECURRENCE-ID:20270615T100000','DTSTART:20270616T120000','SUMMARY:Moved meeting'])
  ]);
  const rows=L.parseICS(file,'2027-06-01','2027-06-30');
  assert.equal(rows.length,3);
  const trip=rows.find(r=>r.id==='ics-trip-2027-06-10');
  assert.equal(trip.end,'2027-06-12');assert.equal(trip.time,'');
  assert.equal(rows.find(r=>r.id==='ics-meeting-2027-06-15').date,'2027-06-16');
  assert.ok(!rows.some(r=>r.id==='ics-meeting-2027-06-08'));
  assert.equal(L.mergeRecords(rows,rows).length,3);
});
test('cancelled instances are excluded from a replacement snapshot',()=>{
  const file=calendar([
    ...event(['UID:team-series','SUMMARY:U11 Premier practice','DTSTART:20270105T180000','RRULE:FREQ=WEEKLY;COUNT=3']),
    ...event(['UID:team-series','RECURRENCE-ID:20270112T180000','STATUS:CANCELLED'])
  ]);
  const rows=L.parseICS(file,'2027-01-01','2027-01-31');
  assert.deepEqual(rows.map(r=>r.date),['2027-01-05','2027-01-19']);
});
test('calendar rejects invalid dates rather than importing rolled dates',()=>{
  assert.throws(()=>L.parseICS(calendar(event(['UID:bad','DTSTART:20270230'])), '2027-01-01','2027-12-31'));
  assert.throws(()=>L.parseICS('BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART:20270101\nEND:VCALENDAR','2027-01-01','2027-12-31'));
});
test('calendar recognizes team labels in titles, Apple calendar names and file names',()=>{
  const file=calendar(['X-WR-CALNAME:U11 Premier',
    ...event(['UID:practice','SUMMARY:Training','DTSTART:20270108T170000','LOCATION:Field 1']),
    ...event(['UID:game','SUMMARY:U13 PREMIER vs. Opponent','DTSTART:20270109T090000']),
    ...event(['UID:both','SUMMARY:U11 Premier + U13 Premier training','DTSTART:20270110T080000']),
    ...event(['UID:unknown','SUMMARY:Team meet-up','DTSTART:20270111T090000'])]);
  const rows=L.parseICS(file,'2027-01-01','2027-12-31');
  assert.deepEqual(rows.map(r=>r.coaching),[{team:'U11 Premier',kind:'Practice'},{team:'U13 Premier',kind:'Match'},{team:'U11 Premier / U13 Premier',kind:'Practice'},{team:'U11 Premier',kind:'Session'}]);
  assert.equal(rows[0].location,'Field 1');
  const named=L.parseICS(calendar(event(['UID:x','SUMMARY:Game','DTSTART:20270108T100000'])),'2027-01-01','2027-12-31','U13 Premier.ics');
  assert.deepEqual(named[0].coaching,{team:'U13 Premier',kind:'Match'});
  assert.equal(L.detectCoaching({title:'U12 Premier training'}),null);
  assert.equal(L.detectCoaching({title:'Adult soccer match'}),null);
  assert.deepEqual(L.detectCoaching({title:'Premier U13 Boys vs Example Club'}),{team:'U13 Premier',kind:'Match'});
  assert.deepEqual(L.detectCoaching({title:'Premier U11 Boys at Example Club'}),{team:'U11 Premier',kind:'Match'});
  assert.deepEqual(L.detectCoaching({title:'Premier U13 Boys - Cup Semi Final'}),{team:'U13 Premier',kind:'Match'});
  assert.deepEqual(L.detectCoaching({title:'Premier U11 Boys training at Example Field'}),{team:'U11 Premier',kind:'Practice'});
});
test('coaching notes link to a single event, follow a rescheduled UID and archive on removal',()=>{
  const make=date=>L.parseICS(calendar(event(['UID:game','SUMMARY:U11 Premier Match','DTSTART:'+date+'T170000'])),'2027-01-01','2027-12-31').map(r=>({...r,type:'item',kind:'event',source:'apple-calendar'}));
  const [one]=make('20270110');
  const first=L.coachingEntries([one]).scheduled[0];
  assert.equal(first.sourceEventId,one.id);
  const note={...first,notes:'Remember pinnies',drills:[{t:'Warmup',done:true}]};
  const [moved]=make('20270111');
  const result=L.coachingEntries([note,moved]);
  assert.equal(result.scheduled.length,1);
  assert.equal(result.scheduled[0].date,'2027-01-11');
  assert.equal(result.scheduled[0].notes,'Remember pinnies');
  assert.equal(result.scheduled[0].drills[0].done,true);
  assert.equal(result.archived.length,0);
  assert.equal(L.coachingEntries([note]).scheduled.length,0);
  assert.equal(L.coachingEntries([note]).archived[0].notes,'Remember pinnies');
});
test('backup rejects broken location and hydration settings',()=>{
  assert.throws(()=>L.checkBackup({app:'horizon',version:1,records:[],settings:{places:'Home'}}));
  assert.throws(()=>L.checkBackup({app:'horizon',version:1,records:[],settings:{waterGoal:0}}));
  assert.doesNotThrow(()=>L.checkBackup({app:'horizon',version:1,records:data,settings:{places:['Home'],cup:12,waterGoal:80}}));
});

// Render and exercise the real screen/action functions with a lightweight DOM
// and storage fixture. This tests logic and generated markup, not browser layout.
test('dashboard, quick logging, historical water and wrapped routes smoke test',async()=>{
  const {readFile}=await import('node:fs/promises');
  const elements=new Map(),classStates=new Map();
  const el=(key)=>{
    if(!elements.has(key))elements.set(key,{innerHTML:'',hidden:true,value:'',focus(){},setAttribute(){},scrollIntoView(){},getBoundingClientRect(){return {top:1000}},classList:{contains(name){return classStates.get(key)?.has(name)||false},toggle(name,force){if(!classStates.has(key))classStates.set(key,new Set());const classes=classStates.get(key);const enabled=force??!classes.has(name);if(enabled)classes.add(name);else classes.delete(name);return enabled;}},parentElement:{scrollTo(){}}});
    return elements.get(key);
  };
  const changes=new Map();
  function set(key,value){changes.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});}
  const dbRecords=new Map([
    {id:'legacy-water',type:'water',date:'2026-12-31',time:'12:00',oz:8},
    {id:'ics-stale-2027-01-05',type:'item',kind:'event',date:'2027-01-05',title:'Old event'},
    {id:'manual-task',type:'item',kind:'task',date:'2027-01-04',title:'Manual plan'},
    {id:'ics-bday-2027-01-04',type:'item',kind:'task',date:'2027-01-04',time:'',title:'Sample Birthday'},
    {id:'ics-coach-2027-01-04',type:'item',kind:'event',date:'2027-01-04',title:'Premier U13 Boys Match'},
    {id:'old-coaching-notes',type:'coach',sourceEventId:'ics-coach-2027-01-04',kind:'Match',title:'Previous match',date:'2027-01-04',time:'18:00',drills:[],notes:'Preserved old note'},
    {id:'day-2027-01-04',type:'day',date:'2027-01-04',mood:'Okay',sleep:72,journal:'Prior sample entry'},
    {id:'manual-coach',type:'coach',date:'2027-01-08',time:'09:00',title:'Manual session',kind:'Practice',drills:[]}
  ].map(r=>[r.id,r]));
  const settings={setup:true,waterGoal:80,cup:12,places:['Home','Sample place']};
  const stub={
    open:async()=>({records:[...dbRecords.values()],settings}),
    put:async r=>dbRecords.set(r.id,structuredClone(r)),
    remove:async id=>dbRecords.delete(id),
    saveSettings:async()=>{},
    replaceAll:async (rows,s)=>{dbRecords.clear();for(const r of rows)dbRecords.set(r.id,structuredClone(r));if(s)Object.assign(settings,s);},
  };
  const cssProps=new Map(),listeners=new Map();
  set('document',{documentElement:{style:{setProperty:(k,v)=>cssProps.set(k,v)}},querySelector:el,querySelectorAll:()=>[],addEventListener(name,fn){if(!listeners.has(name))listeners.set(name,[]);listeners.get(name).push(fn);},activeElement:null});set('navigator',{});set('addEventListener',()=>{});set('scrollTo',()=>{});
  set('setInterval',()=>0);set('setTimeout',()=>0);set('clearTimeout',()=>{});set('confirm',()=>false);set('__horizonFixtureDB',stub);set('__horizonFixtureNow',new Date(2027,0,4,9,30));
  try{
    let source=await readFile(new URL('./app.js',import.meta.url),'utf8');
    source=source.replace("import * as db from './db.js';","const db=globalThis.__horizonFixtureDB;");
    source=source.replace(/from '(\.\/[^']+)'/g,(_,x)=>"from '"+new URL(x,import.meta.url).href+"'");
    source=source.replace('const now = () => new Date();','const now = () => globalThis.__horizonFixtureNow;');
    source+='\nexport {V,A,ui,R,S,render,SUBMIT,syncAtmosphere};';
    const mod=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
    const view=()=>el('#view').innerHTML;
    const go=v=>mod.A.go({dataset:{v}});
    assert.equal((view().match(/class="part horizon-page/g)||[]).length,1);
    assert.match(view(),/data-sec="today"/);
    assert.match(view(),/Today.s plan/);
    assert.match(view(),/All sections/);
    assert.match(view(),/Full body A/);
    assert.match(view(),/lake-boat\.png/);
    assert.match(view(),/couple-boat\.png/);
    assert.match(view(),/canoe-rock/);
    assert.equal(mod.A.helloCanoe,undefined);
    assert.doesNotMatch(view(),/helloCanoe|canoe-facing|canoe-paddle|canoe-flight/);
    assert.doesNotMatch(view(),/class="scene[^"]*canoe-splashing/);
    go('gym'); assert.match(view(),/10,000 steps/); go('today');
    assert.equal(mod.V.journal,undefined);
    assert.doesNotMatch(view(),/s-journal|data-v="journal"|Mood history|Prior sample entry/);
    assert.equal(mod.R.find(r=>r.id==='day-2027-01-04').journal,'Prior sample entry');
    assert.equal(mod.R.find(r=>r.id==='day-2027-01-04').sleep,72);
    assert.equal(mod.R.find(r=>r.id==='day-2027-01-04').mood,'Okay');
    assert.match(view(),/sleep-quick/);
    assert.match(view(),/72\/100/);
    assert.doesNotMatch(view(),/Back up your data to Files/);
    assert.ok(view().indexOf('data-v="sleep" aria-pressed')<view().indexOf('data-v="settings" aria-pressed'));
    assert.match(view(),/class="sleep-quick card" data-a="sectionToday" data-v="sleep"/);
    assert.ok(view().indexOf('class="sleep-quick card"')<view().indexOf('class="sections-link"'));
    assert.doesNotMatch(view(),/class="column sleep-form"/);
    mod.ui.days.sleep='2027-01-03';
    mod.A.sectionToday({dataset:{v:'sleep'}});
    assert.equal(mod.ui.days.sleep,null);
    assert.equal(mod.ui.view,'sleep');
    assert.equal(mod.ui.sheet,null);
    mod.render();
    assert.match(view(),/data-sec="sleep"/);
    assert.match(view(),/name="score"/);
    mod.A.addSleep();
    assert.match(el('#sheet').innerHTML,/name="score"[^>]*value="72"/);
    assert.match(el('#sheet').innerHTML,/type="range"/);
    await mod.SUBMIT.sleep({score:'83',minutes:'455'},{dataset:{d:'2027-01-04'}});
    assert.equal(mod.R.find(r=>r.id==='day-2027-01-04').sleep,83);
    assert.equal(mod.R.find(r=>r.id==='day-2027-01-04').sleepMinutes,455);
    assert.equal(mod.R.find(r=>r.id==='day-2027-01-04').journal,'Prior sample entry');
    assert.match(view(),/83\/100 · 7h 35m/);
    mod.A.editSleep({dataset:{id:'2027-01-04'}});
    await mod.SUBMIT.sleep({score:'88',minutes:'480'},{dataset:{d:'2027-01-04'}});
    assert.equal(mod.R.filter(r=>r.type==='day'&&r.date==='2027-01-04').length,1);
    assert.match(mod.V.sleep(),/88\/100 · 8h 00m/);
    await mod.SUBMIT.sleep({score:'70',minutes:'390'},{dataset:{d:'2027-01-03'}});
    assert.match(mod.V.sleep(),/70\/100 · 6h 30m/);
    await mod.SUBMIT.sleep({score:'101',minutes:'390'},{dataset:{d:'2027-01-03'}});
    assert.equal(mod.R.find(r=>r.id==='day-2027-01-03').sleep,70);
    await mod.SUBMIT.sleep({score:'70',minutes:'390'},{dataset:{d:'2027-01-05'}});
    assert.equal(mod.R.some(r=>r.id==='day-2027-01-05'),false);
    mod.A.addTrip();
    await mod.SUBMIT.record({name:'Weekend away',start:'2027-01-16',end:'2027-01-18'});
    assert.match(mod.V.travel(),/Weekend away/);
    assert.match(mod.V.travel(),/12 days/);
    assert.match(mod.V.travel(),/trip-summary/);
    assert.match(view(),/aria-label="Add trip"/);
    go('today'); assert.match(view(),/Next trip/);
    mod.ui.day='2027-01-16';
    assert.match(mod.V.plan(),/Weekend away/);
    mod.ui.day=null;

    go('gym');
    await Promise.all([mod.A.gym({dataset:{d:'2027-01-04',v:'Chest press machine'}}),mod.A.gym({dataset:{d:'2027-01-04',v:'Leg press'}})]);
    assert.deepEqual(mod.R.find(r=>r.id==='gym-2027-01-04').done,['Chest press machine','Leg press']);
    assert.match(view(),/trained on the selected day: chest, arms, legs/);
    await mod.A.gym({dataset:{d:'2027-01-04',v:'Chest press machine'}});
    assert.match(view(),/trained on the selected day: legs/);
    mod.ui.days.gym='2027-01-06';mod.render();
    assert.match(view(),/trained on the selected day: none/);
    await mod.A.gym({dataset:{d:'2027-01-06',v:'Dumbbell shoulder press'}});
    assert.match(view(),/trained on the selected day: shoulders, arms/);
    mod.A.musclePeriod({dataset:{v:'7'}});
    assert.match(view(),/trained on the seven days ending on the selected date: shoulders, arms, legs/);
    mod.ui.days.gym='2027-01-04';mod.A.musclePeriod({dataset:{v:'1'}});
    await mod.SUBMIT.steps({count:'6000'},{dataset:{d:'2027-01-04'}});
    assert.match(view(),/4,000 steps remaining/);
    assert.match(view(),/6,000/);
    await mod.SUBMIT.steps({count:'9000'},{dataset:{d:'2027-01-04'}});
    assert.equal(mod.R.filter(r=>r.type==='steps').length,1);
    assert.equal(mod.R.find(r=>r.type==='steps').count,9000);
    await mod.SUBMIT.stepGoal({goal:'8000',apply:'day'},{dataset:{d:'2027-01-04'}});
    assert.match(view(),/Goal reached/);
    assert.equal(mod.S.stepGoal,10000);
    await mod.SUBMIT.weightGoals({startLb:'180',goalLb:'160',startDate:'2027-01-04'});
    await mod.SUBMIT.weight({lb:'179.5'});
    assert.match(view(),/179\.5/);
    assert.match(view(),/Today’s weigh-in saved/);
    await mod.SUBMIT.weight({lb:'179'});
    assert.equal(mod.R.filter(r=>r.type==='weight').length,1);
    assert.equal(mod.R.find(r=>r.type==='weight').lb,179);
    const skyBefore=cssProps.get('--sky-top'),markupBefore=view();
    mod.syncAtmosphere(new Date(2027,0,4,22,0));
    assert.notEqual(cssProps.get('--sky-top'),skyBefore);assert.equal(view(),markupBefore);
    assert.ok(el('#s-today > .scene').classList.contains('canoe-night'));
    mod.syncAtmosphere();
    assert.ok(!el('#s-today > .scene').classList.contains('canoe-night'));
    go('logs'); assert.doesNotMatch(view(),/data-a="wrapped"|Opens January|Wrapped/);
    assert.ok(!/habit tracker/i.test(view()));
    go('today');
    await mod.A.water({dataset:{d:'2027-01-04',v:'16'}});
    assert.equal(mod.R.filter(r=>r.type==='water'&&r.date==='2027-01-04').length,1);
    assert.match(view(),/16<small> \/ 80 oz/);
    assert.match(view(),/class="scene"[^>]*aria-hidden="true"/);
    assert.match(view(),/class="daily-task-bar card"/);
    const progressMarkup=view().match(/<section class="daily-task-bar card"[\s\S]*?<\/section>/)?.[0];
    assert.ok(progressMarkup);
    assert.match(progressMarkup.replace(/<[^>]+>/g,'').trim(),/^Day Progress\s+\d+%$/);
    assert.doesNotMatch(progressMarkup,/daily-task-heading|daily-task-parts|daily-part|<button/);
    assert.equal((progressMarkup.match(/class="daily-task-segment"/g)||[]).length,dailyProgress(mod.R,mod.S,'2027-01-04').units);
    assert.match(progressMarkup,new RegExp('aria-valuenow="'+dailyProgress(mod.R,mod.S,'2027-01-04').percent+'"'));

    assert.ok(view().indexOf('class="daily-task-bar card"')>view().indexOf('id="s-today"'));
    assert.ok(view().indexOf('class="daily-task-bar card"')<view().indexOf('class="page-nav-wrap"'));
    assert.doesNotMatch(view(),/class="scene[^"]*canoe-celebrating/);
    await mod.A.water({dataset:{d:'2027-01-03',v:'32'}});
    assert.equal(mod.R.filter(r=>r.type==='water'&&r.date==='2027-01-04').length,1); // historical logging must ask first
    assert.match(el('#sheet').innerHTML,/value="2027-01-03"/);
    await mod.SUBMIT.record({date:'2027-01-03',time:'12:00',oz:'32'});
    assert.equal(mod.R.find(r=>r.type==='water'&&r.date==='2027-01-03').oz,32);
    go('logs');
    mod.A.toggleNotSolid();
    assert.equal(mod.ui.logNotSolid,true);
    assert.equal((view().match(/data-a="toggleNotSolid"[^>]*aria-pressed="true"/g)||[]).length,1);
    await mod.A.poop({dataset:{v:'Home'}});
    assert.equal(mod.R.find(r=>r.type==='poop').time,'09:30');
    assert.equal(mod.R.find(r=>r.type==='poop').notSolid,true);
    assert.equal(mod.ui.logNotSolid,false);
    await mod.SUBMIT.poop({place:'Sample location'});
    assert.equal(mod.R.find(r=>r.type==='poop'&&r.place==='Sample location').notSolid,false);
    mod.A.addPoop();
    assert.match(el('#sheet').innerHTML,/name="notSolid"/);
    await mod.SUBMIT.record({place:'Earlier location',date:'2027-01-02',time:'12:00',notSolid:'yes'});
    assert.equal(mod.R.find(r=>r.place==='Earlier location').notSolid,true);
    const historical=mod.R.find(r=>r.place==='Earlier location');
    mod.A.editPoop({dataset:{id:historical.id}});
    assert.match(el('#sheet').innerHTML,/name="notSolid" value="yes" checked/);
    await mod.SUBMIT.record({place:'Earlier location',date:'2027-01-02',time:'12:00'});
    assert.equal(mod.R.find(r=>r.id===historical.id).notSolid,false);
    assert.equal((mod.V.logs().match(/class="row log-history-row not-solid-entry"/g)||[]).length,1);
    assert.match(mod.V.logs(),/not-solid-entry[^>]*>[\s\S]*?Home<\/span><\/span>/);
    assert.doesNotMatch(mod.V.logs(),/log-not-solid-label/);
    assert.match(mod.V.logs(),/>NS<\/button>/);
    assert.doesNotMatch(mod.V.logs(),/Sample location<\/span><small class="log-not-solid-label">/);
    assert.doesNotMatch(mod.V.logs(),/Earlier location<\/span><small class="log-not-solid-label">/);
    assert.match(view(),/January’s total unseals/);
    mod.ui.year=2026;mod.render();
    assert.doesNotMatch(view(),/2026 Wrapped/);
    assert.doesNotMatch(view(),/2027 Wrapped|data-a="wrapped"/);
    mod.A.wrapped({dataset:{y:'2026'}});
    assert.equal(mod.ui.view,'logs');
    go('today');
    assert.equal(mod.R.filter(L.isImportedCalendar).length,0);
    assert.equal(mod.R.some(r=>r.title==='Old event'),false);
    assert.equal(mod.R.some(r=>r.title==='Premier U13 Boys Match'),false);
    assert.equal(mod.R.some(r=>r.id==='legacy-water'),true);
    assert.equal(mod.R.some(r=>r.id==='manual-task'),true);
    assert.equal(mod.R.some(r=>r.id==='manual-coach'),true);
    assert.equal(mod.R.some(r=>r.id==='old-coaching-notes'),true);
    assert.ok(mod.R.some(r=>r.category==='holiday'&&r.kind==='event'));
    const bday=mod.R.find(r=>r.title==='Sample Birthday');
    assert.equal(bday.kind,'event');
    assert.equal(bday.repeatYearly,true);
    assert.ok(L.eventOccursOn(bday,'2028-01-04'));
    assert.match(view(),/Sample Birthday/);
    assert.doesNotMatch(view(),/data-a="done" data-id="birthday:/);
    assert.doesNotMatch(view(),/Upload.*Calendar/);
    mod.ui.days.plan=null;
    assert.equal(mod.V.plan().includes('Manual plan'),true);
    assert.equal((mod.V.plan().match(/data-week-day=/g)||[]).length,7);
    assert.doesNotMatch(mod.V.plan(),/data-a="addGoal"|>Goals</);
    assert.match(mod.V.plan(),/Sample Birthday/);
    assert.doesNotMatch(mod.V.plan(),/data-a="done"/);
    assert.match(view(),/Checklist/);
    assert.match(view(),/data-a="done" data-id="manual-task"/);
    mod.A.addEvent();
    assert.match(el('#sheet').innerHTML,/Calendar event/);
    await mod.SUBMIT.record({title:'All day sample event',date:'2027-01-04',end:'',time:'',repeat:'no'});
    const eventRec=mod.R.find(r=>r.title==='All day sample event');
    assert.equal(eventRec.kind,'event');
    await mod.A.done({dataset:{id:eventRec.id}});
    assert.equal(mod.R.find(r=>r.id===eventRec.id).done,false);
    assert.doesNotMatch(mod.V.plan(),/data-a="addTrip"/);
    mod.A.addCoach();
    assert.doesNotMatch(el('#sheet').innerHTML,/U11 Premier \/ U13 Premier/);
    assert.match(el('#sheet').innerHTML,/Drill 1 type/);
    assert.match(el('#sheet').innerHTML,/Scrimmage notes/);
    await mod.SUBMIT.record({team:'U11 Premier',kind:'Practice',title:'Manual training',date:'2027-01-04',time:'18:00',location:'Example Field',plan:'Warmup',attendance:'',notes:'Bring balls'});
    assert.match(mod.V.plan(),/Manual training/);
    assert.match(mod.V.coaching(),/Manual training/);
    assert.match(mod.V.coaching(),/Preserved old note/);
    mod.A.addCoach();
    await mod.SUBMIT.record({team:'U13 Premier',kind:'Game',opponent:'Example FC',score:'2–1',date:'2027-01-04',notes:'Good game'});
    assert.match(mod.V.coaching(),/Example FC/);
    assert.match(mod.V.coaching(),/Score: 2–1/);
    mod.A.addCoach();
    await mod.SUBMIT.record({team:'U11 Premier',kind:'Practice',date:'2027-01-04',drill1:'Passing',drill1Notes:'Two touch',drill2:'Finishing',scrimmageNotes:'Small sided'});
    assert.match(mod.V.coaching(),/Two touch/);
    assert.match(mod.V.coaching(),/Small sided/);
    assert.doesNotMatch(mod.V.plan(),/Previous match/);
    // A work shift and soccer entry share the same weekly calendar without
    // becoming checklist tasks, and moves update the underlying records.
    go('plan');mod.A.jumpToday();
    assert.match(view(),/Jan 4 – Jan 10, 2027/);
    assert.match(view(),/data-a="addWork"/);assert.match(view(),/data-a="addCoach"/);
    mod.A.calendarAdd({dataset:{d:'2027-01-06'}});
    assert.match(el('#sheet').innerHTML,/data-d="2027-01-06"/);
    mod.A.addWork({dataset:{d:'2027-01-06'}});
    assert.match(el('#sheet').innerHTML,/Work shift/);
    assert.match(el('#sheet').innerHTML,/name="date" type="date" value="2027-01-06"/);
    await mod.SUBMIT.record({title:'Cafe shift',date:'2027-01-06',time:'09:00',endTime:'17:00',location:'Cafe'});
    const shift=mod.R.find(r=>r.title==='Cafe shift');
    assert.equal(shift.category,'work');assert.equal(shift.kind,'event');
    assert.match(view(),/kind-work/);
    await mod.A.done({dataset:{id:shift.id}});assert.equal(mod.R.find(r=>r.id===shift.id).done,false);
    mod.A.calendarMoveSheet({dataset:{id:shift.id,origin:'2027-01-06'}});
    await mod.SUBMIT.calendarMove({date:'2027-01-07'});
    assert.equal(mod.R.find(r=>r.id===shift.id).date,'2027-01-07');
    assert.equal(mod.R.find(r=>r.id===shift.id).endTime,'17:00');
    mod.A.addCoach({dataset:{d:'2027-01-08'}});
    await mod.SUBMIT.record({team:'U13 Premier',kind:'Game',title:'Friday game',opponent:'Sample FC',score:'',date:'2027-01-08',time:'16:00',notes:'Note'});
    const game=mod.R.find(r=>r.title==='Friday game');
    assert.match(view(),/Sample FC/);assert.match(mod.V.coaching(),/Sample FC/);
    await mod.A.calendarMove({dataset:{id:game.id,origin:'2027-01-08',d:'2027-01-09'}});
    assert.equal(mod.R.find(r=>r.id===game.id).date,'2027-01-09');
    assert.equal(mod.R.filter(r=>r.title==='Friday game').length,1);
    assert.match(mod.V.coaching(),/Sat, Jan 9/);
    // Run the real grip pointer handlers with a simulated touch drop.
    set('requestAnimationFrame',()=>1);set('cancelAnimationFrame',()=>{});
    const touched=new Set(),classList={add:x=>touched.add(x),remove:x=>touched.delete(x)};
    const entry={classList},dropCell={dataset:{weekDay:'2027-01-10'},classList};
    const ghost={style:{},remove(){touched.add('ghost-removed');}};
    document.createElement=()=>ghost;
    document.body={append(){}};
    document.elementFromPoint=()=>({closest:()=>dropCell});
    const grip={dataset:{dragId:game.id,origin:'2027-01-09',title:'Friday game'},setPointerCapture(){touched.add('captured');},hasPointerCapture:()=>true,releasePointerCapture(){touched.add('released');},closest(sel){return sel==='.week-entry'?entry:sel.includes('data-drag-id')?this:null;}};
    const drag={target:grip,isPrimary:true,button:0,pointerId:8,clientX:250,clientY:400,preventDefault(){}};
    listeners.get('pointerdown').forEach(fn=>fn(drag));
    listeners.get('pointermove').forEach(fn=>fn({...drag,clientY:520}));
    assert.ok(touched.has('drop-target'));
    listeners.get('pointerup').forEach(fn=>fn({...drag,clientY:520}));
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(mod.R.find(r=>r.id===game.id).date,'2027-01-10');
    assert.equal(mod.R.find(r=>r.id===game.id).notes,'Note');
    assert.equal(mod.R.filter(r=>r.id===game.id).length,1);
    assert.ok(touched.has('captured')&&touched.has('released')&&touched.has('ghost-removed'));
    assert.ok(!touched.has('drop-target'));
    assert.match(mod.V.coaching(),/Sun, Jan 10/);

    const dayKey='2027-01-04';
    const liveProgress=()=>dailyProgress(mod.R,mod.S,dayKey);
    const readPercent=()=>Number(view().match(/class="daily-task-track"[^>]*aria-valuenow="(\d+)"/)[1]);
    const baseProgress=liveProgress();
    assert.ok(baseProgress.percent>0);
    assert.equal(readPercent(),baseProgress.percent);
    mod.A.addTask({dataset:{d:dayKey}});
    await mod.SUBMIT.record({title:'Priority test',date:dayKey,time:'',priority:'yes'});
    const important=mod.R.find(r=>r.title==='Priority test');
    assert.equal(important.priority,true);
    assert.equal(liveProgress().units,baseProgress.units+1);
    assert.ok(readPercent()<baseProgress.percent);
    assert.equal(readPercent(),liveProgress().percent);
    await mod.A.done({dataset:{id:important.id}});
    assert.ok(readPercent()>=baseProgress.percent);
    mod.A.editItem({dataset:{id:important.id}});
    await mod.SUBMIT.record({title:'Priority test',date:dayKey,time:'',priority:'no'});
    assert.equal(liveProgress().units,baseProgress.units);
    assert.equal(readPercent(),baseProgress.percent);
    mod.A.editItem({dataset:{id:important.id}});
    await mod.A.delete();

    mod.A.addTask({dataset:{d:'2027-01-04'}});
    await mod.SUBMIT.record({title:'Walk the dog',date:'2027-01-04',time:'',priority:'no'});
    const task=mod.R.find(r=>r.title==='Walk the dog');
    assert.equal(liveProgress().units,baseProgress.units);
    assert.equal(readPercent(),baseProgress.percent);
    globalThis.__horizonFixtureNow=new Date(2027,0,6,9,30);
    mod.A.jumpToday();
    const week=view();
    assert.match(week,/data-week-day="2027-01-06"[\s\S]*?Walk the dog[\s\S]*?Carried forward/);
    assert.equal((week.match(/<b>Walk the dog<\/b>/g)||[]).length,1);
    go('today');assert.match(view(),/Walk the dog/);
    assert.match(view(),new RegExp('data-a="done" data-id="'+task.id+'"'));
    await mod.A.done({dataset:{id:task.id}});
    assert.equal(mod.R.find(r=>r.id===task.id).date,'2027-01-06');
    assert.equal(mod.R.find(r=>r.id===task.id).done,true);
    globalThis.__horizonFixtureNow=new Date(2027,0,7,9,30);mod.render();
    assert.doesNotMatch(view(),/Walk the dog/);
    assert.equal(mod.R.filter(r=>r.title==='Walk the dog').length,1);
    globalThis.__horizonFixtureNow=new Date(2027,0,4,9,30);
    mod.ui.days.plan=null;
    // Food entries are independent by day and survive backup validation.
    go('calories');
    assert.match(view(),/No food logged for this day/);
    assert.match(view(),/data-sec="calories"/);
    mod.A.addCalorie({dataset:{meal:'Breakfast'}});
    assert.match(el('#sheet').innerHTML,/value="Breakfast" selected/);
    await mod.SUBMIT.record({name:'Toast',meal:'Breakfast',calories:'250',date:'2027-01-04',time:'08:30'});
    mod.A.addCalorie({dataset:{meal:'Snack'}});
    await mod.SUBMIT.record({name:'Yogurt',meal:'Snack',calories:'150',date:'2027-01-04',time:'09:00'});
    assert.match(view(),/<strong>400<\/strong>/);
    const toast=mod.R.find(r=>r.type==='calorie'&&r.name==='Toast');
    mod.A.editCalorie({dataset:{id:toast.id}});
    await mod.SUBMIT.record({name:'Toast',meal:'Breakfast',calories:'300',date:'2027-01-04',time:'08:30'});
    assert.match(view(),/<strong>450<\/strong>/);
    mod.A.editCalorie({dataset:{id:mod.R.find(r=>r.type==='calorie'&&r.name==='Yogurt').id}});
    await mod.A.delete();
    assert.match(view(),/<strong>300<\/strong>/);
    mod.A.addCalorie({dataset:{meal:'Dinner'}});
    await mod.SUBMIT.record({name:'Soup',meal:'Dinner',calories:'200',date:'2027-01-03',time:'18:00'});
    assert.match(view(),/<strong>300<\/strong>/);
    mod.ui.days.calories='2027-01-03';mod.render();
    assert.match(view(),/<strong>200<\/strong>/);
    assert.match(view(),/Soup/);assert.doesNotMatch(view(),/Toast/);
    mod.A.addCalorie({dataset:{meal:'Dinner'}});
    await mod.SUBMIT.record({name:'Invalid',meal:'Dinner',calories:'-1',date:'2027-01-03',time:'18:00'});
    await mod.SUBMIT.record({name:'Invalid',meal:'Dinner',calories:'',date:'2027-01-03',time:'18:00'});
    await mod.SUBMIT.record({name:'Invalid',meal:'Dinner',calories:'30',date:'2027-01-05',time:'18:00'});
    assert.equal(mod.R.filter(r=>r.type==='calorie').length,2);
    mod.A.close();
    assert.doesNotThrow(()=>L.checkBackup({app:'horizon',version:1,records:mod.R,settings:mod.S}));
    go('today');assert.match(view(),/300 kcal today/);
    mod.A.shiftSection({dataset:{v:'-1'}});assert.equal(mod.ui.view,'today');
    mod.A.shiftSection({dataset:{v:'1'}});assert.equal(mod.ui.view,'water');
    mod.A.shiftSection({dataset:{v:'1'}});assert.equal(mod.ui.view,'logs');
    go('settings');mod.A.shiftSection({dataset:{v:'1'}});assert.equal(mod.ui.view,'settings');
    // Daily target stays private, can be edited/removed, and never limits entries.
    go('calories');mod.ui.days.calories=null;mod.render();
    assert.match(view(),/Set daily target/);
    mod.A.editCalorieGoal();
    assert.match(el('#sheet').innerHTML,/Target \(kcal per day\)/);
    await mod.SUBMIT.calorieGoal({goal:'not a number'});
    assert.equal(mod.S.calorieGoal,null);
    await mod.SUBMIT.calorieGoal({goal:'2400'});
    assert.equal(mod.S.calorieGoal,2400);
    assert.match(view(),/2,100 kcal remaining to target/);
    assert.match(view(),/aria-valuemax="2400"/);
    go('today');assert.match(view(),/300 \/ 2,400 kcal today/);
    go('calories');mod.A.addCalorie({dataset:{meal:'Dinner'}});
    await mod.SUBMIT.record({name:'Sample meal',meal:'Dinner',calories:'2200',date:'2027-01-04',time:'18:00'});
    assert.match(view(),/100 kcal above target/);
    assert.equal(mod.R.filter(r=>r.type==='calorie').length,3);
    mod.ui.days.calories='2027-01-03';mod.render();
    assert.doesNotMatch(view(),/class="calorie-target"/);
    assert.match(view(),/<strong>200<\/strong>/);
    mod.ui.days.calories=null;mod.render();
    mod.A.editCalorieGoal();
    await mod.SUBMIT.calorieGoal({goal:'2600'});
    assert.match(view(),/100 kcal remaining to target/);
    assert.doesNotThrow(()=>L.checkBackup({app:'horizon',version:1,records:mod.R,settings:mod.S}));
    mod.A.editCalorieGoal();await mod.A.clearCalorieGoal();
    assert.equal(mod.S.calorieGoal,null);assert.match(view(),/Set daily target/);
    // Exercise the actual pointer event handlers, not only the direction helper.
    go('today');
    const target={closest:sel=>sel==='#section-content'?{}:null};
    const swipe=(dx,dy,t=target)=>{
      const event={target:t,isPrimary:true,button:0,pointerId:1,clientX:180,clientY:480};
      listeners.get('pointerdown').forEach(fn=>fn(event));
      listeners.get('pointerup').forEach(fn=>fn({...event,clientX:180+dx,clientY:480+dy}));
    };
    swipe(-100,5);assert.equal(mod.ui.view,'water');
    swipe(-20,150);assert.equal(mod.ui.view,'water');
    swipe(-100,5,{closest:sel=>sel==='#section-content'||sel.includes('input')?{}:null});assert.equal(mod.ui.view,'water');
    swipe(100,5);assert.equal(mod.ui.view,'today');
    for(const page of ['water','logs','plan','travel','gym','calories','coaching','money','sleep','settings']){
      go(page);assert.match(view(),new RegExp('data-sec="'+page+'"'));
      assert.equal((view().match(/class="part horizon-page/g)||[]).length,1);
    }
    // A private birthday setup must merge without wiping existing data, including
    // when a previous import already migrated the same birthday.
    mod.ui.sheet={type:'import',data:{app:'horizon',version:1,purpose:'birthday-setup',records:[{...bday,updated:0},{id:'birthday:02-02|example birthday',type:'item',kind:'event',title:'Example Birthday',date:'2027-02-02',time:'',repeatYearly:true,category:'birthday'}]}};
    await mod.A.merge();
    assert.equal(mod.R.filter(r=>r.id===bday.id).length,1);
    assert.ok(mod.R.some(r=>r.title==='Example Birthday'));
    assert.ok(mod.R.some(r=>r.id==='manual-task'));
    globalThis.__horizonFixtureNow=new Date(2027,1,1,0,0);
    mod.ui.year=2027;mod.ui.month=0;mod.render();
    assert.match(mod.V.logs(),/January total: 3/);
    assert.equal((mod.V.logs().match(/class="row log-history-row not-solid-entry"/g)||[]).length,1);
    assert.doesNotMatch(mod.V.logs(),/entries marked not solid|<strong>1<\/strong>|[Nn]ot solid total/);
    go("logs");
    mod.A.wrapped({dataset:{y:'2027'}});
    assert.ok(!view().includes('recap-slide'));
    assert.equal(mod.ui.view,'logs');
    mod.A.wrapped({dataset:{y:'2027',kind:'annual'}});
    assert.equal(mod.ui.view,'logs');
    go('settings');assert.doesNotMatch(view(),/Year-end archive|data-a="wrapped"/);
    go('today');assert.doesNotMatch(view(),/data-a="wrapped"/);
    globalThis.__horizonFixtureNow=new Date(2027,11,30,23,59,59);mod.render();
    assert.doesNotMatch(view(),/data-a="wrapped"/);
    globalThis.__horizonFixtureNow=new Date(2027,11,31,0,0);mod.render();
    assert.match(view(),/data-kind="annual" data-y="2027"/);
    mod.A.wrapped({dataset:{y:'2027',kind:'annual'}});
    assert.match(view(),/Your year in Horizon/);
    assert.match(view(),/1\/12/);
    for(const heading of ['Water','Steps','Gym','Weigh-ins','Sleep','Calories','Calendar &amp; tasks','Coaching','Trips','Money','Log']){
      mod.A.wrapStep({dataset:{v:'1'}});
      // Escape() uses numeric entities for punctuation; compare the rendered title broadly.
      const safe=heading==='Calendar &amp; tasks'?'Calendar ':heading;
      assert.ok(view().includes(safe),heading);
    }
    assert.match(view(),/12\/12/);
    assert.match(view(),/Open detailed Log Wrapped/);
    go('logs');mod.ui.year=2027;mod.render();
    assert.match(view(),/data-kind="log" data-y="2027"/);
    mod.A.wrapped({dataset:{y:'2027',kind:'log'}});
    assert.match(view(),/<strong>3<\/strong>/);
    mod.A.wrapStep({dataset:{v:'1'}});
    assert.match(view(),/Month by month/);
    mod.A.wrapStep({dataset:{v:'9'}});
    assert.match(view(),/Not solid<\/small><strong>1<\/strong>/);
    assert.match(view(),/11\/11/);
    mod.A.wrapStep({dataset:{v:'-10'}});
    assert.match(view(),/1\/11/);
    globalThis.__horizonFixtureNow=new Date(2028,0,1,0,0);
    go('today');assert.doesNotMatch(view(),/data-a="wrapped"/);
    go('logs');assert.doesNotMatch(view(),/data-a="wrapped"/);
    go('settings');assert.match(view(),/Year-end archive/);
    assert.match(view(),/data-kind="annual" data-y="2027"/);
    assert.match(view(),/data-kind="log" data-y="2027"/);
    mod.A.sections();
    assert.doesNotMatch(el('#sheet').innerHTML,/Journal/);
    assert.match(el('#sheet').innerHTML,/All sections/);
    mod.A.sectionGo({dataset:{v:'today'}});
    assert.equal((view().match(/class="part horizon-page/g)||[]).length,1);
    assert.match(view(),/data-sec="today"/);
  } finally{
    for(const [key,desc] of changes)if(desc)Object.defineProperty(globalThis,key,desc);else delete globalThis[key];
  }
});

test('local atmosphere palette shifts across the day and returns smoothly at midnight',async()=>{
  const {atmosphere,atmosphereVariables}=await import('./theme.js');
  const at=(h,m=0)=>new Date(2027,0,4,h,m);
  const dawn=atmosphere(at(6,30)),day=atmosphere(at(12)),sunset=atmosphere(at(18,30)),night=atmosphere(at(0));
  assert.equal(new Set([dawn.palette['--bg'],day.palette['--bg'],sunset.palette['--bg'],night.palette['--bg']]).size,4);
  assert.equal(dawn.phase,'dawn');assert.equal(day.phase,'daylight');assert.equal(sunset.phase,'sunset');assert.equal(night.phase,'night');
  for(const t of [dawn,day,sunset,night])for(const c of Object.values(t.palette))assert.match(c,/^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i);
  const end=atmosphere(at(23,59)).palette;
  for(const [k,c] of Object.entries(night.palette)) {
    const chan=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
    assert.ok(chan(c).every((v,i)=>Math.abs(v-chan(end[k])[i])<=2));
  }
  assert.match(atmosphereVariables(at(12))['--sun-x'],/px$/);
});
test('sun and moon follow opposite arcs using local clock, with stars fading in at night',async()=>{
  const {atmosphere}=await import('./theme.js');
  const at=h=>atmosphere(new Date(2027,0,4,h,0));
  assert.ok(at(7).sun.x<at(12).sun.x&&at(12).sun.x<at(17).sun.x);
  assert.ok(at(12).sun.y<at(7).sun.y&&at(12).sun.y<at(17).sun.y);
  assert.equal(at(12).sun.opacity,1);assert.equal(at(12).moon.opacity,0);
  assert.equal(at(0).sun.opacity,0);assert.equal(at(0).moon.opacity,1);
  assert.ok(at(23).moon.x<at(0).moon.x&&at(0).moon.x<at(5).moon.x);
  assert.equal(at(12).stars,0);assert.equal(at(0).stars,1);
});

test('offline update activates only after all new files cache successfully and preserves data storage',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {runInNewContext}=await import('node:vm');
  const source=await readFile(new URL('./sw.js',import.meta.url),'utf8');
  const events={}, calls=[];
  let failure=false;
  const cache={addAll:async files=>{
    calls.push('cache');
    assert.ok(files.some(f=>f.url==='./lake-boat.png'));
    assert.ok(files.some(f=>f.url==='./couple-boat.png'));
    assert.ok(files.some(f=>f.url==='./couple-boat-night.png'));
    assert.ok(files.some(f=>f.url==='./app.js'));
    assert.ok(files.some(f=>f.url==='./recap.js'));
    assert.ok(files.every(f=>f.options.cache==='reload'));
    if(failure)throw new Error('Incomplete download');
  }};
  const self={addEventListener:(name,fn)=>events[name]=fn,skipWaiting:async()=>calls.push('skipWaiting'),clients:{claim:async()=>calls.push('claim')}};
  const caches={open:async key=>{assert.equal(key,'horizon-v37');return cache;},keys:async()=>['horizon-v9','horizon-v10','horizon-v16','horizon-v17','horizon-v18','horizon-v19','horizon-v20','horizon-v21','horizon-v22','horizon-v23','horizon-v24','horizon-v25','horizon-v26','horizon-v27','horizon-v28','horizon-v29','horizon-v30','horizon-v31','horizon-v32','horizon-v33','horizon-v34','horizon-v35','horizon-v36','horizon-v37','another-app'],delete:async key=>calls.push('delete:'+key)};
  class Request {constructor(url,options){this.url=url;this.options=options;}}
  runInNewContext(source,{self,caches,Request});
  const dispatch=type=>{let result;events[type]({waitUntil:p=>result=p});return result;};
  failure=true;
  await assert.rejects(dispatch('install'),/Incomplete download/);
  assert.deepEqual(calls,['cache']);
  failure=false; calls.length=0;
  await dispatch('install');
  assert.deepEqual(calls,['cache','skipWaiting']);
  await dispatch('activate');
  assert.deepEqual(calls,['cache','skipWaiting','delete:horizon-v9','delete:horizon-v10','delete:horizon-v16','delete:horizon-v17','delete:horizon-v18','delete:horizon-v19','delete:horizon-v20','delete:horizon-v21','delete:horizon-v22','delete:horizon-v23','delete:horizon-v24','delete:horizon-v25','delete:horizon-v26','delete:horizon-v27','delete:horizon-v28','delete:horizon-v29','delete:horizon-v30','delete:horizon-v31','delete:horizon-v32','delete:horizon-v33','delete:horizon-v34','delete:horizon-v35','delete:horizon-v36','claim']);
});

test('trip countdown compares local calendar dates, including leap days and DST',()=>{
  assert.deepEqual(L.tripCountdown({start:'2027-01-16',end:'2027-01-18'},'2027-01-04'),{days:12,status:'upcoming',label:'12 days'});
  assert.equal(L.tripCountdown({start:'2027-03-15'},'2027-03-13').days,2);
  assert.equal(L.tripCountdown({start:'2027-11-08'},'2027-11-06').days,2);
  assert.equal(L.tripCountdown({start:'2028-03-01'},'2028-02-28').days,2);
  assert.equal(L.tripCountdown({start:'2027-01-16',end:'2027-01-18'},'2027-01-16').label,'Today');
  assert.equal(L.tripCountdown({start:'2027-01-16',end:'2027-01-18'},'2027-01-18').label,'On trip');
  assert.equal(L.tripCountdown({start:'2027-01-16',end:'2027-01-18'},'2027-01-19').label,'Completed');
  assert.equal(L.tripCountdown({start:'2027-01-16'},'2027-01-15').label,'1 day');
});

test('Not solid counts only flagged entries in the unlocked annual recap, including legacy backups',()=>{
  const rows=[{...e('2027-01-01','08:00','A'),notSolid:true},{...e('2027-02-01','09:00','B'),notSolid:false},e('2027-12-31','12:00','C'),{...e('2028-01-01','08:00','A'),notSolid:true}];
  assert.equal(L.wrapped(rows,2027,new Date(2027,11,30,23,59,59)),null);
  const stats=L.wrapped(rows,2027,new Date(2028,0,1));
  assert.equal(stats.total,3);assert.equal(stats.notSolid,1);assert.deepEqual(stats.months.slice(0,2),[1,1]);
  assert.equal(L.wrapped(rows,2028,new Date(2029,0,1)).notSolid,1);
  const backup={app:'horizon',version:1,records:rows};
  assert.equal(L.checkBackup(backup),backup);
  assert.throws(()=>L.checkBackup({...backup,records:[{...rows[0],notSolid:'yes'}]}),/damaged/);
});

test('Monday morning weigh-in reminder clears after a valid entry and returns next Monday',()=>{
 const monday=new Date(2027,0,4,8);
 const weight={type:'weight',date:'2027-01-04',lb:190};
 assert.equal(L.weighInDue([],monday),true);
 assert.equal(L.weighInDue([weight],monday),false);
 assert.equal(L.weighInDue([],new Date(2027,0,4,12)),false);
 assert.equal(L.weighInDue([],new Date(2027,0,5,8)),false);
 assert.equal(L.weighInDue([weight],new Date(2027,0,11,8)),true);
});

test('sleep values and old/new backups remain compatible',()=>{
  assert.equal(L.validSleepScore(0),true);
  assert.equal(L.validSleepScore(100),true);
  assert.equal(L.validSleepScore(101),false);
  assert.equal(L.validSleepMinutes(1440),true);
  assert.equal(L.validSleepMinutes(1441),false);
  assert.equal(L.validSleepMinutes(455.5),false);
  assert.equal(L.sleepDuration(455),'7h 35m');
  assert.equal(L.validSleepDate('2027-02-30','2027-03-01'),false);
  const old={id:'day-2027-01-01',type:'day',date:'2027-01-01',sleep:72,journal:'old'};
  const updated={...old,sleep:85,sleepMinutes:453,updated:1};
  const backup={app:'horizon',version:1,records:[old,updated]};
  assert.equal(L.checkBackup(backup),backup);
  assert.equal(L.mergeRecords([old],[updated])[0].sleepMinutes,453);
  assert.throws(()=>L.checkBackup({...backup,records:[{...updated,sleepMinutes:-1}]}),/damaged/);
});

test('two intact canoes rock independently at fixed positions and rise with the shared lake level',async()=>{
  const {lakeScene,lakeHeight}=await import('./art.js');
  const {readFile}=await import('node:fs/promises');
  const css=await readFile(new URL('./styles.css',import.meta.url),'utf8');
  assert.equal(lakeHeight(0),312);assert.equal(lakeHeight(1),250);
  for(const [progress,previous] of [[.5,.25],[1,.98],[0,.8],[1,1]]){
    const scene=lakeScene(progress,previous,{phase:100});
    const heightStyle='--lake-from:'+lakeHeight(previous)+'px;--lake-to:'+lakeHeight(progress)+'px;transform:translateY('+lakeHeight(progress)+'px)';
    assert.equal(scene.split(heightStyle).length,3);
    assert.equal((scene.match(/href="\.\/lake-boat\.png"/g)||[]).length,4);
    assert.equal((scene.match(/class="canoe-day-art" href="\.\/lake-boat\.png"/g)||[]).length,1);
    assert.equal((scene.match(/href="\.\/couple-boat\.png"/g)||[]).length,1);
    assert.equal((scene.match(/href="\.\/couple-boat-night\.png"/g)||[]).length,1);
    assert.match(scene,/translate\(151 0\)/);
    assert.match(scene,/translate\(270 0\)/);
    const delays=[...scene.matchAll(/--rock-delay:([^"]+)/g)].map(m=>m[1]);
    assert.equal(delays.length,2);assert.notEqual(delays[0],delays[1]);
    assert.match(scene,/class="canoe-rock"/);
    assert.match(scene,/class="scene"[^>]*aria-hidden="true"/);
    assert.doesNotMatch(scene,/helloCanoe|canoe-facing|canoe-hello|canoe-paddle|canoe-splash|canoe-flutter|canoe-celebration|canoe-route|tabindex/);
  }
  assert.match(css,/@keyframes canoe-rock-only/);
  assert.doesNotMatch(css,/canoe-turn|canoe-cruise|canoe-hop|canoe-hello|canoe-row/);
  assert.match(css,/prefers-reduced-motion:reduce\)\{\.canoe-rock\{animation:none!important/);
});

test('both canoes select local nighttime sleeping artwork and retain the same water level and scale',async()=>{
  const {lakeScene,canoeResting}=await import('./art.js');
  const {readFile}=await import('node:fs/promises');
  const at=(h,m)=>new Date(2027,0,4,h,m);
  for(const [h,m,night] of [[5,59,true],[6,0,false],[19,59,false],[20,0,true],[0,0,true]]){
    assert.equal(canoeResting(at(h,m)),night);
    const scene=lakeScene(.5,.4,{night:canoeResting(at(h,m))});
    assert.match(scene,night?/class="scene canoe-night"/:/class="scene"/);
    assert.equal((scene.match(/width="115" height="76.6667"/g)||[]).length,2);
    assert.match(scene,/class="lake-canoe" x="-50" y="-62.8" width="100" height="71.25"/);
    assert.match(scene,/rotate\(16 99 109\)/);
    assert.match(scene,/rotate\(14 221 136\)/);
    assert.match(scene,/class="sleep-dog-eyelid" d="M110 39 Q117 49 125 41"/);
    assert.match(scene,/class="sleep-bird-eyelid" d="M220.5 106.5 Q225 114 230.2 107"/);
    assert.equal((scene.match(/transform:translateY\(281px\)/g)||[]).length,2);
  }
  const css=await readFile(new URL('./styles.css',import.meta.url),'utf8');
  assert.match(css,/\.canoe-night-art\{display:none\}/);
  assert.match(css,/\.canoe-night \.canoe-day-art\{display:none\}/);
  assert.match(css,/\.canoe-night \.canoe-night-art\{display:inline\}/);
});

test('horizontal swipe direction and page boundaries',()=>{
  const pages=['today','water','logs'];
  assert.equal(L.adjacentSection(pages,'today',1),'water');
  assert.equal(L.adjacentSection(pages,'logs',1),null);
  assert.equal(L.adjacentSection(pages,'today',-1),null);
  assert.equal(L.adjacentSection(pages,'water',-1),'today');
  assert.equal(L.sectionSwipeDirection(-90,20),1);
  assert.equal(L.sectionSwipeDirection(90,20),-1);
  assert.equal(L.sectionSwipeDirection(30,0),0);
  assert.equal(L.sectionSwipeDirection(100,100),0);
});
test('calorie records validate and daily totals are independent',()=>{
  const r={id:'food-1',type:'calorie',name:'Example',meal:'Lunch',calories:500,date:'2027-01-04',time:'12:00'};
  assert.equal(L.validCalorieRecord(r),true);
  assert.equal(L.validCalorieRecord({...r,calories:0}),true);
  for(const patch of [{calories:-1},{calories:2.5},{calories:NaN},{name:' '},{meal:'Nonsense'},{date:'2027-02-30'},{time:'99:00'}])assert.equal(L.validCalorieRecord({...r,...patch}),false);
  assert.equal(L.calorieTotal([r,{...r,date:'2027-01-03'}, {...r,type:'water'}],r.date),500);
  assert.doesNotThrow(()=>L.checkBackup({app:'horizon',version:1,records:[r]}));
});

test('calorie reference is optional, validated and never changes logged intake',()=>{
  assert.equal(L.calorieProgress(1000,null),null);
  assert.deepEqual(L.calorieProgress(1500,2400),{goal:2400,total:1500,remaining:900,above:0,progress:0.625});
  assert.deepEqual(L.calorieProgress(2700,2400),{goal:2400,total:2700,remaining:0,above:300,progress:1});
  for(const invalid of [0,-1,NaN,2.5,'2400'])assert.equal(L.validCalorieGoal(invalid),false);
  for(const settings of [{},{calorieGoal:null},{calorieGoal:2400}])assert.doesNotThrow(()=>L.checkBackup({app:'horizon',version:1,records:[],settings}));
  assert.throws(()=>L.checkBackup({app:'horizon',version:1,records:[],settings:{calorieGoal:-1}}),/calorie target/);
});

test('keeps the darker Home Screen icon and caches the original canoe artwork',async()=>{
 const {readFile}=await import('node:fs/promises');
 const read=path=>readFile(new URL(path,import.meta.url));
 const sw=(await read('./sw.js')).toString();
 for(const size of [180,192,512]){
  const icon=await read('./icon-'+size+'.png');
  assert.equal(icon.readUInt32BE(16),size);assert.equal(icon.readUInt32BE(20),size);
  assert.ok(sw.includes('./icon-'+size+'.png?v=30'));
 }
 assert.ok(sw.includes('./lake-boat.png'));
 assert.ok(sw.includes('./couple-boat.png'));
 assert.ok(sw.includes('./couple-boat-night.png'));
 for(const path of ['./couple-boat.png','./couple-boat-night.png']){
  const art=await read(path);
  assert.equal(art.readUInt32BE(16),1536);assert.equal(art.readUInt32BE(20),1024);
 }
 assert.ok(!sw.includes('./canoe.js'));
});

test('day progress includes water and priorities before gym starts and separate categories after start',()=>{
  const date='2027-01-04',pre='2027-01-03',settings={waterGoal:80,stepGoal:10000,calorieGoal:2200};
  const gym=workoutFor(date).items;
  const after=[
    {type:'water',date,oz:40},
    {type:'steps',id:'steps-'+date,date,count:5000,goal:10000},
    {type:'gym',id:'gym-'+date,date,done:[gym[0].name,gym[1].name,'unknown',gym[0].name]},
    {type:'item',date,kind:'task',priority:true,done:true,title:'Task 1'},
    {type:'item',date,kind:'task',priority:true,done:false,title:'Task 2'},
    {type:'item',date,kind:'event',priority:true,done:true,title:'Event'},
    {type:'item',date,kind:'task',priority:true,category:'holiday',done:true,title:'Holiday'},
    {type:'item',date,kind:'task',priority:true,category:'birthday',done:true,title:'Birthday'},
    {type:'item',date,kind:'task',priority:true,source:'apple-calendar',done:true,title:'Import'},
    {type:'calorie',date,time:'12:00',name:'Food',meal:'Lunch',calories:2300}
  ];
  const before=after.map(r=>({...r,date:pre,id:r.id?.replace(date,pre)}));
  const p=dailyProgress([...before,...after],settings,pre);
  assert.deepEqual(p.parts.map(r=>r.key),['water','task','task']);assert.equal(p.percent,50);
  const q=dailyProgress([...before,...after],settings,date);
  assert.deepEqual(q.parts.map(r=>r.key),['water','steps','gym','weight','task','task','calories']);
  assert.equal(q.units,7);assert.equal(q.parts[2].current,2);assert.equal(q.parts[3].fraction,0);
  assert.deepEqual(q.parts.filter(r=>r.key==='task').map(r=>r.fraction),[1,0]);
  assert.equal(q.parts.at(-1).status,'Above target');
  assert.equal(q.parts.at(-1).fraction,1); // food logging, not intake, is completion
  assert.equal(q.percent,Math.round((.5+.5+2/gym.length+1+1)/7*100));
  assert.equal(q.finished,2);
  const weigh=dailyProgress([...before,...after,{type:'weight',date,lb:190}],settings,date);
  assert.equal(weigh.units,q.units);
  assert.equal(weigh.parts.find(r=>r.key==='weight').fraction,1);
  assert.equal(weigh.parts.find(r=>r.key==='gym').fraction,q.parts.find(r=>r.key==='gym').fraction);
  assert.equal(weigh.parts.find(r=>r.key==='steps').fraction,.5);
  assert.equal(weigh.finished,3);
  for(const calories of [0,1800,2200,3000]){
    const v=dailyProgress([...before,...after.map(r=>r.type==='calorie'?{...r,calories}:r)],settings,date);
    assert.equal(v.percent,q.percent);
  }
  const rest=dailyProgress([],settings,'2027-01-07');
  assert.deepEqual(rest.parts.map(r=>r.key),['water','steps','calories']);
  assert.equal(rest.percent,0);
  assert.deepEqual(dailyProgress([],{waterGoal:80},'2027-01-07').parts.map(r=>r.key),['water','steps']);
  assert.equal(dailyProgress([{type:'water',date:pre,oz:79.9}],settings,pre).percent,99);
  assert.equal(dailyProgress([{type:'water',date:pre,oz:160}],settings,pre).percent,100);
});

test('day progress has one segment per independent gym requirement and priority task',()=>{
  const date='2027-01-04',settings={waterGoal:80,stepGoal:10000};
  const rows=[{type:'water',date,oz:80},{type:'steps',date,count:10000,goal:10000},
    {type:'gym',date,done:workoutFor(date).items.map(i=>i.name)},{type:'weight',date,lb:192},
    {type:'item',kind:'task',date,priority:true,done:true,title:'Walk dog'},
    {type:'item',kind:'task',date,priority:true,done:true,title:'Wash car'}];
  const p=dailyProgress(rows,settings,date);
  assert.equal(p.units,6);assert.equal(p.finished,6);assert.equal(p.percent,100);
  for(const key of ['gym','weight','steps']){
    const incomplete=dailyProgress(rows.filter(r=>r.type!==key),settings,date);
    assert.equal(incomplete.units,6);
    assert.equal(incomplete.finished,5);
    assert.equal(incomplete.percent,83);
    assert.equal(incomplete.parts.find(r=>r.key===key).fraction,0);
  }
  assert.deepEqual(dailyProgress([],settings,'2027-01-03').parts.map(p=>p.key),['water']);
  assert.deepEqual(dailyProgress([],settings,'2027-01-07').parts.map(p=>p.key),['water','steps']);
  assert.deepEqual(dailyProgress([],settings,'2027-01-05').parts.map(p=>p.key),['water','steps','gym']);
});

test('adding priorities immediately lowers progress, ordinary tasks do not, and priority dates stay fixed',()=>{
  const date='2027-01-01',tomorrow='2027-01-02',settings={waterGoal:80};
  const water={id:'w',type:'water',date,oz:80};
  const normal={id:'n',type:'item',kind:'task',date,priority:false,done:false,title:'Tidy up'};
  const priority={id:'p',type:'item',kind:'task',date,priority:true,done:false,title:'Pay bill'};
  const future={...priority,id:'f',date:tomorrow};
  const progress=rows=>dailyProgress(rows,settings,date);
  assert.equal(progress([water,normal,future]).percent,100);
  assert.equal(progress([water,normal,priority,future]).units,2);
  assert.equal(progress([water,normal,priority,future]).percent,50);
  assert.equal(progress([water,normal,{...priority,done:true},future]).percent,100);
  assert.equal(progress([water,normal,{...priority,priority:false},future]).percent,100);
  assert.equal(progress([priority]).percent,0);
  assert.equal(progress([water,normal,{...priority,date:tomorrow},future]).percent,100);
  assert.equal(L.taskDate(normal,tomorrow),tomorrow);
  assert.equal(L.taskDate(priority,tomorrow),date);
  assert.deepEqual(L.calendarRecordsOn([normal,priority],date,tomorrow),[priority]);
  assert.deepEqual(L.calendarRecordsOn([normal,priority],tomorrow,tomorrow),[normal]);
  assert.equal(dailyProgress([priority,normal],settings,tomorrow).units,1);
  assert.equal(L.moveCalendarRecord(priority,date,tomorrow,tomorrow).date,tomorrow);
  assert.deepEqual(L.completeTask(priority,tomorrow),{...priority,done:true});
  assert.deepEqual(L.completeTask(normal,tomorrow),{...normal,date:tomorrow,done:true});
  const carried={...normal,date:'2026-12-31'};
  assert.equal(progress([water,carried]).percent,100);
});

test('annual recap is date-gated, year-scoped, and covers saved data across sections',()=>{
 const date='2027-01-04',items=workoutFor(date).items;
 const rows=[
   {type:'water',date,oz:16},{type:'water',date,oz:32},{type:'water',date:'2027-02-01',oz:32},
   {type:'water',date:'2026-12-31',oz:100},{type:'water',date:'2028-01-01',oz:100},
   {type:'day',date,sleep:90,sleepMinutes:480},{type:'day',date:'2027-01-05',sleep:70},
   {type:'steps',date,count:10000,goal:10000},{type:'steps',date:'2027-01-05',count:5000,goal:10000},{type:'steps',date:'2027-01-06',count:null,goal:10000},
   {type:'gym',date,done:items.map(i=>i.name)},{type:'workout',date:'2027-01-05',exercise:'Bike'},
   {type:'weight',date,lb:190},{type:'weight',date:'2027-06-01',lb:185},
   {type:'item',date,kind:'task',done:true},{type:'item',date,kind:'task',done:false},
   {type:'item',date,kind:'event',category:'holiday'},{type:'item',date:'2026-02-01',kind:'event',category:'birthday',repeatYearly:true},
   {type:'item',date,kind:'event'},{type:'item',date,kind:'event',category:'work',time:'09:00',endTime:'17:00'},{type:'item',date,kind:'event',source:'apple-calendar'},
   {type:'goal',date,milestones:[{t:'A',done:true},{t:'B',done:false}]},
   {type:'calorie',date,time:'12:00',name:'Meal',meal:'Lunch',calories:500},
   {type:'coach',date,kind:'Practice',team:'U11 Premier'},{type:'coach',date,kind:'Game',team:'U13 Premier'},
   {type:'trip',start:'2026-12-31',end:'2027-01-02',name:'One'},
   {type:'trip',start:'2027-01-02',end:'2027-01-03',name:'Two'},
   {type:'money',date,kind:'income',amount:10000},{type:'money',date,kind:'expense',amount:2000,category:'Food'},
   e(date,'08:00','Home'),{...e(date,'12:00','Home'),notSolid:true}
 ];
 const before=new Date(2027,11,30,23,59,59),at=new Date(2027,11,31,0,0);
 assert.equal(annualRecap(rows,2027,before),null);
 assert.equal(annualRecap(rows,2026,at),null);
 assert.deepEqual(archivedYears(rows,before),[]);
 assert.equal(revealDay(before),false);assert.equal(revealDay(at),true);
 const a=annualRecap(rows,2027,at);
 assert.deepEqual(a.water,{total:80,days:2,entries:3,average:40,gallons:.625});
 assert.equal(a.steps.total,15000);assert.equal(a.steps.average,7500);assert.equal(a.steps.goalDays,1);assert.equal(a.steps.goalRecords,2);
 assert.equal(a.gym.full,1);assert.equal(a.gym.days,2);assert.equal(a.gym.checks,items.length);
 assert.deepEqual(a.weight,{count:2,first:190,last:185,change:-5});
 assert.equal(a.sleep.nights,2);assert.equal(a.sleep.scoreAverage,80);assert.equal(a.sleep.minutesAverage,480);
 assert.deepEqual(a.calories,{entries:1,days:1,total:500,average:500});
 assert.deepEqual(a.plan,{events:1,work:1,workMinutes:480,holidays:1,birthdays:1,tasks:2,done:1,goals:1,milestones:2,milestonesDone:1});
 assert.equal(a.coaching.practices,1);assert.equal(a.coaching.games,1);
 assert.deepEqual(a.travel,{trips:2,days:3,places:['One','Two']});
 assert.equal(a.money.net,8000);assert.equal(a.money.categories[0][0],'Food');
 assert.deepEqual(a.log,{total:2,days:1,places:1}); // NS total only in detailed log recap
 assert.deepEqual(archivedYears(rows,at),[2027]);
 assert.deepEqual(archivedYears(rows,new Date(2028,0,1)),[2027]);
 const empty=annualRecap([],2028,new Date(2028,11,31));
 assert.equal(empty.days,366);assert.equal(empty.sleep.minutesAverage,null);assert.equal(empty.calories.average,null);
});

test('weekly calendar rolls overdue tasks to today and never duplicates or drags fixed holidays',()=>{
 const pending={id:'t',type:'item',kind:'task',title:'Walk the dog',date:'2027-01-01',done:false};
 const event={id:'e',type:'item',kind:'event',title:'Appointment',date:'2027-01-03',time:'10:00',end:'2027-01-04'};
 const work={id:'w',type:'item',kind:'event',category:'work',title:'Work',date:'2027-01-04',time:'09:00',endTime:'17:00'};
 const coach={id:'c',type:'coach',team:'U11 Premier',date:'2027-01-04',time:'16:00',kind:'Practice',drills:[],notes:'Passing'};
 const trip={id:'p',type:'trip',start:'2027-01-05',end:'2027-01-07',name:'Trip'};
 const holiday={id:'h',type:'item',kind:'event',category:'holiday',date:'2027-01-04'};
 const birthday={id:'b',type:'item',kind:'event',category:'birthday',repeatYearly:true,date:'2026-01-04'};
 const rows=[pending,event,work,coach,trip,holiday,birthday];
 assert.deepEqual(L.calendarRecordsOn(rows,'2027-01-01','2027-01-04'),[]);
 assert.equal(L.calendarRecordsOn(rows,'2027-01-04','2027-01-04').length,6);
 assert.equal(L.calendarRecordsOn(rows,'2027-01-05','2027-01-05').filter(r=>r.id==='t').length,1);
 assert.equal(L.calendarRecordsOn(rows,'2027-01-04','2027-01-05').some(r=>r.id==='t'),false);
 const done=L.completeTask(pending,'2027-01-05');
 assert.deepEqual(done,{...pending,date:'2027-01-05',done:true});
 assert.equal(L.calendarRecordsOn([done],'2027-01-06','2027-01-06').length,0);
 assert.equal(L.calendarRecordsOn([done],'2027-01-05','2027-01-06').length,1);
 assert.equal(L.completeTask(event,'2027-01-04'),null);
 assert.equal(L.moveCalendarRecord(pending,'2027-01-04','2027-01-02','2027-01-04'),null);
 assert.equal(L.moveCalendarRecord(pending,'2027-01-04','2027-01-07','2027-01-04').date,'2027-01-07');
 assert.deepEqual(L.moveCalendarRecord(event,'2027-01-04','2027-01-06','2027-01-04'),{...event,date:'2027-01-05',end:'2027-01-06'});
 assert.deepEqual(L.moveCalendarRecord(work,'2027-01-04','2027-01-08','2027-01-04'),{...work,date:'2027-01-08'});
 assert.deepEqual(L.moveCalendarRecord(coach,'2027-01-04','2027-01-09','2027-01-04'),{...coach,date:'2027-01-09'});
 assert.deepEqual(L.moveCalendarRecord(trip,'2027-01-06','2027-01-08','2027-01-04'),{...trip,start:'2027-01-07',end:'2027-01-09'});
 assert.equal(L.moveCalendarRecord(holiday,'2027-01-04','2027-01-05','2027-01-04'),null);
 assert.equal(L.moveCalendarRecord(birthday,'2027-01-04','2027-01-05','2027-01-04'),null);
 assert.equal(L.moveCalendarRecord(coach,'2027-01-03','2027-01-06','2027-01-04'),null);
});
