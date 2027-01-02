// Local, on-demand summaries; no annual stats or progress are persisted.
import * as L from './logic.js';
import { START, workoutFor } from './plan.js';

const sum = (rows, get) => rows.reduce((n, r) => n + get(r), 0);
const distinct = rows => new Set(rows.map(r => r.date)).size;
const avg = (n, count) => count ? n / count : null;
const clamp = n => Math.max(0, Math.min(1, n));
const validAmount = n => typeof n === 'number' && Number.isFinite(n);
const validDate = k => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && !Number.isNaN(L.fromKey(k).getTime()) && L.dateKey(L.fromKey(k)) === k;
const userTask = L.isChecklistTask;
const dayRecord = (rows, type, date) => rows.find(r => r.type === type && r.id === type+'-'+date) || rows.find(r => r.type === type && r.date === date);
const gymChecks = (rows,date) => {
  const items = workoutFor(date).items;
  const done = dayRecord(rows,'gym',date)?.done;
  return {total:items.length,done:items.filter(i=>Array.isArray(done)&&done.includes(i.name)).length};
};
export function dailyProgress(records, settings, date) {
  const rows = records.filter(r=>r.date === date);
  const waterGoal = validAmount(settings.waterGoal)&&settings.waterGoal>0?settings.waterGoal:80;
  const water = sum(rows.filter(r=>r.type==='water'&&validAmount(r.oz)&&r.oz>0),r=>r.oz);
  const parts = [{key:'water',label:'Water',current:water,total:waterGoal,fraction:clamp(water/waterGoal)}];
  if(date>=START) {
    const steps = L.stepSummary(dayRecord(rows,'steps',date),settings.stepGoal);
    parts.push({key:'steps',label:'Steps',current:steps.count??0,total:steps.goal,fraction:steps.progress});
    const gym = gymChecks(rows,date);
    if(gym.total)parts.push({key:'gym',label:'Gym',current:gym.done,total:gym.total,fraction:gym.done/gym.total});
    // The entire planned workout is one unit; steps and the Monday
    // weigh-in are independent units. No workout unit on rest days.
    if(L.fromKey(date).getDay()===1) {
      const logged=rows.some(r=>r.type==='weight'&&validAmount(r.lb)&&r.lb>0);
      parts.push({key:'weight',label:'Weigh-in',current:Number(logged),total:1,fraction:Number(logged)});
    }
  }
  // Priorities affect the day from the moment they are scheduled, including
  // before the gym plan starts. Ordinary tasks never affect day progress.
  const tasks = records.filter(r=>userTask(r)&&r.priority===true&&L.taskDate(r,date)===date);
  for(const task of tasks) {
    const done=Number(task.done===true);
    parts.push({key:'task',id:task.id,label:task.title||'Task',current:done,total:1,fraction:done});
  }
  // Food logging is a neutral check. A target comparison is information,
  // not a point for consuming less, and no intake can reduce completion.
  if(date>=START&&L.validCalorieGoal(settings.calorieGoal)) {
    const food=rows.filter(r=>r.type==='calorie'&&L.validCalorieRecord(r));
    const total=sum(food,r=>r.calories),goal=settings.calorieGoal;
    parts.push({key:'calories',label:'Calories',current:total,total:goal,fraction:food.length?1:0,
      status:!food.length?'Not logged':total===goal?'At target':total<goal?'Below target':'Above target'});
  }
  // Each displayed segment has equal weight; optional logging is
  // never scored by the amount eaten or the number on the scale.
  const units=parts.length, completed=sum(parts,p=>p.fraction);
  const fraction=completed/units;
  return {parts,units,completed,finished:parts.filter(p=>p.fraction>=1).length,fraction,percent:fraction>=1?100:Math.min(99,Math.round(fraction*100))};
}

