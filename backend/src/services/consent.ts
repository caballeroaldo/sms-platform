import type { Client, ConsentType, ConsentStatus, Prisma } from '@prisma/client';

export const consentFields = {
  SMS: 'smsConsentStatus', MARKETING: 'marketingConsentStatus',
  APPOINTMENT_REMINDER: 'appointmentConsentStatus', BIRTHDAY_MESSAGE: 'birthdayConsentStatus',
} as const;
export type ConsentClient = Pick<Client, 'optedOut' | typeof consentFields[ConsentType]>;
export function canMessage(client: ConsentClient, type: ConsentType = 'SMS') {
  return !client.optedOut && client.smsConsentStatus === 'GRANTED' && client[consentFields[type]] === 'GRANTED';
}
export function consentWhere(type: ConsentType = 'SMS'): Prisma.ClientWhereInput {
  return { optedOut: false, smsConsentStatus: 'GRANTED', [consentFields[type]]: 'GRANTED' };
}
export function campaignConsent(category?: string): ConsentType { return category === 'MARKETING' ? 'MARKETING' : 'SMS'; }

// Append-only evidence. Current permissions and the legacy opt-out flag change atomically.
export async function recordConsent(tx: Prisma.TransactionClient, clientId: string, input: {
  consentType: ConsentType; status: Exclude<ConsentStatus, 'UNKNOWN'>; source: string;
  evidence: string; recordedBy: string; collectedAt: Date;
}) {
  const client = await tx.client.findUniqueOrThrow({ where: { id: clientId } });
  if (input.status === 'GRANTED' && input.consentType !== 'SMS' && !canMessage(client)) throw new Error('Record SMS permission first');
  if (input.status === 'GRANTED') {
    const numberChanged = await tx.consent.findFirst({ where: { clientId, consentType: input.consentType, source: 'phone_changed' }, orderBy: { timestamp: 'desc' } });
    if (numberChanged && input.collectedAt <= numberChanged.timestamp) throw new Error('New permission must be collected for the current phone number');
    const revoked = await tx.consent.findFirst({ where: { clientId, consentType: input.consentType, status: 'REVOKED' }, orderBy: { timestamp: 'desc' } });
    if (revoked && input.collectedAt <= (revoked.collectedAt || revoked.timestamp)) throw new Error('New permission must be collected after the last revocation');
  }
  const types: ConsentType[] = input.consentType === 'SMS' && input.status === 'REVOKED'
    ? ['SMS', 'MARKETING', 'APPOINTMENT_REMINDER', 'BIRTHDAY_MESSAGE'] : [input.consentType];
  for (const consentType of types) {
    await tx.consent.create({ data: { clientId, ...input, consentType, phone: client.phone } });
  }
  const data = Object.fromEntries(types.map(type => [consentFields[type], input.status]));
  const updated = await tx.client.update({ where: { id: clientId }, data: {
    ...data, ...(input.consentType === 'SMS' ? { optedOut: input.status === 'REVOKED' } : {}),
  } });
  if (input.status === 'REVOKED') {
    await tx.message.updateMany({ where: {
      clientId, status: 'PENDING',
      ...(input.consentType === 'SMS' ? {} : { requiredConsentType: input.consentType }),
    }, data: { status: 'FAILED', errorMessage: `${input.consentType} permission revoked before dispatch` } });
  }
  return updated;
}
