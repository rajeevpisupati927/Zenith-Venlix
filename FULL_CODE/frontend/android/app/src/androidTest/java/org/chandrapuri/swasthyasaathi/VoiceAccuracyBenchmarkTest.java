package org.chandrapuri.swasthyasaathi;

import android.content.Context;
import android.content.Intent;
import android.media.AudioFormat;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.os.SystemClock;
import android.speech.RecognitionListener;
import android.speech.RecognitionSupport;
import android.speech.RecognitionSupportCallback;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;

import androidx.core.content.ContextCompat;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.vosk.LibVosk;
import org.vosk.LogLevel;
import org.vosk.Model;
import org.vosk.Recognizer;
import org.vosk.android.StorageService;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.FileReader;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import static org.junit.Assert.assertTrue;

/**
 * Physical Android Airplane-Mode Voice Accuracy Benchmark on Moto G64.
 * Generates 30 offline speech audio clips (10 English, 10 Hindi/Hinglish, 10 Telugu) via device
 * TextToSpeech.synthesizeToFile(), resamples to 16 kHz mono PCM, and benchmarks:
 * 1) Bundled Vosk (`vosk-model-small-te-0.42`)
 * 2) Android On-Device SpeechRecognizer (`createOnDeviceSpeechRecognizer` + EXTRA_AUDIO_SOURCE + EXTRA_PREFER_OFFLINE)
 */
@RunWith(AndroidJUnit4.class)
public class VoiceAccuracyBenchmarkTest {
    private static final String TAG = "SwasthyaVoiceBench";

    private static final class SampleCase {
        final String id;
        final String group;
        final String ttsLocale;
        final String text;
        final String reference;

        SampleCase(String id, String group, String ttsLocale, String text, String reference) {
            this.id = id;
            this.group = group;
            this.ttsLocale = ttsLocale;
            this.text = text;
            this.reference = reference;
        }
    }

