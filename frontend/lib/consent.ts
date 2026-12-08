import type { Client } from '@/lib/types';
export type ConsentStatus = 'UNKNOWN' | 'GRANTED' | 'REVOKED';
export type ConsentType = 'SMS' | 'MARKETING' | 'APPOINTMENT_REMINDER' | 'BIRTHDAY_MESSAGE';
export const consentFields = { SMS: 'smsConsentStatus', MARKETING: 'marketingConsentStatus', APPOINTMENT_REMINDER: 'appointmentConsentStatus', BIRTHDAY_MESSAGE: 'birthdayConsentStatus' } as const;
export const consentLabels = { SMS: 'SMS', MARKETING: 'Marketing', APPOINTMENT_REMINDER: 'Appointment reminders', BIRTHDAY_MESSAGE: 'Birthday messages' } as const;
export function hasSmsPermission(client: Pick<Client, 'optedOut' | 'smsConsentStatus'>) { return !client.optedOut && client.smsConsentStatus === 'GRANTED'; }
export function clientSmsStatus(client: Pick<Client, 'optedOut' | 'smsConsentStatus'>) {
  return client.optedOut || client.smsConsentStatus === 'REVOKED' ? 'OPTED_OUT' : hasSmsPermission(client) ? 'SMS_ENABLED' : 'CONSENT_NEEDED';
}
export interface ConsentEvent {
  id: string; consentType: ConsentType; status: ConsentStatus; source: string;
  evidence: string | null; recordedBy: string | null; phone: string | null;
  collectedAt: string | null; timestamp: string;
}
export interface ConsentHistory { client: Client; history: ConsentEvent[]; page: number; pages: number; }
