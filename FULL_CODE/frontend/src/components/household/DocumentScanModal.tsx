import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Eye,
  FileText,
  History,
  Image as ImageIcon,
  RotateCw,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  DocumentAuditLogOut,
  HouseholdMemberSummaryOut,
  OcrCandidateField,
  OcrLanguageMode,
  ScannedDocumentOut,
  VerifiedObservationOut,
} from '../../types/domain';
import { dataService } from '../../services/data/dataService';
import {
  captureOrSelectDocumentImage,
  deletePrivateDocumentFile,
  loadPrivateDocumentPreview,
  recognizeDocumentOffline,
  savePrivateDocumentImage,
} from '../../services/ocr/offlineOcrService';
import {
  detectDominantScript,
  extractCandidateFieldsFromOcr,
} from '../../utils/ocrFieldExtractor';
import { Button, Card } from '../common';

interface DocumentScanModalProps {
  open: boolean;
  householdId: string;
  members: HouseholdMemberSummaryOut[];
  ashaId: string;
  initialDocument?: ScannedDocumentOut | null;
  onClose: () => void;
  onSaved: () => void;
}

const LANGUAGE_OPTIONS: Array<{ value: OcrLanguageMode; label: string }> = [
  { value: 'auto', label: 'Auto (EN / HI / TE)' },
  { value: 'en', label: 'English (ML Kit)' },
  { value: 'hi', label: 'Hindi / हिन्दी (ML Kit)' },
  { value: 'te', label: 'Telugu / తెలుగు (Tesseract)' },
];

