import { api } from '@/lib/api';

function reply(data: unknown, status = 200) {
  (fetch as jest.Mock).mockResolvedValueOnce({ ok: status < 400, status, json: async () => data });
}
describe('HTTP API client', () => {
  it('preserves CSV text, authentication cookies and its content type', async () => {
    reply({ success: true, data: { created: 1 } });
    const csv = 'First Name,Last Name,Phone\nJane,Doe,+15551234567';
    await api.importClients(csv);
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/clients/import'), expect.objectContaining({ method: 'POST', body: csv, credentials: 'include', headers: { 'Content-Type': 'text/csv' } }));
  });
  it('passes authored text and an idempotency key without provider template fields', async () => {
    reply({ success: true, data: { queued: 1, sent: 0, failed: 0 } }, 202);
    const input = { clientIds: ['client-1'], content: 'Your requested message' };
    const result = await api.sendMessage(input, 'stable-request-key');
    expect(result.data?.queued).toBe(1);
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/messages/send-now'), expect.objectContaining({ body: JSON.stringify(input), headers: expect.objectContaining({ 'Idempotency-Key': 'stable-request-key' }) }));
  });
  it('preserves inbound and outbound directions in the merged thread', async () => {
    const messages = [{ id: 'in', content: 'Reply', direction: 'inbound' }, { id: 'out', content: 'Sent', direction: 'outbound' }];
    reply({ success: true, data: messages });
    expect((await api.getClientMessages('id/with slash')).data).toEqual(messages);
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('id%2Fwith%20slash'), expect.anything());
  });
  it('does not turn backend failures into mock success', async () => {
    reply({ success: false, error: 'Provider unavailable' }, 503);
    expect(await api.sendMessage({ clientIds: ['one'], content: 'hello' }, 'stable-request-key')).toEqual({ success: false, error: 'Provider unavailable' });
  });
  it('expires the browser session on authenticated 401 responses', async () => {
    const listener = jest.fn(); window.addEventListener('sms-session-expired', listener);
    reply({ error: 'Session expired' }, 401);
    await api.getNotifications();
    expect(listener).toHaveBeenCalledTimes(1);
    window.removeEventListener('sms-session-expired', listener);
  });
  it('does not expire a session for incorrect login credentials', async () => {
    const listener = jest.fn(); window.addEventListener('sms-session-expired', listener);
    reply({ error: 'Invalid email or password' }, 401);
    expect((await api.login({ email: 'wrong@example.com', password: 'bad' })).success).toBe(false);
    expect(listener).not.toHaveBeenCalled();
    window.removeEventListener('sms-session-expired', listener);
  });
  it('reads notifications and updates read state through authenticated endpoints', async () => {
    reply({ success: true, data: { items: [], unreadCount: 2, nextCursor: null } });
    expect((await api.getNotifications()).data?.unreadCount).toBe(2);
    reply({ success: true }); await api.readNotification('notice');
    expect(fetch).toHaveBeenLastCalledWith(expect.stringContaining('/notifications/notice/read'), expect.objectContaining({ method: 'PATCH', credentials: 'include' }));
  });
});
