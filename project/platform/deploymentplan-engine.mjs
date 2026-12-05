import {weeklyCapacity,dayAvailability,resourceSettings,milestoneTypes,calendarHoliday} from './public/deploymentplan-resources.mjs';
export const planningAssumptions=s=>({autoSpreadConverter:s.settings?.planningAssumptions?.autoSpreadConverter!==false,converterWorkingDays:s.settings?.planningAssumptions?.converterWorkingDays===7?7:5});


// Planning commands never edit prior audit entries, archived weeks or source caches.
// Detach their containers while deeply copying the mutable planning model.
function planningDraft(s){const hot={...s},cold={};for(const key of ['audit','archives','projectPlanSnapshots','sourcePrograms','sourceReferences','sourceProjects','sourceExpertIdentities','imports'])if(Object.hasOwn(hot,key)){cold[key]=hot[key];delete hot[key]}const draft=copy(hot);Object.assign(draft,cold);if(s.audit)draft.audit=s.audit.slice();if(s.archives)draft.archives={...s.archives};return draft}

const undoActions=new Set(['allocate','allocate-group','allocate-days','allocate-fitting','return-group','delete-allocation','approve','approve-partial','unapprove','move-group','review']);
export function applyCommand(s,action,p,user,options={}){
 if(action==='undo-planning'){
  const entry=(s.planningUndo||[]).find(e=>e.id===p.undoId&&e.userId===user.id&&!e.undone);if(!entry)throw fail('این تغییر قابل بازگشت نیست.',409);
  if((s.planningUndo||[]).some(e=>e.userId===user.id&&!e.undone&&e.atIndex>entry.atIndex))throw fail('ابتدا تغییر جدیدتر خود را برگردانید.',409);
  const draft=planningDraft(s),refs=new Set();for(const key of ['allocations','requests'])for(const d of entry.changes[key]){const current=draft[key].find(x=>x.id===d.id);if(JSON.stringify(current||null)!==JSON.stringify(d.after))throw fail('این برنامه پس از تغییر شما ویرایش شده؛ بازگشت برای جلوگیری از حذف تغییر دیگری متوقف شد.',409);const a=d.before?.before||d.before||d.after?.before||d.after;if(a?.obligationId)refs.add(a.obligationId);if(!options.manager&&(d.before?.status==='confirmed'||d.after?.status==='confirmed'||key==='requests'&&current?.status!=='pending'))throw fail('بازگشت این تغییر به دسترسی مدیر نیاز دارد.',403);draft[key]=draft[key].filter(x=>x.id!==d.id);if(d.before)draft[key].push(copy(d.before))}
  if(options.allowedIds&&[...refs].some(id=>!options.allowedIds.has(id)))throw fail('به یکی از منابع این برنامه دسترسی ندارید.',403);
  for(const d of entry.changes.allocations){const a=d.before||d.after;if(a&&archived(a,today(options.now||new Date())))throw fail('برنامهٔ گذشته فقط خواندنی است.');if(d.before)validateAllocation(draft,d.before,today(options.now||new Date()),{ignoreId:d.id})}
  enforcePolicies(s,draft,p,user,options.now||new Date());draft.planningUndo.find(e=>e.id===entry.id).undone=true;for(const key of ['allocations','requests','exceptions','planningUndo','audit'])s[key]=draft[key];audit(s,user,'بازگشت تغییر برنامه',null,{undoId:entry.id},(options.now||new Date()).toISOString(),[...refs]);return {undoneId:entry.id,allocationIds:entry.changes.allocations.map(d=>d.id),allocations:entry.changes.allocations.filter(d=>d.before).map(d=>copy(d.before)),requestIds:entry.changes.requests.map(d=>d.id),requests:entry.changes.requests.filter(d=>d.before).map(d=>copy(d.before))}
 }
 if(options.undoNested||!undoActions.has(action))return executePlanningCommand(s,action,p,user,options);
 const before={allocations:copy(s.allocations),requests:copy(s.requests)},result=executePlanningCommand(s,action,p,user,{...options,undoNested:true}),changes={};let count=0;
 for(const key of ['allocations','requests']){const old=new Map(before[key].map(x=>[x.id,x])),next=new Map(s[key].map(x=>[x.id,x]));changes[key]=[...new Set([...old.keys(),...next.keys()])].filter(id=>JSON.stringify(old.get(id))!==JSON.stringify(next.get(id))).map(id=>({id,before:copy(old.get(id)||null),after:copy(next.get(id)||null)}));count+=changes[key].length}
 if(count){s.planningUndo||=[];const atIndex=(s.planningUndo.at(-1)?.atIndex||0)+1;s.planningUndo.push({id:randomUUID(),userId:user.id,atIndex,changes});if(s.planningUndo.length>200)s.planningUndo.splice(0,s.planningUndo.length-200)}return result
}
import {randomUUID,createHash} from 'node:crypto'
export const fail=(message,status=400,details)=>Object.assign(Error(message),{status,details})
export const kinds=['Implementation','Converter']
export const openStatuses=['Planned','Request To Plan Sprint','Waiting for Customer','Submit']
export const approvalStatuses=['Planned','Request To Plan Sprint']
export const absenceTypes=['مرخصی','مأموریت غیرمرتبط','آموزش داخلی','فعالیت داخلی','سایر عدم دسترسی']
export const day=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value?value:null
export const plusDays=(value,count)=>new Date(Date.parse(value)+count*86400000).toISOString().slice(0,10)
const weekCache=new Map();
export const week=value=>{if(typeof value!=='string')return plusDays(value,-((new Date(value).getUTCDay()+1)%7));if(weekCache.has(value))return weekCache.get(value);const result=plusDays(value,-((new Date(value).getUTCDay()+1)%7));if(weekCache.size>=4096)weekCache.clear();weekCache.set(value,result);return result}
export const today=(now=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)
export const dates=(from,to)=>{if(!day(from)||!day(to)||to<from||Date.parse(to)-Date.parse(from)>732*86400000)throw fail('بازهٔ تاریخ معتبر نیست؛ حداکثر دو سال انتخاب کنید.');const out=[];for(let d=from;d<=to;d=plusDays(d,1))out.push(d);return out}
export const weeks=(from,to)=>dates(week(from),week(to)).filter(d=>week(d)===d)
const sum=list=>list.reduce((n,x)=>n+x,0)
const copy=value=>structuredClone(value)
const text=(value,max=1000)=>{if(typeof value!=='string'||value.length>max)throw fail('متن واردشده معتبر نیست.');return value.trim()}
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0,20)
const same=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b)
const units=a=>sum(a.days.map(d=>d.units))
const archived=(a,now)=>a.days.some(d=>week(d.date)<week(now))
const noteActor=user=>({id:user.id,name:user.name})
function audit(s,user,action,before,after,now,obligationIds=[]){s.audit.push({id:randomUUID(),at:now,actor:noteActor(user),action,before:copy(before??null),after:copy(after??null),obligationIds:[...new Set(obligationIds)]})}
export const validationRules=[
 {id:'beforeSync',title:'استقرار قبل از سوئیچ، پیش از سینک نهایی',description:'بک‌لاگِ قبل از سوئیچ نباید در روز شروع سینک نهایی یا پس از آن قرار گیرد.',defaultMode:'block'},
 {id:'afterSync',title:'استقرار بعد از سوئیچ، پس از سینک نهایی',description:'بک‌لاگِ بعد از سوئیچ نباید در روز پایان سینک نهایی یا پیش از آن قرار گیرد.',defaultMode:'block'},
 {id:'referenceOrder',title:'حفظ ترتیب هفته‌های بک‌لاگ‌های پروژه',description:'بین دو تعهد مستقلِ هم‌نوع در یک پروژه، بک‌لاگ هفتهٔ دیرترِ CRM نباید در هفته‌ای زودتر شروع شود؛ روزهای داخل یک هفته مقایسه نمی‌شوند. بلوک‌های یک تعهد مستقل می‌مانند.',defaultMode:'block'},
 {id:'crmWeek',title:'اختلاف هفتهٔ تخصیص با CRM',description:'اگر هر روز تخصیص خارج از هفتهٔ Sprint Time باشد هشدار بده؛ تاریخ CRM تغییر نمی‌کند.',defaultMode:'warn'},
 {id:'expertOverlap',title:'تداخل ظرفیت کارشناس',description:'مجموع کار هر کارشناس با ظرفیت همان هفته مقایسه می‌شود؛ مرخصی و عدم دسترسی از ظرفیت اختصاصی نیز کسر می‌شود. هم‌پوشانی روزها به‌تنهایی تداخل نیست.',defaultMode:'warn'},
 {id:'absenceOverlap',title:'تداخل با عدم دسترسی',description:'برنامه با مرخصی، مأموریت یا سایر عدم دسترسی‌های ثبت‌شدهٔ کارشناس مقایسه شود.',defaultMode:'warn'},
 {id:'officialHoliday',title:'کار در تعطیل رسمی',description:'تخصیص در تعطیلات تقویم ذخیره‌شده را با هشدار مشخص کن؛ مرجع و اصلاح دستی در پیکربندی قابل مشاهده‌اند.',defaultMode:'warn'},
 {id:'nonWorkingDay',title:'استقرار در پنجشنبه یا جمعه',description:'روز کاری معمول استقرار شنبه تا چهارشنبه است؛ روز تقویمی کانورت محدود نمی‌شود.',defaultMode:'warn'},
 {id:'conversionDeadline',title:'کانورت پس از سوئیچ مؤثر',description:'پایان تخصیص کانورت با تاریخ سوئیچ مؤثر پروژه کنترل شود.',defaultMode:'warn'},
 {id:'unknownStage',title:'مرحله یا مرجع سینک نامشخص',description:'اگر مرحلهٔ تعهد یا تاریخ سینک نهایی برای کنترل وابستگی معلوم نیست، ابهام اعلام شود.',defaultMode:'off'},
 {id:'projectPriority',title:'ترتیب اولویت‌های CRM پروژه',description:'هفتهٔ پایان تعهد با اولویت عددی پایین‌تر نباید بعد از هفتهٔ شروع تعهد با اولویت بالاتر باشد؛ یک هفتهٔ مشترک مجاز است و اولویت‌های برابر مقایسه نمی‌شوند.',defaultMode:'warn'}
];
export function validationPolicies(s){return Object.fromEntries(validationRules.map(r=>[r.id,s.settings.validationPolicies?.[r.id]??r.defaultMode]))}
const validationDateFormatter=new Intl.DateTimeFormat('fa-IR',{dateStyle:'short',timeZone:'Asia/Tehran'});
const conflictRule={'کار در تعطیل رسمی':'officialHoliday','تداخل کارشناس':'expertOverlap','هم‌پوشانی با عدم دسترسی':'absenceOverlap','استقرار خارج روزهای معمول':'nonWorkingDay','تأخیر کانورت نسبت به سوئیچ':'conversionDeadline','تعارض ترتیب پروژه':'projectPriority'};
const normalizedTitle=o=>String(o.title||'').normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[‌\s]+/g,' ');
export function syncWindow(s,projectId,{source=false,index=null}={}){
 const candidates=index?(index.byProject.get(projectId)||[]):Object.values(s.obligations);
 const rows=candidates.filter(o=>o.projectId===projectId&&o.kind==='Converter'&&/سینک\s*نهایی|final\s*sync/i.test(normalizedTitle(o))&&o.week).sort((a,b)=>a.week.localeCompare(b.week));
 if(!rows.length)return null;
 const last=rows.at(-1).week,latest=rows.filter(o=>o.week===last);
 const ids=new Set(latest.map(o=>o.id));
 const allocations=index
  ?[...ids].flatMap(id=>index.byObligation.get(id)||[]).sort((a,b)=>index.order.get(a)-index.order.get(b))
  :s.allocations.filter(a=>ids.has(a.obligationId));
 const days=source?[]:allocations.flatMap(a=>a.days.map(d=>d.date)).sort();
 const complete=latest.every(o=>o.sizeUnits>0&&allocations.filter(a=>a.obligationId===o.id).reduce((n,a)=>n+units(a),0)>=o.sizeUnits),fallbackEnd=plusDays(last,6);return {start:days[0]||last,end:days.length&&complete?days.at(-1):[fallbackEnd,...days].sort().at(-1),source:days.length&&complete?'allocation':days.length?'partial-allocation-and-crm':'crm',allocationIds:allocations.map(a=>a.id)}
}
export function obligationStage(s,o,sourceReference=undefined){
 const title=normalizedTitle(o),before=/قبل\s*از\s*س[وؤیئ]+چ|before\s*switch/i.test(title),after=/بعد\s*از\s*س[وؤیئ]+چ|after\s*switch/i.test(title);
 if(before!==after)return before?'before':'after';if(before&&after)return 'unknown';
 const reference=sourceReference===undefined?syncWindow(s,o.projectId,{source:true}):sourceReference;if(reference&&o.week)return o.week<reference.start?'before':o.week>reference.end?'after':'unknown';return 'unknown'
}
export function validationIssues(s,current=today(),knownConflicts=null){
 const allocationIndex=planningIndex(s),allocationsById=new Map(s.allocations.map(a=>[a.id,a])),windows=new Map(),sourceWindows=new Map();
 // Keep the original allocation order in warning details and stable IDs.
 allocationIndex.order=new Map(s.allocations.map((a,i)=>[a,i]));
 const windowFor=(projectId,source=false)=>{const map=source?sourceWindows:windows;if(!map.has(projectId))map.set(projectId,syncWindow(s,projectId,{source,index:allocationIndex}));return map.get(projectId)};
 const out=[],policies=validationPolicies(s),add=(ruleId,o,allocationIds,message,details={})=>{if(policies[ruleId]==='off')return;out.push({id:hash([ruleId,policies[ruleId],s.settings.validationMessages?.[ruleId]||'',o.id,allocationIds.map(id=>allocationsById.get(id)?.blockId||id),{...details,...details.allocations?{allocations:details.allocations.map(id=>allocationsById.get(id)?.blockId||id)}:{}}]),ruleId,mode:policies[ruleId],type:validationRules.find(r=>r.id===ruleId).title,obligationId:o.id,customer:o.customer||'',project:o.project||'',allocationIds,message:s.settings.validationMessages?.[ruleId]?.trim()||message,details})};
 for(const a of s.allocations){const o=s.obligations[a.obligationId];if(!o)continue;
  if(o.week&&(o.kind==='Converter'&&a.assumedSchedule?a.days.map(d=>week(d.date)).sort()[0]!==o.week:a.days.some(d=>week(d.date)!==o.week)))add('crmWeek',o,[a.id],'هفتهٔ تخصیص با هفتهٔ مرجع CRM یکسان نیست.',{reference:o.week,weeks:[...new Set(a.days.map(d=>week(d.date)))]});
  if(o.kind!=='Implementation')continue;const phase=obligationStage(s,o,windowFor(o.projectId,true)),sync=windowFor(o.projectId);
  if(phase==='unknown'||!sync){add('unknownStage',o,[a.id],!sync?'هیچ سینک نهاییِ دارای هفته برای این پروژه در مرجع موجود نیست؛ کنترل وابستگی قابل تأیید نیست.':'مرحلهٔ این بک‌لاگ از عنوان یا هفتهٔ CRM مشخص نیست؛ کنترل وابستگی قابل تأیید نیست.');continue}
  const ids=[a.id,...sync.allocationIds];if(phase==='before'&&a.days.some(d=>d.date>=sync.start))add('beforeSync',o,ids,'این بک‌لاگ قبل از سوئیچ است و باید پیش از شروع سینک نهایی برنامه‌ریزی شود.',{syncStart:sync.start,syncEnd:sync.end,dates:a.days.map(d=>d.date),basis:sync.source});
  if(phase==='after'&&a.days.some(d=>d.date<=sync.end))add('afterSync',o,ids,'این بک‌لاگ بعد از سوئیچ است و باید پس از پایان سینک نهایی برنامه‌ریزی شود.',{syncStart:sync.start,syncEnd:sync.end,dates:a.days.map(d=>d.date),basis:sync.source});
 }
 if(policies.referenceOrder!=='off'){
  for(const [projectId,obligations] of allocationIndex.byProject){
   if(!projectId)continue;
   const rows=[];
   for(const o of obligations){
    if(!o.week)continue;
    const allocations=allocationIndex.byObligation.get(o.id)||[];
    if(!allocations.length)continue;
    let first;
    for(const a of allocations)for(const d of a.days)if(first===undefined||d.date<first)first=d.date;
    rows.push({o,allocations,first});
   }
   for(const earlier of rows)for(const later of rows){
    if(earlier.o.kind!==later.o.kind||earlier.o.week>=later.o.week||!((later.firstWeek??=week(later.first))<(earlier.firstWeek??=week(earlier.first))))continue;
    add('referenceOrder',later.o,[...earlier.allocations,...later.allocations].map(a=>a.id),'شروع بک‌لاگ هفتهٔ دیرتر، جلوتر از بک‌لاگ هفتهٔ زودترِ همین پروژه قرار گرفته است.',{earlierWeek:earlier.o.week,laterWeek:later.o.week,earlierStart:earlier.first,laterStart:later.first});
   }
  }
 }
 for(const c of knownConflicts||conflicts(s,current)){const ruleId=conflictRule[c.type],o=s.obligations[c.obligationId];if(!ruleId||!o)continue;const ids=c.allocationId?[c.allocationId,...(c.details.allocations||[])]:s.allocations.filter(a=>a.obligationId===o.id||a.obligationId===c.details.previous).map(a=>a.id);const count=out.length;const related=ids.map(id=>allocationsById.get(id)).filter(Boolean),dates=[...new Set(related.flatMap(a=>a.days.map(d=>d.date)))].filter(day=>related.filter(a=>a.days.some(d=>d.date===day)).length>1),context=ruleId==='expertOverlap'?'کارشناس: '+(s.experts.find(e=>e.id===related[0]?.expertId)?.name||'نامشخص')+'؛ برنامه‌های هم‌زمان: '+related.map(a=>{const row=s.obligations[a.obligationId];return (row?.customer||row?.project||'')+' — '+(row?.title||'')}).join(' / ')+'؛ تاریخ‌های هم‌پوشان (صرفاً اطلاع): '+dates.map(d=>validationDateFormatter.format(new Date(d+'T12:00:00Z'))).join('، '):'';add(ruleId,o,ids,c.details.message||c.type,{...c.details,...context?{context}:{}});if(out.length>count)out.at(-1).conflictId=c.id}
 return out
}
function enforcePolicies(before,after,p,user,now,precomputed=null){
 const previousAllocations=new Map(before.allocations.map(a=>[a.id,a])),nextAllocationIds=new Set(after.allocations.map(a=>a.id)),changed=new Set(after.allocations.filter(a=>!same(a,previousAllocations.get(a.id))).map(a=>a.id));for(const a of before.allocations)if(!nextAllocationIds.has(a.id))changed.add(a.id);
 for(const obligationId of new Set([...before.allocations,...after.allocations].filter(a=>changed.has(a.id)).map(a=>a.obligationId))){const o=after.obligations[obligationId];if(o?.kind!=='Implementation'||o.sizeUnits<=10||o.closed)continue;const team=after.allocations.filter(a=>a.obligationId===obligationId),expertIds=new Set(),teamWeeks=new Set();for(const a of team){if(expertIds.has(a.expertId))throw fail('این بکلاگ استقرار به چند نیرو در همان هفته نیاز دارد؛ هر بلوک را به کارشناس متفاوت تخصیص دهید.',422);expertIds.add(a.expertId);for(const d of a.days)teamWeeks.add(week(d.date))}if(teamWeeks.size>1)throw fail('بلوک‌های یک بکلاگ استقرار چندنیرویی باید در یک هفته باشند؛ برای تغییر هفته، همهٔ بلوک‌های تخصیص‌یافتهٔ آن را با هم جابه‌جا کنید.',422)}
 const changedProjects=new Set(Object.keys(after.plans).filter(id=>!same(after.plans[id],before.plans[id])));
 const syncProjects=new Set([...before.allocations,...after.allocations].filter(a=>changed.has(a.id)).map(a=>after.obligations[a.obligationId]||before.obligations[a.obligationId]).filter(o=>o?.kind==='Converter'&&/سینک\s*نهایی|final\s*sync/i.test(normalizedTitle(o))).map(o=>o.projectId));
 const issues=(precomputed||validationIssues(after,today(now))).filter(i=>syncProjects.has(after.obligations[i.obligationId]?.projectId)&&['beforeSync','afterSync','unknownStage'].includes(i.ruleId)||i.allocationIds.some(id=>changed.has(id))||changedProjects.has(after.obligations[i.obligationId]?.projectId));
 const blocks=issues.filter(i=>i.mode==='block');if(blocks.length)throw fail('این جابه‌جایی با قواعد جلوگیری‌کننده سازگار نیست؛ برنامه ذخیره نشد.',422,{validations:blocks});
 const warnings=issues.filter(i=>i.mode==='warn');if(!warnings.length)return;
 if(!p.confirmWarnings||!Array.isArray(p.warningIds)||warnings.some(i=>!p.warningIds.includes(i.id)))throw fail('هشدارهای زیر به تأیید صریح نیاز دارند؛ برای ادامه آن‌ها را بررسی کنید.',409,{warnings,validations:warnings});
 const reason=text(p.reason||'تأیید هشدار توسط کاربر',1000);for(const i of warnings){const accepted={reason,actor:noteActor(user),at:now.toISOString()};after.exceptions[i.id]=accepted;if(i.conflictId)after.exceptions[i.conflictId]=accepted};audit(after,user,'پذیرش هشدارهای اعتبارسنجی',null,{ruleIds:[...new Set(warnings.map(i=>i.ruleId))],warningIds:warnings.map(i=>i.id),reason},now.toISOString(),warnings.map(i=>i.obligationId))
}
function allocateFitting(s,p,user,options){
 if(Array.isArray(p.items)&&p.items.some(x=>x.week&&x.week!==p.week)){if(p.items.length>50||new Set(p.items.map(x=>x.blockId)).size!==p.items.length)throw fail('بلوک‌های متفاوت انتخاب کنید.');const draft=planningDraft(s),allocated=[],remaining=[];for(const item of p.items){const r=allocateFitting(draft,{...p,week:item.week||p.week,items:[{blockId:item.blockId}]},user,options);allocated.push(...r.allocated);remaining.push(...r.remaining)}for(const key of ['allocations','requests','plans','colors','exceptions','audit'])s[key]=draft[key];return {allocated,remaining,expertId:p.expertId,week:p.week}}
 const current=today(options.now||new Date());
 if(!Array.isArray(p.items)||!p.items.length||p.items.length>50||p.items.some(x=>!x||typeof x.blockId!=='string')||new Set(p.items.map(x=>x.blockId)).size!==p.items.length)throw fail('یک تا پنجاه بلوک متفاوت انتخاب کنید.');
 if(!day(p.week)||week(p.week)!==p.week||p.week<week(current))throw fail('هفتهٔ مقصد معتبر نیست؛ هفتهٔ گذشته قابل تخصیص نیست.');
 const draft=planningDraft(s),ex=draft.experts.find(e=>e.id===p.expertId);if(!ex?.active)throw fail('کارشناس مقصد باید فعال و معتبر باشد.');
 const capacityCache=new Map(),capacityFor=date=>{const w=week(date);if(!capacityCache.has(w))capacityCache.set(w,weeklyCapacity(draft,ex.id,w,0).units);return capacityCache.get(w)};
 const allocated=[],remaining=[],calendar=dates(p.week,plusDays(p.week,ex.kind==='Converter'&&planningAssumptions(s).autoSpreadConverter?363:6)).filter(date=>{const cap=capacityFor(date);return ![4,5].includes(new Date(date).getUTCDay())||cap>10&&(new Date(date).getUTCDay()===4||cap>12)||ex.kind==='Converter'&&planningAssumptions(s).converterWorkingDays===7});
 for(const {blockId} of p.items){
  try{
   const b=draft.blocks.find(b=>b.id===blockId),o=b&&draft.obligations[b.obligationId],existing=draft.allocations.find(a=>a.blockId===blockId);
   if(!b||!o)throw fail('بلوک پیدا نشد؛ فهرست تعهدات را تازه کنید.',404);
   if(o.closed||!openStatuses.includes(o.status))throw fail('وضعیت این تعهد اجازهٔ تخصیص نمی‌دهد.');
   if(ex.kind!==o.kind)throw fail('گروه تخصصی کارشناس با این بلوک یکسان نیست.');
   if(existing&&(existing.expertId!==ex.id||existing.status==='confirmed'))throw fail('این بلوک قبلاً تخصیص دارد؛ تکمیل آن فقط برای همان کارشناس و در حالت پیشنهادی مجاز است.',409);
   const required=b.units-(existing?sum(existing.days.map(d=>d.units)):0);
   if(!Number.isSafeInteger(required)||required<=0)throw fail('این بلوک کار تخصیص‌نیافته‌ای ندارد.',409);
   const used=sum(draft.allocations.filter(a=>a.expertId===ex.id).flatMap(a=>a.days.filter(d=>week(d.date)===p.week).map(d=>d.units))),free=Math.max(0,weeklyCapacity(draft,ex.id,p.week).units-used);
   if(ex.kind==='Implementation'&&required>free){remaining.push({blockId,code:'capacity',reason:'این بلوک کامل در ظرفیت آزاد همین هفته جا نمی‌شود.',requiredUnits:required,freeUnits:free,warnings:[],validations:[]});continue}
   let left=required;const candidateDays=copy(existing?.days||[]);
   for(const date of calendar){
    const other=draft.allocations.filter(a=>a.expertId===ex.id&&a.id!==existing?.id),usedOnDay=sum(other.flatMap(a=>a.days.filter(d=>d.date===date).map(d=>d.units)))+(candidateDays.find(d=>d.date===date)?.units||0),usedOnWeek=sum(other.flatMap(a=>a.days.filter(d=>week(d.date)===week(date)).map(d=>d.units)))+sum(candidateDays.filter(d=>week(d.date)===week(date)).map(d=>d.units)),weeklyFree=Math.max(0,capacityFor(date)-usedOnWeek);
    const units=Math.min(left,Math.max(0,2-usedOnDay),weeklyFree);if(!units)continue;
    const old=candidateDays.find(d=>d.date===date);if(old)old.units+=units;else candidateDays.push({date,units});left-=units;if(!left)break
   }
   if(left){remaining.push({blockId,code:'calendar',reason:'تمام کار باقیمانده در روزهای مجاز همین هفته جا نمی‌شود؛ بلوک شکسته یا به هفتهٔ بعد منتقل نشد.',requiredUnits:required,warnings:[],validations:[]});continue}
   const result=applyCommand(draft,'allocate',{id:existing?.id,blockId,expertId:ex.id,days:candidateDays.sort((a,b)=>a.date.localeCompare(b.date)),note:existing?.note||'',confirmWarnings:p.confirmWarnings,warningIds:p.warningIds,reason:p.reason},user,options);
   if(new Set(candidateDays.map(d=>week(d.date))).size>1){const stored=draft.allocations.find(a=>a.id===result.id);stored.assumedSchedule={source:'automatic-effort-spread',workingDays:ex.kind==='Converter'?planningAssumptions(s).converterWorkingDays:5,createdAt:(options.now||new Date()).toISOString(),originalObligationId:o.id};result.assumedSchedule=copy(stored.assumedSchedule)}
   allocated.push(result)
  }catch(e){if(!e.status)throw e;remaining.push({blockId,code:'validation',reason:e.message,warnings:e.details?.warnings||[],validations:e.details?.validations||[]})}
 }
 for(const key of ['allocations','requests','plans','colors','exceptions','audit'])s[key]=draft[key];
 return {allocated,remaining,expertId:ex.id,week:p.week}
}

