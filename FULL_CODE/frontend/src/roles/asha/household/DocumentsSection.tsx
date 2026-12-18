import React from 'react';
import { FileText } from 'lucide-react';
import { Banner, EmptyState } from '../../../components/common';

export const DocumentsSection: React.FC = () => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Banner variant="info">
        Document scanning and verified clinical card checks are available when the offline OCR module is merged.
      </Banner>
      <EmptyState
        icon={<FileText size={20} strokeWidth={1.75} />}
        title="No scanned documents on this branch"
        description="Scanned BP cards, Hb reports, and ANC documents will appear here in a 2-column grid once connected."
      />
    </div>
  );
};
