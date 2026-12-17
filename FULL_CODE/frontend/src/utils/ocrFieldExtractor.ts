import type { OcrCandidateField, OcrLineResult } from '../types/domain';

const DEVANAGARI_DIGITS: Record<string, string> = {
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9',
};

const TELUGU_DIGITS: Record<string, string> = {
  '౦': '0',
  '౧': '1',
  '౨': '2',
  '౩': '3',
  '౪': '4',
  '౫': '5',
  '౬': '6',
  '౭': '7',
  '౮': '8',
  '౯': '9',
};

/**
 * Normalizes Devanagari and Telugu native numerals into ASCII digits strictly for
 * structured numeric parsing while preserving the original extracted script text separately.
 */
export function normalizeMultilingualDigits(input: string): string {
  return input
    .replace(/[०-९]/g, (ch) => DEVANAGARI_DIGITS[ch] ?? ch)
    .replace(/[౦-౯]/g, (ch) => TELUGU_DIGITS[ch] ?? ch);
}

/**
 * Detects the dominant script present in a text sample cleanly.
 */
export function detectDominantScript(text: string): 'telugu' | 'devanagari' | 'latin' | 'mixed' | 'unknown' {
  if (!text || !text.trim()) return 'unknown';
  const teCount = (text.match(/[\u0C00-\u0C7F]/g) ?? []).length;
  const hiCount = (text.match(/[\u0900-\u097F]/g) ?? []).length;
  const enCount = (text.match(/[A-Za-z0-9]/g) ?? []).length;

  const nonZero = [teCount > 0, hiCount > 0, enCount > 0].filter(Boolean).length;
  if (nonZero === 0) return 'unknown';
  if (nonZero > 1 && Math.max(teCount, hiCount) >= 3 && enCount >= 3) {
    return 'mixed';
  }
  if (teCount >= hiCount && teCount >= enCount) return 'telugu';
  if (hiCount >= teCount && hiCount >= enCount) return 'devanagari';
  return 'latin';
}

interface CandidateSeed {
  field_key: string;
  field_label: string;
  extracted_value: string;
  unit: string | null;
  script: string;
  ocr_confidence: number | null;
  line_ref: string | null;
  bbox_json: string | null;
}

/**
 * Extracts deterministic candidate clinical/register fields from raw multilingual OCR lines.
 * Rules:
 * - No LLM, no network calls, no silent translation.
 * - Every returned field strictly starts as `verification_status: 'UNVERIFIED'`.
 * - Flags `low_confidence_warning: true` when OCR confidence < 0.72 (when confidence is reported).
 */
