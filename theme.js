// Local-clock atmosphere. No location, network, or extra permissions.
// An intentionally stylized 6am–6pm solar arc, not astronomical sunrise data.
const STOPS = [
  // hour, app background, top surface, panel, accent, water accent,
  // sky top/middle/horizon, ridge, ridge shadow, snow, hills, trees, shore, lake top/mid/deep, cloud
  [0,   '#10182e','#182646','#26334f','#c0d9ff','#91c9f4','#08132b','#1d3158','#37436c','#293755','#212c47','#7186aa','#172540','#142137','#111d32','#536f9d','#354b79','#172845','#8295bc'],
  [4.5, '#1b203b','#303052','#352f50','#d9c9ff','#99cceb','#142047','#463d72','#ad7893','#554b78','#3e395e','#d2a9c6','#2a2d52','#252747','#1b253e','#ba8caa','#6c6d99','#293d65','#bf9cb6'],
  [6.5, '#392c43','#684c63','#4b3e52','#ffcfaa','#b4dcdf','#674d86','#d98da5','#ffd6a2','#7d658c','#584f76','#ffe3ca','#41455f','#334256','#293849','#ffd2a1','#a6a3aa','#3d6475','#ffe6c5'],
  [9,   '#1d384a','#335a69','#294b59','#ffdfad','#a5e5e8','#6398c1','#91c6d4','#e7e6b5','#719bac','#4d788f','#eff8f0','#416e76','#2e555d','#233f4b','#d9ebbc','#8cc6cf','#326e8b','#eaf3e7'],
  [13,  '#173b50','#2e6072','#234b5b','#d8edc3','#91e7ee','#3989bc','#77c6df','#e5f3e5','#5d91a6','#3e6e88','#ebf5f7','#3a6974','#2b515a','#1f3d4d','#d6f0df','#6bb5cc','#266980','#e4f2fa'],
  [16.5,'#38374c','#54516a','#46455a','#ffdfad','#a7dfe4','#557caa','#c7a1b7','#ffdda2','#8b839d','#5b678a','#ffe5cc','#4c596a','#344959','#293b4c','#f5d7ac','#a3a4b5','#3a657c','#ffe6cb'],
  [18.5,'#3b263c','#66405a','#4d354e','#ffccac','#e7bde8','#38376a','#ac5f91','#ffc08f','#785187','#543c72','#f7c9cd','#442c60','#30224d','#241d3b','#ed9c91','#937cae','#3d366e','#efb5bd'],
  [21,  '#151b34','#273351','#2b3150','#cdd5ff','#a0d5f5','#101c3a','#303c6a','#58496e','#41456e','#333960','#b0a9ce','#232e4e','#1c2847','#19213a','#7c83a6','#4a5d91','#233755','#9c9cbf'],
  [24,  '#10182e','#182646','#26334f','#c0d9ff','#91c9f4','#08132b','#1d3158','#37436c','#293755','#212c47','#7186aa','#172540','#142137','#111d32','#536f9d','#354b79','#172845','#8295bc'],
];
const NAMES=['--bg','--surface-top','--card','--sun','--aqua','--sky-top','--sky-mid','--sky-horizon','--ridge','--ridge-shadow','--snow','--hill','--trees','--shore','--lake-top','--lake-mid','--lake-deep','--cloud'];
const clamp=(x,min=0,max=1)=>Math.min(max,Math.max(min,x));
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const mix=(a,b,t)=>'#'+rgb(a).map((x,i)=>Math.round(x+(rgb(b)[i]-x)*t).toString(16).padStart(2,'0')).join('');
export function localHour(date) {return date.getHours()+date.getMinutes()/60+date.getSeconds()/3600;}
export function celestial(hour,startHour) {
  const angle=(((hour-startHour+24)%24)/12)*Math.PI;
  const altitude=Math.sin(angle);
  return {
    x:195-150*Math.cos(angle), y:202-105*Math.max(0,altitude),
    opacity:clamp((altitude+.06)/.15), altitude
  };
}
export function atmosphere(date) {
  const hour=localHour(date);
  const i=Math.max(0,STOPS.findIndex((p,j)=>j<STOPS.length-1&&hour>=p[0]&&hour<STOPS[j+1][0]));
  const a=STOPS[i],b=STOPS[i+1], t=clamp((hour-a[0])/(b[0]-a[0]));
  const palette=Object.fromEntries(NAMES.map((name,j)=>[name,mix(a[j+1],b[j+1],t)]));
  const sun=celestial(hour,6), moon=celestial(hour,18);
  // Twilight is gently visible during the actual art transition, not a binary switch.
  const daylight=clamp((sun.altitude+.16)/.36);
  const stars=1-daylight;
  palette['--surface-low']=mix(palette['--bg'],palette['--card'],.38);
  palette['--dock']=mix(palette['--bg'],'#050b19',.22);
  palette['--ink']='#17243a';
  palette['--soft']=mix('#b9c6dc','#e0eff1',daylight);
  palette['--line']='#ffffff2c';
  palette['--celestial-glow']=mix('#c7dfff','#ffe1a5',daylight);
  palette['--window']=mix('#ffcf7d','#d9cdb5',daylight);
  palette['--reflection']=mix('#cee4ff','#fff0c7',daylight);
  const phase=hour<5||hour>=21?'night':hour<8?'dawn':hour<17?'daylight':hour<20?'sunset':'blue hour';
  return {hour,phase,palette,sun,moon,daylight,stars};
}
export function atmosphereVariables(date) {
  const t=atmosphere(date);
  return { ...t.palette,
    '--sun-x':t.sun.x.toFixed(2)+'px','--sun-y':t.sun.y.toFixed(2)+'px','--sun-opacity':t.sun.opacity.toFixed(3),
    '--moon-x':t.moon.x.toFixed(2)+'px','--moon-y':t.moon.y.toFixed(2)+'px','--moon-opacity':t.moon.opacity.toFixed(3),
    '--reflection-x':(t.daylight*t.sun.x+(1-t.daylight)*t.moon.x).toFixed(2)+'px',
    '--stars-opacity':t.stars.toFixed(3),'--daylight':t.daylight.toFixed(3),
    '--night-lights':(1-t.daylight*.82).toFixed(3)
  };
}
