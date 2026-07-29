import { env } from '@config/env';
import { logger } from '@shared/logger';
import { GeminiProvider } from './gemini.provider';
import { OpenAiProvider } from './openai.provider';
import type { AiProvider } from './ai.provider';

export type {
  AiProvider,
  AiExtractionInput,
  ExtractedField,
  ExtractedQuotationData,
  ExtractedQuotationItem,
} from './ai.provider';
export { emptyExtractionResult } from './extraction-schema';

/**
 * Resolves the single active `AiProvider` from `AI_PROVIDER` +
 * whichever API key it needs, mirroring `shared/firebase/firebase.service.ts`'s
 * "null-safe singleton, computed once at module load" pattern. `null` when
 * unset/misconfigured — every caller (`AIExtractionService`) must handle
 * that by falling back to manual entry, never by throwing, per "AI must
 * never be mandatory."
 */
function resolveAiProvider(): AiProvider | null {
  if (env.AI_PROVIDER === 'gemini') {
    if (!env.GEMINI_API_KEY) {
      if (env.NODE_ENV !== 'production') {
        logger.warn('[dev only] AI_PROVIDER=gemini but GEMINI_API_KEY is not set — AI extraction disabled, manual entry still works.');
      }
      return null;
    }
    return new GeminiProvider(env.GEMINI_API_KEY, env.GEMINI_MODEL);
  }

  if (env.AI_PROVIDER === 'openai') {
    if (!env.OPENAI_API_KEY) {
      if (env.NODE_ENV !== 'production') {
        logger.warn('[dev only] AI_PROVIDER=openai but OPENAI_API_KEY is not set — AI extraction disabled, manual entry still works.');
      }
      return null;
    }
    return new OpenAiProvider(env.OPENAI_API_KEY, env.OPENAI_MODEL);
  }

  if (env.NODE_ENV !== 'production') {
    logger.warn('[dev only] AI_PROVIDER not set — AI-assisted quotation extraction disabled, manual entry still works.');
  }
  return null;
}

export const aiProvider: AiProvider | null = resolveAiProvider();
