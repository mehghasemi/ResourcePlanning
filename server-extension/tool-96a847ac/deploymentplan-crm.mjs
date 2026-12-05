
async function authorizedRecordIds(read,entity,ids){const unique=[...new Set(ids)],rows=[];for(let offset=0;offset<unique.length;offset+=200){const batches=[];for(let i=offset;i<Math.min(offset+200,unique.length);i+=50){const part=unique.slice(i,Math.min(i+50,offset+200));if(part.some(id=>!guid.test(id)))throw fail('شناسهٔ مرجع معتبر نیست.',502);batches.push(pages(read,entity.EntitySetName,{'$select':entity.PrimaryIdAttribute,'$filter':part.map(id=>entity.PrimaryIdAttribute+' eq '+id).join(' or ')}))}for(const batch of await Promise.all(batches))rows.push(...batch.value)}return rows}
import {readCrmPages} from '../../../crm-read-policy.mjs'
import {fail,kinds,openStatuses,approvalStatuses,crmViewReference,day,week,today,plusDays} from './deploymentplan-engine.mjs'
const guid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const norm=s=>String(s||'').toLowerCase().replace(/[ي]/g,'ی').replace(/ك/g,'ک').replace(/[\s_\-‌]/g,'')
const labels=x=>[x?.UserLocalizedLabel?.Label,...(x?.LocalizedLabels||[]).map(l=>l.Label)].filter(Boolean)
const label=(r,k)=>r[k+'@OData.Community.Display.V1.FormattedValue']||''
const key=f=>f?.AttributeType==='Lookup'||f?.AttributeType==='Customer'||f?.AttributeType==='Owner'?'_'+f.LogicalName+'_value':f?.LogicalName
const value=(r,f)=>f?r[key(f)]:null
const display=(r,f)=>f?label(r,key(f))||String(value(r,f)??''):''
const sourceDay=value=>{if(typeof value!=='string')return null;if(value.includes('T')){const date=new Date(value);return Number.isFinite(date.getTime())?today(date):null}return day(value)}
export function planningSprintDate(start,end,name){
 const from=sourceDay(start),to=sourceDay(end)
 if(from&&new Date(from).getUTCDay()===5&&/هفته|\bweek\b/i.test(name||'')){
  const saturday=plusDays(from,1),length=to?(Date.parse(to)-Date.parse(from))/86400000:null
  if(to&&length>=5&&length<=7&&week(to)===saturday)return {date:saturday,sourceDate:from,endDate:to,basis:'weekly-friday-boundary'}
  return {date:null,sourceDate:from,endDate:to,warning:'مرجع هفتگی از جمعه شروع شده اما پایان هم‌هفته تأیید نشده است؛ تاریخ برنامه‌ریزی نیازمند بررسی است.'}
 }
 return {date:from||to,sourceDate:from,endDate:to,basis:'source-date'}
}
const inList=(f,names)=>names.map(norm).includes(norm(f.LogicalName))||labels(f.DisplayName).some(l=>names.map(norm).includes(norm(l)))
function field(e,names,required=false){const f=names.map(name=>e.fields.find(candidate=>inList(candidate,[name]))).find(Boolean);if(required&&!f)throw fail('فیلد لازم در CRM تأیید نشد: '+names[0],422);return f}
const select=(...fields)=>[...new Set(fields.flat().filter(Boolean).map(f=>typeof f==='string'?f:key(f)))].join(',')
const pages=(read,r,p)=>readCrmPages(read,r,p,{requireComplete:true,maxPages:1000,maxRows:50000,maxMs:540000})
export const temporaryPlanningViewName='همه بکلاگ های استقرار و کانورت پروژه های اتوماسیون'
const viewName=value=>String(value||'').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\s\u200c]+/g,' ').trim()
const isCaseView=row=>['incident','112'].includes(String(row.returnedtypecode))&&row.statecode!==1
export async function listPlanningViews(read){
 const sources=[['system','savedqueries','savedqueryid'],['personal','userqueries','userqueryid']]
 const results=await Promise.all(sources.map(async([type,resource,idField])=>{try{return {type,idField,result:await pages(read,resource,{'$select':`${idField},name,returnedtypecode,statecode`})}}catch(e){if(e.status===403)return {denied:true};throw e}}))
 if(results.every(result=>result.denied))throw fail('حساب CRM به فهرست ویوها دسترسی ندارد.',403)
 const views=[];for(const source of results){if(source.denied)continue;for(const row of source.result.value)if(isCaseView(row)&&guid.test(row[source.idField]||''))views.push({type:source.type,id:row[source.idField].toLowerCase(),name:String(row.name||'')})}
 return views.sort((a,b)=>a.name.localeCompare(b.name,'fa')||a.type.localeCompare(b.type))
}

