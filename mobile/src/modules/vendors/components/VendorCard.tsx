import { Pressable, Text, View } from 'react-native';
import { Badge, Card } from '@components/index';
import type { VendorSummary } from '../types/vendors.types';
import { VENDOR_STATUS_BADGE_VARIANT, VENDOR_STATUS_LABEL, VENDOR_TYPE_LABEL } from './vendorStatusMeta';

export interface VendorCardProps {
  vendor: VendorSummary;
  onPress: () => void;
}

/** List-row card: company name, vendor code/type, contact, status badge. */
export function VendorCard({ vendor, onPress }: VendorCardProps) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={vendor.companyName}>
      <Card shadow="sm" className="mb-sm">
        <View className="flex-row items-start justify-between">
          <Text className="flex-1 pr-sm text-base font-semibold text-neutral-900" numberOfLines={2}>
            {vendor.companyName}
          </Text>
          <Badge label={VENDOR_STATUS_LABEL[vendor.status]} variant={VENDOR_STATUS_BADGE_VARIANT[vendor.status]} />
        </View>

        <Text className="mt-xs text-xs text-neutral-500" numberOfLines={1}>
          {vendor.vendorCode} · {VENDOR_TYPE_LABEL[vendor.vendorType]}
        </Text>

        <Text className="mt-sm text-xs text-neutral-500" numberOfLines={1}>
          {vendor.email} · {vendor.mobileNumber}
        </Text>
      </Card>
    </Pressable>
  );
}
