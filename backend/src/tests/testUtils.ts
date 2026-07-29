import type { NextFunction } from 'express';

/**
 * A typed stand-in for Express's `next()` for middleware unit tests.
 * Avoids the `any`-typed footguns of calling `.mock.calls[0][0]` on a bare
 * `jest.fn()` (its default generic makes every call argument `any`).
 */
export function createNextSpy(): { next: NextFunction; calls: unknown[] } {
  const calls: unknown[] = [];
  const next = ((err?: unknown) => {
    calls.push(err);
  }) as NextFunction;
  return { next, calls };
}
