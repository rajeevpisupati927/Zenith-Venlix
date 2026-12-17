package org.chandrapuri.swasthyasaathi.ai;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.DataInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import ai.onnxruntime.OrtException;

/**
 * Exact Java port of FULL_CODE/ai/retrieve.py:
 * BM25Okapi (k1=1.5, b=0.75, epsilon=0.25) + rare-token IDF (>3.1) + E5 ONNX dot-product over faiss_vectors.bin.
 */
public final class HybridRetriever {
    public static final class ProtocolSection {
        public final String id;
        public final String groupId;
        public final String groupTitle;
        public final String doc;
        public final String title;
        public final String text;
        public final List<String> localTerms;
        public final String indexText;

        public ProtocolSection(
            String id,
            String groupId,
            String groupTitle,
            String doc,
            String title,
            String text,
            List<String> localTerms,
            String indexText
        ) {
            this.id = id;
            this.groupId = groupId;
            this.groupTitle = groupTitle;
            this.doc = doc;
            this.title = title;
            this.text = text;
            this.localTerms = localTerms;
            this.indexText = indexText;
        }
    }

    public static final class RetrievalResult {
        public final String sectionId;
        public final String sectionTitle;
        public final String text;
        public final double similarity;
        public final double rrfScore;
        public final double bm25Score;
        public final int rank;
        public final ProtocolSection section;

        public RetrievalResult(
            String sectionId,
            String sectionTitle,
            String text,
            double similarity,
            double rrfScore,
            double bm25Score,
            int rank,
            ProtocolSection section
        ) {
            this.sectionId = sectionId;
            this.sectionTitle = sectionTitle;
            this.text = text;
            this.similarity = similarity;
            this.rrfScore = rrfScore;
            this.bm25Score = bm25Score;
            this.rank = rank;
            this.section = section;
        }
    }

    private final List<ProtocolSection> sections;
    private final Map<String, ProtocolSection> byId;
    private final AiNormalizer normalizer;
    private final E5Embedder embedder;
    private final float[][] embeddings;
    private final int dim;

    // BM25Okapi state matching rank_bm25.BM25Okapi defaults (k1=1.5, b=0.75, epsilon=0.25)
    private static final double BM25_K1 = 1.5;
    private static final double BM25_B = 0.75;
    private static final double BM25_EPSILON = 0.25;

    private final List<Map<String, Integer>> docTermFreqs;
    private final int[] docLens;
    private final double avgdl;
    private final Map<String, Double> idf = new HashMap<>();

    public HybridRetriever(
        List<ProtocolSection> sections,
        File faissVectorsBin,
        E5Embedder embedder,
        AiNormalizer normalizer
    ) throws IOException {
        if (sections.isEmpty()) {
            throw new IOException("sections.json is empty");
        }
        this.sections = sections;
        this.byId = new LinkedHashMap<>();
        for (ProtocolSection s : sections) {
            this.byId.put(s.id, s);
        }
        this.embedder = embedder;
        this.normalizer = normalizer;

        int[] meta = new int[2];
        this.embeddings = loadFaissBin(faissVectorsBin, meta);
        if (meta[0] != sections.size()) {
            throw new IOException("FAISS vector count mismatch: " + meta[0] + " vs " + sections.size());
        }
        this.dim = meta[1];

        int nDocs = sections.size();
        this.docTermFreqs = new ArrayList<>(nDocs);
        this.docLens = new int[nDocs];
        Map<String, Integer> docFreq = new HashMap<>();
        long totalLen = 0;

        for (int i = 0; i < nDocs; i++) {
            List<String> toks = normalizer.bmTokens(sections.get(i).indexText);
            docLens[i] = toks.size();
            totalLen += toks.size();
            Map<String, Integer> tf = new HashMap<>();
            for (String t : toks) {
                tf.merge(t, 1, Integer::sum);
            }
            docTermFreqs.add(tf);
            for (String uniq : tf.keySet()) {
                docFreq.merge(uniq, 1, Integer::sum);
            }
        }
        this.avgdl = (double) totalLen / Math.max(1, nDocs);

        double idfSum = 0.0;
        List<String> negIdfTerms = new ArrayList<>();
        for (Map.Entry<String, Integer> e : docFreq.entrySet()) {
            int freq = e.getValue();
            double score = Math.log(nDocs - freq + 0.5) - Math.log(freq + 0.5);
            idf.put(e.getKey(), score);
            idfSum += score;
            if (score < 0.0) {
                negIdfTerms.add(e.getKey());
            }
        }
        double avgIdf = docFreq.isEmpty() ? 0.0 : idfSum / docFreq.size();
        double eps = BM25_EPSILON * avgIdf;
        for (String term : negIdfTerms) {
            idf.put(term, eps);
        }
    }

    public static List<ProtocolSection> loadSections(JSONArray arr) throws JSONException {
        List<ProtocolSection> list = new ArrayList<>(arr.length());
        for (int i = 0; i < arr.length(); i++) {
            JSONObject obj = arr.getJSONObject(i);
            JSONArray ltArr = obj.optJSONArray("local_terms");
            List<String> lt = new ArrayList<>();
            if (ltArr != null) {
                for (int j = 0; j < ltArr.length(); j++) {
                    lt.add(ltArr.getString(j));
                }
            }
            list.add(new ProtocolSection(
                obj.getString("id"),
                obj.optString("group_id", ""),
                obj.optString("group_title", ""),
                obj.optString("doc", ""),
                obj.optString("title", ""),
                obj.optString("text", ""),
                lt,
                obj.optString("index_text", "")
            ));
        }
        return list;
    }

