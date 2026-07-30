import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Badge, Button, Card, ErrorState, Input, Loader, Modal, ScreenContainer } from '@components/index';
import { describeError, formatDate } from '@utils/index';
import type { MainStackParamList } from '@navigation/types';
import { useAppSelector } from '@store/hooks';
import { GRN_STATUS_BADGE_VARIANT, GRN_STATUS_LABEL } from '../components';
import { useGetGrnActivityQuery, useGetGrnByIdQuery, useRejectGrnMutation, useVerifyGrnMutation } from '../services/grn.api';

type Props = NativeStackScreenProps<MainStackParamList, 'GrnDetails'>;

const TIMESTAMP_FORMAT: Intl.DateTimeFormatOptions = {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
};

/**
 * GRN detail — immutable once created (see `GrnService`'s own class doc
 * comment): the only actions ever offered here are Verify/Reject
 * (Accounts, `grn:verify`), never an edit. Everyone else with `grn:read`
 * sees the exact same read-only screen.
 */
export function GrnDetailsScreen({ route, navigation }: Props) {
  const { grnId } = route.params;
  const permissions = useAppSelector((state) => state.auth.user?.permissions) ?? [];
  const canVerify = permissions.includes('grn:verify');
  const canCreateInvoice = permissions.includes('invoices:create');

  const { data: grn, isFetching, isError, refetch } = useGetGrnByIdQuery(grnId, { refetchOnMountOrArgChange: true });
  const { data: activity, isFetching: isLoadingActivity } = useGetGrnActivityQuery(grnId);
  const [verifyGrn, { isLoading: isVerifying }] = useVerifyGrnMutation();
  const [rejectGrn, { isLoading: isRejecting }] = useRejectGrnMutation();

  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  if (isFetching && !grn) {
    return (
      <ScreenContainer title="GRN" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError || !grn) {
    return (
      <ScreenContainer title="GRN" showBack scrollable={false}>
        <ErrorState title="Couldn't load this GRN" onRetry={refetch} />
      </ScreenContainer>
    );
  }

  const handleVerify = () => {
    Alert.alert('Verify this GRN?', 'This confirms the recorded receipt and updates the purchase order accordingly.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Verify',
        onPress: () => {
          void verifyGrn({ id: grnId, data: {} })
            .unwrap()
            .catch((error: unknown) => Alert.alert('Could not verify', describeError(error)));
        },
      },
    ]);
  };

  const handleReject = () => {
    if (!rejectReason.trim()) {
      Alert.alert('Reason required', 'Please explain why this GRN is being rejected.');
      return;
    }
    void rejectGrn({ id: grnId, data: { reason: rejectReason.trim() } })
      .unwrap()
      .then(() => {
        setIsRejectModalOpen(false);
        setRejectReason('');
      })
      .catch((error: unknown) => Alert.alert('Could not reject', describeError(error)));
  };

  const canDecide = canVerify && grn.status === 'PENDING_VERIFICATION';

  return (
    <ScreenContainer title={grn.grnNumber} showBack>
      <Card shadow="sm" className="mb-md">
        <View className="mb-sm flex-row items-center justify-between">
          <Text className="text-lg font-bold text-neutral-900">{grn.grnNumber}</Text>
          <Badge label={GRN_STATUS_LABEL[grn.status]} variant={GRN_STATUS_BADGE_VARIANT[grn.status]} />
        </View>
        <DetailRow label="Purchase Order" value={grn.purchaseOrder.poNumber} />
        <DetailRow label="Vendor" value={grn.vendor.companyName} />
        <DetailRow label="Department" value={grn.department.name} />
        <DetailRow label="Received By" value={grn.receivedBy ? `${grn.receivedBy.firstName} ${grn.receivedBy.lastName}` : '—'} />
        <DetailRow label="Received Date" value={formatDate(grn.receivedDate)} />
        {grn.isFullyReceived ? <DetailRow label="Fully Received" value="Yes" /> : null}
      </Card>

      <Text className="mb-sm text-sm font-semibold text-neutral-900">Items</Text>
      {grn.items.map((item, index) => (
        <Card key={`${item.purchaseOrderItem}-${index}`} shadow="sm" className="mb-sm">
          <Text className="text-sm font-semibold text-neutral-900">{item.itemName}</Text>
          <Text className="mt-[2px] text-xs text-neutral-500">
            Ordered {item.orderedQuantity} {item.unit} · Received {item.receivedQuantity} {item.unit}
          </Text>
          <View className="mt-xs flex-row items-center justify-between">
            <Text className="text-xs text-neutral-500">
              Accepted {item.acceptedQuantity} · Rejected {item.rejectedQuantity} · {item.condition}
            </Text>
          </View>
          {item.rejectionReason ? <Text className="mt-xs text-xs text-danger-600">Reason: {item.rejectionReason}</Text> : null}
          {item.remarks ? <Text className="mt-xs text-xs text-neutral-500">{item.remarks}</Text> : null}
        </Card>
      ))}

      {grn.remarks ? (
        <Card shadow="sm" className="mb-md">
          <Text className="text-xs font-medium text-neutral-600">Remarks</Text>
          <Text className="mt-xs text-sm text-neutral-800">{grn.remarks}</Text>
        </Card>
      ) : null}

      {(grn.status === 'VERIFIED' || grn.status === 'REJECTED') && grn.verifiedBy ? (
        <Card shadow="sm" className="mb-md">
          <Text className="text-xs font-medium text-neutral-600">{grn.status === 'VERIFIED' ? 'Verified By' : 'Rejected By'}</Text>
          <Text className="mt-xs text-sm text-neutral-800">
            {grn.verifiedBy.firstName} {grn.verifiedBy.lastName} · {grn.verifiedAt ? formatDate(grn.verifiedAt, TIMESTAMP_FORMAT) : ''}
          </Text>
          {grn.verificationRemarks ? <Text className="mt-xs text-xs text-neutral-500">{grn.verificationRemarks}</Text> : null}
        </Card>
      ) : null}

      {canDecide ? (
        <View className="mb-md flex-row gap-x-sm">
          <View className="flex-1">
            <Button label="Reject" variant="danger" onPress={() => setIsRejectModalOpen(true)} fullWidth />
          </View>
          <View className="flex-1">
            <Button label="Verify" onPress={handleVerify} loading={isVerifying} fullWidth />
          </View>
        </View>
      ) : null}

      {canCreateInvoice && grn.status === 'VERIFIED' ? (
        <View className="mb-md">
          <Button
            label="Create Invoice"
            variant="outline"
            onPress={() => navigation.navigate('CreateInvoice', { grnId })}
            fullWidth
          />
        </View>
      ) : null}

      <Text className="mb-sm mt-lg text-sm font-semibold text-neutral-900">Activity Timeline</Text>
      {isLoadingActivity && !activity ? (
        <Loader />
      ) : (activity?.length ?? 0) === 0 ? (
        <Text className="mb-2xl text-xs text-neutral-400">No activity yet.</Text>
      ) : (
        <View className="mb-2xl">
          {activity?.map((entry, index) => (
            <View key={`act-${entry.id}-${index}`} className="mb-sm flex-row items-start">
              <View className="mr-sm mt-[6px] h-[6px] w-[6px] rounded-full bg-primary-500" />
              <View className="flex-1">
                <Text className="text-sm text-neutral-800">{entry.description}</Text>
                <Text className="mt-[2px] text-xs text-neutral-400">{formatDate(entry.createdAt, TIMESTAMP_FORMAT)}</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      <Modal visible={isRejectModalOpen} onClose={() => setIsRejectModalOpen(false)} title="Reject GRN">
        <Input
          label="Reason"
          value={rejectReason}
          onChangeText={setRejectReason}
          placeholder="Why is this GRN being rejected?"
          multiline
        />
        <View className="mt-md">
          <Button label="Confirm rejection" variant="danger" onPress={handleReject} loading={isRejecting} fullWidth />
        </View>
      </Modal>
    </ScreenContainer>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="mb-xs flex-row items-start justify-between">
      <Text className="mr-sm text-xs text-neutral-500">{label}</Text>
      <Text className="flex-1 text-right text-xs font-medium text-neutral-800">{value}</Text>
    </View>
  );
}
