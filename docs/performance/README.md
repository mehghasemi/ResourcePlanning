# استفاده از دستورالعمل ماندگار کارایی

- سیاست توسعه: [PERFORMANCE-POLICY-FA.md](../../PERFORMANCE-POLICY-FA.md)
- مهارت محلی: [combine-performance-review](../../.agents/skills/combine-performance-review/SKILL.md)
- پرامپت قابل انتقال به پروژهٔ دیگر: [PERFORMANCE-AUDIT-PROMPT-FA.md](../../PERFORMANCE-AUDIT-PROMPT-FA.md)
- پوشش آخرین بررسی: [COVERAGE.md](COVERAGE.md)
- تصمیم‌های پایدار: [DECISIONS.md](DECISIONS.md)
- گزارش سنجش قبلی: [PERFORMANCE-REVIEW-FA.md](../../PERFORMANCE-REVIEW-FA.md)

## اجرای سنجش تکرارپذیر همین برنامه

از ریشهٔ مخزن اجرا کنید:

```powershell
node tools/performance-review.mjs run
```

این فرمان با دادهٔ ساختگیِ ۱۲۰۰ بکلاگ، ۶۰۰ تخصیص، ۶۰ کارشناس و ۱۰هزار سابقه، ۱۶ مسیر پردازش/ساخت HTML/کدگذاری را می‌سنجد. به CRM یا دیتابیس واقعی متصل نمی‌شود و فایل دادهٔ اصلی نمی‌نویسد. برای هر مسیر میانهٔ پنج اجرا، نسخهٔ Node، نوع سیستم‌عامل و SHA256 فایل‌های اصلی کد را در JSON خروجی می‌دهد.

برای نگه‌داشتن نتیجه، خروجی را به فایل تازه‌ای در work هدایت کنید؛ فایل شاهد قبلی را بازنویسی نکنید:

```powershell
New-Item -ItemType Directory -Force work/performance | Out-Null
node tools/performance-review.mjs run > work/performance/before-my-change.json
# پس از تغییر مورد نظر، همان فرمان با نام خروجی تازه:
node tools/performance-review.mjs run > work/performance/after-my-change.json
```

اجرای مجدد فرمان نوشتن خروجی می‌تواند فایل انتخاب‌شده را بازنویسی کند؛ نام تازه انتخاب کنید. حجم داده و محیط سنجش باید یکسان باشند. میانهٔ پنج اجرا p95 نیست و زمان CPU محلی، زمان پاسخ کل سرور یا CRM نیست. این runner سنجش واقعی HTTP، مرورگر، شبکه، دیسک یا بار چندکاربره را جایگزین نمی‌کند.

برای آزمون صحت و مرزهای برنامه:

```powershell
node --test project/platform/*.test.mjs project/dev/*.test.mjs
```

برای بررسی کوچک، فقط تست‌های مرتبط را اجرا کنید. در تغییرات مهم، با توجه به دامنه بررسی رسمی افزونه، آزمون مرورگر و آزمون‌های گسترده‌تر هم لازم است. تغییر تعداد تست‌ها را در COVERAGE ثبت کنید؛ عدد قدیمی را ثابت نگذارید.

## انتقال به پروژهٔ دیگر

پرامپت انتقال مستقل است؛ آن را کامل در گفت‌وگوی پروژهٔ مقصد بدهید. سیاست و مهارت نیز قابل استفاده‌اند، ولی مسیرهای AGENTS و سناریوهای benchmark باید با ساختار واقعی پروژهٔ مقصد تطبیق داده شوند. runner این مخزن مخصوص منطق همین برنامه است و نباید بی‌تغییر به سیستم دیگری تعمیم داده شود. آمار، یافته و محدودیت‌های این پروژه را به‌عنوان نتیجهٔ پروژهٔ دیگر کپی نکنید.
