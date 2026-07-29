/**
 * WhatsApp Business API integration placeholder — not implemented yet.
 * Reserves the module boundary for future outbound notifications (e.g.
 * quotation links to vendors, PO/GRN alerts) without coupling feature
 * modules to a specific WhatsApp SDK.
 */
export interface WhatsAppMessage {
  to: string;
  templateName: string;
  variables?: Record<string, string>;
}

export interface WhatsAppProvider {
  send(message: WhatsAppMessage): Promise<void>;
}

/**
 * TODO: implement a concrete provider (e.g. WhatsApp Cloud API) and wire
 * it here once WhatsApp notifications are required.
 */
export const whatsappProvider: WhatsAppProvider | null = null;
