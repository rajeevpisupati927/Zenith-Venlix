package org.chandrapuri.swasthyasaathi.ai;

import java.io.File;
import java.io.IOException;
import java.nio.LongBuffer;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;

import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtException;
import ai.onnxruntime.OrtSession;

/**
 * Local CPU E5-small ONNX embedder matching FULL_CODE/ai/embedder.py (mean pooling + L2 norm).
 */
public final class E5Embedder implements AutoCloseable {
    private static final int MAX_LEN = 256;

    private final E5Tokenizer tokenizer;
    private final OrtEnvironment env;
    private final OrtSession session;
    private final Set<String> inputNames;
    private final String outputName;
    private final boolean prePooled;
    private final Object lock = new Object();

    private E5Embedder(
        E5Tokenizer tokenizer,
        OrtEnvironment env,
        OrtSession session,
        Set<String> inputNames,
        String outputName,
        boolean prePooled
    ) {
        this.tokenizer = tokenizer;
        this.env = env;
        this.session = session;
        this.inputNames = inputNames;
        this.outputName = outputName;
        this.prePooled = prePooled;
    }

    public static E5Embedder open(File onnxFile, File vocabBinFile, int intraThreads)
        throws IOException, OrtException {
        if (!onnxFile.exists()) {
            throw new IOException("Missing ONNX model file: " + onnxFile.getAbsolutePath());
        }
        if (!vocabBinFile.exists()) {
            throw new IOException("Missing E5 vocab file: " + vocabBinFile.getAbsolutePath());
        }
        E5Tokenizer tok = E5Tokenizer.load(vocabBinFile);
        OrtEnvironment env = OrtEnvironment.getEnvironment();
        OrtSession.SessionOptions opts = new OrtSession.SessionOptions();
        opts.setIntraOpNumThreads(Math.max(1, Math.min(4, intraThreads)));
        OrtSession session = env.createSession(onnxFile.getAbsolutePath(), opts);

        Set<String> inNames = session.getInputNames();
        Map<String, ai.onnxruntime.NodeInfo> outInfo = session.getOutputInfo();
        String outName = null;
        boolean pooled = false;
        if (outInfo.containsKey("last_hidden_state")) {
            outName = "last_hidden_state";
            pooled = false;
        } else if (outInfo.containsKey("token_embeddings")) {
            outName = "token_embeddings";
            pooled = false;
        } else if (outInfo.containsKey("sentence_embedding")) {
            outName = "sentence_embedding";
            pooled = true;
        } else {
            outName = outInfo.keySet().iterator().next();
            pooled = false;
        }
        return new E5Embedder(tok, env, session, inNames, outName, pooled);
    }

    public float[] embedQuery(String query) throws OrtException {
        long[] ids = tokenizer.encodeQuery(query, MAX_LEN);
        long[] mask = new long[ids.length];
        for (int i = 0; i < ids.length; i++) {
            mask[i] = 1L;
        }
        long[] shape = new long[] { 1L, ids.length };

        synchronized (lock) {
            OnnxTensor idsTensor = null;
            OnnxTensor maskTensor = null;
            OnnxTensor typeTensor = null;
            OrtSession.Result result = null;
            try {
                idsTensor = OnnxTensor.createTensor(env, LongBuffer.wrap(ids), shape);
                maskTensor = OnnxTensor.createTensor(env, LongBuffer.wrap(mask), shape);

                Map<String, OnnxTensor> feed = new HashMap<>();
                feed.put("input_ids", idsTensor);
                feed.put("attention_mask", maskTensor);
                if (inputNames.contains("token_type_ids")) {
                    long[] zeros = new long[ids.length];
                    typeTensor = OnnxTensor.createTensor(env, LongBuffer.wrap(zeros), shape);
                    feed.put("token_type_ids", typeTensor);
                }

                result = session.run(feed);
                Object raw = result.get(outputName).get().getValue();
                float[] vec;
                if (prePooled) {
                    float[][] arr = (float[][]) raw;
                    vec = arr[0].clone();
                } else {
                    float[][][] arr = (float[][][]) raw;
                    float[][] seq = arr[0];
                    int seqLen = seq.length;
                    int dim = seq[0].length;
                    vec = new float[dim];
                    float count = Math.max(1.0f, (float) seqLen);
                    for (int t = 0; t < seqLen; t++) {
                        float[] row = seq[t];
                        for (int d = 0; d < dim; d++) {
                            vec[d] += row[d];
                        }
                    }
                    for (int d = 0; d < dim; d++) {
                        vec[d] /= count;
                    }
                }
                double normSq = 0.0;
                for (float v : vec) {
                    normSq += (double) v * (double) v;
                }
                double norm = Math.sqrt(Math.max(1e-12, normSq));
                for (int d = 0; d < vec.length; d++) {
                    vec[d] = (float) (vec[d] / norm);
                }
                return vec;
            } finally {
                if (result != null) result.close();
                if (idsTensor != null) idsTensor.close();
                if (maskTensor != null) maskTensor.close();
                if (typeTensor != null) typeTensor.close();
            }
        }
    }

    @Override
    public void close() {
        synchronized (lock) {
            try {
                session.close();
            } catch (Exception ignored) {
            }
        }
    }
}