export async function resolvePlanningView(read,input){
 if(input?.name){if(!['auto','system','personal'].includes(input.type)||viewName(input.name)!==viewName(temporaryPlanningViewName))throw fail('نام ویوی موقت CRM معتبر نیست.');const views=await listPlanningViews(read),types=input.type==='auto'?['system','personal']:[input.type];for(const type of types){const matches=views.filter(v=>v.type===type&&viewName(v.name)===viewName(input.name));if(matches.length>1)throw fail('چند ویو با این نام پیدا شد؛ شناسهٔ ویو را ثبت کنید.',422);if(matches.length)return matches[0]}throw fail('ویوی موقت تعهدات در CRM پیدا نشد؛ لینک یا شناسهٔ آن را ثبت کنید.',422)}
 return verifyPlanningView(read,{type:input?.type,reference:input?.id||input?.reference})
}
export async function verifyPlanningView(read,input){
 const view=crmViewReference(input),resource=view?.type==='personal'?'userqueries':'savedqueries',idField=view?.type==='personal'?'userqueryid':'savedqueryid'
 if(!view)throw fail('لینک یا شناسهٔ ویو را وارد کنید.')
 const response=await read(resource,{'$select':`${idField},name,returnedtypecode,statecode`,'$filter':`${idField} eq ${view.id}`,'$top':1}),record=response.value?.[0]
 if(!record||record[idField]?.toLowerCase()!==view.id)throw fail('ویو با حساب سازمانی فعلی پیدا نشد یا دسترسی به آن ندارید.',404)
 if(!isCaseView(record))throw fail('این ویو باید از نوع تعهدات CRM (incident) و فعال باشد.',422)
 return {...view,name:record.name||'ویوی بدون نام'}
}
async function entity(read,name){
 const result=await pages(read,'EntityDefinitions',{'$select':'LogicalName,EntitySetName,PrimaryIdAttribute,PrimaryNameAttribute','$filter':"LogicalName eq '"+name+"'"}),e=result.value[0];if(!e||!/^[a-z][a-z0-9_]*$/i.test(e.EntitySetName))throw fail('ساختار موجودیت CRM تأیید نشد: '+name,422)
 const a=await pages(read,"EntityDefinitions(LogicalName='"+name+"')/Attributes",{'$select':'LogicalName,AttributeType,DisplayName,IsValidForRead,IsSecured'});e.fields=a.value.filter(f=>f.IsValidForRead===true&&!f.IsSecured);return e
}
async function options(read,e,f){
 const type={Picklist:'Picklist',Status:'Status',State:'State'}[f.AttributeType];if(!type)return []
 const o=await read("EntityDefinitions(LogicalName='"+e.LogicalName+"')/Attributes(LogicalName='"+f.LogicalName+"')/Microsoft.Dynamics.CRM."+type+"AttributeMetadata",{'$expand':'OptionSet'});return (o.OptionSet?.Options||[]).map(x=>({value:x.Value,labels:labels(x.Label)}))
}
async function lookupTargets(read,e,f){if(!f||!['Lookup','Customer'].includes(f.AttributeType))return [];const r=await pages(read,"EntityDefinitions(LogicalName='"+e.LogicalName+"')/Attributes/Microsoft.Dynamics.CRM.LookupAttributeMetadata",{'$select':'LogicalName,Targets','$filter':"LogicalName eq '"+f.LogicalName+"'"});return r.value[0]?.Targets||[]}
async function metadataTasks(tasks){const out=[];for(let i=0;i<tasks.length;i+=3)out.push(...await Promise.all(tasks.slice(i,i+3).map(task=>task())));return out}
export async function planningMetadata(read){
 const [incident,project,account]=await Promise.all([entity(read,'incident'),entity(read,'brd_project'),entity(read,'account').catch(e=>{if(e.status===403)return null;throw e})]);const f={state:field(incident,['statecode'],true),kind:field(incident,['brd_employeebacklogtype','Employee Backlog Type'],true),size:field(incident,['brd_estimatedsize','brd_estimate','Estimated Size'],true),sprint:field(incident,['brd_sprinttime','Sprint Time'],true),release:field(incident,['brd_releasetime','Release Time']),connectedOrder:field(incident,['Order متصل','سفارش متصل','Connected Order','Related Order','brd_connectedorder','brd_relatedorder']),backlog:field(incident,['brd_backlogdate','BacklogDate'],true),priorityNumber:field(incident,['brd_projectprioritynumber','brd_projectpriority','Project Priority Number'],true),project:field(incident,['brd_project','Project'],true),customer:field(incident,['brd_account','customerid','Account'],true),priority:field(incident,['prioritycode','Priority']),title:field(incident,['title'],true),number:field(incident,['ticketnumber'],true),backlogNumber:field(incident,['number']),responsible:field(incident,['Responsible','brd_responsible']),productService:field(incident,['Product Service','Product / Service','Product/Service','brd_productservice','Service','brd_service'])}
 const statusFields=incident.fields.filter(a=>['statuscode','brd_backlogstatusreason'].includes(a.LogicalName));
 const [projectTargets,kindOptions,statusEntries,stateOptions,sprintTargets]=await metadataTasks([
 ()=>lookupTargets(read,incident,f.project),()=>options(read,incident,f.kind),()=>Promise.all(statusFields.map(async sf=>[sf.LogicalName,await options(read,incident,sf)])),
 ()=>options(read,incident,f.state),()=>f.sprint.AttributeType==='Lookup'?lookupTargets(read,incident,f.sprint):Promise.resolve([])]);
 if(!projectTargets.includes('brd_project'))throw fail('رابطهٔ بک‌لاگ با پروژه در CRM تأیید نشد.',422);
 const kindValues={};for(const name of kinds){const matches=kindOptions.filter(o=>o.labels.some(l=>norm(l)===norm(name)));if(matches.length!==1)throw fail('نگاشت نوع '+name+' در CRM یکتا نیست.',422);kindValues[name]=matches[0].value}
 const statusMaps=Object.fromEntries(statusEntries);
 const aliases={'Planned':['Planned','برنامه‌ریزی‌شده'],'Request To Plan Sprint':['Request To Plan Sprint','درخواست برنامه‌ریزی اسپرینت'],'Waiting for Customer':['Waiting for Customer','منتظر مشتری'],'Submit':['Submit','ثبت‌شده']},statusValues={}
 for(const status of openStatuses){const matched=statusFields.flatMap(sf=>(statusMaps[sf.LogicalName]||[]).filter(o=>o.labels.some(l=>aliases[status].map(norm).includes(norm(l)))).map(o=>({field:sf.LogicalName,value:o.value})));if(!matched.length)throw fail('وضعیت '+status+' در CRM تأیید نشد.',422);statusValues[status]=matched}
 const active=stateOptions.filter(o=>o.labels.some(l=>['active','فعال'].includes(norm(l))));if(active.length!==1)throw fail('وضعیت فعال در metadata CRM تأیید نشد.',422);const activeState=active[0].value;
 const planningStatusField=statusFields.find(sf=>openStatuses.every(status=>(statusValues[status]||[]).some(x=>x.field===sf.LogicalName)))?.LogicalName||null;if(planningStatusField)for(const status of openStatuses)statusValues[status]=statusValues[status].filter(x=>x.field===planningStatusField);
 const pf={status:field(project,['statuscode']),name:field(project,[project.PrimaryNameAttribute],true),manager:field(project,['brd_projectmanager','Project Manager']),customer:field(project,['brd_customer','customerid','Customer','مشتری','brd_account','Account']),province:field(project,['brd_province','address1_stateorprovince','Province']),city:field(project,['brd_city','address1_city','City'])}
 let sprint=null;if(f.sprint.AttributeType==='Lookup'){const targets=sprintTargets;if(targets.length!==1)throw fail('رابطهٔ هفتهٔ مرجع در CRM یکتا نیست.',422);const e=await entity(read,targets[0]);sprint={...e,date:field(e,['brd_startdate','brd_starttime','brd_fromdate','brd_start','Start Date','تاریخ شروع']),end:field(e,['brd_enddate','brd_endtime','brd_todate','End Date','To Date','تاریخ پایان'])}}
 return {incident,f,kindValues,kindOptions,statusFields,statusMaps,statusValues,activeState,stateOptions,planningStatusField,project,pf,sprint,account}
}
async function byIds(read,e,ids,fields){const parts=[];for(let i=0;i<ids.length;i+=100){const part=ids.slice(i,i+100);if(part.some(id=>!guid.test(id)))throw fail('شناسهٔ مرجع معتبر نیست.',502);parts.push(part)}const results=[];for(let i=0;i<parts.length;i+=8){const batch=parts.slice(i,i+8);results.push(...await Promise.all(batch.map(part=>pages(read,e.EntitySetName,{'$select':select(e.PrimaryIdAttribute,fields),'$filter':part.map(id=>e.PrimaryIdAttribute+' eq '+id).join(' or ')}))))}return results.flatMap(r=>r.value)}
function normalizeRows(rows,meta,projects,sprints,accounts){
 const {f,pf}=meta,projectMap=new Map(projects.map(r=>[r[meta.project.PrimaryIdAttribute],r])),sprintMap=new Map(sprints.map(r=>[r[meta.sprint?.PrimaryIdAttribute],r])),accountMap=new Map(accounts.map(r=>[String(r[meta.account?.PrimaryIdAttribute]).toLowerCase(),r]))
 return rows.map(r=>{
  const id=r[meta.incident.PrimaryIdAttribute];if(!guid.test(id||''))throw fail('شناسهٔ بک‌لاگ معتبر نیست.',502)
  const rawProject=value(r,f.project);if(rawProject&&!guid.test(rawProject))throw fail('شناسهٔ پروژهٔ CRM معتبر نیست؛ دریافت اعمال نشد.',502);const projectId=rawProject||null,pr=projectMap.get(projectId)
  const kind=kinds.find(k=>meta.kindValues[k]===value(r,f.kind))||display(r,f.kind),sizeRaw=value(r,f.size),sizeUnits=sizeRaw==null?null:Number(sizeRaw);if(sizeUnits!==null&&(!Number.isSafeInteger(sizeUnits)||sizeUnits<0))throw fail('اندازهٔ CRM باید تعداد دقیق نیم‌روز باشد؛ گردکردن انجام نشد.',422)
  const matches=openStatuses.filter(status=>meta.statusValues[status].some(x=>r[x.field]===x.value)),statusText=meta.statusFields.map(sf=>display(r,sf)).join(' / '),primaryStatus=meta.planningStatusField?display(r,meta.statusFields.find(sf=>sf.LogicalName===meta.planningStatusField)):statusText,closed=/done|resolved|cancel|problem solved|بسته|لغو|انجام شد/i.test(primaryStatus)||r[key(f.state)]!==undefined&&r[key(f.state)]!==meta.activeState,status=closed?'Closed':matches.length===1?matches[0]:statusText
  let sprintDate=null,sprintSourceDate=null,sprintEndDate=null,sprintBasis=null,mappingWarning=projectId?'':'لینک پروژه در CRM ثبت نشده است؛ تعهد تا تکمیل مرجع قابل تخصیص نیست.';const raw=value(r,f.sprint),sp=meta.sprint&&sprintMap.get(raw)
  if(meta.sprint){const start=sp&&value(sp,meta.sprint.date),end=sp&&value(sp,meta.sprint.end),resolved=planningSprintDate(start,end,sp?.[meta.sprint.PrimaryNameAttribute]||display(r,f.sprint));sprintDate=resolved.date;sprintSourceDate=resolved.sourceDate;sprintEndDate=resolved.endDate;sprintBasis=resolved.basis||null;if(raw&&!sprintDate)mappingWarning=[mappingWarning,resolved.warning||'تاریخ هفتهٔ Sprint Time از مرجع CRM قابل تأیید نیست.'].filter(Boolean).join(' ')}
  else if(f.sprint.AttributeType==='DateTime')sprintDate=sourceDay(raw)
  if(sprintDate&&['2029-03-19','2029-03-29'].includes(sprintDate)){sprintDate=null;mappingWarning=[mappingWarning,'تاریخ نمادین مورد اختلاف در سند؛ هفته نیازمند بررسی مرجع CRM است.'].filter(Boolean).join(' ')}
  const customerId=value(pr||{},pf.customer)||value(r,f.customer)||null;if(customerId&&!guid.test(customerId))throw fail('شناسهٔ مشتری بک‌لاگ در CRM معتبر نیست؛ دریافت اعمال نشد.',422);if(!customerId)mappingWarning=[mappingWarning,'مشتری در مرجع CRM ثبت نشده است؛ این تعهد نیازمند بررسی است.'].filter(Boolean).join(' ');const account=accountMap.get(String(customerId).toLowerCase()),geo=(names)=>{const af=meta.account&&field(meta.account,names);return account&&af?display(account,af):''}
  return {id:id.toLowerCase(),number:display(r,f.number),backlogNumber:display(r,f.backlogNumber),title:display(r,f.title),kind,employeeBacklogType:display(r,f.kind)||kind,responsible:display(r,f.responsible),productService:display(r,f.productService),sizeUnits,status,sourceStatus:statusText,closed,projectId,projectStatus:pr?display(pr,pf.status):'',project:pr?display(pr,pf.name):display(r,f.project),customerId,customerRecordId:accountMap.has(String(customerId).toLowerCase())?customerId:null,customer:pr&&pf.customer?display(pr,pf.customer)||display(r,f.customer):display(r,f.customer),manager:pr?display(pr,pf.manager):'',province:pr&&display(pr,pf.province)||geo(['brd_province','address1_stateorprovince','Province']),city:pr&&display(pr,pf.city)||geo(['brd_city','address1_city','City']),week:sprintDate?week(sprintDate):null,sprintDate,sprintSourceDate,sprintEndDate,sprintBasis,sprint:display(r,f.sprint),release:display(r,f.release),releaseFieldFound:Boolean(f.release),connectedOrder:display(r,f.connectedOrder),connectedOrderFieldFound:Boolean(f.connectedOrder),backlogDate:sourceDay(value(r,f.backlog)),priorityNumber:value(r,f.priorityNumber)==null?null:Number(value(r,f.priorityNumber)),priority:display(r,f.priority),mappingWarning,url:'https://crm.baridsoft.ir/Main/main.aspx?pagetype=entityrecord&etn=incident&id='+id}
 })
}
export async function fetchPlanningSnapshot(read,meta,knownIds=[],progress=()=>{},viewReference=null,selectedIds=null,{membershipOnly=false}={}){
 if (viewReference) {
  if (selectedIds !== null && (!Array.isArray(selectedIds) || !selectedIds.length || selectedIds.length > 50 ||
      selectedIds.some(id => typeof id !== 'string' || id.length !== 36 || !guid.test(id)))) {
   throw fail('شناسهٔ بکلاگ برای بررسی ویو معتبر نیست.',422)
  }
  progress('یافتن ویوی تعهدات CRM')
  // An explicit, already configured View can be queried while its metadata is
  // verified. Never hydrate or publish results until both checks succeed.
  const explicit = selectedIds && !viewReference.name ? crmViewReference({type:viewReference.type,reference:viewReference.id||viewReference.reference}) : null
  const selectedRead = explicit ? pages(read,meta.incident.EntitySetName,{[explicit.type==='personal'?'userQuery':'savedQuery']:explicit.id,$filter:[...new Set(selectedIds.map(id=>id.toLowerCase()))].map(id=>'incidentid eq '+id).join(' or ')}) : null
  const [view,selectedResult] = await Promise.all([resolvePlanningView(read, viewReference),selectedRead])
  if (!guid.test(view.id || '')) throw fail('شناسهٔ ویوی CRM معتبر نیست.',422)
  const query = view.type === 'personal' ? {userQuery:view.id} : {savedQuery:view.id}
  const requested = selectedIds && new Set(selectedIds.map(id => id.toLowerCase()))
  if (requested) query.$filter = [...requested].map(id => 'incidentid eq ' + id).join(' or ')
  progress((requested ? 'بررسی بکلاگ‌های انتخاب‌شده در ویوی ' : 'دریافت همهٔ صفحه‌های ویوی ') + view.name)
  const result = selectedResult || await pages(read, meta.incident.EntitySetName, query)
  const idField = meta.incident.PrimaryIdAttribute
  const members = new Set()
  for (const row of result.value) {
   const id = row[idField]
   if (typeof id !== 'string' || !guid.test(id)) throw fail('ویوی CRM شناسهٔ معتبر تعهد برنمی‌گرداند.',422)
   if (requested && !requested.has(id.toLowerCase())) throw fail('CRM فیلتر شناسهٔ ویو را اعمال نکرد؛ نتیجه استفاده نشد.',502)
   members.add(id.toLowerCase())
  }
  if(membershipOnly)return [...members].map(id=>({id}));
  const fields = select(idField, Object.values(meta.f), meta.statusFields, 'statecode')
  const records = await byIds(read, meta.incident, [...members], fields)
  const received=new Set();for(const record of records){const id=record[idField]?.toLowerCase();if(!members.has(id)||received.has(id))throw fail('جزئیات ویوی CRM خارج از دامنه یا تکراری است؛ برنامهٔ قبلی حفظ شد.',502);received.add(id)}
  if(received.size!==members.size)throw fail('جزئیات همهٔ بکلاگ‌های ویو دریافت نشد؛ برنامهٔ قبلی حفظ شد. دوباره بازخوانی کنید.',502)
  return hydratePlanningRecords(read, meta, records, progress)
 }
 progress('دریافت همهٔ صفحه‌های تعهدات مجاز CRM')
 const kindFilter='('+Object.values(meta.kindValues).map(v=>key(meta.f.kind)+' eq '+Number(v)).join(' or ')+')',states=[...new Set(Object.values(meta.statusValues).flat().map(x=>x.field+' eq '+Number(x.value)))],fields=select(meta.incident.PrimaryIdAttribute,Object.values(meta.f),meta.statusFields,'statecode'),incoming=await pages(read,meta.incident.EntitySetName,{'$select':fields,'$filter':key(meta.f.state)+' eq '+Number(meta.activeState)+' and '+kindFilter+' and ('+states.join(' or ')+')','$orderby':meta.incident.PrimaryIdAttribute+' asc'})
 const map=new Map(incoming.value.map(r=>[r[meta.incident.PrimaryIdAttribute],r])),tracked=knownIds.filter(id=>!map.has(id));if(tracked.length){progress('بررسی وضعیت شناسه‌های قبلی بدون بازخوانی تاریخچه');for(const r of await byIds(read,meta.incident,tracked,fields))map.set(r[meta.incident.PrimaryIdAttribute],r)}
 const rows=[...map.values()];return hydratePlanningRecords(read,meta,rows,progress)
}
export async function hydratePlanningRecords(read,meta,rows,progress=()=>{}){
 const projectIds=[...new Set(rows.map(r=>value(r,meta.f.project)).filter(Boolean))];progress('خواندن پروژه، مرکز و هفتهٔ مرجع')
 const sprintIds=meta.sprint?[...new Set(rows.map(r=>value(r,meta.f.sprint)).filter(Boolean))]:[],[projects,sprints]=await Promise.all([byIds(read,meta.project,projectIds,Object.values(meta.pf)),meta.sprint?byIds(read,meta.sprint,sprintIds,[meta.sprint.PrimaryNameAttribute,meta.sprint.date,meta.sprint.end]):Promise.resolve([])])
 const accountIds=[...new Set([...rows.map(r=>value(r,meta.f.customer)),...projects.map(r=>value(r,meta.pf.customer))].filter(Boolean))],af=meta.account?[field(meta.account,['brd_province','address1_stateorprovince','Province']),field(meta.account,['brd_city','address1_city','City'])].filter(Boolean):[],accounts=meta.account?await byIds(read,meta.account,accountIds,af):[]
 return normalizeRows(rows,meta,projects,sprints,accounts)
}
// Permission checks need entity identifiers, not field, lookup or option-set metadata.
export async function authorizationMetadata(read){
 const result=await pages(read,'EntityDefinitions',{'$select':'LogicalName,EntitySetName,PrimaryIdAttribute','$filter':"LogicalName eq 'incident' or LogicalName eq 'brd_project'"}),out={};
 for(const [key,name] of [['incident','incident'],['project','brd_project']]){const matches=result.value.filter(e=>e.LogicalName===name);if(matches.length!==1||!matches[0].EntitySetName?.match(/^[a-z][a-z0-9_]*$/i)||!matches[0].PrimaryIdAttribute?.match(/^[a-z][a-z0-9_]*$/i))throw fail('ساختار بررسی دسترسی CRM تأیید نشد: '+name,422);out[key]=matches[0]}
 return out
}
export async function authorizedPlanningIds(read,meta,ids){if(!ids.length)return [];const rows=await authorizedRecordIds(read,meta.incident,ids);return rows.map(r=>r[meta.incident.PrimaryIdAttribute].toLowerCase())}
export async function authorizedPlanningProjects(read,meta,ids){if(!ids.length)return [];const rows=await authorizedRecordIds(read,meta.project,ids);return rows.map(r=>r[meta.project.PrimaryIdAttribute].toLowerCase())}
export async function authorizedPlanningEvidence(read,groups){
 const out=[]
 for(const [name,ids] of Object.entries(groups||{})){
  if(!['serviceappointment','annotation'].includes(name)||!Array.isArray(ids)||ids.some(id=>!guid.test(id)))throw fail('شناسهٔ شاهد CRM معتبر نیست.',422)
  if(!ids.length)continue
  const defs=await pages(read,'EntityDefinitions',{'$select':'LogicalName,EntitySetName,PrimaryIdAttribute','$filter':`LogicalName eq '${name}'`}),e=defs.value[0]
  if(!e||!/^[a-z][a-z0-9_]*$/i.test(e.EntitySetName))throw fail('ساختار شاهد CRM تأیید نشد.',422)
  for(const row of await authorizedRecordIds(read,e,ids))out.push(name+':'+row[e.PrimaryIdAttribute].toLowerCase())
 }
 return out
}
