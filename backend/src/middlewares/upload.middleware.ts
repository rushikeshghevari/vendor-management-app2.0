import { upload } from '@shared/upload';

/**
 * Thin, named wrappers around the shared Multer instance so routes read
 * declaratively (`uploadSingle('attachment')`) instead of importing
 * Multer directly in every module.
 */
export const uploadSingle = (fieldName: string) => upload.single(fieldName);
export const uploadMultiple = (fieldName: string, maxCount = 5) =>
  upload.array(fieldName, maxCount);
export const uploadFields = (fields: { name: string; maxCount?: number }[]) =>
  upload.fields(fields);
