import { Pressable, Text, View } from 'react-native';
import { Badge, Card } from '@components/index';
import { formatCurrency, formatDate } from '@utils/index';
import type { InvoiceSummary } from '../types/invoices.types';
import { INVOICE_STATUS_BADGE_VARIANT, INVOICE_STATUS_LABEL } from './invoiceStatusMeta';

export interface InvoiceCardProps {
  invoice: InvoiceSummary;
  onPress: () => void;
}

export function InvoiceCard({ invoice, onPress }: InvoiceCardProps) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={invoice.invoiceNumber}>
      <Card shadow="sm" className="mb-sm">
        <View className="flex-row items-start justify-between">
          <View className="flex-1 pr-sm">
            <Text className="text-base font-semibold text-neutral-900" numberOfLines={1}>
              {invoice.invoiceNumber}
            </Text>
            <Text className="mt-[2px] text-xs text-neutral-500" numberOfLines={1}>
              {invoice.purchaseOrder.poNumber} · {invoice.vendor.companyName}
            </Text>
          </View>
          <Badge label={INVOICE_STATUS_LABEL[invoice.status]} variant={INVOICE_STATUS_BADGE_VARIANT[invoice.status]} />
        </View>
        <View className="mt-sm flex-row items-center justify-between">
          <Text className="text-xs text-neutral-500">Due {formatDate(invoice.dueDate)}</Text>
          <Text className="text-sm font-semibold text-neutral-900">{formatCurrency(invoice.totalAmount, invoice.currency)}</Text>
        </View>
      </Card>
    </Pressable>
  );
}
