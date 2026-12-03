import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {add,startWeek} from './public/deploymentplan-view.mjs';
const ui=fs.readFileSync(new URL('./public/deploymentplan-ui.mjs',import.meta.url),'utf8');
const groupSource=ui.slice(ui.indexOf('function groupAllocationItems('),ui.indexOf('function editGroupAllocation('));
const items=new Function('add','startWeek',groupSource+';return groupAllocationItems')(add,startWeek);
const keySource=ui.slice(ui.indexOf('function searchNameKey('),ui.indexOf('function bindNameSearch('));
const searchKey=new Function(keySource+';return searchNameKey')();
const state={today:'2026-11-28',blocks:[{id:'a',obligationId:'a'},{id:'b',obligationId:'b'},{id:'c',obligationId:'c'}],obligations:{a:{week:'2026-11-28'},b:{week:'2026-12-12'},c:{week:null}}};
test('group allocation preserves each CRM reference week; undated uses current week',()=>{assert.deepEqual(items(state,['a','b','c'],'keep',''),[{blockId:'a',week:'2026-11-28'},{blockId:'b',week:'2026-12-12'},{blockId:'c',week:'2026-11-28'}])});
test('group shift preserves week offsets regardless of selection order',()=>{assert.deepEqual(items(state,['b','a'],'shift','2026-12-19'),[{blockId:'b',week:'2027-01-02'},{blockId:'a',week:'2026-12-19'}])});
test('group preparation rejects missing blocks and invalid modes without mutating source',()=>{const before=JSON.stringify(state);assert.throws(()=>items(state,['missing'],'keep',''));assert.throws(()=>items(state,['a'],'invalid',''));assert.equal(JSON.stringify(state),before)});
test('search normalizes Arabic letters, spacing, half-spaces and case',()=>{assert.equal(searchKey('علي كريمي'),searchKey('علی کریمی'));assert.equal(searchKey('ابراهیم‌ پور'),searchKey('ابراهیم پور'));assert.equal(searchKey('ABC'),searchKey('abc'))});

const dragSource=ui.slice(ui.indexOf('function draggedAllocationDays('),ui.indexOf('async function moveDraggedPlans('));
const dragDays=new Function('add','startWeek',dragSource+';return draggedAllocationDays')(add,startWeek);
test('dragging one virtual week leaves the other week unchanged and allows a gap',()=>{const a={days:[{date:'2026-11-28',units:2},{date:'2026-12-05',units:2}]},before=JSON.stringify(a);assert.deepEqual(dragDays(a,'2026-12-19','2026-12-05'),[{date:'2026-11-28',units:2},{date:'2026-12-19',units:2}]);assert.equal(JSON.stringify(a),before)});
test('whole allocation drag still preserves offsets; virtual overlap is rejected',()=>{const a={days:[{date:'2026-11-28',units:2},{date:'2026-12-05',units:2}]};assert.deepEqual(dragDays(a,'2026-12-05').map(d=>d.date),['2026-12-05','2026-12-12']);assert.throws(()=>dragDays(a,'2026-11-28','2026-12-05'),/هم‌پوشانی/);assert.throws(()=>dragDays(a,'2026-12-19','2026-12-12'),/مبدأ/)});
