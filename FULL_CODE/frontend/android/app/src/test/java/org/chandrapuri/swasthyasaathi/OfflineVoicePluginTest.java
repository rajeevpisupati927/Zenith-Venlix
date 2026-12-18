package org.chandrapuri.swasthyasaathi;

import org.junit.Test;

import static org.junit.Assert.assertEquals;

public class OfflineVoicePluginTest {

    @Test
    public void picksNonEmptyCandidateWhenOtherIsBlank() {
        OfflineVoicePlugin.DualAutoChoice hiOnly = OfflineVoicePlugin.selectDualAutoWinner(
            "गर्भवती महिला को बुखार है", 5, 0.88, "", 0, -1.0, "en-GB"
        );
        assertEquals("hi-IN", hiOnly.locale);
        assertEquals("गर्भवती महिला को बुखार है", hiOnly.transcript);

        OfflineVoicePlugin.DualAutoChoice enOnly = OfflineVoicePlugin.selectDualAutoWinner(
            "", 0, 0.0, "when is third anc checkup due", 6, 0.91, "en-GB"
        );
        assertEquals("en-GB", enOnly.locale);
        assertEquals("when is third anc checkup due", enOnly.transcript);
    }

    @Test
    public void picksHindiWhenHindiConfidenceAndWordsBeatWeakEnglishGuess() {
        OfflineVoicePlugin.DualAutoChoice winner = OfflineVoicePlugin.selectDualAutoWinner(
            "तीसरी तिमाही में ब्लीडिंग हो रही है", 7, 0.86, "this city my", 3, 0.45, "en-GB"
        );
        assertEquals("hi-IN", winner.locale);
    }

    @Test
    public void picksEnglishWhenEnglishConfidenceBeatsLowConfidenceHindiMatch() {
        OfflineVoicePlugin.DualAutoChoice winner = OfflineVoicePlugin.selectDualAutoWinner(
            "फिर मैं", 2, 0.52, "pregnant woman has severe headache", 5, 0.90, "en-GB"
        );
        assertEquals("en-GB", winner.locale);
    }
}
