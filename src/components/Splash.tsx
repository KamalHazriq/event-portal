'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

import { SPLASH_SEEN, splashAllowedOn } from '@/lib/look';

/** How long the splash stays before it fades (shorter with reduce motion), and the fade. */
const SHOW_MS = 2000;
const STILL_MS = 900;
const FADE_MS = 450;

type SplashText = { name: string; tagline: string; when: string; markSrc: string };

/**
 * Builds and runs the splash as the page is read, ahead of React, so the page
 * never flashes underneath first and nothing is left in the page when it is
 * not shown. Text goes in with textContent, never as HTML. Browser tests skip
 * it unless they ask for it (window.__splash).
 */
function script(text: SplashText): string {
  // "<" escaped so no value can close the script tag early.
  const data = JSON.stringify(text).replace(/</g, '\\u003c');
  return `(function(){try{
if(sessionStorage.getItem('${SPLASH_SEEN}'))return;
if(navigator.webdriver&&!window.__splash)return;
if(/^\\/(welcome|c|pass)(\\/|$)/.test(location.pathname))return;
var t=${data},d=document,s=d.createElement('div');
s.id='splash';s.className='splash';s.setAttribute('aria-hidden','true');
var i=d.createElement('div');i.className='splash-inner';s.appendChild(i);
var m=d.createElement('img');m.src=t.markSrc;m.alt='';m.width=400;m.height=344;m.className='splash-mark';i.appendChild(m);
function add(o,p,c,x){var e=d.createElement(p);e.className=c;if(x)e.textContent=x;o.appendChild(e);}
add(i,'p','splash-name',t.name);add(i,'span','splash-line');
if(t.tagline)add(i,'p','splash-tagline',t.tagline);
add(i,'p','splash-when',t.when);add(s,'p','splash-skip','Tap to skip');
d.body.appendChild(s);
var done=false;function finish(){if(done||!s.isConnected)return;done=true;
try{sessionStorage.setItem('${SPLASH_SEEN}','1')}catch(e){}
s.classList.add('splash-leaving');setTimeout(function(){s.remove()},${FADE_MS});
removeEventListener('keydown',finish);}
s.addEventListener('click',finish);addEventListener('keydown',finish);
setTimeout(finish,matchMedia('(prefers-reduced-motion: reduce)').matches?${STILL_MS}:${SHOW_MS});
}catch(e){}})();`;
}

/**
 * The opening splash on attendee phones: the event mark, name, tagline,
 * dates and venue, once per browser session. It sits over the page, which
 * keeps loading underneath, so it never adds a wait. A tap or any key
 * skips it. Never on the welcome or check in pages.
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
