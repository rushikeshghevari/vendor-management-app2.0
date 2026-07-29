/**
 * SMS integration placeholder — not implemented yet. Same reasoning as
 * `shared/email/email.provider.ts`/`shared/whatsapp/whatsapp.provider.ts`:
 * reserves the module boundary so a future provider (e.g. Twilio/MSG91)
 * can be dropped in without touching `NotificationService` or any feature
 * module, which must depend on `SmsProvider`, never a concrete SMS SDK.
 */
export interface SmsMessage {
  to: string;
  body: string;
}

export interface SmsProvider {
  send(message: SmsMessage): Promise<void>;
}

/**
 * TODO: implement a concrete provider (e.g. Twilio/MSG91) and wire it here
 * once SMS delivery is required.
 */
export const smsProvider: SmsProvider | null = null;
