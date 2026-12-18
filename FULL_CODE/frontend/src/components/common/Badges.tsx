import React from 'react';
import { VisitPriority, VisitStatus } from '../../types/domain';
import { humanize, t } from '../../i18n/strings';
import { formatSince } from '../../utils/formatDate';
import { getOperationalDateIso } from '../../utils/operationalDate';
import { StatusChip, StatusChipVariant } from './StatusChip';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const PriorityBadge: React.FC<{ priority: VisitPriority | number; highRisk?: boolean }> = ({
  priority,
}) => {
  if (priority === 1) {
    return <StatusChip variant="danger">{t('status.urgent')}</StatusChip>;
  }
  if (priority === 2) {
    return <StatusChip variant="warn">{t('status.due')}</StatusChip>;
  }
  return <StatusChip variant="neutral">{t('status.thisWeek')}</StatusChip>;
};

export const StatusBadge: React.FC<{
  status: VisitStatus | string;
  dueDate?: string | null;
  operationalDate?: string;
}> = ({ status, dueDate, operationalDate }) => {
  const opIso = operationalDate ?? getOperationalDateIso();
  const hasIsoDueDate = Boolean(dueDate && ISO_DATE_RE.test(dueDate.trim()));
  const cleanDue = hasIsoDueDate ? dueDate!.trim() : null;

  if (status === 'completed' || status === 'done' || status === 'resolved') {
    return <StatusChip variant="success">{t('status.done')}</StatusChip>;
  }

  if (status === 'overdue') {
    const label = cleanDue
      ? t('status.overdueSince', { since: formatSince(cleanDue) })
      : t('status.overdue');
    return <StatusChip variant="danger">{label}</StatusChip>;
  }

  if (status === 'due_today') {
    const isBeforeToday = Boolean(cleanDue && cleanDue < opIso);
    const label = isBeforeToday
      ? t('status.dueNowSince', { since: formatSince(cleanDue!) })
      : t('status.dueNow');
    return <StatusChip variant="warn">{label}</StatusChip>;
  }

  if (status === 'due_this_week') {
    return <StatusChip variant="neutral">{t('status.thisWeek')}</StatusChip>;
  }

  let variant: StatusChipVariant = 'neutral';
  if (status === 'synced') variant = 'success';
  else if (status === 'pending_sync' || status === 'conflict') variant = 'warn';

  return <StatusChip variant={variant}>{humanize(status)}</StatusChip>;
};