export function extractCandidateFieldsFromOcr(
  rawText: string,
  lines: OcrLineResult[] = []
): OcrCandidateField[] {
  const effectiveLines: OcrLineResult[] =
    lines.length > 0
      ? lines
      : rawText
          .split(/\r?\n/)
          .map((t, idx) => ({
            lineRef: `L${idx + 1}`,
            text: t.trim(),
            engine: 'unknown',
            script: detectDominantScript(t),
            confidence: null,
            bbox: null,
          }))
          .filter((l) => l.text.length > 0);

  const seenKeys = new Set<string>();
  const seeds: CandidateSeed[] = [];

  const pushSeed = (seed: CandidateSeed) => {
    const dedupKey = `${seed.field_key}::${seed.extracted_value.toLowerCase()}`;
    if (seenKeys.has(dedupKey)) return;
    seenKeys.add(dedupKey);
    seeds.push(seed);
  };

  for (const line of effectiveLines) {
    const original = line.text.trim();
    if (!original) continue;
    const norm = normalizeMultilingualDigits(original).replace(/[\u200C\u200D]/g, '');
    const bboxJson = line.bbox ? JSON.stringify(line.bbox) : null;
    const lineScript = line.script || detectDominantScript(original);

    // 1. Blood Pressure (BP / रक्तचाप / బీపీ): 120/80 or 140 / 90
    const bpMatch =
      norm.match(/(?:\bBP\b|B\.P\.|Blood\s*Pressure|रक्तचाप|बीपी|బీపీ|రక్తపోటు)\s*[:=\-]?\s*(\d{2,3}\s*\/\s*\d{2,3})/i) ??
      norm.match(/\b(1?\d{2}\s*\/\s*[4-9]\d|1?\d{2}\s*\/\s*1\d{2})\b(?:\s*mmHg)?/i);
    if (bpMatch?.[1]) {
      const compactBp = bpMatch[1].replace(/\s+/g, '');
      const [sysStr, diaStr] = compactBp.split('/');
      const sys = Number(sysStr);
      const dia = Number(diaStr);
      if (sys >= 60 && sys <= 260 && dia >= 30 && dia <= 160) {
        pushSeed({
          field_key: 'blood_pressure',
          field_label: 'Blood Pressure (BP)',
          extracted_value: compactBp,
          unit: 'mmHg',
          script: lineScript,
          ocr_confidence: line.confidence,
          line_ref: line.lineRef,
          bbox_json: bboxJson,
        });
      }
    }

    // 2. Haemoglobin (Hb / हीमोग्लोबिन / హెచ్‌బి / హెచ్ బి / రక్తహీనత): e.g. Hb 10.4 g/dL
    const hbMatch = norm.match(
      /(?:\bHb\b|Hgb|Hemoglobin|Haemoglobin|हीमोग्लोबिन|एचबी|హెచ్\s*బి|హిమోగ్లోబిన్)\s*[:=\-]?\s*(\d{1,2}(?:\.\d{1,2})?)/i
    );
    if (hbMatch?.[1]) {
      const val = Number(hbMatch[1]);
      if (val >= 2 && val <= 22) {
        pushSeed({
          field_key: 'haemoglobin_gdl',
          field_label: 'Haemoglobin (Hb)',
          extracted_value: hbMatch[1],
          unit: 'g/dL',
          script: lineScript,
          ocr_confidence: line.confidence,
          line_ref: line.lineRef,
          bbox_json: bboxJson,
        });
      }
    }

    // 3. Random Blood Sugar (RBS / शुगर / షుగర్)
    const rbsMatch = norm.match(
      /(?:\bRBS\b|\bFBS\b|\bPPBS\b|Sugar|Blood\s*Sugar|Glucose|शुगर|रक्त\s*शर्करा|షుగర్|బ్లడ్\s*షుగర్)\s*[:=\-]?\s*(\d{2,3}(?:\.\d{1})?)/i
    );
    if (rbsMatch?.[1]) {
      const val = Number(rbsMatch[1]);
      if (val >= 30 && val <= 700) {
        pushSeed({
          field_key: 'blood_sugar_mgdl',
          field_label: 'Blood Sugar (RBS)',
          extracted_value: rbsMatch[1],
          unit: 'mg/dL',
          script: lineScript,
          ocr_confidence: line.confidence,
          line_ref: line.lineRef,
          bbox_json: bboxJson,
        });
      }
    }

    // 4. MUAC (cm)
    const muacMatch = norm.match(
      /(?:\bMUAC\b|Mid\s*Upper\s*Arm|मध्य\s*ऊपरी\s*बांह|ముయాక్|చేతి\s*కొలత)\s*[:=\-]?\s*(\d{1,2}(?:\.\d{1,2})?)\s*(?:cm|सेमी|సెం\.మీ)?/i
    );
    if (muacMatch?.[1]) {
      const val = Number(muacMatch[1]);
      if (val >= 5 && val <= 45) {
        pushSeed({
          field_key: 'muac_cm',
          field_label: 'MUAC',
          extracted_value: muacMatch[1],
          unit: 'cm',
          script: lineScript,
          ocr_confidence: line.confidence,
          line_ref: line.lineRef,
          bbox_json: bboxJson,
        });
      }
    }

    // 5. Weight (kg / वजन / బరువు)
    const weightMatch = norm.match(
      /(?:\bWt\b|Weight|वजन|भार|బరువు)\s*[:=\-]?\s*(\d{1,3}(?:\.\d{1,2})?)\s*(?:kg|किलो|కిలో)?/i
    );
    if (weightMatch?.[1]) {
      const val = Number(weightMatch[1]);
      if (val >= 1 && val <= 200) {
        pushSeed({
          field_key: 'weight_kg',
          field_label: 'Weight',
          extracted_value: weightMatch[1],
          unit: 'kg',
          script: lineScript,
          ocr_confidence: line.confidence,
          line_ref: line.lineRef,
          bbox_json: bboxJson,
        });
      }
    }

    // 6. Visit / Document Date (YYYY-MM-DD or DD/MM/YYYY or DD-MM-YYYY)
    const isoDate = norm.match(/\b(20\d{2}[-/](?:0?[1-9]|1[0-2])[-/](?:0?[1-9]|[12]\d|3[01]))\b/);
    const dmyDate = norm.match(/\b((?:0?[1-9]|[12]\d|3[01])[-/](?:0?[1-9]|1[0-2])[-/](?:20\d{2}))\b/);
    const rawDate = isoDate?.[1] ?? dmyDate?.[1] ?? null;
    if (rawDate) {
      let normalizedIso = rawDate;
      if (dmyDate && !isoDate) {
        const parts = rawDate.split(/[-/]/);
        if (parts.length === 3) {
          normalizedIso = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }
      } else {
        normalizedIso = rawDate.replace(/\//g, '-');
      }
      pushSeed({
        field_key: 'document_date',
        field_label: 'Document / Checkup Date',
        extracted_value: normalizedIso,
        unit: null,
        script: lineScript,
        ocr_confidence: line.confidence,
        line_ref: line.lineRef,
        bbox_json: bboxJson,
      });
    }

    // 7. ANC Visit Count
    const ancMatch = norm.match(/(?:\bANC\b|एएनसी|ఏఎన్‌సీ)\s*(?:Visit|Checkup|जांच|పరీక్ష)?\s*[:=\-#]?\s*(\d{1})\b/i);
    if (ancMatch?.[1]) {
      pushSeed({
        field_key: 'anc_visit_number',
        field_label: 'ANC Visit Number',
        extracted_value: ancMatch[1],
        unit: null,
        script: lineScript,
        ocr_confidence: line.confidence,
        line_ref: line.lineRef,
        bbox_json: bboxJson,
      });
    }

    // 8. Patient / Member Name cue (keep original script verbatim!)
    const nameMatch = original.match(
      /(?:Patient\s*Name|Name|रोगी\s*का\s*नाम|नाम|రోగి\s*పేరు|పేరు)\s*[:=\-]\s*(.+)$/i
    );
    if (nameMatch?.[1] && nameMatch[1].trim().length >= 2) {
      pushSeed({
        field_key: 'patient_name_text',
        field_label: 'Patient / Member Name (as written)',
        extracted_value: nameMatch[1].trim(),
        unit: null,
        script: lineScript,
        ocr_confidence: line.confidence,
        line_ref: line.lineRef,
        bbox_json: bboxJson,
      });
    }
  }

  return seeds.map((seed, index) => ({
    field_id: `cand_${index + 1}_${seed.field_key}`,
    field_key: seed.field_key,
    field_label: seed.field_label,
    extracted_value: seed.extracted_value,
    edited_value: seed.extracted_value,
    unit: seed.unit,
    script: seed.script,
    ocr_confidence: seed.ocr_confidence,
    line_ref: seed.line_ref,
    bbox_json: seed.bbox_json,
    verification_status: 'UNVERIFIED',
    low_confidence_warning:
      seed.ocr_confidence !== null && seed.ocr_confidence < 0.72,
  }));
}
