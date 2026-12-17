package org.chandrapuri.swasthyasaathi.ocr;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.graphics.Rect;
import android.os.SystemClock;
import android.util.Base64;
import android.util.Log;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.devanagari.DevanagariTextRecognizerOptions;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import com.googlecode.tesseract.android.ResultIterator;
import com.googlecode.tesseract.android.TessBaseAPI;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

/**
 * Offline Multilingual Document Scanning & OCR Capacitor Plugin (MedShield V2 Phase 3).
 *
 * Hybrid 100% offline architecture:
 * - English / Latin: Bundled ML Kit Text Recognition v2 Latin
 * - Hindi / Devanagari: Bundled ML Kit Text Recognition v2 Devanagari
 * - Telugu: Tesseract4Android + locally bundled assets/tessdata/tel.traineddata
 *
 * Privacy invariants:
 * - Original images are stored strictly inside private app filesDir/scanned_docs/
 * - Original captured image is NEVER modified by rotation/rescaling
 * - Zero cloud OCR calls; zero sensitive document text logged to Logcat
 */
@CapacitorPlugin(name = "OfflineOcr")
public class OfflineOcrPlugin extends Plugin {
    private static final String TAG = "OfflineOcrPlugin";
    private static final String DOCS_DIR_NAME = "scanned_docs";
    private static final String TESS_ROOT_DIR_NAME = "tesseract_data";
    private static final String TESS_ASSET_FILE = "tessdata/tel.traineddata";
    private static final int MAX_OCR_BITMAP_SIDE = 1800;

    private static final Pattern TELUGU_RE = Pattern.compile("[\\u0C00-\\u0C7F]");
    private static final Pattern DEVANAGARI_RE = Pattern.compile("[\\u0900-\\u097F]");
    private static final Pattern LATIN_RE = Pattern.compile("[A-Za-z]");

    private final ExecutorService ocrExecutor = Executors.newSingleThreadExecutor();
    private final Object tessInitLock = new Object();

    private File getDocsDir() throws IOException {
        File dir = new File(getContext().getFilesDir(), DOCS_DIR_NAME);
        if (!dir.exists() && !dir.mkdirs()) {
            throw new IOException("Unable to create private scanned_docs directory.");
        }
        return dir;
    }

    private File resolveSafePrivateFile(String relName) throws IOException {
        String clean = relName == null ? "" : new File(relName).getName();
        if (clean.isEmpty() || !clean.matches("[A-Za-z0-9_.-]+")) {
            throw new IOException("Invalid private document filename.");
        }
        File docsDir = getDocsDir().getCanonicalFile();
        File target = new File(docsDir, clean).getCanonicalFile();
        if (!target.getPath().startsWith(docsDir.getPath() + File.separator)) {
            throw new IOException("Path traversal blocked for scanned document.");
        }
        return target;
    }

    private boolean isTeluguAssetBundled() {
        try (InputStream ignored = getContext().getAssets().open(TESS_ASSET_FILE)) {
            return true;
        } catch (IOException e) {
            return false;
        }
    }

    private String ensureTeluguTessdataReady() throws IOException {
        synchronized (tessInitLock) {
            File tessRoot = new File(getContext().getFilesDir(), TESS_ROOT_DIR_NAME);
            File tessDataDir = new File(tessRoot, "tessdata");
            if (!tessDataDir.exists() && !tessDataDir.mkdirs()) {
                throw new IOException("Failed to create private tessdata directory.");
            }
            File targetFile = new File(tessDataDir, "tel.traineddata");
            if (!targetFile.exists() || targetFile.length() < 100_000L) {
                try (InputStream in = getContext().getAssets().open(TESS_ASSET_FILE);
                     FileOutputStream out = new FileOutputStream(targetFile)) {
                    byte[] buf = new byte[16384];
                    int read;
                    while ((read = in.read(buf)) != -1) {
                        out.write(buf, 0, read);
                    }
                    out.flush();
                }
            }
            return tessRoot.getAbsolutePath();
        }
    }

