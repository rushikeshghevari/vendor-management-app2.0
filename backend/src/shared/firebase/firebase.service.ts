import admin from 'firebase-admin';
import { env } from '@config/env';
import { logger } from '@shared/logger';

/**
 * Firebase Cloud Messaging integration.
 *
 * The **only** place in the backend allowed to import `firebase-admin` —
 * every feature module (and even `NotificationService`'s siblings) must
 * go through `NotificationService`, never this class directly, per the
 * module boundary described in ARCHITECTURE.md. Mirrors the optional-
 * provider pattern already established by `shared/email`/`shared/whatsapp`:
 * without `FIREBASE_PROJECT_ID`/`FIREBASE_CLIENT_EMAIL`/`FIREBASE_PRIVATE_KEY`
 * set, this stays in a "not configured" state (logs instead of sending)
 * rather than throwing, so the API boots and every other feature keeps
 * working in an environment with no Firebase project set up yet.
 */

export interface PushMessage {
  title: string;
  body: string;
  /** FCM requires string values only — the caller stringifies anything else (e.g. `entityId`) before this point. */
  data?: Record<string, string>;
}

export interface PushSendResult {
  successCount: number;
  failureCount: number;
  /** Tokens FCM reported as unregistered/invalid — the caller (`DeviceService`, via `NotificationService`) should deactivate these so future sends stop retrying them. */
  invalidTokens: string[];
}

/** FCM error codes that mean "this token will never work again," as opposed to a transient failure worth retrying. */
const UNREGISTERED_TOKEN_ERROR_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

export class FirebaseService {
  private readonly app: admin.app.App | null;

  constructor() {
    const { FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY } = env;

    if (FIREBASE_PROJECT_ID && FIREBASE_CLIENT_EMAIL && FIREBASE_PRIVATE_KEY) {
      this.app = admin.initializeApp({
        credential: admin.credential.cert({
          projectId: FIREBASE_PROJECT_ID,
          clientEmail: FIREBASE_CLIENT_EMAIL,
          // `.env` can't hold a literal multi-line PEM string — the private
          // key is stored with escaped `\n` sequences and un-escaped here.
          privateKey: FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
        }),
      });
    } else {
      this.app = null;
      if (env.NODE_ENV !== 'production') {
        logger.warn(
          '[dev only] Firebase not configured — push notifications will be logged, not sent. Set FIREBASE_PROJECT_ID/FIREBASE_CLIENT_EMAIL/FIREBASE_PRIVATE_KEY to enable.',
        );
      }
    }
  }

  get isConfigured(): boolean {
    return this.app !== null;
  }

  /** Sends one message to up to 500 device tokens (FCM's own multicast limit) in a single batch — callers with more than that must chunk. */
  async sendToTokens(tokens: string[], message: PushMessage): Promise<PushSendResult> {
    if (tokens.length === 0) {
      return { successCount: 0, failureCount: 0, invalidTokens: [] };
    }

    if (!this.app) {
      logger.warn(
        `[dev only] Firebase not configured — skipped push "${message.title}" to ${tokens.length} device(s)`,
      );
      return { successCount: 0, failureCount: tokens.length, invalidTokens: [] };
    }

    const response = await this.app.messaging().sendEachForMulticast({
      tokens,
      notification: { title: message.title, body: message.body },
      ...(message.data ? { data: message.data } : {}),
      android: { priority: 'high' },
      apns: { headers: { 'apns-priority': '10' } },
    });

    const invalidTokens: string[] = [];
    response.responses.forEach((result, index) => {
      if (result.success) {
        return;
      }
      const token = tokens[index];
      const code = result.error?.code;
      if (code && UNREGISTERED_TOKEN_ERROR_CODES.has(code) && token) {
        invalidTokens.push(token);
      }
      logger.warn(`Push delivery failed for a device token: ${result.error?.message ?? 'unknown error'}`, {
        code,
      });
    });

    return {
      successCount: response.successCount,
      failureCount: response.failureCount,
      invalidTokens,
    };
  }
}

export const firebaseService = new FirebaseService();
