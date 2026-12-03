import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {matrixColorsForTheme,referenceMatrixColors} from './public/deploymentplan-view.mjs';

test('light matrix defaults match the approved screenshot and dark mode keeps its independent palette',()=>{
 assert.deepEqual(matrixColorsForTheme('light'),{dates:'#ff7a7a',sections:'#5558b4',implementation:'#68827f',converter:'#68827f'});
 assert.deepEqual(matrixColorsForTheme('dark'),{});
 assert.deepEqual(matrixColorsForTheme('dark',{dates:'#333333'}),{dates:'#333333'});
 assert.equal(matrixColorsForTheme('light',{dates:'#123456'}).dates,'#123456');
 assert.equal(referenceMatrixColors.dates,'#ff7a7a');
});

test('matrix color preferences accept only the existing color fields and valid hex colors',()=>{
 assert.deepEqual(matrixColorsForTheme('light',{dates:'red;display:none',arbitrary:'#000000'}),referenceMatrixColors);
 assert.deepEqual(matrixColorsForTheme('light',null),referenceMatrixColors);
 assert.equal(matrixColorsForTheme('light',{customers:'#aabbcc'}).customers,'#aabbcc');
});

test('all new Gantt selectors require the project-plan root and expert names retain plain appearance',()=>{
 const css=fs.readFileSync(new URL('./public/deploymentplan.css',import.meta.url),'utf8'),section=css.slice(css.indexOf('/* Project Gantt:')).replace(/\/\*[\s\S]*?\*\//g,'');
 for(const rule of section.matchAll(/([^{}]+)\{[^{}]*\}/g))for(const selector of rule[1].trim().split(','))assert((selector.trim()==='#dp-project-plan-root.pp-page'||selector.trim().startsWith('#dp-project-plan-root.pp-page>')||selector.trim().startsWith('#dp-project-plan-root.pp-page ')),selector);
 assert.match(css,/\.dp-matrix \.dp-person \.dp-expert-capacity-link\{[^}]*padding:0;[^}]*text-decoration:none/);
});
