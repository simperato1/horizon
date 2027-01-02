import * as L from './logic.js';
import * as db from './db.js';
import { lakeScene, canoeResting, banner, pitch, body, glass } from './art.js';
import { workoutFor, MUSCLES, trainedMuscles } from './plan.js';
import { atmosphereVariables } from './theme.js';
import { HOLIDAY_EVENTS } from './holidays.js';
import { dailyProgress, annualRecap, archivedYears, revealDay } from './recap.js';

const APP_RELEASE = '31';
const RECAP_SLIDE_COUNTS = {log:11,annual:12};
let swRegistration = null, updateReady = false, updateStatus = '', checkingUpdates = false;
function updateLabel(){
  const el=document.querySelector('#update-status');
  if(el)el.textContent=updateStatus;
  const reload=document.querySelector('#reload-app');
  if(reload)reload.hidden=!updateReady;
}
function showUpdateReady(){
  updateReady=true;updateStatus='Update ready. Save any unfinished edits, then reload.';
  updateLabel();
  toast('A Horizon update is ready. Open Settings to reload.');
}
async function checkForUpdates(manual=false){
  if(!swRegistration || checkingUpdates || updateReady){
    if(manual && !swRegistration){updateStatus='Updates are unavailable until Horizon is open online.';updateLabel();}
    return;
  }
  checkingUpdates=true;
  if(manual){updateStatus='Checking for updates…';updateLabel();}
  try{
    await swRegistration.update();
    if(!updateReady){
      const worker=swRegistration.installing||swRegistration.waiting;
      updateStatus=worker?'Downloading update…':manual?'No new update found.':'';
      if(worker){
        const inspect=()=>{if(worker.state==='activated'&&navigator.serviceWorker.controller)showUpdateReady();else if(worker.state==='redundant'&&!updateReady){updateStatus='Update could not finish. Try again online.';updateLabel();}};
        worker.addEventListener('statechange',inspect);
        inspect();
      }
    }
  }catch{if(!updateReady)updateStatus=manual?'Could not check for updates. Connect to the internet and try again.':'';}
  finally{checkingUpdates=false;updateLabel();}
}

