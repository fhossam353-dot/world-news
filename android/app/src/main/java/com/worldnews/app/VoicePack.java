package com.worldnews.app;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/** ملف صوت المذيع: بينزل مرة واحدة من مستودع المشروع (voice/)، وبيتأكد إنه هو هو قبل ما يستخدمه. */
class VoicePack {
    interface Listener {
        /** state: downloading أو ready أو failed. */
        void on(String state, int percent);
    }

    // التنزيل بيكمل حتى لو الشاشة اتقفلت واتفتحت تاني، والشاشة الجديدة هي اللي بتسمع أخباره
    private static boolean busy;
    private static Listener listener;

    private final Context context;
    private final Handler main = new Handler(Looper.getMainLooper());

    VoicePack(Context context, Listener listener) {
        this.context = context.getApplicationContext();
        VoicePack.listener = listener;
    }

    File folder() {
        return new File(context.getNoBackupFilesDir(), BuildConfig.VOICE_NAME);
    }

    boolean isReady() {
        return folder().isDirectory();
    }

    boolean isDownloading() {
        return busy;
    }

    void download() {
        if (isReady()) {
            listener.on("ready", 100);
            return;
        }
        if (busy) return;
        busy = true;
        listener.on("downloading", 0);
        new Thread(() -> {
            boolean ok = false;
            File zip = new File(context.getCacheDir(), BuildConfig.VOICE_NAME + ".zip");
            try {
                fetch(zip);
                unpack(zip);
                ok = true;
            } catch (IOException e) {
                Log.w("VoicePack", "download", e);
            } finally {
                zip.delete();
            }
            boolean done = ok;
            main.post(() -> {
                busy = false;
                listener.on(done ? "ready" : "failed", done ? 100 : 0);
            });
        }, "voice-pack").start();
    }

    private void fetch(File file) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(BuildConfig.VOICE_URL).openConnection();
        connection.setConnectTimeout(20000);
        connection.setReadTimeout(30000);
        try {
            if (connection.getResponseCode() != 200) throw new IOException("HTTP " + connection.getResponseCode());
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            long total = 0;
            int told = 0;
            try (InputStream in = connection.getInputStream(); OutputStream out = new FileOutputStream(file)) {
                byte[] buffer = new byte[65536];
                for (int n; (n = in.read(buffer)) > 0; ) {
                    out.write(buffer, 0, n);
                    digest.update(buffer, 0, n);
                    total += n;
                    int percent = (int) Math.min(99, total * 100 / BuildConfig.VOICE_BYTES);
                    if (percent == told) continue;
                    told = percent;
                    main.post(() -> listener.on("downloading", percent));
                }
            }
            StringBuilder got = new StringBuilder();
            for (byte b : digest.digest()) got.append(String.format("%02x", b));
            if (!got.toString().equals(BuildConfig.VOICE_SHA256)) throw new IOException("the file is not the expected one");
        } catch (NoSuchAlgorithmException e) {
            throw new IOException(e);
        } finally {
            connection.disconnect();
        }
    }

    private void unpack(File zip) throws IOException {
        File ready = folder();
        File temp = new File(ready.getPath() + ".new");
        delete(temp);
        if (!temp.mkdirs()) throw new IOException("mkdirs");
        try (ZipInputStream in = new ZipInputStream(new FileInputStream(zip))) {
            byte[] buffer = new byte[65536];
            for (ZipEntry entry; (entry = in.getNextEntry()) != null; ) {
                if (!entry.getName().matches("[\\w-]+\\.\\w+")) throw new IOException("name");
                try (OutputStream out = new FileOutputStream(new File(temp, entry.getName()))) {
                    for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
                }
            }
        }
        if (!temp.renameTo(ready)) throw new IOException("rename");
        // نسخ أقدم من ملف الصوت
        File[] others = context.getNoBackupFilesDir().listFiles((dir, name) -> name.startsWith("voice-") && !name.equals(BuildConfig.VOICE_NAME));
        if (others != null) for (File old : others) delete(old);
    }

    private static void delete(File file) {
        File[] inside = file.listFiles();
        if (inside != null) for (File one : inside) delete(one);
        file.delete();
    }
}