function executePlanningCommand(s,action,p,user,options={}){
 if(action==='preview-fitting')return allocateFitting(planningDraft(s),p,user,options);
 if(action==='allocate-fitting')return allocateFitting(s,p,user,options);
 if(action==='approve-partial'){
  if(!options.manager)throw fail('این اقدام فقط برای مدیر ابزار مجاز است.',403);
  if(!Array.isArray(p.ids)||!p.ids.length||p.ids.length>2000||new Set(p.ids).size!==p.ids.length)throw fail('تخصیص‌ها را انتخاب کنید.');
  try{const approved=applyCommand(s,'approve',p,user,options);return {approved,problems:[]}}catch(e){if(!e.status)throw e}
  const ids=new Set(p.ids);
  const preview={...s,allocations:s.allocations.map(a=>ids.has(a.id)?{...a,status:'confirmed'}:a)};
  const precomputedValidationIssues=validationIssues(preview,today(options.now||new Date()));
  const approved=[],problems=[];for(const id of p.ids){try{approved.push(...applyCommand(s,'approve',{...p,ids:[id]},user,{...options,precomputedValidationIssues}))}catch(e){if(!e.status)throw e;problems.push({id,message:e.message,warnings:e.details?.warnings||[],validations:e.details?.validations||[]})}}
  return {approved,problems}
 }

 if(action==='approve'){
  // Approval changes only the selected allocations, archive entries, exceptions and new audit events.
  const ids=new Set(Array.isArray(p.ids)?p.ids:[]);
  const draft={
   ...s,
   allocations:s.allocations.map(a=>ids.has(a.id)?{...a}:a),
   archives:{...s.archives},
   exceptions:{...s.exceptions},
   audit:[]
  };
  const result=applyCommandCore(draft,action,p,user,options);
  enforcePolicies(s,draft,p,user,options.now||new Date(),options.precomputedValidationIssues);
  for(const key of ['allocations','archives','exceptions'])s[key]=draft[key];
  s.audit=s.audit.concat(draft.audit);
  return result;
 }
 if(!['allocate','allocate-group','allocate-days','delete-allocation','return-group','unapprove','move-group','review','switch'].includes(action))return applyCommandCore(s,action,p,user,options);
 const draft=planningDraft(s),result=applyCommandCore(draft,action,p,user,options),candidate=result?.requestId||result?.requestIds?.length?planningDraft(draft):draft;
 for(const id of [...(result?.requestId?[result.requestId]:[]),...(result?.requestIds||[])]){const request=candidate.requests.find(r=>r.id===id);candidate.allocations=candidate.allocations.filter(a=>a.id!==request.allocationId);if(request.after)candidate.allocations.push(request.after)}
 const auditLength=candidate.audit.length;enforcePolicies(s,candidate,p,user,options.now||new Date(),options.precomputedValidationIssues);if(candidate!==draft){draft.exceptions=candidate.exceptions;draft.audit.push(...candidate.audit.slice(auditLength))}for(const key of ['allocations','requests','plans','colors','exceptions','archives','audit'])s[key]=draft[key];return result
}
export function createPlanState(){return {schema:1,revision:0,experts:[],obligations:{},blocks:[],allocations:[],absences:[],requests:[],plans:{},colors:{},exceptions:{},archives:{},audit:[],settings:{defaultWeeks:null,syncOnEntry:false,periodic:false,intervalMinutes:60,crmView:null,crmViewName:'همه بکلاگ های استقرار و کانورت پروژه های اتوماسیون'},lastSync:null}}
export function crmViewReference(input){
 if(input===null)return null
 if(!input||!['system','personal'].includes(input.type)||typeof input.reference!=='string')throw fail('نوع یا نشانی ویوی CRM معتبر نیست.')
 let reference=input.reference.trim();if(/^https?:\/\//i.test(reference)){let url;try{url=new URL(reference)}catch{throw fail('لینک ویوی CRM معتبر نیست.')}if(url.protocol!=='https:'||url.hostname!=='crm.baridsoft.ir'||!/^\/Main\/main\.aspx$/i.test(url.pathname)||url.username||url.password)throw fail('لینک باید به ویوی CRM سازمان اشاره کند.');reference=url.searchParams.get('viewid')||''}
 const id=reference.replace(/^\{/,'').replace(/\}$/,'').toLowerCase();if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))throw fail('شناسهٔ ویوی CRM معتبر نیست.');return {type:input.type,id}
}
const initialExpertRoster=[
 ['مهدی عبدالحسین زاده','Implementation'],['امیرحسین مغازه ئی','Implementation'],['سیدسهیل علم الهدائی','Implementation'],['امیر سلیمانی','Implementation'],['محمدمهدی هادی فر','Implementation'],['زهرا رسول شیرازی','Implementation'],['سیدحامد ابراهیم‌ پور','Implementation'],['علی اکبر فرج اللهی','Implementation'],['سجاد گودرزی','Implementation'],['محمد جعفری','Implementation'],['حسین آزادپور مطلق','Implementation'],['علیرضا فیضی','Implementation'],['مجید قمی','Implementation'],['حمید باقریان موحد','Implementation'],
 ['مهران منصوری','Converter'],['امین حضوری','Converter'],['امیر امامی','Converter'],['جواد رهنما','Converter'],['محمد ارومیه','Converter']
]
export function seedInitialExperts(s,at=new Date().toISOString()){
 if(s.initialRosterVersion>=1)return 0
 const normalize=name=>name.normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\s\u200c]+/g,' ').trim()
 const known=new Set(s.experts.map(e=>normalize(e.name))),added=[];let order=Math.max(0,...s.experts.map(e=>e.order||0))
 for(const [name,kind] of initialExpertRoster){if(known.has(normalize(name)))continue;const expert={id:randomUUID(),name,kind,active:true,order:++order};s.experts.push(expert);added.push(expert);known.add(normalize(name))}
 s.initialRosterVersion=1
 if(added.length)audit(s,{id:'system',name:'سامانه'},'ثبت فهرست اولیهٔ کارشناسان',null,added,at)
 return added.length
}
export function coverage(s,id){const o=s.obligations[id],assigned=sum(s.allocations.filter(a=>a.obligationId===id).map(units));return {required:o?.sizeUnits??null,assigned,missing:o?.sizeUnits==null?null:Math.max(0,o.sizeUnits-assigned),excess:o?.sizeUnits==null?null:Math.max(0,assigned-o.sizeUnits)}}
function rebuild(s,o,index=null){
 const allocated=index?.allocated||new Set(s.allocations.map(a=>a.blockId)),blocks=index?(index.byObligation.get(o.id)||[]):s.blocks.filter(b=>b.obligationId===o.id),retained=blocks.filter(b=>allocated.has(b.id)),old=blocks.filter(b=>!allocated.has(b.id)),target=index?.pending||s.blocks;if(!index){s.blocks=s.blocks.filter(b=>b.obligationId!==o.id||allocated.has(b.id))}
 let remaining=Math.max(0,(o.sizeUnits||0)-sum(retained.map(b=>b.units))),blockIndex=0
 if(!o.projectId||!kinds.includes(o.kind)||!openStatuses.includes(o.status)||o.closed)return
 if(o.sizeUnits===0&&!retained.length){(index?target:s.blocks).push({id:old.find(b=>b.zeroEstimate)?.id||randomUUID(),obligationId:o.id,units:0,zeroEstimate:true});return}
 while(remaining>0){const amount=o.kind==='Implementation'?Math.min(10,remaining):remaining,previous=old[blockIndex++];(index?target:s.blocks).push({id:previous?.units===amount?previous.id:randomUUID(),obligationId:o.id,units:amount});remaining-=amount}
}
export function projectPlan(s,projectId,projectRows=null){
 if(!projectId)return {projectId:null,reference:null,effective:null,stage:'unknown',stageSource:'unknown',ambiguous:false}
 const rows=projectRows||Object.values(s.obligations).filter(o=>o.projectId===projectId),manual=s.plans[projectId]||{},syncs=rows.filter(o=>o.kind==='Converter'&&/سینک\s*نهایی|final\s*sync/i.test(o.title)&&o.week).sort((a,b)=>a.week.localeCompare(b.week)),reference=syncs.length?plusDays(syncs.at(-1).week,7):null
 const titles=rows.map(o=>o.title).join(' '),hasAfter=/بعد\s*از\s*س[وؤیئ]+چ|after\s*switch/i.test(titles),hasBefore=/قبل\s*از\s*س[وؤیئ]+چ|before\s*switch/i.test(titles)
 return {...manual,projectId,reference,effective:manual.date||reference,stage:manual.stage||(hasAfter&&!hasBefore?'after':hasBefore&&!hasAfter?'before':'unknown'),stageSource:manual.stage?'manager':hasAfter||hasBefore?'title':'unknown',ambiguous:!manual.stage&&hasAfter&&hasBefore}
}
export function customerColor(s,customerId){return s.colors[customerId]||['#e4f1eb','#f3e6ed','#e5ecf7','#f6ebd8','#eee7f4','#deefef','#eceecf'][parseInt(hash(customerId).slice(0,4),16)%7]}
export function allocationStage(s,a,date){const o=s.obligations[a.obligationId],p=projectPlan(s,o.projectId);return p.effective?(date>=p.effective?'after':'before'):p.stage}
export function applySnapshot(s,rows,user,at,{referenceIds=[],strictView=false}={}){
 archiveWeeks(s,at)
 if(!Array.isArray(rows)||rows.some(o=>!o.id||o.sizeUnits!==null&&(!Number.isSafeInteger(o.sizeUnits)||o.sizeUnits<0)))throw fail('دادهٔ CRM معتبر نیست؛ برنامهٔ قبلی حفظ شد.',502)
 const seen=new Set();for(const row of rows){if(seen.has(row.id))throw fail('شناسهٔ تکراری در پاسخ CRM؛ داده اعمال نشد.',502);seen.add(row.id)}
 if(strictView)s.activeViewIds=[...seen];
 let changed=0;const batchId=randomUUID(),previousAt=s.lastSync?.at||null,auditStart=s.audit.length;const references=new Set(referenceIds),rebuildIndex={allocated:new Set(s.allocations.map(a=>a.blockId)),byObligation:new Map(),pending:[],touched:new Set()};for(const b of s.blocks){if(!rebuildIndex.byObligation.has(b.obligationId))rebuildIndex.byObligation.set(b.obligationId,[]);rebuildIndex.byObligation.get(b.obligationId).push(b)}
 for(const row of rows){const before=s.obligations[row.id];if(!before&&(!kinds.includes(row.kind)||!openStatuses.includes(row.status)||row.closed)&&!references.has(row.id))continue;const next={...copy(row),readAt:at};if(!same(before&&Object.fromEntries(Object.entries(before).filter(([k])=>k!=='readAt')),row)){changed++;audit(s,user,'بازخوانی مرجع CRM',before,next,at,[row.id])}s.obligations[row.id]=next;rebuildIndex.touched.add(next.id);rebuild(s,next,rebuildIndex)}
 s.blocks=s.blocks.filter(b=>!rebuildIndex.touched.has(b.obligationId)||rebuildIndex.allocated.has(b.id)).concat(rebuildIndex.pending)
 for(const event of s.audit.slice(auditStart))if(event.action==='بازخوانی مرجع CRM')event.syncBatchId=batchId;
 s.lastSync={id:batchId,at,previousAt,by:noteActor(user),count:rows.length,changed,state:'success',source:s.settings.crmView?.name||s.settings.crmViewName||'همه بکلاگ های استقرار و کانورت پروژه های اتوماسیون'};
 s.crmSyncRuns=[...(s.crmSyncRuns||[]),copy(s.lastSync)].slice(-120)
 return s.lastSync
}
export function archiveDue(s,at){const current=week(today(new Date(at))),pending=w=>w<current&&!s.archives[w];return s.allocations.some(a=>a.days.some(d=>pending(week(d.date))))||s.absences.some(a=>weeks(a.from,a.to).some(pending))||(s.sourcePrograms||[]).some(p=>p.week&&pending(p.week))}
export function archiveWeeks(s,at){
 const now=today(new Date(at)),current=week(now),candidates=new Set([...s.allocations.flatMap(a=>a.days.map(d=>week(d.date))),...s.absences.flatMap(a=>dates(a.from,a.to).map(week)),...(s.sourcePrograms||[]).map(p=>p.week).filter(Boolean)].filter(w=>w<current))
 let count=0
 for(const w of candidates){if(s.archives[w])continue;const end=plusDays(w,6),allocations=s.allocations.flatMap(a=>{const ds=a.days.filter(d=>d.date>=w&&d.date<=end);return ds.length?[{...copy(a),days:copy(ds)}]:[]}),ids=new Set(allocations.map(a=>a.obligationId));s.archives[w]={week:w,at,experts:copy(s.experts),allocations,absences:copy(s.absences.filter(a=>a.from<=end&&a.to>=w)),obligations:Object.fromEntries([...ids].map(id=>[id,copy(s.obligations[id])])),coverage:Object.fromEntries([...ids].map(id=>[id,coverage(s,id)])),colors:Object.fromEntries([...new Set([...ids].map(id=>s.obligations[id].customerId))].map(id=>[id,customerColor(s,id)])),plans:Object.fromEntries([...new Set([...ids].map(id=>s.obligations[id].projectId))].map(id=>[id,copy(projectPlan(s,id))]))};count++;audit(s,{id:'system',name:'سامانه'},'آرشیو هفته',null,{week:w},at,[...ids])}
 return count
}
function planningIndex(s){const byObligation=new Map(),byExpert=new Map(),byProject=new Map(),weekUnits=new Map(),allocationWeeks=new Map();const push=(map,key,value)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(value)};for(const o of Object.values(s.obligations))push(byProject,o.projectId,o);for(const a of s.allocations){push(byObligation,a.obligationId,a);push(byExpert,a.expertId,a);allocationWeeks.set(a.id,[...new Set(a.days.map(d=>week(d.date)))]);for(const d of a.days){const key=a.expertId+'|'+week(d.date);weekUnits.set(key,(weekUnits.get(key)||0)+d.units)}}return {byObligation,byExpert,byProject,weekUnits,allocationWeeks}}
export function conflicts(s,now=today()){
 const index=planningIndex(s),expertsById=new Map(s.experts.map(e=>[e.id,e])),plans=new Map();const projectPlanFor=id=>{if(!plans.has(id))plans.set(id,projectPlan(s,id,index.byProject.get(id)||[]));return plans.get(id)};
 const capacities=new Map(),absencesByExpert=new Map();
 for(const absence of s.absences){if(!absencesByExpert.has(absence.expertId))absencesByExpert.set(absence.expertId,[]);absencesByExpert.get(absence.expertId).push(absence)}
 const capacity=(expert,date)=>{const key=expert+'|'+week(date);if(!capacities.has(key))capacities.set(key,weeklyCapacity(s,expert,date,0).units);return capacities.get(key)};
 const out=[],add=(type,o,details,allocationId=null)=>{const key=hash([type,o?.id,allocationId,details]);out.push({id:key,type,obligationId:o?.id||null,allocationId,customer:o?.customer||'',project:o?.project||'',details,exception:s.exceptions[key]||null})}
 for(const o of Object.values(s.obligations)){
  const list=index.byObligation.get(o.id)||[],assigned=sum(list.map(units)),c={required:o.sizeUnits??null,assigned,missing:o.sizeUnits==null?null:Math.max(0,o.sizeUnits-assigned),excess:o.sizeUnits==null?null:Math.max(0,assigned-o.sizeUnits)}
  if(!o.closed&&openStatuses.includes(o.status)&&!o.sizeUnits)add('برآورد صفر یا خالی',o,{size:o.sizeUnits})
  if(o.sprintDate&&o.backlogDate&&week(o.sprintDate)!==week(o.backlogDate))add('اختلاف تاریخ CRM',o,{sprint:o.sprintDate,backlog:o.backlogDate})
  if(o.mappingWarning)add('نیازمند بررسی مرجع',o,{message:o.mappingWarning})
  if(c.excess)add('مازاد پوشش',o,c)
  if(list.length&&c.missing)add('کسری پوشش',o,c)
  if(list.length&&(o.closed||!kinds.includes(o.kind)||!openStatuses.includes(o.status)))add('تغییر وضعیت یا نوع تعهد دارای برنامه',o,{status:o.status,kind:o.kind})
  if(list.some(a=>a.status==='confirmed')&&!approvalStatuses.includes(o.status))add('ناسازگاری وضعیت برنامه قطعی',o,{status:o.status})
  if(!o.closed&&list.some(a=>archived(a,now)))add('تعهد باز با برنامهٔ گذشته',o,{message:'پوشش برنامه‌ریزی‌شده حفظ شده؛ انجام واقعی از گذشت زمان استنتاج نمی‌شود.'})
  const plan=projectPlanFor(o.projectId)
  if(list.length&&(!plan.effective&&plan.stage==='unknown'||plan.ambiguous))add('ابهام مرحلهٔ سوئیچ',o,{stage:plan.stage})
  if(plan.date&&plan.reference&&plan.date!==plan.reference)add('اختلاف سوئیچ مؤثر و مرجع',o,{reference:plan.reference,effective:plan.date})
  for(const a of list){
   if(o.week&&(o.kind==='Converter'&&a.assumedSchedule?a.days.map(d=>week(d.date)).sort()[0]!==o.week:a.days.some(d=>week(d.date)!==o.week)))add('اختلاف هفتهٔ برنامه با Sprint CRM',o,{reference:o.week,weeks:[...new Set(a.days.map(d=>week(d.date)))]},a.id)
   const ex=expertsById.get(a.expertId)
   if(ex?.kind!==o.kind)add('تغییر گروه تخصصی',o,{expert:ex?.name,kind:o.kind},a.id)
   if(a.days.some(d=>week(d.date)!==o.week))add('اختلاف هفتهٔ تخصیص با CRM',o,{reference:o.week,weeks:[...new Set(a.days.map(d=>week(d.date)))]},a.id)
   if(o.kind==='Implementation'&&a.days.some(d=>[4,5].includes(new Date(d.date).getUTCDay())&&capacity(a.expertId,d.date)<=((new Date(d.date).getUTCDay()+1)%7)*2))add('استقرار خارج روزهای معمول',o,{days:a.days.filter(d=>[4,5].includes(new Date(d.date).getUTCDay())&&capacity(a.expertId,d.date)<=((new Date(d.date).getUTCDay()+1)%7)*2).map(d=>d.date)},a.id)
   if(o.kind==='Converter'&&plan.effective&&(plan.completion||a.days.at(-1)?.date)>=plan.effective)add('تأخیر کانورت نسبت به سوئیچ',o,{completion:plan.completion||a.days.at(-1)?.date,switch:plan.effective},a.id)
   if(a.days.some(d=>calendarHoliday(s,d.date)))add('کار در تعطیل رسمی',o,{days:a.days.filter(d=>calendarHoliday(s,d.date)).map(d=>({date:d.date,title:calendarHoliday(s,d.date).title}))},a.id)
   const absence=(absencesByExpert.get(a.expertId)||[]).filter(x=>a.days.some(d=>d.date>=x.from&&d.date<=x.to));if(absence.length)add('هم‌پوشانی با عدم دسترسی',o,{absenceIds:absence.map(x=>x.id)},a.id)
   const ownWeeks=index.allocationWeeks.get(a.id),overloaded=ownWeeks.filter(w=>(index.weekUnits.get(a.expertId+'|'+w)||0)>capacity(a.expertId,w));if(overloaded.length){const cumulative=(index.byExpert.get(a.expertId)||[]).filter(x=>x.id!==a.id&&index.allocationWeeks.get(x.id).some(w=>ownWeeks.includes(w)));add('تداخل کارشناس',o,{allocations:cumulative.filter(x=>x.days.some(d=>overloaded.includes(week(d.date)))).map(x=>x.id),message:'مجموع برنامهٔ کارشناس از ظرفیت تعیین‌شدهٔ همان هفته بیشتر است.',weeks:overloaded},a.id)}
  }
 }
 for(const projectId of new Set(Object.values(s.obligations).map(o=>o.projectId))){const rows=(index.byProject.get(projectId)||[]).filter(o=>Number.isFinite(o.priorityNumber)).sort((a,b)=>a.priorityNumber-b.priorityNumber);for(let i=1;i<rows.length;i++){const earlier=(index.byObligation.get(rows[i-1].id)||[]).flatMap(a=>a.days.map(d=>d.date)).sort(),later=(index.byObligation.get(rows[i].id)||[]).flatMap(a=>a.days.map(d=>d.date)).sort();if(rows[i-1].priorityNumber<rows[i].priorityNumber&&earlier.length&&later.length&&week(earlier.at(-1))>week(later[0]))add('تعارض ترتیب پروژه',rows[i],{previous:rows[i-1].id,previousEnd:earlier.at(-1),nextStart:later[0]})}}
 return out
}
function converterWeekDays(s,item,current){
 const block=s.blocks.find(b=>b.id===item.blockId),expert=s.experts.find(e=>e.id===item.expertId);
 if(s.obligations[block?.obligationId]?.kind!=='Converter'||expert?.kind!=='Converter'||!expert.active)throw fail('برنامهٔ هفتگی فقط برای کانورت با کارشناس فعال است.');
 const visits=item.weeks;
 if(!Array.isArray(visits)||!visits.length||visits.length>52||visits.some(v=>!v||!day(v.week)||week(v.week)!==v.week||v.week<week(current)||!Number.isSafeInteger(v.units)||v.units<1||v.units>14)||new Set(visits.map(v=>v.week)).size!==visits.length)throw fail('هفته‌های متفاوت و تعداد روز معتبر وارد کنید.');
 const existing=s.allocations.find(a=>a.id===item.id),chosen=new Map((existing?.days||[]).map(d=>[d.date,d.units]));
 if(sum([...chosen.values()])+sum(visits.map(v=>v.units))>block.units)throw fail('مجموع روزها از ماندهٔ تعهد بیشتر است.');
 for(const visit of visits){
  const cap=weeklyCapacity(s,expert.id,visit.week);
  let remaining=visit.units;
  if(remaining<=cap.free){
   const workDays=Math.min(7,Math.max(planningAssumptions(s).converterWorkingDays,Math.ceil(cap.grossUnits/2)));
   for(let i=0;i<workDays&&remaining;i++){
    const date=plusDays(visit.week,i),available=dayAvailability(s,expert.id,date);
    if(available.holiday||available.absence.length)continue;
    const units=Math.min(remaining,Math.max(0,2-available.used));
    if(units){chosen.set(date,(chosen.get(date)||0)+units);remaining-=units}
   }
  }
  if(remaining)throw fail('برای هفتهٔ '+visit.week+' به‌اندازهٔ روزهای واردشده ظرفیت آزاد وجود ندارد.',422);
 }
 return [...chosen].map(([date,units])=>({date,units}));
}

