import { useState } from 'react';
import { Alert, Linking, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Badge, Button, Card, ErrorState, Input, Loader, Modal, ScreenContainer } from '@components/index';
import { describeError, formatCurrency, formatDate } from '@utils/index';
import type { MainStackParamList } from '@navigation/types';
import { useAppSelector } from '@store/hooks';
import { PURCHASE_ORDER_STATUS_BADGE_VARIANT, PURCHASE_ORDER_STATUS_LABEL } from '../components';
import {
  useCancelPurchaseOrderMutation,
  useGetPurchaseOrderActivityQuery,
  useGetPurchaseOrderByIdQuery,
  useSendPurchaseOrderToVendorMutation,
  useSubmitPurchaseOrderMutation,
} from '../services/purchase-orders.api';
import type { PurchaseOrderSendChannel } from '../types/purchase-orders.types';
import { GrnCard } from '@modules/grn/components';
import { useGetGrnsQuery } from '@modules/grn/services/grn.api';
import { InvoiceCard } from '@modules/invoices/components';
import { useGetInvoicesQuery } from '@modules/invoices/services/invoices.api';
import { PaymentCard } from '@modules/payments/components';
import { useGetPaymentsQuery } from '@modules/payments/services/payments.api';

type Props = NativeStackScreenProps<MainStackParamList, 'PurchaseOrderDetails'>;

const GRN_ELIGIBLE_STATUSES = new Set(['SENT_TO_VENDOR', 'VENDOR_ACCEPTED']);

const TIMESTAMP_FORMAT: Intl.DateTimeFormatOptions = {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
};

// Matches the backend's own `CANCELLABLE_PURCHASE_ORDER_STATUSES` exactly —
// once sent to the vendor (or if a GRN/Invoice/Payment already exists,
// which the server checks too), cancellation is no longer offered.
const CANCELLABLE = new Set(['DRAFT', 'SUBMITTED']);

/**
 * Purchase Order detail — auto-copied vendor/items/pricing from the
 * finalized quotation it was raised against, plus the Draft -> Submitted
 * (locked) -> Sent to Vendor lifecycle. "No edit after submit" is enforced
 * server-side; this screen has no edit form for that same reason — the
 * only actions offered past Draft are Submit, Send, and Cancel.
 */