export const revealDay = now => now.getMonth()===11 && now.getDate()===31 && now.getFullYear()>=L.FIRST_WRAPPED_YEAR;
const goalDate = r => validDate(r.date)?r.date:(Number.isFinite(r.created)&&r.created>0?L.dateKey(new Date(r.created)):null);
function eventInYear(r,year,start,end) {
  if(r.type!=='item'||r.kind!=='event'||L.isImportedCalendar(r)||!validDate(r.date))return false;
  if(r.repeatYearly) {
    const date=year+'-'+r.date.slice(5);
    return validDate(date)&&date>=start&&date<=end&&date>=r.date;
  }
  return r.date<=end&&(validDate(r.end)?r.end:r.date)>=start;
}
const daysBetween = (a,b) => Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/864e5);
const byDate = (a,b) => a.date.localeCompare(b.date)||(a.updated||0)-(b.updated||0);
const activityRecord = r => {
  if(r.type==='day')return L.validSleepScore(r.sleep)||L.validSleepMinutes(r.sleepMinutes);
  if(r.type==='gym')return Array.isArray(r.done)&&r.done.length>0;
  if(r.type==='steps')return L.validStepCount(r.count);
  return ['water','poop','weight','workout','calorie','money'].includes(r.type);
};
const meaningfulDate = r => {
  if(r.type==='trip')return r.start;
  if(r.type==='goal')return goalDate(r);
  if(r.type==='item')return r.category==='holiday'||L.isImportedCalendar(r)?null:r.date;
  if(r.type==='coach')return r.date;
  return activityRecord(r)?r.date:null;
};
export function archivedYears(records,now) {
  const years=new Set();
  for(const r of records) {
    const date=meaningfulDate(r);
    if(validDate(date))years.add(+date.slice(0,4));
    // Trips that span a new year must be discoverable in both recaps.
    if(r.type==='trip'&&validDate(r.start)&&validDate(r.end)) {
      const first=+r.start.slice(0,4),last=Math.min(+r.end.slice(0,4),now.getFullYear());
      for(let y=Math.max(L.FIRST_WRAPPED_YEAR,first);y<=last;y++)years.add(y);
    }
  }
  if(revealDay(now))years.add(now.getFullYear());
  return [...years].filter(y=>L.yearUnlocked(y,now)).sort((a,b)=>b-a);
}
export function annualRecap(records,year,now) {
  if(!L.yearUnlocked(year,now))return null;
  const start=year+'-01-01',end=year+'-12-31';
  const rows=records.filter(r=>validDate(r.date)&&r.date>=start&&r.date<=end);
  const of=type=>rows.filter(r=>r.type===type);
  const water=of('water').filter(r=>validAmount(r.oz)&&r.oz>0);
  const waterTotal=sum(water,r=>r.oz), waterDays=distinct(water);
  const tasks=rows.filter(userTask);
  const events=records.filter(r=>eventInYear(r,year,start,end));
  const work=events.filter(r=>r.category==='work');
  const timeMins=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t)?Number(t.slice(0,2))*60+Number(t.slice(3)):null;
  const workMinutes=sum(work,r=>{const a=timeMins(r.time),b=timeMins(r.endTime);return a===null||b===null?0:(b-a+1440)%1440;});
  const goalRows=records.filter(r=>r.type==='goal'&&goalDate(r)>=start&&goalDate(r)<=end);
  const milestones=goalRows.flatMap(r=>Array.isArray(r.milestones)?r.milestones:[]);
  const steps=of('steps').filter(r=>L.validStepCount(r.count));
  const stepTotal=sum(steps,r=>r.count),stepDays=distinct(steps);
  const gymDays=[...new Set(of('gym').map(r=>r.date))].map(date=>({date,...gymChecks(rows,date)})).filter(r=>r.done>0);
  const manualGym=of('workout');
  const weights=of('weight').filter(r=>validAmount(r.lb)&&r.lb>0).sort(byDate);
  const sleeps=of('day').filter(r=>L.validSleepScore(r.sleep)||L.validSleepMinutes(r.sleepMinutes));
  const scores=sleeps.filter(r=>L.validSleepScore(r.sleep)),minutes=sleeps.filter(r=>L.validSleepMinutes(r.sleepMinutes));
  const food=of('calorie').filter(L.validCalorieRecord),foodDays=distinct(food),kcal=sum(food,r=>r.calories);
  const coaching=of('coach');
  const game=r=>r.kind==='Game'||r.kind==='Match', practice=r=>r.kind==='Practice';
  const teams=['U11 Premier','U13 Premier'].map(team=>({team,practices:coaching.filter(r=>r.team===team&&practice(r)).length,games:coaching.filter(r=>r.team===team&&game(r)).length}));
  const tripRows=records.filter(r=>r.type==='trip'&&validDate(r.start)&&r.start<=end&&(validDate(r.end)?r.end:r.start)>=start);
  const tripDates=new Set();
  for(const trip of tripRows) {
    const a=trip.start<start?start:trip.start;
    const last=validDate(trip.end)?trip.end:trip.start;
    const b=last>end?end:last;
    for(let i=0;i<=daysBetween(a,b);i++)tripDates.add(L.addDays(a,i));
  }
  const money=of('money').filter(r=>validAmount(r.amount)&&['income','expense'].includes(r.kind));
  const income=sum(money.filter(r=>r.kind==='income'),r=>r.amount),expense=sum(money.filter(r=>r.kind==='expense'),r=>r.amount);
  const expenseCategories=new Map();
  for(const r of money.filter(r=>r.kind==='expense')) {
    const category=String(r.category||'Other');
    expenseCategories.set(category,(expenseCategories.get(category)||0)+r.amount);
  }
  const log=L.wrapped(of('poop'),year,now);
  return {
    year,activeDays:distinct(rows.filter(activityRecord)),days:daysBetween(start,end)+1,
    water:{total:waterTotal,days:waterDays,entries:water.length,average:avg(waterTotal,waterDays),gallons:waterTotal/128},
    plan:{events:events.filter(r=>!['holiday','birthday','work'].includes(r.category)).length,work:work.length,workMinutes,holidays:events.filter(r=>r.category==='holiday').length,birthdays:events.filter(r=>r.category==='birthday').length,tasks:tasks.length,done:tasks.filter(r=>r.done===true).length,goals:goalRows.length,milestones:milestones.length,milestonesDone:milestones.filter(r=>r.done===true).length},
    steps:{total:stepTotal,days:stepDays,average:avg(stepTotal,stepDays),goalDays:steps.filter(r=>L.validStepGoal(r.goal)&&r.count>=r.goal).length,goalRecords:steps.filter(r=>L.validStepGoal(r.goal)).length},
    gym:{days:new Set([...gymDays.map(r=>r.date),...manualGym.map(r=>r.date)]).size,full: gymDays.filter(r=>r.total===r.done).length,checks:sum(gymDays,r=>r.done),extra:manualGym.length},
    weight:{count:weights.length,first:weights[0]?.lb??null,last:weights.at(-1)?.lb??null,change:weights.length>1?Math.round((weights.at(-1).lb-weights[0].lb)*10)/10:null},
    sleep:{nights:distinct(sleeps),scores:scores.length,timed:minutes.length,scoreAverage:avg(sum(scores,r=>r.sleep),scores.length),minutesAverage:avg(sum(minutes,r=>r.sleepMinutes),minutes.length)},
    calories:{entries:food.length,days:foodDays,total:kcal,average:avg(kcal,foodDays)},
    coaching:{total:coaching.length,practices:coaching.filter(practice).length,games:coaching.filter(game).length,teams,legacy:coaching.filter(r=>!!r.sourceEventId).length},
    travel:{trips:tripRows.length,days:tripDates.size,places:[...new Set(tripRows.map(r=>r.name).filter(Boolean))]},
    money:{entries:money.length,income,expense,net:income-expense,categories:[...expenseCategories].sort((a,b)=>b[1]-a[1])},
    log:{total:log.total,days:log.activeDays,places:log.unique},
  };
}
