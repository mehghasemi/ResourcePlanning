// Shared by the server and the two planning views. Units are half-days.
const saturday=d=>{const value=new Date(d+'T12:00:00Z');value.setUTCDate(value.getUTCDate()-(value.getUTCDay()+1)%7);return value.toISOString().slice(0,10)};
export const defaultMilestoneTypes=[
 {id:'switch',name:'سوئیچ',color:'#dc2626',symbol:'◆',source:'switch',active:true},
 {id:'delivery',name:'تحویل',color:'#059669',symbol:'◆',source:'manual',active:true},
 {id:'training',name:'آموزش',color:'#7c3aed',symbol:'●',source:'manual',active:true}
];
export function resourceSettings(s){const c=s.settings?.resourceCapacity||{};return {defaultUnits:c.defaultUnits??10,expertDefaults:c.expertDefaults||{},weeks:c.weeks||{},overrides:c.overrides||{}}}
const holidayIndexes=new WeakMap();
export function calendarHoliday(s,date){const c=s.settings?.holidayCalendar;if(!c)return null;const manual=c.manual?.[date];if(manual)return manual.holiday?{date,title:manual.title||'تعطیلی دستی',source:'manual'}:null;if(!holidayIndexes.has(c)){const map=new Map();for(const year of Object.values(c.years||{}))for(const d of year.holidays||[])map.set(d.date,{...d,source:'time.ir'});holidayIndexes.set(c,map)}return holidayIndexes.get(c).get(date)||null}
export function dayAvailability(s,expertId,date){const absence=(s.absences||[]).filter(a=>a.expertId===expertId&&a.from<=date&&a.to>=date),holiday=calendarHoliday(s,date),used=(s.allocations||[]).filter(a=>a.expertId===expertId).reduce((n,a)=>n+a.days.filter(d=>d.date===date).reduce((m,d)=>m+d.units,0),0);return {date,holiday,absence,used,ordinary:![4,5].includes(new Date(date+'T12:00:00Z').getUTCDay())}}
export function weeklyCapacity(s,expertId,date,knownUsed=null){const w=saturday(date),c=resourceSettings(s),override=c.overrides[expertId+'|'+w],base=c.expertDefaults[expertId]??(!s.settings?.resourceCapacity&&s.settings?.planningAssumptions?.converterWorkingDays===7&&s.experts?.some(e=>e.id===expertId&&e.kind==='Converter')?14:c.defaultUnits),calendar=c.weeks[w],declared=override?override.units:base;
 const unavailable=new Set(),holidays=new Set();for(let i=0;i<Math.max(5,Math.min(7,Math.ceil(declared/2)));i++){const d=new Date(w+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+i);const key=d.toISOString().slice(0,10);if(calendarHoliday(s,key)){holidays.add(key);continue}if((s.absences||[]).some(a=>a.expertId===expertId&&key>=a.from&&key<=a.to))unavailable.add(key)}
 const holidayUnits=holidays.size*2,absenceUnits=unavailable.size*2,grossUnits=declared,calendarUnits=override?Math.max(0,declared-holidayUnits):Math.min(Math.max(0,base-holidayUnits),calendar?.units??base),units=Math.max(0,calendarUnits-absenceUnits),used=knownUsed??(s.allocations||[]).filter(a=>a.expertId===expertId).reduce((n,a)=>n+a.days.filter(d=>saturday(d.date)===w).reduce((m,d)=>m+d.units,0),0);
 return {week:w,grossUnits,units,used,free:Math.max(0,units-used),over:Math.max(0,used-units),absenceUnits,holidayUnits,source:override?'override':calendar?'calendar':'default',note:override?.note||calendar?.note||''};
}

export const milestoneTypes=s=>s.settings?.milestoneTypes||defaultMilestoneTypes;
export function projectMilestones(types,instances,cases,draft={},switchDate=null){return [...instances,...(switchDate?types.filter(t=>t.active&&t.source==='switch'&&!instances.some(m=>m.typeId===t.id)).map(t=>({id:'derived-'+t.id,typeId:t.id,estimated:true,note:'مبنای نمایش: سوئیچ مؤثر موجود در سامانه'})):[])].flatMap(m=>{const type=types.find(t=>t.id===m.typeId);if(!type||!type.active)return [];const c=cases.find(c=>c.id===m.backlogId),date=type.source==='backlog'?(draft[c?.id]||c?.week):type.source==='switch'?switchDate:m.date;if(!date)return [];return [{...m,name:type.name,color:type.color,symbol:type.symbol,date,week:saturday(date),estimated:!!m.estimated||!!draft[c?.id]}]})}

export const isCustomerResponsible=o=>/^(customer|مشتری)$/i.test(String(o?.responsible||'').trim().replace(/[يى]/g,'ی').replace(/ك/g,'ک'));

