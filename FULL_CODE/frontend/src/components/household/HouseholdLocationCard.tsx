import React, { useState } from 'react';
import { CheckCircle2, Crosshair, Edit3, History, MapPin, ShieldAlert, XCircle } from 'lucide-react';
import { HouseholdLocationAuditOut, HouseholdLocationOut } from '../../types/domain';
import { dataService } from '../../services/data/dataService';
import { captureOfflineDeviceGps } from '../../services/location/offlineLocationService';
import { Button, Card, Input } from '../common';

interface HouseholdLocationCardProps {
  householdId: string;
  ashaId: string;
  canEdit: boolean;
  location: HouseholdLocationOut;
  audit: HouseholdLocationAuditOut[];
  onUpdated: () => void;
}

export const HouseholdLocationCard: React.FC<HouseholdLocationCardProps> = ({
  householdId,
  ashaId,
  canEdit,
  location,
  audit,
  onUpdated,
}) => {
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualLat, setManualLat] = useState(
    location.latitude !== null ? String(location.latitude) : '',
  );
  const [manualLng, setManualLng] = useState(
    location.longitude !== null ? String(location.longitude) : '',
  );
  const [manualReason, setManualReason] = useState('');
  const [showAudit, setShowAudit] = useState(false);

  const handleCaptureGps = async () => {
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const fix = await captureOfflineDeviceGps();
      await dataService.upsertHouseholdLocation({
        householdId,
        ashaId,
        latitude: fix.latitude,
        longitude: fix.longitude,
        accuracyM: fix.accuracy_m,
        captureSource: 'device_gps',
        deviceRef: fix.device_ref,
        verifyImmediately: false,
      });
      setManualLat(String(fix.latitude));
      setManualLng(String(fix.longitude));
      setSuccessMsg(
        `Device GPS captured (±${fix.accuracy_m} m). Review and tap Verify Coordinates to confirm.`,
      );
      onUpdated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to capture device GPS.');
    } finally {
      setBusy(false);
    }
  };

  const handleManualSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const latNum = Number(manualLat);
      const lngNum = Number(manualLng);
      const isCorrection = location.latitude !== null;
      await dataService.upsertHouseholdLocation({
        householdId,
        ashaId,
        latitude: latNum,
        longitude: lngNum,
        accuracyM: null,
        captureSource: isCorrection ? 'manual_correction' : 'manual_entry',
        deviceRef: 'authorized-asha-manual',
        correctionReason: manualReason.trim() || 'Authorized field coordinate entry',
        verifyImmediately: false,
      });
      setManualOpen(false);
      setManualReason('');
      setSuccessMsg('Manual coordinates saved as UNVERIFIED. Confirm Verify Location to trust.');
      onUpdated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save manual coordinates.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyDecision = async (decision: 'VERIFIED' | 'REJECTED') => {
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await dataService.verifyHouseholdLocation({
        householdId,
        ashaId,
        decision,
        reason:
          decision === 'VERIFIED'
            ? 'Verified at household doorstep by assigned ASHA.'
            : 'Coordinates rejected by assigned ASHA.',
      });
      setSuccessMsg(
        decision === 'VERIFIED'
          ? 'Household location verified and queued for sync.'
          : 'Unverified coordinates cleared back to LOCATION_MISSING.',
      );
      onUpdated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Location verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const badgeClass =
    location.verification_status === 'VERIFIED'
      ? 'ss-badge ss-badge-soft'
      : location.verification_status === 'UNVERIFIED'
        ? 'ss-badge ss-badge-p2'
        : 'ss-badge ss-badge-p1';

  return (
    <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="ss-doc-section-hdr">
        <div>
          <h3 style={{ fontSize: 17, display: 'flex', alignItems: 'center', gap: 6 }}>
            <MapPin size={17} /> Household Location (Offline GPS)
          </h3>
          <p className="ss-text-xs ss-text-muted" style={{ marginTop: 2 }}>
            Offline GNSS capture. Coordinates are never fabricated from village names or IDs.
          </p>
        </div>
        <span className={badgeClass}>{location.verification_status}</span>
      </div>

      {location.verification_status === 'LOCATION_MISSING' ? (
        <div className="ss-doc-safety-banner">
          <ShieldAlert size={16} />
          <span>
            <strong>LOCATION_MISSING:</strong> No verified GPS fix saved for household {householdId}.
            Capture on-site GPS or use authorized manual entry.
          </span>
        </div>
      ) : (
        <div className="ss-neu-inset" style={{ padding: 12, fontSize: 13 }}>
          <div>
            <strong>Coordinates:</strong>{' '}
            {location.latitude?.toFixed(6)}, {location.longitude?.toFixed(6)}{' '}
            {location.accuracy_m !== null && (
              <span className="ss-text-muted">(±{location.accuracy_m} m)</span>
            )}
          </div>
          <div className="ss-text-xs ss-text-muted" style={{ marginTop: 4 }}>
            Source: {location.capture_source ?? 'unknown'} • Captured by:{' '}
            {location.captured_by ?? '—'} • Sync: {location.sync_status}
          </div>
          {location.verified_by && location.verified_at && (
            <div className="ss-text-xs ss-text-muted" style={{ marginTop: 2 }}>
              Verified by {location.verified_by} on {location.verified_at.slice(0, 10)}
            </div>
          )}
        </div>
      )}

      {errorMsg && <div className="ss-inline-error">{errorMsg}</div>}
      {successMsg && <div className="ss-inline-success">{successMsg}</div>}

      {canEdit && (
        <div className="ss-doc-actions-row">
          <Button
            type="button"
            size="sm"
            variant="primary"
            disabled={busy}
            onClick={() => void handleCaptureGps()}
          >
            <Crosshair size={14} /> Capture Offline GPS
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => setManualOpen((v) => !v)}
          >
            <Edit3 size={14} /> {location.latitude !== null ? 'Manual Correction' : 'Enter Manually'}
          </Button>
          {location.verification_status === 'UNVERIFIED' && (
            <>
              <Button
                type="button"
                size="sm"
                variant="primary"
                disabled={busy}
                onClick={() => void handleVerifyDecision('VERIFIED')}
              >
                <CheckCircle2 size={14} /> Verify Location
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => void handleVerifyDecision('REJECTED')}
              >
                <XCircle size={14} /> Clear
              </Button>
            </>
          )}
        </div>
      )}

      {manualOpen && canEdit && (
        <form onSubmit={(e) => void handleManualSave(e)} className="ss-neu-inset" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="ss-doc-controls-row">
            <Input
              label="Latitude (-90 to 90)"
              placeholder="e.g. 25.435800"
              value={manualLat}
              onChange={(e) => setManualLat(e.target.value)}
            />
            <Input
              label="Longitude (-180 to 180)"
              placeholder="e.g. 81.846300"
              value={manualLng}
              onChange={(e) => setManualLng(e.target.value)}
            />
          </div>
          <Input
            label={location.latitude !== null ? 'Reason for Authorized Correction (Required)' : 'Notes / Landmark'}
            placeholder="e.g. Recaptured at courtyard gate"
            value={manualReason}
            onChange={(e) => setManualReason(e.target.value)}
          />
          <div className="ss-doc-actions-row">
            <Button type="submit" size="sm" variant="primary" disabled={busy}>
              Save Unverified Coordinates
            </Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => setManualOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {audit.length > 0 && (
        <div>
          <Button type="button" size="sm" variant="ghost" onClick={() => setShowAudit((v) => !v)}>
            <History size={14} /> {showAudit ? 'Hide' : 'Show'} Location Audit ({audit.length})
          </Button>
          {showAudit && (
            <ul className="ss-doc-audit-list">
              {audit.map((a) => (
                <li key={a.audit_id} className="ss-text-xs">
                  <strong>{a.action}</strong> by {a.actor_id} ({a.created_at.slice(0, 19).replace('T', ' ')})
                  {a.reason ? ` — ${a.reason}` : ''}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
};
