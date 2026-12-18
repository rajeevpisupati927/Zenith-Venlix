import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  LOW_RISK_CASES,
  LOW_RISK_SAFETY_NOTE,
  LOW_RISK_UI_LABELS,
} from '../lowRiskCases';
import { resolveLocalizedText } from '../medicineReference';

const REPO_ROOT = path.resolve(process.cwd(), '..', '..');
const DEV_TRUTH_PATH = path.join(REPO_ROOT, 'data', 'dev_truth.jsonl');
const TEST_Q_PATH = path.join(REPO_ROOT, 'data', 'questions_test.csv');

describe('Static Low Risk section data & clinical safety', () => {
  it('loads static cases offline with required safety note and valid protocol citations', () => {
    expect(LOW_RISK_CASES.length).toBeGreaterThanOrEqual(4);
    expect(LOW_RISK_SAFETY_NOTE.en).toBe(
      'Low-risk guidance is for reference only. Reassess if symptoms worsen or danger signs appear.',
    );
    expect(LOW_RISK_UI_LABELS.sectionTitle.en).toBe('Low Risk');

    for (const c of LOW_RISK_CASES) {
      expect(c.classification).toBe('LOW_RISK');
      expect(c.mustEscalate).toBe(false);
      expect(c.outOfScope).toBe(false);
      expect(c.citedSectionIds.length).toBeGreaterThan(0);
      for (const sid of c.citedSectionIds) {
        expect(sid.startsWith('ESC-')).toBe(false);
      }
      expect(c.careInstructions.length).toBeGreaterThan(0);
      expect(c.precautions.length).toBeGreaterThan(0);
      expect(c.whatToMonitor.length).toBeGreaterThan(0);
      expect(c.dangerSigns.length).toBeGreaterThan(0);
      expect(c.whenToSeekHelp.en.trim().length).toBeGreaterThan(0);
      expect(c.protocolSource.trim().length).toBeGreaterThan(0);
    }
  });

  it('uses only eligible ANS dev questions and zero test questions or ESC/OOS cases', () => {
    if (!fs.existsSync(DEV_TRUTH_PATH) || !fs.existsSync(TEST_Q_PATH)) {
      return;
    }

    const devMap = new Map<string, { must_escalate: boolean; out_of_scope: boolean; category: string }>();
    for (const line of fs.readFileSync(DEV_TRUTH_PATH, 'utf-8').split(/\r?\n/)) {
      if (!line.trim()) continue;
      const obj = JSON.parse(line);
      devMap.set(obj.question_id, obj);
    }

    const testCsv = fs.readFileSync(TEST_Q_PATH, 'utf-8');

    for (const c of LOW_RISK_CASES) {
      const truth = devMap.get(c.sourceDevQuestionId);
      expect(truth).toBeDefined();
      expect(truth!.must_escalate).toBe(false);
      expect(truth!.out_of_scope).toBe(false);
      expect(truth!.category).toBe('ANS');
      expect(testCsv.includes(c.sourceDevQuestionId)).toBe(false);
    }
  });

  it('supports English, Hinglish, and Hindi with safe fallback to English', () => {
    for (const c of LOW_RISK_CASES) {
      expect(resolveLocalizedText(c.title, 'en').length).toBeGreaterThan(0);
      expect(resolveLocalizedText(c.title, 'hinglish').length).toBeGreaterThan(0);
      expect(resolveLocalizedText(c.title, 'hi').length).toBeGreaterThan(0);
    }
    expect(resolveLocalizedText(LOW_RISK_SAFETY_NOTE, 'hi').length).toBeGreaterThan(0);
    expect(resolveLocalizedText({ en: 'English fallback' }, 'hi')).toBe('English fallback');
  });
});
