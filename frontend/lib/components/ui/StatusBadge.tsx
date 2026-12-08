'use client';

interface BadgeProps { status: string; size?: 'sm' | 'md'; }
const statusStyles: Record<string, string> = {
  SMS_ENABLED: 'bg-success-soft text-success', OPTED_OUT: 'bg-danger-soft text-danger', CONSENT_NEEDED: 'bg-warning-soft text-warning',
  DRAFT: 'bg-raised text-secondary', PENDING: 'bg-raised text-secondary',
  SCHEDULED: 'bg-accent-soft text-accent', QUEUED: 'bg-accent-soft text-accent', INBOUND: 'bg-accent-soft text-accent',
  RUNNING: 'bg-warning-soft text-warning',
  COMPLETED: 'bg-success-soft text-success', DELIVERED: 'bg-success-soft text-success',
  CANCELLED: 'bg-danger-soft text-danger', FAILED: 'bg-danger-soft text-danger',
  SENT: 'bg-purple-soft text-purple', NOTIFICATION: 'bg-purple-soft text-purple',
  ONBOARDING: 'bg-accent-soft text-accent', MARKETING: 'bg-pink-soft text-pink',
  TRANSACTIONAL: 'bg-warning-soft text-warning', ALERT: 'bg-danger-soft text-danger',
};
export function StatusBadge({ status, size = 'md' }: BadgeProps) {
  return <span className={`inline-flex items-center rounded-full font-medium ${statusStyles[status] || 'bg-raised text-secondary'} ${size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'}`}>{status.replace(/_/g, ' ')}</span>;
}
export default StatusBadge;
