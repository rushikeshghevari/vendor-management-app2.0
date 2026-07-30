import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '@config/env';
import { logger } from '@shared/logger';

/**
 * Email integration. Backed by SMTP via nodemailer — stays `null` (see
 * bottom of file) until every `SMTP_*` env var is set, the same
 * "unconfigured until fully set" pattern `shared/firebase/firebase.service.ts`
 * uses, so the API boots and every other feature works before a real SMTP
 * account is wired up.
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

class SmtpEmailProvider implements EmailProvider {
  private readonly transporter: Transporter;

  constructor() {
    this.transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
    });
  }

  async send(message: EmailMessage): Promise<void> {
    await this.transporter.sendMail({
      from: env.SMTP_FROM ?? env.SMTP_USER,
      to: message.to,
      subject: message.subject,
      html: message.html,
      attachments: message.attachments,
    });
  }
}

function buildEmailProvider(): EmailProvider | null {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASSWORD) {
    logger.warn('SMTP is not configured (SMTP_HOST/SMTP_USER/SMTP_PASSWORD) — email delivery is disabled');
    return null;
  }
  return new SmtpEmailProvider();
}

export const emailProvider: EmailProvider | null = buildEmailProvider();
