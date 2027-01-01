// Original scenery, drawn as SVG so it works offline and stays sharp.
const pine = (x, y) => `<use href="#pine" x="${x}" y="${y}"/>`;
export const lakeHeight = n => Math.round(312 - Math.min(Math.max(n,0),1)*62);
export const canoeResting = at => at.getHours()>=20||at.getHours()<6;
export function canoeMotion({progress,previous=progress,ounces,previousOunces=ounces,sameDay=true}){
  const splash=sameDay&&ounces>previousOunces;
  return {splash,celebrate:splash&&previous<1&&progress>=1};
}
export function lakeScene(progress, previous=progress, {splash=false,celebrate=false,night=false,phase=0}={}) {
  const y = lakeHeight(progress), from=lakeHeight(previous);
  const delay = n => -(Math.max(0,phase)%n).toFixed(3)+'s';
  return `<svg class="scene${night?' canoe-night':''}${splash?' canoe-splashing':''}${celebrate?' canoe-celebrating':''}" viewBox="0 0 390 340" preserveAspectRatio="xMidYMax slice" role="button" tabindex="0" aria-label="Animate Snoopy and Woodstock on the lake" data-a="helloCanoe">
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--sky-top,#121c48)"/><stop offset=".45" stop-color="var(--sky-mid,#4a3f82)"/><stop offset=".72" stop-color="var(--sky-horizon,#b8648c)"/><stop offset="1" stop-color="var(--sky-horizon,#ffc08a)"/></linearGradient>
<linearGradient id="lake" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--lake-top,#e99a93)"/><stop offset=".2" stop-color="var(--lake-mid,#6f79b8)"/><stop offset="1" stop-color="var(--lake-deep,#17305c)"/></linearGradient>
<radialGradient id="halo"><stop offset="0" stop-color="var(--celestial-glow,#ffe3b0)" stop-opacity=".9"/><stop offset="1" stop-color="var(--celestial-glow,#ffe3b0)" stop-opacity="0"/></radialGradient>
<path id="pine" d="M0-34 8-20H4L12-8H6L15 6H2V11H-2V6H-15L-6-8H-12L-4-20H-8Z"/></defs>
<rect width="390" height="340" fill="url(#sky)"/>
<g class="sky-stars" fill="#f4edff"><circle cx="34" cy="120" r="1.5"/><circle cx="84" cy="34" r="1"/><circle cx="160" cy="112" r="1"/><circle cx="210" cy="26" r="1.5"/><circle cx="246" cy="96" r="1"/><circle cx="356" cy="86" r="1.5"/><circle cx="130" cy="140" r="1"/></g>
<path d="M0 115Q125 44 390 98 M0 121Q150 58 390 105" stroke="#b9c8f2" opacity=".11" fill="none" stroke-width="1"/><g class="sun-orbit"><circle r="63" fill="url(#halo)"/><circle r="22" fill="#fff1b6"/><circle r="20" fill="#ffde8f" opacity=".43"/></g>
<g class="moon-orbit"><circle r="48" fill="url(#halo)" opacity=".48"/><path d="M8-20A22 22 0 1 0 15 17 18 18 0 0 1 8-20Z" fill="#e1ebff"/><path d="M8-20A22 22 0 1 0 15 17" fill="none" stroke="#f0f6ff" stroke-width="1" opacity=".6"/></g>
<g fill="var(--cloud,#d98aa6)" opacity=".75"><path d="M22 160q18-16 36-4 16-14 34 0 20-2 24 10H16z"/><path d="M262 134q14-12 28-3 14-10 30 4 14 0 18 8h-84z"/></g>
<path d="M0 232 62 168l36 30 74-78 74 88 66-44 78 60v36H0Z" fill="var(--ridge,#62508c)"/>
<path d="m172 120 26 31-14-4-8 13-10-12-20-1ZM62 168l18 15-12-1-8 8-6-12ZM312 164l20 15-14-2-8 9-12-12Z" fill="var(--snow,#f6d5dc)"/>
<path d="m172 120 74 88-41 22-21-83Z" fill="var(--ridge-shadow,#4b3f78)"/>
<path d="M0 240q70-44 140-4t150-8 100-6v40H0Z" fill="var(--hill,#2c3064)"/>
<g fill="var(--trees,#1c2450)">${pine(18, 236)}${pine(38, 244)}${pine(58, 238)}${pine(310, 236)}${pine(372, 232)}${pine(352, 242)}</g>
<rect y="250" width="390" height="90" fill="var(--lake-deep,#232a58)"/>
<g class="tide" style="--lake-from:${from}px;--lake-to:${y}px;transform:translateY(${y}px)"><rect width="390" height="100" fill="url(#lake)"/><path class="moving-reflection" d="M-37 10H37M-23 20H23M-12 30H13M-33 42H33" stroke="var(--reflection,#ffe3b0)" stroke-linecap="round" stroke-width="2.5" opacity=".8"/><path d="M30 20h34m76-10h24m16 20h40m60 28h23m-205-5h31" stroke="var(--reflection,#cfe3ff)" stroke-linecap="round" stroke-width="1.5" opacity=".5"/></g>
<path d="M0 262q56-12 112 16-42 14-112 18Z" fill="var(--shore,#131b40)"/>
<path d="m28 250 24-18 24 18Z" fill="#b95d5f"/><path d="M34 248h36v22H34z" fill="#4a2f55"/><path d="M42 253h9v9h-9z" fill="var(--window,#ffd57a)" class="cabin-window"/><path d="M56 253h8v17h-8z" fill="#241a3d"/><path d="M62 232h6v12h-6z" fill="#4a2f55"/>
<path d="M65 228q-8-8 0-16t0-16" fill="none" stroke="#f3c8cf" stroke-width="3" stroke-linecap="round" opacity=".6"/>
<g fill="var(--shore,#10173a)">${pine(10, 266)}${pine(92, 265)}</g>
<path d="M98 277h54m-46 0v12m22-12v12m20-12v12" stroke="var(--shore,#10173a)" stroke-width="4"/>
<!-- Separate the paddle and bird from the existing artwork with runtime masks.
     The water and boat share precisely the same height and rise animation. -->
<g class="canoe-level tide" style="--lake-from:${from}px;--lake-to:${y}px;transform:translateY(${y}px)">
 <g class="canoe-route" style="--route-delay:${delay(44)};--row-delay:${delay(2.8)};--bob-delay:${delay(4.4)};--sleep-delay:${delay(5)};--nod-delay:${delay(8)};--bird-delay:${delay(22)};--breath-delay:${delay(5.6)};transform:translate(235px,0px)">
  <g class="canoe-facing">
   <g class="canoe-wake" fill="none" stroke="var(--reflection,#d0ecfc)" stroke-linecap="round">
    <path d="M-65 8q18-4 43 0M-76 15q21-2 44 1M-45 21q13-3 26 0" stroke-width="1.2"/>
    <ellipse cx="0" cy="7" rx="55" ry="6" stroke-width="1.1" opacity=".5"/>
   </g>
   <g class="canoe-reaction">
    <g class="canoe-bob">
     <svg class="lake-canoe" x="-54" y="-68" width="108" height="77" viewBox="0 0 320 228" overflow="visible">
      <defs>
       <path id="canoe-oar-cut" d="M97 160 115 160 107 176 101 184Q103 202 86 221 73 235 51 229 31 225 36 208 41 190 64 178L87 173Z"/>
       <clipPath id="canoe-hull-repair"><use href="#canoe-oar-cut"/></clipPath>
       <path id="canoe-bird-cut" d="M178 75H264V140L253 149 248 160 235 162H198L195 145 178 141Z"/>
       <clipPath id="canoe-bird-clip"><use href="#canoe-bird-cut"/></clipPath>
       <path id="canoe-head-cut" d="M0 0H195V90L145 93 121 101 112 109 83 110 78 121 64 129H0Z"/>
       <clipPath id="canoe-head-clip"><use href="#canoe-head-cut"/></clipPath>
       <mask id="canoe-art-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="320" height="228">
        <rect width="320" height="228" fill="white"/><use href="#canoe-oar-cut" fill="black"/><use href="#canoe-bird-cut" fill="black"/><use href="#canoe-head-cut" fill="black"/>
       </mask>
      </defs>
      <g clip-path="url(#canoe-hull-repair)" stroke="#201b19" stroke-linecap="round" stroke-linejoin="round">
       <path d="M8 135Q37 160 96 164Q140 166 175 165L175 212C123 212.5 70 212.5 35 208.5Q17 204 9 193Z" fill="#f75438" stroke-width="3.1"/>
       <path d="M14 149Q50 174 103 173.5L174 174" fill="none" stroke-width="2.5"/>
      </g>
      <g clip-path="url(#canoe-bird-clip)" stroke="#201b19" stroke-linejoin="round">
       <path d="M170 165Q210 165 232 162Q250 160 270 151L270 191H170Z" fill="#f65439" stroke-width="4"/>
      </g>
      <image href="./lake-boat.png" width="320" height="228" mask="url(#canoe-art-mask)"/>
      <!-- Pivots are fixed at the collar and bird's feet to avoid sliding seams. -->
      <g transform="translate(99 109)"><g class="canoe-head-reaction"><g class="canoe-snoopy-head"><g transform="translate(-99 -109)" clip-path="url(#canoe-head-clip)"><image href="./lake-boat.png" width="320" height="228"/></g></g></g></g>
      <g transform="translate(222 154)"><g class="canoe-woodstock"><g class="canoe-bird-idle"><g transform="translate(-222 -154)" clip-path="url(#canoe-bird-clip)"><image href="./lake-boat.png" width="320" height="228"/></g></g></g></g>
      <g class="woodstock-oar-presence">
       <g transform="translate(226 135)"><g class="woodstock-oar" stroke="#241b17" stroke-linecap="round" stroke-linejoin="round">
        <path d="M0 0L19 33" fill="none" stroke="#241b17" stroke-width="5.4"/>
        <path d="M0 0L19 33" fill="none" stroke="#cd9457" stroke-width="3.4"/>
        <path d="M15 29Q18 26 22 30L29 42Q32 49 26 52Q20 54 17 48L11 35Q10 31 15 29Z" fill="#d99852" stroke-width="2.6"/>
        <path d="M19 34L25 46" stroke-width="1.1" fill="none"/>
       </g></g>
      </g>
      <g class="canoe-flutter" fill="none" stroke="#ffe5a0" stroke-width="3" stroke-linecap="round"><path d="M241 67l9-10m-1 23 12-6m-4 20 12-1"/></g>
      <g transform="translate(110 158)"><g class="canoe-paddle"><g transform="translate(-110 -158)" stroke="#241b17" stroke-linejoin="round" stroke-linecap="round">
       <path d="M108 155 116 160 96 183Q98 196 86 212 76 227 61 226 45 226 42 215 36 205 53 188 68 175 87 176Z" fill="#d99852" stroke-width="4"/>
       <path d="M86 185Q70 201 62 215M80 184Q64 194 53 209M91 191Q81 206 73 217" fill="none" stroke-width="2.3"/>
      </g></g></g>
     </svg>
     <g class="canoe-stroke-ripple" fill="none" stroke="var(--reflection,#d0ecfc)" stroke-width="1.6" stroke-linecap="round"><path d="M-40 8q9-4 20 0m-26 5q15-3 26 0"/><circle cx="-35" cy="4" r="1.4" fill="var(--reflection,#d0ecfc)" stroke="none"/></g>
    </g>
   </g>
   <g class="canoe-hello-ring" fill="none" stroke="var(--reflection,#d0ecfc)" stroke-width="1.3"><ellipse cx="0" cy="7" rx="60" ry="7"/><ellipse cx="0" cy="11" rx="69" ry="10" opacity=".6"/></g>
   <g class="canoe-splash" fill="var(--reflection,#d0ecfc)" stroke="none"><circle cx="-30" cy="3" r="2.4"/><circle cx="-45" cy="-5" r="2"/><circle cx="-20" cy="-12" r="2.5"/><circle cx="29" cy="0" r="2.2"/><circle cx="43" cy="-7" r="1.8"/><path d="M-47 8q15-7 27 0m45 1q11-6 25 0" fill="none" stroke="var(--reflection,#d0ecfc)" stroke-width="1.7"/></g>
   <g class="canoe-celebration" fill="#ffdf91" stroke="#fff1bb" stroke-width=".7">
    <path d="M-48-68l2.5 7.5 7.5 2.5-7.5 2.5-2.5 7.5-2.5-7.5-7.5-2.5 7.5-2.5Z"/><path d="M47-80l2.5 7.5 7.5 2.5-7.5 2.5-2.5 7.5-2.5-7.5-7.5-2.5 7.5-2.5Z"/><circle cx="13" cy="-89" r="3"/><circle cx="-18" cy="-81" r="2.2"/>
   </g>
  </g>
  <!-- Not mirrored with the boat; Zs remain readable in both directions. -->
  <g class="canoe-sleep" fill="#dce6ff" font-size="12" font-weight="600" font-family="system-ui,sans-serif"><text x="29" y="-62">z</text><text x="41" y="-72" font-size="15">Z</text><text x="54" y="-84" font-size="18">Z</text></g>
 </g>
</g>
<g fill="var(--shore,#10173a)">${pine(356, 290)}${pine(382, 300)}</g>
<path d="M318 340q4-30-4-44m14 44q0-26 8-38m4 38q2-20-4-30" fill="none" stroke="var(--shore,#10173a)" stroke-width="3" stroke-linecap="round"/>
<g class="night-fireflies" fill="#ffe58a"><circle class="fly" cx="108" cy="240" r="2"/><circle class="fly" cx="330" cy="268" r="2"/><circle class="fly" cx="20" cy="216" r="2"/><circle class="fly" cx="300" cy="300" r="1.5"/></g>
<path d="M0 340v-24q100-16 195 6t195-10v28Z" fill="var(--bg,#0f1b3d)"/></svg>`;
}
export const banner = () => `<svg class="banner" viewBox="0 0 390 130" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><rect width="390" height="130" fill="var(--sky-mid,#3d3674)"/><g class="banner-sun"><circle cy="56" r="18" fill="#ffe5a8"/></g><g class="banner-moon"><path d="M8 35A20 20 0 1 0 15 70 18 18 0 0 1 8 35Z" fill="#dce6ff"/></g><path d="M0 130V98l70-48 60 46 80-60 90 72 50-28 40 22v28Z" fill="var(--ridge,#62508c)"/><path d="m210 36 22 18-12-2-8 10-8-10-14 0Z" fill="var(--snow,#f6d5dc)"/><path d="M0 130v-18q100-24 200 4t190-6v20Z" fill="var(--bg,#0f1b3d)"/></svg>`;
export const pitch = () => `<svg class="round coaching-art" viewBox="0 0 380 180" role="img" aria-label="Illustrated soccer pitch in the current daylight">
<defs><linearGradient id="dusk" x2="0" y2="1"><stop stop-color="var(--sky-top,#1a264c)"/><stop offset=".65" stop-color="var(--sky-mid,#735a84)"/><stop offset="1" stop-color="var(--sky-horizon,#e8a18b)"/></linearGradient><linearGradient id="turf" x2="0" y2="1"><stop stop-color="#397e78"/><stop offset="1" stop-color="#143f48"/></linearGradient><radialGradient id="pitch-glow"><stop stop-color="#ffeed1" stop-opacity=".75"/><stop offset="1" stop-color="#ffeed1" stop-opacity="0"/></radialGradient></defs>
<rect width="380" height="180" fill="url(#dusk)"/>
<g class="sky-stars" fill="#dce3f2"><circle cx="42" cy="28" r="1.2"/><circle cx="143" cy="20" r=".9"/><circle cx="212" cy="41" r="1"/><circle cx="345" cy="34" r="1.5"/></g>
<g class="banner-sun"><circle cy="50" r="38" fill="url(#pitch-glow)"/><circle cy="50" r="15" fill="#ffe5a8"/></g><g class="banner-moon"><path d="M6 34A17 17 0 1 0 12 64 15 15 0 0 1 6 34Z" fill="#dce6ff"/></g>
<path d="M0 96V72L48 48l37 26 41-13 52 27 54-23 52 21 43-23 53 16v17Z" fill="var(--ridge,#424563)"/>
<path d="M0 96V87q52-20 107-3 51 16 87 0 62-19 186 4v8Z" fill="var(--hill,#263f54)"/>
<rect y="96" width="380" height="84" fill="url(#turf)"/>
<path d="m142 98-51 82h48l25-82Zm75 0 25 82h48l-51-82Z" fill="#a5e6ca" opacity=".08"/>
<g stroke="#d6f3e2" fill="none" stroke-width="1.4" opacity=".8"><path d="M141 101h98l126 79M141 101 15 180M190 101v79M114 119h152M62 150h256"/><ellipse cx="190" cy="131" rx="19" ry="8"/><path d="M164 101v10h52v-10M179 101v5h22v-5"/></g>
<g fill="none" stroke="#edf5f5" stroke-linecap="round" stroke-linejoin="round"><path d="M165 103V83h50v20" stroke-width="3"/><path d="m165 83 7 5h36l7-5M172 88v15m12-15v15m12-15v15m12-15v15M172 93h36m-36 5h36" stroke-width=".8" opacity=".55"/></g>
<g stroke="#233244" stroke-width="3"><path d="M35 108V34m310 74V34"/></g><g fill="#fce6c4"><rect x="25" y="28" width="20" height="8" rx="2"/><rect x="335" y="28" width="20" height="8" rx="2"/></g><g fill="url(#pitch-glow)" opacity=".45"><ellipse cx="35" cy="36" rx="30" ry="19"/><ellipse cx="345" cy="36" rx="30" ry="19"/></g>
<ellipse cx="250" cy="161" rx="14" ry="3" fill="#0b2839" opacity=".55"/><circle cx="250" cy="151" r="10" fill="#f2f3e9"/><path d="m250 147 4 3-1.5 4.5h-5L246 150l4-3Zm0 0v-6m4 9 5-1m-6.5 5.5 3 4m-8-4-3 4M246 150l-5-1" stroke="#294249" fill="#294249" stroke-width="1"/>
</svg>`;
export function glass(from, to) {
  const y = (v) => (1 - v) * 150;
  return `<svg class="glass" viewBox="0 0 140 190" role="img" aria-label="Glass ${Math.round(to * 100)}% full"><defs><clipPath id="cup"><path d="M22 14h96l-11 156q-1 10-12 10H45q-11 0-12-10Z"/></clipPath><linearGradient id="aqua" x1="0" y1="0" x2="0" y2="1"><stop stop-color="var(--aqua,#8fe3ff)"/><stop offset="1" stop-color="var(--lake-mid,#2879c4)"/></linearGradient></defs><g clip-path="url(#cup)"><rect width="140" height="190" fill="#fff" opacity=".07"/><g class="level" style="--from:${y(from)}px;--to:${y(to)}px"><path class="wave" d="M-70 27q17-8 35 0t35 0 35 0 35 0 35 0 35 0 35 0V200H-70Z" fill="url(#aqua)"/><g fill="#fff" opacity=".55"><circle cx="52" cy="70" r="3"/><circle cx="86" cy="105" r="2"/><circle cx="70" cy="140" r="4"/></g></g></g><path d="M18 10h104l-12 161q-2 14-16 14H46q-14 0-16-14Z" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="3"/><ellipse cx="70" cy="10" rx="52" ry="5" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="2"/><path d="m34 26 8 132" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".3"/></svg>`;
}
export function body(lit,period='selected day') {
 const c=m=>lit.has(m)?'var(--aqua,#8fe3ff)':'#526780';
 const diagram=(offset,back)=>`<g transform="translate(${offset},0)">
 <path d="M49 23q-13-2-13-14 0-11 13-11T62 9q0 12-13 14Zm-8 1-4 12-15 6q-8 3-10 13L6 94l-2 19 8 2 6-17 10-30 3 26-2 24-2 39 4 38 10 0 7-49 3-11 3 11 7 49h10l4-38-2-39-2-24 3-26 10 30 6 17 8-2-2-19-6-39q-2-10-10-13l-15-6-4-12Z" fill="#394a68" stroke="#99a9bb" stroke-width="1.1"/>
 <g fill="${c('shoulders')}" stroke="#243654" stroke-width=".7"><path d="M36 37q-14 1-19 14l0 12 14 1 6-14Z"/><path d="M62 37q14 1 19 14l0 12-14 1-6-14Z"/></g>
 <g fill="${c('arms')}" stroke="#243654" stroke-width=".9"><path d="M16 65 9 93l-3 18 6 2 8-16 10-30-7-4Z"/><path d="M82 65 89 93l3 18-6 2-8-16-10-30 7-4Z"/></g>
 ${back?`<g fill="${c('back')}" stroke="#263953" stroke-width="1"><path d="M39 36 49 29l11 7-2 19-9 13-9-13Z"/><path d="M35 54 48 71l-2 33-12-8-3-29Z"/><path d="m63 54-13 17 2 33 12-8 3-29Z"/><path d="m43 100 6-14 6 14-6 10Z"/></g>`:`<g fill="${c('chest')}" stroke="#243654" stroke-width="1"><path d="M36 37q8-1 12 6v19q-12 4-16-6Z"/><path d="M62 37q-8-1-12 6v19q12 4 16-6Z"/></g><g fill="${c('core')}" stroke="#243654" stroke-width="1"><path d="m35 65 13 1v9H34Zm15 1 13-1 1 10H50ZM34 77h14v9H35Zm16 0h14l-1 9H50ZM35 88h13v15l-9-5Zm15 0h13l-4 10-9 5Z"/></g>`}
 <g fill="${c('legs')}" stroke="#243654" stroke-width="1"><path d="M32 105q8 0 15 6l-5 35-4 9-9-2-1-34Z"/><path d="M66 105q-8 0-15 6l5 35 4 9 9-2 1-34Z"/><path d="m30 158 9-1-2 30-6 6-2-6Z"/><path d="m68 158-9-1 2 30 6 6 2-6Z"/></g>
 <path d="M31 195h10v4H29Zm30 0h10l2 4H61Z" fill="#526780"/>
 <text x="49" y="215" text-anchor="middle" fill="#d2e1ec" font-size="10" font-weight="400">${back?'Back':'Front'}</text></g>`;
 return `<svg class="muscle-map" viewBox="0 -5 230 230" width="250" height="250" role="img" aria-label="Front and back muscle groups trained on ${period}: ${[...lit].join(', ')||'none'}">${diagram(5,false)}${diagram(126,true)}</svg>`;
}
