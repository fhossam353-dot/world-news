package com.worldnews.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/** بيعرض الواجهة اللي في public/ من جوه التطبيق، وبيجيب خلاصات الأخبار من مواقعها مباشرة. */
public class MainActivity extends Activity {
    // نطاق محجوز من جوجل للملفات اللي جوه التطبيق، مبيطلعش على النت
    private static final String HOST = "appassets.androidplatform.net";

    private final Map<String, String> feeds = new HashMap<>();
    private WebView web;

    @Override
    @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        readFeeds();
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.night));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(), "AndroidApp");
        web.setWebViewClient(new Client());
        setContentView(insideSystemBars(web));
        if (state == null || web.restoreState(state) == null) web.loadUrl("https://" + HOST + "/index.html");
    }

    /** من أندرويد 15 التطبيق بيترسم تحت شريط الحالة، فبنسيب مكانه ومكان الكيبورد. */
    private FrameLayout insideSystemBars(WebView content) {
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(getColor(R.color.night));
        frame.addView(content);
        if (Build.VERSION.SDK_INT >= 35) {
            frame.setOnApplyWindowInsetsListener((view, all) -> {
                android.graphics.Insets edge = all.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(edge.left, edge.top, edge.right, edge.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        return frame;
    }

    @Override
    protected void onResume() {
        super.onResume();
        Updates.check(this);
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        web.saveState(state);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    private void readFeeds() {
        try (InputStream in = getAssets().open("feeds.json")) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
            JSONArray list = new JSONArray(new String(out.toByteArray(), StandardCharsets.UTF_8));
            for (int i = 0; i < list.length(); i++) {
                JSONObject feed = list.getJSONObject(i);
                feeds.put(feed.getString("id"), feed.getString("url"));
            }
        } catch (Exception e) {
            throw new IllegalStateException("feeds.json", e);
        }
    }

    private void open(Uri uri) {
        String scheme = uri.getScheme();
        if (!"https".equals(scheme) && !"http".equals(scheme)) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException ignored) {
            // مفيش متصفح على الموبايل
        }
    }

    private class Bridge {
        @JavascriptInterface
        public void share(String title, String url) {
            Intent send = new Intent(Intent.ACTION_SEND)
                    .setType("text/plain")
                    .putExtra(Intent.EXTRA_TEXT, title + "\n" + url);
            runOnUiThread(() -> startActivity(Intent.createChooser(send, null)));
        }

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
    }

    private class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (HOST.equals(request.getUrl().getHost())) return false;
            open(request.getUrl());
            return true;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (!HOST.equals(uri.getHost())) return null;
            String path = uri.getPath() == null ? "" : uri.getPath().substring(1);
            if (path.equals("api/feed")) {
                String url = feeds.get(String.valueOf(uri.getQueryParameter("id")));
                return url == null ? missing() : new WebResourceResponse("text/plain", null, new FeedStream(url));
            }
            if (path.equals("api/update")) {
                String url = BuildConfig.UPDATE_URL;
                return url.isEmpty() ? missing() : new WebResourceResponse("application/json", "utf-8", new FeedStream(url));
            }
            try {
                return new WebResourceResponse(typeOf(path), "utf-8", getAssets().open(path));
            } catch (IOException e) {
                return missing();
            }
        }

        private WebResourceResponse missing() {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
        }

        private String typeOf(String path) {
            if (path.endsWith(".html")) return "text/html";
            if (path.endsWith(".css")) return "text/css";
            if (path.endsWith(".js")) return "text/javascript";
            if (path.endsWith(".json")) return "application/json";
            if (path.endsWith(".svg")) return "image/svg+xml";
            if (path.endsWith(".ttf")) return "font/ttf";
            return "application/octet-stream";
        }
    }

    /** بيفتح الاتصال مع أول قراءة، عشان كل المصادر تتحمل مع بعض مش ورا بعض. */
    private static class FeedStream extends InputStream {
        private final String url;
        private HttpURLConnection connection;
        private InputStream in;

        FeedStream(String url) {
            this.url = url;
        }

        private InputStream source() throws IOException {
            if (in == null) {
                connection = (HttpURLConnection) new URL(url).openConnection();
                connection.setConnectTimeout(10000);
                connection.setReadTimeout(10000);
                connection.setRequestProperty("User-Agent", "WorldNews/1.0 (RSS reader)");
                if (connection.getResponseCode() != 200) throw new IOException("HTTP " + connection.getResponseCode());
                in = connection.getInputStream();
            }
            return in;
        }

        @Override
        public int read() throws IOException {
            return source().read();
        }

        @Override
        public int read(byte[] buffer, int offset, int length) throws IOException {
            return source().read(buffer, offset, length);
        }

        @Override
        public void close() throws IOException {
            if (in != null) in.close();
            if (connection != null) connection.disconnect();
        }
    }
}
