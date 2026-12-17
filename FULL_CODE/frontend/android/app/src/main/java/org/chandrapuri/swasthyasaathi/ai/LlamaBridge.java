package org.chandrapuri.swasthyasaathi.ai;

import java.io.File;
import java.nio.charset.StandardCharsets;

/**
 * JNI bridge to statically linked llama.cpp runtime (libswasthya_llama.so).
 */
public final class LlamaBridge {
    private static volatile boolean libraryLoaded = false;
    private static volatile String libraryLoadError = null;

    static {
        try {
            System.loadLibrary("swasthya_llama");
            libraryLoaded = true;
        } catch (Throwable t) {
            libraryLoaded = false;
            libraryLoadError = t.getClass().getSimpleName() + ": " + t.getMessage();
        }
    }

    private long handle = 0L;
    private final Object lock = new Object();

    public static boolean isLibraryLoaded() {
        return libraryLoaded;
    }

    public static String getLibraryLoadError() {
        return libraryLoadError;
    }

    public static String systemInfo() {
        if (!libraryLoaded) {
            return "unloaded: " + libraryLoadError;
        }
        return nativeSystemInfo();
    }

    public void open(File modelFile, int nCtx, int nThreads) {
        if (!libraryLoaded) {
            throw new IllegalStateException("Native llama JNI library unavailable: " + libraryLoadError);
        }
        if (modelFile == null || !modelFile.exists()) {
            throw new IllegalStateException("Missing Qwen GGUF file at " + modelFile);
        }
        synchronized (lock) {
            closeLocked();
            long ptr = nativeInit(modelFile.getAbsolutePath(), nCtx, nThreads);
            if (ptr == 0L) {
                throw new IllegalStateException("nativeInit returned null handle for " + modelFile.getName());
            }
            handle = ptr;
        }
    }

    public boolean isOpen() {
        synchronized (lock) {
            return handle != 0L;
        }
    }

    public String generate(String systemPrompt, String userPrompt, int maxTokens) {
        synchronized (lock) {
            if (handle == 0L) {
                throw new IllegalStateException("Qwen model is not loaded");
            }
            byte[] raw = nativeGenerate(handle, systemPrompt, userPrompt, maxTokens);
            return raw == null ? "" : new String(raw, StandardCharsets.UTF_8);
        }
    }

    public void close() {
        synchronized (lock) {
            closeLocked();
        }
    }

    private void closeLocked() {
        if (handle != 0L && libraryLoaded) {
            nativeFree(handle);
        }
        handle = 0L;
    }

    private static native long nativeInit(String modelPath, int nCtx, int nThreads);

    private static native byte[] nativeGenerate(long handle, String systemPrompt, String userPrompt, int maxTokens);

    private static native void nativeFree(long handle);

    private static native String nativeSystemInfo();
}
