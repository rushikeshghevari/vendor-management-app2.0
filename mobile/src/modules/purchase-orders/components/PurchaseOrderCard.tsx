import { Pressable, Text, View } from 'react-native';
import { Badge, Card } from '@components/index';
import { formatCurrency, formatDate } from '@utils/index';
import type { PurchaseOrderSummary } from '../types/purchase-orders.types';
import { PURCHASE_ORDER_STATUS_BADGE_VARIANT, PURCHASE_ORDER_STATUS_LABEL } from './purchaseOrderStatusMeta';

export interface PurchaseOrderCardProps {
  purchaseOrder: PurchaseOrderSummary;
  onPress: () => void;
}

export function PurchaseOrderCard({ purchaseOrder, onPress }: PurchaseOrderCardProps) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={purchaseOrder.poNumber}>
      <Card shadow="sm" className="mb-sm">
        <View className="flex-row items-start justify-between">
          <View className="flex-1 pr-sm">
            <Text className="text-base font-semibold text-neutral-900" numberOfLines={1}>
              {purchaseOrder.poNumber}
            </Text>
            <Text className="mt-[2px] text-xs text-neutral-500" numberOfLines={1}>
              {purchaseOrder.department.name} · {purchaseOrder.vendor.companyName}
            </Text>
          </View>
          <Badge
            label={PURCHASE_ORDER_STATUS_LABEL[purchaseOrder.status]}
            variant={PURCHASE_ORDER_STATUS_BADGE_VARIANT[purchaseOrder.status]}
          />
        </View>
        <View className="mt-sm flex-row items-center justify-between">
          <Text className="text-lg font-bold text-neutral-900">
            {formatCurrency(purchaseOrder.totalAmount, purchaseOrder.currency)}
          </Text>
          <Text className="text-xs text-neutral-400">{formatDate(purchaseOrder.createdAt)}</Text>
        </View>
        {purchaseOrder.createdBy ? (
          <View className="mt-sm border-t border-neutral-100 pt-sm">
            <Text className="text-xs text-neutral-400">
              Created by {purchaseOrder.createdBy.firstName} {purchaseOrder.createdBy.lastName}
            </Text>
          </View>
        ) : null}
      </Card>
    </Pressable>
  );
}