function validateAllocation(s,p,now,{ignoreId=null}={}){
 const b=s.blocks.find(b=>b.id===p.blockId),o=b&&s.obligations[b.obligationId],ex=s.experts.find(e=>e.id===p.expertId)
 if(!b||!o||o.closed||!openStatuses.includes(o.status))throw fail('بلوک یا وضعیت تعهد برای تخصیص معتبر نیست.')
 if(Array.isArray(s.activeViewIds)&&!s.activeViewIds.includes(o.id))throw fail('این تعهد در ویوی انتخاب‌شدهٔ فعلی نیست؛ بازخوانی CRM را انجام دهید.');
 if(!o.sizeUnits)throw fail('ابتدا برآورد تعهد را در CRM اصلاح کنید.')
 if(!ex?.active||ex.kind!==o.kind)throw fail('گروه کارشناس باید با تعهد یکسان و کارشناس فعال باشد.')
 if(!Array.isArray(p.days)||!p.days.length||p.days.length>732||p.days.some(d=>!day(d.date)||![1,2].includes(d.units)||week(d.date)<week(now)))throw fail('روزهای تخصیص معتبر نیست؛ برنامهٔ گذشته قابل تغییر نیست.')
 if(new Set(p.days.map(d=>d.date)).size!==p.days.length)throw fail('یک روز را دوباره انتخاب نکنید.')
 const other=s.allocations.find(a=>a.blockId===b.id&&a.id!==ignoreId);if(other)throw fail('این بلوک قبلاً به یک کارشناس تخصیص یافته؛ همان تخصیص را اصلاح کنید.',409)
 if(sum(p.days.map(d=>d.units))>b.units)throw fail('روزهای تخصیص از اندازهٔ بلوک بیشتر است.')
 return {blockId:b.id,obligationId:o.id,expertId:ex.id,days:copy(p.days).sort((a,b)=>a.date.localeCompare(b.date)),note:text(p.note||'',2000)}
}
function hardApproval(s,a,now){const o=s.obligations[a.obligationId],c=coverage(s,o.id),ex=s.experts.find(e=>e.id===a.expertId);if(archived(a,now))throw fail('برنامهٔ آرشیوشده قابل قطعی‌سازی نیست.');if(!approvalStatuses.includes(o.status)||o.closed)throw fail('وضعیت CRM اجازهٔ قطعی‌سازی نمی‌دهد.');if(!o.sizeUnits||c.missing||c.excess||ex?.kind!==o.kind)throw fail('پوشش کامل و معتبر تعهد برای قطعی‌سازی لازم است.')}

