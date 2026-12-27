package com.worldnews.app;

import java.io.File;
import java.nio.FloatBuffer;
import java.nio.LongBuffer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtException;
import ai.onnxruntime.OrtSession;

/** صوت المذيع والمذيعة على الموبايل نفسه: CATT بيشكّل النص، وtiny-voca-arabic بينطقه. بيشتغل على thread واحد. */
class NewsVoice implements AutoCloseable {
    static final int RATE = 24000;
    private static final float LOUDNESS = 0.16f;

    private final OrtEnvironment env = OrtEnvironment.getEnvironment();
    private final OrtSession encoder;
    private final OrtSession decoder;
    private final OrtSession voice;

    NewsVoice(File folder) throws OrtException {
        try (OrtSession.SessionOptions options = new OrtSession.SessionOptions()) {
            options.setIntraOpNumThreads(Math.max(1, Math.min(4, Runtime.getRuntime().availableProcessors() / 2)));
            encoder = env.createSession(new File(folder, "encoder.onnx").getPath(), options);
            decoder = env.createSession(new File(folder, "decoder.onnx").getPath(), options);
            voice = env.createSession(new File(folder, "voice.onnx").getPath(), options);
        }
    }

    @Override
    public void close() {
        for (OrtSession session : new OrtSession[] {encoder, decoder, voice}) {
            try {
                session.close();
            } catch (OrtException e) {
                android.util.Log.w("NewsVoice", "close", e);
            }
        }
    }

    /** بيرجع الصوت 16-bit بـ 24 كيلوهرتز، أو null لو مفيش حاجة تتنطق. */
    short[] say(List<SpokenArabic.Phrase> unit, int speaker, double pause) throws OrtException {
        List<String> marked = new ArrayList<>();
        for (SpokenArabic.Phrase phrase : unit) marked.add(withMarks(phrase.text));
        SpokenArabic.Sounds sounds = SpokenArabic.sounds(unit, marked);
        if (sounds == null || sounds.ids.length > 500) return null;
        long[] shape = {1, sounds.ids.length};
        Map<String, OnnxTensor> in = new HashMap<>();
        try {
            in.put("tokens", OnnxTensor.createTensor(env, LongBuffer.wrap(sounds.ids), shape));
            in.put("stress", OnnxTensor.createTensor(env, LongBuffer.wrap(sounds.stress), shape));
            in.put("voice", OnnxTensor.createTensor(env, new long[] {speaker}));
            in.put("speed", OnnxTensor.createTensor(env, new float[] {1}));
            in.put("pitch_shift", OnnxTensor.createTensor(env, new float[] {0}));
            in.put("pitch_range", OnnxTensor.createTensor(env, new float[] {1}));
            try (OrtSession.Result out = voice.run(in)) {
                OnnxTensor audio = (OnnxTensor) out.get("audio").orElseThrow(() -> new IllegalStateException("audio"));
                return level(audio.getFloatBuffer(), (int) (pause * RATE));
            }
        } finally {
            for (OnnxTensor tensor : in.values()) tensor.close();
        }
    }

    // كل جملة بنفس العلو، والقمم العالية بتتلم من غير ما تشوّش
    private static short[] level(FloatBuffer audio, int silence) {
        int n = audio.remaining();
        double sum = 0;
        int loud = 0;
        for (int i = 0; i < n; i++) {
            float x = audio.get(i);
            if (Math.abs(x) < 0.02f) continue;
            sum += x * x;
            loud++;
        }
        double gain = loud == 0 ? 1 : Math.min(4, LOUDNESS / Math.sqrt(sum / loud));
        short[] out = new short[n + silence];
        for (int i = 0; i < n; i++) out[i] = (short) (Math.tanh(audio.get(i) * gain) * 32000);
        return out;
    }

    /**
     * النموذج بيختار التشكيل حرف ورا حرف، وده بطيء. فبنخمن الجملة كلها، ونشغله مرة نشوف أول غلطة،
     * ونكمل من بعدها. النتيجة نفسها بالظبط، بس في كام لفة بدل لفة لكل حرف.
     */
    private String withMarks(String text) throws OrtException {
        long[] letters = SpokenArabic.letters(text);
        int n = letters.length;
        boolean[][][][] all = new boolean[1][1][n][n];
        boolean[][][][] past = new boolean[1][1][n][n];
        for (int i = 0; i < n; i++) {
            Arrays.fill(all[0][0][i], true);
            Arrays.fill(past[0][0][i], 0, i + 1, true);
        }
        long[] marks = new long[n];
        Arrays.fill(marks, SpokenArabic.NO_MARK);
        marks[0] = 1;
        try (OnnxTensor source = OnnxTensor.createTensor(env, LongBuffer.wrap(letters), new long[] {1, n});
                OnnxTensor allMask = OnnxTensor.createTensor(env, all);
                OnnxTensor pastMask = OnnxTensor.createTensor(env, past)) {
            Map<String, OnnxTensor> in = new HashMap<>();
            in.put("src", source);
            in.put("src_mask", allMask);
            try (OrtSession.Result encoded = encoder.run(in)) {
                int sure = 1;
                while (sure < n) sure = guess(letters, marks, sure, (OnnxTensor) encoded.get(0), pastMask, allMask);
            }
        }
        return SpokenArabic.withMarks(text, marks);
    }

    /** لفة واحدة: بيصلح التخمين من عند sure، وبيرجع لحد فين بقى متأكد. */
    private int guess(long[] letters, long[] marks, int sure, OnnxTensor encoded, OnnxTensor pastMask, OnnxTensor allMask) throws OrtException {
        int n = marks.length;
        try (OnnxTensor target = OnnxTensor.createTensor(env, LongBuffer.wrap(marks.clone()), new long[] {1, n})) {
            Map<String, OnnxTensor> in = new HashMap<>();
            in.put("trg", target);
            in.put("enc_src", encoded);
            in.put("trg_mask", pastMask);
            in.put("src_trg_mask", allMask);
            try (OrtSession.Result out = decoder.run(in)) {
                FloatBuffer scores = ((OnnxTensor) out.get(0)).getFloatBuffer();
                int right = -1;
                for (int i = sure; i < n; i++) {
                    long best = 0;
                    if (letters[i] == SpokenArabic.SPACE) {
                        best = SpokenArabic.NO_MARK;
                    } else {
                        int row = (i - 1) * SpokenArabic.MARK_COUNT;
                        for (int k = 1; k < SpokenArabic.MARK_COUNT; k++) if (scores.get(row + k) > scores.get(row + (int) best)) best = k;
                    }
                    if (right < 0 && best != marks[i]) right = i;
                    marks[i] = best;
                }
                return right < 0 ? n : right + 1;
            }
        }
    }
}