export function PurchaseOrderDetailsScreen({ route, navigation }: Props) {
  const { purchaseOrderId } = route.params;
  const permissions = useAppSelector((state) => state.auth.user?.permissions) ?? [];
  const canSubmit = permissions.includes('purchase-orders:submit');
  const canSend = permissions.includes('purchase-orders:send');
  const canCancel = permissions.includes('purchase-orders:cancel');
  const canRecordGrn = permissions.includes('grn:create');

  const { data: po, isFetching, isError, refetch } = useGetPurchaseOrderByIdQuery(purchaseOrderId, {
    refetchOnMountOrArgChange: true,
  });
  const { data: activity, isFetching: isLoadingActivity } = useGetPurchaseOrderActivityQuery(purchaseOrderId);
  const { data: grns } = useGetGrnsQuery({ purchaseOrder: purchaseOrderId });
  const canViewInvoices = permissions.includes('invoices:read');
  const { data: invoices } = useGetInvoicesQuery({ purchaseOrder: purchaseOrderId }, { skip: !canViewInvoices });
  const canViewPayments = permissions.includes('payments:read');
  const { data: payments } = useGetPaymentsQuery({ purchaseOrder: purchaseOrderId }, { skip: !canViewPayments });
  const [submitPurchaseOrder, { isLoading: isSubmitting }] = useSubmitPurchaseOrderMutation();
  const [sendToVendor, { isLoading: isSending }] = useSendPurchaseOrderToVendorMutation();
  const [cancelPurchaseOrder, { isLoading: isCancelling }] = useCancelPurchaseOrderMutation();

  const [selectedChannels, setSelectedChannels] = useState<PurchaseOrderSendChannel[]>(['EMAIL']);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  if (isFetching && !po) {
    return (
      <ScreenContainer title="Purchase Order" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError || !po) {
    return (
      <ScreenContainer title="Purchase Order" showBack scrollable={false}>
        <ErrorState title="Couldn't load purchase order" description="Check your connection and try again." onRetry={refetch} />
      </ScreenContainer>
    );
  }

  const toggleChannel = (channel: PurchaseOrderSendChannel) => {
    setSelectedChannels((prev) => (prev.includes(channel) ? prev.filter((c) => c !== channel) : [...prev, channel]));
  };

  const handleSubmit = () => {
    Alert.alert('Submit purchase order?', 'Once submitted this purchase order is locked — no further edits are possible.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Submit',
        onPress: () => {
          void submitPurchaseOrder(purchaseOrderId)
            .unwrap()
            .catch((error: unknown) => Alert.alert('Could not submit', describeError(error)));
        },
      },
    ]);
  };

  const handleSend = async () => {
    if (selectedChannels.length === 0) {
      Alert.alert('Select a channel', 'Choose Email and/or WhatsApp before sending.');
      return;
    }
    try {
      const result = await sendToVendor({ id: purchaseOrderId, data: { channels: selectedChannels } }).unwrap();
      if (result.whatsappShareLink) {
        await Linking.openURL(result.whatsappShareLink);
      } else {
        Alert.alert('Purchase Order Successfully Sent');
      }
    } catch (error) {
      Alert.alert('Could not send', describeError(error));
    }
  };

  const handleCancel = () => {
    if (!cancelReason.trim()) return;
    void cancelPurchaseOrder({ id: purchaseOrderId, reason: cancelReason })
      .unwrap()
      .then(() => {
        setIsCancelModalOpen(false);
        setCancelReason('');
      })
      .catch((error: unknown) => Alert.alert('Could not cancel', describeError(error)));
  };

  return (
    <ScreenContainer title={po.poNumber} showBack>
      <Card shadow="sm" className="mb-md">
        <View className="mb-sm flex-row items-center justify-between">
          <Text className="text-lg font-bold text-neutral-900">{po.poNumber}</Text>
          <Badge label={PURCHASE_ORDER_STATUS_LABEL[po.status]} variant={PURCHASE_ORDER_STATUS_BADGE_VARIANT[po.status]} />
        </View>
        <DetailRow label="Requirement" value={`${po.requirement.requirementNumber} — ${po.requirement.title}`} />
        <DetailRow label="Quotation" value={po.quotation.quotationReferenceNumber ?? '—'} />
        <DetailRow label="Department" value={po.department.name} />
        <DetailRow label="Financial Year" value={po.financialYear} />
        <DetailRow label="PO Date" value={formatDate(po.poDate)} />
        <DetailRow
          label="Created By"
          value={po.createdBy ? `${po.createdBy.firstName} ${po.createdBy.lastName}` : '—'}
        />
        <DetailRow label="Total Amount" value={formatCurrency(po.totalAmount, po.currency)} />
      </Card>

      <Text className="mb-sm text-sm font-semibold text-neutral-900">Vendor</Text>
      <Card shadow="sm" className="mb-md">
        <DetailRow label="Company" value={po.vendorSnapshot.companyName} />
        <DetailRow label="Address" value={po.vendorSnapshot.address} />
        {po.vendorSnapshot.gstin ? <DetailRow label="GSTIN" value={po.vendorSnapshot.gstin} /> : null}
        <DetailRow label="Contact" value={po.vendorSnapshot.contactPerson} />
        <DetailRow label="Phone" value={po.vendorSnapshot.phone} />
        <DetailRow label="Email" value={po.vendorSnapshot.email} />
      </Card>

      <Text className="mb-sm text-sm font-semibold text-neutral-900">Items</Text>
      {po.items.map((item) => (
        <Card key={item.id} shadow="sm" className="mb-sm">
          <Text className="text-sm font-semibold text-neutral-900">{item.itemName}</Text>
          <Text className="mt-[2px] text-xs text-neutral-500">
            {item.quantity} {item.unit} × {formatCurrency(item.unitPrice, po.currency)}
          </Text>
          <View className="mt-xs flex-row items-center justify-between">
            <Text className="text-xs text-neutral-500">
              {item.discountPercent}% discount · {item.gstRate}% GST
            </Text>
            <Text className="text-sm font-semibold text-neutral-900">{formatCurrency(item.totalPrice, po.currency)}</Text>
          </View>
        </Card>
      ))}

      <Text className="mb-sm mt-md text-sm font-semibold text-neutral-900">Terms</Text>
      <Card shadow="sm" className="mb-md">
        <DetailRow label="Expected Delivery" value={po.expectedDeliveryDate ? formatDate(po.expectedDeliveryDate) : '—'} />
        <DetailRow label="Delivery Address" value={po.deliveryAddress ?? '—'} />
        <DetailRow label="Delivery Terms" value={po.deliveryTerms ?? '—'} />
        <DetailRow label="Payment Terms" value={po.paymentTerms ?? '—'} />
        {po.termsAndConditions ? <DetailRow label="Terms & Conditions" value={po.termsAndConditions} /> : null}
      </Card>

      {po.status === 'CANCELLED' && po.cancelReason ? (
        <Card shadow="sm" className="mb-md border border-danger-200 bg-danger-50">
          <Text className="text-sm font-semibold text-danger-700">Cancelled</Text>
          <Text className="mt-[2px] text-xs text-danger-600">{po.cancelReason}</Text>
          {po.cancelledAt ? <Text className="mt-[2px] text-xs text-danger-500">{formatDate(po.cancelledAt, TIMESTAMP_FORMAT)}</Text> : null}
        </Card>
      ) : null}

      {po.status === 'DRAFT' && canSubmit ? (
        <View className="mb-md">
          <Button label="Submit Purchase Order" onPress={handleSubmit} loading={isSubmitting} fullWidth />
        </View>
      ) : null}

      {(po.status === 'SUBMITTED' || po.status === 'SENT_TO_VENDOR') && canSend ? (
        <Card shadow="sm" className="mb-md">
          <Text className="mb-sm text-sm font-semibold text-neutral-900">Send to Vendor</Text>
          <View className="mb-sm flex-row gap-x-sm">
            {(['EMAIL', 'WHATSAPP'] as const).map((channel) => {
              const isSelected = selectedChannels.includes(channel);
              return (
                <Button
                  key={channel}
                  label={channel === 'EMAIL' ? 'Email' : 'WhatsApp'}
                  variant={isSelected ? 'primary' : 'outline'}
                  onPress={() => toggleChannel(channel)}
                />
              );
            })}
          </View>
          <Button
            label={po.status === 'SENT_TO_VENDOR' ? 'Resend to Vendor' : 'Send to Vendor'}
            onPress={() => void handleSend()}
            loading={isSending}
            fullWidth
          />
          {po.sentAt ? (
            <Text className="mt-sm text-xs text-neutral-500">
              Last sent via {po.sentVia.join(', ')} on {formatDate(po.sentAt, TIMESTAMP_FORMAT)}
            </Text>
          ) : null}
        </Card>
      ) : null}

      {po.pdfUrl ? (
        <View className="mb-md">
          <Button label="Open Purchase Order PDF" variant="outline" onPress={() => void Linking.openURL(po.pdfUrl!)} fullWidth />
        </View>
      ) : null}

      {(grns?.items.length ?? 0) > 0 ? (
        <>
          <Text className="mb-sm text-sm font-semibold text-neutral-900">Goods Receipt Notes</Text>
          {grns?.items.map((grn) => (
            <GrnCard key={grn.id} grn={grn} onPress={() => navigation.navigate('GrnDetails', { grnId: grn.id })} />
          ))}
        </>
      ) : null}

      {canRecordGrn && GRN_ELIGIBLE_STATUSES.has(po.status) ? (
        <View className="mb-md">
          <Button
            label="Record GRN"
            variant="outline"
            onPress={() => navigation.navigate('RecordGrn', { purchaseOrderId })}
            fullWidth
          />
        </View>
      ) : null}

      {canViewInvoices && (invoices?.items.length ?? 0) > 0 ? (
        <>
          <Text className="mb-sm text-sm font-semibold text-neutral-900">Invoices</Text>
          {invoices?.items.map((invoice) => (
            <InvoiceCard key={invoice.id} invoice={invoice} onPress={() => navigation.navigate('InvoiceDetails', { invoiceId: invoice.id })} />
          ))}
        </>
      ) : null}

      {canViewPayments && (payments?.items.length ?? 0) > 0 ? (
        <>
          <Text className="mb-sm text-sm font-semibold text-neutral-900">Payments</Text>
          {payments?.items.map((payment) => (
            <PaymentCard key={payment.id} payment={payment} onPress={() => navigation.navigate('PaymentDetails', { paymentId: payment.id })} />
          ))}
        </>
      ) : null}

      {canCancel && CANCELLABLE.has(po.status) ? (
        <View className="mb-md">
          <Button label="Cancel Purchase Order" variant="danger" onPress={() => setIsCancelModalOpen(true)} fullWidth />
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

      <Modal visible={isCancelModalOpen} onClose={() => setIsCancelModalOpen(false)} title="Cancel purchase order">
        <Input
          label="Reason"
          value={cancelReason}
          onChangeText={setCancelReason}
          placeholder="Why is this purchase order being cancelled?"
          multiline
        />
        <View className="mt-md">
          <Button label="Confirm cancellation" variant="danger" onPress={handleCancel} loading={isCancelling} fullWidth />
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