const DEFAULTS = { calorieGoal:null, name: '', waterGoal: 80, cup: 12, places: ['Home'], startLb: null, startDate: '', goalLb: null, goalDate: '', stepGoal: L.DEFAULT_STEP_GOAL, lastBackup: '' };
let S = { ...DEFAULTS }, R = [];
const ui = { view: 'today', days: {}, fill: null, sheet: null, day: null, month: null, year: null, q: '', money: null, lake: null, lakeDay: null, wrapStep: 0, recapYear: null, recapKind: 'log', recapBack: 'logs', coachTeam: 'All', muscleDays: 1, openTrips: new Set(), logNotSolid: false, pageMotion: null };
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const now = () => new Date();
const today = () => L.dateKey(now());
const greeting = (at) => 'Good ' + (at.getHours()<12?'morning':at.getHours()<17?'afternoon':'evening') + (S.name?', '+S.name:'');
// Update the live CSS atmosphere without rebuilding screens or disturbing drafts.
function syncAtmosphere(at=now()) {
  const root=document.documentElement;
  if(!root?.style)return;
  const vars=atmosphereVariables(at);
  for(const [k,v] of Object.entries(vars))root.style.setProperty(k,v);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',vars['--bg']);
  const reminder=document.querySelector('#weigh-reminder');
  if(reminder)reminder.hidden=!L.weighInDue(R,at);
  document.querySelector('#s-today > .scene')?.classList.toggle('canoe-night',canoeResting(at));
  const heading=document.querySelector('#hero-greeting');
  const message=greeting(at);
  if(heading&&heading.textContent!==message)heading.textContent=message;
}
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const of = (type) => R.filter((r) => r.type === type);
const byId = (id) => R.find((r) => r.id === id);
const dayRec = date => byId('day-'+date) || of('day').find(r=>r.date===date) || {id:'day-'+date,type:'day',date};
const sleepSummary = r => [L.validSleepScore(r.sleep)?r.sleep+'/100':'',L.validSleepMinutes(r.sleepMinutes)?L.sleepDuration(r.sleepMinutes):''].filter(Boolean).join(' · ');
const nice = (k, o = { weekday: 'short', month: 'short', day: 'numeric' }) => (k ? L.fromKey(k).toLocaleDateString('en-US', o) : '');
const clock = (t) => (t ? L.fromKey('2027-01-01', t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '');
const usd = (c) => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const newest = (a, b) => (b.date + (b.time || '') + (b.created || 0)).localeCompare(a.date + (a.time || '') + (a.created || 0));

/* ---------- saving ---------- */
let undoFn = null, toastTimer;
function toast(msg, undo) {
  undoFn = undo || null;
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button data-a="undo">Undo</button>' : ''}`;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 6000);
}
async function save(rec) {
  const r = { id: uid(), created: Date.now(), ...rec, updated: Date.now() };
  try { await db.put(r); } catch (e) { toast('Could not save. Check your iPhone storage.'); throw e; }
  const i = R.findIndex((x) => x.id === r.id);
  if (i < 0) R.push(r); else R[i] = r;
  return r;
}
async function drop(id) {
  const old = byId(id);
  if (!old) return;
  await db.remove(id);
  R = R.filter((r) => r.id !== id);
  return old;
}
const setS = async (patch) => { S = { ...S, ...patch }; await db.saveSettings(S); };
// Records one entry and offers Undo. The short guard stops an accidental double tap.
let lastTap = { k: '', t: 0 };
async function log(rec, msg, onSaved) {
  const k = rec.type + (rec.place || rec.oz || '');
  if (lastTap.k === k && Date.now() - lastTap.t < 900) return;
  lastTap = { k, t: Date.now() };
  const r = await save(rec);
  onSaved?.();
  render();
  toast(msg, async () => { await drop(r.id); lastTap.k = ''; render(); toast('Removed'); });
}
const stamp = () => { const t = now(); return { date: L.dateKey(t), time: L.timeKey(t), ts: t.toISOString() }; };
const logWater = (oz) => log({ type: 'water', oz, ...stamp() }, `+${oz} oz logged`);
const logPoop = (place) => {
  const at=stamp();
  const p = L.cleanPlace(place);
  if (!p) return toast('Type a place first');
  const known = L.placeList(of('poop')).find((x) => x.name.toLowerCase() === p.toLowerCase());
  const name = known ? known.name : p;
  const notSolid=ui.logNotSolid;
  return log({ type: 'poop', place: name, notSolid, ...at }, `Logged at ${name}, ${clock(at.time)}`,()=>{
    ui.logNotSolid=false;
    ui.q = ''; const field=$('#place'); if(field) field.value=''; ui.month = Number(at.date.slice(5,7))-1; ui.year = Number(at.date.slice(0,4));
  });
};

/* ---------- shared pieces ---------- */
const head = (title, back) => ui.view !== 'wrapped' ? '' : `${banner()}<header class="head">${back ? `<button class="back" data-a="go" data-v="${back}">‹ Back</button>` : ''}<h1>${title}</h1></header>`;
const row = (main, sub, edit, id) => `<button class="row" data-a="${edit}" data-id="${esc(id)}"><span>${main}</span><small>${sub}</small></button>`;
const empty = (t) => `<p class="empty">${t}</p>`;
const check = (on, label, extra, a, data) => `<button class="check${on ? ' on' : ''}" data-a="${a}" ${data} aria-pressed="${on}"><i>${on ? '✓' : ''}</i><span>${label}</span><small>${extra}</small></button>`;
const notSolidToggle = () => `<button type="button" class="log-consistency" data-a="toggleNotSolid" aria-label="Not solid for the next log" aria-pressed="${ui.logNotSolid}"><span aria-hidden="true" class="consistency-check">${ui.logNotSolid?'✓':''}</span>NS</button>`;
const covers = (a, b, d) => a === d || (a < d && !!b && d <= b);
const tripsOn = (d) => of('trip').filter((t) => covers(t.start, t.end, d));
const tripRow = (t) => row(`✈️ ${esc(t.name)}`, `${nice(t.start)}${t.end ? ' – ' + nice(t.end) : ''}`, 'editTrip', t.id);
const itemsOn = d => L.calendarRecordsOn(R,d,today()).filter(i=>i.type==='item').sort((a,b)=>(b.priority-a.priority)||(a.time||'99').localeCompare(b.time||'99'));
const coachesOn = d=>of('coach').filter(c=>!c.sourceEventId&&c.date===d);
const eventTime = i=>i.time?(clock(i.time)+(i.endTime?' – '+clock(i.endTime):'')):'All day';
const eventRow = i=>row((i.category==='birthday'?'🎂 ':i.category==='work'&&i.title!=='Work'?'Work · ':'')+esc(i.title),eventTime(i),'editItem',i.id);
const coachEventRow = c=>row('⚽ '+esc(c.team?c.team+' · '+(c.title||c.kind):c.title||c.kind),clock(c.time)||'All day','editCoach',c.id);
const taskRow = (i) => `<div class="item"><button class="tick${i.done ? ' on' : ''}" data-a="done" data-id="${esc(i.id)}" aria-label="${i.done ? 'Mark not done' : 'Mark done'}">${i.done ? '✓' : ''}</button>${row(`${i.priority ? '★ ' : ''}${esc(i.title)}`, clock(i.time), 'editItem', i.id)}</div>`;

/* ---------- screens ---------- */
const V = {};
const SECTIONS = [['water','💧','Water'],['logs','🪵','Log'],['plan','📅','Calendar'],['travel','✈️','Trips'],['gym','🏋️','Gym'],['calories','🍽️','Calories'],['coaching','⚽','Coaching'],['money','💵','Money'],['sleep','🌙','Sleep'],['settings','⚙️','Settings']];
const PAGE_TABS = [['today','','Home'], ...SECTIONS];
const pageIds = PAGE_TABS.map(([id])=>id);
const waterToday = () => of('water').filter((w) => w.date === today()).reduce((s, w) => s + w.oz, 0);
const ICONS = {
 today:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"/>',
 water:'<path d="M12 3c3 5 7 9 7 13a7 7 0 0 1-14 0c0-4 4-8 7-13Z"/><path d="M8 16a4 4 0 0 0 4 4"/>',
 plan:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 10h18M8 14h2m4 0h2m-8 4h2"/>',
 travel:'<path d="m22 2-7 20-4-9-9-4 20-7Z"/><path d="M11 13 22 2"/>',
 gym:'<path d="M6 7v10m12-10v10M3 10v4m18-4v4M6 12h12"/>',
 calories:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3.5"/><path d="M2 3v6a2 2 0 0 0 4 0V3M4 3v18M22 3c-3 2-3 7 0 9v9"/>',
 coaching:'<circle cx="12" cy="12" r="9"/><path d="m12 8 4 3-1.5 4.5h-5L8 11l4-3Zm0 0V3m4 8 5-1m-6.5 5.5 3 4m-8-4-3 4M8 11 3 10"/>',
 money:'<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="12" cy="12" r="3"/><path d="M6 9h.1M18 15h.1"/>',
 sleep:'<path d="M20.5 15A9 9 0 0 1 9 3.5a9 9 0 1 0 11.5 11.5Z"/><path d="M17 3v4m-2-2h4"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2m0-14-2 2M7 17l-2 2"/><circle cx="12" cy="12" r="8"/>',
 sections:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
};
const icon = (key) => key === 'logs' ? '<span class="log-icon" aria-hidden="true">🪵</span>' : '<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[key] || ICONS.sections) + '</svg>';
const waterButtons = (date) => [[16, 'Bottle'], [32, 'Big bottle'], [S.cup, 'Cup']].map(([n, l], i) => `<button class="water-preset w${i}" data-a="water" data-v="${n}" data-d="${date}" aria-label="${l}, ${n} ounces"><span class="bottle-shape" aria-hidden="true"></span><span><b>+${n} <small>oz</small></b><small class="preset-name">${l}</small></span></button>`).join('');
const sectionMenu = () => `<div class="section-grid">${PAGE_TABS.map(([key,,title]) => `<button data-a="sectionGo" data-v="${key}">${icon(key)}<span>${title}</span></button>`).join('')}</div>`;
function dashboard(d, oz) {
  const items = itemsOn(d), tasks = items.filter((i) => i.kind === 'task'), pending = tasks.filter((i) => !i.done);
  const events = items.filter((i) => i.kind === 'event').slice().sort((a,b)=>(a.time || '').localeCompare(b.time || ''));
  const coaches = coachesOn(d).sort((a,b)=>(a.time||'').localeCompare(b.time||''));
  const futureTasks=of('item').filter(i=>L.isChecklistTask(i)&&!i.done&&i.date>d).sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||'')));
  const trips = tripsOn(d), upcoming = of('trip').filter((t)=>t.start>d).sort((a,b)=>a.start.localeCompare(b.start))[0];
  const workout = workoutFor(d);
  const gymDone = byId('gym-'+d)?.done || [];
  const goal = Math.max(1, Number(S.waterGoal)||80), pct = Math.min(100, Math.round(100*oz/goal));
  const timed = [...events.map(i=>({time:i.time||'',html:eventRow(i)})),...coaches.map(c=>({time:c.time||'',html:coachEventRow(c)}))].sort((a,b)=>a.time.localeCompare(b.time));
  const schedule = [...trips.map(tripRow), ...timed.map(x=>x.html)];
  const intake=L.calorieTotal(of('calorie'),d), calorieGoal=L.calorieProgress(intake,S.calorieGoal);
  return `<section class="dashboard" aria-label="Today overview">
  <div class="quick-panel card">
   <div class="dash-title"><span>${icon('water')} <b>Water</b></span><button class="mini-link" data-a="sectionToday" data-v="water">${oz}<small> / ${goal} oz</small> ›</button></div>
   <div class="dash-progress" role="progressbar" aria-label="Today's hydration" aria-valuemin="0" aria-valuemax="${goal}" aria-valuenow="${Math.min(oz,goal)}"><span style="width:${pct}%"></span></div>
   <div class="water compact-water">${waterButtons(d)}</div>
   <div class="quick-divider"></div>
   <div class="dash-title"><span>${icon('logs')} <b>Log</b></span><div class="log-head-controls">${notSolidToggle()}<button class="mini-link" data-a="go" data-v="logs">History ›</button></div></div>
   <div class="quick compact-log">${S.places.map(p=>`<button data-a="poop" data-v="${esc(p)}">${esc(p)}</button>`).join('')}<button data-a="go" data-v="logs">+ Other</button></div>
  </div>
  <div class="card agenda">
   <div class="dash-title"><span>${icon('plan')} <b>Today's plan</b></span><button class="mini-link" data-a="openToday">Calendar ›</button></div>
   ${schedule.length ? schedule.slice(0,3).join('') : '<p class="subtle-empty">Nothing on your schedule today.</p>'}
   <button class="mini-link add-agenda" data-a="addEvent">+ Event</button>
  </div>
  <div class="card agenda checklist">
    <div class="dash-title"><span><b>Checklist</b></span><small>${tasks.length-pending.length}/${tasks.length} done</small></div>
    ${[...pending,...tasks.filter(i=>i.done)].map(taskRow).join('')||'<p class="subtle-empty">No tasks for today.</p>'}
    <button class="mini-link add-agenda" data-a="addTask">+ Task</button>
    ${futureTasks.length?`<details><summary>Upcoming tasks (${futureTasks.length})</summary>${futureTasks.map(i=>row(esc(i.title),nice(i.date),'editItem',i.id)).join('')}</details>`:''}
  </div>
  <div class="overview-tiles">
   <button class="overview-tile card" data-a="sectionToday" data-v="gym">${icon('gym')}<small>Gym</small><b>${esc(workout.title)}</b><span>${workout.items.length ? `${workout.items.filter(i=>gymDone.includes(i.name)).length}/${workout.items.length} exercises` : esc(workout.phase)}</span></button>
   <button class="overview-tile card" data-a="go" data-v="travel">${icon('travel')}<small>${trips.length ? 'On a trip' : 'Next trip'}</small><b>${esc(trips[0]?.name||upcoming?.name||'Nothing planned')}</b><span>${upcoming&&!trips.length ? L.tripCountdown(upcoming,d).label : trips.length ? L.tripCountdown(trips[0],d).label : '+ Plan a trip'}</span></button>
  </div>
  <button class="sleep-quick card calorie-shortcut" data-a="sectionToday" data-v="calories"><span class="sleep-quick-icon">${icon('calories')}</span><span><b>Calories</b><small>${number(intake)}${calorieGoal?' / '+number(calorieGoal.goal):''} kcal today</small></span><span class="sleep-quick-action">›</span></button>
  <button class="sleep-quick card" data-a="sectionToday" data-v="sleep"><span class="sleep-quick-icon">${icon('sleep')}</span><span><b>Sleep</b><small>${sleepSummary(dayRec(d))||'Log last night’s sleep'}</small></span><span class="sleep-quick-action">›</span></button>
  <button class="sections-link" data-a="sections">${icon('sections')} All sections <span>›</span></button>
  </section>`;
}
function heroView(){
  const d = today(), oz = waterToday(), progress = Math.min(1,oz/Math.max(1,S.waterGoal));
  const sameDay=ui.lakeDay===d, previous=sameDay?(ui.lake??progress):progress;
  // Both the water and boat rise together. The boat itself only rocks.
  ui.lake=progress;ui.lakeDay=d;
  const canoe={phase:Date.now()/1000,night:canoeResting(now())};
  return `<div class="hero" id="s-today">${lakeScene(progress,previous,canoe)}<div class="hero-shade"></div><div class="hero-text"><div class="brandline"><span class="wordmark">HORIZON</span><button class="hero-settings" data-a="go" data-v="settings" aria-label="Settings">${icon('settings')}</button></div><div class="hero-date">${nice(d, { weekday:'long',month:'long',day:'numeric' })}</div><h1 id="hero-greeting">${esc(greeting(now()))}</h1><button class="pill" data-a="sectionToday" data-v="water">${icon('water')} <b>${oz}</b> <span>of ${S.waterGoal} oz</span></button></div></div>`;
}
function dailyTaskBar(){
  const progress=dailyProgress(R,S,today());
  return `<section class="daily-task-bar card" aria-label="Daily task progress">
    <div class="daily-task-heading"><b>Daily progress</b><strong>${progress.percent}%</strong></div>
    <div class="daily-task-track" role="progressbar" aria-label="Today's combined completion" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress.percent}"><span style="width:${progress.fraction*100}%"></span></div>
    <div class="daily-task-parts">${progress.parts.map(p=>{
      const compact=n=>n>=1000?number(n/1000)+'k':number(n);
      const detail=p.key==='calories'?p.status:p.key==='water'?number(p.current)+'/'+number(p.total)+' oz':p.key==='steps'?compact(p.current)+'/'+compact(p.total):p.current+'/'+p.total;
      const destination=p.key==='steps'?'gym':p.key==='tasks'?'today':p.key;
      const symbol=p.fraction>=1?'✓':'';
      return `<button class="daily-part ${p.fraction>=1?'complete':''}" data-a="${p.key==='tasks'?'dailyTasks':'sectionToday'}" data-v="${destination}" aria-label="${p.label}: ${esc(detail)}"><span>${p.label}${symbol?' <i aria-hidden="true">'+symbol+'</i>':''}</span><small>${esc(detail)}</small></button>`;
    }).join('')}</div>
  </section>`;
}
const yearRevealCard=(kind,year)=>`<button class="wrapcard reveal-card" data-a="wrapped" data-kind="${kind}" data-y="${year}"><b>${kind==='annual'?year+' in Horizon':year+' Log Wrapped'} ✨</b><small>Tap to reveal</small></button>`;
function recapArchive(){
  const years=archivedYears(R,now());
  return years.length?`<details class="card recap-archive"><summary>Year-end archive</summary><div class="recap-archive-years">${years.map(y=>`<div class="recap-archive-year"><b>${y}</b><div><button class="mini-link" data-a="wrapped" data-kind="annual" data-y="${y}">Horizon recap ›</button><button class="mini-link" data-a="wrapped" data-kind="log" data-y="${y}">Log recap ›</button></div></div>`).join('')}</div></details>`:'';
}
V.today = () => {
  const d=today(),oz=waterToday();
  return `<div class="stack home-stack">
<button id="weigh-reminder" class="weigh-reminder" data-a="go" data-v="gym" ${L.weighInDue(R,now())?'':'hidden'}><span class="weigh-reminder-dot" aria-hidden="true">!</span><span><b>Monday weigh-in</b><small>Time to log your morning weight</small></span><span aria-hidden="true">›</span></button>
${revealDay(now())?yearRevealCard('annual',now().getFullYear()):''}
${dashboard(d,oz)}
</div>`;
};
function pageTabs(){
  const i=pageIds.indexOf(ui.view);
  return `<div class="page-nav-wrap" aria-label="Section navigation">
  <div class="page-tab-strip" id="section-tabs" role="group" aria-label="Sections">${PAGE_TABS.map(([k,,name])=>`<button class="page-tab" data-a="go" data-v="${k}" aria-pressed="${ui.view===k}" ${ui.view===k?'aria-current="page"':''}>${icon(k)}<span>${name}</span></button>`).join('')}</div>
  <button class="page-nav-next" data-a="shiftSection" data-v="1" aria-label="Next section" ${i===pageIds.length-1?'disabled':''}>›</button></div>`;
}
function shell(){
  if(ui.view==='wrapped'){
    if(L.yearUnlocked(ui.recapYear,now()))return V.wrapped();
    ui.view=ui.recapBack==='settings'?'settings':ui.recapBack==='today'?'today':'logs';
  }
  const [id,,title]=PAGE_TABS.find(([key])=>key===ui.view)||PAGE_TABS[0];
  ui.day=ui.days[id]||null;
  const panel=V[id]();
  ui.day=null;
  const heading=id==='today'?'':`<header class="section-title">${icon(id)}<h2>${title}</h2>${id==='travel'?'<button class="trip-add" data-a="addTrip" aria-label="Add trip">+</button>':''}</header>`;
  return `${heroView()}${dailyTaskBar()}${pageTabs()}<section class="part horizon-page ${ui.pageMotion?'enter-'+ui.pageMotion:''}" id="section-content" data-sec="${id}" aria-label="${title}">${heading}${panel}</section>`;
}
const tripDates = t => {
  const fmt={month:'short',day:'numeric',year:'numeric'};
  return nice(t.start,fmt)+(t.end&&t.end!==t.start?' – '+nice(t.end,fmt):'');
};
const tripFold = (t,d) => {
  const state=L.tripCountdown(t,d), id='trip:'+t.id;
  return `<details class="trip-fold card" data-trip-fold="${esc(id)}" ${ui.openTrips.has(id)?'open':''}><summary class="trip-summary"><span class="trip-place">${esc(t.name)}</span><span class="trip-count ${state.status}" aria-label="${state.status==='upcoming'?esc(state.label+' until departure'):state.label}">${state.label}</span><span class="trip-chevron" aria-hidden="true"></span></summary><div class="trip-details"><small>${esc(tripDates(t))}</small><button class="mini-link" data-a="editTrip" data-id="${esc(t.id)}">Edit trip</button></div></details>`;
};
V.travel = () => {
  const d=today(), trips=of('trip').slice().sort((a,b)=>a.start.localeCompare(b.start));
  const list=trips.filter(t=>(t.end||t.start)>=d);
  const past=trips.filter(t=>(t.end||t.start)<d).reverse();
  return `<div class="trip-stack">${list.map(t=>tripFold(t,d)).join('')||'<p class="subtle-empty trip-empty">No upcoming trips.</p>'}${past.length?`<details class="trip-archive" data-trip-fold="archive" ${ui.openTrips.has('archive')?'open':''}><summary>Past trips (${past.length})</summary><div class="trip-stack">${past.map(t=>tripFold(t,d)).join('')}</div></details>`:''}</div>`;
};


V.water = () => {
  const d = ui.day || today();
  const list = of('water').filter((w) => w.date === d).sort(newest);
  const sum = list.reduce((s, w) => s + w.oz, 0);
  const to = Math.min(1, sum / Math.max(1, S.waterGoal)), from = ui.fill?.date === d ? ui.fill.value : to;
  ui.fill = { date:d, value:to };
  return `<div class="stack"><div class="pager"><button data-a="day" data-v="-1" aria-label="Previous day">‹</button><b>${nice(d)}</b><button data-a="day" data-v="1" aria-label="Next day" ${d >= today() ? 'disabled' : ''}>›</button></div>
<div class="card hydration-card">${glass(from,to)}<div><small>${d===today()?'Today’s water':nice(d)}</small><h2><strong>${sum}</strong> oz</h2><p>of ${S.waterGoal} oz goal</p><div class="dash-progress"><span style="width:${Math.round(to*100)}%"></span></div><small>${Math.round(to*100)}% of goal</small></div></div>
<div class="water">${waterButtons(d)}</div>
${d!==today()?'<p class="note">Earlier day selected. Choose an amount to confirm its time and date.</p>':''}
<button class="link" data-a="addWater">Add a custom or earlier amount</button>
${list.length ? `<div class="card">${list.map((w) => row(`${w.oz} oz`, clock(w.time), 'editWater', w.id)).join('')}</div>` : ''}</div>`;
};

