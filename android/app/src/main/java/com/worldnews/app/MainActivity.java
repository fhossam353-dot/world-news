package com.worldnews.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.text.Html;
import android.util.Xml;
import android.view.View;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.TextView;

import org.xmlpull.v1.XmlPullParser;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Locale;

public class MainActivity extends Activity {
    // مصادر الأخبار (نفس اللي في lib/feeds.js)
    private static final String[][] FEEDS = {
        {"BBC عربي", "https://feeds.bbci.co.uk/arabic/rss.xml"},
        {"فرانس 24", "https://www.france24.com/ar/rss"},
    };
    private static final String[] TABS = {"الكل", "حروب", "اقتصاد", "مصر"};
    private static final String[][] WORDS = {
        {},
        {"حرب", "قصف", "غارة", "غارات", "هجوم", "جيش", "قتلى", "هدنة", "وقف إطلاق النار", "صاروخ", "مسيّرة", "مسيرة"},
        {"اقتصاد", "أسعار", "الذهب", "النفط", "الدولار", "البنك", "تضخم", "أسواق", "البورصة", "استثمار", "الفائدة"},
        {"مصر", "المصري", "القاهرة"},
    };

    private static class News {
        String title = "", summary = "", url = "", source = "";
        long date;

        @Override
        public String toString() {
            String when = date == 0 ? "" : " · " + new SimpleDateFormat("d/M HH:mm", Locale.US).format(new Date(date));
            return title + "\n" + source + when;
        }
    }

    private final List<News> all = new ArrayList<>();
    private final List<News> shown = new ArrayList<>();
    private ArrayAdapter<News> adapter;
    private TextView status;
    private Button refresh;
    private int tab = 0;
    private String problem = "";

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        root.setFitsSystemWindows(true);

        LinearLayout tabs = new LinearLayout(this);
        for (int i = 0; i < TABS.length; i++) {
            final int index = i;
            Button b = new Button(this);
            b.setText(TABS[i]);
            b.setOnClickListener(v -> { tab = index; show(); });
            tabs.addView(b, new LinearLayout.LayoutParams(0, -2, 1));
        }
        refresh = new Button(this);
        refresh.setText("تحديث");
        refresh.setOnClickListener(v -> load());
        status = new TextView(this);
        status.setPadding(24, 8, 24, 8);

        ListView list = new ListView(this);
        adapter = new ArrayAdapter<>(this, android.R.layout.simple_list_item_1, shown);
        list.setAdapter(adapter);
        list.setOnItemClickListener((parent, view, position, id) -> open(shown.get(position).url));

        root.addView(tabs);
        root.addView(refresh);
        root.addView(status);
        root.addView(list, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(root);
        load();
    }

    private void load() {
        refresh.setEnabled(false);
        status.setText("جاري التحميل...");
        new Thread(() -> {
            List<News> items = new ArrayList<>();
            List<String> failed = new ArrayList<>();
            for (String[] feed : FEEDS) {
                try {
                    items.addAll(fetch(feed[0], feed[1]));
                } catch (Exception e) {
                    failed.add(feed[0]);
                }
            }
            Collections.sort(items, (a, b) -> Long.compare(b.date, a.date));
            runOnUiThread(() -> {
                all.clear();
                all.addAll(items);
                problem = failed.isEmpty() ? "" : "تعذر تحميل: " + String.join("، ", failed);
                refresh.setEnabled(true);
                show();
            });
        }).start();
    }

    private void show() {
        shown.clear();
        for (News n : all) {
            boolean match = WORDS[tab].length == 0;
            for (String word : WORDS[tab]) {
                if ((n.title + " " + n.summary).contains(word)) match = true;
            }
            if (match) shown.add(n);
        }
        adapter.notifyDataSetChanged();
        if (!refresh.isEnabled()) return;
        status.setText(!problem.isEmpty() ? problem : shown.isEmpty() ? "مفيش أخبار." : "");
    }

    private static List<News> fetch(String source, String address) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setConnectTimeout(8000);
        connection.setReadTimeout(8000);
        try (InputStream in = connection.getInputStream()) {
            XmlPullParser xml = Xml.newPullParser();
            xml.setInput(in, null);
            List<News> items = new ArrayList<>();
            News item = null;
            for (int event = xml.next(); event != XmlPullParser.END_DOCUMENT; event = xml.next()) {
                String name = xml.getName();
                if (event == XmlPullParser.START_TAG) {
                    if ("item".equals(name)) {
                        item = new News();
                        item.source = source;
                    } else if (item != null && "title".equals(name)) {
                        item.title = clean(xml.nextText());
                    } else if (item != null && "description".equals(name)) {
                        item.summary = clean(xml.nextText());
                    } else if (item != null && "link".equals(name)) {
                        item.url = xml.nextText().trim();
                    } else if (item != null && "pubDate".equals(name)) {
                        item.date = parseDate(xml.nextText().trim());
                    }
                } else if (event == XmlPullParser.END_TAG && "item".equals(name) && item != null) {
                    if (!item.title.isEmpty() && item.url.startsWith("http")) items.add(item);
                    item = null;
                }
            }
            return items;
        } finally {
            connection.disconnect();
        }
    }

    private static String clean(String html) {
        return Html.fromHtml(html, Html.FROM_HTML_MODE_LEGACY).toString().trim();
    }

    private static long parseDate(String text) {
        try {
            return new SimpleDateFormat("EEE, dd MMM yyyy HH:mm:ss zzz", Locale.US).parse(text).getTime();
        } catch (Exception e) {
            return 0;
        }
    }

    private void open(String url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (ActivityNotFoundException e) {
            status.setText("مفيش متصفح يفتح الرابط.");
        }
    }
}
