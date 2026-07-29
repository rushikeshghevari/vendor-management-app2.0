import type { Request, Response } from 'express';
import { ApiError, ApiResponse } from '@shared/responses';
import { VendorsService } from './vendors.service';
import type {
  CreateVendorInput,
  DocumentDecisionInput,
  UpdateVendorInput,
  UpdateVendorStatusInput,
  UploadVendorDocumentInput,
  VendorDocumentParam,
  VendorIdParam,
  VendorListQuery,
} from './vendors.validation';
import type { VendorOnboardingCheckExistingInput } from './vendor-onboarding.validation';

/**
 * Vendors module — HTTP controllers.
 */
export class VendorsController {
  private readonly vendorsService = new VendorsService();

  list = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const query = req.query as unknown as VendorListQuery;
    const result = await this.vendorsService.list(query);
    res.status(200).json(new ApiResponse(200, result));
  };

  checkExisting = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const input = req.body as VendorOnboardingCheckExistingInput;
    const result = await this.vendorsService.checkExisting(input);
    res.status(200).json(new ApiResponse(200, result));
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as VendorIdParam;
    const vendor = await this.vendorsService.getById(id);
    res.status(200).json(new ApiResponse(200, vendor));
  };

  invite = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as VendorIdParam;
    const input = req.body as { requirementId?: string; contactEmail?: string };
    const result = await this.vendorsService.invite(req.user.id, id, input);
    res.status(201).json(new ApiResponse(201, result, 'Vendor portal link generated'));
  };

  create = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const input = req.body as CreateVendorInput;
    const vendor = await this.vendorsService.create(req.user.id, input);
    res.status(201).json(new ApiResponse(201, vendor, 'Vendor created successfully'));
  };

  update = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as VendorIdParam;
    const input = req.body as UpdateVendorInput;
    const vendor = await this.vendorsService.update(req.user.id, id, input);
    res.status(200).json(new ApiResponse(200, vendor, 'Vendor updated successfully'));
  };

  updateStatus = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as VendorIdParam;
    const input = req.body as UpdateVendorStatusInput;
    const vendor = await this.vendorsService.updateStatus(req.user.id, id, input);
    res.status(200).json(new ApiResponse(200, vendor, 'Vendor status updated successfully'));
  };


  listDocuments = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as VendorIdParam;
    const documents = await this.vendorsService.listDocuments(id);
    res.status(200).json(new ApiResponse(200, documents));
  };

  uploadDocument = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as VendorIdParam;
    const input = req.body as UploadVendorDocumentInput;
    if (!req.file) {
      throw ApiError.badRequest('A file is required');
    }
    const document = await this.vendorsService.uploadDocument(req.user.id, id, input, req.file);
    res.status(201).json(new ApiResponse(201, document, 'Document uploaded successfully'));
  };

  verifyDocument = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id, documentId } = req.params as unknown as VendorDocumentParam;
    const document = await this.vendorsService.verifyDocument(req.user.id, id, documentId);
    res.status(200).json(new ApiResponse(200, document, 'Document verified'));
  };

  rejectDocument = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id, documentId } = req.params as unknown as VendorDocumentParam;
    const { remarks } = req.body as DocumentDecisionInput;
    const document = await this.vendorsService.rejectDocument(req.user.id, id, documentId, remarks);
    res.status(200).json(new ApiResponse(200, document, 'Document rejected'));
  };

  requestDocumentReupload = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id, documentId } = req.params as unknown as VendorDocumentParam;
    const { remarks } = req.body as DocumentDecisionInput;
    const document = await this.vendorsService.requestDocumentReupload(req.user.id, id, documentId, remarks);
    res.status(200).json(new ApiResponse(200, document, 'Re-upload requested'));
  };

  deleteDocument = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id, documentId } = req.params as unknown as VendorDocumentParam;
    await this.vendorsService.deleteDocument(req.user.id, id, documentId);
    res.status(200).json(new ApiResponse(200, null, 'Document removed successfully'));
  };

  getPendingSubmissions = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const result = await this.vendorsService.getPendingSubmissions();
    res.status(200).json(new ApiResponse(200, result));
  };

  approveOnboarding = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as VendorIdParam;
    const vendor = await this.vendorsService.approveOnboarding(req.user.id, id);
    res.status(200).json(new ApiResponse(200, vendor, 'Vendor approved and activated successfully'));
  };

  rejectOnboarding = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as VendorIdParam;
    const { reason } = req.body as { reason: string };
    const vendor = await this.vendorsService.rejectOnboarding(req.user.id, id, reason);
    res.status(200).json(new ApiResponse(200, vendor, 'Vendor onboarding rejected'));
  };

  requestChanges = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const { id } = req.params as unknown as VendorIdParam;
    const { remarks } = req.body as { remarks: string };
    const result = await this.vendorsService.requestChanges(req.user.id, id, remarks);
    res.status(200).json(new ApiResponse(200, result, 'Vendor update link generated'));
  };
}
