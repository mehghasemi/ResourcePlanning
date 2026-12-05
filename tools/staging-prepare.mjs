import {awaitPlanningJob} from '../project/platform/public/deploymentplan-jobs.mjs';
import fs from 'node:fs/promises';
const launch=JSON.parse(await fs.readFile('.local-data/staging/launch.json','utf8')),origin='http://127.0.0.1:'+launch.port,login=await fetch(launch.url,{redirect:'manual'}),cookie=login.headers.get('set-cookie')?.split(';')[0];if(!cookie)throw Error('Local staging session was not created.');
const call=async(route,body)=>{const r=await fetch(origin+'/api/deploymentplan/'+route,{method:body?'POST':'GET',headers:{cookie,...(body?{Origin:origin,'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(120000)});let data;try{data=await r.json()}catch{throw Error('Staging API returned an incomplete response.')}if(!r.ok)throw Error(data.error||('HTTP '+r.status));return data};
const info=await call('info');console.log('Real CRM connection:',info.crmConnected,'; internal admin:',info.manager);
const summary=await call('project-plan/catalog-summary',{});
if(!summary.configured){const j=await call('project-plan/catalog-refresh',{});let polls=0;const done=await awaitPlanningJob({read:()=>call('project-plan/status',{id:j.jobId}),intervalMs:1000,timeoutMs:1200000,onProgress:s=>{if(polls++%15===0)console.log('Catalog stage:',s.message)}});console.log('Shared real-project catalog saved:',done.result.count)}else console.log('Shared catalog already saved:',summary.count);
const sync=await call('sync',{});let polls=0;const done=await awaitPlanningJob({read:()=>call('job?id='+sync.id),intervalMs:1000,timeoutMs:1200000,onProgress:s=>{if(polls++%15===0)console.log('Matrix stage:',s.message)}});console.log('Real matrix commitments saved:',done.count);
console.log('Staging preparation finished; no CRM writes performed.');
