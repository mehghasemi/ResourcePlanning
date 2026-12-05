import {weeklyCapacity,dayAvailability} from './deploymentplan-resources.mjs';
import {esc,num,fullDate,weekHeading,startWeek,add} from './deploymentplan-view.mjs';
export function selectionTotals(s,blockId,days){const block=s.blocks.find(b=>b.id===blockId),existing=s.allocations.find(a=>a.blockId===blockId),assigned=existing?.days.reduce((n,d)=>n+d.units,0)||0,required=Math.max(0,(block?.units||0)-assigned),selected=days.reduce((n,d)=>n+d.units,0),o=s.obligations[block?.obligationId],teamSplit=o?.kind==='Implementation'&&o.sizeUnits>10&&new Set([...(existing?.days||[]),...days].map(d=>startWeek(d.date))).size>1;return {required,selected,remaining:Math.max(0,required-selected),excess:Math.max(0,selected-required),teamSplit}}
export function suggestWorkingDays(s,blockId,expertId,w,remaining,planned=[]){const cap=weeklyCapacity(s,expertId,w),reserved=new Map();for(const d of planned)reserved.set(d.date,(reserved.get(d.date)||0)+d.units);const reservedWeek=planned.filter(d=>startWeek(d.date)===w).reduce((n,d)=>n+d.units,0);let left=Math.min(remaining,Math.max(0,cap.free-reservedWeek)),days=[];for(let i=0;i<7&&left>0;i++){const date=add(w,i),a=dayAvailability(s,expertId,date);if(!a.ordinary||a.holiday||a.absence.length)continue;const units=Math.min(left,Math.max(0,2-a.used-(reserved.get(date)||0)));if(units){days.push({date,units});left-=units}}return days}

