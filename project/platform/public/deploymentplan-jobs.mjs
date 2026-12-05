// Polling timeout ends only the local wait; it never claims to cancel server work.
export async function awaitPlanningJob({read,onProgress=()=>{},timeoutMs=600000,intervalMs=1500,timeoutMessage=null,now=Date.now,pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))}){
 const deadline=now()+timeoutMs,expired=()=>Object.assign(Error(timeoutMessage||'دریافت نتیجه طول کشید؛ ممکن است بازخوانی هنوز در سرور ادامه داشته باشد. نمایش قبلی حفظ شده است؛ پیش از شروع دوباره وضعیت را بررسی کنید.'),{code:'JOB_WAIT_TIMEOUT'});
 for(;;){const left=deadline-now();if(left<=0)throw expired();let timer;let job;try{job=await Promise.race([Promise.resolve().then(read),new Promise((_,reject)=>{timer=setTimeout(()=>reject(expired()),left)})])}finally{clearTimeout(timer)}
  if(!job||!['running','success','failed'].includes(job.state))throw Error('پاسخ وضعیت بازخوانی معتبر نیست؛ نمایش قبلی حفظ شده است.');onProgress(job);
  if(job.state==='success')return job;if(job.state==='failed')throw Error(job.message||'بازخوانی کامل نشد.');await pause(Math.min(typeof intervalMs==='function'?intervalMs():intervalMs,Math.max(0,deadline-now())));
 }
}
