import React from 'react';
import { AlertTriangle, Clock, CalendarCheck, CalendarClock } from 'lucide-react';
import { VisitPriority, VisitStatus } from '../../types/domain';

export const PriorityBadge: React.FC<{ priority: VisitPriority | number; highRisk?: boolean }> = ({
  priority,
  highRisk,
}) => {
  if (priority === 1) {
    return (
      <span className="ss-badge ss-badge-p1">
        <AlertTriangle size={12} />
        {highRisk ? 'P1 · High Risk' : 'P1 · Urgent'}
      </span>
    );
  }
  if (priority === 2) {
    return <span className="ss-badge ss-badge-p2">P2 · Routine Due</span>;
  }
  return <span className="ss-badge ss-badge-p3">P3 · This Week</span>;
};

export const StatusBadge: React.FC<{ status: VisitStatus | string }> = ({ status }) => {
  if (status === 'overdue') {
    return (
      <span className="ss-badge ss-badge-error">
        <Clock size={12} />
        Overdue
      </span>
    );
  }
  if (status === 'due_today') {
    return (
      <span className="ss-badge ss-badge-warning">
        <CalendarCheck size={12} />
        Due Today
      </span>
    );
  }
  if (status === 'due_this_week') {
    return (
      <span className="ss-badge ss-badge-info">
        <CalendarClock size={12} />
        Due This Week
      </span>
    );
  }
  if (status === 'completed' || status === 'synced' || status === 'resolved') {
    return <span className="ss-badge ss-badge-success">{status}</span>;
  }
  return <span className="ss-badge ss-badge-neutral">{status}</span>;
};
