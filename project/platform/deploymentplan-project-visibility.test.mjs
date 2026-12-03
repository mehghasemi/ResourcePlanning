import test from 'node:test';
import assert from 'node:assert/strict';
import {projectAssignmentLabel,projectAssignmentsMarkup,projectReadbackMarkup} from './public/deploymentplan-project-plan-ui.mjs';
import {matrix,dayMatrix} from './public/deploymentplan-view.mjs';
import {resourcePanels} from './public/deploymentplan-resources-ui.mjs';
import {createPlanState} from './deploymentplan-engine.mjs';

test('project badges and details distinguish tentative and confirmed assignments and escape expert names',()=>{
 const c={assignments:[{expertName:'امین <حضوری>',status:'proposed',units:4,from:'2026-12-05',to:'2026-12-06'},{expertName:'کارشناس دوم',status:'confirmed',units:6,from:'2026-12-12',to:'2026-12-14'}]};
 assert.match(projectAssignmentLabel(c),/تخصیص قطعی.*تخصیص آزمایشی/);
 const badge=projectAssignmentsMarkup(c,{compact:true}),detail=projectAssignmentsMarkup(c);
 assert.match(badge,/has-confirmed has-proposed/);assert.match(detail,/امین &lt;حضوری&gt;/);assert.match(detail,/کارشناس دوم/);assert.match(detail,/آزمایشی/);assert.match(detail,/قطعی/);assert.match(detail,/۲ روز/);assert.equal(projectAssignmentsMarkup({}), '');
});

test('project last read is bold, has an exact timestamp and marks saved data awaiting refresh',()=>{
 const at='2026-12-02T09:10:23Z',html=projectReadbackMarkup({readAt:at,stale:true});
 assert.match(html,/<strong class="pp-last-read">/);assert.match(html,/datetime="2026-12-02T09:10:23Z"/);assert.match(html,/بازخوانی لازم است/);assert.match(html,/۲۳/);assert.equal(projectReadbackMarkup(null),'');
});

test('weekly and daily matrix expert names point to the matching capacity row',()=>{
 const s=createPlanState();s.today='2026-12-02';s.experts=[{id:'expert-1',name:'امین حضوری',kind:'Converter',active:true,order:1}];s.coverage={};s.conflicts=[];s.plans={};s.colors={};
 assert.match(matrix(s,{from:'2026-12-05',to:'2026-12-11'}),/data-open-expert-capacity="expert-1"[^>]*>امین حضوری<\/button>/);
 assert.match(dayMatrix(s,'2026-12-05'),/data-open-expert-capacity="expert-1"/);
 assert.match(resourcePanels(s,'experts',true),/data-capacity-row="expert-1"/);
});
