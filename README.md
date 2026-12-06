# Carbonix · Price List

ابزار داخلی برای به‌روزرسانی لیست قیمت محصولات **کربونیکس** و گرفتن خروجی **PNG** و **PDF** — روی دسکتاپ و موبایل.

- بدون سرور، دیتابیس یا build؛ فقط HTML / CSS / JS
- پوستر مستقیماً از فایل PSD اصلی ساخته شده و قیمت‌ها دقیقاً در همان جای Photoshop با فونت Montserrat رسم می‌شوند
- ورود اعداد فارسی و انگلیسی، جداکننده‌ی سه‌رقمی خودکار، حالت «میلیون» و «عدد کامل»
- قیمت قبلی و درصد تغییر کنار هر دستگاه، تاریخ آخرین خروجی، ذخیره‌ی خودکار در مرورگر
- دو کیفیت خروجی: **چاپ** (2480×3508، ‏300 DPI) و **سبک** (1240×1754، برای پیام‌رسان‌ها)
- دکمه‌ی اشتراک‌گذاری مستقیم روی گوشی
- نام فایل با تاریخ شمسی: `Carbonix-PriceList-1405-09-15.pdf`
- صفحه با `noindex` علامت خورده تا در موتورهای جستجو نیاید

---

## انتشار

چون ابزار داخلی است، ریپو را **Private** بسازید. دو راه:

**الف) GitHub Pages** — برای ریپوی Private به پلن GitHub Pro/Team نیاز است.
1. محتوای همین پوشه را در ریشه‌ی ریپو push کنید:
   ```bash
   git init
   git add .
   git commit -m "Carbonix price list"
   git branch -M main
   git remote add origin https://github.com/<USERNAME>/carbonix-price-list.git
   git push -u origin main
   ```
2. **Settings → Pages → Deploy from a branch** → شاخه‌ی `main`، پوشه‌ی `/ (root)` → **Save**

**ب) Cloudflare Pages یا Netlify** (رایگان، با ریپوی Private) — ریپو را وصل کنید؛ Build command خالی و Output directory برابر `/` باشد.

> نکته: `noindex` فقط جلوی ایندکس شدن در گوگل را می‌گیرد. هر کس آدرس را داشته باشد می‌تواند صفحه را باز کند؛ آدرس را فقط در اختیار مدیر بگذارید. اگر قفل رمز لازم شد، Cloudflare Access (رایگان تا ۵۰ کاربر) ساده‌ترین راه است.

## اجرای محلی

اگر `index.html` را مستقیم با دابل‌کلیک باز کنید، مرورگر اجازه‌ی خروجی گرفتن نمی‌دهد. یک سرور ساده اجرا کنید:

```bash
python3 -m http.server 8000
# سپس: http://localhost:8000
```

## ساختار

```
index.html              صفحه
css/style.css           استایل (رنگ‌ها و اندازه‌ها در :root)
js/app.js               فرم، رندر پوستر، خروجی
js/pdf.js               سازنده‌ی PDF بدون وابستگی (JPEG → PDF A4)
assets/poster-bg.jpg    پس‌زمینه‌ی پوستر (PSD بدون لایه‌ی قیمت‌ها)
assets/logo.svg         لوگو
assets/wordmark.svg     نوشته‌ی CARBONIX
assets/fonts/           Darvish، Darvish Condensed، Montserrat
```

## تغییرات رایج

**قیمت‌های پیش‌فرض** (اولین باز شدن سایت) — `js/app.js`:
```js
var DEFAULT_VALUES   = [289, 457, 569, 653, 729, 793] ...  // میلیون
var DEFAULT_BASELINE = [263, 428, 536, 622, 692, 756] ...  // لیست قبلی، برای محاسبه‌ی درصد
```

**جای قیمت‌ها روی پوستر** — آرایه‌ی `DEVICES` در `js/app.js`؛ `x` لبه‌ی راست عدد و `y` خط کرسی آن روی بوم 2480×3508 است.

**متن‌های ثابت پوستر** (نام دستگاه‌ها، توضیحات، شماره تماس): در Photoshop ویرایش کنید، شش لایه‌ی قیمت را مخفی کنید و خروجی JPEG با ابعاد 2480×3508 را جایگزین `assets/poster-bg.jpg` کنید.
