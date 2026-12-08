import { clientSmsStatus, hasSmsPermission } from '@/lib/consent';
import { StatusBadge } from '@/lib/components/ui/StatusBadge';
import { render, screen } from '@testing-library/react';

it('treats unrecorded permission separately from an opt-out', () => {
  expect(clientSmsStatus({ optedOut: false })).toBe('CONSENT_NEEDED');
  expect(hasSmsPermission({ optedOut: false })).toBe(false);
  expect(clientSmsStatus({ optedOut: false, smsConsentStatus: 'GRANTED' })).toBe('SMS_ENABLED');
  expect(clientSmsStatus({ optedOut: true, smsConsentStatus: 'GRANTED' })).toBe('OPTED_OUT');
  expect(clientSmsStatus({ optedOut: false, smsConsentStatus: 'REVOKED' })).toBe('OPTED_OUT');
});
it.each(['SMS_ENABLED', 'CONSENT_NEEDED', 'OPTED_OUT'])('renders client status %s without delivery language', status => {
  render(<StatusBadge status={status} />);
  expect(screen.getByText(status.replace(/_/g, ' '))).toBeInTheDocument();
  expect(screen.queryByText(/delivered|failed/i)).not.toBeInTheDocument();
});
