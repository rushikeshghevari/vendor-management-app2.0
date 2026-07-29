import { Types } from 'mongoose';

/** Converts a number/string into the Decimal128 BSON type used for every monetary field in this system. */
export function toDecimal128(value: number | string): Types.Decimal128 {
  return Types.Decimal128.fromString(String(value));
}

export const ZERO_DECIMAL128 = (): Types.Decimal128 => toDecimal128(0);
