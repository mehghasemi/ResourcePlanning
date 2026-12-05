import test from 'node:test';import assert from 'node:assert/strict';
import {createPlanState,applySnapshot,applyCommand,coverage} from './deploymentplan-engine.mjs';
import {weeklyCapacity,previewCapacityDrop} from './public/deploymentplan-resources.mjs';
import {selectionTotals,suggestWorkingDays} from './public/deploymentplan-working-days.mjs';
const now=new Date('2026-12-02T09:00:00Z'),user={id:'u',name:'مدیر'},w='2026-12-05';
function fixture(size=10,kind='Implementation'){const s=createPlanState();s.experts=[{id:'e',name:'کارشناس',kind,active:true,order:1}];s.settings.validationPolicies=Object.fromEntries(['crmWeek','referenceOrder','projectPriority','unknownStage','conversionDeadline'].map(k=>[k,'off']));applySnapshot(s,[{id:'o',kind,responsible:'Barid',title:'کار',sizeUnits:size,status:'Planned',projectId:'p',customerId:'c',week:w}],user,now.toISOString());return s}
const run=(s,a,p)=>applyCommand(s,a,p,user,{manager:true,now});
test('three selected days leave two days and a two-week day selection preserves the CRM backlog',()=>{const s=fixture(),b=s.blocks[0],first=[0,1,2].map(i=>({date:'2026-12-0'+(5+i),units:2}));assert.equal(selectionTotals(s,b.id,first).remaining,4);const days=[...first,{date:'2026-12-12',units:2},{date:'2026-12-13',units:2}],result=run(s,'allocate-days',{items:[{blockId:b.id,expertId:'e',days}]});assert.equal(result.length,1);assert.equal(result[0].assumedSchedule.source,'selected-working-days');assert.equal(s.obligations.o.week,w);assert.equal(s.blocks.length,1);assert.equal(coverage(s,'o').missing,0);assert.equal(s.planningUndo.length,1)});
test('partial save leaves the remainder available and can be completed by the same expert',()=>{const s=fixture(),b=s.blocks[0],days=[{date:w,units:2},{date:'2026-12-06',units:2},{date:'2026-12-07',units:2}],r=run(s,'allocate-days',{items:[{blockId:b.id,expertId:'e',days}]})[0];assert.equal(coverage(s,'o').missing,4);assert.equal(b.units-r.days.reduce((n,d)=>n+d.units,0),4);run(s,'allocate-days',{items:[{id:r.id,blockId:b.id,expertId:'e',days:[...days,{date:'2026-12-12',units:2},{date:'2026-12-13',units:2}]}]});assert.equal(coverage(s,'o').missing,0);assert.equal(s.allocations.length,1)});
test('a multi-person deployment cannot be converted into a single person across weeks',()=>{const s=fixture(20),b=s.blocks[0],before=structuredClone(s);assert.throws(()=>run(s,'allocate-days',{items:[{blockId:b.id,expertId:'e',days:[{date:w,units:2},{date:'2026-12-12',units:2}]}]}),/در یک هفته/);assert.deepEqual(s,before)});
test('day suggestions skip holidays and leave and capacity does not subtract overlapping absence twice',()=>{const s=fixture();s.settings.holidayCalendar={years:{1405:{holidays:[{date:w,title:'تعطیل رسمی'}]}},manual:{}};s.absences=[{expertId:'e',from:w,to:w},{expertId:'e',from:'2026-12-06',to:'2026-12-06'}];const cap=weeklyCapacity(s,'e',w);assert.equal(cap.units,6);assert.equal(cap.holidayUnits,2);assert.equal(cap.absenceUnits,2);const days=suggestWorkingDays(s,s.blocks[0].id,'e',w,10);assert.equal(days.reduce((n,d)=>n+d.units,0),6);assert(days.every(d=>d.date>w&&d.date!=='2026-12-06'))});
test('destination preview deducts same-cell moves and detects combined selection overload without mutation',()=>{const s=fixture(),b=s.blocks[0];run(s,'allocate-days',{items:[{blockId:b.id,expertId:'e',days:[{date:w,units:2}]}]});const a=s.allocations[0],before=structuredClone(s);let p=previewCapacityDrop(s,{id:a.id},'e',w);assert.equal(p.after,2);p=previewCapacityDrop(s,{blockId:b.id},'e',w);assert.equal(p.after,10);assert.equal(p.over,0);assert.deepEqual(s,before)});

