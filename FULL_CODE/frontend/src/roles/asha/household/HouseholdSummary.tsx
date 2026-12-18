import React from 'react';
import { Camera, MapPin, MessageSquarePlus } from 'lucide-react';
import { HouseholdSummaryOut } from '../../../types/domain';
import { Button, Card, PriorityBadge, TechnicalDetails } from '../../../components/common';

interface HouseholdSummaryProps {
  household: HouseholdSummaryOut;
  referenceDate: string;
  onQuickAddNote: () => void;
  onQuickScan: () => void;
  onQuickLocation: () => void;
}

export const HouseholdSummary: React.FC<HouseholdSummaryProps> = ({
  household,
  referenceDate,
  onQuickAddNote,
  onQuickScan,
  onQuickLocation,
}) => {
  return (
    <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
        <div className="ss-card-title-row">
          <h2 style={{ font: 'var(--text-display)', color: 'var(--text-heading)' }}>
            {household.head_name}
          </h2>
          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 4 }}>
            House {household.house_no} · {household.village} · {household.members_count} members
          </p>
        </div>

        {household.highest_priority && (
          <div className="ss-chips-row">
            <PriorityBadge priority={household.highest_priority} />
          </div>
        )}
      </div>

      {/* 3 Quick Action Icon Buttons */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={onQuickAddNote}
          leftIcon={<MessageSquarePlus size={18} strokeWidth={1.75} />}
          aria-label="Add note"
        >
          Add note
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={onQuickScan}
          leftIcon={<Camera size={18} strokeWidth={1.75} />}
          aria-label="Scan document"
        >
          Scan
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={onQuickLocation}
          leftIcon={<MapPin size={18} strokeWidth={1.75} />}
          aria-label="Household location"
        >
          Location
        </Button>
      </div>

      <TechnicalDetails>
        <div>Household ID: <code>{household.household_id}</code></div>
        <div>Reference date: <code>{referenceDate}</code></div>
        <div>Assigned ASHA: {household.asha_name} (<code>{household.asha_id}</code>)</div>
      </TechnicalDetails>
    </Card>
  );
};
