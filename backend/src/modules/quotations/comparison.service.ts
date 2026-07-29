import { Types } from 'mongoose';
import { Requirement } from '@modules/requirements';
import { ApiError } from '@shared/responses';
import type { ComparisonResponseDto, ComparisonRowDto } from './quotations.dto';
import { Quotation, QuotationStatus, type IQuotation } from './quotations.model';
import { QuotationItem } from './quotation-item.model';
import { QuotationComparison } from './quotation-comparison.model';

/** Comparisons are only meaningful across quotations still in play — a cancelled/expired one shouldn't win "lowest price" and mislead the comparison sheet. `Draft` and `Finalized` are included since the new workflow's default state for every freshly-created quotation is Draft — "Comparison must continue working exactly as today" against the set of quotations a requirement actually has, not just ones already routed for approval. `NotSelected` is included too — a Director comparing quotations needs to see every quotation submitted for the requirement, including ones they (or a previous Director) already passed over, not just the current pick. */
const COMPARABLE_STATUSES: QuotationStatus[] = [
  QuotationStatus.Draft,
  QuotationStatus.Submitted,
  QuotationStatus.UnderReview,
  QuotationStatus.Shortlisted,
  QuotationStatus.NotSelected,
  QuotationStatus.Selected,
  QuotationStatus.PendingDirectorApproval,
  QuotationStatus.PendingCeoApproval,
  QuotationStatus.Approved,
  QuotationStatus.Finalized,
];

/**
 * Best-effort text parser for a free-form warranty field ("1 year", "24
 * months", "2 years onsite support") into a comparable number of months —
 * there's no structured warranty-duration field in the schema (matching
 * how vendors actually write it on a quotation), so ranking "best
 * warranty" needs *some* normalization. Quotations whose warranty text
 * doesn't parse simply don't compete for the badge, rather than guessing.
 */
function parseWarrantyMonths(warranty: string | null): number | null {
  if (!warranty) {
    return null;
  }
  const yearMatch = /(\d+(?:\.\d+)?)\s*year/i.exec(warranty);
  if (yearMatch?.[1]) {
    return parseFloat(yearMatch[1]) * 12;
  }
  const monthMatch = /(\d+(?:\.\d+)?)\s*month/i.exec(warranty);
  if (monthMatch?.[1]) {
    return parseFloat(monthMatch[1]);
  }
  return null;
}

type PopulatedVendor = { _id: Types.ObjectId; companyName: string; email: string };
type PopulatedQuotation = Omit<IQuotation, 'vendor'> & { vendor: PopulatedVendor | null };

/**
 * Builds (and persists, as an auditable `QuotationComparison` record) the
 * side-by-side comparison sheet for a requirement's quotations —
 * "Comparison" step in the feature workflow, between quotation review and
 * Director Approval. `recommendedQuotation` is a simple lowest-total-amount
 * heuristic; `QuotationComparison.criteria`/`scores` remain available for
 * a future weighted-scoring feature to populate without a schema change,
 * but nothing here computes those yet.
 */
export interface ComparisonQueryOptions {
  sortBy?: 'totalAmount' | 'deliveryTimelineDays' | 'companyName' | undefined;
  sortOrder?: 'asc' | 'desc' | undefined;
  search?: string | undefined;
  minPrice?: number | undefined;
  maxPrice?: number | undefined;
}

export class ComparisonService {
  /**
   * Sorting/filtering apply only to the *returned* `rows` — the
   * `isLowestPrice`/`isBestDelivery`/`isBestWarranty` badges and the
   * persisted `QuotationComparison` record are always computed from the
   * complete, unfiltered set first, so narrowing the view (e.g. searching
   * for one vendor) can never make a badge look wrong or silently change
   * which quotation the system considers "the" recommendation.
   */
  async buildForRequirement(
    actorId: string,
    requirementId: string,
    options: ComparisonQueryOptions = {},
  ): Promise<ComparisonResponseDto> {
    const requirement = await Requirement.findOne({ _id: requirementId, isDeleted: false }).exec();
    if (!requirement) {
      throw ApiError.notFound('Requirement not found');
    }

    const quotations = (await Quotation.find({
      requirement: requirementId,
      isDeleted: false,
      status: { $in: COMPARABLE_STATUSES },
    })
      .populate({ path: 'vendor', select: 'companyName email' })
      .exec()) as unknown as PopulatedQuotation[];

    const rows = await this.buildRows(quotations);
    const recommendedQuotationId = this.recommend(rows);

    const comparedAt = new Date();
    await QuotationComparison.findOneAndUpdate(
      { requirement: requirementId },
      {
        $set: {
          quotations: quotations.map((q) => q._id),
          recommendedQuotation: recommendedQuotationId ? new Types.ObjectId(recommendedQuotationId) : null,
          comparedBy: actorId,
          comparedAt,
        },
        $setOnInsert: { createdBy: actorId },
      },
      { upsert: true },
    ).exec();

    return {
      requirement: {
        id: requirement._id.toString(),
        requirementNumber: requirement.requirementNumber,
        title: requirement.title,
      },
      rows: this.applyQueryOptions(rows, options),
      recommendedQuotationId,
      comparedAt,
    };
  }