    @PluginMethod
    public void getCapabilities(PluginCall call) {
        JSObject ret = new JSObject();
        boolean telBundled = isTeluguAssetBundled();
        ret.put("supported", true);
        ret.put("offline", true);
        ret.put("englishEngine", "mlkit-text-recognition-latin-16.0.1-bundled");
        ret.put("hindiEngine", "mlkit-text-recognition-devanagari-16.0.1-bundled");
        ret.put("teluguEngine", "tesseract4android-4.9.0-tel-tessdata_fast");
        ret.put("teluguModelBundled", telBundled);
        ret.put("supportedLanguages", new JSArray().put("en").put("hi").put("te").put("auto"));
        call.resolve(ret);
    }

    @PluginMethod
    public void savePrivateDocumentImage(PluginCall call) {
        String dataUrl = call.getString("dataUrl", "");
        String householdId = call.getString("householdId", "HH");
        if (dataUrl == null || dataUrl.trim().isEmpty()) {
            call.reject("Image dataUrl is required.", "INVALID_IMAGE");
            return;
        }
        ocrExecutor.execute(() -> {
            Bitmap sampled = null;
            try {
                byte[] imageBytes = decodeDataUrlBytes(dataUrl);
                if (imageBytes.length == 0) {
                    call.reject("Decoded image is empty.", "INVALID_IMAGE");
                    return;
                }

                String docId = "DOC-" + sanitizeToken(householdId) + "-" + UUID.randomUUID().toString().substring(0, 8);
                String fileName = docId + ".jpg";
                File destFile = resolveSafePrivateFile(fileName);
                try (FileOutputStream fos = new FileOutputStream(destFile)) {
                    fos.write(imageBytes);
                    fos.flush();
                }

                String sha256 = sha256Hex(imageBytes);
                BitmapFactory.Options bounds = new BitmapFactory.Options();
                bounds.inJustDecodeBounds = true;
                BitmapFactory.decodeByteArray(imageBytes, 0, imageBytes.length, bounds);

                int width = Math.max(0, bounds.outWidth);
                int height = Math.max(0, bounds.outHeight);
                sampled = decodeBoundedBitmap(destFile, 900);
                JSObject quality = evaluateBitmapQuality(sampled, width, height);

                JSObject res = new JSObject();
                res.put("documentId", docId);
                res.put("privateRelPath", fileName);
                res.put("imageSha256", sha256);
                res.put("byteLength", imageBytes.length);
                res.put("width", width);
                res.put("height", height);
                res.put("quality", quality);
                call.resolve(res);
            } catch (Exception e) {
                call.reject("Failed to store private document image: " + e.getMessage(), "STORAGE_ERROR", e);
            } finally {
                if (sampled != null && !sampled.isRecycled()) {
                    sampled.recycle();
                }
            }
        });
    }

    @PluginMethod
    public void loadPrivateDocumentPreview(PluginCall call) {
        String relPath = call.getString("privateRelPath", "");
        ocrExecutor.execute(() -> {
            Bitmap preview = null;
            try {
                File file = resolveSafePrivateFile(relPath);
                if (!file.exists()) {
                    call.reject("Document file not found in private storage.", "NOT_FOUND");
                    return;
                }
                preview = decodeBoundedBitmap(file, 1200);
                if (preview == null) {
                    call.reject("Unable to decode private document image.", "INVALID_IMAGE");
                    return;
                }
                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                preview.compress(Bitmap.CompressFormat.JPEG, 86, baos);
                String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
                JSObject res = new JSObject();
                res.put("dataUrl", "data:image/jpeg;base64," + b64);
                call.resolve(res);
            } catch (Exception e) {
                call.reject("Failed to load private document preview.", "STORAGE_ERROR", e);
            } finally {
                if (preview != null && !preview.isRecycled()) {
                    preview.recycle();
                }
            }
        });
    }

