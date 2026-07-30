import { Pressable, Text, View } from 'react-native';
import { Badge, Card } from '@components/index';
import { formatCurrency, formatDate } from '@utils/index';
import type { PaymentSummary } from '../types/payments.types';
import { PAYMENT_STATUS_BADGE_VARIANT, PAYMENT_STATUS_LABEL } from './paymentStatusMeta';

export interface PaymentCardProps {
  payment: PaymentSummary;
  onPress: () => void;
}

export function PaymentCard({ payment, onPress }: PaymentCardProps) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={payment.paymentNumber}>
      <Card shadow="sm" className="mb-sm">
        <View className="flex-row items-start justify-between">
          <View className="flex-1 pr-sm">
            <Text className="text-base font-semibold text-neutral-900" numberOfLines={1}>
              {payment.paymentNumber}
            </Text>
            <Text className="mt-[2px] text-xs text-neutral-500" numberOfLines={1}>
              {payment.invoice.invoiceNumber} · {payment.vendor.companyName}
            </Text>
          </View>
          <Badge label={PAYMENT_STATUS_LABEL[payment.status]} variant={PAYMENT_STATUS_BADGE_VARIANT[payment.status]} />
        </View>
        <View className="mt-sm flex-row items-center justify-between">
          <Text className="text-xs text-neutral-500">Paid {formatDate(payment.paymentDate)}</Text>
          <Text className="text-sm font-semibold text-neutral-900">{formatCurrency(payment.amount, payment.currency)}</Text>
        </View>
      </Card>
    </Pressable>
  );
}