const logHistoryRow = e => {
  const flagged=e.notSolid===true;
  return `<button class="row log-history-row${flagged?' not-solid-entry':''}" data-a="editPoop" data-id="${esc(e.id)}"><span class="log-place"><span>${esc(e.place)}</span></span><small><b class="time">${clock(e.time)}</b><br>${nice(e.date)}</small></button>`;
};
V.logs = () => {
  const y = ui.year ?? now().getFullYear(), m = ui.month ?? now().getMonth();
  const all = of('poop');
  const prefix = `${y}-${L.pad(m + 1)}`;
  const list = all.filter((e) => e.date.startsWith(prefix)).sort(newest);
  const years = [...new Set([2027, now().getFullYear(), ...all.map((e) => +e.date.slice(0, 4))])].sort();
  const closed = L.monthClosed(y, m, now());
  return `${head('Log', 'today')}<div class="stack">
<div class="log-consistency-line">${notSolidToggle()}</div>
<div class="quick">${S.places.map((p) => `<button data-a="poop" data-v="${esc(p)}">${esc(p)}</button>`).join('')}</div>
<form class="inline" data-f="poop"><input name="place" id="place" aria-label="Other location" placeholder="Somewhere else…" autocomplete="off" value="${esc(ui.q)}"><button>Log</button></form>
<div class="chips" id="chips">${chips()}</div>
<div class="pager"><select data-c="month" aria-label="Month">${L.MONTHS.map((n, i) => `<option value="${i}" ${i === m ? 'selected' : ''}>${n}</option>`).join('')}</select><select data-c="year" aria-label="Year">${years.map((v) => `<option ${v === y ? 'selected' : ''}>${v}</option>`).join('')}</select><button data-a="addPoop">+ Missed one</button></div>
<section class="card">${list.map(logHistoryRow).join('') || empty('No entries this month.')}
<div class="seal">${closed ? `<b>${L.MONTHS[m]} total: ${list.length}</b>` : `${L.MONTHS[m]}’s total unseals when the month ends`}</div></section>
${revealDay(now())&&y===now().getFullYear()?yearRevealCard('log',y):''}
${all.length ? '<button class="link" data-a="rename">Fix a place spelling</button>' : ''}</div>`;
};
const chips = () => L.suggest(of('poop'), ui.q).filter((n) => !S.places.includes(n)).map((n) => `<button data-a="fill" data-v="${esc(n)}">${esc(n)}</button>`).join('');

const storySlide=(k,big,sub,theme)=>`<article class="recap-slide ${theme}"><div class="recap-art" aria-hidden="true"></div><small>${k}</small><strong>${big}</strong><p>${sub}</p></article>`;
const storyBars=(vals,names)=>`<div class="recap-bars">${vals.map((v,i)=>`<div class="recap-bar"><div><b>${v}</b><span style="height:${v/Math.max(1,...vals)*140}px"></span></div><small>${names[i]}</small></div>`).join('')}</div>`;
function logRecapCards(y){
  const w=L.wrapped(of('poop'),y,now());
  if(!w)return [];
  const slide=storySlide,bars=storyBars;
  if(!w.total)return [slide('Your year','0','No logs were recorded in '+y+'.','recap-sunset')];
  const topN=w.places[0].n, topPlaces=w.places.filter(p=>p.n===topN);
  return [
    slide('Your year',w.total,'logs in '+y,'recap-sunset'),
    `<article class="recap-slide recap-ocean"><small>Month by month</small><h2>A whole year of little moments.</h2>${bars(w.months,L.MONTHS.map(n=>n.slice(0,3)))}</article>`,
    slide('Busiest month',esc(w.busiestMonth.names.join(' + ')),`${w.busiestMonth.max} logged${w.busiestMonth.names.length>1?' each (tie)':''}`,'recap-violet'),
    slide('Busiest day',w.busiestDay.names.slice(0,3).map(d=>nice(d,{month:'short',day:'numeric'})).join(' + ')+(w.busiestDay.names.length>3?` + ${w.busiestDay.names.length-3} more`:''),`${w.busiestDay.max} in one day`,'recap-rose'),
    slide('Home turf',esc(topPlaces.map(p=>p.name).join(' + ')),`${topN} times${topPlaces.length>1?' each · tie':''} · ${w.places[0].pct}%`,'recap-ocean'),
    `<article class="recap-slide recap-violet"><small>Places</small><h2>${w.unique} different places</h2><div class="recap-list">${w.places.slice(0,10).map(p=>`<div class="row"><span>${esc(p.name)}</span><small>${p.n} · ${p.pct}%</small></div>`).join('')}</div>${w.unique>10?`<small>Showing the 10 most logged places.</small>`:''}</article>`,
    slide('Daily average',w.perDay.toFixed(2),`across all ${w.days} days of ${y}; logged on ${w.activeDays} of them`,'recap-sunset'),
    `<article class="recap-slide recap-rose"><small>Weekday pattern</small><h2>${esc(w.topWeekday.names.join(' + '))}</h2>${bars(w.weekdays.map(x=>x[1]),w.weekdays.map(x=>x[0].slice(0,3)))}</article>`,
    `<article class="recap-slide recap-ocean"><small>Time of day</small><h2>${esc(w.topPart.names.join(' + '))}</h2><div class="recap-list">${w.parts.map(([n,v])=>`<div class="row"><span>${n}</span><small>${v} · ${Math.round(v/w.total*100)}%</small></div>`).join('')}</div></article>`,
    slide('Longest quiet stretch',`${w.longestGap} days`,'Between logged days (only counts what you logged).','recap-violet'),
    slide('Not solid',w.notSolid,'entries marked not solid in '+y,'recap-rose'),
  ];
}
const metric=(label,value)=>`<div><span>${esc(label)}</span><b>${esc(value)}</b></div>`;
const recapMetricCard=(title,big,description,metrics,theme,extra='')=>`<article class="recap-slide annual-slide ${theme}"><div class="recap-art" aria-hidden="true"></div><small>${esc(title)}</small><strong>${esc(big)}</strong><p>${esc(description)}</p>${metrics.length?`<div class="recap-metrics">${metrics.map(([label,value])=>metric(label,value)).join('')}</div>`:''}${extra}</article>`;
function annualCards(y){
  const a=annualRecap(R,y,now());
  if(!a)return [];
  const n=v=>v===null?'—':number(v);
  const m=recapMetricCard;
  const sleepTime=a.sleep.minutesAverage===null?'—':L.sleepDuration(Math.round(a.sleep.minutesAverage));
  const weightChange=a.weight.change===null?'—':(a.weight.change>0?'+':'')+n(a.weight.change)+' lb';
  const rows=a.coaching.teams.map(t=>[t.team,t.games+' games · '+t.practices+' practices']);
  const tripPlaces=a.travel.places.length?a.travel.places.slice(0,4).join(' · ')+(a.travel.places.length>4?' + '+(a.travel.places.length-4)+' more':''):'No trips recorded';
  return [
    m('Your year in Horizon',String(y),'A look back at your own records.',[['Days with tracker entries',n(a.activeDays)+' / '+a.days],['Day-to-day data','All stored on your device']],'recap-sunset'),
    m('Water',n(a.water.total)+' oz','Total water logged',[['Days logged',n(a.water.days)],['Average on logged days',a.water.average===null?'—':n(a.water.average)+' oz'],['Equivalent gallons',n(a.water.gallons)],['Water entries',n(a.water.entries)]],'recap-ocean'),
    m('Steps',n(a.steps.total),'Steps recorded',[['Days logged',n(a.steps.days)],['Average on logged days',n(a.steps.average)],['Recorded goals reached',n(a.steps.goalDays)+' / '+n(a.steps.goalRecords)]],'recap-violet'),
    m('Gym',n(a.gym.days),'Days with checked or logged exercise',[['Full scheduled workouts',n(a.gym.full)],['Exercises checked',n(a.gym.checks)],['Extra exercise entries',n(a.gym.extra)]],'recap-rose'),
    m('Weigh-ins',n(a.weight.count),'Recorded weigh-ins',[['First recorded weight',a.weight.first===null?'—':n(a.weight.first)+' lb'],['Last recorded weight',a.weight.last===null?'—':n(a.weight.last)+' lb'],['Change between recorded weights',weightChange]],'recap-violet'),
    m('Sleep',sleepTime,'Average duration for nights with time logged',[['Nights recorded',n(a.sleep.nights)],['Average score',a.sleep.scoreAverage===null?'—':n(a.sleep.scoreAverage)+' / 100'],['Nights with duration',n(a.sleep.timed)],['Nights with score',n(a.sleep.scores)]],'recap-ocean'),
    m('Calories',n(a.calories.entries),'Food entries recorded',[['Days with entries',n(a.calories.days)],['Total intake logged',n(a.calories.total)+' kcal'],['Average on logged days',a.calories.average===null?'—':n(a.calories.average)+' kcal']],'recap-sunset'),
    m('Calendar & tasks',n(a.plan.done)+' / '+n(a.plan.tasks),'Checklist tasks completed',[['Calendar events',n(a.plan.events)],['Work shifts',n(a.plan.work)],['Scheduled work time',L.sleepDuration(a.plan.workMinutes)],['Birthdays & holidays',n(a.plan.birthdays+a.plan.holidays)]],'recap-violet'),
    m('Coaching',n(a.coaching.total),'Sessions recorded',[['Games',n(a.coaching.games)],['Practices',n(a.coaching.practices)],...rows],'recap-ocean'),
    m('Trips',n(a.travel.trips),'Trips on your calendar',[['Scheduled trip days',n(a.travel.days)],['Places',tripPlaces]],'recap-rose'),
    m('Money',usd(a.money.net),'Net recorded income minus expenses',[['Income',usd(a.money.income)],['Expense',usd(a.money.expense)],['Transactions',n(a.money.entries)],...(a.money.categories.length?[['Top expense category',a.money.categories[0][0]+' · '+usd(a.money.categories[0][1])]]:[])],'recap-violet'),
    m('Log',n(a.log.total),'Entries recorded',[['Days logged',n(a.log.days)],['Different places',n(a.log.places)]],'recap-sunset',`<button class="primary annual-log-link" data-a="wrapped" data-kind="log" data-y="${y}">Open detailed Log Wrapped ›</button>`),
  ];
}
V.wrapped = () => {
  const y=ui.recapYear,kind=ui.recapKind,back=ui.recapBack;
  if(!L.yearUnlocked(y,now()))return '';
  const cards=kind==='annual'?annualCards(y):logRecapCards(y);
  const i=Math.max(0,Math.min(cards.length-1,ui.wrapStep));
  const title=kind==='annual'?`Horizon · ${y} recap`:`Horizon · ${y} Wrapped`;
  const backLabel=back==='settings'?'Settings':back==='today'?'Home':'Log';
  return `<div class="recap-screen"><header class="recap-head"><button class="mini-link" data-a="go" data-v="${back}">‹ ${backLabel}</button><b>${title}</b><span>${i+1}/${cards.length}</span></header><div class="story-progress" aria-label="Slide ${i+1} of ${cards.length}">${cards.map((_,j)=>`<span class="${j<=i?'filled':''}"></span>`).join('')}</div><div id="recap-stage" aria-live="polite">${cards[i]}</div><div class="story-controls"><button data-a="wrapStep" data-v="-1" ${i===0?'disabled':''}>‹ Previous</button>${i<cards.length-1?`<button class="primary" data-a="wrapStep" data-v="1">Next ›</button>`:`<button class="primary" data-a="go" data-v="${back}">Done ✓</button>`}</div>${i===cards.length-1&&cards.length>1?'<button class="link" data-a="wrapStep" data-v="-100">Replay</button>':''}</div>`;
};

