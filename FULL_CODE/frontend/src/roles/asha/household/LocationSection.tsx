import React from 'react';
import { MapPin } from 'lucide-react';
import { Banner, EmptyState } from '../../../components/common';

interface LocationSectionProps {
  village: string;
  houseNo: string;
}

export const LocationSection: React.FC<LocationSectionProps> = ({ village, houseNo }) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Banner variant="info">
        GPS capture is pending the offline location module; current records index House {houseNo} in {village}.
      </Banner>
      <EmptyState
        icon={<MapPin size={20} strokeWidth={1.75} />}
        title="No location yet"
        description={`House ${houseNo} · ${village}`}
      />
    </div>
  );
};