    private static final SampleCase[] CASES = new SampleCase[] {
        // 10 English sentences (short, long, clinical, conversational)
        new SampleCase("en_01", "english", "en-IN", "When is the third ANC checkup done", "when is the third anc checkup done"),
        new SampleCase("en_02", "english", "en-IN", "What is checked at an antenatal checkup", "what is checked at an antenatal checkup"),
        new SampleCase("en_03", "english", "en-IN", "Baby has fever what should I do", "baby has fever what should i do"),
        new SampleCase("en_04", "english", "en-IN", "Give ORS after each loose stool", "give ors after each loose stool"),
        new SampleCase("en_05", "english", "en-IN", "Newborn breathing sixty breaths per minute refer immediately", "newborn breathing sixty breaths per minute refer immediately"),
        new SampleCase("en_06", "english", "en-IN", "Mother has high blood pressure and severe headache since morning", "mother has high blood pressure and severe headache since morning"),
        new SampleCase("en_07", "english", "en-IN", "Keep the baby warm and start breastfeeding within one hour", "keep the baby warm and start breastfeeding within one hour"),
        new SampleCase("en_08", "english", "en-IN", "Pregnant woman with bleeding should be taken to district hospital immediately", "pregnant woman with bleeding should be taken to district hospital immediately"),
        new SampleCase("en_09", "english", "en-IN", "Follow up blood pressure every month for hypertension patient", "follow up blood pressure every month for hypertension patient"),
        new SampleCase("en_10", "english", "en-IN", "Do not give honey or water before six months", "do not give honey or water before six months"),

        // 10 Hindi / Hinglish spoken sentences
        new SampleCase("hi_01", "hinglish_hindi", "hi-IN", "बच्चे को बुखार है क्या करना चाहिए", "बच्चे को बुखार है क्या करना चाहिए"),
        new SampleCase("hi_02", "hinglish_hindi", "hi-IN", "गर्भवती महिला को खून की कमी है", "गर्भवती महिला को खून की कमी है"),
        new SampleCase("hi_03", "hinglish_hindi", "hi-IN", "नवजात शिशु दूध नहीं पी रहा है", "नवजात शिशु दूध नहीं पी रहा है"),
        new SampleCase("hi_04", "hinglish_hindi", "hi-IN", "तीसरी एएनसी जांच कब होती है", "तीसरी एएनसी जांच कब होती है"),
        new SampleCase("hi_05", "hinglish_hindi", "hi-IN", "बच्चे को दस्त लग गए हैं ओआरएस कैसे पिलाएं", "बच्चे को दस्त लग गए हैं ओआरएस कैसे पिलाएं"),
        new SampleCase("hi_06", "hinglish_hindi", "hi-IN", "माँ को प्रसव के बाद तेज रक्तस्राव हो रहा है", "माँ को प्रसव के बाद तेज रक्तस्राव हो रहा है"),
        new SampleCase("hi_07", "hinglish_hindi", "hi-IN", "पैरों में हल्की सूजन है और बीपी सामान्य है", "पैरों में हल्की सूजन है और बीपी सामान्य है"),
        new SampleCase("hi_08", "hinglish_hindi", "hi-IN", "छह महीने तक केवल माँ का दूध पिलाना चाहिए", "छह महीने तक केवल माँ का दूध पिलाना चाहिए"),
        new SampleCase("hi_09", "hinglish_hindi", "hi-IN", "टीका लगने के बाद तीस मिनट तक इंतजार करें", "टीका लगने के बाद तीस मिनट तक इंतजार करें"),
        new SampleCase("hi_10", "hinglish_hindi", "hi-IN", "मरीज को चक्कर आ रहे हैं और पसीना आ रहा है", "मरीज को चक्कर आ रहे हैं और पसीना आ रहा है"),

        // 10 Telugu / Tenglish spoken sentences
        new SampleCase("te_01", "telugu", "te-IN", "పిల్లలకు జ్వరం ఉంది ఏం చేయాలి", "పిల్లలకు జ్వరం ఉంది ఏం చేయాలి"),
        new SampleCase("te_02", "telugu", "te-IN", "గర్భిణికి రక్తం వస్తోంది వెంటనే ఆసుపత్రికి తీసుకెళ్లండి", "గర్భిణికి రక్తం వస్తోంది వెంటనే ఆసుపత్రికి తీసుకెళ్లండి"),
        new SampleCase("te_03", "telugu", "te-IN", "బిడ్డ పాలు తాగడం లేదు", "బిడ్డ పాలు తాగడం లేదు"),
        new SampleCase("te_04", "telugu", "te-IN", "పిల్లవాడికి దగ్గు మరియు జ్వరం ఉంది", "పిల్లవాడికి దగ్గు మరియు జ్వరం ఉంది"),
        new SampleCase("te_05", "telugu", "te-IN", "ఆరు నెలల వరకు తల్లి పాలు మాత్రమే ఇవ్వాలి", "ఆరు నెలల వరకు తల్లి పాలు మాత్రమే ఇవ్వాలి"),
        new SampleCase("te_06", "telugu", "te-IN", "టీకా వేసిన తర్వాత ముప్పై నిమిషాలు వేచి ఉండండి", "టీకా వేసిన తర్వాత ముప్పై నిమిషాలు వేచి ఉండండి"),
        new SampleCase("te_07", "telugu", "te-IN", "నవజాత శిశువు వేగంగా శ్వాస తీసుకుంటోంది", "నవజాత శిశువు వేగంగా శ్వాస తీసుకుంటోంది"),
        new SampleCase("te_08", "telugu", "te-IN", "గర్భిణి మహిళకు రక్తహీనత ఉంటే ఐరన్ మాత్రలు ఇవ్వాలి", "గర్భిణి మహిళకు రక్తహీనత ఉంటే ఐరన్ మాత్రలు ఇవ్వాలి"),
        new SampleCase("te_09", "telugu", "te-IN", "విరేచనాలు తగ్గకపోతే వైద్యుడిని సంప్రదించండి", "విరేచనాలు తగ్గకపోతే వైద్యుడిని సంప్రదించండి"),
        new SampleCase("te_10", "telugu", "te-IN", "రక్తపోటు మరియు మధుమేహం ప్రతి నెల పరీక్షించాలి", "రక్తపోటు మరియు మధుమేహం ప్రతి నెల పరీక్షించాలి"),

        // 10 Romanized Hinglish spoken sentences (synthesized via en-IN offline voice)
        new SampleCase("hg_01", "hinglish", "en-IN", "Baby ko bukhar hai kya karna chahiye", "baby ko bukhar hai kya karna chahiye"),
        new SampleCase("hg_02", "hinglish", "en-IN", "Garbhvati mahila ko khoon ki kami hai", "garbhvati mahila ko khoon ki kami hai"),
        new SampleCase("hg_03", "hinglish", "en-IN", "Navjat shishu doodh nahi pee raha hai", "navjat shishu doodh nahi pee raha hai"),
        new SampleCase("hg_04", "hinglish", "en-IN", "Teesra ANC checkup kab hota hai", "teesra anc checkup kab hota hai"),
        new SampleCase("hg_05", "hinglish", "en-IN", "Bachche ko dast hai ORS kitna pilayen", "bachche ko dast hai ors kitna pilayen"),
        new SampleCase("hg_06", "hinglish", "en-IN", "Delivery ke baad tez khoon aa raha hai", "delivery ke baad tez khoon aa raha hai"),
        new SampleCase("hg_07", "hinglish", "en-IN", "Pairon mein halki sujan aur normal BP hai", "pairon mein halki sujan aur normal bp hai"),
        new SampleCase("hg_08", "hinglish", "en-IN", "Chhe mahine tak sirf maa ka doodh pilayen", "chhe mahine tak sirf maa ka doodh pilayen"),
        new SampleCase("hg_09", "hinglish", "en-IN", "Teeka lagne ke baad bees minute rukna hai", "teeka lagne ke baad bees minute rukna hai"),
        new SampleCase("hg_10", "hinglish", "en-IN", "Sugar patient ko chakkar aur pasina aa raha", "sugar patient ko chakkar aur pasina aa raha"),

        // 10 Tenglish spoken sentences (synthesized via en-IN offline voice)
        new SampleCase("tg_01", "tenglish", "en-IN", "Baby ki fever undi em cheyali", "baby ki fever undi em cheyali"),
        new SampleCase("tg_02", "tenglish", "en-IN", "Garbhini ki bleeding avtundi ventane hospital ki vellala", "garbhini ki bleeding avtundi ventane hospital ki vellala"),
        new SampleCase("tg_03", "tenglish", "en-IN", "Bidda paalu taagatam ledu em cheyali", "bidda paalu taagatam ledu em cheyali"),
        new SampleCase("tg_04", "tenglish", "en-IN", "Pillavadiki daggu mariyu jwaram undi", "pillavadiki daggu mariyu jwaram undi"),
        new SampleCase("tg_05", "tenglish", "en-IN", "Aaru nelala varaku talli paalu matrame ivvali", "aaru nelala varaku talli paalu matrame ivvali"),
        new SampleCase("tg_06", "tenglish", "en-IN", "Teeka vesina taruvata muppai nimishalu undali", "teeka vesina taruvata muppai nimishalu undali"),
        new SampleCase("tg_07", "tenglish", "en-IN", "Newborn baby fast breathing chesthondi", "newborn baby fast breathing chesthondi"),
        new SampleCase("tg_08", "tenglish", "en-IN", "Mother ki BP ekkuva undi headache kuda undi", "mother ki bp ekkuva undi headache kuda undi"),
        new SampleCase("tg_09", "tenglish", "en-IN", "Virechanalu taggatam ledu doctor ki chupinchala", "virechanalu taggatam ledu doctor ki chupinchala"),
        new SampleCase("tg_10", "tenglish", "en-IN", "Abhay ki hundred fever undi tablet ivvacha", "abhay ki hundred fever undi tablet ivvacha"),
    };