const calendarAdds = d => `<div class="week-add-actions"><button data-a="addEvent" data-d="${d}">+ Event</button><button data-a="addWork" data-d="${d}">+ Work</button><button data-a="addCoach" data-d="${d}">+ Soccer</button><button data-a="addTask" data-d="${d}">+ Task</button></div>`;
function calendarLabel(r) {
  if(r.type==='trip')return {kind:'trip',label:r.name,detail:'Trip',action:'editTrip'};
  if(r.type==='coach')return {kind:'soccer',label:(r.team?r.team+' · ':'')+(r.opponent||r.title||r.kind||'Session'),detail:(r.kind==='Match'?'Game':r.kind||'Session')+(r.time?' · '+clock(r.time):''),action:'editCoach'};
  if(L.isChecklistTask(r))return {kind:'task',label:r.title,detail:(r.done?'Complete':r.date<today()?'Carried forward':'Task')+(r.time?' · '+clock(r.time):''),action:'editItem'};
  const kind=r.category==='work'?'work':r.category==='holiday'||r.category==='birthday'?'holiday':'event';
  return {kind,label:r.title,detail:(kind==='work'?'Work · ':kind==='holiday'?(r.category==='birthday'?'Birthday · ':'Holiday · '):'')+eventTime(r),action:'editItem'};
}
function weekEntry(r,d) {
  const {kind,label,detail,action}=calendarLabel(r);
  const done=kind==='task'&&r.done;
  const movable=L.calendarMovable(r);
  return `<div class="week-entry kind-${kind}${done?' task-done':''}">
    <button class="week-entry-main" data-a="${action}" data-id="${esc(r.id)}"><span class="week-entry-mark" aria-hidden="true">${done?'✓':kind==='task'?'○':'•'}</span><span class="week-entry-copy"><b>${esc(label||'Untitled')}</b><small>${esc(detail)}</small></span></button>
    ${movable?`<button class="week-drag" data-drag-id="${esc(r.id)}" data-origin="${d}" data-title="${esc(label||'Entry')}" data-a="calendarMoveSheet" data-id="${esc(r.id)}" aria-label="Move ${esc(label||'entry')}"><svg viewBox="0 0 16 24" aria-hidden="true" fill="currentColor"><circle cx="5" cy="6" r="1.5"/><circle cx="11" cy="6" r="1.5"/><circle cx="5" cy="12" r="1.5"/><circle cx="11" cy="12" r="1.5"/><circle cx="5" cy="18" r="1.5"/><circle cx="11" cy="18" r="1.5"/></svg></button>`:''}
  </div>`;
}
V.plan = () => {
  const d=ui.day||ui.days.plan||today(), start=L.monday(d),end=L.addDays(start,6);
  const cells=Array.from({length:7},(_,i)=>L.addDays(start,i));
  const range=nice(start,{month:'short',day:'numeric'})+' – '+nice(end,{month:'short',day:'numeric',year:'numeric'});
  return `<div class="stack weekly-calendar">
    <div class="week-heading"><button class="week-arrow" data-a="step" data-v="-1" aria-label="Previous week">‹</button><div><b>${range}</b><button class="mini-link week-today" data-a="jumpToday">Today</button></div><button class="week-arrow" data-a="step" data-v="1" aria-label="Next week">›</button></div>
    <div class="week-add-panel card"><small>Add to ${nice(d,{weekday:'short',month:'short',day:'numeric'})}</small>${calendarAdds(d)}</div>
    <div class="week-board card" aria-label="Full week calendar">${cells.map(c=>{
      const records=L.calendarRecordsOn(R,c,today()).slice().sort((a,b)=>(a.time||'').localeCompare(b.time||'')||String(a.title||a.name||'').localeCompare(String(b.title||b.name||'')));
      return `<section class="week-day${c===d?' selected':''}${c===today()?' is-today':''}" data-week-day="${c}">
        <div class="week-day-label"><button data-a="pick" data-v="${c}" aria-label="Select ${nice(c)}" aria-pressed="${c===d}"><small>${nice(c,{weekday:'short'})}</small><strong>${+c.slice(8)}</strong></button><button class="week-day-add" data-a="calendarAdd" data-d="${c}" aria-label="Add entry on ${nice(c)}">+</button></div>
        <div class="week-day-entries">${records.map(r=>weekEntry(r,c)).join('')||'<span class="week-free">—</span>'}</div>
      </section>`;
    }).join('')}</div>
    <small class="week-hint">Drag the grip to another day, or tap it to choose a date.</small>
  </div>`;
};

const number = n => new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(n);
const amountLb = n=>n===null?'—':number(n);
function weightChart(summary) {
  const pts=summary.weights;
  if(!pts.length)return '<p class="weight-empty">Log your first weigh-in to start your chart.</p>';
  const first=pts[0].date,last=pts.at(-1).date;
  const t=k=>L.fromKey(k).getTime();
  const a=t(first),b=t(last);
  const values=[...pts.map(p=>p.lb),summary.goal,summary.start].filter(v=>v!==null);
  const min=Math.min(...values),max=Math.max(...values),padding=Math.max(1.5,(max-min)*.12);
  const lo=min-padding,hi=max+padding;
  const x=k=>a===b?175:28+(t(k)-a)/(b-a)*282;
  const y=v=>14+(hi-v)/(hi-lo)*92;
  const lines=[0,.5,1].map(f=>{const n=hi-(hi-lo)*f;return '<g><path d="M28 '+y(n)+'H310" stroke="var(--line)" stroke-width="1"/><text x="24" y="'+(y(n)+4)+'" text-anchor="end">'+Math.round(n)+'</text></g>';}).join('');
  const goal=summary.goal!==null?'<path d="M28 '+y(summary.goal)+'H310" stroke="var(--sun)" stroke-width="1.5" stroke-dasharray="5 5"/>':'';
  return `<svg class="weight-chart" viewBox="0 0 330 132" role="img" aria-label="Weight history, latest ${number(pts.at(-1).lb)} pounds"><g fill="var(--soft)" font-size="10">${lines}</g>${goal}<polyline points="${pts.map(p=>x(p.date)+','+y(p.lb)).join(' ')}" fill="none" stroke="var(--aqua)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>${pts.map((p,i)=>`<circle cx="${x(p.date)}" cy="${y(p.lb)}" r="${i===pts.length-1?5:3}" fill="var(--aqua)" stroke="var(--bg)" stroke-width="1.5"/>`).join('')}<g fill="var(--soft)" font-size="10">${a===b?`<text x="175" y="126" text-anchor="middle">${nice(first,{month:'short',day:'numeric'})}</text>`:`<text x="28" y="126">${nice(first,{month:'short',day:'numeric'})}</text><text x="310" y="126" text-anchor="end">${nice(last,{month:'short',day:'numeric'})}</text>`}</g></svg>`;
}
function weightCard(){
  const summary=L.weightSummary(of('weight'),S.startLb,S.goalLb);
  const {latest,start,goal,change,remaining,progress}=summary;
  const isMonday=L.monday(today())===today();
  const nextMonday=isMonday?today():L.addDays(L.monday(today()),7);
  const todayRecord=summary.weights.find(w=>w.date===today());
  const changeText=change===null?'—':change===0?'No change':(change>0?'+':'−')+number(Math.abs(change))+' lb';
  return `<section class="card fitness-weight"><div class="fitness-heading"><span>Weight tracker</span><button class="mini-link" data-a="weightGoals">Edit goals ›</button></div>
  <div class="weight-latest"><small>Latest weigh-in</small><div><strong>${latest?number(latest.lb):'—'}</strong><span> lb</span></div><small>${latest?'Logged '+nice(latest.date):'No weigh-ins yet'}</small></div>
  <div class="weight-metrics"><div><small>Starting</small><b>${amountLb(start)}<small> lb</small></b></div><div><small>Target</small><b>${amountLb(goal)}<small> lb</small></b></div><div><small>Change</small><b>${changeText}</b></div></div>
  ${progress!==null?`<div class="fitness-progress" role="progressbar" aria-label="Progress toward your weight goal" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(progress*100)}"><span style="width:${progress*100}%"></span></div><div class="fitness-status"><small>${progress>=1?'Goal reached':number(remaining)+' lb to target'}</small><small>${Math.round(progress*100)}%</small></div>`:''}
  ${weightChart(summary)}
  <p class="note">Weekly weigh-in · Monday morning</p>
  ${isMonday?`<form class="weight-log" data-f="weight"><label for="weigh-in">Today's weight (lb)</label><div class="inline"><input id="weigh-in" name="lb" type="number" inputmode="decimal" step="0.1" min="1" max="1500" placeholder="Enter weight" value="${todayRecord?todayRecord.lb:''}" required><button>${todayRecord?'Update':'Log weight'}</button></div></form>
  ${todayRecord?'<p class="weight-saved">✓ Today’s weigh-in saved</p>':''}`:`<p class="weight-saved">Next weigh-in: ${nice(nextMonday)} morning</p>`}<button class="mini-link" data-a="addWeight">+ Log another date</button>
  ${summary.weights.length?`<details class="weight-history"><summary>Weigh-in history (${summary.weights.length})</summary>${summary.weights.slice().reverse().map(w=>row(number(w.lb)+' lb',nice(w.date),'editWeight',w.id)).join('')}</details>`:''}</section>`;
}
const stepsFor=d=>byId('steps-'+d);
function stepsCard(d){
  const rec=stepsFor(d), stats=L.stepSummary(rec,S.stepGoal), future=d>today();
  const week=Array.from({length:7},(_,i)=>L.addDays(d,i-6));
  const pct=Math.round(stats.progress*100);
  return `<section class="card fitness-steps"><div class="fitness-heading"><span>Daily steps</span><button class="mini-link" data-a="editStepGoal" data-d="${d}">Goal ${number(stats.goal)} ›</button></div>
  <div class="steps-readout"><strong>${stats.count===null?'—':number(stats.count)}</strong><span> / ${number(stats.goal)} steps</span></div>
  <div class="fitness-progress" role="progressbar" aria-label="Daily step goal for ${nice(d)}" aria-valuemin="0" aria-valuemax="${stats.goal}" aria-valuenow="${Math.min(stats.count??0,stats.goal)}"><span style="width:${pct}%"></span></div>
  <div class="fitness-status"><small>${stats.count===null?'No steps logged':stats.remaining===0?'✓ Goal reached':number(stats.remaining)+' steps remaining'}</small><small>${pct}%</small></div>
  ${!future?`<form class="inline steps-entry" data-f="steps" data-d="${d}"><input name="count" type="number" min="0" max="200000" step="1" inputmode="numeric" aria-label="Total steps for ${nice(d)}" value="${stats.count??''}" placeholder="Enter step total" required><button>${stats.count===null?'Log steps':'Update'}</button></form>`:''}
  <div class="steps-week" aria-label="Seven days ending ${nice(d)}">${week.map(day=>{const s=L.stepSummary(stepsFor(day),S.stepGoal);return `<button data-a="pick" data-v="${day}" class="${day===d?'selected':''}" aria-label="${nice(day)}, ${s.count===null?'not logged':number(s.count)+' steps'}" aria-pressed="${day===d}"><span class="step-bar"><i style="height:${s.progress*100}%"></i></span><small>${L.fromKey(day).toLocaleDateString('en-US',{weekday:'short'}).slice(0,1)}</small></button>`;}).join('')}</div>
  <small class="note">Enter your step total from your phone or fitness watch.</small></section>`;
}
V.gym = () => {
  const d=ui.day||today(), plan=workoutFor(d), state=byId('gym-'+d)?.done||[];
  const period=ui.muscleDays===7?'the seven days ending on the selected date':'the selected day';
  const lit=trainedMuscles(R,d,ui.muscleDays);
  const extra=of('workout').filter(w=>w.date===d).sort(newest);
  const checked=plan.items.filter(i=>state.includes(i.name)).length;
  return `${head('Gym + weight','today')}<div class="stack">
  ${weightCard()}
  <div class="pager"><button data-a="day" data-v="-1" aria-label="Previous day">‹</button><b>${nice(d)}${d===today()?' · Today':''}</b><button data-a="day" data-v="1" aria-label="Next day">›</button></div>
  ${stepsCard(d)}
  <section class="card training-card"><div class="fitness-heading"><span>${plan.title}</span><small>${plan.phase}</small></div>
  ${plan.items.length?`<div class="fitness-status"><small>Exercises completed</small><b>${checked}/${plan.items.length}</b></div><div class="fitness-progress"><span style="width:${Math.round(checked/plan.items.length*100)}%"></span></div>`:''}
  <div class="muscles live-muscles"><div class="fitness-heading"><span>Muscles trained</span></div><div class="muscle-period" role="group" aria-label="Muscle map time range"><button data-a="musclePeriod" data-v="1" aria-pressed="${ui.muscleDays===1}">Selected day</button><button data-a="musclePeriod" data-v="7" aria-pressed="${ui.muscleDays===7}">Last 7 days</button></div>${body(lit,period)}<div class="muscle-chips">${MUSCLES.map(m=>`<span class="${lit.has(m)?'trained':''}">${m}</span>`).join('')}</div><p class="note">${lit.size?'Highlighted areas reflect checked exercises and manual workouts.':'Check off an exercise to highlight its muscles.'}</p></div>
  ${plan.items.map(i=>check(state.includes(i.name),esc(i.name),esc(i.sets)+(i.muscles.length?'<br><span class="exercise-muscles">'+esc(i.muscles.join(' · '))+'</span>':''),'gym',`data-d="${esc(d)}" data-v="${esc(i.name)}"`)).join('')||empty(d<'2027-01-04'?'Your plan begins January 4, 2027.':'Recover, walk, or take it easy.')}
  <button class="primary extra-workout" data-a="addWorkout">+ Sets, reps, weight</button>
  ${extra.length?extra.map(w=>row(esc(w.exercise),esc(w.detail),'editWorkout',w.id)).join(''):''}</section>
  </div>`;
};

V.coaching = () => {
  const scheduled=of('coach').filter(c=>!c.sourceEventId),archived=of('coach').filter(c=>c.sourceEventId);
  const filter=c=>ui.coachTeam==='All'||String(c.team||'').includes(ui.coachTeam);
  const list = scheduled.filter(filter).sort((a, b) => (a.date + (a.time||'')).localeCompare(b.date + (b.time||'')));
  const up = list.filter((c) => c.date >= today()), past = list.filter((c) => c.date < today()).reverse();
  const card = (c) => `<section class="card">${c.team?`<div class="title"><span>${esc(c.team)}</span><small>${esc(c.kind==='Match'?'Game':c.kind)}</small></div>`:''}${row(`<b>${esc(c.opponent || c.title || c.kind)}${!c.team&&c.title?' · '+esc(c.kind):''}</b>`, `${nice(c.date)} ${clock(c.time)||'All day'}`, 'editCoach',c.id)}${c.location?`<p class="note">${esc(c.location)}</p>`:''}${(c.drills||[]).map((x, i) => check(x.done, esc(x.t), '', 'drill', `data-id="${esc(c.id)}" data-v="${i}"`)).join('')}${['Game','Match'].includes(c.kind)?(c.score?`<p class="note">Score: ${esc(c.score)}</p>`:''): [['Drill 1',c.drill1,c.drill1Notes],['Drill 2',c.drill2,c.drill2Notes],['Scrimmage','',c.scrimmageNotes]].filter(([,t,n])=>t||n).map(([l,t,n])=>`<p class="note"><b>${l}${t?': '+esc(t):''}</b>${n?' · '+esc(n):''}</p>`).join('')}${c.notes ? `<p class="note">${esc(c.notes)}</p>` : ''}${c.attendance ? `<p class="note">Attendance: ${esc(c.attendance)}</p>` : ''}</section>`;
  const archive=archived.filter(filter).sort(newest);
  return `${head('Coaching', 'today')}<div class="stack">${pitch()}<div class="coach-team-filter" role="group" aria-label="Filter coaching teams">${['All','U11 Premier','U13 Premier'].map(t=>`<button data-a="coachTeam" data-v="${t}" aria-pressed="${ui.coachTeam===t}" class="${ui.coachTeam===t?'sel':''}">${t}</button>`).join('')}</div><button class="primary" data-a="addCoach">+ Practice or game</button>${up.slice(0,12).map(card).join('') || empty('No upcoming sessions. Add a practice or game.')}${up.length>12?`<details class="card"><summary>${up.length-12} more upcoming sessions</summary><div class="stack">${up.slice(12).map(card).join('')}</div></details>`:''}${past.length ? '<details class="card"><summary>Past sessions ('+past.length+')</summary><div class="stack">'+past.map(card).join('')+'</div></details>' : ''}${archive.length?'<details class="card"><summary>Previously saved coaching notes ('+archive.length+')</summary><div class="stack">'+archive.map(card).join('')+'</div></details>':''}</div>`;
};

V.money = () => {
  const month = ui.money || today().slice(0, 7);
  const list = of('money').filter((x) => x.date.startsWith(month)).sort(newest);
  const sum = (k) => list.filter((x) => x.kind === k).reduce((s, x) => s + x.amount, 0);
  const inn = sum('income'), out = sum('expense'), max = Math.max(inn, out, 1);
  const cats = [...list.filter((x) => x.kind === 'expense').reduce((m, x) => m.set(x.category, (m.get(x.category) || 0) + x.amount), new Map())].sort((a, b) => b[1] - a[1]);
  return `${head('Money', 'today')}<div class="stack"><div class="pager"><input type="month" data-c="money" value="${month}" aria-label="Month"></div>
