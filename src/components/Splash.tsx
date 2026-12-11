'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

import { SPLASH_SEEN, splashAllowedOn } from '@/lib/look';

/** How long the splash stays before it fades (shorter with reduce motion), and the fade. */
const SHOW_MS = 2700;
const STILL_MS = 900;
const FADE_MS = 450;

type SplashText = {
  name: string;
  tagline: string;
  when: string;
  markSrc: string;
  /** Short lines typed out like a computer starting up, before the logo. */
  boot: string[];
};

/**
 * Lines of light, like fibre optic cables, from the edges to the point where
 * the logo appears. Fixed shapes, no event data, so safe as markup.
 */
const FIBRE_STARTS: [number, number][] = [
  [0, 40],
  [0, 180],
  [0, 360],
  [0, 560],
  [0, 700],
  [340, 60],
  [340, 220],
  [340, 400],
  [340, 600],
  [340, 710],
  [60, 0],
  [280, 0],
  [90, 720],
  [250, 720],
];

function fibreSvg(): string {
  const [cx, cy] = [170, 288];
  const paths = FIBRE_STARTS.map(([x, y], i) => {
    const mx = (x + cx) / 2 + (i % 2 ? 60 : -60);
    const my = (y + cy) / 2 + ((i % 3) - 1) * 70;
    const d = `M${x} ${y} Q${mx} ${my} ${cx} ${cy}`;
    const delay = `--s:${(i * 0.045).toFixed(3)}s`;
    return `<path class="splash-fibre-base" d="${d}" style="${delay}"/><path class="splash-fibre-pulse" d="${d}" style="${delay}"/>`;
  }).join('');
  return `<svg class="splash-fibres" viewBox="0 0 340 720" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="splash-pulse" x1="0" x2="1"><stop offset="0" stop-color="#7fd9f0" stop-opacity="0"/><stop offset=".6" stop-color="#bff0ff"/><stop offset="1" stop-color="#f7d57a"/></linearGradient></defs>${paths}</svg><div class="splash-burst"></div>`;
}

/**
 * Builds and runs the splash as the page is read, ahead of React, so the page
 * never flashes underneath first and nothing is left in the page when it is
 * not shown. Event text goes in with textContent, never as HTML. Browser
 * tests skip it unless they ask for it (window.__splash).
 */
function script(text: SplashText): string {
  // "<" escaped so no value can close the script tag early.
  const data = JSON.stringify(text).replace(/</g, '\\u003c');
  const fibres = JSON.stringify(fibreSvg()).replace(/</g, '\\u003c');
  return `(function(){try{
if(sessionStorage.getItem('${SPLASH_SEEN}'))return;
if(navigator.webdriver&&!window.__splash)return;
if(/^\\/(welcome|c|pass)(\\/|$)/.test(location.pathname))return;
var t=${data},d=document,still=matchMedia('(prefers-reduced-motion: reduce)').matches,s=d.createElement('div'),timers=[];
s.id='splash';s.className='splash';s.setAttribute('aria-hidden','true');
function add(o,p,c,x){var e=d.createElement(p);e.className=c;if(x)e.textContent=x;o.appendChild(e);return e;}
if(!still){var fx=add(s,'div','splash-fx');fx.innerHTML=${fibres};}
var term=still?null:add(s,'div','splash-term');
var i=add(s,'div','splash-inner');
var m=add(i,'img','splash-mark');m.src=t.markSrc;m.alt='';m.width=400;m.height=344;
add(i,'p','splash-name',t.name);add(i,'span','splash-line');
if(t.tagline)add(i,'p','splash-tagline',t.tagline);
add(i,'p','splash-when',t.when);add(s,'p','splash-skip','Tap to skip');
d.body.appendChild(s);
if(!still){s.querySelectorAll('.splash-fibres path').forEach(function(p){p.style.setProperty('--len',Math.ceil(p.getTotalLength())+'px')});
var at=60;t.boot.forEach(function(line,n){var row=add(term,'div','splash-term-row'),txt='> '+line,last=n===t.boot.length-1;
for(var c=1;c<=txt.length;c++)(function(k){timers.push(setTimeout(function(){row.textContent=txt.slice(0,k);add(row,'span','splash-cursor')},at));at+=6;})(c);
timers.push(setTimeout(function(){row.textContent=txt;if(!last){row.appendChild(d.createTextNode('  '));add(row,'span','splash-ok','ok')}else add(row,'span','splash-cursor')},at));at+=45;});
timers.push(setTimeout(function(){term.classList.add('splash-term-out')},1100));
requestAnimationFrame(function(){s.classList.add('splash-go')});}
var done=false;function finish(){if(done||!s.isConnected)return;done=true;timers.forEach(clearTimeout);
try{sessionStorage.setItem('${SPLASH_SEEN}','1')}catch(e){}
s.classList.add('splash-leaving');setTimeout(function(){s.remove()},${FADE_MS});
removeEventListener('keydown',finish);}
s.addEventListener('click',finish);addEventListener('keydown',finish);
setTimeout(finish,still?${STILL_MS}:${SHOW_MS});
}catch(e){var x=document.getElementById('splash');if(x)x.remove();}})();`;
}

/**
 * The opening splash on attendee phones: fibre lines of light run in from
 * the edges while a few boot lines type out, then the event mark, name,
 * tagline, dates and venue appear. Once per browser session. It sits over
 * the page, which keeps loading underneath, so it never adds a wait. A tap
 * or any key skips it. Never on the welcome or check in pages. With reduce
 * motion on, only the still logo and words show, briefly.
 */
export function Splash(props: SplashText) {
  const pathname = usePathname();

  // Sent on to the welcome step (or a check in link): out of the way at once,
  // with the flag left unset so it shows after they have signed in.
  useEffect(() => {
    if (!splashAllowedOn(pathname)) document.getElementById('splash')?.remove();
  }, [pathname]);

  return <script dangerouslySetInnerHTML={{ __html: script(props) }} />;
}
