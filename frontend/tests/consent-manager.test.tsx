import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ConsentManager } from '@/lib/components/ConsentManager';
import { api } from '@/lib/api';
import type { Client } from '@/lib/types';

jest.mock('@/lib/api', () => ({ api: { getConsents: jest.fn(), recordConsent: jest.fn() } }));
it('records explicit evidence and refreshes permission state without closing the history', async () => {
  const client = { id: 'consent-test', firstName: 'Test', lastName: 'Client', phone: '+15555550100', optedOut: false, smsConsentStatus: 'UNKNOWN' } as Client;
  jest.mocked(api.getConsents).mockResolvedValue({ success: true, data: { client, history: [], page: 1, pages: 0 } });
  jest.mocked(api.recordConsent).mockImplementation(async () => {
    jest.mocked(api.getConsents).mockResolvedValue({ success: true, data: { client: { ...client, smsConsentStatus: 'GRANTED' }, history: [], page: 1, pages: 0 } });
    return { success: true, data: { ...client, smsConsentStatus: 'GRANTED' } };
  });
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={cache}><ConsentManager client={client} onClose={jest.fn()} /></QueryClientProvider>);
  await screen.findAllByText('Not recorded', {}, { timeout: 2000 });
  fireEvent.change(screen.getByLabelText('Collected on'), { target: { value: '2026-12-08T10:00:00' } });
  fireEvent.change(screen.getByLabelText('Evidence or reference'), { target: { value: 'Signed permission record 123.' } });
  fireEvent.click(screen.getByRole('checkbox', { name: /I verified permission/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Record consent' }));
  await waitFor(() => expect(api.recordConsent).toHaveBeenCalledWith('consent-test', expect.objectContaining({ consentType: 'SMS', status: 'GRANTED', source: 'written', confirmed: true, evidence: 'Signed permission record 123.', collectedAt: expect.any(String) })));
  expect(await screen.findByRole('status')).toHaveTextContent('Consent recorded.');
  expect(await screen.findByText('Granted', { exact: true })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Consent history' })).toBeInTheDocument();
  expect(screen.getByRole('checkbox', { name: /I verified permission/ })).not.toBeChecked();
});
