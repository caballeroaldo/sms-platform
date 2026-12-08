import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Notifications } from '@/lib/components/Notifications';
import { api, type SiteNotification } from '@/lib/api';
const push = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
jest.mock('@/lib/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'staff-1' } }) }));
jest.mock('@/lib/api', () => ({ api: { getNotifications: jest.fn(), readNotification: jest.fn(), readAllNotifications: jest.fn() } }));
let items: SiteNotification[];
beforeEach(() => {
  jest.clearAllMocks(); items = [];
  (api.getNotifications as jest.Mock).mockImplementation(async () => ({ success: true, data: { items, unreadCount: items.filter(item => !item.readAt).length, nextCursor: null } }));
  (api.readNotification as jest.Mock).mockImplementation(async (id: string) => { items = items.map(item => item.id === id ? { ...item, readAt: new Date().toISOString() } : item); return { success: true }; });
  (api.readAllNotifications as jest.Mock).mockImplementation(async () => { items = items.map(item => ({ ...item, readAt: new Date().toISOString() })); return { success: true }; });
});
const notice = (id: string): SiteNotification => ({ id, title: 'Jane Doe: new message', href: '/messages?client=jane', kind: 'reply', createdAt: new Date().toISOString(), readAt: null });
function mount() { const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); render(<QueryClientProvider client={client}><Notifications /></QueryClientProvider>); return client; }
it('shows persistent unread alerts without replaying old popup notifications', async () => {
  items = [notice('old')]; mount();
  fireEvent.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }));
  expect(screen.getByText('Jane Doe: new message')).toBeInTheDocument(); expect(screen.queryByRole('status')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Mark all read' }));
  await screen.findByRole('button', { name: 'Notifications, 0 unread' }); expect(api.readAllNotifications).toHaveBeenCalledTimes(1);
});
it('shows a new reply popup on any page and keeps it after dismissal', async () => {
  const client = mount(); await screen.findByRole('button', { name: 'Notifications, 0 unread' }); await waitFor(() => expect(api.getNotifications).toHaveBeenCalled());
  items = [notice('new')]; await client.invalidateQueries({ queryKey: ['notifications', 'staff-1'] });
  expect(await screen.findByRole('status')).toHaveTextContent('Jane Doe: new message');
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss popup' })); expect(screen.queryByRole('status')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Notifications, 1 unread' }));
  fireEvent.click(screen.getByRole('button', { name: /Unread: Jane Doe/ }));
  await waitFor(() => expect(api.readNotification).toHaveBeenCalledWith('new')); expect(push).toHaveBeenCalledWith('/messages?client=jane');
});
it('reports notification fetch failures', async () => {
  (api.getNotifications as jest.Mock).mockResolvedValue({ success: false, error: 'Notifications unavailable' }); mount();
  fireEvent.click(screen.getByRole('button', { name: 'Notifications, 0 unread' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Notifications unavailable');
});
