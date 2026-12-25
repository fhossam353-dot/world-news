package com.worldnews.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.Bitmap;
import android.net.ConnectivityManager;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONException;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/**
 * المقال من موقعه الأصلي جوه التطبيق، ولو إنجليزي بيتترجم في مكانه.
 * الصفحة دي من بره، فمفيش أي JavascriptInterface هنا.
 */
@SuppressLint("ViewConstructor")
class ArticleView extends LinearLayout {
    private static final long AGAIN = 1500;

    private final Activity activity;
    private final ArabicTranslator translator;
    private final Runnable onClose;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final String script;
    private final WebView web;
    private final TextView status;
    private final TextView toggle;
    private final ProgressBar progress;
    private boolean arabic;
    private boolean asking;

    ArticleView(Activity activity, ArabicTranslator translator, String url, boolean english, boolean arabic,
            int textSize, Runnable onClose) {
        super(activity);
        this.activity = activity;
        this.translator = translator;
        this.onClose = onClose;
        this.arabic = arabic;
        script = readScript();
        setOrientation(VERTICAL);
        setBackgroundColor(0xFFFFFFFF);
        setClickable(true);

        LinearLayout bar = new LinearLayout(activity);
        bar.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(0xFF0C1A2B);
        bar.addView(button(R.drawable.ic_back, "رجوع", v -> onClose.run()));
        LinearLayout names = new LinearLayout(activity);
        names.setOrientation(VERTICAL);
        TextView site = label(15, 0xFFFFFFFF);
        site.setText(Uri.parse(url).getHost());
        status = label(12, 0xFFA9BBCF);
        names.addView(site);
        names.addView(status);
        bar.addView(names, new LayoutParams(0, LayoutParams.WRAP_CONTENT, 1));
        toggle = label(15, 0xFFFFC043);
        toggle.setPadding(dp(12), 0, dp(12), 0);
        toggle.setGravity(Gravity.CENTER);
        toggle.setOnClickListener(v -> setArabic(!this.arabic));
        if (!english) toggle.setVisibility(GONE);
        bar.addView(toggle, new LayoutParams(LayoutParams.WRAP_CONTENT, dp(56)));
        bar.addView(button(R.drawable.ic_browser, "افتح في المتصفح", v -> openInBrowser()));
        addView(bar, new LayoutParams(LayoutParams.MATCH_PARENT, dp(56)));

        progress = new ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal);
        addView(progress, new LayoutParams(LayoutParams.MATCH_PARENT, dp(4)));

        web = new WebView(activity);
        setUpWeb();
        web.getSettings().setTextZoom(textSize);
        addView(web, new LayoutParams(LayoutParams.MATCH_PARENT, 0, 1));
        web.loadUrl(secure(url));
        showState();
        pass();
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void setUpWeb() {
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int value) {
                progress.setProgress(value);
                progress.setVisibility(value < 100 ? VISIBLE : INVISIBLE);
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("https".equals(uri.getScheme())) return false;
                if ("http".equals(uri.getScheme())) view.loadUrl(secure(uri.toString()));
                return true;
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap icon) {
                showState();
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                activity.recreate();
                return true;
            }
        });
    }

    /** لفة ترجمة: ياخد اللي قريب من الشاشة، يترجمه، ويحطه. وبتتكرر عشان الكلام اللي بيظهر مع النزول. */
    private void pass() {
        main.removeCallbacksAndMessages(null);
        if (!arabic) return;
        if (!translator.isReady()) {
            prepare();
            return;
        }
        web.evaluateJavascript(script + "\ndocument.body?window.__newsPage.take():[]", result -> {
            JSONArray texts = parse(result);
            if (texts.length() == 0) {
                main.postDelayed(this::pass, AGAIN);
                return;
            }
            translator.translateAll(texts, done -> {
                if (!isAttachedToWindow() || !arabic) return;
                web.evaluateJavascript("window.__newsPage&&window.__newsPage.put(" + done + ")", nothing -> main.post(this::pass));
            });
        });
    }

    private void prepare() {
        if (asking) return;
        ConnectivityManager network = activity.getSystemService(ConnectivityManager.class);
        if (!network.isActiveNetworkMetered()) {
            download();
            return;
        }
        asking = true;
        new AlertDialog.Builder(activity)
                .setTitle("ملف الترجمة")
                .setMessage("الترجمة محتاجة ملف حجمه حوالي 30 ميجا، وبينزل مرة واحدة بس. تنزّله على باقة الموبايل؟")
                .setPositiveButton("نزّله", (dialog, which) -> download())
                .setNegativeButton("مش دلوقتي", (dialog, which) -> setArabic(false))
                .setOnCancelListener(dialog -> setArabic(false))
                .setOnDismissListener(dialog -> asking = false)
                .show();
    }

    private void download() {
        status.setText("بننزّل ملف الترجمة، حوالي 30 ميجا مرة واحدة...");
        translator.download(true, ok -> {
            if (!isAttachedToWindow() || !arabic) return;
            if (ok) {
                showState();
                pass();
            } else {
                setArabic(false);
                status.setText("ملف الترجمة منزلش. اتأكد من النت ودوس \"بالعربي\".");
            }
        });
    }

    private void setArabic(boolean on) {
        arabic = on;
        showState();
        web.evaluateJavascript("window.__newsPage&&window.__newsPage." + (on ? "arabic()" : "original()"), null);
        pass();
    }

    private void showState() {
        toggle.setText(arabic ? "الأصل" : "بالعربي");
        status.setText(arabic ? "الترجمة من Google Translate" : "الموقع الأصلي");
    }

    private void openInBrowser() {
        String url = web.getUrl();
        if (url != null) ((MainActivity) activity).open(Uri.parse(url));
    }

    /** زرار الرجوع: صفحة ورا جوه المقال، أو يقفل. */
    void back() {
        if (web.canGoBack()) web.goBack();
        else onClose.run();
    }

    void close() {
        main.removeCallbacksAndMessages(null);
        web.destroy();
    }

    private static String secure(String url) {
        return url.startsWith("http://") ? "https://" + url.substring(7) : url;
    }

    private static JSONArray parse(String json) {
        try {
            return new JSONArray(json);
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    private String readScript() {
        try (InputStream in = getContext().getAssets().open("article.js")) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new IllegalStateException("article.js", e);
        }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private TextView label(int size, int color) {
        TextView view = new TextView(activity);
        view.setTextSize(size);
        view.setTextColor(color);
        view.setSingleLine(true);
        view.setEllipsize(TextUtils.TruncateAt.END);
        return view;
    }

    private ImageButton button(int icon, String label, OnClickListener onClick) {
        ImageButton view = new ImageButton(activity);
        view.setImageResource(icon);
        view.setBackgroundColor(0);
        view.setContentDescription(label);
        view.setOnClickListener(onClick);
        view.setLayoutParams(new LayoutParams(dp(56), dp(56)));
        return view;
    }
}
