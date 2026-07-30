import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { File as FileIcon, Trash2, Upload } from 'lucide-react-native';
import { Button, Card, DatePicker, ErrorState, Input, Loader, ScreenContainer } from '@components/index';
import { colors } from '@theme/index';
import { describeError, toIsoDateLocal } from '@utils/index';
import type { MainStackParamList } from '@navigation/types';
import { useCreatePaymentMutation, useGetPaymentEligibilityQuery } from '../services/payments.api';
import type { PaymentMethod, PickedPaymentProof } from '../types/payments.types';

type Props = NativeStackScreenProps<MainStackParamList, 'CreatePayment'>;

const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
  { value: 'NEFT', label: 'NEFT' },
  { value: 'RTGS', label: 'RTGS' },
  { value: 'UPI', label: 'UPI' },
  { value: 'CHEQUE', label: 'Cheque' },
  { value: 'DEMAND_DRAFT', label: 'Demand Draft' },
  { value: 'CASH', label: 'Cash' },
  { value: 'OTHER', label: 'Other' },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * "Create Payment" — reached only from a VERIFIED invoice's own details
 * screen. Records that a payment was already made (UTR/method/date/
 * proof); this alone does not mark the invoice PAID — that only happens
 * once the payment is released from its own details screen (the
 * "Payment Successful" step).
 */
export function CreatePaymentScreen({ route, navigation }: Props) {
  const { invoiceId } = route.params;
  const { data: eligibility, isFetching, isError, refetch } = useGetPaymentEligibilityQuery(invoiceId);
  const [createPayment, { isLoading: isSubmitting }] = useCreatePaymentMutation();

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('BANK_TRANSFER');
  const [transactionReference, setTransactionReference] = useState('');
  const [paymentDate, setPaymentDate] = useState<string | null>(toIsoDateLocal(new Date()));
  const [remarks, setRemarks] = useState('');
  const [files, setFiles] = useState<PickedPaymentProof[]>([]);

  if (isFetching && !eligibility) {
    return (
      <ScreenContainer title="Create Payment" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError || !eligibility) {
    return (
      <ScreenContainer title="Create Payment" showBack scrollable={false}>
        <ErrorState title="Couldn't load this invoice" onRetry={refetch} />
      </ScreenContainer>
    );
  }

  if (!eligibility.eligible) {
    return (
      <ScreenContainer title="Create Payment" showBack>
        <Card shadow="sm">
          <Text className="text-sm text-neutral-700">{eligibility.reason ?? 'This invoice is not eligible for a payment right now.'}</Text>
        </Card>
      </ScreenContainer>
    );
  }

  const handlePickFiles = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'],
        multiple: true,
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets) return;

      setFiles((prev) => [
        ...prev,
        ...result.assets.map((asset) => ({
          uri: asset.uri,
          name: asset.name,
          mimeType: asset.mimeType ?? 'application/octet-stream',
          size: asset.size,
        })),
      ]);
    } catch (error) {
      Alert.alert('Could not add file', error instanceof Error ? error.message : 'Something went wrong picking that file.');
    }
  };

  const removeFile = (uri: string) => setFiles((prev) => prev.filter((f) => f.uri !== uri));

  const handleSubmit = async () => {
    if (!transactionReference.trim()) {
      Alert.alert('UTR / Transaction number required', 'Enter the bank UTR or transaction reference for this payment.');
      return;
    }
    if (!paymentDate) {
      Alert.alert('Payment date required', 'Select the date this payment was made.');
      return;
    }

    try {
      const payment = await createPayment({
        invoiceId,
        data: {
          paymentMethod,
          transactionReference: transactionReference.trim(),
          paymentDate,
          remarks: remarks.trim() || null,
          files,
        },
      }).unwrap();
      navigation.replace('PaymentDetails', { paymentId: payment.id });
    } catch (error) {
      Alert.alert('Could not record payment', describeError(error));
    }
  };

  return (
    <ScreenContainer title="Create Payment">
      <Text className="mb-sm text-sm font-semibold text-neutral-900">Payment Method</Text>
      <View className="mb-md flex-row flex-wrap gap-x-xs gap-y-xs">
        {PAYMENT_METHODS.map((method) => (
          <Button
            key={method.value}
            label={method.label}
            variant={paymentMethod === method.value ? 'primary' : 'outline'}
            onPress={() => setPaymentMethod(method.value)}
          />
        ))}
      </View>

      <Card shadow="sm" className="mb-md">
        <Input
          label="UTR / Transaction Number"
          value={transactionReference}
          onChangeText={setTransactionReference}
          placeholder="Bank reference number"
        />
        <View className="mt-sm">
          <DatePicker label="Payment Date" value={paymentDate} onChange={setPaymentDate} maximumDate={new Date()} />
        </View>
        <View className="mt-sm">
          <Input label="Remarks (optional)" value={remarks} onChangeText={setRemarks} placeholder="Any additional notes" multiline />
        </View>
      </Card>

      <Text className="mb-sm text-sm font-semibold text-neutral-900">Payment Proof (optional)</Text>
      {files.map((file) => (
        <Card key={file.uri} shadow="sm" className="mb-xs flex-row items-center">
          <FileIcon size={20} color={colors.neutral[400]} />
          <View className="ml-sm flex-1 pr-sm">
            <Text className="text-sm text-neutral-800" numberOfLines={1}>
              {file.name}
            </Text>
            {file.size ? <Text className="text-xs text-neutral-400">{formatBytes(file.size)}</Text> : null}
          </View>
          <Pressable onPress={() => removeFile(file.uri)} accessibilityRole="button" hitSlop={8}>
            <Trash2 size={16} color={colors.danger[600]} />
          </Pressable>
        </Card>
      ))}
      <Pressable
        onPress={() => void handlePickFiles()}
        accessibilityRole="button"
        className="mb-lg mt-xs flex-row items-center justify-center rounded-md border border-dashed border-neutral-300 py-md active:bg-neutral-50"
      >
        <Upload size={16} color={colors.primary[600]} />
        <Text className="ml-xs text-sm font-medium text-primary-600">Add proof (receipt/screenshot)</Text>
      </Pressable>

      <Button label="Record Payment" onPress={() => void handleSubmit()} loading={isSubmitting} fullWidth />
    </ScreenContainer>
  );
}