function applyCommandCore(s,action,p,user,{manager=false,capacityManager=false,now=new Date()}={}){
 const at=now.toISOString(),current=today(now);archiveWeeks(s,at)
 const manage=()=>{if(!manager)throw fail('این اقدام فقط برای مدیر ابزار مجاز است.',403)}
 if(action==='resource-capacity'){
  if(!manager&&!capacityManager)throw fail('مجوز ویرایش ظرفیت فعال نیست.',403);
  if(!['default','expert','week','override'].includes(p.scope))throw fail('نوع ظرفیت معتبر نیست.');
  if(p.units!==null&&(!Number.isSafeInteger(p.units)||p.units<0||p.units>14))throw fail('ظرفیت باید بین صفر و هفت روز و مضرب نیم‌روز باشد.');
  if(['expert','override'].includes(p.scope)&&!s.experts.some(e=>e.id===p.expertId))throw fail('کارشناس پیدا نشد.');
  if(['week','override'].includes(p.scope)&&(!day(p.week)||week(p.week)!==p.week||p.week<week(current)))throw fail('هفته معتبر و جاری یا آینده را انتخاب کنید.');
  const before=copy(resourceSettings(s)),c=copy(before),note=text(p.note||'',500);
  if(p.scope==='default'){if(p.units===null)throw fail('ظرفیت پایه را وارد کنید.');c.defaultUnits=p.units}
  else {const map=p.scope==='expert'?c.expertDefaults:p.scope==='week'?c.weeks:c.overrides,key=p.scope==='expert'?p.expertId:p.scope==='week'?p.week:p.expertId+'|'+p.week;if(p.units===null)delete map[key];else map[key]=p.scope==='expert'?p.units:{units:p.units,note}}
  s.settings.resourceCapacity=c;audit(s,user,'تغییر ظرفیت منابع',before,{...p,note},at);return c
 }
 if(action==='holiday-day'){
  manage();if(!day(p.date)||typeof p.holiday!=='boolean'||typeof p.title!=='string'||p.title.length>200)throw fail('تعطیلی و تاریخ معتبر نیست.');s.settings.holidayCalendar||={years:{},manual:{}};s.settings.holidayCalendar.manual||={};const before=s.settings.holidayCalendar.manual[p.date]||null;if(p.reset===true)delete s.settings.holidayCalendar.manual[p.date];else s.settings.holidayCalendar.manual[p.date]={holiday:p.holiday,title:p.title};audit(s,user,'اصلاح دستی تقویم تعطیلات',before,p,at);return s.settings.holidayCalendar
 }
 if(action==='holiday-auto'){manage();if(typeof p.enabled!=='boolean')throw fail('تنظیم تقویم معتبر نیست.');s.settings.holidayCalendar||={years:{},manual:{}};s.settings.holidayCalendar.auto=p.enabled;s.settings.holidayCalendar.syncUserId=user.id;audit(s,user,'تنظیم دریافت خودکار تعطیلات',null,p,at);return s.settings.holidayCalendar}
 if(action==='milestone-types'){

  manage();if(!Array.isArray(p.types)||p.types.length>30||new Set(p.types.map(t=>t.id)).size!==p.types.length||p.types.some(t=>!/^[-a-z0-9]{1,60}$/.test(t.id)||!t.name?.trim()||t.name.length>80||!/^#[0-9a-f]{6}$/i.test(t.color)||!['◆','●','▲','★'].includes(t.symbol)||!['manual','backlog','switch'].includes(t.source)||typeof t.active!=='boolean'))throw fail('نوع مایلستون معتبر نیست.');
  const previous=milestoneTypes(s);if(previous.some(t=>!p.types.some(n=>n.id===t.id)))throw fail('برای حفظ سوابق، نوع قبلی را غیرفعال کنید؛ حذف نکنید.');
  s.settings.milestoneTypes=copy(p.types);audit(s,user,'پیکربندی مایلستون‌ها',previous,p.types,at);return p.types
 }
 if(action==='crm-change-review'){
  if(Object.keys(p).some(k=>!['id','status','note','confirmWarnings','reason','warningIds'].includes(k))||!['unreviewed','seen','action','accepted'].includes(p.status))throw fail('وضعیت بررسی معتبر نیست.');
  const event=s.audit.find(a=>a.id===p.id&&a.action==='بازخوانی مرجع CRM');if(!event)throw fail('تغییر CRM پیدا نشد.',404);
  s.crmChangeReviews||={};const before=s.crmChangeReviews[p.id]||null,after={status:p.status,note:text(p.note||'',1000),at,actor:noteActor(user)};s.crmChangeReviews[p.id]=after;audit(s,user,'بررسی تغییر CRM',before,{changeId:p.id,...after},at,event.obligationIds);return {changeId:p.id,...after}
 }
 if(action==='expert'){
  manage();const existing=s.experts.find(e=>e.id===p.id),before=existing?copy(existing):null;if(!kinds.includes(p.kind)||typeof p.active!=='boolean'||!Number.isSafeInteger(p.order))throw fail('مشخصات کارشناس معتبر نیست.');if(before&&before.kind!==p.kind&&s.allocations.some(a=>a.expertId===before.id))throw fail('نوع کارشناس دارای برنامه را تغییر ندهید؛ کارشناس قبلی را غیرفعال کنید.');const after={id:before?.id||randomUUID(),name:text(p.name,150),kind:p.kind,active:p.active,order:p.order};if(!after.name)throw fail('نام کارشناس را بنویسید.');if(existing)Object.assign(existing,after);else s.experts.push(after);audit(s,user,'تنظیم کارشناس',before,after,at);return after
 }
 if(action==='planning-assumptions'){manage();if(Object.keys(p).some(k=>!['autoSpreadConverter','converterWorkingDays'].includes(k))||typeof p.autoSpreadConverter!=='boolean'||![5,7].includes(p.converterWorkingDays))throw fail('فرض‌های برنامه‌ریزی معتبر نیست.');const before=planningAssumptions(s);s.settings.planningAssumptions=copy(p);audit(s,user,'پیکربندی فرض‌های برنامه‌ریزی',before,p,at);return copy(p)}
 if(action==='validation-settings'){
  manage();if(!p.policies||typeof p.policies!=='object'||Array.isArray(p.policies)||Object.keys(p).some(k=>!['policies','messages'].includes(k))||Object.keys(p.policies).some(id=>!validationRules.some(r=>r.id===id))||validationRules.some(r=>!['off','warn','block'].includes(p.policies[r.id])))throw fail('حالت همهٔ اعتبارسنجی‌ها باید خاموش، هشدار یا جلوگیری باشد.');
  if(p.messages!==undefined&&(!p.messages||typeof p.messages!=='object'||Array.isArray(p.messages)||Object.entries(p.messages).some(([id,value])=>!validationRules.some(r=>r.id===id)||typeof value!=='string'||value.length>1000)))throw fail('متن هشدارها باید برای قواعد شناخته‌شده و حداکثر هزار نویسه باشد.');
  const before={policies:validationPolicies(s),messages:copy(s.settings.validationMessages||{})};s.settings.validationPolicies=copy(p.policies);if(p.messages!==undefined)s.settings.validationMessages=Object.fromEntries(Object.entries(p.messages).map(([id,value])=>[id,value.trim()]));audit(s,user,'پیکربندی اعتبارسنجی‌ها',before,{policies:s.settings.validationPolicies,messages:s.settings.validationMessages||{}},at);return copy(s.settings.validationPolicies)

 }
 if(action==='settings'){
  manage();const before=copy(s.settings);if(p.defaultWeeks!==null&&(!Number.isSafeInteger(p.defaultWeeks)||p.defaultWeeks<1||p.defaultWeeks>52)||typeof p.syncOnEntry!=='boolean'||typeof p.periodic!=='boolean'||!Number.isSafeInteger(p.intervalMinutes)||p.intervalMinutes<5||p.intervalMinutes>1440)throw fail('تنظیمات بازه و همگام‌سازی معتبر نیست.');s.settings={...s.settings,defaultWeeks:p.defaultWeeks,syncOnEntry:p.syncOnEntry,periodic:p.periodic,intervalMinutes:p.intervalMinutes,syncUserId:user.id,crmView:p.crmView===undefined?s.settings.crmView??null:crmViewReference(p.crmView),crmViewName:p.crmViewName===undefined?s.settings.crmViewName||'':text(p.crmViewName,200)};audit(s,user,'تنظیمات ابزار',before,s.settings,at);return
 }
 if(action==='color'){manage();if(typeof p.customerId!=='string'||!/^#[a-f0-9]{6}$/i.test(p.color))throw fail('رنگ معتبر نیست.');const before=s.colors[p.customerId];s.colors[p.customerId]=p.color;audit(s,user,'رنگ مشتری',before,{customerId:p.customerId,color:p.color},at);return}
 if(action==='switch'){manage();if(!Object.values(s.obligations).some(o=>o.projectId===p.projectId)&&!s.projectPlanCatalog?.projects?.some(o=>o.id===p.projectId)||p.date!==null&&!day(p.date)||p.completion!==null&&!day(p.completion)||!['before','after','unknown'].includes(p.stage))throw fail('مشخصات سوئیچ معتبر نیست.');const before=copy(s.plans[p.projectId]||{});s.plans[p.projectId]={date:p.date,completion:p.completion,stage:p.stage==='unknown'?null:p.stage,note:text(p.note||'',1000)};if(p.color!==undefined){if(!/^#[a-f0-9]{6}$/i.test(p.color))throw fail('رنگ معتبر نیست.');for(const o of Object.values(s.obligations).filter(o=>o.projectId===p.projectId))s.colors[o.customerId]=p.color}audit(s,user,'تعیین سوئیچ',before,s.plans[p.projectId],at,Object.values(s.obligations).filter(o=>o.projectId===p.projectId).map(o=>o.id));return}
 if(action==='absence'){
  const ex=s.experts.find(e=>e.id===p.expertId);if(!ex||!absenceTypes.includes(p.type)||!day(p.from)||!day(p.to)||p.to<p.from||week(p.from)<week(current))throw fail('عدم دسترسی و بازهٔ آن معتبر نیست.');dates(p.from,p.to);const existing=s.absences.find(a=>a.id===p.id),before=existing?copy(existing):null;if(before&&week(before.from)<week(current))throw fail('عدم دسترسی آرشیوشده قابل تغییر نیست.');const after={id:before?.id||randomUUID(),expertId:p.expertId,type:p.type,from:p.from,to:p.to,note:text(p.note||'',2000)};if(existing)Object.assign(existing,after);else s.absences.push(after);audit(s,user,'ثبت عدم دسترسی',before,after,at);return after
 }
 if(action==='delete-absence'){const a=s.absences.find(a=>a.id===p.id);if(!a)throw fail('عدم دسترسی پیدا نشد.',404);if(week(a.from)<week(current))throw fail('عدم دسترسی آرشیوشده قابل حذف نیست.');s.absences=s.absences.filter(x=>x!==a);audit(s,user,'حذف عدم دسترسی',a,null,at);return}
 if(action==='return-group'){
  if(!Array.isArray(p.ids)||!p.ids.length||p.ids.length>2000||new Set(p.ids).size!==p.ids.length)throw fail('یک یا چند تخصیص متفاوت انتخاب کنید.');const returnedIds=[],requestIds=[];
  for(const id of p.ids){const result=applyCommandCore(s,'delete-allocation',{id},user,{manager,now});if(result?.requestId)requestIds.push(result.requestId);else returnedIds.push(id)}return {returnedIds,requestIds}
 }
 if(action==='allocate-group'||action==='allocate-days'){if(!Array.isArray(p.items)||p.items.length<(action==='allocate-days'?1:2)||p.items.length>50||new Set(p.items.map(item=>item.blockId)).size!==p.items.length)throw fail('برای تخصیص گروهی، دو تا پنجاه بلوک متفاوت انتخاب کنید.');const draft=planningDraft(s),results=[];for(const item of p.items){if(!item||action==='allocate-group'&&(item.id||draft.allocations.some(a=>a.blockId===item.blockId))||action==='allocate-days'&&draft.allocations.some(a=>a.blockId===item.blockId&&(a.id!==item.id||a.status==='confirmed'||a.expertId!==item.expertId)))throw fail('بلوک دارای تخصیص را جداگانه ویرایش کنید.',409);const input=action==='allocate-days'&&Object.hasOwn(item,'weeks')?{...item,days:converterWeekDays(draft,item,current)}:item;const allocated=applyCommandCore(draft,'allocate',input,user,{manager,now});if(action==='allocate-days'&&new Set(allocated.days.map(d=>week(d.date))).size>1){allocated.assumedSchedule={source:'selected-working-days',createdAt:at,originalObligationId:allocated.obligationId};}results.push(allocated)}Object.assign(s,draft);return results}
 if(action==='allocate'||action==='delete-allocation'){
  const before=s.allocations.find(a=>a.id===p.id);if(p.id&&!before)throw fail('تخصیص پیدا نشد.',404);if(before&&archived(before,current))throw fail('برنامهٔ گذشته فقط خواندنی است.');if(before&&action==='allocate'&&p.blockId!==before.blockId)throw fail('بلوک یک تخصیص موجود قابل تعویض نیست.')
  const after=action==='allocate'?{...validateAllocation(s,p,current,{ignoreId:before?.id}),id:before?.id||randomUUID(),status:before?.status||'proposed',version:(before?.version||0)+1,...before?.assumedSchedule?{assumedSchedule:copy(before.assumedSchedule)}:{}}:null
  if(before?.status==='confirmed'&&!manager){if(s.requests.some(r=>r.allocationId===before.id&&r.status==='pending'))throw fail('درخواست تغییر این برنامه در انتظار بررسی است.',409);const request={id:randomUUID(),allocationId:before.id,baseVersion:before.version,before:copy(before),after,status:'pending',actor:noteActor(user),at};s.requests.push(request);audit(s,user,'درخواست تغییر برنامه قطعی',before,request,at,[before.obligationId]);return {requestId:request.id}}
  if(before)s.allocations=s.allocations.filter(a=>a!==before);if(after)s.allocations.push(after)
  if(after?.status==='confirmed'){hardApproval(s,after,current)}
  audit(s,user,after?'تخصیص یا جابه‌جایی':'حذف تخصیص',before,after,at,[after?.obligationId||before.obligationId]);return after
 }
 if(action==='unapprove'){manage();if(!Array.isArray(p.ids)||!p.ids.length||p.ids.length>2000||new Set(p.ids).size!==p.ids.length)throw fail('تخصیص‌ها را انتخاب کنید.');const list=p.ids.map(id=>s.allocations.find(a=>a.id===id));if(list.some(a=>!a||a.status!=='confirmed'||archived(a,current)))throw fail('فقط برنامه‌های قطعیِ قابل ویرایش را انتخاب کنید.');for(const a of list){const before=copy(a);a.status='proposed';a.version++;audit(s,user,'بازگرداندن به پیشنهادی',before,a,at,[a.obligationId])}return list.map(copy)}
 if(action==='approve'){
  manage();if(!Array.isArray(p.ids)||!p.ids.length||p.ids.length>2000||new Set(p.ids).size!==p.ids.length)throw fail('تخصیص‌ها را انتخاب کنید.');const list=p.ids.map(id=>s.allocations.find(a=>a.id===id));if(list.some(a=>!a))throw fail('یکی از تخصیص‌ها پیدا نشد.',409);for(const a of list)hardApproval(s,a,current);for(const a of list){const before=copy(a);a.status='confirmed';a.version++;audit(s,user,'قطعی‌سازی برنامه',before,a,at,[a.obligationId])}return list.map(copy)
 }
 if(action==='review'){
  manage();const r=s.requests.find(r=>r.id===p.id&&r.status==='pending');if(!r)throw fail('درخواست در انتظار بررسی پیدا نشد.',404);if(!['approve','reject'].includes(p.decision))throw fail('تصمیم معتبر نیست.');if(p.decision==='reject'){r.status='rejected';r.review={actor:noteActor(user),at,note:text(p.note||'',1000)};audit(s,user,'رد درخواست تغییر',r.before,r,at,[r.before.obligationId]);return}
  const old=s.allocations.find(a=>a.id===r.allocationId);if(!old||old.version!==r.baseVersion||archived(old,current))throw fail('برنامهٔ مبنا تغییر کرده یا آرشیو شده؛ درخواست باید دوباره تهیه شود.',409);s.allocations=s.allocations.filter(a=>a!==old);if(r.after){const a={...validateAllocation(s,r.after,current),id:old.id,status:'confirmed',version:old.version+1,...r.after.assumedSchedule?{assumedSchedule:copy(r.after.assumedSchedule)}:{}};s.allocations.push(a);hardApproval(s,a,current)}r.status='approved';r.review={actor:noteActor(user),at};audit(s,user,'تأیید درخواست تغییر',old,r.after,at,[old.obligationId]);return
 }
 if(action==='move-group'){
  manage();if(!Array.isArray(p.ids)||!p.ids.length||p.ids.length>2000||new Set(p.ids).size!==p.ids.length||!Number.isSafeInteger(p.delta)||Math.abs(p.delta)>365)throw fail('انتخاب برنامه و فاصلهٔ جابه‌جایی معتبر نیست.');const list=p.ids.map(id=>s.allocations.find(a=>a.id===id));if(list.some(a=>!a||archived(a,current)))throw fail('برنامهٔ گذشته قابل جابه‌جایی نیست.');for(const a of list){const before=copy(a),candidate={...a,expertId:p.expertId||a.expertId,days:a.days.map(d=>({...d,date:plusDays(d.date,p.delta)}))};Object.assign(a,validateAllocation(s,candidate,current,{ignoreId:a.id}),{version:a.version+1});audit(s,user,'جابه‌جایی گروهی',before,a,at,[a.obligationId])}for(const a of list.filter(a=>a.status==='confirmed'))hardApproval(s,a,current);return s.allocations.filter(a=>p.ids.includes(a.id)).map(copy)
 }
 if(action==='exception'){manage();const c=conflicts(s,current).find(c=>c.id===p.id);if(!c||!p.reason?.trim())throw fail('تناقض و علت پذیرش را مشخص کنید.');s.exceptions[c.id]={reason:text(p.reason,1000),actor:noteActor(user),at};audit(s,user,'پذیرش استثنا',null,{conflict:c.id,...s.exceptions[c.id]},at,c.obligationId?[c.obligationId]:[]);return}
 throw fail('عملیات شناخته نشد.',404)
}
export function planView(s,allowedIds,now=today()){
 const viewIds=Array.isArray(s.activeViewIds)?new Set(s.activeViewIds):null;
 const allowed=new Set(allowedIds.filter(id=>!viewIds||viewIds.has(id)));
 const selectObligations=obligations=>Object.fromEntries(Object.entries(obligations).filter(([id])=>allowed.has(id)));
 const selectAllocations=allocations=>allocations.filter(a=>allowed.has(a.obligationId));
 const audit=s.audit.filter(a=>!a.sourceReview&&(!a.obligationIds.length||a.obligationIds.every(id=>allowed.has(id))));
 const auditIds=new Set(audit.map(a=>a.id));
 const {appAccess,planningUndo,sourcePrograms,sourceReferences,sourceProjects,sourceExpertIdentities,imports,...visible}=s;
 const out=copy({
  ...visible,
  obligations:selectObligations(s.obligations),
  blocks:s.blocks.filter(b=>allowed.has(b.obligationId)),
  allocations:selectAllocations(s.allocations),
  requests:s.requests.filter(r=>allowed.has(r.before.obligationId)),
  audit,
  crmSyncRuns:(s.crmSyncRuns||[]).map(({id,at,previousAt,source})=>({id,at,previousAt,source})),
  crmChangeReviews:Object.fromEntries(Object.entries(s.crmChangeReviews||{}).filter(([id])=>auditIds.has(id))),
  archives:Object.fromEntries(Object.entries(s.archives).map(([w,a])=>[w,{
   ...a,obligations:selectObligations(a.obligations),allocations:selectAllocations(a.allocations)
  }]))
 });
 const blockObligations=new Set(out.blocks.map(b=>b.obligationId));
 for(const o of Object.values(out.obligations)){
  if(o.sizeUnits===0&&o.projectId&&kinds.includes(o.kind)&&openStatuses.includes(o.status)&&!o.closed&&!blockObligations.has(o.id)){
   out.blocks.push({id:'zero:'+o.id,obligationId:o.id,units:0,zeroEstimate:true});
   blockObligations.add(o.id);
  }
 }
 const allocationIndex=planningIndex(out);
 out.plans=Object.fromEntries([...allocationIndex.byProject].filter(([id])=>id).map(([id,rows])=>[id,projectPlan(out,id,rows)]));out.colors=Object.fromEntries([...new Set(Object.values(out.obligations).map(o=>o.customerId))].map(id=>[id,customerColor(s,id)]));out.conflicts=conflicts(out,now);out.exceptions=Object.fromEntries(out.conflicts.filter(c=>c.exception).map(c=>[c.id,c.exception]));for(const a of Object.values(out.archives)){const projects=new Set(Object.values(a.obligations).map(o=>o.projectId)),customers=new Set(Object.values(a.obligations).map(o=>o.customerId));a.plans=Object.fromEntries(Object.entries(a.plans||{}).filter(([id])=>projects.has(id)));a.colors=Object.fromEntries(Object.entries(a.colors||{}).filter(([id])=>customers.has(id)));a.coverage=Object.fromEntries(Object.entries(a.coverage||{}).filter(([id])=>allowed.has(id)))}out.coverage=Object.fromEntries(Object.values(out.obligations).map(o=>{const assigned=sum((allocationIndex.byObligation.get(o.id)||[]).map(units));return [o.id,{required:o.sizeUnits??null,assigned,missing:o.sizeUnits==null?null:Math.max(0,o.sizeUnits-assigned),excess:o.sizeUnits==null?null:Math.max(0,assigned-o.sizeUnits)}]}));for(const o of Object.values(out.obligations)){const list=allocationIndex.byObligation.get(o.id)||[],c=out.coverage[o.id],replan=list.length&&(o.closed||!kinds.includes(o.kind)||!openStatuses.includes(o.status)||c.excess||list.some(a=>a.status==='confirmed')&&(c.missing||!approvalStatuses.includes(o.status)));o.displayStatus=o.closed?'بسته‌شده در CRM':replan?'نیازمند بازبرنامه‌ریزی':list.length&&c.missing===0&&list.every(a=>a.status==='confirmed')?'برنامهٔ قطعی':list.length?'دارای برنامهٔ پیشنهادی':!o.sizeUnits||!o.projectId?'در انتظار بررسی':o.status==='Waiting for Customer'?'منتظر مشتری':o.status==='Submit'?'ثبت‌شده':o.status==='Request To Plan Sprint'?'درخواست برنامه‌ریزی':'برنامه‌ریزی‌شده'}out.validationIssues=validationIssues(out,now,out.conflicts);out.validationRules=copy(validationRules);out.settings.validationPolicies=validationPolicies(s);out.settings.planningAssumptions=planningAssumptions(s);out.today=now;return out
}
