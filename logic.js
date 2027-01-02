// Pure functions only (no DOM, no storage) so they can be tested with a simulated clock.
export const pad = (n) => String(n).padStart(2, '0');
export const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const timeKey = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const fromKey = (k, t = '12:00') => new Date(`${k}T${t}:00`);
export const addDays = (k, n) => { const d = fromKey(k); d.setDate(d.getDate() + n); return dateKey(d); };
export const monday = (k) => addDays(k, -((fromKey(k).getDay() + 6) % 7));
// Compare calendar dates in UTC, not elapsed local milliseconds (DST-safe).
export function tripCountdown(trip, today) {
  const days = Math.round((Date.parse(trip.start+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/864e5);
  if(days>0)return {days,status:'upcoming',label:days === 1 ? '1 day' : days.toLocaleString('en-US')+' days'};
  if(days===0)return {days:0,status:'today',label:'Today'};
  if((trip.end||trip.start)>=today)return {days:0,status:'active',label:'On trip'};
  return {days:0,status:'past',label:'Completed'};
}
export const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

// A month's total is revealed once the device-local month has ended.
export const monthClosed = (year, month, now) => now >= new Date(year, month + 1, 1);
// A year's recap first unlocks at device-local midnight on December 31.
export const FIRST_WRAPPED_YEAR = 2027;
export const yearUnlocked = (year, now) => Number.isInteger(year) && year >= FIRST_WRAPPED_YEAR && now >= new Date(year, 11, 31);

export const cleanPlace = (s) => s.trim().replace(/\s+/g, ' ');
export function placeList(entries) {
  const m = new Map();
  for (const e of entries) {
    const k = e.place.toLowerCase();
    const p = m.get(k) || { name: e.place, n: 0, last: '' };
    p.n++;
    if (e.date + e.time >= p.last) { p.last = e.date + e.time; p.name = e.place; }
    m.set(k, p);
  }
  return [...m.values()].sort((a, b) => b.n - a.n || b.last.localeCompare(a.last));
}
export const suggest = (entries, q) => {
  const t = q.trim().toLowerCase();
  return placeList(entries).filter((p) => !t || p.name.toLowerCase().includes(t)).slice(0, 4).map((p) => p.name);
};

const top = (pairs) => {
  const max = Math.max(0, ...pairs.map((p) => p[1]));
  return { max, names: max ? pairs.filter((p) => p[1] === max).map((p) => p[0]) : [] };
};
const tally = (list, f) => list.reduce((m, x) => m.set(f(x), (m.get(f(x)) || 0) + 1), new Map());

// Returns null while locked, so no caller can read a year total early.
export function wrapped(all, year, now) {
  if (!yearUnlocked(year, now)) return null;
  const list = all.filter((e) => e.date.startsWith(year + '-'));
  const days = (new Date(Date.UTC(year + 1, 0, 1)) - new Date(Date.UTC(year, 0, 1))) / 864e5;
  const months = MONTHS.map((_, i) => list.filter((e) => +e.date.slice(5, 7) === i + 1).length);
  const places = placeList(list).map((p) => ({ name: p.name, n: p.n, pct: Math.round((p.n / list.length) * 100) }));
  const weekdayNames = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const wk = weekdayNames.map((n, i) => [n, list.filter((e) => fromKey(e.date).getDay() === i).length]);
  const parts = [['Morning (5–12)', 5, 12], ['Afternoon (12–5)', 12, 17], ['Evening (5–10)', 17, 22], ['Night (10–5)', 22, 29]]
    .map(([n, a, b]) => [n, list.filter((e) => { let h = +e.time.slice(0, 2); if (h < 5) h += 24; return h >= a && h < b; }).length]);
  const dayCounts = tally(list, (e) => e.date);
  const sortedDays = [...dayCounts.keys()].sort();
  let gap = 0;
  for (let i = 1; i < sortedDays.length; i++) gap = Math.max(gap, Math.round((fromKey(sortedDays[i]) - fromKey(sortedDays[i - 1])) / 864e5) - 1);
  return {
    total: list.length, notSolid: list.filter(e=>e.notSolid===true).length, days, months, places, unique: places.length,
    perDay: list.length / days, activeDays: dayCounts.size,
    busiestMonth: top(MONTHS.map((n, i) => [n, months[i]])),
    busiestDay: top([...dayCounts]), weekdays: wk, topWeekday: top(wk), parts, topPart: top(parts), longestGap: gap,
  };
}

const WEEKDAYS = ['sun','mon','tue','wed','thu','fri','sat'];
// Understands: "water 16", "spent 12 on lunch", "earned 50 tutoring", "Gym Friday at 5", "Dentist tomorrow 1:30pm".
export function parseQuick(text, now) {
  let s = text.trim();
  if (!s) return null;
  let m = s.match(/^water\s+(\d{1,3})(\s*oz)?$/i);
  if (m && +m[1] > 0) return { type: 'water', oz: +m[1] };
  m = s.match(/^(spent|paid|earned|got)\s+\$?(\d+(?:\.\d{1,2})?)\s*(?:on|for|from)?\s*(.*)$/i);
  if (m) {
    const kind = /spent|paid/i.test(m[1]) ? 'expense' : 'income';
    return { type: 'money', kind, amount: Math.round(+m[2] * 100), category: m[3] || 'Other' };
  }
  // Calendar entries never become checklist items solely because they lack a time.
  // A checklist entry must use the task/todo prefix or the dedicated task form.
  const asTask=/^(?:task|todo|to-do)\s+/i.test(s);
  if(asTask)s=s.replace(/^(?:task|todo|to-do)\s+/i,'');
  let date = dateKey(now), time = '', said = false;
  s = s.replace(/\b(today|tonight|tomorrow)\b/i, (w) => { said = true; if (/tomorrow/i.test(w)) date = addDays(date, 1); return ''; });
  if (!said) s = s.replace(/\b(?:on\s+|next\s+)?(sun|mon|tue|wed|thu|fri|sat)(?:day|sday|nesday|rsday|urday|s|rs|r)?\b/i, (w, d) => {
    let n = (WEEKDAYS.indexOf(d.toLowerCase()) - now.getDay() + 7) % 7;
    if (n === 0 && /next/i.test(w)) n = 7;
    date = addDays(dateKey(now), n); return '';
  });
  s = s.replace(/\b(?:at\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?|(\d{1,2})(?::(\d{2}))?\s*(am|pm)|(\d{1,2}):(\d{2}))(?![\w])/i, (w, h1, m1, a1, h2, m2, a2, h3, m3) => {
    let h = +(h1 ?? h2 ?? h3); const mi = +(m1 ?? m2 ?? m3 ?? 0); const ap = (a1 || a2 || '').toLowerCase();
    if (h > 23 || mi > 59) return w;
    if (ap === 'pm' && h < 12) h += 12; else if (ap === 'am' && h === 12) h = 0; else if (!ap && h >= 1 && h <= 7) h += 12;
    time = `${pad(h)}:${pad(mi)}`; return '';
  });
  const title = cleanPlace(s);
  return title ? { type: 'item', kind: asTask ? 'task' : 'event', title, date, time, priority: false, done: false } : null;
}

// Apple Calendar export reader: event-local dates and times are converted using IANA
// zones on the device. Recurrences are expanded in their original timezone, not
// at a fixed device time. Common daily/weekly/monthly/yearly rules are supported.
const zonedFormatters = new Map();
const fmtFor = zone => {
  if(!zonedFormatters.has(zone)) zonedFormatters.set(zone,new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}));
  return zonedFormatters.get(zone);
};
function zoneParts(instant,zone) {
  const p=Object.fromEntries(fmtFor(zone).formatToParts(instant).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));
  return {date:p.year+'-'+p.month+'-'+p.day,time:p.hour+':'+p.minute,second:+p.second};
}
function rawDate(v,zone='') {
  const m=String(v||'').match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z)?)?$/);
  if(!m) throw new Error('Bad calendar date');
  const [,y,mo,d,h,mi,sec,z]=m, date=y+'-'+mo+'-'+d, time=h?h+':'+mi:'';
  if(!isDate(date)||(time&&!isTime(time))) throw new Error('Bad calendar date');
  return {date,time,second:+sec||0,zone:h?(z?'UTC':zone):''};
}
function instantFor(w,date=w.date) {
  const base=Date.parse(date+'T'+(w.time||'00:00')+':'+pad(w.second||0)+'Z');
  if(!w.zone) return new Date(date+'T'+(w.time||'00:00')+':'+pad(w.second||0));
  if(w.zone==='UTC') return new Date(base);
  // Solve the wall-time offset with Intl, which includes daylight-saving rules.
  let guess=base;
  for(let i=0;i<5;i++) {
    const p=zoneParts(new Date(guess),w.zone), wall=Date.parse(p.date+'T'+p.time+':'+pad(p.second)+'Z'), next=guess+base-wall;
    if(next===guess) return new Date(guess);
    guess=next;
  }
  return new Date(guess);
}
function localWhen(w,date=w.date) {
  if(!w.time||!w.zone) return {date,time:w.time};
  const t=instantFor(w,date);
  return {date:dateKey(t),time:timeKey(t)};
}
const daysBetween=(a,b)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/864e5);
function dateInZone(w,zone) {
  return w.zone&&zone&&w.time?zoneParts(instantFor(w),zone).date:w.date;
}
const calendarText = (v) => cleanPlace(String(v || '').replace(/\\n/gi,' ').replace(/\\(.)/g,'$1'));
const teamLabels = (text) => [...new Set([...String(text || '').matchAll(/\bu[\s-]*(11|13)(?:[\s_-]+(?:boys|girls|b|g))?[\s_-]*premier\b|\bpremier[\s_-]+u[\s-]*(11|13)\b/gi)].map(m => 'U'+(m[1]||m[2])+' Premier'))].sort();
// Prefer an explicit team in the event title, then the calendar name, categories
// or notes. A generic event on an individual team's calendar is also recognized.
export function detectCoaching(event) {
  const team = [event.title,event.calendarName,event.categories,event.description].map(teamLabels).find(a => a.length);
  if (!team) return null;
  const classify = text => /\b(?:games?|matches?|fixtures?|tournaments?|scrimmages?|vs|versus|cup|semi[ -]?finals?|quarter[ -]?finals?)\b|\bv\./i.test(text) ? 'Match'
    : /\b(?:practice|practices|train(?:ing)?|sessions?|drills?|workouts?)\b/i.test(text) ? 'Practice'
    : teamLabels(text).length && /\bat\s+\S|\s@\s+\S/i.test(text) ? 'Match' : '';
  const kind = [event.title,event.categories,event.calendarName,event.description].map(v=>classify(String(v||''))).find(Boolean)||'Session';
  return { team: team.join(' / '), kind };
}
export const isImportedCalendar = (r) => r?.type === 'item' && (r.source === 'apple-calendar' || String(r.id).startsWith('ics-'));
export const isBirthday = (r) => /\b(?:birthday|bday|b-day)\b/i.test(String(r.title||''));
export const birthdayId = (title,date) => 'birthday:'+date.slice(5)+'|'+cleanPlace(title).toLowerCase();
export function eventOccursOn(event,date) {
  if(event.repeatYearly&&event.kind==='event')return date>=event.date&&date.slice(5)===event.date.slice(5);
  return event.date===date||event.date<date&&!!event.end&&date<=event.end;
}
// Unfinished non-priority tasks appear on their due date or today, whichever
// is later. Priorities stay on the planned date unless manually rescheduled.
export const isChecklistTask = r => r?.type==='item'&&r.kind==='task'&&!isImportedCalendar(r)&&!['holiday','birthday'].includes(r.category);
export function taskDate(r,today) {
  return isChecklistTask(r)&&r.priority!==true&&!r.done&&r.date<today?today:r.date;
}
export function calendarRecordsOn(records,date,today) {
  return records.filter(r=>{
    if(isChecklistTask(r))return taskDate(r,today)===date;
    if(r.type==='item'&&r.kind==='event'&&!isImportedCalendar(r))return eventOccursOn(r,date);
    if(r.type==='coach'&&!r.sourceEventId)return r.date===date;
    if(r.type==='trip')return r.start<=date&&date<=(r.end||r.start);
    return false;
  });
}
export const calendarMovable = r => !!r&&(isChecklistTask(r)||
  r.type==='item'&&r.kind==='event'&&!isImportedCalendar(r)&&!r.repeatYearly&&!['holiday','birthday'].includes(r.category)||
  r.type==='coach'&&!r.sourceEventId||r.type==='trip');
