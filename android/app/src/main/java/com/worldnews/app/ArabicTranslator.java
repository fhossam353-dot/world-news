package com.worldnews.app;

import android.util.Log;

import com.google.mlkit.common.model.DownloadConditions;
import com.google.mlkit.nl.translate.TranslateLanguage;
import com.google.mlkit.nl.translate.Translation;
import com.google.mlkit.nl.translate.Translator;
import com.google.mlkit.nl.translate.TranslatorOptions;

import org.json.JSONArray;
import org.json.JSONException;

import java.util.function.Consumer;

/** ترجمة من إنجليزي لعربي على الموبايل نفسه. كل النتايج بترجع على الـ main thread. */
class ArabicTranslator {
    private final Translator translator = Translation.getClient(new TranslatorOptions.Builder()
            .setSourceLanguage(TranslateLanguage.ENGLISH)
            .setTargetLanguage(TranslateLanguage.ARABIC)
            .build());
    private boolean ready;

    boolean isReady() {
        return ready;
    }

    void download(boolean mobileData, Consumer<Boolean> done) {
        DownloadConditions.Builder conditions = new DownloadConditions.Builder();
        if (!mobileData) conditions.requireWifi();
        translator.downloadModelIfNeeded(conditions.build())
                .addOnSuccessListener(nothing -> {
                    ready = true;
                    done.accept(true);
                })
                .addOnFailureListener(e -> {
                    Log.w("ArabicTranslator", "model", e);
                    done.accept(false);
                });
    }

    /** لو الترجمة فشلت بيرجع نص فاضي. */
    void translate(String text, Consumer<String> done) {
        translator.translate(text)
                .addOnSuccessListener(done::accept)
                .addOnFailureListener(e -> done.accept(""));
    }

    void translateAll(JSONArray texts, Consumer<JSONArray> done) {
        JSONArray out = new JSONArray();
        int[] left = {texts.length()};
        for (int i = 0; i < texts.length(); i++) {
            int index = i;
            translate(texts.optString(i), arabic -> {
                try {
                    out.put(index, arabic);
                } catch (JSONException e) {
                    throw new IllegalStateException(e);
                }
                if (--left[0] == 0) done.accept(out);
            });
        }
    }

    void close() {
        translator.close();
    }
}
