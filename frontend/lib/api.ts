/**
 * SMS Platform - API Client
 * Connects to real backend API
 */

import type {
  Client,
  ClientListResponse,
  CreateClientInput,
  Template,
  CreateTemplateInput,
  Campaign,
  CampaignListResponse,
  CreateCampaignInput,
  Message,
  ConversationMessage,
  ConversationsResponse,
  DashboardStats,
  LoginInput,
  RegisterInput,
  AuthResponse,
  User,
  SendMessageInput,
  SendMessageResult,
  SendCampaignResult,
  CountAudienceMode,
  ClientCountResult,
  ImportClientsResult,
  ApiResponse,
} from '@/lib/types';

// Configuration
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

// ===========================================
// API Fetch Helper
// ===========================================

async function apiFetch<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      credentials: 'include',
      headers,
    });

    const data = await response.json();

    if (response.status === 401 && endpoint !== '/auth/login' && endpoint !== '/auth/me' && typeof window !== 'undefined') window.dispatchEvent(new Event('sms-session-expired'));
    if (!response.ok) {
      return {
        success: false,
        error: data.error || `HTTP ${response.status}`,
        // Preserve data field for validation errors and other detailed error info
        ...(data.data !== undefined ? { data: data.data as T } : {}),
      };
    }

    return data as ApiResponse<T>;
  } catch (error) {
    console.error('API Error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Network error',
    };
  }
}

// ===========================================
// Export API object (always uses real API)
// ===========================================