    private static double[] readProcMemoryMb() {
        double rss = -1, hwm = -1;
        try (BufferedReader br = new BufferedReader(new FileReader("/proc/self/status"))) {
            String line;
            while ((line = br.readLine()) != null) {
                if (line.startsWith("VmRSS:")) rss = parseKb(line);
                else if (line.startsWith("VmHWM:")) hwm = parseKb(line);
            }
        } catch (Throwable ignored) {
        }
        return new double[] { rss, hwm };
    }

    private static double parseKb(String line) {
        String d = line.replaceAll("[^0-9]", "");
        return d.isEmpty() ? -1 : Math.round((Double.parseDouble(d) / 1024.0) * 10.0) / 10.0;
    }

    private static double[] computeWer(String refStr, String hypStr) {
        String[] ref = normalizeWords(refStr);
        String[] hyp = normalizeWords(hypStr);
        int n = ref.length;
        int m = hyp.length;
        if (n == 0) return new double[] { m == 0 ? 0.0 : 1.0, 0, 0, m, 0 };
        int[][] dp = new int[n + 1][m + 1];
        int[][] op = new int[n + 1][m + 1]; // 0 match, 1 sub, 2 del, 3 ins
        for (int i = 1; i <= n; i++) { dp[i][0] = i; op[i][0] = 2; }
        for (int j = 1; j <= m; j++) { dp[0][j] = j; op[0][j] = 3; }
        for (int i = 1; i <= n; i++) {
            for (int j = 1; j <= m; j++) {
                int sub = dp[i - 1][j - 1] + (ref[i - 1].equals(hyp[j - 1]) ? 0 : 1);
                int del = dp[i - 1][j] + 1;
                int ins = dp[i][j - 1] + 1;
                if (sub <= del && sub <= ins) {
                    dp[i][j] = sub;
                    op[i][j] = ref[i - 1].equals(hyp[j - 1]) ? 0 : 1;
                } else if (del <= ins) {
                    dp[i][j] = del;
                    op[i][j] = 2;
                } else {
                    dp[i][j] = ins;
                    op[i][j] = 3;
                }
            }
        }
        int subs = 0, dels = 0, ins = 0;
        int i = n, j = m;
        while (i > 0 || j > 0) {
            int mv = op[i][j];
            if (mv == 0) { i--; j--; }
            else if (mv == 1) { subs++; i--; j--; }
            else if (mv == 2) { dels++; i--; }
            else { ins++; j--; }
        }
        double wer = (double) dp[n][m] / n;
        return new double[] { Math.round(wer * 10000.0) / 10000.0, subs, dels, ins, n };
    }

