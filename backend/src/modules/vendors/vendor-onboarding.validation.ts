import { z } from 'zod';

export const vendorOnboardingGenerateSchema = z.object({
  body: z.object({
    vendorId: z.string().optional(),
    requirementId: z.string().optional(),
    quotationId: z.string().optional(),
    type: z.enum(['ONBOARDING', 'UPDATE']),
  }),
});

export const vendorOnboardingCheckExistingSchema = z.object({
  body: z.object({
    gstin: z.string().optional(),
    pan: z.string().optional(),
    mobileNumber: z.string().optional(),
    email: z.string().optional(),
  }),
});

export const vendorOnboardingSubmitSchema = z.object({
  body: z.object({
    companyName: z.string().min(1),
    ownerName: z.string().min(1),
    gstin: z.string().optional(),
    pan: z.string().optional(),
    msmeNumber: z.string().optional(),
    cin: z.string().optional(),
    contactPerson: z.string().min(1),
    mobileNumber: z.string().min(1),
    email: z.string().email(),
    address: z.string().min(1),
    city: z.string().min(1),
    state: z.string().min(1),
    country: z.string().min(1).default('India'),
    pincode: z.string().min(1),
    accountHolderName: z.string().min(1),
    bankName: z.string().min(1),
    bankBranchName: z.string().min(1),
    accountNumber: z.string().min(1),
    ifscCode: z.string().min(1),
    upiId: z.string().optional(),
  }),
});

export type VendorOnboardingGenerateInput = z.infer<typeof vendorOnboardingGenerateSchema>['body'];
export type VendorOnboardingCheckExistingInput = z.infer<typeof vendorOnboardingCheckExistingSchema>['body'];
export type VendorOnboardingSubmitInput = z.infer<typeof vendorOnboardingSubmitSchema>['body'];
