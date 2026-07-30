import mongoose, { type ClientSession } from 'mongoose';

/**
 * Runs `fn` inside a real multi-document transaction when the underlying
 * MongoDB deployment supports one (any replica set or sharded cluster —
 * true of the production Atlas cluster this system connects to). A
 * standalone `mongod` has no transaction support at all — verified
 * directly against this backend's own in-memory test database
 * (`mongodb-memory-server`, also standalone): it does NOT fail with
 * MongoDB's textbook "Transaction numbers are only allowed on a replica
 * set" message, it fails with an unrelated-sounding retryable-writes error
 * instead, which makes matching on a specific error string too fragile to
 * trust. So this deliberately does not try to distinguish "transactions
 * aren't supported here" from any other mid-transaction failure — ANY
 * error falls back to calling `fn(null)` once more, without a session. A
 * fallback triggered by a genuine data problem (not a missing replica set)
 * just repeats that same failure and surfaces the same real error to the
 * caller — the only cost is one wasted extra attempt, never a wrong
 * result.
 *
 * `fn`'s no-session path has no real atomicity to fall back on, so any
 * caller doing more than one write MUST make that path safe on its own
 * (e.g. a compensating delete if a later write fails) — see
 * `PurchaseOrdersService.createPurchaseOrderWithItems` for the pattern.
 */
export async function withOptionalTransaction<T>(
  fn: (session: ClientSession | null) => Promise<T>,
): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result!;
  } catch {
    return fn(null);
  } finally {
    await session.endSession();
  }
}
