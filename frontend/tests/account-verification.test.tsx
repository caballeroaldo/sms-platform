import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AccountPage from '@/app/account/page';
import { api } from '@/lib/api';
jest.mock('next/navigation', () => ({ useRouter: () => ({ replace: jest.fn() }) }));
jest.mock('@/lib/components/ProtectedRoute', () => ({ useRequireAuth: jest.fn() }));
jest.mock('@/lib/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'admin', email: 'admin@example.test', role: 'ADMIN' } }) }));
jest.mock('@/lib/api', () => ({ api: { getStaff: jest.fn(), verifyAdminPassword: jest.fn(), createRecovery: jest.fn() } }));
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(api.getStaff).mockResolvedValue({ success: true, data: [{ id: 'test-staff', email: 'staff@example.test', role: 'USER', disabledAt: null, createdAt: '2026-12-08T00:00:00Z' }] });
  jest.mocked(api.verifyAdminPassword).mockResolvedValue({ success: true });
  jest.mocked(api.createRecovery).mockResolvedValue({ success: true, data: { url: 'http://localhost:3000/reset-password#token=test-only', expiresInMinutes: 30 } });
});
async function setup() {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={cache}><AccountPage /></QueryClientProvider>);
  const action = await screen.findByRole('button', { name: 'Create recovery link' });
  return { action, password: screen.getByLabelText('Your password to manage accounts') };
}
it('requires the explicit verification step, not just a filled password', async () => {
  const { action, password } = await setup();
  expect(action).toBeDisabled();
  fireEvent.change(password, { target: { value: 'test-current-password' } });
  expect(action).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Verify password' }));
  await waitFor(() => expect(action).toBeEnabled());
  expect(api.verifyAdminPassword).toHaveBeenCalledWith('test-current-password');
  expect(screen.getByText('Password verified. Choose an account action below.')).toBeInTheDocument();
  fireEvent.change(password, { target: { value: 'changed-password' } });
  expect(action).toBeDisabled();
});
it('shows a nearby error and leaves controls locked after a wrong password', async () => {
  jest.mocked(api.verifyAdminPassword).mockResolvedValue({ success: false, error: 'Current password is incorrect' });
  const { action, password } = await setup();
  fireEvent.change(password, { target: { value: 'incorrect-test-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Verify password' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Current password is incorrect');
  expect(action).toBeDisabled(); expect(password).toHaveValue('');
});
it('locks controls again and clears the password after an account action', async () => {
  const { action, password } = await setup();
  fireEvent.change(password, { target: { value: 'test-current-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Verify password' }));
  await waitFor(() => expect(action).toBeEnabled());
  fireEvent.click(action);
  await screen.findByLabelText('Private recovery link');
  expect(api.createRecovery).toHaveBeenCalledWith('test-staff', 'test-current-password');
  expect(action).toBeDisabled(); expect(password).toHaveValue('');
  expect(screen.getByRole('button', { name: 'Verify password' })).toBeDisabled();
});
