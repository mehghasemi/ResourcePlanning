import test from 'node:test';
import assert from 'node:assert/strict';
import {projectMonthGroups,projectTimelineHeader,projectPlanCard,projectWorkColor,projectAssignmentsMarkup} from './public/deploymentplan-project-plan-ui.mjs';

test('month bands cover the exact weeks in order and the current week remains explicitly marked',()=>{
 const weeks=['2026-12-05','2026-12-12','2026-12-19','2026-12-26','2027-01-02','2027-01-09','2027-01-16','2027-01-23'];
 const groups=projectMonthGroups(weeks),header=projectTimelineHeader(weeks,{current:'2026-12-12'});
 assert.deepEqual(groups.map(g=>g.span),[3,4,1]);assert.equal(groups.reduce((n,g)=>n+g.span,0),8);
 assert.match(header,/rowspan="2"/);assert.match(header,/data-pp-header-week="2026-12-12" class="pp-current-week"/);
 assert.equal((header.match(/scope="col"/g)||[]).length,8);assert(header.indexOf(weeks[0])<header.indexOf(weeks.at(-1)));
});

test('long titles stay a single backlog with full accessible text and never create time spans',()=>{
 const title='استقرار و تکمیل اطلاعات در مرکز مشتری با نام بسیار بلند '.repeat(10)+'<script>bad</script>',c={id:'case-1',title,kind:'Implementation',productService:'پرگار - اتوماسیون',backlogNumber:'266068',sizeUnits:10,responsible:'Barid'};
 const before=structuredClone(c),html=projectPlanCard(c,{selected:true});
 assert.equal((html.match(/data-pp-card=/g)||[]).length,1);assert.match(html,/pp-gantt-card/);assert.match(html,/pp-card-title/);assert.match(html,/&lt;script&gt;bad&lt;\/script&gt;/);assert(!html.includes('colspan'));assert(!html.includes('<script>'));assert.match(html,/data-pp-select="case-1" checked/);assert.deepEqual(c,before);
});

test('allocation icons carry separate statuses while expert names remain in tooltips and details',()=>{
 const c={id:'a',title:'آموزش',kind:'Implementation',locked:true,assignments:[{expertName:'کارشناس ویژه',status:'confirmed',units:4},{expertName:'کارشناس دوم',status:'proposed',units:2}]},html=projectPlanCard(c),text=html.replace(/<[^>]*>/g,'');
 assert.match(html,/pp-allocation-symbol is-confirmed/);assert.match(html,/pp-allocation-symbol is-proposed/);assert.match(html,/title="کارشناس ویژه/);assert(!text.includes('کارشناس ویژه'));assert(!text.includes('کارشناس دوم'));assert.match(html,/draggable="false"/);assert.match(projectAssignmentsMarkup(c),/کارشناس ویژه/);
 const free=projectPlanCard({...c,locked:false,assignments:[]});assert(!free.includes('pp-allocation-symbol'));assert.match(free,/draggable="true"/);
});

test('work colors identify service type independently of allocation status',()=>{
 assert.notEqual(projectWorkColor('تبدیل اطلاعات'),projectWorkColor('استقرار اتوماسیون'));
 assert.notEqual(projectWorkColor('خدمات پایگاه داده'),projectWorkColor('استقرار زیرسیستم بایگانی'));
 assert.equal(projectWorkColor('استقرار زیرسیستم بایگانی'),projectWorkColor('استقرار زیرسیستم مدیریت کارها'));
 const c={id:'a',title:'آموزش',kind:'Converter'},color=projectWorkColor('تبدیل اطلاعات');
 assert(projectPlanCard(c).includes('--pp-task-color:'+color));assert(projectPlanCard({...c,locked:true,assignments:[{status:'confirmed',expertName:'الف',units:2}]}).includes('--pp-task-color:'+color));
});
