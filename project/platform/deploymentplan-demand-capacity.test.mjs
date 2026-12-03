import test from 'node:test';
import assert from 'node:assert/strict';
import {demandCapacityRows} from './public/deploymentplan-view.mjs';
const state={allocations:[]};
test('two five-day implementation commitments require separate capacity rows',()=>{const blocks=[{id:'a',units:10},{id:'b',units:10}];assert.deepEqual(demandCapacityRows(state,blocks).map(r=>r.map(b=>b.id)),[['a'],['b']])});
test('implementation commitments fitting five days share a row; excess starts another',()=>{const blocks=[{id:'a',units:6},{id:'b',units:2},{id:'c',units:2},{id:'d',units:10}];assert.deepEqual(demandCapacityRows(state,blocks).map(r=>r.map(b=>b.id)),[['a','b','c'],['d']])});
