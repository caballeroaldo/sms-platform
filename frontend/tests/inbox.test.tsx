import { act, fireEvent, render, screen } from '@testing-library/react';
import MessagesPage from '@/app/messages/page';

jest.mock('next/navigation', () => ({
  useSearchParams: () => {
    const { useSyncExternalStore } = jest.requireActual('react');
    const query = useSyncExternalStore(
      (listener: () => void) => {
        window.addEventListener('popstate', listener);
        return () => window.removeEventListener('popstate', listener);
      },
      () => window.location.search,
    );
    return new URLSearchParams(query);
  },
}));
jest.mock('@/lib/components/ProtectedRoute', () => ({ useRequireAuth: jest.fn() }));
jest.mock('@/lib/hooks/useApi', () => ({
  useDebounce: (value: string) => value,
  useConversations: () => ({ data: {
    conversations: ['Alice', 'Bob'].map(name => ({
      client: { id: name.toLowerCase(), firstName: name, lastName: 'Client', phone: '+15555550100' },
      outboundCount: 0, inboundCount: 0,
    })),
    pagination: { total: 2, pages: 1 },
  } }),
}));
jest.mock('@/lib/components/ComposeModal', () => ({ ComposeModal: () => null }));
jest.mock('@/lib/components/ConversationThread', () => ({
  ConversationThread: ({ clientId }: { clientId: string }) => (
    <div><h2>Thread for {clientId}</h2><input aria-label="Message draft" defaultValue="" /></div>
  ),
}));

beforeEach(() => {
  window.history.replaceState(null, '', '/messages?client=alice&filter=all');
  const replaceState = window.history.replaceState.bind(window.history);
  // Next's native-history integration notifies useSearchParams subscribers.
  jest.spyOn(window.history, 'replaceState').mockImplementation((data, unused, url) => {
    replaceState(data, unused, url);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
});
afterEach(() => jest.restoreAllMocks());

it('switches the displayed thread and selection immediately, preserving the URL filters', () => {
  render(<MessagesPage />);
  expect(screen.getByRole('heading', { name: 'Thread for alice' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Bob Client/ }));
  expect(screen.getByRole('heading', { name: 'Thread for bob' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Bob Client/ })).toHaveAttribute('aria-pressed', 'true');
  expect(new URLSearchParams(window.location.search).get('client')).toBe('bob');
  expect(new URLSearchParams(window.location.search).get('filter')).toBe('all');
  fireEvent.click(screen.getByRole('button', { name: /Alice Client/ }));
  expect(screen.getByRole('heading', { name: 'Thread for alice' })).toBeInTheDocument();
});

it('resets the composer on recipient changes and follows URL selection changes', () => {
  render(<MessagesPage />);
  fireEvent.change(screen.getByLabelText('Message draft'), { target: { value: 'For Alice only' } });
  act(() => window.history.replaceState(null, '', '/messages?client=bob'));
  expect(screen.getByRole('heading', { name: 'Thread for bob' })).toBeInTheDocument();
  expect(screen.getByLabelText('Message draft')).toHaveValue('');
});