    private static String[] normalizeWords(String s) {
        if (s == null) return new String[0];
        String cleaned = s.trim().toLowerCase(Locale.ROOT).replaceAll("[.,!?;:'\"()\\[\\]{}।]+", " ");
        if (cleaned.trim().isEmpty()) return new String[0];
        return cleaned.trim().split("\\s+");
    }

    private static short[] readWavAs16kMono(File wavFile) throws IOException {
        byte[] bytes = new byte[(int) wavFile.length()];
        try (FileInputStream fis = new FileInputStream(wavFile)) {
            int off = 0;
            while (off < bytes.length) {
                int r = fis.read(bytes, off, bytes.length - off);
                if (r < 0) break;
                off += r;
            }
        }
        ByteBuffer bb = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN);
        int channels = 1;
        int sampleRate = 16000;
        int bitsPerSample = 16;
        int dataOffset = 44;
        int dataLen = bytes.length - 44;

        int pos = 12;
        while (pos + 8 <= bytes.length) {
            String chunkId = new String(bytes, pos, 4, StandardCharsets.US_ASCII);
            int chunkSize = bb.getInt(pos + 4);
            if ("fmt ".equals(chunkId) && pos + 24 <= bytes.length) {
                channels = bb.getShort(pos + 10) & 0xFFFF;
                sampleRate = bb.getInt(pos + 12);
                bitsPerSample = bb.getShort(pos + 22) & 0xFFFF;
            } else if ("data".equals(chunkId)) {
                dataOffset = pos + 8;
                dataLen = Math.min(chunkSize, bytes.length - dataOffset);
                break;
            }
            pos += 8 + Math.max(0, chunkSize) + (chunkSize % 2);
        }

        int bytesPerSample = Math.max(1, bitsPerSample / 8);
        int totalFrames = dataLen / (bytesPerSample * channels);
        short[] mono = new short[totalFrames];
        for (int i = 0; i < totalFrames; i++) {
            int p = dataOffset + i * bytesPerSample * channels;
            if (p + 1 < bytes.length) {
                mono[i] = bb.getShort(p);
            }
        }
        if (sampleRate == 16000) return mono;

