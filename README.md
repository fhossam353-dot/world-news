# أخبار العالم

تطبيق أندرويد بالعربي بيجمع أخبار العالم من 24 مصدر، ويعرضها على كرة أرضية بتلف لمكان الخبر، أو كروت، أو قايمة.

- الرابط الثابت للتنزيل: https://github.com/fhossam353-dot/world-news-app/releases/latest/download/world-news.apk
- [كل النسخ](https://github.com/fhossam353-dot/world-news/releases)
- [الأخبار جاية منين](SOURCES.md)
- [النشر على جوجل بلاي](PLAY.md)
- [سياسة الخصوصية](PRIVACY.md)

## البناء

كل push على `main` بيشغل الاختبارات، ويبني نسخة أساسية (release)، وينشرها في Releases: `world-news.apk` للرابط و`world-news-play.aab` لجوجل بلاي.

## التحديث

نسخة الرابط بتقرا `version.json` من مستودع `world-news-app` العام كل ما تتفتح، ولو في رقم أحدث بتظهر شاشة تحديث إجباري. المستودع العام فيه ملفات التنزيل بس، والكود والمفتاح هنا.

البناء بينشر هناك بنفسه لو السر `PUBLISH_TOKEN` موجود في Settings > Secrets > Actions: توكن fine-grained على `world-news-app` بس، بصلاحية Contents: Read and write.

كل النسخ متوقعة بنفس المفتاح `android/app/app.keystore`، فالتحديث بينزل فوق القديم. لو المفتاح اتغير أو اتمسح، التحديث مش هينزل غير بعد مسح التطبيق. كلمة سره مكتوبة في `android/app/build.gradle`، فخلي المستودع Private.

## الملفات

| المكان | فيه إيه |
| --- | --- |
| `public/` | الواجهة كلها، ونفسها جوه تطبيق الموبايل |
| `public/feeds.json` | المصادر |
| `public/news.js` | قراءة الخلاصات وتحديد القسم والمكان |
| `public/places.js` | البلاد وكلمات البحث بتاعتها |
| `android/` | تطبيق أندرويد |
| `api/feed.js`, `server.js` | نسخة الويب |

## تشغيل نسخة الويب

محتاج Node 20 أو أحدث، ومفيش مكتبات تتثبت.

    npm start      # http://localhost:3000
    npm test

الخطوط بتتضاف وقت بناء الـ APK بس، فنسخة الويب بتظهر بخط الجهاز.
