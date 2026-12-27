package com.worldnews.app;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** بيقرا قايمة أخبار بصوت المذيع أو المذيعة لو ملفهم نازل، وإلا بصوت الموبايل العربي. كله على الـ main thread. */
class Speaker {
    interface Listener {
        void on(String state, String id);
    }

    /** أرقام الأصوات في النموذج. */
    private static final int MAN = 3;
    private static final int WOMAN = 2;
    private static final Locale ARABIC = new Locale("ar");

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Context context;
    private final VoicePack pack;
    private final Listener listener;
    private volatile NewsReader reader;
    private TextToSpeech phone;
    private boolean ready;
    /** اللي بيتقري دلوقتي، وnull لما القراءة تخلص أو تقف. */
    private volatile List<NewsReader.Line> lines;
    private volatile String now;
    private float speed = 1;

    Speaker(Context context, VoicePack pack, Listener listener) {
        this.context = context;
        this.pack = pack;
        this.listener = listener;
    }

    /** who: man أو woman أو phone. */
    void speak(String json, String who, float speed) {
        stop();
        this.speed = speed;
        List<NewsReader.Line> lines = new ArrayList<>();
        try {
            JSONArray list = new JSONArray(json);
            for (int i = 0; i < list.length(); i++) {
                JSONObject line = list.getJSONObject(i);
                lines.add(new NewsReader.Line(line.getString("id"), line.getString("text")));
            }
        } catch (JSONException e) {
            listener.on("failed", "");
            return;
        }
        if (lines.isEmpty()) return;
        this.lines = lines;
        if (who.equals("phone") || !pack.isReady()) {
            speakByPhone(lines);
            return;
        }
        reader = new NewsReader(context, pack.folder(), lines, who.equals("woman") ? WOMAN : MAN, speed, (source, state, id) -> {
            // قراءة قديمة اتوقفت، أو الموبايل ضعيف على النموذج: صوت الموبايل يكمل
            if (source != reader) return;
            if (!state.equals("start")) reader = null;
            else now = id;
            if (state.equals("failed")) {
                main.post(() -> {
                    if (this.lines == lines) speakByPhone(from(lines, now));
                });
                return;
            }
            if (state.equals("done")) this.lines = null;
            listener.on(state, id);
        });
        reader.start();
    }

    /** السطور من عند id للآخر. */
    private static List<NewsReader.Line> from(List<NewsReader.Line> lines, String id) {
        for (int i = 0; i < lines.size(); i++) if (lines.get(i).id.equals(id)) return lines.subList(i, lines.size());
        return lines;
    }

    void setSpeed(float speed) {
        this.speed = speed;
        NewsReader reading = reader;
        if (reading != null) reading.setSpeed(speed);
        // صوت الموبايل مبيغيرش السرعة في النص، فبيعيد السطر اللي هو فيه
        else if (lines != null) speakByPhone(from(lines, now));
    }

    void stop() {
        lines = null;
        now = null;
        NewsReader reading = reader;
        reader = null;
        if (reading != null) reading.stop();
        if (phone != null) phone.stop();
    }

    boolean isReading() {
        return reader != null;
    }

    /* صوت الموبايل */

    private void speakByPhone(List<NewsReader.Line> lines) {
        this.lines = lines;
        if (ready) startPhone();
        else if (phone == null) phone = new TextToSpeech(context, this::connected);
    }

    private void connected(int status) {
        if (status != TextToSpeech.SUCCESS) {
            // ممكن تيجي قبل ما phone نفسه يتسجل
            main.post(() -> {
                close();
                listener.on("failed", "");
            });
            return;
        }
        if (phone == null) return;
        ready = true;
        phone.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override
            public void onStart(String id) {
                now = id;
                listener.on("start", id);
            }

            @Override
            public void onDone(String id) {
                List<NewsReader.Line> all = lines;
                if (all != null && all.get(all.size() - 1).id.equals(id)) lines = null;
                listener.on("done", id);
            }

            @Override
            public void onError(String id) {
                listener.on("failed", id);
            }
        });
        startPhone();
    }

    private void startPhone() {
        if (lines == null) return;
        phone.stop();
        if (phone.setLanguage(ARABIC) < TextToSpeech.LANG_AVAILABLE) {
            listener.on("novoice", "");
            return;
        }
        phone.setSpeechRate(speed);
        for (NewsReader.Line line : lines) phone.speak(line.text, TextToSpeech.QUEUE_ADD, null, line.id);
    }

    void close() {
        stop();
        if (phone != null) phone.shutdown();
        phone = null;
        ready = false;
    }
}
