import path from 'node:path';
import multer from 'multer';
import { env } from '@config/env';
import { ApiError } from '@shared/responses';

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, env.UPLOAD_PATH);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${uniqueSuffix}${path.extname(file.originalname)}`);
  },
});

/**
 * MIME types accepted across every module's uploads — PDF/image for
 * scanned documents and photos, plus Excel/Word for quotations that
 * arrive as spreadsheets or Word documents (see
 * `modules/quotations/quotation-parser.service.ts`, the one caller that
 * needs the xlsx/docx types today). Centralized here rather than per-module
 * so the allow-list has one source of truth; a module that genuinely needs
 * a narrower set can still reject extra types itself after upload.
 */
export const ALLOWED_UPLOAD_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
] as const;

/**
 * Base Multer instance shared by every module that needs file uploads
 * (quotations, invoices, GRN attachments, etc). Modules layer their own
 * `.single()` / `.array()` field config on top of this via
 * `middlewares/upload.middleware.ts` — no upload logic lives here.
 */
export const upload = multer({
  storage,
  limits: { fileSize: env.MAX_FILE_SIZE_MB * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!(ALLOWED_UPLOAD_MIME_TYPES as readonly string[]).includes(file.mimetype)) {
      cb(new ApiError(400, `Unsupported file type: ${file.mimetype}`));
      return;
    }

    cb(null, true);
  },
});