export const DocumentScanModal: React.FC<DocumentScanModalProps> = ({
  open,
  householdId,
  members,
  ashaId,
  initialDocument = null,
  onClose,
  onSaved,
}) => {
  const [selectedMemberId, setSelectedMemberId] = useState<string>(
    initialDocument?.member_id ?? '',
  );
  const [languageMode, setLanguageMode] = useState<OcrLanguageMode>(
    initialDocument?.language_mode ?? 'auto',
  );
  const [rotationDegrees, setRotationDegrees] = useState<number>(0);
  const [activeDoc, setActiveDoc] = useState<ScannedDocumentOut | null>(
    initialDocument,
  );
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [rawText, setRawText] = useState<string>(
    initialDocument?.raw_ocr_text ?? '',
  );
  const [candidates, setCandidates] = useState<OcrCandidateField[]>(() => {
    if (!initialDocument?.candidate_fields_json) return [];
    try {
      const parsed = JSON.parse(initialDocument.candidate_fields_json);
      return Array.isArray(parsed) ? (parsed as OcrCandidateField[]) : [];
    } catch {
      return [];
    }
  });
  const [decisions, setDecisions] = useState<
    Record<string, 'CONFIRMED' | 'CORRECTED' | 'REJECTED' | 'UNVERIFIED'>
  >({});
  const [busyStep, setBusyStep] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [auditLogs, setAuditLogs] = useState<DocumentAuditLogOut[]>([]);
  const [showAudit, setShowAudit] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setShowAudit(false);
    setRotationDegrees(0);

    if (initialDocument) {
      setActiveDoc(initialDocument);
      setSelectedMemberId(initialDocument.member_id ?? '');
      setLanguageMode(initialDocument.language_mode);
      setRawText(initialDocument.raw_ocr_text ?? '');
      let parsed: OcrCandidateField[] = [];
      try {
        const raw = JSON.parse(initialDocument.candidate_fields_json);
        if (Array.isArray(raw)) parsed = raw as OcrCandidateField[];
      } catch {
        parsed = [];
      }
      setCandidates(parsed);
      const initDec: Record<string, 'CONFIRMED' | 'CORRECTED' | 'REJECTED' | 'UNVERIFIED'> = {};
      for (const c of parsed) {
        initDec[c.field_id] = c.verification_status;
      }
      setDecisions(initDec);
      void loadPrivateDocumentPreview(initialDocument.image_rel_path).then(setPreviewDataUrl);
      void dataService.getDocumentAuditLog({ documentId: initialDocument.document_id }).then(setAuditLogs);
    } else {
      setActiveDoc(null);
      setPreviewDataUrl(null);
      setRawText('');
      setCandidates([]);
      setDecisions({});
      setAuditLogs([]);
    }
  }, [open, initialDocument]);

  if (!open) return null;

  const qualityWarnings: string[] = (() => {
    if (!activeDoc?.quality_warnings_json) return [];
    try {
      const parsed = JSON.parse(activeDoc.quality_warnings_json);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  })();

  const handleCaptureOrPick = async (source: 'camera' | 'gallery') => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyStep(source === 'camera' ? 'Opening camera...' : 'Selecting image...');
    try {
      const captured = await captureOrSelectDocumentImage(source);
      setBusyStep('Saving private original & checking quality...');
      const savedImg = await savePrivateDocumentImage(captured.dataUrl, householdId);
      const docRecord = await dataService.createScannedDocumentRecord({
        documentId: savedImg.documentId,
        householdId,
        memberId: selectedMemberId || null,
        ashaId,
        imageRelPath: savedImg.privateRelPath,
        imageSha256: savedImg.imageSha256,
        imageWidth: savedImg.width,
        imageHeight: savedImg.height,
        qualityWarnings: savedImg.quality.warnings ?? [],
        languageMode,
      });
      setActiveDoc(docRecord);
      setPreviewDataUrl(captured.dataUrl);
      setRawText('');
      setCandidates([]);
      setDecisions({});
      setRotationDegrees(0);
      setSuccessMsg('Original document stored in private app storage. Tap "Run Offline OCR" to extract.');
      onSaved();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to capture document.');
    } finally {
      setBusyStep(null);
    }
  };

  const handleRunOcr = async () => {
    if (!activeDoc) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyStep('Running offline on-device OCR...');
    try {
      const ocr = await recognizeDocumentOffline(
        activeDoc.image_rel_path,
        languageMode,
        rotationDegrees,
      );
      const extracted = extractCandidateFieldsFromOcr(ocr.rawText, ocr.lines);
      const updated = await dataService.saveDocumentOcrResult({
        documentId: activeDoc.document_id,
        ashaId,
        languageMode,
        detectedScript: ocr.detectedScript,
        ocrEngine: ocr.engine,
        processingStatus: 'ocr_completed',
        rawOcrText: ocr.rawText,
        ocrConfidenceMean: ocr.meanConfidence,
        ocrLatencyMs: ocr.latencyMs,
        candidateFields: extracted,
      });
      setActiveDoc(updated);
      setRawText(ocr.rawText);
      setCandidates(extracted);
      const nextDec: Record<string, 'CONFIRMED' | 'CORRECTED' | 'REJECTED' | 'UNVERIFIED'> = {};
      for (const c of extracted) nextDec[c.field_id] = 'UNVERIFIED';
      setDecisions(nextDec);
      setSuccessMsg(
        extracted.length > 0
          ? `Extracted ${extracted.length} unverified candidate field(s) offline (${ocr.latencyMs} ms). Please review and confirm each value.`
          : 'OCR completed, but no structured clinical values matched. You can review the raw text below.',
      );
      onSaved();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Offline OCR failed.';
      try {
        const failedDoc = await dataService.saveDocumentOcrResult({
          documentId: activeDoc.document_id,
          ashaId,
          languageMode,
          detectedScript: detectDominantScript(rawText),
          ocrEngine: 'error',
          processingStatus: 'ocr_failed',
          rawOcrText: rawText || null,
          ocrConfidenceMean: null,
          ocrLatencyMs: null,
          candidateFields: candidates,
          errorMessage: message,
        });
        setActiveDoc(failedDoc);
      } catch {
        // Ignore secondary persistence error
      }
      setErrorMsg(message);
    } finally {
      setBusyStep(null);
    }
  };

  const handleExtractFromEditedText = async () => {
    if (!activeDoc || !rawText.trim()) return;
    setErrorMsg(null);
    const extracted = extractCandidateFieldsFromOcr(rawText, []);
    const updated = await dataService.saveDocumentOcrResult({
      documentId: activeDoc.document_id,
      ashaId,
      languageMode,
      detectedScript: detectDominantScript(rawText),
      ocrEngine: 'manual_transcript_extract',
      processingStatus: 'ocr_completed',
      rawOcrText: rawText,
      ocrConfidenceMean: null,
      ocrLatencyMs: 0,
      candidateFields: extracted,
    });
    setActiveDoc(updated);
    setCandidates(extracted);
    const nextDec: Record<string, 'CONFIRMED' | 'CORRECTED' | 'REJECTED' | 'UNVERIFIED'> = {};
    for (const c of extracted) nextDec[c.field_id] = 'UNVERIFIED';
    setDecisions(nextDec);
    setSuccessMsg(`Parsed ${extracted.length} unverified candidate field(s) from text.`);
    onSaved();
  };

  const handleValueEdit = (fieldId: string, val: string) => {
    setCandidates((prev) =>
      prev.map((c) => {
        if (c.field_id !== fieldId) return c;
        const edited = val;
        return { ...c, edited_value: edited };
      }),
    );
    const orig = candidates.find((c) => c.field_id === fieldId);
    if (orig && val.trim() !== orig.extracted_value.trim()) {
      setDecisions((prev) => ({ ...prev, [fieldId]: 'CORRECTED' }));
    }
  };

  const handleSaveVerification = async () => {
    if (!activeDoc) return;
    const actionable = candidates
      .filter((c) => {
        const d = decisions[c.field_id];
        return d === 'CONFIRMED' || d === 'CORRECTED' || d === 'REJECTED';
      })
      .map((c) => ({
        field_id: c.field_id,
        decision: decisions[c.field_id] as 'CONFIRMED' | 'CORRECTED' | 'REJECTED',
        verified_value: c.edited_value,
      }));

    if (actionable.length === 0) {
      setErrorMsg(
        'Select Confirm, Correct, or Reject on at least one candidate field before saving.',
      );
      return;
    }

    setBusyStep('Saving human-verified observations & audit log...');
    setErrorMsg(null);
    try {
      const res = await dataService.submitDocumentVerificationDecisions({
        documentId: activeDoc.document_id,
        ashaId,
        decisions: actionable,
      });
      setActiveDoc(res.document);
      const updatedCands = JSON.parse(res.document.candidate_fields_json) as OcrCandidateField[];
      setCandidates(updatedCands);
      const logs = await dataService.getDocumentAuditLog({ documentId: res.document.document_id });
      setAuditLogs(logs);
      setSuccessMsg(
        `Saved ${res.savedObservations.length} verified observation(s) to local SQLite and sync queue. Base register rows remain protected.`,
      );
      onSaved();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save verification.');
    } finally {
      setBusyStep(null);
    }
  };

  const modalNode = (
    <div
      className="ss-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Offline Multilingual Document Scanner"
    >
      <div className="ss-modal ss-modal-lg ss-doc-modal">
        <div className="ss-modal-header">
          <div>
            <h3>Offline Document Scanner & OCR</h3>
            <p className="ss-text-muted ss-text-xs">
              Household {householdId} • English (ML Kit) + Hindi (ML Kit) + Telugu (Tesseract)
            </p>
          </div>
          <button
            type="button"
            className="ss-icon-btn"
            aria-label="Close scanner"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="ss-modal-body">
          <div className="ss-doc-safety-banner">
            <ShieldAlert size={16} />
            <span>
              Human Verification Required: All OCR fields start as <strong>UNVERIFIED</strong>.
              Confidence scores do not guarantee medical accuracy. Base member registers are never overwritten automatically.
            </span>
          </div>

          {errorMsg && (
            <div className="ss-inline-error">
              <AlertTriangle size={15} />
              <span>{errorMsg}</span>
            </div>
          )}
          {successMsg && (
            <div className="ss-inline-success">
              <CheckCircle2 size={15} />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="ss-doc-controls-row">
            <label className="ss-doc-field">
              <span className="ss-text-xs ss-text-muted">Member (Optional)</span>
              <select
                className="ss-select"
                value={selectedMemberId}
                disabled={Boolean(activeDoc)}
                onChange={(e) => setSelectedMemberId(e.target.value)}
              >
                <option value="">Household-level document</option>
                {members.map((m) => (
                  <option key={m.member_id} value={m.member_id}>
                    {m.name} ({m.relation})
                  </option>
                ))}
              </select>
            </label>

            <label className="ss-doc-field">
              <span className="ss-text-xs ss-text-muted">OCR Script Mode</span>
              <select
                className="ss-select"
                value={languageMode}
                onChange={(e) => setLanguageMode(e.target.value as OcrLanguageMode)}
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="ss-doc-actions-row">
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => void handleCaptureOrPick('camera')}
              disabled={Boolean(busyStep)}
            >
              <Camera size={15} /> Capture Photo
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void handleCaptureOrPick('gallery')}
              disabled={Boolean(busyStep)}
            >
              <ImageIcon size={15} /> Select Image
            </Button>
            {activeDoc && (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setRotationDegrees((r) => (r + 90) % 360)}
                  disabled={Boolean(busyStep)}
                >
                  <RotateCw size={15} /> Rotate ({rotationDegrees}°)
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => void handleRunOcr()}
                  disabled={Boolean(busyStep)}
                >
                  <FileText size={15} /> Run Offline OCR
                </Button>
              </>
            )}
          </div>

          {busyStep && (
            <p className="ss-text-xs ss-text-muted" style={{ margin: 0 }}>
              {busyStep}
            </p>
          )}

          {activeDoc && (
            <>
              {qualityWarnings.length > 0 && (
                <div className="ss-doc-quality-warn">
                  <AlertTriangle size={15} />
                  <div>
                    <strong>Image Quality Notice:</strong> {qualityWarnings.join(' • ')}
                  </div>
                </div>
              )}

              {previewDataUrl && (
                <div className="ss-doc-preview-box">
                  <img
                    src={previewDataUrl}
                    alt={`Scanned document ${activeDoc.document_id}`}
                    style={{
                      transform: `rotate(${rotationDegrees}deg)`,
                      maxHeight: 200,
                      maxWidth: '100%',
                      objectFit: 'contain',
                    }}
                  />
                  <span className="ss-text-xs ss-text-muted">
                    Original SHA-256: {activeDoc.image_sha256.slice(0, 14)}… • Status:{' '}
                    {activeDoc.processing_status}
                  </span>
                </div>
              )}

              <div>
                <div className="ss-doc-section-hdr">
                  <span className="ss-text-xs ss-text-muted">
                    Raw Extracted Text (Editable — never auto-translated)
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleExtractFromEditedText()}
                  >
                    Re-extract Candidates
                  </Button>
                </div>
                <textarea
                  className="ss-textarea"
                  rows={3}
                  value={rawText}
                  placeholder="Raw OCR output (English / हिन्दी / తెలుగు) appears here..."
                  onChange={(e) => setRawText(e.target.value)}
                />
              </div>

              <div>
                <div className="ss-doc-section-hdr">
                  <strong>Candidate Fields ({candidates.length})</strong>
                  {activeDoc.ocr_confidence_mean !== null && (
                    <span className="ss-text-xs ss-text-muted">
                      Mean OCR confidence: {Math.round(activeDoc.ocr_confidence_mean * 100)}%
                    </span>
                  )}
                </div>

                {candidates.length === 0 ? (
                  <p className="ss-text-xs ss-text-muted">
                    No structured values detected yet. Run Offline OCR or click Re-extract Candidates.
                  </p>
                ) : (
                  <div className="ss-doc-candidates-list">
                    {candidates.map((cand) => {
                      const currentDecision = decisions[cand.field_id] ?? cand.verification_status;
                      const statusBadgeClass =
                        currentDecision === 'CONFIRMED'
                          ? 'ss-badge-success'
                          : currentDecision === 'CORRECTED'
                            ? 'ss-badge-info'
                            : currentDecision === 'REJECTED'
                              ? 'ss-badge-error'
                              : 'ss-badge-neutral';
                      return (
                        <div key={cand.field_id} className="ss-doc-cand-row">
                          <div className="ss-doc-cand-top">
                            <strong>{cand.field_label}</strong>
                            <span className={`ss-badge ${statusBadgeClass}`}>{currentDecision}</span>
                          </div>

                          <div className="ss-doc-cand-meta">
                            {cand.ocr_confidence !== null && (
                              <span className="ss-text-xs ss-text-muted">
                                Conf: {Math.round(cand.ocr_confidence * 100)}%
                              </span>
                            )}
                            {cand.low_confidence_warning && (
                              <span className="ss-badge ss-badge-p1">Low OCR Confidence</span>
                            )}
                            {cand.line_ref && (
                              <span className="ss-text-xs ss-text-muted">Ref: {cand.line_ref}</span>
                            )}
                          </div>

                          <div className="ss-doc-cand-edit">
                            <input
                              type="text"
                              className="ss-input"
                              aria-label={`Edit ${cand.field_label}`}
                              value={cand.edited_value}
                              onChange={(e) => handleValueEdit(cand.field_id, e.target.value)}
                            />
                            {cand.unit && (
                              <span className="ss-doc-unit-pill">{cand.unit}</span>
                            )}
                          </div>

                          <div className="ss-doc-cand-btns">
                            <Button
                              type="button"
                              size="sm"
                              variant={currentDecision === 'CONFIRMED' ? 'primary' : 'secondary'}
                              className={currentDecision === 'CONFIRMED' ? 'ss-doc-btn--confirm' : ''}
                              onClick={() =>
                                setDecisions((prev) => ({ ...prev, [cand.field_id]: 'CONFIRMED' }))
                              }
                            >
                              <Check size={14} /> Confirm
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant={currentDecision === 'CORRECTED' ? 'primary' : 'secondary'}
                              className={currentDecision === 'CORRECTED' ? 'ss-doc-btn--correct' : ''}
                              onClick={() =>
                                setDecisions((prev) => ({ ...prev, [cand.field_id]: 'CORRECTED' }))
                              }
                            >
                              Correct
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant={currentDecision === 'REJECTED' ? 'primary' : 'secondary'}
                              className={currentDecision === 'REJECTED' ? 'ss-doc-btn--reject' : ''}
                              onClick={() =>
                                setDecisions((prev) => ({ ...prev, [cand.field_id]: 'REJECTED' }))
                              }
                            >
                              Reject
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {auditLogs.length > 0 && (
                <div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setShowAudit((v) => !v)}
                  >
                    <History size={14} /> {showAudit ? 'Hide' : 'Show'} Audit History ({auditLogs.length})
                  </Button>
                  {showAudit && (
                    <ul className="ss-doc-audit-list">
                      {auditLogs.map((log) => (
                        <li key={log.audit_id} className="ss-text-xs">
                          <strong>{log.action}</strong>{' '}
                          {log.field_key ? `[${log.field_key}] ` : ''}
                          {log.new_value ? `-> ${log.new_value} ` : ''}
                          <span className="ss-text-muted">({log.created_at.slice(0, 19).replace('T', ' ')})</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <div className="ss-modal-footer">
          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>
          {activeDoc && candidates.length > 0 && (
            <Button
              type="button"
              variant="primary"
              onClick={() => void handleSaveVerification()}
              disabled={Boolean(busyStep)}
            >
              <CheckCircle2 size={15} /> Save Verified Observations
            </Button>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};

interface ScannedDocumentsCardProps {
  householdId: string;
  ashaId: string;
  documents: ScannedDocumentOut[];
  observations: VerifiedObservationOut[];
  onOpenScanner: (doc?: ScannedDocumentOut | null) => void;
  onChanged: () => void;
  onScheduleFollowupFromObservation?: (obs: VerifiedObservationOut) => Promise<void> | void;
  scheduledSourceIds?: Set<string>;
  schedulingObservationId?: string | null;
}

export const ScannedDocumentsCard: React.FC<ScannedDocumentsCardProps> = ({
  householdId,
  ashaId,
  documents,
  observations,
  onOpenScanner,
  onChanged,
  onScheduleFollowupFromObservation,
  scheduledSourceIds,
  schedulingObservationId,
}) => {
  const handleDeleteDoc = async (doc: ScannedDocumentOut) => {
    await dataService.deleteScannedDocumentRecord({
      documentId: doc.document_id,
      ashaId,
    });
    await deletePrivateDocumentFile(doc.image_rel_path);
    onChanged();
  };

  return (
    <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="ss-doc-section-hdr">
        <div>
          <h3 style={{ fontSize: 17 }}>Scanned Documents & Verified Observations</h3>
          <p className="ss-text-muted ss-text-xs" style={{ marginTop: 2 }}>
            Offline multilingual OCR (EN/HI/TE) for household {householdId}
          </p>
        </div>
        <Button type="button" size="sm" variant="primary" onClick={() => onOpenScanner(null)}>
          <Camera size={14} /> Scan Document
        </Button>
      </div>
      {documents.length === 0 && observations.length === 0 ? (
        <p className="ss-text-muted ss-text-sm">
          No scanned documents yet. Use Scan Document to capture a health card or prescription offline.
        </p>
      ) : (
        <div className="ss-doc-summary-grid">
          {documents.map((doc) => (
            <div key={doc.document_id} className="ss-doc-item-card">
              <div>
                <strong>{doc.document_id}</strong>
                <div className="ss-text-xs ss-text-muted">
                  Script: {doc.detected_script ?? doc.language_mode} • Status:{' '}
                  <span className="ss-badge ss-badge-neutral">{doc.processing_status}</span>
                </div>
              </div>
              <div className="ss-doc-item-actions">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => onOpenScanner(doc)}
                >
                  <Eye size={14} /> Review
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label={`Delete ${doc.document_id}`}
                  onClick={() => void handleDeleteDoc(doc)}
                >
                  <Trash2 size={14} />
                </Button>
              </div>
            </div>
          ))}

          {observations.length > 0 && (
            <div className="ss-verified-obs-list">
              <strong className="ss-text-xs">Human-Verified Observations ({observations.length})</strong>
              {observations.map((obs) => {
                const canSchedule =
                  Boolean(onScheduleFollowupFromObservation) &&
                  (obs.verification_status === 'CONFIRMED' || obs.verification_status === 'CORRECTED');
                const alreadyScheduled = Boolean(scheduledSourceIds?.has(obs.observation_id));
                const isBusy = schedulingObservationId === obs.observation_id;
                return (
                  <div key={obs.observation_id} className="ss-verified-obs-row">
                    <span>
                      <strong>{obs.field_label}:</strong> {obs.verified_value}{' '}
                      {obs.unit ?? ''}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span className="ss-badge ss-badge-soft">
                        {obs.verification_status} • {obs.sync_status}
                      </span>
                      {canSchedule &&
                        (alreadyScheduled ? (
                          <span className="ss-badge ss-badge-neutral">Follow-up Active</span>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={isBusy}
                            onClick={() => void onScheduleFollowupFromObservation?.(obs)}
                          >
                            {isBusy ? 'Scheduling...' : 'Schedule Follow-up'}
                          </Button>
                        ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </Card>
  );
};