<section class="card"><div class="meter"><span>Income ${usd(inn)}</span><i style="width:${(inn / max) * 100}%" class="in"></i><span>Expense ${usd(out)}</span><i style="width:${(out / max) * 100}%"></i></div></section>
<button class="primary" data-a="addMoney">+ Income or Expense</button>
${cats.length ? `<section class="card">${cats.map(([c, v]) => `<div class="meter"><span>${esc(c)} · ${usd(v)}</span><i style="width:${(v / cats[0][1]) * 100}%"></i></div>`).join('')}</section>` : ''}
<section class="card">${list.map((x) => row(esc(x.category) + (x.note ? ` · ${esc(x.note)}` : ''), `${x.kind === 'income' ? '+' : '−'}${usd(x.amount)} · ${nice(x.date)}`, 'editMoney', x.id)).join('') || empty('Nothing recorded this month.')}</section></div>`;
};

// Calorie targets are voluntary, editable reference amounts and only shown
// on today's page; older dates remain neutral intake records.
function calorieTarget(total){
  const p=L.calorieProgress(total,S.calorieGoal);
  if(!p)return '<button class="calorie-target-set" data-a="editCalorieGoal">+ Set daily target</button>';
  const difference=p.above?number(p.above)+' kcal above target':p.remaining?number(p.remaining)+' kcal remaining to target':'At target';
  return `<div class="calorie-target">
    <div class="calorie-target-heading"><span>Daily target <b>${number(p.goal)} kcal</b></span><button class="mini-link" data-a="editCalorieGoal">Edit</button></div>
    <div class="calorie-target-track" role="meter" aria-label="Daily calorie intake relative to target" aria-valuemin="0" aria-valuemax="${p.goal}" aria-valuenow="${Math.min(p.goal,p.total)}" aria-valuetext="${number(p.total)} of ${number(p.goal)} calories logged"><span style="width:${p.progress*100}%"></span></div>
    <small>${difference}</small>
  </div>`;
}
V.calories = () => {
  const d=ui.day||today(),list=of('calorie').filter(c=>c.date===d).sort(newest),total=L.calorieTotal(list,d);
  return `<div class="stack">
  <div class="pager"><button data-a="day" data-v="-1" aria-label="Previous day">‹</button><b>${d===today()?'Today · ':''}${nice(d,{month:'short',day:'numeric'})}</b><button data-a="day" data-v="1" aria-label="Next day" ${d>=today()?'disabled':''}>›</button></div>
  <section class="card calorie-total"><div class="fitness-heading"><span>${d===today()?'Today’s intake':'Daily intake'}</span><small>${list.length} ${list.length===1?'entry':'entries'}</small></div><div class="calorie-readout"><strong>${number(total)}</strong><span> kcal</span></div>${d===today()?calorieTarget(total):''}<div class="calorie-meal-totals">${L.CALORIE_MEALS.filter(meal=>list.some(c=>c.meal===meal)).map(meal=>`<span>${meal}<b>${number(list.filter(c=>c.meal===meal).reduce((n,c)=>n+c.calories,0))}</b></span>`).join('')}</div></section>
  <section class="card calorie-add"><div class="fitness-heading"><span>Log food</span></div><div class="calorie-meal-buttons">${L.CALORIE_MEALS.slice(0,4).map(meal=>`<button data-a="addCalorie" data-meal="${meal}">${meal}</button>`).join('')}</div><button class="primary" data-a="addCalorie">+ Add food</button></section>
  <section class="card"><div class="title"><span>Food log</span></div>${list.map(c=>row(`<b>${esc(c.name)}</b><br><small>${esc(c.meal)} · ${clock(c.time)}</small>`,`${number(c.calories)} kcal`,'editCalorie',c.id)).join('')||empty('No food logged for this day.')}</section></div>`;
};
// Sleep is stored on the wake-up date, using the existing daily record.
function sleepForm(date, inSheet=false){
  const r=dayRec(date), hasScore=L.validSleepScore(r.sleep), hasTime=L.validSleepMinutes(r.sleepMinutes), minutes=hasTime?r.sleepMinutes:480;
  return `<form class="column sleep-form" data-f="sleep" data-d="${date}">
  ${inSheet?`<p class="note">Night ending ${nice(date)}</p>`:''}
  <div class="sleep-score-line"><label>Sleep score<input name="score" type="number" inputmode="numeric" min="0" max="100" step="1" placeholder="0–100" value="${hasScore?r.sleep:''}" required></label><small>out of 100</small></div>
  <label class="sleep-duration-label"><span>Time slept <output class="sleep-duration-value">${L.sleepDuration(minutes)}</output></span><input name="minutes" data-sleep-slider type="range" min="0" max="1440" step="1" value="${minutes}" aria-valuetext="${L.sleepDuration(minutes)}"></label>
  <div class="sleep-range-labels"><small>0h</small><small>6h</small><small>12h</small><small>18h</small><small>24h</small></div>
  <button class="primary">${hasScore&&hasTime?'Update sleep':'Save sleep'}</button></form>`;
}
V.sleep = () => {
  const date=ui.day||today(), r=dayRec(date), past=of('day').filter(x=>L.validSleepScore(x.sleep)||L.validSleepMinutes(x.sleepMinutes)).sort(newest);
  return `${head('Sleep','today')}<div class="stack">
  <div class="card sleep-card"><div class="fitness-heading"><span>${date===today()?'Last night’s sleep':'Sleep log'}</span><input class="sleep-date" type="date" data-c="sleepDate" aria-label="Wake-up date" value="${date}" max="${today()}"></div>
  ${sleepSummary(r)?`<div class="sleep-saved"><span>Logged</span><b>${sleepSummary(r)}</b></div>`:''}
  ${sleepForm(date)}</div>
  <section class="card"><div class="title"><span>Sleep history</span></div>${past.slice(0,7).map(x=>row(nice(x.date),sleepSummary(x),'editSleep',x.date)).join('')||empty('Your saved nights will appear here.')}${past.length>7?`<details class="sleep-history"><summary>Earlier nights (${past.length-7})</summary>${past.slice(7).map(x=>row(nice(x.date),sleepSummary(x),'editSleep',x.date)).join('')}</details>`:''}</section></div>`;
};
V.settings = () => `${head('Backup + settings', 'today')}<div class="stack">
<section class="card"><p class="note"><b>Your data lives only on this iPhone.</b> Deleting the app or clearing website data erases it. Export a backup to Files regularly.</p><p class="note">Last backup: ${S.lastBackup ? new Date(S.lastBackup).toLocaleDateString() : 'never'}</p>
<button class="primary" data-a="export">Export backup</button><label class="file">Restore from a backup<input type="file" accept=".json,application/json" data-c="import"></label></section>
<details class="card"><summary>Your name, goals and quick places</summary><form class="column" data-f="settings">${settingsFields()}<button class="primary">Save settings</button></form></details>
<section class="card"><div class="fitness-heading"><span>Horizon version</span><b>${APP_RELEASE}</b></div><p class="note" id="update-status" role="status">${esc(updateStatus)}</p><button class="primary" data-a="checkUpdates">Check for updates</button><button class="mini-link" id="reload-app" data-a="reloadApp" ${updateReady?'':'hidden'}>Reload Horizon</button></section>
${recapArchive()}
<button class="link danger" data-a="erase">Erase everything</button></div>`;

const field = (label, name, value, attrs = '') => `<label>${label}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
const settingsFields = () => [
  field('Your name (optional)', 'name', S.name, 'maxlength="30"'),
  field('Quick place 1', 'p1', S.places[0] || '', 'maxlength="40"'),
  field('Quick place 2 (optional)', 'p2', S.places[1] || '', 'maxlength="40"'),
  field('Daily water goal (oz)', 'waterGoal', S.waterGoal, 'type="number" min="1" max="500" required'),
  field('Cup size (oz)', 'cup', S.cup, 'type="number" min="1" max="100" required'),
  field('Daily step goal', 'stepGoal', L.validStepGoal(S.stepGoal)?S.stepGoal:L.DEFAULT_STEP_GOAL, 'type="number" min="1" max="50000" step="1" inputmode="numeric" required'),
  field('Starting weight (lb, optional)', 'startLb', S.startLb ?? '', 'type="number" step="0.1" inputmode="decimal"'),
  field('Start date', 'startDate', S.startDate || today(), 'type="date"'),
  field('Goal weight (lb, optional)', 'goalLb', S.goalLb ?? '', 'type="number" step="0.1" inputmode="decimal"'),
  field('Goal date', 'goalDate', S.goalDate, 'type="date"'),
].join('');

