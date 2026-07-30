import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Badge, Button, Card, ErrorState, Input, Loader, Modal, ScreenContainer } from '@components/index';
import { describeError, formatCurrency, formatDate } from '@utils/index';
import type { MainStackParamList } from '@navigation/types';
import { useAppSelector } from '@store/hooks';
import { INVOICE_STATUS_BADGE_VARIANT, INVOICE_STATUS_LABEL } from '../components';
import {
  useGetInvoiceActivityQuery,
  useGetInvoiceByIdQuery,
  useRejectInvoiceMutation,
  useSubmitInvoiceMutation,
  useVerifyInvoiceMutation,
} from '../services/invoices.api';

type Props = NativeStackScreenProps<MainStackParamList, 'InvoiceDetails'>;

const TIMESTAMP_FORMAT: Intl.DateTimeFormatOptions = {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
};

/**
 * Invoice detail — no edit form, ever (see `InvoicesService`'s own class
 * doc comment): DRAFT offers only "Submit" (its own creator), SUBMITTED
 * offers only Verify/Reject (Accounts, `invoices:verify`). Everyone else
 * with `invoices:read` sees the exact same read-only screen.
 */
export function InvoiceDetailsScreen({ route, navigation }: Props) {
  const { invoiceId } = route.params;
  const permissions = useAppSelector((state) => state.auth.user?.permissions) ?? [];
  const canVerify = permissions.includes('invoices:verify');
  const canCreatePayment = permissions.includes('payments:create');
  const currentUserId = useAppSelector((state) => state.auth.user?.id);

  const { data: invoice, isFetching, isError, refetch } = useGetInvoiceByIdQuery(invoiceId, { refetchOnMountOrArgChange: true });
  const { data: activity, isFetching: isLoadingActivity } = useGetInvoiceActivityQuery(invoiceId);
  const [submitInvoice, { isLoading: isSubmitting }] = useSubmitInvoiceMutation();
  const [verifyInvoice, { isLoading: isVerifying }] = useVerifyInvoiceMutation();
  const [rejectInvoice, { isLoading: isRejecting }] = useRejectInvoiceMutation();

  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  if (isFetching && !invoice) {
    return (
      <ScreenContainer title="Invoice" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError || !invoice) {
    return (
      <ScreenContainer title="Invoice" showBack scrollable={false}>
        <ErrorState title="Couldn't load this invoice" onRetry={refetch} />
      </ScreenContainer>
    );
  }

  const isCreator = invoice.createdBy?.id === currentUserId;

  const handleSubmit = () => {
    Alert.alert('Submit this invoice?', 'Once submitted, Accounts will verify it against the purchase order and GRN.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Submit',
        onPress: () => {
          void submitInvoice(invoiceId)
            .unwrap()
            .catch((error: unknown) => Alert.alert('Could not submit', describeError(error)));
        },
      },
    ]);
  };

  const handleVerify = () => {
    Alert.alert('Verify this invoice?', 'This confirms the invoice matches the purchase order and GRN.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Verify',
        onPress: () => {
          void verifyInvoice({ id: invoiceId, data: {} })
            .unwrap()
            .catch((error: unknown) => Alert.alert('Could not verify', describeError(error)));
        },
      },
    ]);
  };

  const handleReject = () => {
    if (!rejectReason.trim()) {
      Alert.alert('Reason required', 'Please explain why this invoice is being rejected.');
      return;
    }
    void rejectInvoice({ id: invoiceId, data: { reason: rejectReason.trim() } })
      .unwrap()
      .then(() => {
        setIsRejectModalOpen(false);
        setRejectReason('');
      })
      .catch((error: unknown) => Alert.alert('Could not reject', describeError(error)));
  };

  const canDecide = canVerify && invoice.status === 'SUBMITTED';

  return (
    <ScreenContainer title={invoice.invoiceNumber} showBack>
      <Card shadow="sm" className="mb-md">
        <View className="mb-sm flex-row items-center justify-between">
          <Text className="text-lg font-bold text-neutral-900">{invoice.invoiceNumber}</Text>
          <Badge label={INVOICE_STATUS_LABEL[invoice.status]} variant={INVOICE_STATUS_BADGE_VARIANT[invoice.status]} />
        </View>
        <DetailRow label="Vendor Invoice No." value={invoice.vendorInvoiceNumber} />
        <DetailRow label="Purchase Order" value={invoice.purchaseOrder.poNumber} />
        <DetailRow label="GRN" value={invoice.grn?.grnNumber ?? '—'} />
        <DetailRow label="Vendor" value={invoice.vendor.companyName} />
        <DetailRow label="Department" value={invoice.department.name} />
        <DetailRow label="Invoice Date" value={formatDate(invoice.invoiceDate)} />
        <DetailRow label="Due Date" value={formatDate(invoice.dueDate)} />
        <DetailRow label="Total Amount" value={formatCurrency(invoice.totalAmount, invoice.currency)} />
      </Card>

      <Text className="mb-sm text-sm font-semibold text-neutral-900">Items</Text>
      {invoice.items.map((item, index) => (
        <Card key={`${item.purchaseOrderItem}-${index}`} shadow="sm" className="mb-sm">
          <Text className="text-sm font-semibold text-neutral-900">{item.itemName}</Text>
          <Text className="mt-[2px] text-xs text-neutral-500">
            {item.quantity} {item.unit} × {formatCurrency(item.unitPrice, invoice.currency)}
          </Text>
          <View className="mt-xs flex-row items-center justify-between">
            <Text className="text-xs text-neutral-500">
              {item.discountPercent}% discount · {item.taxRate}% tax
            </Text>
            <Text className="text-sm font-semibold text-neutral-900">{formatCurrency(item.totalPrice, invoice.currency)}</Text>
          </View>
        </Card>
      ))}

      <Card shadow="sm" className="mb-md">
        <DetailRow label="Subtotal" value={formatCurrency(invoice.subtotal, invoice.currency)} />
        <DetailRow label="Tax" value={formatCurrency(invoice.totalTax, invoice.currency)} />
        <DetailRow label="Total" value={formatCurrency(invoice.totalAmount, invoice.currency)} />
      </Card>

      {invoice.remarks ? (
        <Card shadow="sm" className="mb-md">
          <Text className="text-xs font-medium text-neutral-600">Remarks</Text>
          <Text className="mt-xs text-sm text-neutral-800">{invoice.remarks}</Text>
        </Card>
      ) : null}

      {(invoice.status === 'VERIFIED' || invoice.status === 'REJECTED') && invoice.verifiedBy ? (
        <Card shadow="sm" className="mb-md">
          <Text className="text-xs font-medium text-neutral-600">{invoice.status === 'VERIFIED' ? 'Verified By' : 'Rejected By'}</Text>
          <Text className="mt-xs text-sm text-neutral-800">
            {invoice.verifiedBy.firstName} {invoice.verifiedBy.lastName} ·{' '}
            {invoice.verifiedAt ? formatDate(invoice.verifiedAt, TIMESTAMP_FORMAT) : ''}
          </Text>
          {invoice.rejectionReason ? <Text className="mt-xs text-xs text-danger-600">Reason: {invoice.rejectionReason}</Text> : null}
          {invoice.verificationRemarks ? <Text className="mt-xs text-xs text-neutral-500">{invoice.verificationRemarks}</Text> : null}
        </Card>
      ) : null}

      {invoice.status === 'DRAFT' && isCreator ? (
        <View className="mb-md">
          <Button label="Submit Invoice" onPress={handleSubmit} loading={isSubmitting} fullWidth />
        </View>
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

      {canCreatePayment && invoice.status === 'VERIFIED' ? (
        <View className="mb-md">
          <Button
            label="Create Payment"
            variant="outline"
            onPress={() => navigation.navigate('CreatePayment', { invoiceId })}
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

      <Modal visible={isRejectModalOpen} onClose={() => setIsRejectModalOpen(false)} title="Reject Invoice">
        <Input
          label="Reason"
          value={rejectReason}
          onChangeText={setRejectReason}
          placeholder="Why is this invoice being rejected?"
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
