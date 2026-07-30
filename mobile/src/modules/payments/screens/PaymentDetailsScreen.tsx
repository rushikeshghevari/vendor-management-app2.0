import { Alert, Linking, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Badge, Button, Card, ErrorState, Loader, ScreenContainer } from '@components/index';
import { describeError, formatCurrency, formatDate } from '@utils/index';
import type { MainStackParamList } from '@navigation/types';
import { useAppSelector } from '@store/hooks';
import { PAYMENT_STATUS_BADGE_VARIANT, PAYMENT_STATUS_LABEL } from '../components';
import { useGetPaymentActivityQuery, useGetPaymentByIdQuery, useReleasePaymentMutation } from '../services/payments.api';

type Props = NativeStackScreenProps<MainStackParamList, 'PaymentDetails'>;

const TIMESTAMP_FORMAT: Intl.DateTimeFormatOptions = {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
};

/**
 * Payment detail — no edit form, ever: PENDING offers only "Release"
 * (Payment Department, `payments:release`), which also marks the linked
 * invoice PAID. Everyone else with `payments:read` sees the exact same
 * read-only screen.
 */
export function PaymentDetailsScreen({ route }: Props) {
  const { paymentId } = route.params;
  const permissions = useAppSelector((state) => state.auth.user?.permissions) ?? [];
  const canRelease = permissions.includes('payments:release');

  const { data: payment, isFetching, isError, refetch } = useGetPaymentByIdQuery(paymentId, { refetchOnMountOrArgChange: true });
  const { data: activity, isFetching: isLoadingActivity } = useGetPaymentActivityQuery(paymentId);
  const [releasePayment, { isLoading: isReleasing }] = useReleasePaymentMutation();

  if (isFetching && !payment) {
    return (
      <ScreenContainer title="Payment" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError || !payment) {
    return (
      <ScreenContainer title="Payment" showBack scrollable={false}>
        <ErrorState title="Couldn't load this payment" onRetry={refetch} />
      </ScreenContainer>
    );
  }

  const handleRelease = () => {
    Alert.alert('Release this payment?', 'This confirms the payment was successful and marks the invoice as paid.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Release',
        onPress: () => {
          void releasePayment(paymentId)
            .unwrap()
            .catch((error: unknown) => Alert.alert('Could not release', describeError(error)));
        },
      },
    ]);
  };

  return (
    <ScreenContainer title={payment.paymentNumber} showBack>
      <Card shadow="sm" className="mb-md">
        <View className="mb-sm flex-row items-center justify-between">
          <Text className="text-lg font-bold text-neutral-900">{payment.paymentNumber}</Text>
          <Badge label={PAYMENT_STATUS_LABEL[payment.status]} variant={PAYMENT_STATUS_BADGE_VARIANT[payment.status]} />
        </View>
        <DetailRow label="Invoice" value={payment.invoice.invoiceNumber} />
        <DetailRow label="Purchase Order" value={payment.purchaseOrder?.poNumber ?? '—'} />
        <DetailRow label="Vendor" value={payment.vendor.companyName} />
        <DetailRow label="Amount" value={formatCurrency(payment.amount, payment.currency)} />
        <DetailRow label="Method" value={payment.paymentMethod.replace(/_/g, ' ')} />
        <DetailRow label="UTR / Transaction No." value={payment.transactionReference} />
        <DetailRow label="Payment Date" value={formatDate(payment.paymentDate)} />
        <DetailRow
          label="Recorded By"
          value={payment.processedBy ? `${payment.processedBy.firstName} ${payment.processedBy.lastName}` : '—'}
        />
      </Card>

      {payment.remarks ? (
        <Card shadow="sm" className="mb-md">
          <Text className="text-xs font-medium text-neutral-600">Remarks</Text>
          <Text className="mt-xs text-sm text-neutral-800">{payment.remarks}</Text>
        </Card>
      ) : null}

      {payment.attachments.length > 0 ? (
        <>
          <Text className="mb-sm text-sm font-semibold text-neutral-900">Payment Proof</Text>
          {payment.attachments.map((file) => (
            <Card key={file.id} shadow="sm" className="mb-sm">
              <Button label={file.originalName} variant="outline" onPress={() => void Linking.openURL(file.url)} fullWidth />
            </Card>
          ))}
        </>
      ) : null}

      {payment.status === 'COMPLETED' && payment.releasedBy ? (
        <Card shadow="sm" className="mb-md">
          <Text className="text-xs font-medium text-neutral-600">Released By</Text>
          <Text className="mt-xs text-sm text-neutral-800">
            {payment.releasedBy.firstName} {payment.releasedBy.lastName} ·{' '}
            {payment.releasedAt ? formatDate(payment.releasedAt, TIMESTAMP_FORMAT) : ''}
          </Text>
        </Card>
      ) : null}

      {canRelease && payment.status === 'PENDING' ? (
        <View className="mb-md">
          <Button label="Release Payment" onPress={handleRelease} loading={isReleasing} fullWidth />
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
