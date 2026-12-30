# أخبار العالم

تطبيق أندرويد بالعربي بيجمع أخبار العالم من 38 مصدر ويترجم الإنجليزي منها للعربي، ويعرضها على صورة حقيقية للأرض بتلف لمكان الخبر. المقال كله بيتقري جوه التطبيق بتصميمه.

- الرابط الثابت للتنزيل: https://github.com/fhossam353-dot/world-news/releases/latest/download/world-news.apk
- [كل النسخ](https://github.com/fhossam353-dot/world-news/releases)
- [الأخبار جاية منين](SOURCES.md)
- [النشر على جوجل بلاي](PLAY.md)
- [تواصل معانا](CONTACT.md)
- [سياسة الخصوصية](PRIVACY.md)

## البناء

كل push على `main` بيشغل الاختبارات، ويبني نسخة أساسية (release)، وينشرها في Releases: `world-news.apk` للرابط و`world-news-play.aab` لجوجل بلاي.

## التحديث

نسخة الرابط بتقرا `version.json` من آخر نسخة منشورة كل ما تتفتح، ولو في رقم أحدث بتظهر شاشة تحديث إجباري. ده محتاج المستودع يكون عام.

## مفتاح التوقيع

كل النسخ متوقعة بمفتاح واحد، `android/app/release.keystore`، فالتحديث بينزل فوق القديم. الملف مشفر، وكلمة سره في Settings > Secrets > Actions باسم `KEY_PASSWORD`.

**لو كلمة السر ضاعت أو المفتاح اتمسح، مفيش تحديث هينزل عند حد غير لو مسح التطبيق.** احتفظ بيها في مدير كلمات السر، ومتكتبهاش في الكود.

المفتاح بيتعمل مرة واحدة: ضيف السر (20 حرف أو أكتر، عشوائي)، وبعدها شغّل Actions > Create signing key.

## الملفات

| المكان | فيه إيه |
| --- | --- |
| `public/` | الواجهة كلها، ونفسها جوه تطبيق الموبايل |
| `public/feeds.json` | المصادر |
| `public/news.js` | قراءة الخلاصات وتحديد القسم والمكان |
| `public/places.js` | كل دول العالم وكلمات البحث بتاعتها، والدول العربية والأوروبية |
| `public/similar.js` | معرفة نفس الخبر عند أكتر من مصدر |
| `public/alerts.js`, `public/background.js` | اختيار خبر الإشعار والتطبيق مقفول |
| `public/globe.js`, `public/earth.js` | الأرض: كرة بتتلف باللمس، أو أفق من الفضا، أو صورة ثابتة. وصورتها بـ WebGL |
| `public/places/`, `tools/stamps.mjs` | صورة قمر صناعي صغيرة لكل دولة، والأداة اللي بتعملها |
| `public/reader.js` | بيطلع كلام المقال وصوره من صفحة الموقع |
| `public/reading.js` | صفحة القراءة: العرض والترجمة وشكل الخط والصفحة |
| `public/dom.js`, `public/time.js` | الأيقونات والورقة اللي بتطلع من تحت، والمواعيد |
| `public/vendor/readability.js` | [Mozilla Readability](https://github.com/mozilla/readability)، أداة وضع القراءة بتاعة فايرفوكس، رخصة Apache-2.0، ومن غير أي تعديل |
| `public/map.js`, `tools/map.py` | قراءة الحدود والأسماء، والأداة اللي بتعمل ملفاتها |
| `public/heat.js` | أخبار الحروب لآخر 7 أيام لخريطة الحروب |
| `public/archive.js` | عناوين آخر أسبوعين، وقصة الخبر يوم بيوم |
| `public/topics.js` | المواضيع اللي المستخدم بيتابعها |
| `public/rates.js`, `public/rates.json` | أسعار الدولار والدهب |
| `public/widget.js` | بيانات ويدجت الشاشة الرئيسية |
| `public/pace.js` | تقسيم الشغل التقيل عشان الشاشة متعلقش |
| `public/voice.js` | اختيار صوت القراية وسرعته وتنزيل ملفه |
| `public/native.js` | الترجمة والصوت والكلام مع أندرويد |
| `android/` | تطبيق أندرويد |
| `api/`, `server.js` | نسخة الويب |

## صوت المذيع والمذيعة

بيشتغل على الموبايل نفسه من غير نت. الملفات في `android/app/src/main/java/com/worldnews/app/`: `SpokenArabic` بيحول الأرقام لكلام والكلام لأصوات، و`NewsVoice` بيشغّل النموذج، و`NewsReader` بيشغّل الصوت، و`VoicePack` بينزل ملفه (حوالي 34 ميجا، من [`voice/voice-1.zip`](voice/voice-1.zip)) ويتأكد من بصمته.

- [tiny-voca-arabic v2.1](https://huggingface.co/oddadmix/tiny-voca-arabic-v2.1) بينطق الكلام، من oddadmix ومبني على tiny-voca بتاع Muhammed Nazeem. رخصة Apache-2.0.
- [CATT](https://github.com/abjadai/catt) بيشكّل النص، من Abjad AI. رخصة Apache-2.0.
- [voca-arabic](https://github.com/mohammadaboulela/voca-arabic)، منه ملفات ONNX وطريقة تحويل الحروف لأصوات. رخصة Apache-2.0. الملفات اتصغرت (CATT لـ 8-bit والصوت لـ 16-bit) من غير أي تدريب.
- [ONNX Runtime](https://onnxruntime.ai) من مايكروسوفت، رخصة MIT.

الأصوات معمولة بالكمبيوتر، مش تسجيل لحد.

## الخريطة

- `public/earth.jpg`: صورة NASA Blue Marble، ملكية عامة. النسخة المستخدمة من مستودع [three-globe](https://github.com/vasturiano/three-globe).
- `public/map.bin` و`map.json` و`countries.png`: من [Natural Earth](https://www.naturalearthdata.com)، ملكية عامة، بملف وجهة النظر المصرية للحدود. بيتعملوا بـ `python3 -I tools/map.py <مجلد geojson>`.

## تشغيل نسخة الويب

محتاج Node 20 أو أحدث، ومفيش مكتبات تتثبت.

    npm start      # http://localhost:3000
    npm test

الخطوط (Beiruti وNoto Naskh Arabic) بتتضاف وقت بناء الـ APK بس، فنسخة الويب بتظهر بخط الجهاز.
