const months=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
const digits=s=>String(s).replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
const plain=s=>s.replace(/<!--[\s\S]*?-->/g,'').replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
export function parseTimeIRCalendar(html){
 if(typeof html!=='string'||html.length>8*1024*1024)throw Error('پاسخ تقویم معتبر نیست.');
 const years=[...html.matchAll(/root__jalali[^>]*>[\s\S]{0,800}?__year[^>]*>([0-9۰-۹]+)</g)].map(m=>Number(digits(m[1]))),year=years[0];
 if(years.length!==12||!Number.isInteger(year)||year<1400||year>1450||years.some(y=>y!==year))throw Error('ساختار یا سال تقویم Time.ir تأیید نشد؛ تقویم قبلی حفظ شد.');
 const formatter=new Intl.DateTimeFormat('en-US-u-ca-persian',{year:'numeric',month:'numeric',day:'numeric',timeZone:'UTC'}),dates=new Map();
 for(let i=0;i<400;i++){const d=new Date(Date.UTC(year+621,2,1+i,12)),p=formatter.formatToParts(d),v=t=>Number(p.find(x=>x.type===t)?.value);if(v('year')===year)dates.set(v('month')+'/'+v('day'),d.toISOString().slice(0,10))}
 const result=new Map();
 for(const m of html.matchAll(/<div\b[^>]*class="EventListItem-[^"]*__root"[^>]*>([\s\S]*?)<\/div>/g)){
  const date=m[1].match(/<span[^>]*class="[^"]*__date__holiday[^"]*"[^>]*>([\s\S]*?)<\/span>/);if(!date)continue;
  const text=plain(date[1]),match=digits(text).match(/^(\d{1,2})\s+(.+)$/),month=match&&months.indexOf(match[2].replace('اَمرداد','مرداد'))+1;
  const iso=match&&dates.get(month+'/'+Number(match[1])),title=plain(m[1].match(/<span[^>]*class="[^"]*__event[^\"]*"[^>]*>([\s\S]*?)<\/span>/)?.[1]||'تعطیلی رسمی');
  if(!iso)throw Error('تاریخ تعطیلی Time.ir قابل تأیید نیست؛ تقویم قبلی حفظ شد.');const previous=result.get(iso);result.set(iso,{date:iso,title:previous?previous.title+'؛ '+title:title});
 }
 if(result.size<15||result.size>60)throw Error('فهرست تعطیلات کامل یا معتبر نیست؛ تقویم قبلی حفظ شد.');
 return {year,holidays:[...result.values()].sort((a,b)=>a.date.localeCompare(b.date)),source:'https://www.time.ir/event-year',readAt:new Date().toISOString()};
}
export async function fetchTimeIRCalendar(fetcher=fetch){
 const response=await fetcher('https://www.time.ir/event-year',{signal:AbortSignal.timeout(20000),redirect:'error',headers:{Accept:'text/html'}});
 if(!response.ok||!response.headers.get('content-type')?.includes('text/html'))throw Error('دریافت تقویم Time.ir موفق نشد؛ تقویم قبلی حفظ شد.');
 const chunks=[];let size=0;for await(const chunk of response.body){size+=chunk.length;if(size>8*1024*1024)throw Error('حجم تقویم بیش از حد مجاز است.');chunks.push(chunk)}
 return parseTimeIRCalendar(Buffer.concat(chunks).toString('utf8'));
}