    @PluginMethod
    public void deletePrivateDocumentFile(PluginCall call) {
        String relPath = call.getString("privateRelPath", "");
        ocrExecutor.execute(() -> {
            try {
                File file = resolveSafePrivateFile(relPath);
                boolean deleted = !file.exists() || file.delete();
                JSObject res = new JSObject();
                res.put("deleted", deleted);
                call.resolve(res);
            } catch (Exception e) {
                call.reject("Failed to delete private document file.", "STORAGE_ERROR", e);
            }
        });
    }

    @PluginMethod
    public void recognizeDocument(PluginCall call) {
        String relPath = call.getString("privateRelPath", "");
        String rawLang = call.getString("languageMode", "auto");
        String languageMode = rawLang == null ? "auto" : rawLang.trim().toLowerCase(Locale.ROOT);
        int rotationDegrees = call.getInt("rotationDegrees", 0);

        if (!languageMode.equals("en") && !languageMode.equals("hi") && !languageMode.equals("te") && !languageMode.equals("auto")) {
            call.reject("Unsupported languageMode: " + languageMode, "INVALID_ARGUMENT");
            return;
        }

        ocrExecutor.execute(() -> {
            long t0 = SystemClock.elapsedRealtime();
            Bitmap baseBmp = null;
            Bitmap workBmp = null;
            try {
                File file = resolveSafePrivateFile(relPath);
                if (!file.exists()) {
                    call.reject("Document file missing from private storage.", "NOT_FOUND");
                    return;
                }
                baseBmp = decodeBoundedBitmap(file, MAX_OCR_BITMAP_SIDE);
                if (baseBmp == null) {
                    call.reject("Unable to decode document image for OCR.", "INVALID_IMAGE");
                    return;
                }
                int normRot = ((rotationDegrees % 360) + 360) % 360;
                if (normRot != 0) {
                    Matrix m = new Matrix();
                    m.postRotate(normRot);
                    workBmp = Bitmap.createBitmap(baseBmp, 0, 0, baseBmp.getWidth(), baseBmp.getHeight(), m, true);
                    if (workBmp != baseBmp && !baseBmp.isRecycled()) {
                        baseBmp.recycle();
                        baseBmp = null;
                    }
                } else {
                    workBmp = baseBmp;
                }

                JSObject result;
                if (languageMode.equals("en")) {
                    result = runMlKitRecognition(workBmp, false, "en");
                } else if (languageMode.equals("hi")) {
                    result = runMlKitRecognition(workBmp, true, "hi");
                } else if (languageMode.equals("te")) {
                    result = runTesseractTelugu(workBmp);
                } else {
                    result = runHybridAutoRecognition(workBmp);
                }

                long elapsed = SystemClock.elapsedRealtime() - t0;
                result.put("latencyMs", elapsed);
                result.put("languageMode", languageMode);
                result.put("rotationApplied", normRot);
                Log.i(TAG, "Offline OCR completed mode=" + languageMode + " ms=" + elapsed);
                call.resolve(result);
            } catch (Exception e) {
                Log.w(TAG, "Offline OCR failed mode=" + languageMode);
                call.reject(
                    e.getMessage() != null ? e.getMessage() : "Offline OCR recognition failed.",
                    "OCR_FAILED",
                    e
                );
            } finally {
                if (workBmp != null && !workBmp.isRecycled()) {
                    workBmp.recycle();
                }
                if (baseBmp != null && baseBmp != workBmp && !baseBmp.isRecycled()) {
                    baseBmp.recycle();
                }
            }
        });
    }

