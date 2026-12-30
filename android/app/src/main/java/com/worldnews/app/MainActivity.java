package com.worldnews.app;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.Base64;
import android.util.Log;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.FrameLayout;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;

/** الشاشة الوحيدة: بتعرض public/index.html، وبتديها اللي المتصفح ميقدرش عليه. */
public class MainActivity extends Activity {
    static final String HASH = "hash";
    static boolean visible;

    private static final int ASK_ALERTS = 7;

    private FrameLayout frame;
    private WebView web;
    private AppFiles files;
    private boolean broken;
    private VoicePack voicePack;
    private Speaker speaker;
    private ArabicTranslator translator;
    private ArticleView article;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.night));
        files = new AppFiles(this) {
            @Override
            void openOutside(Uri uri) {
                MainActivity.this.open(uri);
            }

            @Override
            void crashed() {
                MainActivity.this.crashed();
            }
        };
        files.attach(web);
        web.addJavascriptInterface(new Bridge(), "AndroidApp");
        voicePack = new VoicePack(this, (packState, percent) -> send("voice", json("state", packState, "percent", percent)));
        speaker = new Speaker(this, voicePack, (event, id) -> runOnUiThread(() -> spoken(event, id)));
        translator = new ArabicTranslator();
        frame = insideSystemBars(web);
        setContentView(frame);
        if (state == null || web.restoreState(state) == null) {
            web.loadUrl(AppFiles.ROOT + "index.html#" + hashOf(getIntent()));
        }
    }

    /**
     * محرك الصفحات وقع. لو كان قدام المستخدم، التطبيق بيفتح أخف (من غير صورة الأرض) لمدة أسبوع،
     * ولو وقع كذا مرة ورا بعض بيقفل بدل ما يفضل يفتح ويقع.
     */
    private void crashed() {
        broken = true;
        if (!visible) {
            recreate();
            return;
        }
        SharedPreferences prefs = getSharedPreferences("health", MODE_PRIVATE);
        long now = System.currentTimeMillis();
        int times = now - prefs.getLong("at", 0) < 2 * 60_000 ? prefs.getInt("times", 0) + 1 : 1;
        prefs.edit().putLong("at", now).putInt("times", times).apply();
        if (times > 3) finish();
        else recreate();
    }

    private boolean isLight() {
        long since = System.currentTimeMillis() - getSharedPreferences("health", MODE_PRIVATE).getLong("at", 0);
        return since < 7 * 24 * 60 * 60_000L;
    }

    /** من أندرويد 15 التطبيق بيترسم تحت شريط الحالة، فبنسيب مكانه ومكان الكيبورد. */
    private FrameLayout insideSystemBars(WebView content) {
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(getColor(R.color.night));
        frame.addView(content);
        if (Build.VERSION.SDK_INT >= 35) {
            frame.setOnApplyWindowInsetsListener((view, all) -> {
                Insets edge = all.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(edge.left, edge.top, edge.right, edge.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        return frame;
    }

    private static String hashOf(Intent intent) {
        String hash = intent == null ? null : intent.getStringExtra(HASH);
        return hash == null ? "" : hash;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String hash = hashOf(intent);
        closeArticle();
        if (!hash.isEmpty()) web.evaluateJavascript("location.hash=" + JSONObject.quote(hash), null);
    }

    @Override
    protected void onStart() {
        super.onStart();
        visible = true;
        // الفحص اللي في الخلفية بيستخدم نفس محرك الصفحات، فبيسيبه للي قدام المستخدم
        NewsJob.giveWay();
    }

    @Override
    protected void onResume() {
        super.onResume();
        Updates.check(this);
    }

    @Override
    protected void onStop() {
        visible = false;
        super.onStop();
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= TRIM_MEMORY_UI_HIDDEN && !speaker.isReading()) NewsReader.release();
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        if (!broken) web.saveState(state);
    }

    @Override
    public void onBackPressed() {
        if (article != null) {
            article.back();
            return;
        }
        web.evaluateJavascript("!!(window.appBack&&appBack())", handled -> {
            if ("true".equals(handled) || isDestroyed()) return;
            if (web.canGoBack()) web.goBack();
            else super.onBackPressed();
        });
    }

    @Override
    protected void onDestroy() {
        closeArticle();
        speaker.close();
        translator.close();
        files.close();
        web.destroy();
        super.onDestroy();
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request == ASK_ALERTS) send("alerts", alertsAllowed());
    }

    private boolean alertsAllowed() {
        return getSystemService(NotificationManager.class).areNotificationsEnabled();
    }

    /** بيبعت حدث للواجهة: appEvent(name, data) في native.js. */
    private void send(String name, Object data) {
        if (isDestroyed()) return;
        String json = data instanceof String ? JSONObject.quote((String) data) : String.valueOf(data);
        web.evaluateJavascript("window.appEvent&&appEvent(" + JSONObject.quote(name) + "," + json + ")", null);
    }

    private static JSONObject json(String key, Object value, String key2, Object value2) {
        try {
            return new JSONObject().put(key, value).put(key2, value2);
        } catch (JSONException e) {
            throw new IllegalArgumentException(e);
        }
    }

    // الشاشة بتفضل منورة طول القراءة عشان أندرويد ميوقفش التطبيق في النص
    private void spoken(String event, String id) {
        if (event.equals("start")) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        send("speech", json("state", event, "id", id));
    }

    void open(Uri uri) {
        String scheme = uri.getScheme();
        if ("mailto".equals(scheme)) start(new Intent(Intent.ACTION_SENDTO, uri));
        if (!"https".equals(scheme) && !"http".equals(scheme)) return;
        start(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));
    }

    private void start(Intent intent) {
        try {
            startActivity(intent);
        } catch (ActivityNotFoundException e) {
            Log.w("MainActivity", "no app for " + intent.getAction());
        }
    }

    private void openArticle(String url, boolean english, boolean arabic, int textSize) {
        closeArticle();
        article = new ArticleView(this, translator, url, english, arabic, textSize, this::closeArticle);
        frame.addView(article);
    }

    private void closeArticle() {
        if (article == null) return;
        frame.removeView(article);
        article.close();
        article = null;
        // لو ملف الترجمة نزل من جوه المقال، الواجهة تعرف وتترجم الباقي
        if (translator.isReady()) send("translator", "ready");
    }

    private void shareImage(String base64, String text) {
        try {
            Uri image = ShareProvider.save(this, Base64.decode(base64, Base64.DEFAULT));
            Intent send = new Intent(Intent.ACTION_SEND)
                    .setType("image/jpeg")
                    .putExtra(Intent.EXTRA_STREAM, image)
                    .putExtra(Intent.EXTRA_TEXT, text)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(ClipData.newRawUri(null, image));
            start(Intent.createChooser(send, null));
        } catch (IOException e) {
            Log.w("MainActivity", "share image", e);
        }
    }

    private void askForAlerts() {
        boolean canAsk = Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED;
        if (canAsk) requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, ASK_ALERTS);
        else send("alerts", alertsAllowed());
    }

    private void notificationSettings() {
        if (Build.VERSION.SDK_INT >= 26) {
            start(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
        } else {
            start(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
        }
    }

    private class Bridge {
        @JavascriptInterface
        public int versionCode() {
            return BuildConfig.VERSION_CODE;
        }

        @JavascriptInterface
        public String versionName() {
            return BuildConfig.VERSION_NAME;
        }

        @JavascriptInterface
        public void downloadUpdate() {
            runOnUiThread(() -> open(Uri.parse(BuildConfig.DOWNLOAD_URL)));
        }

        @JavascriptInterface
        public String appLink() {
            return BuildConfig.SHARE_URL;
        }

        @JavascriptInterface
        public void getFeed(String id) {
            files.getFeed(id, ok -> runOnUiThread(() -> send("feed", json("id", id, "ok", ok))));
        }

        @JavascriptInterface
        public boolean isLight() {
            return MainActivity.this.isLight();
        }

        @JavascriptInterface
        public boolean isMetered() {
            return AppFiles.metered(MainActivity.this);
        }

        @JavascriptInterface
        public void share(String title, String url) {
            Intent send = new Intent(Intent.ACTION_SEND)
                    .setType("text/plain")
                    .putExtra(Intent.EXTRA_TEXT, title + "\n" + url);
            runOnUiThread(() -> start(Intent.createChooser(send, null)));
        }

        @JavascriptInterface
        public void shareImage(String base64, String text) {
            runOnUiThread(() -> MainActivity.this.shareImage(base64, text));
        }

        @JavascriptInterface
        public void enableAlerts() {
            runOnUiThread(MainActivity.this::askForAlerts);
        }

        @JavascriptInterface
        public void scheduleAlerts(boolean on) {
            NewsJob.schedule(MainActivity.this, on);
        }

        @JavascriptInterface
        public void setWidget(String json) {
            NewsWidget.save(MainActivity.this, json);
        }

        @JavascriptInterface
        public boolean canPinWidget() {
            return NewsWidget.canPin(MainActivity.this);
        }

        @JavascriptInterface
        public void pinWidget() {
            runOnUiThread(() -> NewsWidget.pin(MainActivity.this));
        }

        @JavascriptInterface
        public void openNotificationSettings() {
            runOnUiThread(MainActivity.this::notificationSettings);
        }

        @JavascriptInterface
        public void startTranslator(boolean mobileData) {
            runOnUiThread(() -> translator.download(mobileData, ok -> send("translator", ok ? "ready" : "failed")));
        }

        @JavascriptInterface
        public void translate(int id, String text) {
            runOnUiThread(() -> translator.translate(text, arabic -> send("translated", json("id", id, "text", arabic))));
        }

        @JavascriptInterface
        public void openArticle(String url, boolean english, boolean arabic, int textSize) {
            String scheme = Uri.parse(url).getScheme();
            if (!"https".equals(scheme) && !"http".equals(scheme)) return;
            runOnUiThread(() -> MainActivity.this.openArticle(url, english, arabic, textSize));
        }

        @JavascriptInterface
        public void speak(String lines, String who, float speed) {
            runOnUiThread(() -> speaker.speak(lines, who, speed));
        }

        @JavascriptInterface
        public void setSpeed(float speed) {
            runOnUiThread(() -> speaker.setSpeed(speed));
        }

        @JavascriptInterface
        public boolean hasVoice() {
            return voicePack.isReady();
        }

        @JavascriptInterface
        public boolean downloadingVoice() {
            return voicePack.isDownloading();
        }

        @JavascriptInterface
        public void downloadVoice() {
            runOnUiThread(voicePack::download);
        }

        @JavascriptInterface
        public void stopSpeaking() {
            runOnUiThread(() -> {
                speaker.stop();
                getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }
    }
}
