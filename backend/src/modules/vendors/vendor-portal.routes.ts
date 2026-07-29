import { Router } from 'express';
import { asyncHandler } from '@utils/asyncHandler';
import { uploadFields } from '@middlewares/upload.middleware';
import { ApiError, ApiResponse } from '@shared/responses';
import { VendorPortalService } from './vendor-portal.service';
import type { VendorPortalSubmitPayload } from './vendor-portal.service';

const router = Router();
const service = new VendorPortalService();

/**
 * Public, unauthenticated Vendor Portal routes.
 * Mounted at `/api/v1/vendor-portal` (see `modules/index.ts`).
 */
router.get(
  '/:token',
  asyncHandler(async (req, res) => {
    const token = typeof req.params.token === 'string' ? req.params.token : '';
    if (!token) throw ApiError.notFound('Invalid registration link');
    const tokenInfo = await service.validateToken(token);
    res.status(200).json(new ApiResponse(200, tokenInfo, 'Token validated successfully'));
  }),
);

router.post(
  '/:token/submit',
  uploadFields([
    { name: 'gstCertificate', maxCount: 1 },
    { name: 'panCard', maxCount: 1 },
    { name: 'msmeCertificate', maxCount: 1 },
    { name: 'companyRegistration', maxCount: 1 },
    { name: 'cancelledCheque', maxCount: 1 },
    { name: 'qrCode', maxCount: 1 },
    { name: 'otherDocument', maxCount: 5 },
  ]),
  asyncHandler(async (req, res) => {
    const token = typeof req.params.token === 'string' ? req.params.token : '';
    if (!token) throw ApiError.notFound('Invalid registration link');
    const filesDict = (req.files as Record<string, Express.Multer.File[]>) || {};
    const flatFiles: Array<{ fieldname: string; filename: string; originalname: string; path: string; size: number; mimetype: string }> = [];

    for (const [fieldname, files] of Object.entries(filesDict)) {
      for (const f of files) {
        flatFiles.push({
          fieldname,
          filename: f.filename,
          originalname: f.originalname,
          path: f.path,
          size: f.size,
          mimetype: f.mimetype,
        });
      }
    }

    const result = await service.submitOnboarding(token, req.body as VendorPortalSubmitPayload, flatFiles);
    res.status(200).json(new ApiResponse(200, result, result.message));
  }),
);

export const vendorPortalRouter = router;