    private JSObject runMlKitRecognition(Bitmap bmp, boolean devanagari, String langCode) throws Exception {
        TextRecognizer recognizer = TextRecognition.getClient(
            devanagari
                ? new DevanagariTextRecognizerOptions.Builder().build()
                : TextRecognizerOptions.DEFAULT_OPTIONS
        );
        try {
            InputImage image = InputImage.fromBitmap(bmp, 0);
            Text visionText = Tasks.await(recognizer.process(image), 25, TimeUnit.SECONDS);

            JSArray linesOut = new JSArray();
            StringBuilder fullText = new StringBuilder();
            double confSum = 0.0;
            int confCount = 0;
            int lineIndex = 0;

            for (Text.TextBlock block : visionText.getTextBlocks()) {
                for (Text.Line line : block.getLines()) {
                    String txt = line.getText().trim();
                    if (txt.isEmpty()) continue;
                    if (fullText.length() > 0) fullText.append('\n');
                    fullText.append(txt);

                    float lineConf = line.getConfidence();
                    Double safeConf = (lineConf >= 0.0f && lineConf <= 1.0f) ? (double) lineConf : null;
                    if (safeConf != null) {
                        confSum += safeConf;
                        confCount++;
                    }
                    lineIndex++;
                    JSObject lineObj = new JSObject();
                    lineObj.put("lineRef", "L" + lineIndex);
                    lineObj.put("text", txt);
                    lineObj.put("engine", devanagari ? "mlkit-devanagari" : "mlkit-latin");
                    lineObj.put("script", devanagari ? "Devanagari" : "Latin");
                    if (safeConf != null) {
                        lineObj.put("confidence", safeConf);
                    }
                    Rect box = line.getBoundingBox();
                    if (box != null) {
                        JSObject bbox = new JSObject();
                        bbox.put("left", box.left);
                        bbox.put("top", box.top);
                        bbox.put("width", box.width());
                        bbox.put("height", box.height());
                        lineObj.put("bbox", bbox);
                    }
                    linesOut.put(lineObj);
                }
            }

            JSObject out = new JSObject();
            String textStr = fullText.toString();
            out.put("rawText", textStr);
            out.put("detectedScript", detectScriptLabel(textStr, langCode));
            out.put("engine", devanagari ? "mlkit-devanagari" : "mlkit-latin");
            if (confCount > 0) {
                out.put("meanConfidence", confSum / confCount);
            }
            out.put("lines", linesOut);
            return out;
        } finally {
            recognizer.close();
        }
    }

    private JSObject runTesseractTelugu(Bitmap bmp) throws Exception {
        if (!isTeluguAssetBundled()) {
            throw new IOException("Bundled Telugu tessdata model (tel.traineddata) is missing.");
        }
        String tessRootPath = ensureTeluguTessdataReady();
        TessBaseAPI tess = new TessBaseAPI();
        try {
            if (!tess.init(tessRootPath, "tel")) {
                throw new IOException("Tesseract initialization failed for Telugu (tel).");
            }
            tess.setPageSegMode(TessBaseAPI.PageSegMode.PSM_AUTO);
            tess.setImage(bmp);

            String utf8Text = tess.getUTF8Text();
            String cleanText = utf8Text == null ? "" : utf8Text.trim();
            int meanConfInt = tess.meanConfidence();
            double meanConf = Math.max(0.0, Math.min(1.0, meanConfInt / 100.0));

            JSArray linesOut = new JSArray();
            ResultIterator iterator = tess.getResultIterator();
            int lineIdx = 0;
            if (iterator != null) {
                iterator.begin();
                do {
                    String lineText = iterator.getUTF8Text(TessBaseAPI.PageIteratorLevel.RIL_TEXTLINE);
                    if (lineText != null) {
                        String trimmed = lineText.trim();
                        if (!trimmed.isEmpty()) {
                            lineIdx++;
                            float c = iterator.confidence(TessBaseAPI.PageIteratorLevel.RIL_TEXTLINE);
                            JSObject lineObj = new JSObject();
                            lineObj.put("lineRef", "L" + lineIdx);
                            lineObj.put("text", trimmed);
                            lineObj.put("engine", "tesseract-tel");
                            lineObj.put("script", "Telugu");
                            lineObj.put("confidence", Math.max(0.0, Math.min(1.0, c / 100.0)));
                            int[] coords = iterator.getBoundingBox(TessBaseAPI.PageIteratorLevel.RIL_TEXTLINE);
                            if (coords != null && coords.length == 4) {
                                JSObject bbox = new JSObject();
                                bbox.put("left", coords[0]);
                                bbox.put("top", coords[1]);
                                bbox.put("width", Math.max(0, coords[2] - coords[0]));
                                bbox.put("height", Math.max(0, coords[3] - coords[1]));
                                lineObj.put("bbox", bbox);
                            }
                            linesOut.put(lineObj);
                        }
                    }
                } while (iterator.next(TessBaseAPI.PageIteratorLevel.RIL_TEXTLINE));
                iterator.delete();
            }

            JSObject out = new JSObject();
            out.put("rawText", cleanText);
            out.put("detectedScript", detectScriptLabel(cleanText, "te"));
            out.put("engine", "tesseract-tel");
            out.put("meanConfidence", cleanText.isEmpty() ? 0.0 : meanConf);
            out.put("lines", linesOut);
            return out;
        } finally {
            try {
                tess.recycle();
            } catch (Exception ignored) {
            }
        }
    }

