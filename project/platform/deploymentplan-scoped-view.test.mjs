import test from 'node:test';
import assert from 'node:assert/strict';
import {crmReadUrl} from './crm-read-policy.mjs';
const id='11111111-1111-4111-8111-111111111111';
test('selected Case view query retains the view and is bounded to valid Case IDs',()=>{const u=new URL(crmReadUrl('incidents',{savedQuery:id,$filter:'incidentid eq '+id}));assert.equal(u.searchParams.get('savedQuery'),id);assert.equal(u.searchParams.get('$filter'),'incidentid eq '+id);for(const filter of ['statecode eq 0','incidentid ne '+id,'incidentid eq '+id+' or statecode eq 0',Array(51).fill('incidentid eq '+id).join(' or ')])assert.throws(()=>crmReadUrl('incidents',{savedQuery:id,$filter:filter}));assert.throws(()=>crmReadUrl('accounts',{savedQuery:id,$filter:'incidentid eq '+id}))});