test('official holiday allocation shows a specific warning and explicit acknowledgement preserves it in audit',()=>{
 const s=fixture();s.settings.holidayCalendar={years:{1405:{holidays:[{date:w,title:'تعطیل رسمی آزمون'}]}},manual:{}};
 const data={items:[{blockId:s.blocks[0].id,expertId:'e',days:[{date:w,units:2}]}]};let warnings;
 try{run(s,'allocate-days',data);assert.fail('Expected explicit warning')}catch(e){assert.equal(e.status,409);warnings=e.details.warnings;assert(warnings.some(w=>w.ruleId==='officialHoliday'))}
 assert.equal(s.allocations.length,0);run(s,'allocate-days',{...data,confirmWarnings:true,warningIds:warnings.map(w=>w.id)});assert.equal(s.allocations.length,1);
});
test('capacity preview rejects a partial multi-week piece moving to another expert',()=>{
 const s=fixture();s.experts.push({...s.experts[0],id:'e2'});const b=s.blocks[0];run(s,'allocate-days',{items:[{blockId:b.id,expertId:'e',days:[{date:w,units:2},{date:'2026-12-12',units:2}]}]});
 const a=s.allocations[0],p=previewCapacityDrop(s,{id:a.id,sourceWeek:w},'e2','2026-12-19');assert.match(p.error,/همان کارشناس/);
});

test('grouped day suggestions reserve the other draft blocks without changing saved allocations',()=>{const s=fixture(),before=structuredClone(s),first=suggestWorkingDays(s,s.blocks[0].id,'e',w,4),second=suggestWorkingDays(s,s.blocks[0].id,'e',w,6,first);assert.deepEqual(first.map(d=>d.date),['2026-12-05','2026-12-06']);assert.deepEqual(second.map(d=>d.date),['2026-12-07','2026-12-08','2026-12-09']);assert.equal(second.reduce((n,d)=>n+d.units,0),6);assert.deepEqual(s,before);const half=suggestWorkingDays(s,s.blocks[0].id,'e',w,2,[{date:w,units:1}]);assert.deepEqual(half,[{date:w,units:1},{date:'2026-12-06',units:1}]);assert.deepEqual(suggestWorkingDays(s,s.blocks[0].id,'e',w,2,[...first,...second]),[])});

test('converter schedules weekly quantities in one save and can leave the balance open',()=>{
 const s=fixture(20,'Converter'),block=s.blocks[0],week2='2026-12-12',week4='2026-12-26';
 s.absences=[{id:'a',expertId:'e',from:w,to:w,type:'مرخصی'}];
 s.settings.holidayCalendar={manual:{'2026-12-06':{holiday:true,title:'نمونه'}}};
 const save=weeks=>run(s,'allocate-days',{items:[{id:s.allocations[0]?.id,blockId:block.id,expertId:'e',weeks}]});
 const before=structuredClone(s);
 assert.throws(()=>save([{week:w,units:8},{week:week2,units:6}]),/ظرفیت آزاد/);
 assert.deepEqual(s,before);
 const [first]=save([{week:w,units:4},{week:week2,units:6}]);
 assert.deepEqual(first.days.map(d=>d.date),['2026-12-07','2026-12-08','2026-12-12','2026-12-13','2026-12-14']);
 assert.equal(coverage(s,'o').missing,10);
 assert.equal(s.planningUndo.length,1);
 const [complete]=save([{week:week4,units:10}]);
 assert.equal(complete.id,first.id);
 assert.equal(coverage(s,'o').missing,0);
 assert.equal(s.obligations.o.week,w);
 assert.equal(s.blocks.length,1);
});