const addDays=(date,n)=>new Date(Date.parse(date+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
export function previewCapacityDrop(s,payload,expertId,destination){
 const target=saturday(destination),capacity=weeklyCapacity(s,expertId,target),ex=s.experts.find(e=>e.id===expertId),used=new Map(),add=(w,n)=>used.set(w,(used.get(w)??weeklyCapacity(s,expertId,w).used)+n);
 let error='';const touched=new Set([target]);
 if(!ex)return {...capacity,before:capacity.used,after:capacity.used,error:'کارشناس مقصد پیدا نشد.',weeks:[]};
 const ids=[...new Set(payload.ids||[payload.id].filter(Boolean))],rows=ids.map(id=>s.allocations.find(a=>a.id===id));
 if(ids.length){
  if(rows.some(a=>!a))error='یکی از تخصیص‌های انتخاب‌شده تغییر کرده است.';
  else {const anchor=rows.find(a=>a.id===payload.anchorId)||rows[0],partial=rows.length===1&&payload.sourceWeek&&new Set(anchor.days.map(d=>saturday(d.date))).size>1,origin=partial?payload.sourceWeek:saturday(anchor.days[0].date),delta=Math.round((Date.parse(target)-Date.parse(origin))/86400000);
   if(partial&&anchor.expertId!==expertId)error='قطعهٔ چند‌هفته‌ای را فقط برای همان کارشناس جابه‌جا کنید؛ برای تغییر کارشناس کل برنامه را انتخاب کنید.';
   for(const a of error?[]:rows){if(s.obligations[a.obligationId]?.kind!==ex.kind){error='گروه تخصصی کارشناس و بکلاگ یکسان نیست.';break}for(const d of a.days){const source=saturday(d.date),moves=!partial||source===payload.sourceWeek,dest=moves?saturday(addDays(d.date,delta)):source;
    if(a.expertId===expertId)add(source,-d.units);add(dest,d.units);touched.add(dest);
   }}
  }
 }else{
  const blocks=[...new Set(payload.blockIds||[payload.blockId].filter(Boolean))].map(id=>s.blocks.find(b=>b.id===id)),reference=blocks.map(b=>s.obligations[b?.obligationId]?.week).filter(Boolean).sort()[0];
  for(const block of blocks){const o=block&&s.obligations[block.obligationId];if(!o){error='یکی از بلوک‌های انتخاب‌شده تغییر کرده است.';break}if(o.kind!==ex.kind){error='گروه تخصصی کارشناس و بکلاگ یکسان نیست.';break}const existing=s.allocations.find(a=>a.blockId===block.id);if(existing&&(existing.expertId!==expertId||existing.status==='confirmed')){error='باقی‌ماندهٔ تخصیص فقط برای همان کارشناس و برنامهٔ غیرقطعی قابل ثبت است.';break}const assigned=existing?.days.reduce((n,d)=>n+d.units,0)||0;let left=Math.max(0,block.units-assigned),w=reference&&o.week?addDays(target,Math.round((Date.parse(o.week)-Date.parse(reference))/86400000)):target;
   for(let i=0;left>0&&i<52;i++,w=addDays(w,7)){const c=weeklyCapacity(s,expertId,w),current=used.get(w)??c.used,free=Math.max(0,c.units-current);touched.add(w);
    if(o.kind!=='Converter'){add(w,left);if(left>free)error='این بلوک کامل در ظرفیت هفتهٔ مقصد جا نمی‌شود.';left=0;break}
    const amount=Math.min(left,free);add(w,amount);left-=amount;if(s.settings?.planningAssumptions?.autoSpreadConverter===false)break;
   }if(left)error='ظرفیت کافی در بازهٔ تقسیم خودکار وجود ندارد.';
  }
 }
 const weeks=[...touched].sort().map(w=>{const c=weeklyCapacity(s,expertId,w),after=used.get(w)??c.used;return {week:w,capacity:c.units,before:c.used,after,free:Math.max(0,c.units-after),over:Math.max(0,after-c.units)}}),result=weeks.find(w=>w.week===target);
 return {...capacity,...result,error,weeks};
}

export function capacitySetting(s,p){const c=resourceSettings(s);return p.scope==='default'?c.defaultUnits:p.scope==='expert'?c.expertDefaults[p.expertId]??null:p.scope==='week'?c.weeks[p.week]??null:c.overrides[p.expertId+'|'+p.week]??null}
export function capacityRevisionMatches(s,p){return Object.hasOwn(p,'expectedValue')&&JSON.stringify(capacitySetting(s,p))===JSON.stringify(p.expectedValue)}

export function weeklyUsageIndex(s){const result=new Map();for(const a of s.allocations||[])for(const d of a.days){const key=a.expertId+'|'+saturday(d.date);result.set(key,(result.get(key)||0)+d.units)}return result}
