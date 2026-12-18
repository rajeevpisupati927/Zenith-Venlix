package org.chandrapuri.swasthyasaathi.ai;

import static org.junit.Assert.*;

import org.chandrapuri.swasthyasaathi.ai.AnswerEngine.AnswerOutput;
import org.chandrapuri.swasthyasaathi.ai.HybridRetriever.ProtocolSection;
import org.chandrapuri.swasthyasaathi.ai.HybridRetriever.RetrievalResult;
import org.junit.Test;

import java.util.List;

/**
 * Verifies AnswerEngine falls back cleanly to grounded extractive protocol
 * answers when the local Qwen GGUF bridge is unloaded (e.g. low-memory devices).
 */
public class AnswerEngineFallbackTest {
    private static final String FALLBACK =
        "The protocol does not have enough information to answer this safely. "
            + "Please ask the Medical Officer at the PHC (or your ANM) (SCP-1.2, SCP-1.3).";

    @Test
    public void answer_fallsBackToGroundedExtractiveWhenLlmUnloaded() {
        AiNormalizer normalizer = new AiNormalizer();
        LlamaBridge unloadedBridge = new LlamaBridge();
        assertFalse(unloadedBridge.isOpen());

        AnswerEngine engine = new AnswerEngine(normalizer, unloadedBridge, FALLBACK, 2, 400);
        ProtocolSection sec = new ProtocolSection(
            "ANC-1.2",
            "ANC-1",
            "Antenatal Schedule",
            "ANC",
            "When ANC visits happen",
            "3rd ANC check-up is between 28 and 34 weeks. Every pregnant woman needs at least 4 ANC check-ups.",
            List.of("garbhavati", "anc"),
            ""
        );
        RetrievalResult hit = new RetrievalResult(
            sec.id, sec.title, sec.text, 0.91, 0.95, 8.2, 1, sec
        );

        AnswerOutput out = engine.answer("When is the 3rd ANC check-up?", List.of(hit));
        assertFalse(out.insufficient);
        assertFalse(out.usedLlm);
        assertTrue(out.groundedOk);
        assertEquals(List.of("ANC-1.2"), out.sourceIds);
        assertTrue(out.text.contains("28 and 34 weeks"));
        assertTrue(out.text.contains("(ANC-1.2)"));
        assertTrue(out.text.length() <= 400);
    }

    @Test
    public void answer_rejectsEmptySectionHitsSafely() {
        AiNormalizer normalizer = new AiNormalizer();
        AnswerEngine engine = new AnswerEngine(normalizer, null, FALLBACK, 2, 400);
        AnswerOutput out = engine.answer("Any question?", List.of());
        assertTrue(out.insufficient);
        assertFalse(out.groundedOk);
        assertEquals(List.of("SCP-1.3", "SCP-1.2"), out.sourceIds);
    }
}
