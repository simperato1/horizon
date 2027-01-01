// The built-in Planet Fitness plan. Edit exercises here. m = muscle groups lit on the body diagram.
import { addDays } from './logic.js';
export const PHASES = [
  { name: 'Base', sets: '2 × 10–12', cardio: 20, bike: ['Easy bike', '15 min'] },
  { name: 'Build', sets: '3 × 8–12', cardio: 30, bike: ['Bike: 30s hard, 90s easy', '6 rounds'] },
  { name: 'Lean', sets: '3–4 × 8–12', cardio: 35, bike: ['Bike: 30s hard, 90s easy', '8 rounds'] },
];
export const phaseFor = (date) => (date.slice(5) < '03-01' ? 0 : date.slice(5) < '05-17' ? 1 : 2);
export const MUSCLES = ['chest', 'back', 'shoulders', 'arms', 'core', 'legs'];
const DAYS = {
  1: ['Full body A', [['Leg press', ['legs']], ['Chest press machine', ['chest', 'arms']], ['Seated row machine', ['back', 'arms']], ['Dumbbell Romanian deadlift', ['legs', 'back']], ['Cable crunch', ['core']]]],
  2: ['Cardio', null],
  3: ['Full body B', [['Smith machine squat', ['legs']], ['Lat pulldown', ['back', 'arms']], ['Dumbbell shoulder press', ['shoulders', 'arms']], ['Seated leg curl', ['legs']], ['Cable Pallof press', ['core']]]],
  5: ['Full body C', [['Dumbbell goblet squat', ['legs', 'core']], ['Smith incline press', ['chest', 'shoulders']], ['Cable row', ['back']], ['Dumbbell walking lunge', ['legs']], ['Back extension', ['back']]]],
  6: ['Cardio', null],
};
export const START = '2027-01-04';
export function workoutFor(date) {
  if (date < START) return { title: 'Starts Monday, January 4', phase: PHASES[0].name, items: [] };
  const wd = new Date(date + 'T12:00:00').getDay();
  const p = PHASES[phaseFor(date)];
  if (!DAYS[wd]) return { title: 'Rest day', phase: p.name, items: [] };
  const [title, lifts] = DAYS[wd];
  let items;
  if (lifts) items = [['Warm-up: bike or walk', '5 min', ['legs']], ...lifts.map(([n, m]) => [n, p.sets, m]), ['Incline walk', '10 min', ['legs']]];
  else if (wd === 2) items = [['Incline treadmill walk', p.cardio + ' min', ['legs']], ['Stretch', '5 min']];
  else items = [['Elliptical', p.cardio + ' min', ['legs']], [p.bike[0], p.bike[1], ['legs']]];
  return { title, phase: p.name, items: items.map(([name, sets, muscles = []]) => ({ name, sets, muscles })) };
}

// The selected workout day (or the seven days ending on it) determines the map.
// An unchecked exercise disappears unless another checked exercise trains that area.
export function trainedMuscles(records,date,days=1) {
  const from=addDays(date,1-days), lit=new Set();
  for(const r of records){
    if(!r.date||r.date<from||r.date>date)continue;
    if(r.type==='gym') for(const lift of workoutFor(r.date).items){
      if((r.done||[]).includes(lift.name))lift.muscles.forEach(m=>lit.add(m));
    }
    if(r.type==='workout'&&MUSCLES.includes(r.muscle))lit.add(r.muscle);
  }
  return new Set(MUSCLES.filter(m=>lit.has(m)));
}
