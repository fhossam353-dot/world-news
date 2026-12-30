package com.worldnews.app;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Uri;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import java.util.function.Consumer;

/** بيقدم ملفات public/ لأي WebView في التطبيق، وبيجيب خلاصات الأخبار والمقالات من مواقعها مباشرة. */
class AppFiles extends WebViewClient {
    // نطاق محجوز من جوجل للملفات اللي جوه التطبيق، مبيطلعش على النت
    static final String HOST = "appassets.androidplatform.net";
    static final String ROOT = "https://" + HOST + "/";
    static final String FEED_AGENT = "WorldNews/1.0 (RSS reader)";

    private final Context context;
    private final Map<String, String> feeds = new HashMap<>();
    private final Map<String, String> rates = new HashMap<>();
    private final FeedFetcher fetcher = new FeedFetcher();

    AppFiles(Context context) {
        this.context = context;
        try {
            JSONArray list = new JSONArray(read("feeds.json"));
            for (int i = 0; i < list.length(); i++) {
                JSONObject feed = list.getJSONObject(i);
                feeds.put(feed.getString("id"), feed.getString("url"));
            }
            JSONObject links = new JSONObject(read("rates.json"));
            for (Iterator<String> ids = links.keys(); ids.hasNext(); ) {
                String id = ids.next();
                rates.put(id, links.getString(id));
            }
        } catch (IOException | JSONException e) {
            throw new IllegalStateException("links", e);
        }
    }

    private String read(String file) throws IOException {
        try (InputStream in = context.getAssets().open(file)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    @android.annotation.SuppressLint("SetJavaScriptEnabled")
    void attach(WebView web) {
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        web.setWebViewClient(this);
    }

    /** بينزل خلاصة مصدر، وبعد done(true) الصفحة تطلبها من api/feed فتلاقيها جاهزة. */
    void getFeed(String id, Consumer<Boolean> done) {
        String url = feeds.get(id);
        if (url == null) done.accept(false);
        else fetcher.get(id, url, done);
    }

    void close() {
        fetcher.close();
    }

    /** الروابط الخارجية: الشاشة بتفتحها في المتصفح، والفحص اللي في الخلفية بيتجاهلها. */
    void openOutside(Uri uri) {}

    /** أندرويد قفل محرك الصفحات عشان الذاكرة. */
    void crashed() {}

    @Override
    public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
        crashed();
        return true;
    }

    @Override
    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        if (HOST.equals(request.getUrl().getHost())) return false;
        openOutside(request.getUrl());
        return true;
    }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        Uri uri = request.getUrl();
        if (!HOST.equals(uri.getHost())) return null;
        String path = uri.getPath() == null ? "" : uri.getPath().substring(1);
        if (path.equals("api/feed")) {
            String id = String.valueOf(uri.getQueryParameter("id"));
            byte[] body = fetcher.take(id);
            if (body != null) return new WebResourceResponse("text/plain", null, new ByteArrayInputStream(body));
            String url = feeds.get(id);
            return url == null ? missing() : new WebResourceResponse("text/plain", null, new WebStream(url));
        }
        if (path.equals("api/article")) return article(uri.getQueryParameter("url"));
        if (path.equals("api/rates")) {
            String url = rates.get(String.valueOf(uri.getQueryParameter("id")));
            return url == null ? missing() : new WebResourceResponse("application/json", "utf-8", new WebStream(url));
        }
        if (path.equals("api/update")) {
            String url = BuildConfig.UPDATE_URL;
            return url.isEmpty() ? missing() : new WebResourceResponse("application/json", "utf-8", new WebStream(url));
        }
        try {
            return new WebResourceResponse(typeOf(path), "utf-8", context.getAssets().open(path));
        } catch (IOException e) {
            return missing();
        }
    }

    /** صفحة المقال من موقعها، كنص عادي. reader.js بياخد منها الكلام والصور بس، ومفيش كود منها بيشتغل. */
    private WebResourceResponse article(String url) {
        if (url != null && url.startsWith("http://")) url = "https://" + url.substring(7);
        if (url == null || !url.startsWith("https://") || HOST.equals(Uri.parse(url).getHost())) return missing();
        String agent = WebSettings.getDefaultUserAgent(context) + " WorldNews/" + BuildConfig.VERSION_NAME;
        return new WebResourceResponse("text/plain", null, new WebStream(url, agent));
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
    }

    /** باقة موبايل أو أي نت محسوب بالميجا. */
    static boolean metered(Context context) {
        return context.getSystemService(ConnectivityManager.class).isActiveNetworkMetered();
    }

    private static String typeOf(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".js")) return "text/javascript";
        if (path.endsWith(".json")) return "application/json";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".ttf")) return "font/ttf";
        if (path.endsWith(".jpg")) return "image/jpeg";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".webp")) return "image/webp";
        return "application/octet-stream";
    }

    /** بيفتح الاتصال مع أول قراءة، عشان كل المصادر تتحمل مع بعض مش ورا بعض. */
    private static class WebStream extends InputStream {
        private final String url;
        private final String agent;
        private HttpURLConnection connection;
        private InputStream in;

        WebStream(String url) {
            this(url, FEED_AGENT);
        }

        WebStream(String url, String agent) {
            this.url = url;
            this.agent = agent;
        }

        private InputStream source() throws IOException {
            if (in == null) {
                connection = (HttpURLConnection) new URL(url).openConnection();
                connection.setConnectTimeout(10000);
                connection.setReadTimeout(10000);
                connection.setRequestProperty("User-Agent", agent);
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