    private static float[][] loadFaissBin(File file, int[] outMeta) throws IOException {
        try (DataInputStream in = new DataInputStream(new BufferedInputStream(new FileInputStream(file), 32768))) {
            byte[] header = new byte[12];
            in.readFully(header);
            ByteBuffer hb = ByteBuffer.wrap(header).order(ByteOrder.LITTLE_ENDIAN);
            byte[] magic = new byte[4];
            hb.get(magic);
            if (!"FAIP".equals(new String(magic, StandardCharsets.US_ASCII))) {
                throw new IOException("Invalid faiss_vectors.bin magic header");
            }
            int ntotal = hb.getInt();
            int dim = hb.getInt();
            outMeta[0] = ntotal;
            outMeta[1] = dim;

            byte[] rowBytes = new byte[dim * 4];
            ByteBuffer rb = ByteBuffer.wrap(rowBytes).order(ByteOrder.LITTLE_ENDIAN);
            float[][] mat = new float[ntotal][dim];
            for (int i = 0; i < ntotal; i++) {
                in.readFully(rowBytes);
                rb.rewind();
                for (int d = 0; d < dim; d++) {
                    mat[i][d] = rb.getFloat();
                }
            }
            return mat;
        }
    }

    public Map<String, ProtocolSection> getById() {
        return byId;
    }

    private double[] bm25Scores(List<String> queryTokens) {
        int n = sections.size();
        double[] scores = new double[n];
        for (String q : queryTokens) {
            Double qIdf = idf.get(q);
            if (qIdf == null) continue;
            double termIdf = qIdf;
            for (int i = 0; i < n; i++) {
                Integer qFreq = docTermFreqs.get(i).get(q);
                if (qFreq == null || qFreq == 0) continue;
                double denom = qFreq + BM25_K1 * (1.0 - BM25_B + BM25_B * docLens[i] / avgdl);
                scores[i] += termIdf * (qFreq * (BM25_K1 + 1.0) / denom);
            }
        }
        return scores;
    }

    public List<RetrievalResult> search(String question, int k) throws OrtException {
        String rawQ = question == null ? "" : question.trim();
        if (rawQ.isEmpty()) return List.of();

        String q = normalizer.expand(rawQ);
        int nSecs = sections.size();

        double[] bm = bm25Scores(normalizer.bmTokens(q));
        double bmMax = 0.0;
        for (double v : bm) if (v > bmMax) bmMax = v;
        double[] bmNorm = new double[nSecs];
        if (bmMax > 0.0) {
            for (int i = 0; i < nSecs; i++) bmNorm[i] = bm[i] / bmMax;
        }

        List<String> rawToks = normalizer.bmTokens(rawQ);
        List<String> rareToks = new ArrayList<>();
        for (String t : rawToks) {
            Double v = idf.get(t);
            if (v != null && v > 3.1) rareToks.add(t);
        }
        double[] rareNorm = new double[nSecs];
        if (!rareToks.isEmpty()) {
            double[] bmRare = bm25Scores(rareToks);
            double rareMax = 0.0;
            for (double v : bmRare) if (v > rareMax) rareMax = v;
            if (rareMax > 0.0) {
                for (int i = 0; i < nSecs; i++) rareNorm[i] = bmRare[i] / rareMax;
            }
        }

        float[] qVec = embedder.embedQuery(q);
        if (qVec.length != dim) {
            throw new IllegalStateException("Embedding dim mismatch: " + qVec.length + " vs " + dim);
        }

        double[] cosVec = new double[nSecs];
        double cmin = Double.POSITIVE_INFINITY;
        double cmax = Double.NEGATIVE_INFINITY;
        for (int i = 0; i < nSecs; i++) {
            double dot = 0.0;
            float[] row = embeddings[i];
            for (int d = 0; d < dim; d++) {
                dot += (double) qVec[d] * (double) row[d];
            }
            cosVec[i] = dot;
            if (dot < cmin) cmin = dot;
            if (dot > cmax) cmax = dot;
        }

        double[] cosNorm = new double[nSecs];
        if (cmax > cmin) {
            double denom = cmax - cmin + 1e-9;
            for (int i = 0; i < nSecs; i++) {
                cosNorm[i] = (cosVec[i] - cmin) / denom;
            }
        }

        double[] fused = new double[nSecs];
        List<Integer> ordered = new ArrayList<>(nSecs);
        for (int i = 0; i < nSecs; i++) {
            fused[i] = 0.65 * bmNorm[i] + 0.35 * cosNorm[i] + 0.25 * rareNorm[i];
            ordered.add(i);
        }

        ordered.sort((a, b) -> {
            int cmp = Double.compare(fused[b], fused[a]);
            if (cmp != 0) return cmp;
            cmp = Double.compare(cosVec[b], cosVec[a]);
            if (cmp != 0) return cmp;
            return Integer.compare(a, b);
        });

        List<RetrievalResult> results = new ArrayList<>();
        Set<String> seenIds = new LinkedHashSet<>();
        for (int idx : ordered) {
            ProtocolSection sec = sections.get(idx);
            if (!seenIds.add(sec.id)) continue;
            results.add(new RetrievalResult(
                sec.id,
                sec.title,
                sec.text,
                Math.round(cosVec[idx] * 1_000_000.0) / 1_000_000.0,
                Math.round(fused[idx] * 1_000_000.0) / 1_000_000.0,
                Math.round(bm[idx] * 1_000_000.0) / 1_000_000.0,
                results.size() + 1,
                sec
            ));
            if (results.size() >= k) break;
        }
        return results;
    }
}