/* ---------- forms in a bottom sheet ---------- */
const F = (label, name, type = 'text', opts) => ({ label, name, type, opts });
const lines = (list) => (list || []).map((x) => x.t).join('\n');
const toList = (text, old = []) => text.split('\n').map((t) => t.trim()).filter(Boolean).map((t) => ({ t, done: !!old.find((o) => o.t === t)?.done }));
const FORMS = {
  calorie: {title:'Food entry',fields:[F('Food or meal','name'),F('Meal','meal','select',L.CALORIE_MEALS),F('Calories (kcal)','calories','integer'),F('Date','date','date'),F('Time','time','time')],fix:v=>({...v,name:String(v.name??'').trim(),calories:Number(v.calories)})},
  water: { title: 'Water', fields: [F('Ounces', 'oz', 'number'), F('Date', 'date', 'date'), F('Time', 'time', 'time')], fix: (v) => ({ ...v, oz: +v.oz }) },
  poop: { title: 'Log entry', fields: [F('Place', 'place'), F('Date', 'date', 'date'), F('Time', 'time', 'time'),F('NS','notSolid','checkbox')], fix: (v) => ({ ...v, notSolid:v.notSolid==='yes', place: L.cleanPlace(v.place), ts: new Date(`${v.date}T${v.time}`).toISOString() }) },
  event: { title: 'Calendar event', fields: [F('Title', 'title'), F('Date', 'date', 'date'), F('Time (optional)', 'time', 'time?'),F('End date (optional)','end','date?'),F('Repeat every year','repeat','select',['no','yes'])],fix:(v,o)=>{const {repeat,...r}=v;return {...r,kind:'event',priority:false,done:false,repeatYearly:repeat==='yes',end:repeat==='yes'||v.end<v.date?'':v.end};},show:o=>({...o,repeat:o.repeatYearly?'yes':'no'}) },
  work: {title:'Work shift',fields:[F('Title','title'),F('Date','date','date'),F('Start time (optional)','time','time?'),F('End time (optional)','endTime','time?'),F('Location (optional)','location','text?')],fix:v=>({...v,kind:'event',category:'work',priority:false,done:false,repeatYearly:false,end:''})},
  task: { title: 'Checklist task', fields:[F('Title','title'),F('Date','date','date'),F('Time (optional)','time','time?'),F('Priority','priority','select',['no','yes'])],fix:(v,o)=>({...v,kind:'task',priority:v.priority==='yes',done:!!o.done}),show:o=>({...o,priority:o.priority?'yes':'no'}) },
  goal: { title: 'Goal', fields: [F('Goal', 'title'), F('Target date (optional)', 'date', 'date?'), F('Milestones, one per line', 'ms', 'area')], fix: (v, o) => ({ title: v.title, date: v.date, milestones: toList(v.ms, o.milestones) }), show: (o) => ({ ...o, ms: lines(o.milestones) }) },
  weight: { title: 'Weigh-in', fields: [F('Pounds', 'lb', 'number'), F('Date', 'date', 'date')], fix: (v) => ({ ...v, lb: +v.lb }) },
  workout: { title: 'Exercise', fields: [F('Exercise', 'exercise'), F('Muscle group', 'muscle', 'select', ['', ...MUSCLES]), F('Sets × reps × weight, or time', 'detail', 'text?'), F('Date', 'date', 'date')] },
  coach: { title: 'Coaching session', fields: [F('Team','team','select',['','U11 Premier','U13 Premier']), F('Type','kind','select',['Practice','Game']), F('Title','title','text?'), F('Date','date','date'), F('Time','time','time?'), F('Location','location','text?'), {...F('Opponent','opponent','text?'),when:'Game'}, {...F('Score','score','text?'),when:'Game'}, {...F('Drill 1 type','drill1','text?'),when:'Practice'}, {...F('Drill 1 notes','drill1Notes','area'),when:'Practice'}, {...F('Drill 2 type','drill2','text?'),when:'Practice'}, {...F('Drill 2 notes','drill2Notes','area'),when:'Practice'}, {...F('Scrimmage notes','scrimmageNotes','area'),when:'Practice'}, F('Notes','notes','area')], fix: (v,o) => { const {plan,...r}=v; return {...r,kind:v.kind==='Match'?'Game':v.kind,drills:plan===undefined?(o.drills||[]):toList(plan,o.drills)}; }, show: o => ({...o,kind:o.kind==='Match'?'Game':o.kind==='Session'?'Practice':o.kind,opponent:o.opponent??(o.kind==='Match'?o.title:''),drill1:o.drill1??o.drills?.[0]?.t??'',drill2:o.drill2??o.drills?.[1]?.t??''}) },
  money: { title: 'Money', fields: [F('Type', 'kind', 'select', ['expense', 'income']), F('Amount ($)', 'dollars', 'number'), F('Category', 'category'), F('Date', 'date', 'date'), F('Note', 'note', 'text?')], fix: (v) => { const { dollars, ...r } = v; return { ...r, amount: Math.round(+dollars * 100) }; }, show: (o) => ({ ...o, dollars: o.amount ? (o.amount / 100).toFixed(2) : '' }) },
  trip: { title: 'Trip', fields: [F('Where', 'name'), F('Start', 'start', 'date'), F('End', 'end', 'date?')], fix: (v, o) => ({ ...v, end: v.end < v.start ? '' : v.end, packing: o.packing || [] }) },
};
function edit(type, rec) {
  const d = ui.day || today();
  ui.sheet = { type, rec: rec || { date: d, time: L.timeKey(now()), start: d } };
  drawSheet();
}
function control(f, v = '') {
  if(f.type==='integer')return `<input type="number" name="${f.name}" inputmode="numeric" min="0" step="1" value="${esc(v)}" required>`;
  if(f.type==='checkbox')return `<input type="checkbox" name="${f.name}" value="yes" ${v===true?'checked':''}>`;
  if (f.type === 'select') return `<select name="${f.name}">${f.opts.map((o) => `<option value="${o}" ${o === v ? 'selected' : ''}>${f.name==='kind'&&['expense','income'].includes(o)?o[0].toUpperCase()+o.slice(1):o || 'Not set'}</option>`).join('')}</select>`;
  if (f.type === 'area') return `<textarea name="${f.name}" rows="3">${esc(v)}</textarea>`;
  const [type, opt] = [f.type.replace('?', ''), f.type.endsWith('?')];
  return `<input name="${f.name}" type="${type}" value="${esc(v)}" ${opt ? '' : 'required'} ${type === 'number' ? 'step="any" min="0.01" inputmode="decimal"' : ''}>`;
}
function drawSheet() {
  const el = $('#sheet'), s = ui.sheet;
  el.hidden = !s;
  if (!s) { el.innerHTML = ''; return; }
  const close = '<button type="button" class="link" data-a="close">Cancel</button>';
  if (s.type === 'sections') el.innerHTML = `<div class="panel"><div class="sheet-heading"><h2>All sections</h2><button class="icon-close" data-a="close" aria-label="Close">×</button></div>${sectionMenu()}</div>`;
  else if(s.type==='calendarAdd')el.innerHTML=`<div class="panel column"><h2>Add · ${nice(s.date)}</h2>${calendarAdds(s.date)}${close}</div>`;
  else if(s.type==='calendarMove')el.innerHTML=`<form class="panel column" data-f="calendarMove"><h2>Move entry</h2><p class="note">${esc(s.title)}</p>${field('New date','date',s.origin,'type="date" required')}<button class="primary">Move</button>${close}</form>`;
  else if (s.type === 'quick') el.innerHTML = `<div class="panel"><h2>Quick add</h2><form class="inline" data-f="quick"><input name="text" aria-label="Quick add" placeholder="Gym Friday at 5" autocomplete="off" required><button>Next</button></form>
${s.parsed ? `<div class="card"><p>${esc(describe(s.parsed))}</p><button class="primary" data-a="confirm">Save</button></div>` : '<p class="note">Try “water 16”, “Dentist tomorrow 1:30pm” or “task buy milk”. Use task for checklist entries.</p>'}
<div class="quick-menu">${[['addEvent','plan','Event'],['addTask','plan','Task'],['addWork','plan','Work'],['addWater','water','Water'],['addPoop','logs','Log'],['addMoney','money','Money'],['addTrip','travel','Trip'],['addCoach','coaching','Coaching'],['addSleep','sleep','Sleep'],['addCalorie','calories','Calories']].map(([a,k,t])=>`<button data-a="${a}">${icon(k)}${t}</button>`).join('')}</div>${close}</div>`;
  else if(s.type==='sleep')el.innerHTML=`<div class="panel"><h2>Sleep</h2>${sleepForm(s.date,true)}${close}</div>`;
  else if (s.type === 'setup') el.innerHTML = `<form class="panel column" data-f="settings"><h2>Welcome to Horizon</h2><p class="note">These stay on this iPhone. You can change them later. Your data is erased if you delete the app, so export backups in Settings.</p>${settingsFields()}<button class="primary">Start</button></form>`;
  else if(s.type==='weightGoals')el.innerHTML=`<form class="panel column" data-f="weightGoals"><h2>Weight goals</h2>${field('Starting weight (lb)','startLb',S.startLb??'','type="number" min="1" max="1500" step="0.1" inputmode="decimal"')}${field('Target weight (lb)','goalLb',S.goalLb??'','type="number" min="1" max="1500" step="0.1" inputmode="decimal"')}${field('Starting date','startDate',S.startDate||today(),'type="date"')}<button class="primary">Save goals</button>${close}</form>`;
  else if(s.type==='calorieGoal')el.innerHTML=`<form class="panel column" data-f="calorieGoal"><h2>Daily calorie target</h2>${field('Target (kcal per day)','goal',L.validCalorieGoal(S.calorieGoal)?S.calorieGoal:'','type="number" min="1" step="1" inputmode="numeric" required')}<p class="note">A flexible reference, not a limit. Leave yourself room for hunger, activity and changing needs. You can always log food.</p><button class="primary">Save target</button>${L.validCalorieGoal(S.calorieGoal)?'<button type="button" class="link" data-a="clearCalorieGoal">Remove target</button>':''}${close}</form>`;
  else if(s.type==='stepGoal')el.innerHTML=`<form class="panel column" data-f="stepGoal" data-d="${esc(s.date)}"><h2>Step goal · ${nice(s.date)}</h2>${field('Steps','goal',s.goal,'type="number" min="1" max="50000" step="1" inputmode="numeric" required')}<label>Apply to<select name="apply"><option value="day">This day only</option><option value="default">Daily default and this day</option></select></label><button class="primary">Save goal</button>${close}</form>`;
  else if (s.type === 'rename') el.innerHTML = `<form class="panel column" data-f="rename"><h2>Fix a place spelling</h2><label>Place<select name="from">${L.placeList(of('poop')).map((p) => `<option>${esc(p.name)}</option>`).join('')}</select></label>${field('Correct spelling', 'to', '', 'required maxlength="40"')}<button class="primary">Rename everywhere</button>${close}</form>`;
  else if (s.type === 'import') el.innerHTML = s.data.purpose==='birthday-setup'?`<div class="panel column"><h2>Add birthdays</h2><p class="note">Add ${s.data.records.length} annual birthday events without changing your other data.</p><button class="primary" data-a="merge">Add birthdays</button>${close}</div>`:`<div class="panel column"><h2>Restore backup</h2><p class="note">Backup from ${esc(new Date(s.data.exported).toLocaleString())}. Merge keeps your current settings. Replace also restores the backup’s settings, which is what you want on a new phone.</p><button class="primary" data-a="merge">Merge with what is here</button><button class="primary danger" data-a="replace">Replace everything</button>${close}</div>`;
  else {
    const def = FORMS[s.type], values = def.show ? def.show(s.rec) : s.rec;
    el.innerHTML = `<form class="panel column" data-f="record"><h2>${def.title}</h2>${def.fields.map((f) => f.type==='checkbox'?`<label class="record-checkbox">${control(f,values[f.name])}<span>${f.label}</span></label>`:`<label ${f.when?`data-coach-kind="${f.when}" ${values.kind!==f.when?'hidden':''}`:''}>${f.label}${control(f, values[f.name])}</label>`).join('')}<button class="primary">Save</button>${s.rec.id ? '<button type="button" class="link danger" data-a="delete">Delete</button>' : ''}${close}</form>`;
  }
}
const describe = (p) => p.type === 'water' ? `Log ${p.oz} oz of water now` : p.type === 'money' ? `${p.kind === 'income' ? 'Income' : 'Expense'} ${usd(p.amount)} · ${p.category} · today` : `${p.kind === 'event' ? 'Event' : 'Task'}: ${p.title} · ${nice(p.date)} ${clock(p.time)}`;

