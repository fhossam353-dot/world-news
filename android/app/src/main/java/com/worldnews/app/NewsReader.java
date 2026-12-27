package com.worldnews.app;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.media.PlaybackParams;
import android.util.Log;

import java.io.File;
import java.util.List;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;

import ai.onnxruntime.OrtException;

/** بيقرا قايمة نصوص بصوت المذيع: thread بيجهز الجملة اللي جاية، وthread بيشغّل اللي جاهزة. */
class NewsReader {
    interface Listener {
        /** state: start وid السطر، أو done بعد آخر سطر، أو failed. بتتنادى من أي thread. */
        void on(NewsReader reader, String state, String id);
    }

    static class Line {
        final String id;
        final String text;

        Line(String id, String text) {
            this.id = id;
            this.text = text;
        }
    }

    private static class Clip {
        final String id;
        final short[] sound;

        Clip(String id, short[] sound) {
            this.id = id;
            this.sound = sound;
        }
    }

    private static final Clip END = new Clip("", new short[0]);
    private static final int STEP = NewsVoice.RATE / 10;
    // النموذج بيتحمل مرة واحدة، وبيفضل جاهز للخبر اللي بعده
    private static final Object LOCK = new Object();
    private static NewsVoice voice;

    private final BlockingQueue<Clip> clips = new ArrayBlockingQueue<>(3);
    private final AudioManager audio;
    private final AudioManager.OnAudioFocusChangeListener focus = change -> {
        if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) interrupted();
    };
    private final File folder;
    private final List<Line> lines;
    private final int speaker;
    private final Listener listener;
    private volatile boolean stopped;
    private volatile float speed;
    private volatile AudioTrack track;
    private Thread maker;
    private Thread player;

    NewsReader(Context context, File folder, List<Line> lines, int speaker, float speed, Listener listener) {
        this.audio = context.getSystemService(AudioManager.class);
        this.folder = folder;
        this.lines = lines;
        this.speaker = speaker;
        this.speed = speed;
        this.listener = listener;
    }

    @SuppressWarnings("deprecation")
    void start() {
        audio.requestAudioFocus(focus, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
        maker = new Thread(this::make, "voice-maker");
        player = new Thread(this::play, "voice-player");
        maker.start();
        player.start();
    }

    /** مكالمة أو تطبيق تاني عاوز الصوت: بنوقف زي ما المستخدم دوس وقّف. */
    private void interrupted() {
        if (stopped) return;
        stop();
        listener.on(this, "done", lines.get(lines.size() - 1).id);
    }

    @SuppressWarnings("deprecation")
    void stop() {
        stopped = true;
        AudioTrack now = track;
        if (now != null) {
            try {
                now.pause();
                now.flush();
            } catch (IllegalStateException e) {
                Log.w("NewsReader", "stop", e);
            }
        }
        if (maker != null) maker.interrupt();
        if (player != null) player.interrupt();
        audio.abandonAudioFocus(focus);
    }

    void setSpeed(float speed) {
        this.speed = speed;
        AudioTrack now = track;
        if (now != null && !stopped) apply(now);
    }

    private void apply(AudioTrack on) {
        try {
            on.setPlaybackParams(new PlaybackParams().setSpeed(speed).setPitch(1));
        } catch (IllegalArgumentException | IllegalStateException e) {
            Log.w("NewsReader", "speed", e);
        }
    }

    private void make() {
        try {
            for (Line line : lines) {
                List<List<SpokenArabic.Phrase>> units = SpokenArabic.units(line.text);
                for (int i = 0; i < units.size() && !stopped; i++) {
                    List<SpokenArabic.Phrase> unit = units.get(i);
                    boolean comma = unit.get(unit.size() - 1).mark == '،';
                    double pause = i == units.size() - 1 ? 0.5 : comma ? 0.08 : 0.28;
                    short[] sound;
                    synchronized (LOCK) {
                        if (stopped) return;
                        if (voice == null) voice = new NewsVoice(folder);
                        sound = voice.say(unit, speaker, pause);
                    }
                    if (sound != null) clips.put(new Clip(line.id, sound));
                }
            }
            clips.put(END);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (OrtException | RuntimeException | LinkageError | OutOfMemoryError e) {
            Log.w("NewsReader", "make", e);
            if (!stopped) {
                stop();
                listener.on(this, "failed", "");
            }
        }
    }

    private void play() {
        AudioTrack out = null;
        try {
            String now = null;
            long written = 0;
            for (Clip clip; (clip = clips.take()) != END; ) {
                if (out == null) out = open();
                if (!clip.id.equals(now)) listener.on(this, "start", now = clip.id);
                for (int at = 0; at < clip.sound.length && !stopped; ) {
                    int n = out.write(clip.sound, at, Math.min(STEP, clip.sound.length - at));
                    if (n < 0) throw new IllegalStateException("write " + n);
                    at += n;
                    written += n;
                }
                if (stopped) return;
            }
            if (out != null) {
                out.stop();
                // آخر كلام لسه في الطابور بتاع السماعة
                long last = 0;
                for (int still = 0; still < 5 && !stopped; ) {
                    long head = out.getPlaybackHeadPosition();
                    if (head >= written) break;
                    still = head == last ? still + 1 : 0;
                    last = head;
                    Thread.sleep(200);
                }
            }
            if (stopped) return;
            stop();
            listener.on(this, "done", lines.get(lines.size() - 1).id);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (RuntimeException e) {
            Log.w("NewsReader", "play", e);
            if (!stopped) {
                stop();
                listener.on(this, "failed", "");
            }
        } finally {
            track = null;
            if (out != null) out.release();
        }
    }

    private AudioTrack open() {
        int least = AudioTrack.getMinBufferSize(NewsVoice.RATE, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
        AudioTrack out = new AudioTrack.Builder()
                .setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build())
                .setAudioFormat(new AudioFormat.Builder()
                        .setSampleRate(NewsVoice.RATE)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .build())
                .setBufferSizeInBytes(Math.max(least * 4, NewsVoice.RATE))
                .setTransferMode(AudioTrack.MODE_STREAM)
                .build();
        out.play();
        apply(out);
        track = out;
        return out;
    }

    /** بيفضي مكان في الذاكرة لما التطبيق يستخبى. لو في قراءة شغالة بيسيبها. */
    static void release() {
        new Thread(() -> {
            synchronized (LOCK) {
                if (voice != null) voice.close();
                voice = null;
            }
        }, "voice-release").start();
    }
}
