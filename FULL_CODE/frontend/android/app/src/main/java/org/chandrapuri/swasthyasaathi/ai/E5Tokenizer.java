package org.chandrapuri.swasthyasaathi.ai;

import java.io.BufferedInputStream;
import java.io.DataInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Exact SentencePiece Unigram Viterbi tokenizer matching XLM-R / multilingual-e5-small tokenizer.json.
 * Reads pre-exported binary e5_vocab.bin ("E5VB" header + UTF-8 pieces + float32 log-probs).
 */
public final class E5Tokenizer {
    private static final Pattern MULTI_SPACE_RE = Pattern.compile(" {2,}");

    private final int bosId;
    private final int padId;
    private final int eosId;
    private final int unkId;
    private final HashMap<String, Integer> pieceToId;
    private final float[] pieceScores;
    private final int maxPieceLen;

    private E5Tokenizer(
        int bosId,
        int padId,
        int eosId,
        int unkId,
        HashMap<String, Integer> pieceToId,
        float[] pieceScores,
        int maxPieceLen
    ) {
        this.bosId = bosId;
        this.padId = padId;
        this.eosId = eosId;
        this.unkId = unkId;
        this.pieceToId = pieceToId;
        this.pieceScores = pieceScores;
        this.maxPieceLen = maxPieceLen;
    }

    public static E5Tokenizer load(File vocabBinFile) throws IOException {
        try (DataInputStream in = new DataInputStream(new BufferedInputStream(new FileInputStream(vocabBinFile), 65536))) {
            byte[] header = new byte[28];
            in.readFully(header);
            ByteBuffer hb = ByteBuffer.wrap(header).order(ByteOrder.LITTLE_ENDIAN);
            byte[] magic = new byte[4];
            hb.get(magic);
            if (!"E5VB".equals(new String(magic, StandardCharsets.US_ASCII))) {
                throw new IOException("Invalid e5_vocab.bin magic header");
            }
            int version = hb.getInt();
            if (version != 1) {
                throw new IOException("Unsupported e5_vocab.bin version: " + version);
            }
            int bosId = hb.getInt();
            int padId = hb.getInt();
            int eosId = hb.getInt();
            int unkId = hb.getInt();
            int vocabSize = hb.getInt();

            HashMap<String, Integer> map = new HashMap<>((int) (vocabSize / 0.75f) + 16);
            float[] scores = new float[vocabSize];
            int maxLen = 1;

            byte[] entryMeta = new byte[6];
            byte[] strBuf = new byte[512];
            for (int i = 0; i < vocabSize; i++) {
                in.readFully(entryMeta);
                ByteBuffer eb = ByteBuffer.wrap(entryMeta).order(ByteOrder.LITTLE_ENDIAN);
                int byteLen = eb.getShort() & 0xFFFF;
                float score = eb.getFloat();
                scores[i] = score;
                if (byteLen > strBuf.length) {
                    strBuf = new byte[byteLen];
                }
                in.readFully(strBuf, 0, byteLen);
                String piece = new String(strBuf, 0, byteLen, StandardCharsets.UTF_8);
                if (!map.containsKey(piece)) {
                    map.put(piece, i);
                    if (piece.length() > maxLen) {
                        maxLen = piece.length();
                    }
                }
            }
            return new E5Tokenizer(bosId, padId, eosId, unkId, map, scores, maxLen);
        }
    }

    public int getPadId() {
        return padId;
    }

    public long[] encodeQuery(String query, int maxLen) {
        return encode("query: " + (query == null ? "" : query), maxLen);
    }

    public long[] encode(String text, int maxLen) {
        String norm = MULTI_SPACE_RE.matcher(Normalizer.normalize(text == null ? "" : text, Normalizer.Form.NFKC)).replaceAll(" ");
        List<String> chunks = pretokenizeMetaspace(norm);
        List<Integer> bodyIds = new ArrayList<>();
        for (String chunk : chunks) {
            viterbiChunk(chunk, bodyIds);
            if (bodyIds.size() >= maxLen - 2) {
                break;
            }
        }
        int bodyLimit = Math.min(bodyIds.size(), Math.max(0, maxLen - 2));
        long[] ids = new long[bodyLimit + 2];
        ids[0] = bosId;
        for (int i = 0; i < bodyLimit; i++) {
            ids[i + 1] = bodyIds.get(i);
        }
        ids[bodyLimit + 1] = eosId;
        return ids;
    }

    private List<String> pretokenizeMetaspace(String norm) {
        if (norm.isEmpty()) {
            return List.of();
        }
        String transformed = norm.replace(' ', '\u2581');
        if (!transformed.startsWith("\u2581")) {
            transformed = "\u2581" + transformed;
        }
        List<String> chunks = new ArrayList<>();
        int start = 0;
        for (int i = 1; i < transformed.length(); i++) {
            if (transformed.charAt(i) == '\u2581') {
                chunks.add(transformed.substring(start, i));
                start = i;
            }
        }
        chunks.add(transformed.substring(start));
        return chunks;
    }

    private void viterbiChunk(String chunk, List<Integer> out) {
        int n = chunk.length();
        double[] best = new double[n + 1];
        int[] bestLen = new int[n + 1];
        int[] bestId = new int[n + 1];
        Arrays.fill(best, -1e18);
        Arrays.fill(bestId, unkId);
        best[0] = 0.0;

        for (int i = 0; i < n; i++) {
            if (best[i] < -1e17) {
                continue;
            }
            int limit = Math.min(n, i + maxPieceLen);
            boolean matchedAny = false;
            for (int j = i + 1; j <= limit; j++) {
                String sub = chunk.substring(i, j);
                Integer id = pieceToId.get(sub);
                if (id != null) {
                    matchedAny = true;
                    double cand = best[i] + pieceScores[id];
                    if (cand > best[j]) {
                        best[j] = cand;
                        bestLen[j] = j - i;
                        bestId[j] = id;
                    }
                }
            }
            String single = chunk.substring(i, i + 1);
            if (!matchedAny || !pieceToId.containsKey(single)) {
                double cand = best[i] - 1e6;
                if (cand > best[i + 1]) {
                    best[i + 1] = cand;
                    bestLen[i + 1] = 1;
                    bestId[i + 1] = unkId;
                }
            }
        }

        int[] rev = new int[n];
        int count = 0;
        int pos = n;
        while (pos > 0) {
            rev[count++] = bestId[pos];
            pos -= Math.max(1, bestLen[pos]);
        }
        for (int i = count - 1; i >= 0; i--) {
            out.add(rev[i]);
        }
    }
}
