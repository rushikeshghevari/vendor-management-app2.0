/**
 * Email integration placeholder.
 *
 * Not implemented yet — this file only reserves the shape of the module
 * boundary so a future SMTP/SES/SendGrid provider can be dropped in
 * without touching any feature module. Feature modules should depend on
 * `EmailProvider`, never on a concrete email SDK directly.
 */
export interface EmailMessage {
  to: string | string[];
  subject: string;
  html: string;
  attachments?: { filename: string; path: string }[];
}

export interface EmailProvider {
  send(message: EmailMessage): Promise<void>;
}

/**
 * TODO: implement a concrete provider (e.g. Nodemailer/SES/SendGrid) and
 * wire it here once email delivery is required.
 */
export const emailProvider: EmailProvider | null = null;