    private JSObject runHybridAutoRecognition(Bitmap bmp) throws Exception {
        JSObject latinRes = runMlKitRecognition(bmp, false, "en");
        JSObject devaRes = runMlKitRecognition(bmp, true, "hi");
        JSObject teRes = null;
        if (isTeluguAssetBundled()) {
            try {
                teRes = runTesseractTelugu(bmp);
            } catch (Exception e) {
                Log.w(TAG, "Telugu auto-pass skipped due to init error");
            }
        }

        String latinTxt = latinRes.optString("rawText", "").trim();
        String devaTxt = devaRes.optString("rawText", "").trim();
        String teTxt = teRes != null ? teRes.optString("rawText", "").trim() : "";

        boolean hasDeva = DEVANAGARI_RE.matcher(devaTxt).find();
        boolean hasTe = TELUGU_RE.matcher(teTxt).find();

        JSArray mergedLines = new JSArray();
        StringBuilder combined = new StringBuilder();
        double confSum = 0.0;
        int confCount = 0;

        if (!latinTxt.isEmpty()) {
            combined.append(latinTxt);
            appendLines(mergedLines, latinRes.optJSONArray("lines"));
            if (latinRes.has("meanConfidence")) {
                confSum += latinRes.getDouble("meanConfidence");
                confCount++;
            }
        }
        if (hasDeva) {
            if (combined.length() > 0) combined.append("\n");
            combined.append(devaTxt);
            appendLines(mergedLines, devaRes.optJSONArray("lines"));
            if (devaRes.has("meanConfidence")) {
                confSum += devaRes.getDouble("meanConfidence");
                confCount++;
            }
        }
        if (hasTe && teRes != null) {
            if (combined.length() > 0) combined.append("\n");
            combined.append(teTxt);
            appendLines(mergedLines, teRes.optJSONArray("lines"));
            if (teRes.has("meanConfidence")) {
                confSum += teRes.getDouble("meanConfidence");
                confCount++;
            }
        }

        String finalRaw = combined.toString().trim();
        JSObject out = new JSObject();
        out.put("rawText", finalRaw);
        out.put("detectedScript", detectScriptLabel(finalRaw, "auto"));
        out.put("engine", "hybrid-mlkit-tesseract");
        if (confCount > 0) {
            out.put("meanConfidence", confSum / confCount);
        } else {
            out.put("meanConfidence", 0.0);
        }
        out.put("lines", mergedLines);
        return out;
    }

    private static void appendLines(JSArray dest, org.json.JSONArray src) {
        if (src == null) return;
        for (int i = 0; i < src.length(); i++) {
            dest.put(src.opt(i));
        }
    }

    private static String detectScriptLabel(String text, String fallbackLang) {
        if (text == null || text.trim().isEmpty()) return "Empty";
        boolean hasTe = TELUGU_RE.matcher(text).find();
        boolean hasHi = DEVANAGARI_RE.matcher(text).find();
        boolean hasEn = LATIN_RE.matcher(text).find();
        int count = (hasTe ? 1 : 0) + (hasHi ? 1 : 0) + (hasEn ? 1 : 0);
        if (count > 1) return "Mixed";
        if (hasTe) return "Telugu";
        if (hasHi) return "Devanagari";
        if (hasEn) return "Latin";
        return fallbackLang;
    }

