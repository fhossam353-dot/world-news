package com.worldnews.app;

import android.os.Process;
import android.util.Log;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.function.Consumer;

/**
 * بينزل خلاصات الأخبار بره محرك الصفحات، كام واحدة في المرة. لو المحرك هو اللي استنى المواقع،
 * الموقع البطيء بيعطّل الصور والملفات اللي جوه التطبيق نفسه، والشاشة بتعلق.
 */
class FeedFetcher {
    private static final int AT_ONCE = 8;
    private static final int MOST_BYTES = 6 * 1024 * 1024;
    private static final long MOST_TIME = 25_000;

    private final Map<String, byte[]> ready = new ConcurrentHashMap<>();
    private final ExecutorService pool = Executors.newFixedThreadPool(AT_ONCE, work -> new Thread(() -> {
        Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND);
        work.run();
    }, "feed"));

    /** done بتتنادى من أي thread. لو true، الخلاصة مستنية في take. */
    void get(String id, String url, Consumer<Boolean> done) {
        try {
            pool.execute(() -> {
                boolean ok = false;
                try {
                    ready.put(id, download(url));
                    ok = true;
                } catch (IOException | RuntimeException e) {
                    Log.w("FeedFetcher", id, e);
                }
                done.accept(ok);
            });
        } catch (RejectedExecutionException e) {
            done.accept(false);
        }
    }

    byte[] take(String id) {
        return ready.remove(id);
    }

    void close() {
        pool.shutdownNow();
        ready.clear();
    }

    private static byte[] download(String url) throws IOException {
        long end = System.nanoTime() + MOST_TIME * 1_000_000;
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setConnectTimeout(8000);
        connection.setReadTimeout(10000);
        connection.setRequestProperty("User-Agent", AppFiles.FEED_AGENT);
        try {
            if (connection.getResponseCode() != 200) throw new IOException("HTTP " + connection.getResponseCode());
            ByteArrayOutputStream out = new ByteArrayOutputStream(65536);
            try (InputStream in = connection.getInputStream()) {
                byte[] buffer = new byte[16384];
                for (int n; (n = in.read(buffer)) > 0; ) {
                    out.write(buffer, 0, n);
                    if (out.size() > MOST_BYTES) throw new IOException("too big");
                    if (System.nanoTime() > end) throw new IOException("too slow");
                }
            }
            return out.toByteArray();
        } finally {
            connection.disconnect();
        }
    }
}
