package com.worldnews.app;

import android.content.Context;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.Locale;

/** بيقرا قايمة أخبار بصوت الموبايل العربي. */
class Speaker {
    interface Listener {
        void on(String state, String id);
    }

    private static final Locale ARABIC = new Locale("ar");

    private final Context context;
    private final Listener listener;
    private TextToSpeech voice;
    private boolean ready;
    private String waiting;

    Speaker(Context context, Listener listener) {
        this.context = context;
        this.listener = listener;
    }

    void speak(String lines) {
        waiting = lines;
        if (ready) {
            start();
        } else if (voice == null) {
            voice = new TextToSpeech(context, this::connected);
        }
    }

    private void connected(int status) {
        if (status != TextToSpeech.SUCCESS) {
            close();
            listener.on("failed", "");
            return;
        }
        if (voice == null) return;
        ready = true;
        voice.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override
            public void onStart(String id) {
                listener.on("start", id);
            }

            @Override
            public void onDone(String id) {
                listener.on("done", id);
            }

            @Override
            public void onError(String id) {
                listener.on("failed", id);
            }
        });
        start();
    }

    private void start() {
        if (waiting == null) return;
        voice.stop();
        if (voice.setLanguage(ARABIC) < TextToSpeech.LANG_AVAILABLE) {
            listener.on("novoice", "");
            return;
        }
        try {
            JSONArray lines = new JSONArray(waiting);
            for (int i = 0; i < lines.length(); i++) {
                JSONObject line = lines.getJSONObject(i);
                voice.speak(line.getString("text"), TextToSpeech.QUEUE_ADD, null, line.getString("id"));
            }
        } catch (JSONException e) {
            listener.on("failed", "");
        }
        waiting = null;
    }

    void stop() {
        waiting = null;
        if (voice != null) voice.stop();
    }

    void close() {
        if (voice != null) voice.shutdown();
        voice = null;
        ready = false;
    }
}