/* ---------- actions ---------- */
function go(view) {
  if(view!=='wrapped'&&!pageIds.includes(view))return;
  const was=ui.view, previous=pageIds.indexOf(was), next=pageIds.indexOf(view);
  ui.pageMotion=previous>=0&&next>=0&&next!==previous?(next>previous?'forward':'backward'):null;
  ui.view=view;render();
  if(was!==view)scrollTo({top:0,behavior:'auto'});
}
function shiftSection(n){
  const next=L.adjacentSection(pageIds,ui.view,n);
  if(next)go(next);
}
const setDay = (b, d) => { ui.days[b.closest('[data-sec]').dataset.sec] = d; render(); };
const toggle = async (id, key, i) => { const r = structuredClone(byId(id)); r[key][i].done = !r[key][i].done; await save(r); render(); };
let gymQueue=Promise.resolve();
function toggleGym(date,name){
  const run=async()=>{
    if(!workoutFor(date).items.some(i=>i.name===name))return;
    const id='gym-'+date,r=byId(id)||{id,type:'gym',date,done:[]};
    await save({...r,done:r.done.includes(name)?r.done.filter(x=>x!==name):[...r.done,name]});
    render();
  };
  gymQueue=gymQueue.catch(()=>{}).then(run);
  return gymQueue;
}
const selectedEntryDate=b=>b?.dataset?.d||ui.day||(ui.view==='plan'?ui.days.plan:null)||today();
async function moveWeekEntry(id,origin,target){
  const old=byId(id);
  const moved=L.moveCalendarRecord(old,origin,target,today());
  if(!moved){toast('This entry cannot be moved to that date. Unfinished tasks stay today or later.');return false;}
  if(origin!==target){await save(moved);ui.days.plan=target;toast('Moved to '+nice(target));}
  return true;
}
const A = {
  go: (b) => go(b.dataset.v),
  shiftSection: b=>shiftSection(Number(b.dataset.v)),
  sectionToday: (b) => { ui.days[b.dataset.v] = null; go(b.dataset.v); },
  dailyTasks: () => {go('today');document.querySelector('.dashboard .checklist')?.scrollIntoView({behavior:'smooth',block:'start'});},
  openToday: () => { ui.days.plan = null; go('plan'); },
  sections: () => { ui.sheet = {type:'sections'}; drawSheet(); },
  sectionGo: (b) => { ui.sheet=null; drawSheet(); go(b.dataset.v); },
  wrapped: (b) => { const y=+b.dataset.y; if(!L.yearUnlocked(y,now()))return; if(ui.view!=='wrapped')ui.recapBack=['today','logs','settings'].includes(ui.view)?ui.view:'today'; ui.recapYear=y;ui.recapKind=b.dataset.kind==='annual'?'annual':'log'; ui.wrapStep=0; go('wrapped'); },
  coachTeam: b => {ui.coachTeam=b.dataset.v;render();},
  addEvent: b => edit('event',{type:'item',kind:'event',date:selectedEntryDate(b),time:'',end:''}),
  addWork: b => edit('work',{type:'item',kind:'event',category:'work',title:'Work',date:selectedEntryDate(b),time:'',endTime:''}),
  addTask: b => edit('task',{type:'item',kind:'task',date:selectedEntryDate(b),time:''}),
  calendarAdd: b => {ui.sheet={type:'calendarAdd',date:b.dataset.d};drawSheet();},
  calendarMoveSheet: b => {const r=byId(b.dataset.id);if(!L.calendarMovable(r))return;ui.sheet={type:'calendarMove',id:r.id,origin:b.dataset.origin,title:calendarLabel(r).label};drawSheet();},
  calendarMove: async b=>{if(await moveWeekEntry(b.dataset.id,b.dataset.origin,b.dataset.d))render();},
  editItem: b => {const i=byId(b.dataset.id);if(i)edit(L.isChecklistTask(i)?'task':i.category==='work'?'work':'event',L.isChecklistTask(i)?{...i,date:L.taskDate(i,today())}:i);},
  wrapStep: (b) => { const length=ui.recapKind==='annual'?RECAP_SLIDE_COUNTS.annual:of('poop').some(r=>r.date.startsWith(ui.recapYear+'-'))?RECAP_SLIDE_COUNTS.log:1; ui.wrapStep = Math.max(0,Math.min(length-1,ui.wrapStep+Number(b.dataset.v))); render(); scrollTo({top:0,behavior:'auto'}); },
  undo: () => { const f = undoFn; undoFn = null; $('#toast').hidden = true; f?.(); },
  water: (b) => { const day=b.dataset.d||today(), oz=+b.dataset.v; if(day!==today()) return edit('water',{date:day,time:L.timeKey(now()),oz}); return logWater(oz); },
  toggleNotSolid: () => {ui.logNotSolid=!ui.logNotSolid;render();},
  poop: (b) => logPoop(b.dataset.v),
  fill: (b) => { ui.q = b.dataset.v; $('#place').value = ui.q; $('#chips').innerHTML = chips(); },
  day: (b) => setDay(b, L.addDays(ui.day || today(), +b.dataset.v)),
  step: (b) => {ui.days.plan=L.addDays(ui.days.plan||today(),7*Number(b.dataset.v));render();},
  pick: (b) => setDay(b, b.dataset.v),
  jumpToday: () => {ui.days.plan=null;render();},
  done: async (b) => {const updated=L.completeTask(byId(b.dataset.id),today());if(!updated)return;await save(updated);render();},
  milestone: (b) => toggle(b.dataset.id, 'milestones', +b.dataset.v),
  drill: (b) => toggle(b.dataset.id, 'drills', +b.dataset.v),
  pack: (b) => toggle(b.dataset.id, 'packing', +b.dataset.v),
  gym: b=>toggleGym(b.dataset.d,b.dataset.v),
  musclePeriod: b=>{ui.muscleDays=b.dataset.v==='7'?7:1;render();},
  addSleep: ()=>{ui.sheet={type:'sleep',date:today()};drawSheet();},
  editSleep: b=>{ui.sheet={type:'sleep',date:b.dataset.id};drawSheet();},
  weightGoals: ()=>{ui.sheet={type:'weightGoals'};drawSheet();},
  editCalorieGoal: ()=>{ui.sheet={type:'calorieGoal'};drawSheet();},
  clearCalorieGoal: async ()=>{await setS({calorieGoal:null});ui.sheet=null;drawSheet();render();toast('Target removed');},
  editStepGoal: b=>{const date=b.dataset.d||today();ui.sheet={type:'stepGoal',date,goal:L.stepSummary(stepsFor(date),S.stepGoal).goal};drawSheet();},
  quick: () => { ui.sheet = { type: 'quick' }; drawSheet(); $('#sheet input').focus(); },
  rename: () => { ui.sheet = { type: 'rename' }; drawSheet(); },
  close: () => { ui.sheet = null; drawSheet(); },
  confirm: async () => {
    const p = ui.sheet.parsed; ui.sheet = null; drawSheet();
    if (p.type === 'water') return logWater(p.oz);
    const r = await save(p.type === 'money' ? { ...p, date: today(), note: '' } : p);
    render(); toast('Saved', async () => { await drop(r.id); render(); });
  },
  delete: async () => { const old = await drop(ui.sheet.rec.id); ui.sheet = null; drawSheet(); render(); toast('Deleted', async () => { await save(old); render(); }); },
  export: async () => {
    const stampNow = now().toISOString();
    const file = new File([JSON.stringify({ app: 'horizon', version: 1, exported: stampNow, settings: { ...S, lastBackup: stampNow }, records: R })], `horizon-backup-${today()}.json`, { type: 'application/json' });
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
      await setS({ lastBackup: stampNow }); render(); toast('Backup exported. Check that it is in Files.');
    } catch (e) { if (e.name !== 'AbortError') toast('Export did not finish'); }
  },
  checkUpdates: () => checkForUpdates(true),
  reloadApp: () => location.reload(),
  merge: () => restore(false),
  replace: () => { if(ui.sheet?.data?.purpose==='birthday-setup')return; if (confirm('Replace everything on this iPhone with the backup?')) restore(true); },
  erase: async () => { if (confirm('Erase all Horizon data on this iPhone? This cannot be undone.') && confirm('Are you sure? Export a backup first if unsure.')) { await db.replaceAll([], DEFAULTS); location.reload(); } },
};
for (const [a, type] of [['Water', 'water'], ['Poop', 'poop'], ['Goal', 'goal'], ['Weight', 'weight'], ['Workout', 'workout'], ['Coach', 'coach'], ['Money', 'money'], ['Trip', 'trip'], ['Calorie','calorie']]) {
  A['add' + a] = () => edit(type);
  A['edit' + a] = (b) => edit(type, byId(b.dataset.id));
}
A.addCalorie=b=>edit('calorie',{type:'calorie',name:'',meal:L.CALORIE_MEALS.includes(b?.dataset?.meal)?b.dataset.meal:'Other',date:ui.view==='calories'?(ui.days.calories||today()):today(),time:L.timeKey(now()),calories:''});
A.addPoop=()=>edit('poop',{date:ui.day||today(),time:L.timeKey(now()),notSolid:ui.logNotSolid});
A.addCoach=b=>edit('coach',{type:'coach',team:ui.view==='plan'||ui.coachTeam==='All'?'':ui.coachTeam,kind:'Practice',date:selectedEntryDate(b),time:'',drills:[]});
async function restore(replace) {
  const { data } = ui.sheet;
  if(data.purpose==='birthday-setup')replace=false;
  const base = replace ? data.records : L.mergeRecords(R, data.records);
  const settings = {...(replace ? {...DEFAULTS,...data.settings}:S),manualCalendarReady:true};
  const records=L.manualCalendarRecords(base,HOLIDAY_EVENTS,today(),replace&&!data.settings?.manualCalendarReady);
  try { await db.replaceAll(records, settings); } catch { return toast('Restore failed. Nothing changed.'); }
  R = records; S = settings; pageDrafts.clear(); submitted=''; ui.sheet = null; drawSheet(); render(true); toast(data.purpose==='birthday-setup'?'Birthdays added':'Backup restored');
}

const SUBMIT = {
  poop: (v) => logPoop(v.place),
  sleep: async (v,form) => {
    const date=form.dataset.d,score=Number(v.score),minutes=Number(v.minutes);
    if(v.score===''||v.minutes===''||!L.validSleepScore(score)||!L.validSleepMinutes(minutes)||!L.validSleepDate(date,today()))return toast('Enter a score from 0 to 100 and a valid sleep duration');
    await save({...dayRec(date),sleep:score,sleepMinutes:minutes});
    if(ui.sheet?.type==='sleep'){ui.sheet=null;drawSheet();}
    // Clear stale inline drafts when the quick sheet saves the same date.
    submitted='sleep';render();toast('Sleep saved');
  },
  weight: async v => {
    const lb=Number(v.lb);
    if(!v.lb||!Number.isFinite(lb)||lb<=0||lb>1500)return toast('Enter a valid weight in pounds');
    const old=of('weight').find(w=>w.date===today());
    await save({...old,type:'weight',date:today(),lb});render();toast(`Weigh-in saved · ${number(lb)} lb`);
  },
  weightGoals: async v=>{
    const start=v.startLb===''?null:Number(v.startLb),goal=v.goalLb===''?null:Number(v.goalLb);
    if([start,goal].some(n=>n!==null&&(!Number.isFinite(n)||n<=0||n>1500)))return toast('Enter valid weights in pounds');
    await setS({startLb:start,goalLb:goal,startDate:v.startDate||today()});
    ui.sheet=null;drawSheet();render();toast('Weight goals saved');
  },
  steps: async (v,form)=>{
    const date=form.dataset.d,count=Number(v.count);
    if(date>today()||v.count===''||!L.validStepCount(count))return toast('Enter a whole number of steps for this day');
    const old=stepsFor(date),goal=L.stepSummary(old,S.stepGoal).goal;
    await save({...old,id:'steps-'+date,type:'steps',date,count,goal});render();toast(`${number(count)} steps saved`);
  },
  calorieGoal: async v=>{
    const goal=Number(v.goal);
    if(!L.validCalorieGoal(goal))return toast('Enter a positive whole-number target');
    await setS({calorieGoal:goal});ui.sheet=null;drawSheet();render();toast('Daily target saved');
  },
  stepGoal: async (v,form)=>{
    const date=form.dataset.d,goal=Number(v.goal);
    if(!L.validStepGoal(goal))return toast('Enter a valid whole-number step goal');
    const old=stepsFor(date);
    if(v.apply==='default')await setS({stepGoal:goal});
    await save({...old,id:'steps-'+date,type:'steps',date,count:old?.count??null,goal});ui.sheet=null;drawSheet();render();toast('Step goal saved');
  },
  quick: (v) => { const p = L.parseQuick(v.text, now()); if (!p) return toast('Could not read that. Use the full form.'); ui.sheet.parsed = p; drawSheet(); $('#sheet input').value = v.text; },
  calendarMove: async v=>{const s=ui.sheet;if(s?.type!=='calendarMove')return;if(await moveWeekEntry(s.id,s.origin,v.date)){ui.sheet=null;drawSheet();render();}},
  record: async (v) => { const { type, rec } = ui.sheet, def = FORMS[type]; if(type==='coach'&&(!['U11 Premier','U13 Premier'].includes(v.team)||!['Practice','Game','Match'].includes(v.kind)))return toast('Choose one team and a session type'); const val = def.fix ? def.fix(v, rec) : v; let base = rec.id ? rec : { type:rec.type||type }; if(type==='calorie'&&(v.calories===''||!L.validCalorieRecord(val)||val.date>today()))return toast('Enter a food name, valid date, time and whole calorie amount'); if(type==='weight'){if(!Number.isFinite(val.lb)||val.lb<=0||val.lb>1500||val.date>today())return toast('Enter a valid past or current weigh-in');const other=of('weight').find(w=>w.date===val.date&&w.id!==rec.id);if(rec.id&&other)return toast('A weigh-in already exists for this date');if(other)base=other;} const saved=await save({ ...base, ...val }); if(ui.view==='plan'&&['event','task','work','coach'].includes(type))ui.days.plan=L.isChecklistTask(saved)?L.taskDate(saved,today()):saved.date; if(type==='poop'&&!rec.id)ui.logNotSolid=false; ui.sheet = null; if (type === 'trip') { ui.days.plan = val.start; } drawSheet(); render(); if (type === 'trip') go('travel'); toast('Saved'); },
  rename: async (v) => { const to = L.cleanPlace(v.to); if (!to) return; for (const e of of('poop').filter((x) => x.place.toLowerCase() === v.from.toLowerCase())) await save({ ...e, place: to }); await setS({ places: S.places.map((p) => (p === v.from ? to : p)) }); ui.sheet = null; drawSheet(); render(); toast('Renamed'); },
  settings: async (v) => {
    const opt = (x) => (x === '' ? null : +x);
    const stepGoal=L.validStepGoal(+v.stepGoal)?+v.stepGoal:L.DEFAULT_STEP_GOAL;
    await setS({ name: v.name.trim(), places: [v.p1, v.p2].map(L.cleanPlace).filter(Boolean), waterGoal: +v.waterGoal, cup: +v.cup, stepGoal, startLb: opt(v.startLb), startDate: v.startDate, goalLb: opt(v.goalLb), goalDate: v.goalDate, setup: true });
    if (S.startLb && !of('weight').length) await save({ type: 'weight', lb: S.startLb, date: S.startDate || today() });
    ui.sheet = null; drawSheet(); render(); toast('Saved');
  },
};

