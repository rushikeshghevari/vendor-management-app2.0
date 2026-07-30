import { Pressable, Text, View } from 'react-native';
import { Badge, Card } from '@components/index';
import { formatDate } from '@utils/index';
import type { GrnSummary } from '../types/grn.types';
import { GRN_STATUS_BADGE_VARIANT, GRN_STATUS_LABEL } from './grnStatusMeta';

export interface GrnCardProps {
  grn: GrnSummary;
  onPress: () => void;
}

export function GrnCard({ grn, onPress }: GrnCardProps) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={grn.grnNumber}>
      <Card shadow="sm" className="mb-sm">
        <View className="flex-row items-start justify-between">
          <View className="flex-1 pr-sm">
            <Text className="text-base font-semibold text-neutral-900" numberOfLines={1}>
              {grn.grnNumber}
            </Text>
            <Text className="mt-[2px] text-xs text-neutral-500" numberOfLines={1}>
              {grn.purchaseOrder.poNumber} · {grn.vendor.companyName}
            </Text>
          </View>
          <Badge label={GRN_STATUS_LABEL[grn.status]} variant={GRN_STATUS_BADGE_VARIANT[grn.status]} />
        </View>
        <View className="mt-sm flex-row items-center justify-between">
          <Text className="text-xs text-neutral-500">Received {formatDate(grn.receivedDate)}</Text>
          {grn.isFullyReceived ? <Badge label="Fully Received" variant="success" /> : null}
        </View>
      </Card>
    </Pressable>
  );
}
