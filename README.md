# world-news

تطبيق ويب عربي بيعرض أخبار العالم (حروب، اقتصاد، مصر) من خلاصات RSS.

## التشغيل
محتاج Node 18 أو أحدث، ومفيش مكتبات تتثبت.

    npm start      # http://localhost:3000
    npm test

## النشر على Vercel
اعمل Import للمستودع من https://vercel.com/new واختار Framework Preset = Other.

## المصادر
عدّلها في `lib/feeds.js`.

## تطبيق أندرويد
الكود في `android/`. مع كل push، GitHub Actions بيبني APK: من تبويب **Actions** افتح آخر تشغيل ونزّل `world-news-apk`.

دي نسخة debug للتجربة. مفتاح التوقيع بيتغير مع كل بناء، فلازم تمسح النسخة القديمة قبل تثبيت الجديدة.
