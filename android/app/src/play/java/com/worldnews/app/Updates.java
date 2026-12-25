package com.worldnews.app;

import android.app.Activity;
import android.util.Log;

import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.appupdate.AppUpdateOptions;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.UpdateAvailability;

/** نسخة جوجل بلاي: شاشة التحديث الإجباري بتاعة المتجر نفسه. */
final class Updates {
    private static final int REQUEST = 1;

    private Updates() {}

    static void check(Activity activity) {
        AppUpdateManager manager = AppUpdateManagerFactory.create(activity);
        manager.getAppUpdateInfo().addOnSuccessListener(info -> {
            int state = info.updateAvailability();
            boolean started = state == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS;
            boolean waiting = state == UpdateAvailability.UPDATE_AVAILABLE
                    && info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE);
            if (!started && !waiting) return;
            try {
                manager.startUpdateFlowForResult(
                        info, activity, AppUpdateOptions.defaultOptions(AppUpdateType.IMMEDIATE), REQUEST);
            } catch (Exception e) {
                Log.w("Updates", "update flow", e);
            }
        });
    }
}
