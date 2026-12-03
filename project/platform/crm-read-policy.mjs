export const CRM_BASE='https://crm.baridsoft.ir/Main/api/data/v9.1/'
const isGuid = value => typeof value === 'string' && value.length === 36 && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)
function validIncidentFilter(filter) {
  if (typeof filter !== 'string' || filter.length > 2700) return false
  const conditions = filter.split(' or ')
  return conditions.length <= 50 && conditions.every(condition =>
    condition.startsWith('incidentid eq ') && isGuid(condition.slice('incidentid eq '.length)))
}
export function crmResponseLimit(resource,params={}){
 const normal={characters:5000000,bytes:6000000},id=resource==='annotations'?'annotationid':resource==='activitymimeattachments'?'activitymimeattachmentid':null,body=resource==='annotations'?'documentbody':'body'
 if(!id||Object.keys(params).some(k=>!['$select','$filter','$top'].includes(k))||String(params.$top)!=='1'||!new RegExp('^'+id+' eq [a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$','i').test(String(params.$filter||'').trim()))return normal
 const fields=String(params.$select||'').split(',').map(s=>s.trim()),allowed=new Set([id,body,'filename','mimetype','filesize'])
 return fields.includes(body)&&fields.every(f=>allowed.has(f))?{characters:18*1024*1024,bytes:20*1024*1024}:normal
}
const metadata=/^EntityDefinitions\(LogicalName='[a-z][a-z0-9_]*'\)\/Attributes(?:\(LogicalName='[a-z][a-z0-9_]*'\))?\/Microsoft\.Dynamics\.CRM\.(?:State|Status|Picklist|Boolean|MultiSelectPicklist|Lookup)AttributeMetadata$/i
const resourcePattern=/^(?:[a-z][a-z0-9_]*|EntityDefinitions(?:\(LogicalName='[a-z][a-z0-9_]*'\)\/(?:OneToManyRelationships|Attributes(?:\/Microsoft\.Dynamics\.CRM\.LookupAttributeMetadata)?))?)$/i
export function crmReadUrl(resource,params={}){
  if(typeof resource!=='string'||(!resourcePattern.test(resource)&&!metadata.test(resource)))throw new Error('مسیر خواندن CRM معتبر نیست.')
  const url=new URL(resource,CRM_BASE)
  if(Object.hasOwn(params,'fetchXml')){
    const text=params.fetchXml
    // Only the bounded count grammar produced by buildCountQuery is accepted.
    if(Object.keys(params).length!==1||typeof text!=='string'||text.length>100000||!/^<fetch aggregate="true"><entity name="[a-z][a-z0-9_]*"><attribute name="[a-z][a-z0-9_]*" alias="record_count" aggregate="count" distinct="true"\/>[\s\S]*<\/entity><\/fetch>$/.test(text))throw Error('ساختار شمارش فقط‌خواندنی CRM معتبر نیست.')
    const body=text.replace(/^<fetch aggregate="true"><entity name="[a-z][a-z0-9_]*"><attribute name="[a-z][a-z0-9_]*" alias="record_count" aggregate="count" distinct="true"\/>/,'').replace(/<\/entity><\/fetch>$/,'')
    const rest=body.replace(/<filter type="(?:and|or)">|<\/filter>|<condition attribute="[a-z][a-z0-9_]*" operator="(?:in|contain-values)">(?:<value>(?:[^<>&]|&(?:amp|lt|gt|quot|apos);)*<\/value>)+<\/condition>|<condition attribute="[a-z][a-z0-9_]*" operator="(?:eq|ne|gt|ge|lt|le|like|begins-with)" value="(?:[^"<>&]|&(?:amp|lt|gt|quot|apos);)*"\/>|<condition attribute="[a-z][a-z0-9_]*" operator="(?:null|not-null)"\/>/g,'')
    if(rest)throw Error('فیلتر شمارش CRM معتبر نیست.')
    url.searchParams.set('fetchXml',text);return url.href
  }
  const queryKeys=Object.keys(params).filter(key=>key==='savedQuery'||key==='userQuery')
  if (queryKeys.length) {
    const key = queryKeys[0]
    if (!['incidents','brd_projects'].includes(resource) || (resource==='brd_projects'&&Object.hasOwn(params,'$filter')) || queryKeys.length !== 1 || !isGuid(params[key]) ||
        Object.keys(params).some(name => name !== key && name !== '$filter') ||
        (Object.hasOwn(params, '$filter') && !validIncidentFilter(params.$filter))) {
      throw new Error('شناسه یا دامنهٔ ویوی CRM معتبر نیست.')
    }
    url.searchParams.set(key, params[key])
    if (Object.hasOwn(params, '$filter')) url.searchParams.set('$filter', params.$filter)
    return url.href
  }
  for(const [key,value] of Object.entries(params)){
    if(!['$select','$filter','$top','$orderby','$count'].includes(key)&&!(key==='$expand'&&value==='OptionSet'&&metadata.test(resource)))throw new Error('پارامتر CRM مجاز نیست.')
    url.searchParams.set(key,String(value))
  }
  return url.href
}
export function validateNextLink(link,initialUrl){
  const initial=new URL(initialUrl),url=new URL(link,CRM_BASE)
  for (const params of [initial.searchParams, url.searchParams]) {
    if (new Set(params.keys()).size !== params.size) throw new Error('پارامتر تکراری صفحه‌بندی CRM معتبر نیست.')
  }
  if(initial.origin!==new URL(CRM_BASE).origin||initial.username||initial.password||initial.hash||!initial.pathname.startsWith(new URL(CRM_BASE).pathname))throw new Error('مسیر اولیهٔ صفحه‌بندی معتبر نیست.')
  crmReadUrl(decodeURIComponent(initial.pathname.slice(new URL(CRM_BASE).pathname.length)),Object.fromEntries(initial.searchParams))
  if(url.origin!==new URL(CRM_BASE).origin||url.username||url.password||url.hash||url.pathname!==initial.pathname||!url.pathname.startsWith(new URL(CRM_BASE).pathname)||/\$batch/i.test(url.pathname))throw new Error('مسیر صفحهٔ بعد CRM مجاز نیست؛ خواندن متوقف شد.')
  for(const key of url.searchParams.keys())if(!['$select','$filter','$top','$orderby','$count','$skiptoken','$expand','savedQuery','userQuery'].includes(key))throw new Error('پارامتر صفحهٔ بعد CRM مجاز نیست.')
  for(const key of ['$select','$filter','$orderby','$count','$expand','savedQuery','userQuery'])if(url.searchParams.get(key)!==initial.searchParams.get(key))throw new Error('دامنهٔ صفحه‌بندی CRM تغییر کرده است؛ خواندن متوقف شد.')
  return url.href
}
export function crmTransportUrl(resource,params={}){
  if(resource&&typeof resource==='object'&&Object.keys(resource).every(k=>['nextLink','initialUrl'].includes(k))&&Object.keys(params).length===0)return validateNextLink(resource.nextLink,resource.initialUrl)
  return crmReadUrl(resource,params)
}
export async function readCrmPages(read,resource,params={}, {maxPages=20,maxRows=2000,maxMs=90000,requireComplete=false}={}){
  const initialUrl=crmReadUrl(resource,params),started=Date.now(),seen=new Set(),rows=[]
  let target=resource,arguments_=params,response,pages=0,next=null,missingNextLink=false
  do{
    response=await read(target,arguments_);pages++
    if(!Array.isArray(response.value))throw new Error('پاسخ فهرست CRM معتبر نیست.')
    const available=Math.max(0,maxRows-rows.length),overflow=response.value.length>available
    rows.push(...response.value.slice(0,available))
    next=response['@odata.nextLink']||null
    const more = response['@Microsoft.Dynamics.CRM.morerecords']
    missingNextLink = !next && (more === true || more === 'true')
    if(overflow)next=next||'row-limit'
    if(!next)break
    if(next==='row-limit')break
    const checked=validateNextLink(next,initialUrl)
    if(seen.has(checked))throw new Error('صفحه‌بندی CRM تکراری است؛ خواندن متوقف شد.')
    seen.add(checked);target={nextLink:checked,initialUrl};arguments_={}
  }while(pages<maxPages&&rows.length<maxRows&&Date.now()-started<maxMs)
  if(requireComplete&&missingNextLink)throw new Error('CRM رکوردهای بیشتری اعلام کرد ولی لینک صفحهٔ بعد را نفرستاد؛ نتیجه ناقص است.')
  if(requireComplete&&next)throw new Error('ساختار CRM کامل خوانده نشد؛ نتیجهٔ ناقص استفاده نشد.')
  return {...response,value:rows,'@odata.nextLink':next||undefined,pages,complete:!next&&!missingNextLink}
}