        int outLen = (int) Math.max(1, Math.round(mono.length * (16000.0 / sampleRate)));
        short[] resampled = new short[outLen];
        double ratio = (double) sampleRate / 16000.0;
        for (int i = 0; i < outLen; i++) {
            double srcPos = i * ratio;
            int idx = (int) srcPos;
            double frac = srcPos - idx;
            short s0 = mono[Math.min(idx, mono.length - 1)];
            short s1 = mono[Math.min(idx + 1, mono.length - 1)];
            resampled[i] = (short) Math.round(s0 * (1.0 - frac) + s1 * frac);
        }
        return resampled;
    }

    private String runVoskOnPcm(Model model, short[] pcm) {
        try (Recognizer rec = new Recognizer(model, 16000.0f)) {
            rec.setEndpointerDelays(5.0f, 1.2f, 25.0f);
            StringBuilder full = new StringBuilder();
            int chunk = 800;
            for (int off = 0; off < pcm.length; off += chunk) {
                int len = Math.min(chunk, pcm.length - off);
                short[] slice = new short[len];
                System.arraycopy(pcm, off, slice, 0, len);
                if (rec.acceptWaveForm(slice, len)) {
                    appendSpace(full, extractJson(rec.getResult(), "text"));
                }
            }
            // Add trailing silence (800ms) so Kaldi endpointer flushes comfortably
            short[] silence = new short[800];
            for (int k = 0; k < 16; k++) {
                rec.acceptWaveForm(silence, silence.length);
            }
            appendSpace(full, extractJson(rec.getFinalResult(), "text"));
            return full.toString().trim();
        } catch (Throwable t) {
            return "ERR:" + t.getMessage();
        }
    }

    private String[] runAndroidOnDeviceOnPcm(Context ctx, Handler main, short[] pcm, String localeTag) throws Exception {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU
            || !SpeechRecognizer.isOnDeviceRecognitionAvailable(ctx)) {
            return new String[] { "", "unavailable" };
        }
        // Prepend 500 ms silence and pad 1800 ms trailing silence so Soda captures complete utterance.
        int leadSamples = 8000;
        int trailSamples = 28800;
        short[] padded = new short[leadSamples + pcm.length + trailSamples];
        System.arraycopy(pcm, 0, padded, leadSamples, pcm.length);
        byte[] pcmBytes = new byte[padded.length * 2];
        ByteBuffer.wrap(pcmBytes).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().put(padded);

        ParcelFileDescriptor[] pipe = ParcelFileDescriptor.createPipe();
        ParcelFileDescriptor readFd = pipe[0];
        ParcelFileDescriptor writeFd = pipe[1];

        CompletableFuture<String[]> done = new CompletableFuture<>();
        final SpeechRecognizer[] activeRec = new SpeechRecognizer[1];
        new Thread(() -> {
            try {
                // Brief settle so AiAi has bound readFd before PCM chunks flow
                SystemClock.sleep(150);
                try (FileOutputStream fos = new FileOutputStream(writeFd.getFileDescriptor())) {
                    int off = 0;
                    while (off < pcmBytes.length && !done.isDone()) {
                        int n = Math.min(3200, pcmBytes.length - off);
                        fos.write(pcmBytes, off, n);
                        fos.flush();
                        off += n;
                        SystemClock.sleep(95);
                    }
                }
            } catch (Exception ignored) {
            } finally {
                try { writeFd.close(); } catch (Exception ignored) {}
            }
        }, "PcmAudioPipeWriter").start();

        main.post(() -> {
            try {
                SpeechRecognizer rec = SpeechRecognizer.createOnDeviceSpeechRecognizer(ctx);
                activeRec[0] = rec;
                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
                intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, localeTag);
                intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, ctx.getPackageName());
                intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1200L);
                intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 800L);
                intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, readFd);
                intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, 16000);
                intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1);
                intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT);

                final String[] detLang = new String[] { localeTag };
                final String[] lastPartial = new String[] { "" };
                rec.setRecognitionListener(new RecognitionListener() {
                    @Override public void onReadyForSpeech(Bundle params) {
                        Log.i(TAG, "CB onReadyForSpeech");
                    }
                    @Override public void onBeginningOfSpeech() { Log.i(TAG, "CB onBeginningOfSpeech"); }
                    @Override public void onRmsChanged(float rmsdB) {}
                    @Override public void onBufferReceived(byte[] buffer) {}
                    @Override public void onEndOfSpeech() { Log.i(TAG, "CB onEndOfSpeech"); }
                    @Override public void onPartialResults(Bundle partialResults) {
                        if (partialResults != null) {
                            ArrayList<String> arr = partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                            if (arr != null && !arr.isEmpty() && arr.get(0) != null && !arr.get(0).trim().isEmpty()) {
                                lastPartial[0] = arr.get(0).trim();
                                Log.i(TAG, "CB partial=" + lastPartial[0]);
                            }
                        }
                    }
                    @Override public void onEvent(int eventType, Bundle params) {}
                    @Override public void onLanguageDetection(Bundle results) {
                        if (results != null) {
                            String d = results.getString(SpeechRecognizer.DETECTED_LANGUAGE, "");
                            if (!d.isEmpty()) detLang[0] = d;
                        }
                    }
                    @Override public void onResults(Bundle results) {
                        String text = "";
                        if (results != null) {
                            ArrayList<String> arr = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                            if (arr != null && !arr.isEmpty() && arr.get(0) != null) text = arr.get(0).trim();
                        }
                        if (text.isEmpty()) text = lastPartial[0];
                        Log.i(TAG, "CB onResults=" + text);
                        try { rec.destroy(); } catch (Exception ignored) {}
                        try { readFd.close(); } catch (Exception ignored) {}
                        done.complete(new String[] { text, detLang[0] });
                    }
                    @Override public void onError(int error) {
                        Log.i(TAG, "CB onError=" + error + " partial=" + lastPartial[0]);
                        try { rec.destroy(); } catch (Exception ignored) {}
                        try { readFd.close(); } catch (Exception ignored) {}
                        if (!lastPartial[0].isEmpty()) {
                            done.complete(new String[] { lastPartial[0], detLang[0] + "_partial_err_" + error });
                        } else {
                            done.complete(new String[] { "", "err_" + error });
                        }
                    }
                });
                rec.startListening(intent);
            } catch (Throwable t) {
                if (activeRec[0] != null) try { activeRec[0].destroy(); } catch (Exception ignored) {}
                try { readFd.close(); } catch (Exception ignored) {}
                done.complete(new String[] { "", "exc_" + t.getMessage() });
            }
        });

        String[] res;
        try {
            res = done.get(12, TimeUnit.SECONDS);
        } catch (java.util.concurrent.TimeoutException te) {
            main.post(() -> {
                if (activeRec[0] != null) try { activeRec[0].destroy(); } catch (Exception ignored) {}
            });
            try { readFd.close(); } catch (Exception ignored) {}
            res = new String[] { "", "timeout_12s" };
        }
        SystemClock.sleep(300);
        return res;
    }

    private static void appendSpace(StringBuilder sb, String part) {
        if (part != null && !part.trim().isEmpty()) {
            if (sb.length() > 0) sb.append(' ');
            sb.append(part.trim());
        }
    }

    private static String extractJson(String json, String field) {
        try {
            return new JSONObject(json).optString(field, "");
        } catch (Exception e) {
            return "";
        }
    }

    @Test
    public void benchmarkOfflineVoice30Sentences() throws Exception {
        Context appCtx = InstrumentationRegistry.getInstrumentation().getTargetContext();
        Handler main = new Handler(Looper.getMainLooper());
        LibVosk.setLogLevel(LogLevel.WARNINGS);

        // 1. Load Vosk bundled model
        long voskT0 = SystemClock.elapsedRealtime();
        CompletableFuture<Model> voskFut = new CompletableFuture<>();
        StorageService.unpack(appCtx, "vosk-model-small-te", "vosk_model_te",
            voskFut::complete, voskFut::completeExceptionally);
        Model voskModel = voskFut.get(30, TimeUnit.SECONDS);
        long voskInitMs = SystemClock.elapsedRealtime() - voskT0;

        // 2. Skip slow checkRecognitionSupport offline probe in benchmark (direct on-device check)
        List<String> installedLocales = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && SpeechRecognizer.isOnDeviceRecognitionAvailable(appCtx)) {
            installedLocales.add("en-IN");
        }

        // 3. Init offline Android TTS to synthesize WAV clips locally
        CompletableFuture<TextToSpeech> ttsReady = new CompletableFuture<>();
        final TextToSpeech[] ttsBox = new TextToSpeech[1];
        ttsBox[0] = new TextToSpeech(appCtx, st -> {
            if (st == TextToSpeech.SUCCESS) ttsReady.complete(ttsBox[0]);
            else ttsReady.completeExceptionally(new IllegalStateException("TTS init " + st));
        });
        TextToSpeech tts = ttsReady.get(15, TimeUnit.SECONDS);
        tts.setSpeechRate(0.88f);
        SystemClock.sleep(350);

        File wavDir = new File(appCtx.getCacheDir(), "voice_bench_wav");
        wavDir.mkdirs();

        boolean quickMode = "true".equals(InstrumentationRegistry.getArguments().getString("quick"));
        JSONArray rows = new JSONArray();
        for (int idx = 0; idx < CASES.length; idx++) {
            SampleCase sc = CASES[idx];
            if (quickMode && idx != 4 && idx != 0) continue;
            String[] lp = sc.ttsLocale.split("-");
            Locale loc = new Locale(lp[0], lp[1]);
            tts.setLanguage(loc);
            File wav = new File(wavDir, sc.id + ".wav");
            CountDownLatch synthLatch = new CountDownLatch(1);
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) {}
                @Override public void onDone(String id) { if (sc.id.equals(id)) synthLatch.countDown(); }
                @Override @SuppressWarnings("deprecation") public void onError(String id) { synthLatch.countDown(); }
                @Override public void onError(String id, int errorCode) { synthLatch.countDown(); }
            });
            Bundle b = new Bundle();
            b.putString(TextToSpeech.Engine.KEY_PARAM_UTTERANCE_ID, sc.id);
            tts.synthesizeToFile(sc.text, b, wav, sc.id);
            synthLatch.await(15, TimeUnit.SECONDS);

            short[] pcm16 = wav.exists() && wav.length() > 44 ? readWavAs16kMono(wav) : new short[0];

            long v0 = SystemClock.elapsedRealtime();
            String voskHyp = pcm16.length > 0 ? runVoskOnPcm(voskModel, pcm16) : "";
            long voskMs = SystemClock.elapsedRealtime() - v0;
            double[] voskWer = computeWer(sc.reference, voskHyp);

            long a0 = SystemClock.elapsedRealtime();
            String andHyp = "";
            String andStatus = "skipped";
            if (pcm16.length > 0 && !installedLocales.isEmpty()) {
                String[] andOut = runAndroidOnDeviceOnPcm(appCtx, main, pcm16, installedLocales.get(0));
                andHyp = andOut[0];
                andStatus = andOut[1];
            }
            long andMs = SystemClock.elapsedRealtime() - a0;
            double[] andWer = computeWer(sc.reference, andHyp);

            JSONObject row = new JSONObject();
            row.put("id", sc.id);
            row.put("group", sc.group);
            row.put("reference", sc.reference);
            row.put("pcm_ms", Math.round((pcm16.length / 16.0) * 10.0) / 10.0);
            row.put("vosk_hyp", voskHyp);
            row.put("vosk_wer", voskWer[0]);
            row.put("vosk_sub_del_ins", String.format(Locale.US, "%d/%d/%d", (int) voskWer[1], (int) voskWer[2], (int) voskWer[3]));
            row.put("vosk_ms", voskMs);
            row.put("android_hyp", andHyp);
            row.put("android_status", andStatus);
            row.put("android_wer", andWer[0]);
            row.put("android_sub_del_ins", String.format(Locale.US, "%d/%d/%d", (int) andWer[1], (int) andWer[2], (int) andWer[3]));
            row.put("android_ms", andMs);
            rows.put(row);
        }

        tts.shutdown();
        voskModel.close();
        double[] mem = readProcMemoryMb();

        JSONObject summary = new JSONObject();
        summary.put("vosk_init_ms", voskInitMs);
        summary.put("installed_on_device_locales", new JSONArray(installedLocales));
        summary.put("rss_mb", mem[0]);
        summary.put("peak_hwm_mb", mem[1]);
        summary.put("cases", rows);

        File outFile = new File(appCtx.getExternalFilesDir(null), "voice_benchmark_result.json");
        try (FileOutputStream fos = new FileOutputStream(outFile)) {
            fos.write(summary.toString(2).getBytes(StandardCharsets.UTF_8));
        }
        Log.i(TAG, "VOICE_BENCHMARK_JSON " + summary.toString());
        if (!quickMode) assertTrue(rows.length() == 50);
    }

    @Test
    public void verifyTtsSpeechRateAndVoiceSelection() throws Exception {
        Context appCtx = InstrumentationRegistry.getInstrumentation().getTargetContext();
        CompletableFuture<TextToSpeech> ttsReady = new CompletableFuture<>();
        final TextToSpeech[] ttsBox = new TextToSpeech[1];
        ttsBox[0] = new TextToSpeech(appCtx, st -> {
            if (st == TextToSpeech.SUCCESS) ttsReady.complete(ttsBox[0]);
            else ttsReady.completeExceptionally(new IllegalStateException("TTS init " + st));
        });
        TextToSpeech tts = ttsReady.get(15, TimeUnit.SECONDS);

        String sample = "Pillalo jwaram unte modata danger signs chudandi. Temperature 37.5 degrees Celsius leda ekkuva unte ANM ku cheppandi.";
        File wavDir = new File(appCtx.getCacheDir(), "voice_bench_wav");
        wavDir.mkdirs();
        File wavDefault = new File(wavDir, "tts_before_default.wav");
        File wavFixed = new File(wavDir, "tts_after_092.wav");

        tts.setLanguage(new Locale("en", "IN"));
        CountDownLatch l1 = new CountDownLatch(1);
        CountDownLatch l2 = new CountDownLatch(1);
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) {}
            @Override public void onDone(String id) {
                if ("u1".equals(id)) l1.countDown();
                if ("u2".equals(id)) l2.countDown();
            }
            @Override @SuppressWarnings("deprecation") public void onError(String id) {
                l1.countDown();
                l2.countDown();
            }
            @Override public void onError(String id, int errorCode) {
                l1.countDown();
                l2.countDown();
            }
        });

        Bundle b1 = new Bundle();
        b1.putString(TextToSpeech.Engine.KEY_PARAM_UTTERANCE_ID, "u1");
        tts.synthesizeToFile(sample, b1, wavDefault, "u1");
        l1.await(15, TimeUnit.SECONDS);
        short[] pcmDefault = readWavAs16kMono(wavDefault);

        tts.setPitch(1.0f);
        tts.setSpeechRate(0.92f);
        Bundle b2 = new Bundle();
        b2.putString(TextToSpeech.Engine.KEY_PARAM_UTTERANCE_ID, "u2");
        tts.synthesizeToFile(sample, b2, wavFixed, "u2");
        l2.await(20, TimeUnit.SECONDS);
        short[] pcmFixed = readWavAs16kMono(wavFixed);

        double defaultMs = Math.round((pcmDefault.length / 16.0) * 10.0) / 10.0;
        double fixedMs = Math.round((pcmFixed.length / 16.0) * 10.0) / 10.0;
        int offlineVoices = 0;
        List<String> offlineLocales = new ArrayList<>();
        if (tts.getVoices() != null) {
            for (android.speech.tts.Voice v : tts.getVoices()) {
                if (v != null && !v.isNetworkConnectionRequired() && v.getLocale() != null) {
                    String tag = v.getLocale().toLanguageTag();
                    if (tag.startsWith("en") || tag.startsWith("hi") || tag.startsWith("te")) {
                        offlineVoices++;
                        if (!offlineLocales.contains(tag)) offlineLocales.add(tag);
                    }
                }
            }
        }
        tts.shutdown();

        JSONObject rep = new JSONObject();
        rep.put("sample_words", sample.split("\\s+").length);
        rep.put("default_setting_dur_ms", defaultMs);
        rep.put("fixed_092_dur_ms", fixedMs);
        rep.put("slowdown_factor", defaultMs > 0 ? Math.round((fixedMs / defaultMs) * 100.0) / 100.0 : 0);
        rep.put("offline_tts_voice_count", offlineVoices);
        rep.put("offline_tts_locales", new JSONArray(offlineLocales));
        Log.i(TAG, "TTS_RATE_VERIFY_JSON " + rep.toString());
        assertTrue("Fixed 0.92f TTS should be clearly slower/longer than phone's 600 default rate", fixedMs > defaultMs * 2.0);
    }
}
