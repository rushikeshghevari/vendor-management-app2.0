import { logger } from '@shared/logger';

const DEFAULT_TIMEOUT_MS = 45_000;
const DEFAULT_MAX_ATTEMPTS = 3;
const DEFAULT_BASE_DELAY_MS = 1_000;

function isTransient(error: unknown): boolean {
  const status =
    (error as { status?: number; response?: { status?: number } } | undefined)?.status ??
    (error as { response?: { status?: number } } | undefined)?.response?.status;
  // Rate-limited, server-side, or gateway-level failures are worth a
  // retry; a 4xx like "invalid API key" or "bad request" never resolves
  // itself on a second attempt, so failing fast there instead saves a
  // vendor waiting on an upload three timeouts' worth of extra latency.
  return status === 429 || status === undefined || (status >= 500 && status < 600);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Wraps one AI-provider SDK call with a hard timeout and a small
 * exponential-backoff retry for transient failures — shared by
 * `GeminiProvider`/`OpenAiProvider` so neither hand-rolls its own. A slow
 * or hung provider must not hold a quotation upload request open
 * indefinitely; a rate-limited or momentarily-down provider deserves a
 * couple of retries before `AIExtractionService` gives up and falls back
 * to `FAILED` (still never `throw`n past there — see that class's own
 * doc comment on "AI must never be mandatory").
 */
export async function withRetryAndTimeout<T>(
  operation: () => Promise<T>,
  options: { providerName: string; timeoutMs?: number; maxAttempts?: number } ,
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await Promise.race([
        operation(),
        new Promise<never>((_resolve, reject) => {
          setTimeout(() => reject(new Error(`${options.providerName} request timed out after ${timeoutMs}ms`)), timeoutMs);
        }),
      ]);
    } catch (error) {
      lastError = error;
      const canRetry = attempt < maxAttempts && isTransient(error);
      logger.warn(`${options.providerName} extraction attempt ${attempt}/${maxAttempts} failed`, {
        willRetry: canRetry,
        error: error instanceof Error ? error.message : error,
      });
      if (!canRetry) {
        break;
      }
      await delay(DEFAULT_BASE_DELAY_MS * 2 ** (attempt - 1));
    }
  }
  throw lastError;
}