export const api = {
  async getConsents(id: string, page = 1) { return apiFetch<import('@/lib/consent').ConsentHistory>(`/clients/${encodeURIComponent(id)}/consents?page=${page}`); },
  async recordConsent(id: string, input: { consentType: import('@/lib/consent').ConsentType; status: 'GRANTED' | 'REVOKED'; source: string; evidence: string; collectedAt: string; confirmed: boolean }) { return apiFetch<Client>(`/clients/${encodeURIComponent(id)}/consents`, { method: 'POST', body: JSON.stringify(input) }); },
  async getStaff() { return apiFetch<StaffAccount[]>('/auth/users'); },
  async createStaff(email: string, password: string) { return apiFetch('/auth/users', { method: 'POST', body: JSON.stringify({ email, password }) }); },
  async setStaffDisabled(id: string, disabled: boolean, currentPassword: string) { return apiFetch(`/auth/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ disabled, currentPassword }) }); },
  async createRecovery(id: string, currentPassword: string) { return apiFetch<{ url: string; expiresInMinutes: number }>(`/auth/users/${encodeURIComponent(id)}/recovery`, { method: 'POST', body: JSON.stringify({ currentPassword }) }); },
  async verifyAdminPassword(currentPassword: string) { return apiFetch('/auth/verify-password', { method: 'POST', body: JSON.stringify({ currentPassword }) }); },
  async changePassword(currentPassword: string, newPassword: string) { return apiFetch('/auth/change-password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) }); },
  async resetPassword(token: string, newPassword: string) { return apiFetch('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, newPassword }) }); },
  async logoutAll() { return apiFetch('/auth/logout-all', { method: 'POST' }); },
  async getCampaignRecipients(id: string) { return apiFetch<{ count: number }>(`/campaigns/${encodeURIComponent(id)}/recipients`); },
  async getSendingStatus() { return apiFetch<{ enabled: boolean; provider: string }>('/messages/sending-status'); },
  // Auth
  async getMe() { return apiFetch<User>('/auth/me'); },
  async logout() { return apiFetch('/auth/logout', { method: 'POST' }); },
  async getNotifications(before?: string) { return apiFetch<NotificationsResponse>(`/notifications${before ? `?before=${encodeURIComponent(before)}` : ''}`); },
  async readNotification(id: string) { return apiFetch(`/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' }); },
  async readAllNotifications() { return apiFetch('/notifications/read-all', { method: 'PATCH' }); },
  async cancelCampaign(id: string) { return apiFetch(`/campaigns/${encodeURIComponent(id)}/cancel`, { method: 'POST' }); },
  async importClients(csv: string) { return apiFetch<ImportClientsResult>('/clients/import', { method: 'POST', headers: { 'Content-Type': 'text/csv' }, body: csv }); },
  async login(input: LoginInput) {
    return apiFetch<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async register(input: RegisterInput) {
    return apiFetch<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  // Client operations - all use real API to eliminate mock data as requested
  async getClients(params?: { page?: number; limit?: number; search?: string; optedOut?: boolean }) {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.search) query.set('search', params.search);
    if (params?.optedOut !== undefined) query.set('optedOut', String(params.optedOut));
    return apiFetch<ClientListResponse>(`/clients?${query}`);
  },

  async getClient(id: string) {
    return apiFetch<Client>(`/clients/${id}`);
  },

  async createClient(input: CreateClientInput) {
    return apiFetch<Client>('/clients', { method: 'POST', body: JSON.stringify(input) });
  },

  async updateClient(id: string, data: Partial<Client>) {
    return apiFetch<Client>(`/clients/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  },

  async deleteClient(id: string) {
    return apiFetch<Client>(`/clients/${id}`, { method: 'DELETE' });
  },

  // Note: SMS operations use real API for persistence but actual SMS sending
  // is handled by backend configuration (Twilio/Sinch/mock provider)
  async getClientMessages(clientId: string) {
    return apiFetch<ConversationMessage[]>(`/messages/client/${encodeURIComponent(clientId)}`);
  },

  async sendMessage(input: SendMessageInput, requestKey: string) {
    return apiFetch<SendMessageResult>('/messages/send-now', { method: 'POST', headers: { 'Idempotency-Key': requestKey }, body: JSON.stringify(input) });
  },

  // Campaign operations
  async getCampaigns(params?: { page?: number; limit?: number; status?: string }) {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.status) query.set('status', params.status);
    return apiFetch<CampaignListResponse>(`/campaigns?${query}`);
  },

  async getCampaign(id: string) {
    return apiFetch<Campaign>(`/campaigns/${id}`);
  },

  async createCampaign(input: CreateCampaignInput) {
    return apiFetch<Campaign>('/campaigns', { method: 'POST', body: JSON.stringify(input) });
  },

  async updateCampaign(id: string, data: Partial<CreateCampaignInput> & { status?: Campaign['status'] }) {
    return apiFetch<Campaign>(`/campaigns/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  },

  async deleteCampaign(id: string) {
    return apiFetch<Campaign>(`/campaigns/${id}`, { method: 'DELETE' });
  },

  async sendCampaign(id: string) {
    return apiFetch<SendCampaignResult>(`/campaigns/${id}/send`, { method: 'POST' });
  },

  async getClientCount(params?: { audience?: CountAudienceMode; consentType?: 'SMS' | 'MARKETING' }) {
    const query = new URLSearchParams();
    if (params?.audience) query.set('audience', params.audience);
    if (params?.consentType) query.set('consentType', params.consentType);
    const qs = query.toString();
    return apiFetch<ClientCountResult>(`/clients/count${qs ? `?${qs}` : ''}`);
  },

  // Template operations - all use real API
  async getTemplates(params?: { category?: string }) {
    const query = new URLSearchParams();
    if (params?.category) query.set('category', params.category);
    return apiFetch<Template[]>(`/templates?${query}`);
  },

  async getTemplate(id: string) {
    return apiFetch<Template>(`/templates/${id}`);
  },

  async createTemplate(input: CreateTemplateInput) {
    return apiFetch<Template>('/templates', { method: 'POST', body: JSON.stringify(input) });
  },

  async updateTemplate(id: string, data: Partial<CreateTemplateInput>) {
    return apiFetch<Template>(`/templates/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  },

  async deleteTemplate(id: string) {
    return apiFetch<Template | { usedIn?: { id: string; name: string }[] }>(`/templates/${id}`, { method: 'DELETE' });
  },

  // Message operations
  async getMessages(params?: { page?: number; limit?: number; status?: string; campaignId?: string; clientId?: string; search?: string; direction?: string }) {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.status) query.set('status', params.status);
    if (params?.campaignId) query.set('campaignId', params.campaignId);
    if (params?.clientId) query.set('clientId', params.clientId);
    if (params?.search) query.set('search', params.search);
    if (params?.direction) query.set('direction', params.direction);
    return apiFetch<{ messages: Message[]; pagination: { page: number; limit: number; total: number; pages: number } }>(`/messages?${query}`);
  },

  // Dashboard
  async getDashboardStats() {
    return apiFetch<DashboardStats>('/dashboard/stats');
  },

  // Inbox left-column aggregate (GET /messages/conversations) — read-only.
  async getConversations(params?: { page?: number; limit?: number; search?: string }) {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.search) query.set('search', params.search);
    return apiFetch<ConversationsResponse>(`/messages/conversations?${query}`);
  },


};

export default api;
export interface SiteNotification { id: string; title: string; kind: string; href: string; createdAt: string; readAt: string | null; }
export interface NotificationsResponse { items: SiteNotification[]; unreadCount: number; nextCursor: string | null; }

export interface StaffAccount { id: string; email: string; role: string; disabledAt: string | null; createdAt: string; }
