// View-only mode: no render, state reload or persistence is triggered.
export function bindPlanningFullscreen({available=()=>true,onStatus=()=>{},onLayoutSettled=()=>{}}={}){
 const page=document.documentElement,nav=document.querySelector('.cs-header nav');if(!nav)return;
 const button=document.createElement('button'),exit=document.createElement('button');for(const n of [button,exit]){n.type='button';n.className='ui-button dp-fullscreen-toggle';n.textContent='⛶ تمام‌صفحه';n.title='نمایش تمام‌صفحهٔ ماتریس یا پلن پروژه؛ خروج با Escape';n.setAttribute('aria-label',n.title);n.setAttribute('aria-pressed','false')}exit.classList.add('dp-fullscreen-exit');exit.textContent='⛶ خروج از تمام‌صفحه';exit.title='خروج از تمام‌صفحه و بازگشت به نمای عادی';exit.setAttribute('aria-label',exit.title);exit.removeAttribute('aria-pressed');exit.hidden=true;nav.prepend(button);document.body.append(exit);
 let active=false,ownedNative=false,position=null,layoutFrame=0;
 const layoutSettled=()=>{cancelAnimationFrame(layoutFrame);layoutFrame=requestAnimationFrame(()=>{layoutFrame=requestAnimationFrame(onLayoutSettled)})};
 const capture=()=>({top:window.scrollY,left:window.scrollX,panes:[...document.querySelectorAll('.dp-matrix-wrap,.pp-table-wrap')].map(n=>({selector:n.matches('.pp-table-wrap')?'.pp-table-wrap':'.dp-matrix-wrap',top:n.scrollTop,left:n.scrollLeft}))});
 const refresh=()=>{button.hidden=!available();button.textContent=active?'⛶ خروج از تمام‌صفحه':'⛶ تمام‌صفحه';button.setAttribute('aria-pressed',String(active));exit.hidden=!active;page.classList.toggle('dp-fullscreen',active);window.dispatchEvent(new Event('resize'))};
 function restore(){const saved=position;position=null;if(!saved)return;requestAnimationFrame(()=>{window.scrollTo(saved.left,saved.top);for(const p of saved.panes){const n=document.querySelector(p.selector);if(n){n.scrollTop=p.top;n.scrollLeft=p.left}}})}
 async function leave(){if(!active)return;active=false;refresh();if(ownedNative&&document.fullscreenElement===page)try{await document.exitFullscreen()}catch{}ownedNative=false;restore();layoutSettled();button.focus({preventScroll:true})}
 async function toggle(){if(active)return leave();if(!available())return;position=capture();active=true;refresh();if(page.requestFullscreen&&!document.fullscreenElement)try{await page.requestFullscreen();if(active)ownedNative=true;else if(document.fullscreenElement===page)await document.exitFullscreen()}catch{onStatus('نمای باز تمام‌صفحه فعال شد؛ برای خروج Escape را بزنید.')}if(active){layoutSettled();exit.focus({preventScroll:true})}}
 button.onclick=exit.onclick=toggle;
 document.addEventListener('fullscreenchange',()=>{if(ownedNative&&document.fullscreenElement!==page){ownedNative=false;active=false;refresh();restore();layoutSettled();button.focus({preventScroll:true})}});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&active&&!document.fullscreenElement&&!document.querySelector('dialog[open]')){e.preventDefault();void leave()}});
 window.addEventListener('combine:navigate',()=>{if(active&&!available())void leave();refresh()});refresh();return {leave};
}
