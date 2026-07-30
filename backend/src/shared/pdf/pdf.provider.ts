import PDFDocument from 'pdfkit';

/** One priced line on the Purchase Order document. */
export interface PurchaseOrderPdfItem {
  itemName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  discountPercent: number;
  gstRate: number;
  totalPrice: number;
}

export interface PurchaseOrderPdfInput {
  poNumber: string;
  poDate: Date;
  companyName: string;
  companyAddress: string;
  companyGstin: string | null;
  companyPhone: string | null;
  companyEmail: string | null;
  departmentName: string;
  vendorName: string;
  vendorAddress: string;
  vendorGstin: string | null;
  vendorContactPerson: string | null;
  vendorPhone: string | null;
  vendorEmail: string | null;
  items: PurchaseOrderPdfItem[];
  totalAmount: number;
  currency: string;
  deliveryTerms: string | null;
  paymentTerms: string | null;
  termsAndConditions: string | null;
  expectedDeliveryDate: Date | null;
}

/**
 * Document generation — feature modules depend on this interface, never on
 * `pdfkit` directly, so the concrete library stays swappable.
 */
export interface PdfGenerator {
  generatePurchaseOrder(data: PurchaseOrderPdfInput): Promise<Buffer>;
}

function formatCurrency(amount: number, currency: string): string {
  return `${currency} ${amount.toFixed(2)}`;
}

function formatDate(date: Date | null): string {
  if (!date) return '—';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

class PdfKitGenerator implements PdfGenerator {
  async generatePurchaseOrder(data: PurchaseOrderPdfInput): Promise<Buffer> {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    const done = new Promise<Buffer>((resolve, reject) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
    });

    // ---- Header: company identity + PO number/date --------------------
    doc.fontSize(18).font('Helvetica-Bold').text(data.companyName, { continued: false });
    doc.fontSize(9).font('Helvetica').fillColor('#444444');
    doc.text(data.companyAddress);
    if (data.companyGstin) doc.text(`GSTIN: ${data.companyGstin}`);
    const contactLine = [data.companyPhone, data.companyEmail].filter(Boolean).join('  |  ');
    if (contactLine) doc.text(contactLine);
    doc.fillColor('#000000');

    doc.moveDown(0.5);
    doc.fontSize(16).font('Helvetica-Bold').text('PURCHASE ORDER', { align: 'right' });
    doc.fontSize(10).font('Helvetica').text(`PO Number: ${data.poNumber}`, { align: 'right' });
    doc.text(`PO Date: ${formatDate(data.poDate)}`, { align: 'right' });
    doc.text(`Department: ${data.departmentName}`, { align: 'right' });

    doc.moveDown(1);
    doc.moveTo(40, doc.y).lineTo(555, doc.y).strokeColor('#cccccc').stroke();
    doc.moveDown(0.75);

    // ---- Vendor block ----------------------------------------------------
    doc.fontSize(11).font('Helvetica-Bold').text('Vendor');
    doc.fontSize(9).font('Helvetica');
    doc.text(data.vendorName);
    doc.text(data.vendorAddress);
    if (data.vendorGstin) doc.text(`GSTIN: ${data.vendorGstin}`);
    const vendorContactLine = [data.vendorContactPerson, data.vendorPhone, data.vendorEmail]
      .filter(Boolean)
      .join('  |  ');
    if (vendorContactLine) doc.text(vendorContactLine);

    doc.moveDown(1);

    // ---- Items table -------------------------------------------------
    const tableTop = doc.y;
    const columns = [
      { key: 'itemName', label: 'Item', width: 160 },
      { key: 'quantity', label: 'Qty', width: 50 },
      { key: 'unitPrice', label: 'Unit Price', width: 75 },
      { key: 'discountPercent', label: 'Disc %', width: 55 },
      { key: 'gstRate', label: 'GST %', width: 50 },
      { key: 'totalPrice', label: 'Total', width: 85 },
    ] as const;

    let x = 40;
    doc.fontSize(9).font('Helvetica-Bold');
    for (const col of columns) {
      doc.text(col.label, x, tableTop, { width: col.width, align: col.key === 'itemName' ? 'left' : 'right' });
      x += col.width;
    }
    doc.moveDown(0.4);
    doc.moveTo(40, doc.y).lineTo(515, doc.y).strokeColor('#cccccc').stroke();
    doc.moveDown(0.3);

    doc.font('Helvetica');
    for (const item of data.items) {
      const rowY = doc.y;
      x = 40;
      const values: Record<(typeof columns)[number]['key'], string> = {
        itemName: `${item.itemName} (${item.unit})`,
        quantity: String(item.quantity),
        unitPrice: item.unitPrice.toFixed(2),
        discountPercent: `${item.discountPercent}%`,
        gstRate: `${item.gstRate}%`,
        totalPrice: item.totalPrice.toFixed(2),
      };
      for (const col of columns) {
        doc.text(values[col.key], x, rowY, { width: col.width, align: col.key === 'itemName' ? 'left' : 'right' });
        x += col.width;
      }
      doc.moveDown(0.5);
    }

    doc.moveTo(40, doc.y).lineTo(515, doc.y).strokeColor('#cccccc').stroke();
    doc.moveDown(0.5);
    doc.fontSize(11).font('Helvetica-Bold').text(`Total Amount: ${formatCurrency(data.totalAmount, data.currency)}`, {
      align: 'right',
    });

    doc.moveDown(1);
    doc.fontSize(9).font('Helvetica-Bold').text('Terms');
    doc.font('Helvetica');
    doc.text(`Expected Delivery: ${formatDate(data.expectedDeliveryDate)}`);
    if (data.deliveryTerms) doc.text(`Delivery Terms: ${data.deliveryTerms}`);
    if (data.paymentTerms) doc.text(`Payment Terms: ${data.paymentTerms}`);
    if (data.termsAndConditions) doc.text(`Terms & Conditions: ${data.termsAndConditions}`);

    doc.end();
    return done;
  }
}

export const pdfGenerator: PdfGenerator = new PdfKitGenerator();
