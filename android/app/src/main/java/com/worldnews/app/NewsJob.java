package com.worldnews.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

/** كل نص ساعة بيشغل background.html من غير شاشة، وهي اللي بتقرر لو في خبر يستاهل إشعار. */
public class NewsJob extends JobService {
    private static final int ID = 1;
    private static final long EVERY = 30 * 60 * 1000L;
    private static final long LIMIT = 90 * 1000L;
    private static final String CHANNEL = "news";

    private final Handler main = new Handler(Looper.getMainLooper());
    private WebView web;
    private JobParameters params;

    /** المستخدم فتح أو قفل الإشعارات أو الموجز. */
    static void schedule(Context context, boolean alerts) {
        context.getSharedPreferences("job", MODE_PRIVATE).edit().putBoolean("alerts", alerts).apply();
        refresh(context);
    }

    /** الفحص بيشتغل بس لو في إشعارات أو ويدجت محتاجينه. */
    static void refresh(Context context) {
        JobScheduler jobs = context.getSystemService(JobScheduler.class);
        boolean alerts = context.getSharedPreferences("job", MODE_PRIVATE).getBoolean("alerts", false);
        if (!alerts && !NewsWidget.placed(context)) {
            jobs.cancel(ID);
        } else if (jobs.getPendingJob(ID) == null) {
            jobs.schedule(new JobInfo.Builder(ID, new ComponentName(context, NewsJob.class))
                    .setPeriodic(EVERY)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setPersisted(true)
                    .build());
        }
    }

    @Override
    public boolean onStartJob(JobParameters started) {
        // المستخدم فاتح التطبيق وشايف الأخبار بنفسه
        if (MainActivity.visible) return false;
        params = started;
        web = new WebView(this);
        new AppFiles(this) {
            @Override
            void crashed() {
                main.post(NewsJob.this::finish);
            }
        }.attach(web);
        web.addJavascriptInterface(new Bridge(), "AndroidJob");
        web.loadUrl(AppFiles.ROOT + "background.html");
        main.postDelayed(this::finish, LIMIT);
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters stopped) {
        close();
        return false;
    }

    private void finish() {
        if (web == null) return;
        close();
        jobFinished(params, false);
    }

    private void close() {
        main.removeCallbacksAndMessages(null);
        if (web != null) web.destroy();
        web = null;
    }

    private class Bridge {
        @JavascriptInterface
        public int versionCode() {
            return BuildConfig.VERSION_CODE;
        }

        @JavascriptInterface
        public boolean isMetered() {
            return AppFiles.metered(NewsJob.this);
        }

        @JavascriptInterface
        public void notify(String tag, String title, String text, String hash, String action, String actionHash) {
            NewsJob.this.show(tag, title, text, hash, action, actionHash);
        }

        @JavascriptInterface
        public boolean hasWidget() {
            return NewsWidget.placed(NewsJob.this);
        }

        @JavascriptInterface
        public void setWidget(String json) {
            NewsWidget.save(NewsJob.this, json);
        }

        @JavascriptInterface
        public void done() {
            main.post(NewsJob.this::finish);
        }
    }

    private PendingIntent open(String tag, String hash) {
        Intent intent = new Intent(this, MainActivity.class).putExtra(MainActivity.HASH, hash);
        return PendingIntent.getActivity(
                this, tag.hashCode(), intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private void show(String tag, String title, String text, String hash, String action, String actionHash) {
        NotificationManager notices = getSystemService(NotificationManager.class);
        Notification.Builder builder;
        if (Build.VERSION.SDK_INT >= 26) {
            notices.createNotificationChannel(
                    new NotificationChannel(CHANNEL, "أخبار مهمة", NotificationManager.IMPORTANCE_DEFAULT));
            builder = new Notification.Builder(this, CHANNEL);
        } else {
            builder = new Notification.Builder(this);
        }
        if (!action.isEmpty()) {
            builder.addAction(new Notification.Action.Builder(
                    Icon.createWithResource(this, R.drawable.ic_notice), action, open(tag + "-action", actionHash)).build());
        }
        notices.notify(tag, ID, builder
                .setSmallIcon(R.drawable.ic_notice)
                .setColor(0xFF0B57BD)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().setBigContentTitle(title).bigText(text))
                .setContentIntent(open(tag, hash))
                .setAutoCancel(true)
                .build());
    }
}
