import test from 'node:test';
import assert from 'node:assert/strict';
import {crmReadUrl,validateNextLink} from './crm-read-policy.mjs';
const view='11111111-1111-4111-8111-111111111111';
test('project saved view transport is read-only, bounded to project entity, and page scope cannot change',()=>{const url=crmReadUrl('brd_projects',{savedQuery:view});assert.equal(new URL(url).searchParams.get('savedQuery'),view);assert.throws(()=>crmReadUrl('accounts',{savedQuery:view}));assert.throws(()=>crmReadUrl('brd_projects',{savedQuery:view,'$filter':'statecode eq 0'}));assert.throws(()=>validateNextLink(url.replace(view,'22222222-2222-4222-8222-222222222222'),url));});