    private static byte[] decodeDataUrlBytes(String dataUrl) {
        String clean = dataUrl.trim();
        int comma = clean.indexOf(',');
        if (comma >= 0) {
            clean = clean.substring(comma + 1);
        }
        return Base64.decode(clean, Base64.DEFAULT);
    }

    private static Bitmap decodeBoundedBitmap(File file, int maxSide) throws IOException {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        try (FileInputStream fis = new FileInputStream(file)) {
            BitmapFactory.decodeStream(fis, null, bounds);
        }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
            return null;
        }
        int sample = 1;
        int longest = Math.max(bounds.outWidth, bounds.outHeight);
        while (longest / sample > maxSide) {
            sample *= 2;
        }
        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inSampleSize = sample;
        opts.inPreferredConfig = Bitmap.Config.ARGB_8888;
        try (FileInputStream fis = new FileInputStream(file)) {
            return BitmapFactory.decodeStream(fis, null, opts);
        }
    }

    private static JSObject evaluateBitmapQuality(Bitmap bmp, int origW, int origH) {
        JSArray warnings = new JSArray();
        double meanLuma = 0.0;
        double edgeVariance = 0.0;

        if (origW < 480 || origH < 480) {
            warnings.put("LOW_RESOLUTION");
        }

        if (bmp != null && bmp.getWidth() > 4 && bmp.getHeight() > 4) {
            int w = bmp.getWidth();
            int h = bmp.getHeight();
            int stepX = Math.max(1, w / 80);
            int stepY = Math.max(1, h / 80);
            double lumaSum = 0.0;
            double gradSum = 0.0;
            double gradSqSum = 0.0;
            int samples = 0;

            for (int y = stepY; y < h - stepY; y += stepY) {
                for (int x = stepX; x < w - stepX; x += stepX) {
                    int c = bmp.getPixel(x, y);
                    int r = (c >> 16) & 0xFF;
                    int g = (c >> 8) & 0xFF;
                    int b = c & 0xFF;
                    double lum = 0.299 * r + 0.587 * g + 0.114 * b;

                    int cr = bmp.getPixel(x + stepX, y);
                    double lumR = 0.299 * ((cr >> 16) & 0xFF) + 0.587 * ((cr >> 8) & 0xFF) + 0.114 * (cr & 0xFF);
                    int cd = bmp.getPixel(x, y + stepY);
                    double lumD = 0.299 * ((cd >> 16) & 0xFF) + 0.587 * ((cd >> 8) & 0xFF) + 0.114 * (cd & 0xFF);

                    double diff = Math.abs(lum - lumR) + Math.abs(lum - lumD);
                    lumaSum += lum;
                    gradSum += diff;
                    gradSqSum += diff * diff;
                    samples++;
                }
            }
            if (samples > 0) {
                meanLuma = lumaSum / samples;
                double meanGrad = gradSum / samples;
                edgeVariance = (gradSqSum / samples) - (meanGrad * meanGrad);
                if (meanLuma < 52.0) {
                    warnings.put("LOW_LIGHT");
                }
                if (edgeVariance < 120.0) {
                    warnings.put("POSSIBLE_BLUR");
                }
            }
        }

        JSObject out = new JSObject();
        out.put("meanLuminance", Math.round(meanLuma * 10.0) / 10.0);
        out.put("sharpnessScore", Math.round(edgeVariance * 10.0) / 10.0);
        out.put("warnings", warnings);
        return out;
    }

    private static String sha256Hex(byte[] data) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        byte[] digest = md.digest(data);
        StringBuilder sb = new StringBuilder(digest.length * 2);
        for (byte b : digest) {
            sb.append(String.format("%02x", b));
        }
        return sb.toString();
    }

    private static String sanitizeToken(String raw) {
        if (raw == null || raw.trim().isEmpty()) return "HH";
        return raw.trim().replaceAll("[^A-Za-z0-9_-]", "").toUpperCase(Locale.ROOT);
    }

    @Override
    protected void handleOnDestroy() {
        super.handleOnDestroy();
        ocrExecutor.shutdownNow();
    }
}
