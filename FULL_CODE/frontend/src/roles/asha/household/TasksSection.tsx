import React from 'react';
import { BellRing } from 'lucide-react';
import { Banner, EmptyState } from '../../../components/common';

export const TasksSection: React.FC = () => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Banner variant="info">
        Follow-up task scheduling and 9:00 am local reminders are available once the V2 tasks module is connected.
      </Banner>
      <EmptyState
        icon={<BellRing size={20} strokeWidth={1.75} />}
        title="No scheduled follow-up tasks"
        description="Use Notes below to record typed or voice follow-up notes offline."
      />
    </div>
  );
};
