<div dir="rtl">

<div align="center">

<img src="./assets/favicon.svg" width="84" height="84" alt="لوگوی GitCard">

# GitCard (گیت‌کارت)

**هر پروفایل عمومی گیت‌هاب را به یک کارت هویت توسعه‌دهنده با طراحی ترمینال و قابل اشتراک‌گذاری تبدیل کنید.**

[![دموی زنده](https://img.shields.io/badge/Live_Demo-GitHub_Pages-D13217?style=for-the-badge)](https://theaminam.github.io/gitcard/)
[![مجوز MIT](https://img.shields.io/badge/License-MIT-161920?style=for-the-badge)](./LICENSE)
[![بدون وابستگی](https://img.shields.io/badge/Dependencies-Zero-2A6B37?style=for-the-badge)](#تکنولوژیهای-استفادهشده)
[![تست‌های واحد](https://img.shields.io/badge/Node_Tests-32_Passing-1F51B5?style=for-the-badge)](#اجرای-تستها)

[دموی زنده](https://theaminam.github.io/gitcard/) &nbsp;&middot;&nbsp;
[امکانات](#امکانات-اصلی) &nbsp;&middot;&nbsp;
[حالت نبرد](#حالت-نبرد-battle-mode) &nbsp;&middot;&nbsp;
[خروجی PNG](#خروجی-png-و-اشتراکگذاری) &nbsp;&middot;&nbsp;
[فرمول امتیاز](#امتیاز-عنوان-و-نشانها) &nbsp;&middot;&nbsp;
[اجرای محلی](#نصب-و-اجرای-محلی) &nbsp;&middot;&nbsp;
[English README](./README.md)

<br>

<img src="./assets/screenshot-desktop.png" alt="تصویر محیط دسکتاپ GitCard برای پروفایل octocat در تم Midnight" width="900">

</div>

---

## معرفی GitCard

**GitCard** یک وب‌اپلیکیشن متن‌باز، سریع و بدون نیاز به سرور است که با HTML، CSS و JavaScript خالص (ES Modules) پیاده‌سازی شده است. کافی است نام کاربری، فرمت `@username` یا لینک کامل پروفایل گیت‌هاب را وارد کنید تا کارت ترمینال الهام‌گرفته از `neofetch` با **تصویر آواتار تبدیل‌شده به ASCII در مرورگر**، آمار واقعی مخازن، تفکیک زبان‌های اصلی، محبوب‌ترین مخزن، نشان‌های دستاورد، عنوان توسعه‌دهنده و امتیاز شفاف **۰ تا ۱,۰۰۰** تولید شود.

تمام داده‌ها به‌طور مستقیم از API عمومی گیت‌هاب خوانده می‌شوند؛ **بدون نیاز به توکن، بدون بک‌اند، بدون ثبت‌نام، بدون کوکی و بدون هیچ‌گونه اسکریپت ردیابی.**

---

## امکانات اصلی

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>کارت ترمینال Neofetch</strong><br>
      نمایش پروفایل در قاب ترمینال با تبدیل زنده آواتار کاربر به هنر ASCII در مرورگر (و مونوگرام ASCII جایگزین در صورت خطای بارگذاری تصویر) و نشانگر چشمک‌زن سازگار با <code>prefers-reduced-motion</code>.
    </td>
    <td width="50%" valign="top">
      <strong>تحلیل هوشمند ورودی و لغو درخواست‌های قدیمی</strong><br>
      پشتیبانی از <code>octocat</code>، <code>@torvalds</code> و لینک کامل <code>github.com/sindresorhus</code> با اعتبارسنجی دقیق پیش از ارسال درخواست و مدیریت جستجوهای سریع با <code>AbortController</code>.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>حالت نبرد (Battle Mode)</strong><br>
      مقایسه دو توسعه‌دهنده کنار هم در ۶ معیار واقعی همراه با برچسب واضح برنده و تساوی (بدون اتکای صرف به رنگ)، حفظ پروفایل موفق هنگام خطای کاربر دوم و لینک‌های <code>?battle=user1,user2</code>.
    </td>
    <td width="50%" valign="top">
      <strong>خروجی PNG با کیفیت ۱۰۸۰×۱۳۵۰</strong><br>
      رسم مستقیم کارت با Canvas 2D API منطبق با تم فعال، شامل شکستن و کوتاه‌سازی خودکار متن‌های طولانی، پرتره ASCII و بدون افت کیفیت اسکرین‌شات DOM.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>سه تم استاندارد WCAG AA</strong><br>
      تغییر آنی میان <strong>Midnight</strong> (تیره پیش‌فرض)، <strong>Paper</strong> (روشن کاغذی) و <strong>Aurora</strong> (تیره بنفش و فیروزه‌ای) با ذخیره در <code>localStorage</code> و احترام به <code>prefers-color-scheme</code>.
    </td>
    <td width="50%" valign="top">
      <strong>کش هوشمند ۳۰ دقیقه‌ای</strong><br>
      کاهش مصرف محدودیت API گیت‌هاب همراه با تاریخچه قابل حذف جستجوهای اخیر، دکمه تازه‌سازی (Refresh) و نمایش نسخه کش‌شده در صورت برخورد به Rate Limit.
    </td>
  </tr>
</table>

---

## حالت نبرد (Battle Mode)

با رفتن به تب **Battle** — یا باز کردن مستقیم آدرسی مانند `https://theaminam.github.io/gitcard/?battle=octocat,torvalds` — می‌توانید دو پروفایل عمومی گیت‌هاب را از نظر امتیاز کلی، مجموع ستاره‌ها، دنبال‌کنندگان، مخازن عمومی، فورک‌های دریافتی و تعداد زبان‌های اصلی مقایسه کنید.

- جلوگیری از ورودی خالی، نام کاربری نامعتبر و مقایسه یک کاربر با خودش پیش از ارسال درخواست به API.
- دریافت هم‌زمان هر دو پروفایل با استفاده مجدد از کش؛ در صورت خطا در یکی از دو کاربر، کارت کاربر موفق حفظ می‌شود و امکان تلاش مجدد مستقل برای هر کارت وجود دارد.
- مشخص کردن برنده هر سطر و برنده نهایی با نشانگرهای متنی و بصری (`Winner`، `▲ Win`، `Tie`) و لحن محترمانه.

<p align="center">
  <img src="./assets/screenshot-battle.png" alt="مقایسه دو پروفایل octocat و torvalds در حالت Battle" width="880">
</p>

---

## خروجی PNG و اشتراک‌گذاری

زیر هر کارت تولیدشده دکمه‌های سریع زیر در دسترس هستند:

- **Download PNG:** تولید و دانلود مستقیم تصویر `1080 × 1350` با Canvas 2D مطابق تم فعال، شامل پرتره ASCII (یا مونوگرام جایگزین)، ۶ آمار اصلی، امتیاز، نشان‌ها، مخزن برتر، نوار زبان‌ها و لوگوی GitCard.
- **Copy share link:** کپی دقیق آدرس قابل اشتراک‌گذاری (`?user=username` یا `?battle=user1,user2`) سازگار با مسیرهای فرعی GitHub Pages.
- **Copy image و Share:** فعال‌سازی هوشمند بر اساس پشتیبانی مرورگر (`ClipboardItem` و `Web Share API`) با پیام وضعیت شفاف.

<div align="center">
<table>
  <tr>
    <th align="center">خروجی واقعی ۱۰۸۰×۱۳۵۰ (پروفایل <code>torvalds</code>)</th>
    <th align="center">نمای واکنش‌گرا در موبایل (<code>octocat</code>)</th>
  </tr>
  <tr>
    <td align="center" valign="top">
      <img src="./assets/screenshot-export.png" alt="خروجی PNG با ابعاد 1080 در 1350 برای Linus Torvalds" width="380">
    </td>
    <td align="center" valign="top">
      <img src="./assets/screenshot-mobile.png" alt="نمای موبایل GitCard برای octocat" width="260">
    </td>
  </tr>
</table>
</div>

---

## شخصی‌سازی تم‌ها

هر سه تم GitCard با کنتراست استاندارد **WCAG AA** (حداقل نسبت ۴.۵:۱ برای متن‌ها و دکمه‌ها) طراحی شده‌اند:

| نام تم | ظاهر و پالت رنگ | رفتار پیش‌فرض |
| --- | --- | --- |
| **Midnight** | پس‌زمینه ذغالی `#0F1115`، قاب ترمینال `#161920`، تاکید شنگرفی و ASCII سبز ماچا | پیش‌فرض برای حالت تیره سیستم‌عامل |
| **Paper** | پس‌زمینه کاغذی `#F5F2EB`، کارت سفید و متن جوهری خوانا | انتخاب خودکار در اولین بازدید با حالت روشن سیستم‌عامل |
| **Aurora** | پس‌زمینه تیره `#10131C` با دکمه‌ها و برچسب‌های بنفش ملایم و ASCII فیروزه‌ای | ذخیره دائمی در `localStorage` |

<div align="center">
<table>
  <tr>
    <th align="center">تم Paper (روشن)</th>
    <th align="center">تم Aurora (بنفش و فیروزه‌ای)</th>
  </tr>
  <tr>
    <td align="center"><img src="./assets/screenshot-paper.png" alt="نمای تم روشن Paper در GitCard" width="430"></td>
    <td align="center"><img src="./assets/screenshot-aurora.png" alt="نمای تم Aurora در GitCard" width="430"></td>
  </tr>
</table>
</div>

---

## تکنولوژی‌های استفاده‌شده

| بخش | فناوری | دلیل انتخاب |
| --- | --- | --- |
| **رابط کاربری** | HTML5، CSS3 و فونت‌های سیستمی | بارگذاری سریع، بدون حجم اضافه و خروجی پایدار در Canvas |
| **منطق برنامه** | JavaScript مدرن با ES Modules | تفکیک تمیز محاسبات خالص، ارتباط API، رندر DOM و خروجی PNG بدون Build Step |
| **گرافیک و آیکون** | Canvas 2D API و SVG داخلی | رسم تیز PNG و آیکون‌های یکدست بدون کتابخانه خارجی |
| **منبع داده** | GitHub REST API عمومی (`2022-11-28`) | آمار کاملاً واقعی بدون نیاز به توکن یا سرور واسط |
| **امنیت** | سیاست سخت‌گیرانه CSP، رندر صرفاً با `textContent` و فیلتر `https:` | جلوگیری از XSS و لینک‌های ناامن |
| **تست خودکار** | تست‌رانر داخلی Node.js (`node --test`) | اجرای سریع تست‌ها بدون نصب حتی یک پکیج خارجی |

---

## نحوه عملکرد برنامه

1. **اعتبارسنجی محلی:** حذف فاصله‌های اضافی، استخراج نام کاربری از `@handle` یا لینک `github.com/{username}` و بررسی تطابق با قاعده رسمی نام کاربری گیت‌هاب.
2. **دریافت داده‌های عمومی:** ارسال درخواست به سه اندپوینت عمومی گیت‌هاب با هدرهای `Accept: application/vnd.github+json` و `X-GitHub-Api-Version: 2022-11-28`:
   - `GET /users/{username}`
   - `GET /users/{username}/repos?type=owner&per_page=100&sort=updated` *(صفحه‌بندی با هدر `Link` تا سقف ۱۰ صفحه / ۱,۰۰۰ مخزن)*
   - `GET /users/{username}/events/public?per_page=100`
3. **پایداری و کش:** تایم‌اوت ۱۰ ثانیه‌ای، حداکثر **۱ تلاش مجدد** برای خطاهای موقت شبکه یا `5xx` (بدون تلاش مجدد برای `404` و Rate Limit) و کش ۳۰ دقیقه‌ای نسخه‌بندی‌شده در `localStorage`.
4. **محاسبه و نمایش:** محاسبه آمار مخازن غیر فورک، انتخاب مخزن برتر، تفکیک زبان‌ها (۵ زبان برتر + `Other`)، الگوی فعالیت به وقت محلی، امتیاز، نشان‌ها، عنوان توسعه‌دهنده و نمونه‌برداری آواتار به ASCII.

---

## امتیاز، عنوان و نشان‌ها

### فرمول امتیاز توسعه‌دهنده (۰ تا ۱,۰۰۰)

امتیاز GitCard یک شاخص مقایسه شفاف و سرگرم‌کننده است و **رتبه‌بندی رسمی گیت‌هاب محسوب نمی‌شود**:

| معیار | سقف امتیاز | فرمول دقیق |
| --- | ---: | --- |
| **مجموع ستاره‌ها** *(مخازن غیر فورک)* | ۳۵۰ | `min(350, 350 * log10(1 + stars) / log10(1 + 100000))` |
| **دنبال‌کنندگان (Followers)** | ۲۵۰ | `min(250, 250 * log10(1 + followers) / log10(1 + 100000))` |
| **مخازن عمومی غیر فورک** | ۱۵۰ | `min(150, 150 * log10(1 + nonForkRepos) / log10(1 + 500))` |
| **فورک‌های دریافتی** *(مخازن غیر فورک)* | ۱۵۰ | `min(150, 150 * log10(1 + forks) / log10(1 + 50000))` |
| **تنوع زبان‌های اصلی** | ۱۰۰ | `100 * min(distinctLanguages, 10) / 10` |

### اولویت قطعی انتخاب عنوان توسعه‌دهنده

1. مجموع ستاره‌ها ≥ ۱,۰۰۰ ← `Open-Source Star Collector`
2. دنبال‌کنندگان ≥ ۵,۰۰۰ ← `Community Favorite`
3. تعداد زبان‌های اصلی ≥ ۶ ← `Polyglot Explorer`
4. مخازن غیر فورک ≥ ۱۰۰ ← `Prolific Builder`
5. ترکیب بازه فعالیت اخیر و زبان اصلی برتر ← مانند `Night-Owl JavaScript Builder` یا `Early-Bird Python Crafter`
6. در صورت نبود داده کافی از فعالیت یا زبان ← `Rising Builder`

### آستانه و اولویت نشان‌ها (Badges)

حداکثر **۳ نشان برتر** روی کارت نمایش داده می‌شود و تمام نشان‌های کسب‌شده در بخش **Profile insights** فهرست می‌شوند:

| اولویت | نشان | شرط دریافت |
| :---: | --- | --- |
| ۱ | **Star Collector** | حداقل ۱۰۰ ستاره در مخازن غیر فورک |
| ۲ | **Community Favorite** | حداقل ۱,۰۰۰ دنبال‌کننده |
| ۳ | **Polyglot** | حداقل ۵ زبان اصلی متفاوت |
| ۴ | **Prolific Builder** | حداقل ۵۰ مخزن عمومی غیر فورک |
| ۵ | **Veteran** | حداقل ۱۰ سال سابقه حساب گیت‌هاب |
| ۶ | **Night Owl** | بیشترین فعالیت عمومی اخیر در بازه ۲۳:۰۰ تا ۰۴:۵۹ به وقت محلی |

**بازه‌های فعالیت اخیر** *(به وقت محلی بازدیدکننده؛ حداقل **۱۰ رویداد عمومی اخیر** لازم است وگرنه پیام «Not enough recent public activity» نمایش داده می‌شود)*:
- `Night Owl` (۰۰:۰۰ تا ۰۴:۵۹ و ۲۳:۰۰ تا ۲۳:۵۹) · `Early Bird` (۰۵:۰۰ تا ۰۸:۵۹) · `Daytime Builder` (۰۹:۰۰ تا ۱۶:۵۹) · `Evening Builder` (۱۷:۰۰ تا ۲۲:۵۹).
- در صورت تساوی، اولویت به ترتیب `Night Owl` ← `Early Bird` ← `Daytime Builder` ← `Evening Builder` است.

---

## محدودیت‌های API گیت‌هاب

- **محدودیت ۶۰ درخواست در ساعت:** درخواست‌های بدون احراز هویت به API گیت‌هاب برای هر IP حداکثر ۶۰ بار در ساعت مجاز است. کش ۳۰ دقیقه‌ای و نمایش زمان بازنشانی از هدر `X-RateLimit-Reset` این محدودیت را مدیریت می‌کند.
- **سقف ۱,۰۰۰ مخزن:** حساب‌هایی با بیش از ۱,۰۰۰ مخزن عمومی پس از ۱۰ صفحه متوقف می‌شوند و برچسب شفاف نمونه‌گیری در کنار آمارها، نوار زبان، بخش تحلیل و خروجی PNG نمایش داده می‌شود.
- **مخازن مالکیتیِ غیر فورک:** ستاره‌ها، فورک‌ها، مخزن برتر و زبان‌ها فقط از مخازن غیر فورک محاسبه می‌شوند و تعداد کل مخازن عمومی (`Public repos`) جداگانه نمایش داده می‌شود.
- **تعداد مخازن بر اساس زبان اصلی:** نمودار زبان نشان‌دهنده تعداد مخازن بر پایه زبان اصلی است، نه درصد خطوط کد.
- **بدون ادعای Streak:** به دلیل محدودیت ۱۰۰ رویداد عمومی اخیر در API عمومی، هیچ استریک یا نمودار مشارکت جعلی نمایش داده نمی‌شود.

---

## نصب و اجرای محلی

برای بارگذاری صحیح ES Modules، پروژه را با یک سرور استاتیک محلی اجرا کنید:

<div dir="ltr">

```bash
git clone https://github.com/theaminam/gitcard.git
cd gitcard
python3 -m http.server 8000
```

</div>

سپس آدرس **http://localhost:8000** را در مرورگر باز کنید.

> در سیستم‌هایی که Python نصب نیست و Node.js در دسترس است، می‌توانید از دستور زیر استفاده کنید:

<div dir="ltr">

```bash
npx --yes serve -l 8000 .
```

</div>

---

## اجرای تست‌ها

پروژه شامل **۳۲ تست واحد در ۱۱ مجموعه تست** با تست‌رانر داخلی Node.js است (بدون نیاز به نصب پکیج):

<div dir="ltr">

```bash
node --test
```

</div>

---

## استقرار روی GitHub Pages

پروژه به‌طور کامل برای انتشار مستقیم روی GitHub Pages آماده شده است (شامل فایل `.nojekyll` و مسیرهای نسبی سازگار با زیرمسیر مخزن):

1. وارد بخش **Settings → Pages** در مخزن شوید (`https://github.com/theaminam/gitcard/settings/pages`).
2. در قسمت **Build and deployment** گزینه **Deploy from a branch** را انتخاب کنید.
3. شاخه **`main`** و پوشه **`/ (root)`** را انتخاب کرده و **Save** را بزنید.
4. پس از حدود یک دقیقه سایت روی آدرس **https://theaminam.github.io/gitcard/** در دسترس خواهد بود.

---

## ساختار پروژه

<div dir="ltr">

```text
gitcard/
├── .nojekyll                  # غیرفعال‌سازی پردازش Jekyll در GitHub Pages
├── index.html                 # ساختار HTML5، سیاست امنیتی CSP و متاتگ‌های اشتراک‌گذاری
├── package.json               # تعریف ES Modules برای اجرای `node --test` (بدون وابستگی)
├── css/
│   └── styles.css             # تم‌های Midnight، Paper و Aurora و طراحی واکنش‌گرا
├── js/
│   ├── app.js                 # مدیریت وضعیت، همگام‌سازی URL، تم و AbortController
│   ├── api.js                 # ارتباط با API گیت‌هاب، صفحه‌بندی Link، کش و مدیریت خطا
│   ├── ascii.js               # تبدیل آواتار به ASCII با Canvas و مونوگرام جایگزین
│   ├── battle.js              # رابط حالت نبرد و جدول مقایسه ۶ معیاری
│   ├── card.js                # رندر کارت ترمینال، حالت‌های خالی/بارگذاری/خطا و تحلیل‌ها
│   ├── export.js              # تولید خروجی PNG در ابعاد 1080×1350 با Canvas 2D
│   ├── stats.js               # محاسبات خالص امتیاز، عنوان، نشان‌ها، زبان‌ها و نبرد
│   └── utils.js               # اعتبارسنجی نام کاربری و URL، قالب‌بندی و رنگ زبان‌ها
├── assets/
│   ├── favicon.svg            # آیکون برداری ترمینال و کارت توسعه‌دهنده
│   ├── favicon-32.png         # فاوآیکون ۳۲×۳۲
│   ├── apple-touch-icon.png   # آیکون ۱۸۰×۱۸۰
│   ├── og-image.png           # تصویر پیش‌نمایش شبکه‌های اجتماعی (۱۲۸۰×۶۴۰)
│   ├── screenshot-desktop.png # تصویر واقعی دسکتاپ (تم Midnight)
│   ├── screenshot-paper.png   # تصویر واقعی دسکتاپ (تم Paper)
│   ├── screenshot-aurora.png  # تصویر واقعی دسکتاپ (تم Aurora)
│   ├── screenshot-battle.png  # تصویر واقعی حالت Battle
│   ├── screenshot-export.png  # نمونه واقعی خروجی PNG (۱۰۸۰×۱۳۵۰)
│   └── screenshot-mobile.png  # تصویر واقعی نمای موبایل
├── tests/
│   ├── api.test.js            # تست‌های API، صفحه‌بندی، کش و تلاش مجدد
│   ├── ascii.test.js          # تست‌های پرتره ASCII جایگزین و نگاشت تم روشن/تیره
│   ├── stats.test.js          # تست‌های امتیاز، عنوان، نشان‌ها، زبان‌ها و نبرد
│   └── utils.test.js          # تست‌های Regex نام کاربری، URL و ابزارهای کمکی
├── README.md                  # مستندات انگلیسی
├── README.fa.md               # مستندات فارسی
├── LICENSE                    # مجوز MIT
└── .gitignore
```

</div>

---

## مجوز و سلب مسئولیت

منتشرشده تحت مجوز [MIT License](./LICENSE) — Copyright © 2026 Amin.

پروژه GitCard یک ابزار متن‌باز مستقل است و **هیچ‌گونه وابستگی یا تایید رسمی از سوی شرکت GitHub, Inc. ندارد**.

</div>