  private applyQueryOptions(rows: ComparisonRowDto[], options: ComparisonQueryOptions): ComparisonRowDto[] {
    let result = rows;

    if (options.search) {
      const needle = options.search.toLowerCase();
      result = result.filter((row) => row.vendor.companyName.toLowerCase().includes(needle));
    }
    if (options.minPrice !== undefined) {
      const min = options.minPrice;
      result = result.filter((row) => row.totalAmount >= min);
    }
    if (options.maxPrice !== undefined) {
      const max = options.maxPrice;
      result = result.filter((row) => row.totalAmount <= max);
    }

    if (options.sortBy) {
      const direction = options.sortOrder === 'desc' ? -1 : 1;
      const sortBy = options.sortBy;
      result = [...result].sort((a, b) => {
        if (sortBy === 'companyName') {
          return direction * a.vendor.companyName.localeCompare(b.vendor.companyName);
        }
        // `deliveryTimelineDays` can be `null` (not quoted) — pushed to the
        // end regardless of sort direction rather than sorting as "0",
        // which would misleadingly look like the fastest delivery.
        const aValue = a[sortBy];
        const bValue = b[sortBy];
        if (aValue === null && bValue === null) return 0;
        if (aValue === null) return 1;
        if (bValue === null) return -1;
        return direction * (aValue - bValue);
      });
    }

    return result;
  }

  /** "Export support" from the feature brief — a CSV a director can drop straight into a spreadsheet. Reuses `buildForRequirement` (so export honors the same sort/filter as whatever the caller was just looking at) rather than re-querying independently. */
  async exportCsv(actorId: string, requirementId: string, options: ComparisonQueryOptions = {}): Promise<string> {
    const comparison = await this.buildForRequirement(actorId, requirementId, options);

    const headers = [
      'Vendor',
      'Total Amount',
      'Currency',
      'Delivery (days)',
      'Warranty',
      'Payment Terms',
      'Avg GST %',
      'Avg Discount %',
      'Lowest Price',
      'Best Delivery',
      'Best Warranty',
      'Recommended',
    ];

    const escapeCsv = (value: string): string =>
      /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

    const lines = comparison.rows.map((row) =>
      [
        escapeCsv(row.vendor.companyName),
        row.totalAmount.toString(),
        row.currency,
        row.deliveryTimelineDays?.toString() ?? '',
        escapeCsv(row.warranty ?? ''),
        escapeCsv(row.paymentTerms ?? ''),
        row.averageGstRate?.toString() ?? '',
        row.averageDiscountPercent?.toString() ?? '',
        row.isLowestPrice ? 'Yes' : '',
        row.isBestDelivery ? 'Yes' : '',
        row.isBestWarranty ? 'Yes' : '',
        row.quotationId === comparison.recommendedQuotationId ? 'Yes' : '',
      ].join(','),
    );

    return [headers.join(','), ...lines].join('\n');
  }

  private async buildRows(quotations: PopulatedQuotation[]): Promise<ComparisonRowDto[]> {
    const lowestPrice = this.minBy(quotations, (q) => Number(q.totalAmount.toString()));
    const bestDelivery = this.minBy(
      quotations.filter((q) => q.deliveryTimelineDays !== null),
      (q) => q.deliveryTimelineDays as number,
    );

    const warrantyMonthsByQuotation = new Map<string, number>();
    for (const q of quotations) {
      const months = parseWarrantyMonths(q.warranty);
      if (months !== null) {
        warrantyMonthsByQuotation.set(q._id.toString(), months);
      }
    }
    const bestWarrantyMonths =
      warrantyMonthsByQuotation.size > 0 ? Math.max(...warrantyMonthsByQuotation.values()) : null;

    const rows: ComparisonRowDto[] = [];
    for (const q of quotations) {
      const items = await QuotationItem.find({ quotation: q._id, isDeleted: false }).exec();
      const averageGstRate = this.average(items.map((item) => item.taxRate));
      const averageDiscountPercent = this.average(items.map((item) => item.discountPercent));
      const totalAmount = Number(q.totalAmount.toString());
      const quotationId = q._id.toString();

      rows.push({
        quotationId,
        // Falls back to the quotation's own inline company info when no Vendor Master record is linked yet — "Comparison must continue working exactly as today" even for quotations created without a vendor.
        vendor: q.vendor
          ? { id: q.vendor._id.toString(), companyName: q.vendor.companyName, email: q.vendor.email }
          : { id: '', companyName: q.companyName, email: q.email ?? '' },
        totalAmount,
        currency: q.currency,
        deliveryTimelineDays: q.deliveryTimelineDays,
        warranty: q.warranty,
        paymentTerms: q.paymentTerms,
        averageGstRate,
        averageDiscountPercent,
        isLowestPrice: lowestPrice !== null && totalAmount === lowestPrice,
        isBestDelivery: bestDelivery !== null && q.deliveryTimelineDays === bestDelivery,
        isBestWarranty:
          bestWarrantyMonths !== null && warrantyMonthsByQuotation.get(quotationId) === bestWarrantyMonths,
      });
    }
    return rows;
  }

  private recommend(rows: ComparisonRowDto[]): string | null {
    const lowestPriceRow = rows.find((row) => row.isLowestPrice);
    return lowestPriceRow?.quotationId ?? null;
  }

  private minBy<T>(items: T[], select: (item: T) => number): number | null {
    if (items.length === 0) {
      return null;
    }
    return Math.min(...items.map(select));
  }

  private average(values: number[]): number | null {
    if (values.length === 0) {
      return null;
    }
    return Math.round((values.reduce((sum, v) => sum + v, 0) / values.length) * 100) / 100;
  }
}