export function moveCalendarRecord(r,origin,target,today) {
  if(!calendarMovable(r)||!isDate(origin)||!isDate(target)||!isDate(today))return null;
  if(!calendarRecordsOn([r],origin,today).length)return null;
  if(isChecklistTask(r)) {
    if(!r.done&&target<today)return null;
    return {...r,date:target};
  }
  const offset=Math.round((Date.parse(target+'T00:00:00Z')-Date.parse(origin+'T00:00:00Z'))/864e5);
  if(r.type==='trip')return {...r,start:addDays(r.start,offset),end:r.end?addDays(r.end,offset):''};
  return {...r,date:addDays(r.date,offset),...(r.end?{end:addDays(r.end,offset)}:{})};
}
export function completeTask(r,today) {
  if(!isChecklistTask(r))return null;
  return {...r,date:taskDate(r,today),done:!r.done};
}
// One-time upgrade: remove old imported schedule entries, but preserve birthdays
// as yearly events, all manually entered records, and separate coaching notes.
export function manualCalendarRecords(records,holidayEvents,cutoff,seedHolidays=true) {
  const keep=new Map(records.filter(r=>!isImportedCalendar(r)).map(r=>[r.id,r]));
  for(const old of records.filter(r=>isImportedCalendar(r)&&isBirthday(r)&&isDate(r.date))){
    const id=birthdayId(old.title,old.date);
    if(keep.has(id))continue;
    let y=Number(cutoff.slice(0,4)),d=y+'-'+old.date.slice(5);
    if(d<cutoff)d=++y+'-'+old.date.slice(5);
    while(!isDate(d))d=++y+'-'+old.date.slice(5);
    keep.set(id,{id,type:'item',kind:'event',title:cleanPlace(old.title),date:d,time:'',repeatYearly:true,category:'birthday',priority:false,done:false,created:old.created||0,updated:old.updated||0});
  }
  if(seedHolidays)for(const event of holidayEvents)if(!keep.has(event.id))keep.set(event.id,{...event});
  return [...keep.values()];
}
// Imported coaching sessions are views of the same calendar events, never extra
// schedule records. Local coach records hold annotations independently of imports.
export const coachingForEvent = (r) => isImportedCalendar(r) ? (r.coaching || detectCoaching(r)) : null;
export function coachingEntries(records) {
  const imported = records.filter(isImportedCalendar), notes = records.filter(r => r.type === 'coach' && r.sourceEventId);
  const bySource = new Map(notes.map(r => [r.sourceEventId,r]));
  const byKey = new Map(notes.filter(r=>r.sourceCalendarKey).map(r=>[r.sourceCalendarKey,r]));
  const annotation = r => bySource.get(r.id)||(r.calendarKey?byKey.get(r.calendarKey):null);
  const active = imported.filter(r => coachingForEvent(r) || annotation(r)).map(r => {
    const n=annotation(r), info=coachingForEvent(r)||{team:n?.team||'',kind:'Session'};
    return {...n, id:n?.id||'coach-'+r.id, type:'coach', sourceEventId:r.id, sourceCalendarKey:r.calendarKey||n?.sourceCalendarKey||'', imported:true,
      title:r.title,date:r.date,time:r.time,location:r.location||'',team:info.team,kind:n?.kindOverride||info.kind,
      detectedKind:info.kind,drills:n?.drills||[],attendance:n?.attendance||'',notes:n?.notes||''};
  });
  const activeIds=new Set(active.map(r=>r.id));
  return {scheduled:[...records.filter(r=>r.type==='coach'&&!r.sourceEventId),...active],
    archived:notes.filter(r=>!activeIds.has(r.id))};
}
export function parseICS(text,from,to,filename='') {
  if(typeof text!=='string')throw new Error('Not a calendar file');
  text=text.replace(/^\uFEFF/,'');
  if(!/^BEGIN:VCALENDAR\s*$/mi.test(text)||!/^END:VCALENDAR\s*$/mi.test(text)) throw new Error('Not a complete calendar file');
  const codes=['SU','MO','TU','WE','TH','FR','SA'],out=new Map(),events=[];
  let ev=null,nested=0,calendarName='',inCalendar=false;
  for(const raw of text.replace(/^\uFEFF/,'').replace(/\r?\n[ \t]/g,'').split(/\r?\n/)) {
    const line=raw.trimEnd(), upper=line.toUpperCase();
    if(upper==='BEGIN:VCALENDAR'){if(inCalendar)throw new Error('Nested calendar');inCalendar=true;calendarName=String(filename).replace(/\.ics$/i,'');continue;}
    if(upper==='END:VCALENDAR'){if(!inCalendar||ev)throw new Error('Incomplete event');inCalendar=false;continue;}
    if(!inCalendar)continue;
    if(upper==='BEGIN:VEVENT'){if(ev)throw new Error('Nested event');ev={ex:[],params:{},calendarName};nested=0;}
    else if(!ev) {
      if(/^X-WR-CALNAME:/i.test(line))calendarName=calendarText(line.slice(line.indexOf(':')+1));
      continue;
    }
    else if(upper==='END:VEVENT'){if(nested!==0)throw new Error('Incomplete event');events.push(ev);ev=null;}
    else if(upper.startsWith('BEGIN:'))nested++;
    else if(upper.startsWith('END:'))nested--;
    else if(!nested) {
      const i=line.indexOf(':'); if(i<1)continue;
      const header=line.slice(0,i),k=header.split(';')[0].toUpperCase(),v=line.slice(i+1);
      const zone=(header.match(/;TZID=(?:"([^"]+)"|([^;]+))/i)?.slice(1).find(Boolean)||'');
      if(k==='EXDATE')ev.ex.push(...v.split(',').map(x=>rawDate(x,zone)));
      else {ev[k]=v;ev.params[k]=zone;}
    }
  }
  if(inCalendar||ev)throw new Error('Incomplete calendar');
  // Original series first, exceptions later.
  events.sort((a,b)=>!!a['RECURRENCE-ID']-!!b['RECURRENCE-ID']);
  const originals=new Map(),originalEvents=new Map();
  for(const e of events)if(e.UID&&e.DTSTART&&!e['RECURRENCE-ID']) {originals.set(e.UID,rawDate(e.DTSTART,e.params.DTSTART));originalEvents.set(e.UID,e);}
  for(const e of events) {
    const rec=e['RECURRENCE-ID']?rawDate(e['RECURRENCE-ID'],e.params['RECURRENCE-ID']):null;
    if(!e.DTSTART&&!rec){if(e.STATUS==='CANCELLED')continue;throw new Error('Event missing start date');}
    const s=e.DTSTART?rawDate(e.DTSTART,e.params.DTSTART):rec;
    const end=e.DTEND?rawDate(e.DTEND,e.params.DTEND):s;
    const original=originalEvents.get(e.UID);
    const title=calendarText(e.SUMMARY||original?.SUMMARY||'Event');
    const calendarName=e.calendarName||original?.calendarName||'', location=calendarText(e.LOCATION??original?.LOCATION);
    const coaching=detectCoaching({title,calendarName,categories:calendarText(e.CATEGORIES??original?.CATEGORIES),description:calendarText(e.DESCRIPTION??original?.DESCRIPTION)});
    const series=originals.get(e.UID)||s;
    // Keep former IDs for TZID/floating dates and device-local start-date offset
    // for UTC series, so common reimports overwrite earlier records.
    const legacyShift=series.zone==='UTC'?daysBetween(series.date,localWhen(series).date):0;
    const makeId=orig=>'ics-'+(e.UID||title)+'-'+addDays(orig,legacyShift);
    const daySpan=daysBetween(s.date,end.date);
    const put=(orig,occDate)=>{
      const id=makeId(orig);out.delete(id);
      if(e.STATUS==='CANCELLED')return;
      const startLocal=localWhen(s,occDate);
      const endDay=addDays(occDate,daySpan);
      let until=localWhen(end,endDay).date;
      if(!s.time&&until>startLocal.date)until=addDays(until,-1);
      const calendarKey=e.UID?JSON.stringify([e.UID,(rec||e.RRULE||original?.RRULE)?orig:'']):id;
      if(until>=from&&startLocal.date<=to)out.set(id,{id,title,date:startLocal.date,time:startLocal.time,end:until>startLocal.date?until:'',calendarName,calendarKey,location,...(coaching?{coaching}:{})});
    };
    if(rec){put(dateInZone(rec,series.zone),s.date);continue;}
    if(!e.RRULE){put(s.date,s.date);continue;}
    const r=Object.fromEntries(e.RRULE.split(';').map(p=>p.split('=')));
    const every=Math.max(1,+r.INTERVAL||1), first=fromKey(s.date), weekdays=r.BYDAY?.split(',')||[];
    const untilRule=r.UNTIL?rawDate(r.UNTIL):null, untilDate=untilRule?dateInZone(untilRule,s.zone):addDays(to,2);
    const exceptions=new Set(e.ex.map(x=>dateInZone(x,s.zone)));
    let n=0,steps=0;
    for(let d=s.date;d<=addDays(to,2)&&d<=untilDate&&n<(+r.COUNT||Infinity);d=addDays(d,1)) {
      if(++steps>73050)throw new Error('Calendar recurrence too long');
      const x=fromKey(d),diff=daysBetween(s.date,d),months=(x.getFullYear()-first.getFullYear())*12+x.getMonth()-first.getMonth();
      const nth=c=>{
        if(c.slice(-2)!==codes[x.getDay()])return false;
        const k=parseInt(c,10);
        if(!k)return true;
        const daysInMonth=new Date(x.getFullYear(),x.getMonth()+1,0).getDate();
        return k>0?Math.ceil(x.getDate()/7)===k:-Math.ceil((daysInMonth-x.getDate()+1)/7)===k;
      };
      const byMonthDay=r.BYMONTHDAY?.split(',').map(Number);
      const dim=new Date(x.getFullYear(),x.getMonth()+1,0).getDate();
      const dom=weekdays.length?weekdays.some(nth):byMonthDay?byMonthDay.some(v=>v>0?x.getDate()===v:x.getDate()===dim+v+1):x.getDate()===first.getDate();
      const validMonth=!r.BYMONTH||r.BYMONTH.split(',').map(Number).includes(x.getMonth()+1);
      const hit=validMonth&&(r.FREQ==='DAILY'?diff%every===0&&(weekdays.length?weekdays.some(nth):true)
      :r.FREQ==='WEEKLY'?Math.round(daysBetween(monday(s.date),monday(d))/7)%every===0&&(weekdays.length?weekdays.includes(codes[x.getDay()]):x.getDay()===first.getDay())
      :r.FREQ==='MONTHLY'?months%every===0&&dom
      :r.FREQ==='YEARLY'?(x.getFullYear()-first.getFullYear())%every===0&&(r.BYMONTH||x.getMonth()===first.getMonth())&&dom:d===s.date);
      if(!hit)continue;
      if(untilRule?.time&&untilRule.zone&&s.time&&instantFor(s,d)>instantFor(untilRule))break;
      n++;if(!exceptions.has(d))put(d,d);
    }
  }
  return [...out.values()];
}

export const DEFAULT_STEP_GOAL = 10000;
export const validStepGoal = n=>Number.isSafeInteger(n)&&n>0&&n<=50000;
export const validStepCount = n=>Number.isSafeInteger(n)&&n>=0&&n<=200000;
export function stepSummary(record,defaultGoal=DEFAULT_STEP_GOAL){
  const goal=validStepGoal(record?.goal)?record.goal:validStepGoal(defaultGoal)?defaultGoal:DEFAULT_STEP_GOAL;
  const count=validStepCount(record?.count)?record.count:null;
  return {count,goal,progress:count===null?0:Math.min(1,count/goal),remaining:count===null?goal:Math.max(0,goal-count)};
}
export function weightSummary(records,startLb,goalLb){
  const weights=records.filter(w=>typeof w.lb==='number'&&Number.isFinite(w.lb)&&w.lb>0).slice().sort((a,b)=>a.date.localeCompare(b.date)||(a.updated||0)-(b.updated||0));
  const latest=weights.at(-1)||null;
  const start=Number.isFinite(startLb)&&startLb>0?startLb:weights[0]?.lb??null;
  const goal=Number.isFinite(goalLb)&&goalLb>0?goalLb:null;
  const round=n=>Math.round(n*10)/10;
  const change=latest&&start!==null?round(latest.lb-start):null;
  const remaining=latest&&goal!==null?round(Math.abs(latest.lb-goal)):null;
  const progress=latest&&start!==null&&goal!==null?start===goal?(latest.lb===goal?1:0):Math.min(1,Math.max(0,(latest.lb-start)/(goal-start))):null;
  return {weights,latest,start,goal,change,remaining,progress};
}
export const TYPES = ['poop','water','day','item','goal','weight','workout','gym','steps','coach','money','trip','calorie'];
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(fromKey(v).getTime()) && dateKey(fromKey(v))===v;
const isTime = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const isList = (v) => Array.isArray(v) && v.every((x) => x && typeof x.t === 'string');
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const str = (v) => typeof v === 'string';
const OK = {
  poop: (r) => str(r.place) && r.place && isDate(r.date) && isTime(r.time) && (r.notSolid===undefined||typeof r.notSolid==='boolean'),
  water: (r) => num(r.oz) && r.oz > 0 && isDate(r.date) && isTime(r.time),
  day: (r) => isDate(r.date) && (r.sleepMinutes===undefined||validSleepMinutes(r.sleepMinutes)),
  item: (r) => str(r.title) && isDate(r.date),
  goal: (r) => str(r.title) && isList(r.milestones),
  weight: (r) => num(r.lb) && isDate(r.date),
  workout: (r) => str(r.exercise) && isDate(r.date),
  gym: (r) => isDate(r.date) && Array.isArray(r.done),
  steps: (r) => isDate(r.date) && (r.count===null||validStepCount(r.count)) && (r.goal===undefined||validStepGoal(r.goal)),
  coach: (r) => isDate(r.date) && isList(r.drills),
  money: (r) => num(r.amount) && isDate(r.date) && ['income','expense'].includes(r.kind),
  calorie: (r) => validCalorieRecord(r),
  trip: (r) => str(r.name) && isDate(r.start) && isList(r.packing),
};
export function checkBackup(data) {
  if (!data || data.app !== 'horizon' || data.version !== 1 || !Array.isArray(data.records)) throw new Error('This is not a Horizon backup.');
  const settings=data.settings;
  if(settings!=null&&(!settings||typeof settings!=='object'||Array.isArray(settings))) throw new Error('Backup settings are damaged.');
  if(settings?.places!==undefined&&(!Array.isArray(settings.places)||!settings.places.every(p=>typeof p==='string'))) throw new Error('Backup locations are damaged.');
  if(settings?.waterGoal!==undefined&&(!num(settings.waterGoal)||settings.waterGoal<=0)) throw new Error('Backup water goal is damaged.');
  if(settings?.cup!==undefined&&(!num(settings.cup)||settings.cup<=0)) throw new Error('Backup cup size is damaged.');
  if(settings?.stepGoal!==undefined&&!validStepGoal(settings.stepGoal))throw new Error('Backup step goal is damaged.');
  if(settings?.calorieGoal!=null&&!validCalorieGoal(settings.calorieGoal))throw new Error('Backup calorie target is damaged.');
  for (const r of data.records) {
    if (!r || !str(r.id) || !TYPES.includes(r.type) || !OK[r.type](r)) throw new Error('This backup is damaged, so nothing was changed.');
  }
  return data;
}
// Merge keeps one record per id; the most recently updated copy wins.
export function mergeRecords(current, incoming) {
  const m = new Map(current.map((r) => [r.id, r]));
  for (const r of incoming) if (!m.has(r.id) || (r.updated || 0) > (m.get(r.id).updated || 0)) m.set(r.id, r);
  return [...m.values()];
}

// Local Monday morning reminder; no notification permissions required.
export function weighInDue(records, at=new Date()){
  return at.getDay()===1 && at.getHours()<12 && !records.some(w=>w.type==='weight' && w.date===dateKey(at) && Number.isFinite(w.lb) && w.lb>0);
}

// Sleep uses the pre-existing day record; old score-only records stay valid.
export const validSleepScore = n => Number.isInteger(n)&&n>=0&&n<=100;
export const validSleepMinutes = n => Number.isInteger(n)&&n>=0&&n<=1440;
export const validSleepDate = (date,today) => isDate(date)&&date<=today;
export function sleepDuration(minutes){
  return Math.floor(minutes/60)+'h '+String(minutes%60).padStart(2,'0')+'m';
}

// Horizontal navigation and neutral manual food totals.
export function adjacentSection(ids,current,direction){
  const i=ids.indexOf(current);
  return i>=0&&(direction===-1||direction===1)?ids[i+direction]??null:null;
}
export function sectionSwipeDirection(dx,dy){
  return Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.4?(dx<0?1:-1):0;
}
export const CALORIE_MEALS=['Breakfast','Lunch','Dinner','Snack','Other'];
export function validCalorieRecord(r){
  return !!r&&str(r.name)&&!!r.name.trim()&&CALORIE_MEALS.includes(r.meal)&&Number.isSafeInteger(r.calories)&&r.calories>=0&&isDate(r.date)&&isTime(r.time);
}
export function calorieTotal(records,date){
  return records.filter(r=>r.type==='calorie'&&r.date===date&&validCalorieRecord(r)).reduce((n,r)=>n+r.calories,0);
}


// Optional, locally chosen reference for today's food logging. It never
// restricts food entry or adjusts future targets in response to today's intake.
export const validCalorieGoal = n => Number.isSafeInteger(n) && n>0;
export function calorieProgress(total,goal){
  if(!validCalorieGoal(goal))return null;
  return {goal,total,remaining:Math.max(0,goal-total),above:Math.max(0,total-goal),progress:Math.min(1,total/goal)};
}
