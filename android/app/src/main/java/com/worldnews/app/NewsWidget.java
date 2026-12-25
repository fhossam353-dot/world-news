package com.worldnews.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** آخر الأخبار على الشاشة الرئيسية. البيانات بتيجي جاهزة من widget.js. */
public class NewsWidget extends AppWidgetProvider {
    private static final int[] ROWS = {R.id.row1, R.id.row2, R.id.row3, R.id.row4, R.id.row5};
    private static final int[] DOTS = {R.id.dot1, R.id.dot2, R.id.dot3, R.id.dot4, R.id.dot5};
    private static final int[] TITLES = {R.id.title1, R.id.title2, R.id.title3, R.id.title4, R.id.title5};
    private static final int[] FROMS = {R.id.from1, R.id.from2, R.id.from3, R.id.from4, R.id.from5};

    static ComponentName name(Context context) {
        return new ComponentName(context, NewsWidget.class);
    }

    static boolean placed(Context context) {
        AppWidgetManager widgets = AppWidgetManager.getInstance(context);
        return widgets != null && widgets.getAppWidgetIds(name(context)).length > 0;
    }

    static void save(Context context, String json) {
        prefs(context).edit().putString("news", json).apply();
        AppWidgetManager widgets = AppWidgetManager.getInstance(context);
        if (widgets == null) return;
        for (int id : widgets.getAppWidgetIds(name(context))) draw(context, widgets, id);
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("widget", Context.MODE_PRIVATE);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager widgets, int[] ids) {
        for (int id : ids) draw(context, widgets, id);
        NewsJob.refresh(context);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager widgets, int id, Bundle options) {
        draw(context, widgets, id);
    }

    @Override
    public void onDisabled(Context context) {
        NewsJob.refresh(context);
    }

    private static void draw(Context context, AppWidgetManager widgets, int id) {
        RemoteViews view = new RemoteViews(context.getPackageName(), R.layout.widget);
        view.setOnClickPendingIntent(R.id.widget, open(context, 0, ""));
        try {
            JSONObject data = new JSONObject(prefs(context).getString("news", "{}"));
            JSONArray items = data.optJSONArray("items");
            int count = items == null ? 0 : Math.min(items.length(), rowsFor(widgets.getAppWidgetOptions(id)));
            view.setViewVisibility(R.id.empty, count == 0 ? View.VISIBLE : View.GONE);
            view.setTextViewText(R.id.time, count == 0 ? ""
                    : "آخر تحديث " + new SimpleDateFormat("HH:mm", Locale.US).format(new Date(data.getLong("at"))));
            for (int i = 0; i < ROWS.length; i++) {
                view.setViewVisibility(ROWS[i], i < count ? View.VISIBLE : View.GONE);
                if (i >= count) continue;
                JSONObject item = items.getJSONObject(i);
                view.setTextViewText(TITLES[i], item.getString("title"));
                view.setTextViewText(FROMS[i], item.getString("from"));
                view.setInt(DOTS[i], "setColorFilter", Color.parseColor(item.getString("color")));
                view.setOnClickPendingIntent(ROWS[i], open(context, i + 1, item.getString("hash")));
            }
        } catch (JSONException e) {
            view.setViewVisibility(R.id.empty, View.VISIBLE);
        }
        widgets.updateAppWidget(id, view);
    }

    /** كل خبر محتاج حوالي 52dp، وراس الويدجت 40dp. */
    private static int rowsFor(Bundle options) {
        int height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
        return height == 0 ? 3 : Math.max(1, Math.min(ROWS.length, (height - 40) / 52));
    }

    private static PendingIntent open(Context context, int request, String hash) {
        Intent intent = new Intent(context, MainActivity.class)
                .setAction("widget" + request)
                .putExtra(MainActivity.HASH, hash);
        return PendingIntent.getActivity(
                context, request, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static boolean canPin(Context context) {
        AppWidgetManager widgets = AppWidgetManager.getInstance(context);
        return Build.VERSION.SDK_INT >= 26 && widgets != null && widgets.isRequestPinAppWidgetSupported();
    }

    static void pin(Context context) {
        if (canPin(context) && Build.VERSION.SDK_INT >= 26) {
            AppWidgetManager.getInstance(context).requestPinAppWidget(name(context), null, null);
        }
    }
}