function openConverterWeekPlanner({state:s,blocks,expert,destination,onSave,onStatus}){
 const first=startWeek(s.today||destination),initial=startWeek(destination);
 const weeks=Array.from({length:104},(_,i)=>add(first,i*7));
 if(initial>=first&&!weeks.includes(initial))weeks.push(initial);
 const dialog=document.createElement('dialog');
 dialog.className='ui-dialog dp-working-days-dialog';
 dialog.setAttribute('aria-labelledby','wd-title');
 document.querySelector('.dp-working-days-dialog')?.close();
 document.body.append(dialog);
 dialog.innerHTML='<header class="ui-dialog-head"><h2 id="wd-title">برنامه‌ریزی هفتگی کانورت · '+esc(expert.name)+'</h2><button type="button" class="ui-button" data-wc-close>انصراف</button></header><form><div class="wd-body">'+blocks.map((b,i)=>{
  const o=s.obligations[b.obligationId],required=selectionTotals(s,b.id,[]).required;
  return '<fieldset class="wd-block" data-wc-block="'+i+'"><legend>'+esc(o.customer||o.project)+' · '+esc(o.title)+'</legend><div data-wc-rows></div><button type="button" class="ui-button" data-wc-add>افزودن هفته</button><p data-wc-summary aria-live="polite">ماندهٔ تعهد: '+num(required/2)+' روز</p></fieldset>';
 }).join('')+'</div><p data-wc-error class="wd-error" role="alert"></p><footer class="ui-dialog-footer"><button type="button" class="ui-button" data-wc-close>انصراف</button><button type="submit" class="ui-button ui-button--primary">ذخیرهٔ برنامه</button></footer></form>';
 const form=dialog.querySelector('form'),error=dialog.querySelector('[data-wc-error]');
 let busy=false;
 for(const section of form.querySelectorAll('[data-wc-block]')){
  const block=blocks[Number(section.dataset.wcBlock)],wrap=section.querySelector('[data-wc-rows]');
  const total=selectionTotals(s,block.id,[]).required;
  const refresh=()=>{
   const selected=[...wrap.querySelectorAll('[data-wc-days]')].reduce((n,input)=>n+(input.valueAsNumber||0),0);
   section.querySelector('[data-wc-summary]').textContent=num(selected)+' از '+num(total/2)+' روز · مانده '+num(Math.max(0,total/2-selected))+' روز';
  };
  const append=()=>{
   if(wrap.children.length>=52)return;
   const used=new Set([...wrap.querySelectorAll('select')].map(n=>n.value));
   const preferred=wrap.lastElementChild?add(wrap.lastElementChild.querySelector('select').value,7):initial;
   const next=weeks.find(w=>w>=preferred&&!used.has(w))||weeks.find(w=>!used.has(w));
   const row=document.createElement('div');
   row.className='ui-row wd-week';
   row.innerHTML='<label class="ui-field">هفته<select class="ui-input">'+weeks.map(w=>'<option value="'+esc(w)+'" '+(w===next?'selected':'')+'>'+esc(weekHeading(w))+'</option>').join('')+'</select></label><label class="ui-field">تعداد روز<input class="ui-input" data-wc-days type="number" min="0.5" max="7" step="0.5" required></label><button type="button" class="ui-button" data-wc-remove>حذف ردیف</button>';
   row.querySelector('input').oninput=refresh;
   row.querySelector('[data-wc-remove]').onclick=()=>{if(wrap.children.length>1){row.remove();refresh()}};
   wrap.append(row);
   return row;
  };
  append();
  section.querySelector('[data-wc-add]').onclick=()=>append()?.querySelector('select').focus();
 }
 form.onsubmit=async event=>{
  event.preventDefault();
  if(busy)return;
  error.textContent='';
  const items=[...form.querySelectorAll('[data-wc-block]')].map(section=>{
   const block=blocks[Number(section.dataset.wcBlock)],existing=s.allocations.find(a=>a.blockId===block.id);
   const weeks=[...section.querySelector('[data-wc-rows]').children].map(row=>({week:row.querySelector('select').value,units:row.querySelector('input').valueAsNumber*2}));
   return {id:existing?.id,blockId:block.id,expertId:expert.id,weeks,note:existing?.note||''};
  });
  const units=item=>item.weeks.reduce((n,w)=>n+w.units,0);
  if(items.some(item=>new Set(item.weeks.map(w=>w.week)).size!==item.weeks.length||units(item)>selectionTotals(s,item.blockId,[]).required)){
   error.textContent='هفتهٔ تکراری یا تعداد روز بیشتر از ماندهٔ تعهد را اصلاح کنید.';return;
  }
  busy=true;
  const controls=[...dialog.querySelectorAll('button,input,select')];
  controls.forEach(n=>n.disabled=true);
  onStatus('در حال ثبت برنامهٔ هفتگی…');
  try{
   await onSave(items,{full:items.every(item=>units(item)===selectionTotals(s,item.blockId,[]).required)});
   dialog.close();
  }catch(e){error.textContent=e.message;controls.forEach(n=>n.disabled=false)}
  finally{busy=false;onStatus('')}
 };
 dialog.querySelectorAll('[data-wc-close]').forEach(n=>n.onclick=()=>dialog.close());
 dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
 dialog.addEventListener('close',()=>dialog.remove());
 dialog.showModal();
 return dialog;
}
export function openWorkingDayPlanner({state:s,blockIds,expertId,destination,onSave,onStatus=()=>{}}){
 const expert=s.experts.find(e=>e.id===expertId),ids=[...new Set(blockIds)],blocks=ids.map(id=>s.blocks.find(b=>b.id===id));
 if(!expert||blocks.some(b=>!b||s.obligations[b.obligationId]?.kind!==expert.kind))throw Error('کارشناس و بلوک‌های معتبر از یک گروه انتخاب کنید.');
 if(blocks.some(b=>{const a=s.allocations.find(a=>a.blockId===b.id);return a&&(a.expertId!==expertId||a.status==='confirmed')}))throw Error('باقی‌ماندهٔ تخصیص فقط برای همان کارشناس قابل ثبت است؛ برنامهٔ قطعی را از فرم ویرایش تغییر دهید.');
 if(expert.kind==='Converter')return openConverterWeekPlanner({state:s,blocks,expert,destination,onSave,onStatus});
 const dates=new Map(ids.map(id=>[id,new Map()])),weeks=new Map(),notes=new Map(),source=blocks.map(b=>s.obligations[b.obligationId]?.week).filter(Boolean).sort()[0];let special=false,busy=false,error='';
 for(const b of blocks){const o=s.obligations[b.obligationId],w=source&&o.week?add(startWeek(destination),Math.round((Date.parse(o.week)-Date.parse(source))/86400000)):startWeek(destination);weeks.set(b.id,[w]);const total=selectionTotals(s,b.id,[]),planned=[...dates.values()].flatMap(m=>[...m].map(([date,units])=>({date,units})));const proposed=suggestWorkingDays(s,b.id,expertId,w,total.required,planned);dates.set(b.id,new Map(proposed.map(d=>[d.date,d.units])));notes.set(b.id,s.allocations.find(a=>a.blockId===b.id)?.note||'')}
 const dialog=document.createElement('dialog');dialog.className='ui-dialog dp-working-days-dialog';dialog.setAttribute('aria-labelledby','wd-title');document.querySelector('.dp-working-days-dialog')?.close();document.body.append(dialog);
 const selected=id=>[...dates.get(id)].map(([date,units])=>({date,units})).sort((a,b)=>a.date.localeCompare(b.date));
 function render(){const scroll=dialog.querySelector('.wd-body')?.scrollTop||0;let incomplete=false,invalid=false,count=0;
 const sections=blocks.map((b,index)=>{const o=s.obligations[b.obligationId],t=selectionTotals(s,b.id,selected(b.id));incomplete||=!!t.remaining;invalid||=!!t.excess||t.teamSplit;count+=t.selected;if(t.remaining){const ws=weeks.get(b.id),last=ws.at(-1);if(ws.length===1&&ws.some(w=>[...dates.get(b.id).keys()].some(d=>startWeek(d)===w)))ws.push(add(last,7))}
  return '<details class="wd-block" '+(index===0||blocks.length===1?'open':'')+'><summary><strong>'+esc(o.customer||o.project)+' · '+esc(o.backlogNumber||'')+'</strong><span>باقی‌مانده '+num(t.remaining/2)+' از '+num(t.required/2)+' روز</span></summary><p>'+esc(o.title)+'</p>'+(o.kind==='Implementation'&&o.sizeUnits>10?'<p class="ui-alert">این استقرار چند نیرو در یک هفته لازم دارد؛ سهم هر نیرو را به هفتهٔ دیگر تقسیم نکنید.</p>':'')+(t.teamSplit||t.excess?'<p role="alert" class="wd-error">'+(t.teamSplit?'سهم یک نیروی استقرار چندنیرویی باید در یک هفته بماند.':'روزهای انتخاب‌شده از کار باقی‌مانده بیشتر است.')+'</p>':'')+weeks.get(b.id).map(w=>{const cap=weeklyCapacity(s,expertId,w),newUnits=ids.flatMap(id=>selected(id)).filter(d=>startWeek(d.date)===w).reduce((n,d)=>n+d.units,0);return '<section class="wd-week"><header><b>'+esc(weekHeading(w))+'</b><small>ظرفیت '+num(cap.units/2)+' · قبلی '+num(cap.used/2)+' · پس از انتخاب '+num((cap.used+newUnits)/2)+' روز</small><button type="button" class="ui-button" data-wd-all="'+b.id+'|'+w+'">انتخاب روزهای آزاد</button><button type="button" class="ui-button" data-wd-clear="'+b.id+'|'+w+'">پاک‌کردن هفته</button></header><div class="wd-days">'+Array.from({length:7},(_,i)=>{const date=add(w,i),a=dayAvailability(s,expertId,date),value=dates.get(b.id).get(date),restricted=!a.ordinary||a.holiday||a.absence.length;return '<label class="wd-day '+(restricted?'is-unavailable':'')+'"><span><input type="checkbox" data-wd-day="'+b.id+'|'+date+'" '+(value?'checked':'')+' '+(restricted&&!special&&!value?'disabled':'')+'>'+esc(fullDate(date))+'</span><small>'+esc([a.holiday?.title,a.absence.map(a=>a.type).join('، '),a.used?'برنامه قبلی '+num(a.used/2)+' روز':''].filter(Boolean).join(' · '))+'</small><select aria-label="مدت مراجعه '+esc(fullDate(date))+'" data-wd-units="'+b.id+'|'+date+'" '+(!value?'disabled':'')+'><option value="2" '+(value===2?'selected':'')+'>یک روز</option><option value="1" '+(value===1?'selected':'')+'>نیم‌روز</option></select></label>'}).join('')+'</div></section>'}).join('')+'<button type="button" class="ui-button" data-wd-next="'+b.id+'">افزودن هفتهٔ بعد برای باقی‌مانده</button><label class="ui-field">یادداشت<input class="ui-input" maxlength="2000" data-wd-note="'+b.id+'" value="'+esc(notes.get(b.id))+'"></label></details>'});
 dialog.innerHTML='<header class="ui-dialog-head"><h2 id="wd-title">انتخاب روزهای مراجعه · '+esc(expert.name)+'</h2><button class="ui-button" data-wd-close>انصراف</button></header><p>روزهای مراجعه را انتخاب کنید. باقی‌مانده را در ردیف هفتهٔ بعد مشخص کنید؛ Sprint و Release در CRM تغییر نمی‌کنند.</p><label><input type="checkbox" id="wd-special" '+(special?'checked':'')+'>انتخاب استثنایی تعطیلی یا عدم دسترسی (همچنان مشمول هشدار)</label><div class="wd-body">'+sections.join('')+'</div><p class="wd-error" role="alert">'+esc(error)+'</p><footer class="ui-dialog-footer"><button class="ui-button" data-wd-close>انصراف</button><button class="ui-button" data-wd-partial '+(!count||invalid?'disabled':'')+'>ثبت همین مقدار و نگه‌داشتن باقی‌مانده</button><button class="ui-button ui-button--primary" data-wd-full '+(!count||incomplete||invalid?'disabled':'')+'>ثبت کامل برنامه</button></footer>';
 dialog.querySelector('.wd-body').scrollTop=scroll;dialog.querySelectorAll('[data-wd-close]').forEach(n=>n.onclick=()=>dialog.close());dialog.querySelector('#wd-special').onchange=e=>{special=e.target.checked;render()};dialog.querySelectorAll('[data-wd-day]').forEach(n=>n.onchange=()=>{const [id,date]=n.dataset.wdDay.split('|'),t=selectionTotals(s,id,selected(id));if(n.checked)dates.get(id).set(date,Math.min(2,t.remaining||2));else dates.get(id).delete(date);render()});dialog.querySelectorAll('[data-wd-units]').forEach(n=>n.onchange=()=>{const [id,date]=n.dataset.wdUnits.split('|');dates.get(id).set(date,Number(n.value));render()});dialog.querySelectorAll('[data-wd-note]').forEach(n=>n.oninput=()=>notes.set(n.dataset.wdNote,n.value));
 dialog.querySelectorAll('[data-wd-next]').forEach(n=>n.onclick=()=>{const ws=weeks.get(n.dataset.wdNext);if(ws.length>=52){error='حداکثر ۵۲ هفته را انتخاب کنید.';render();return}ws.push(add(ws.at(-1),7));render()});dialog.querySelectorAll('[data-wd-clear],[data-wd-all]').forEach(n=>n.onclick=()=>{const [id,w]=(n.dataset.wdClear||n.dataset.wdAll).split('|');for(const date of dates.get(id).keys())if(startWeek(date)===w)dates.get(id).delete(date);if(n.dataset.wdAll){const t=selectionTotals(s,id,selected(id));for(const d of suggestWorkingDays(s,id,expertId,w,t.remaining,ids.filter(other=>other!==id).flatMap(selected)))dates.get(id).set(d.date,d.units)}render()});
 async function save(full){if(busy)return;busy=true;error='';dialog.querySelectorAll('button,input,select').forEach(n=>n.disabled=true);onStatus('در حال ثبت روزهای انتخاب‌شده…');try{const items=blocks.filter(b=>selected(b.id).length).map(b=>{const existing=s.allocations.find(a=>a.blockId===b.id),merged=new Map((existing?.days||[]).map(d=>[d.date,d.units]));for(const d of selected(b.id))merged.set(d.date,(merged.get(d.date)||0)+d.units);return {id:existing?.id,blockId:b.id,expertId,days:[...merged].map(([date,units])=>({date,units})),note:notes.get(b.id)}});await onSave(items,{full});dialog.close()}catch(e){error=e.message;busy=false;render()}finally{onStatus('')}}dialog.querySelector('[data-wd-full]').onclick=()=>save(true);dialog.querySelector('[data-wd-partial]').onclick=()=>save(false);
 }
 dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});dialog.addEventListener('close',()=>dialog.remove());render();dialog.showModal();return dialog;
}
