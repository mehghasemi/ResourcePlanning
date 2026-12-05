import {randomUUID} from 'node:crypto'
export const accessSections=[['matrix','ماتریس برنامه‌ریزی'],['project-plan','پلن پروژه‌ها'],['demands','فهرست تعهدات در ماتریس'],['crm-changes','کنترل برنامه: سوابق CRM'],['conflicts','کنترل برنامه: نیازمند رسیدگی'],['experts','کارشناسان و ظرفیت'],['archive','آرشیو هفتگی'],['audit','کنترل برنامه: سوابق سامانه'],['settings','پیکربندی'],['help','راهنما']]
export const accessActions=[['capacity','ویرایش ظرفیت منابع'],['plan','ثبت و جابه‌جایی برنامه'],['sync','بازخوانی CRM'],['absence','ثبت عدم دسترسی'],['crmReview','ثبت بررسی تغییرات CRM'],['crmSprint','تغییر Sprint Time در CRM'],['crmRelease','تغییر Release Time در CRM']]
const keys=new Set([...accessSections,...accessActions].map(([id])=>id))
const defaults=()=>Object.fromEntries([...keys].map(k=>[k,!['archive','audit','settings','project-plan','crmSprint','crmRelease','capacity'].includes(k)]))
export function defaultAppPermissions(role='user',projectManager=false){if(role==='admin')return Object.fromEntries([...keys].map(k=>[k,true]));if(projectManager)return Object.fromEntries([...keys].map(k=>[k,['matrix','demands','crm-changes','conflicts','help','project-plan','crmSprint','crmRelease'].includes(k)]));return defaults()}
const error=(message,status=403)=>Object.assign(Error(message),{status})
export function appAccess(state,user,legacyManager=false){
 const member=state.appAccess?.members?.[user.id],configured=Boolean(state.appAccess?.initialized),role=member?.role||(!configured&&legacyManager?'admin':'user');
 const projectManager=member?.projectManager||{enabled:false,identity:''},permissions=role==='admin'?Object.fromEntries([...keys].map(k=>[k,true])):{...defaultAppPermissions(role,projectManager.enabled),...member?.permissions};if(role!=='admin'&&projectManager.enabled){permissions.plan=false;permissions.sync=false;}
 return {role,projectManager,manager:role==='admin',permissions,configured}
}
export function initializeAppAccess(state,user,at){
 if(state.appAccess?.initialized||String(user.login||user.username||'').trim().toLowerCase()!=='ghasemi')return false
 state.appAccess={initialized:true,members:{[user.id]:{role:'admin',permissions:{},name:user.name,login:user.login||user.username}},initializedAt:at}
 state.audit.push({id:randomUUID(),at,actor:{id:user.id,name:user.name},action:'تعیین مدیر اولیهٔ داخلی برنامه',before:null,after:{userId:user.id,login:user.login||user.username,role:'admin'},obligationIds:[]});return true
}
export function requireAppPermission(state,user,permission,legacyManager=false){const a=appAccess(state,user,legacyManager);if(permission==='plan'&&!a.manager&&a.projectManager.enabled)throw error('مدیر پروژه فقط مجاز به تغییر هفتهٔ تعهدات برنامه‌ریزی‌نشدهٔ پروژه‌های خودش است؛ تخصیص یا تغییر برنامهٔ کارشناسان مجاز نیست.');if(!a.permissions[permission]||permission==='plan'&&!a.permissions.matrix&&!a.permissions.demands||permission==='absence'&&!a.permissions.experts||permission==='crmReview'&&!a.permissions['crm-changes'])throw error('به این بخش یا عملیات در برنامه دسترسی ندارید.');return a}
export function setAppMember(state,actor,target,data,at,legacyManager=false){
 if(!appAccess(state,actor,legacyManager).manager)throw error('مدیریت دسترسی‌ها فقط برای مدیر داخلی برنامه مجاز است.')
 if(!state.appAccess?.initialized)throw error('ابتدا حساب ghasemi باید وارد برنامه شود تا مدیر اولیه ثبت شود.',409)
 if(!target?.enabled||!target.id||!['admin','user'].includes(data.role)||!data.permissions||typeof data.permissions!=='object'||Array.isArray(data.permissions)||Object.entries(data.permissions).some(([k,v])=>!keys.has(k)||typeof v!=='boolean'))throw error('نقش یا مجوزها معتبر نیست.',400)
 const mapping=data.projectManager===undefined?state.appAccess.members[target.id]?.projectManager||{enabled:false,identity:''}:data.projectManager;if(!mapping||typeof mapping.enabled!=='boolean'||typeof mapping.identity!=='string'||mapping.identity.length>200||mapping.enabled&&!mapping.identity.trim())throw error('نام یا نام کاربری مدیر پروژه در CRM را وارد کنید.',400);
 const members=state.appAccess.members,before=members[target.id]||null;
 if(before?.role==='admin'&&data.role!=='admin'&&Object.values(members).filter(m=>m.role==='admin').length<=1)throw error('دسترسی آخرین مدیر برنامه را نمی‌توان حذف کرد.',409)
 const after={role:data.role,projectManager:{enabled:mapping.enabled,identity:mapping.identity.trim()},permissions:data.role==='admin'?{}:{...defaultAppPermissions(data.role,mapping.enabled),...data.permissions},name:target.name,login:target.login||target.username||''};if(after.role!=='admin'&&after.projectManager.enabled){after.permissions.plan=false;after.permissions.sync=false;}members[target.id]=after;
 state.audit.push({id:randomUUID(),at,actor:{id:actor.id,name:actor.name},action:'تغییر دسترسی داخلی کاربر',before,after:{userId:target.id,...after},obligationIds:[]});return after
}
export const commandPermission=action=>action==='resource-capacity'?'capacity':['allocate','allocate-group','allocate-days','allocate-fitting','preview-fitting','return-group','delete-allocation','move-group','undo-planning'].includes(action)?'plan':['absence','delete-absence'].includes(action)?'absence':action==='crm-change-review'?'crmReview':'admin'

export function controlAuditEvents(events,permissions){return (events||[]).filter(e=>e.action==='بازخوانی مرجع CRM'?permissions['crm-changes']:permissions.audit)}

export function controlAcceptedCases(s,allowedIds){if(!Object.values(s.crmChangeReviews||{}).some(r=>r.status==='accepted'))return [];const allowed=new Set(allowedIds),latest=new Map();for(const a of s.audit||[]){if(a.action!=='بازخوانی مرجع CRM')continue;for(const id of new Set([a.after?.id,...a.obligationIds||[]].filter(id=>allowed.has(id)))){const previous=latest.get(id);if(!previous||Date.parse(a.at)>Date.parse(previous.at))latest.set(id,a)}}return [...latest].filter(([,a])=>s.crmChangeReviews?.[a.id]?.status==='accepted').map(([id])=>id)}