const fieldKey = (el) => `${el.form?.dataset.f}|${el.form?.dataset.d}|${el.name}`;
const fields = () => [...document.querySelectorAll('#view form input, #view form textarea')];
let submitted = '';
const pageDrafts=new Map();
function updateSleepSlider(el){
  const label=L.sleepDuration(Number(el.value));
  el.setAttribute('aria-valuetext',label);
  const output=el.form?.querySelector('.sleep-duration-value');
  if(output)output.textContent=label;
}
function render(discardDrafts=false) {
  const folds=[...document.querySelectorAll('details[data-trip-fold]')];
  if(folds.length)ui.openTrips=new Set(folds.filter(f=>f.open).map(f=>f.dataset.tripFold));
  const oldTabs=$('#section-tabs'), oldLeft=oldTabs?.scrollLeft||0;
  if(submitted)for(const key of pageDrafts.keys())if(key.startsWith(submitted+'|'))pageDrafts.delete(key);
  if(!discardDrafts)for(const el of fields()){
    const key=fieldKey(el);
    if(el.form.dataset.f===submitted){pageDrafts.delete(key);continue;}
    if(el.value!==el.defaultValue)pageDrafts.set(key,el.value);else pageDrafts.delete(key);
  }
  submitted='';
  const changing=ui.pageMotion;
  $('#view').innerHTML=shell();ui.pageMotion=null;
  syncAtmosphere();
  fields().forEach(el=>{const k=fieldKey(el);if(pageDrafts.has(k))el.value=pageDrafts.get(k);if(el.hasAttribute?.('data-sleep-slider'))updateSleepSlider(el);});
  const tabs=$('#section-tabs');
  if(tabs){
    tabs.scrollLeft=oldLeft;
    const active=tabs.querySelector?.('[aria-current="page"]');
    if(active&&(changing||active.offsetLeft<tabs.scrollLeft||active.offsetLeft+active.offsetWidth>tabs.scrollLeft+tabs.clientWidth)){
      tabs.scrollLeft=active.offsetLeft-(tabs.clientWidth-active.offsetWidth)/2;
    }
  }
  syncPageFooter();
}
function syncPageFooter(){
  const footer=$('#section-footer'),i=pageIds.indexOf(ui.view);
  if(footer)footer.hidden=i<0;
  const label=$('#section-caption');
  if(label)label.textContent=i<0?'':PAGE_TABS[i][2];
  const prev=$('#prev-section'),next=$('#next-section');
  if(prev)prev.disabled=i<=0;
  if(next)next.disabled=i<0||i>=pageIds.length-1;
}
// Like Logs, use a horizontal gesture on the active page, never on form inputs,
// the horizontal tab strip, or the Wrapped story. Vertical scrolling stays native.
let sectionSwipe=null,suppressSectionClickUntil=0;
document.addEventListener('pointerdown',e=>{
  if(ui.sheet||ui.view==='wrapped'||!e.isPrimary||e.button!==0||!e.target.closest('#section-content')||e.target.closest('input,select,textarea,[contenteditable],[data-drag-id]')){sectionSwipe=null;return;}
  sectionSwipe={id:e.pointerId,x:e.clientX,y:e.clientY};
},{passive:true});
document.addEventListener('pointerup',e=>{
  if(!sectionSwipe||sectionSwipe.id!==e.pointerId)return;
  const dx=e.clientX-sectionSwipe.x,dy=e.clientY-sectionSwipe.y;sectionSwipe=null;
  const dir=L.sectionSwipeDirection(dx,dy);
  if(dir&&L.adjacentSection(pageIds,ui.view,dir)){suppressSectionClickUntil=Date.now()+350;shiftSection(dir);}
},{passive:true});
document.addEventListener('pointercancel',()=>sectionSwipe=null,{passive:true});
// Touch-friendly calendar drag. Only the grip owns the pointer, leaving the
// list itself scrollable and normal taps available to edit. Tap/keyboard uses
// the same move action through a date-picker fallback.
let weekDrag=null;
function weekDragHover(state){
  const cell=document.elementFromPoint(state.x,state.y)?.closest('[data-week-day]')||null;
  if(cell!==state.cell){state.cell?.classList.remove('drop-target');state.cell=cell;cell?.classList.add('drop-target');}
  if(state.ghost){state.ghost.style.left=state.x+'px';state.ghost.style.top=state.y+'px';}
}
function weekDragTick(){
  const state=weekDrag;if(!state?.active)return;
  const edge=76, height=window.innerHeight;
  const dy=state.y<edge?-Math.ceil((edge-state.y)/7):state.y>height-edge?Math.ceil((state.y-(height-edge))/7):0;
  if(dy)window.scrollBy(0,dy);
  weekDragHover(state);
  state.raf=requestAnimationFrame(weekDragTick);
}
function stopWeekDrag(cancel=false){
  const state=weekDrag;if(!state)return;
  weekDrag=null;
  if(state.raf)cancelAnimationFrame(state.raf);
  state.ghost?.remove();state.cell?.classList.remove('drop-target');state.handle.closest('.week-entry')?.classList.remove('dragging');
  if(state.handle.hasPointerCapture?.(state.pointer))state.handle.releasePointerCapture(state.pointer);
  if(state.active){
    suppressSectionClickUntil=Date.now()+500;
    const target=state.cell?.dataset.weekDay;
    if(!cancel&&target&&target!==state.origin)void A.calendarMove({dataset:{id:state.id,origin:state.origin,d:target}});
  }
}
document.addEventListener('pointerdown',e=>{
  const handle=e.target.closest('[data-drag-id]');
  if(!handle||ui.view!=='plan'||ui.sheet||!e.isPrimary||e.button!==0)return;
  weekDrag={handle,pointer:e.pointerId,id:handle.dataset.dragId,origin:handle.dataset.origin,startX:e.clientX,startY:e.clientY,x:e.clientX,y:e.clientY,active:false};
  handle.setPointerCapture?.(e.pointerId);
},{passive:true});
document.addEventListener('pointermove',e=>{
  const state=weekDrag;if(!state||state.pointer!==e.pointerId)return;
  state.x=e.clientX;state.y=e.clientY;
  if(!state.active&&Math.hypot(state.x-state.startX,state.y-state.startY)<7)return;
  if(!state.active){
    state.active=true;sectionSwipe=null;
    state.handle.closest('.week-entry')?.classList.add('dragging');
    state.ghost=document.createElement('div');state.ghost.className='week-drag-ghost';state.ghost.textContent=state.handle.dataset.title;
    document.body.append(state.ghost);state.raf=requestAnimationFrame(weekDragTick);
  }
  e.preventDefault();weekDragHover(state);
},{passive:false});
document.addEventListener('pointerup',e=>{if(weekDrag?.pointer===e.pointerId){if(weekDrag.active){weekDrag.x=e.clientX;weekDrag.y=e.clientY;weekDragHover(weekDrag);}stopWeekDrag();}},{passive:true});
document.addEventListener('pointercancel',e=>{if(weekDrag?.pointer===e.pointerId)stopWeekDrag(true);},{passive:true});
document.addEventListener('lostpointercapture',e=>{if(weekDrag?.pointer===e.pointerId)stopWeekDrag(true);},{passive:true});
let storyTouch = null;
document.addEventListener('touchstart', e=>{if(e.target.closest('#recap-stage')&&e.touches.length===1) storyTouch=[e.touches[0].clientX,e.touches[0].clientY];}, {passive:true});
document.addEventListener('touchend',e=>{if(!storyTouch)return;const t=e.changedTouches[0],dx=t.clientX-storyTouch[0],dy=t.clientY-storyTouch[1];storyTouch=null;if(ui.view==='wrapped'&&Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.5)A.wrapStep({dataset:{v:dx<0?'1':'-1'}});},{passive:true});
document.addEventListener('touchcancel',()=>{storyTouch=null;},{passive:true});
document.addEventListener('click', (e) => { if(Date.now()<suppressSectionClickUntil&&e.target.closest('#section-content')){e.preventDefault();return;} const b = e.target.closest('[data-a]'); if (b && !b.disabled) { ui.day = ui.days[b.closest('[data-sec]')?.dataset.sec] || null; A[b.dataset.a]?.(b); } });
document.addEventListener('submit', (e) => { e.preventDefault(); submitted = e.target.dataset.f; SUBMIT[e.target.dataset.f]?.(Object.fromEntries(new FormData(e.target)), e.target); });
document.addEventListener('input', (e) => { if(e.target.hasAttribute?.('data-sleep-slider'))updateSleepSlider(e.target); if (e.target.id === 'place') { ui.q = e.target.value; $('#chips').innerHTML = chips(); } });
document.addEventListener('change', async (e) => {
  if(ui.sheet?.type==='coach'&&e.target.name==='kind'){
    for(const label of document.querySelectorAll('#sheet [data-coach-kind]'))label.hidden=label.dataset.coachKind!==e.target.value;
  }
  const c = e.target.dataset.c;
  if (c === 'month') { ui.month = +e.target.value; ui.year ??= now().getFullYear(); render(); }
  if (c === 'year') { ui.year = +e.target.value; ui.month ??= now().getMonth(); render(); }
  if(c==='sleepDate'&&L.validSleepDate(e.target.value,today())){ui.days.sleep=e.target.value;render();}
  if (c === 'money') { ui.money = e.target.value; render(); }
  if (c === 'import') {
    try { ui.sheet = { type: 'import', data: L.checkBackup(JSON.parse(await e.target.files[0].text())) }; drawSheet(); }
    catch (err) { toast(err instanceof SyntaxError ? 'That file could not be read.' : err.message); }
    e.target.value = '';
  }
});
// Refresh after midnight or when reopened, unless the person is typing.
let shownDay = '';
const refresh = () => { syncAtmosphere(); if (!ui.sheet && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) { shownDay = today(); render(); } };
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
setInterval(() => { if (shownDay !== today()) refresh(); else syncAtmosphere(); }, 15000);

const menuBtn = document.querySelector('nav [data-a="sections"]');
if(menuBtn) menuBtn.innerHTML=icon('sections');
syncAtmosphere();
try {
  const data = await db.open();
  R = data.records; S = { ...DEFAULTS, ...data.settings };
  if (!S.manualCalendarReady || R.some(L.isImportedCalendar)) {
    const next=L.manualCalendarRecords(R,HOLIDAY_EVENTS,today(),!S.manualCalendarReady);
    const settings={...S,manualCalendarReady:true};
    await db.replaceAll(next,settings);
    R=next; S=settings;
  }
  shownDay = today();
  render();
  if (!S.setup) { ui.sheet = { type: 'setup' }; drawSheet(); }
  navigator.storage?.persist?.();
} catch {
  $('#view').innerHTML = '<p class="empty">Horizon could not open its storage. Close Private Browsing and reopen.</p>';
}
if ('serviceWorker' in navigator) {
  const sw=navigator.serviceWorker;
  let hadController=!!sw.controller;
  sw.addEventListener('controllerchange',()=>{
    if(hadController)showUpdateReady();
    hadController=!!sw.controller;
  });
  sw.register('./sw.js',{updateViaCache:'none'}).then(reg=>{
    swRegistration=reg;
    checkForUpdates();
    let last=Date.now();
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden&&Date.now()-last>60000){last=Date.now();checkForUpdates();}
    });
    addEventListener('online',()=>{if(!updateReady)checkForUpdates();});
  }).catch(()=>{updateStatus='Offline setup could not finish. Reopen Horizon online.';updateLabel();});
}
