import { useMemo, useState } from 'react';
import { Alert, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Card, ErrorState, Input, Loader, ScreenContainer } from '@components/index';
import { describeError } from '@utils/index';
import type { MainStackParamList } from '@navigation/types';
import { useCreateInvoiceMutation, useGetInvoiceEligibilityQuery } from '../services/invoices.api';
import type { CreateInvoiceItemInput } from '../types/invoices.types';

type Props = NativeStackScreenProps<MainStackParamList, 'CreateInvoice'>;

const today = () => new Date().toISOString().slice(0, 10);

/**
 * "Create Invoice" — reached only from a VERIFIED GRN's own details
 * screen. Item name/unit/price/GST are all auto-populated from
 * `GET /invoices/eligibility/:grnId`; the Department User only chooses
 * the vendor's own invoice number, dates, and how much of the remaining
 * verified quantity to invoice now (partial invoicing) — the server
 * re-validates every quantity again at submit time regardless.
 */
export function CreateInvoiceScreen({ route, navigation }: Props) {
  const { grnId } = route.params;
  const { data: eligibility, isFetching, isError, refetch } = useGetInvoiceEligibilityQuery(grnId);
  const [createInvoice, { isLoading: isSubmitting }] = useCreateInvoiceMutation();

  const [vendorInvoiceNumber, setVendorInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(today());
  const [dueDate, setDueDate] = useState(today());
  const [quantities, setQuantities] = useState<Record<string, string>>({});

  const invoiceableItems = useMemo(() => eligibility?.items.filter((item) => item.invoiceableQuantity > 0) ?? [], [eligibility]);

  if (isFetching && !eligibility) {
    return (
      <ScreenContainer title="Create Invoice" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError || !eligibility) {
    return (
      <ScreenContainer title="Create Invoice" showBack scrollable={false}>
        <ErrorState title="Couldn't load this GRN" onRetry={refetch} />
      </ScreenContainer>
    );
  }

  if (!eligibility.eligible) {
    return (
      <ScreenContainer title="Create Invoice" showBack>
        <Card shadow="sm">
          <Text className="text-sm text-neutral-700">{eligibility.reason ?? 'This GRN is not eligible for an invoice right now.'}</Text>
        </Card>
      </ScreenContainer>
    );
  }

  const handleSubmit = async () => {
    if (!vendorInvoiceNumber.trim()) {
      Alert.alert('Vendor invoice number required', "Enter the vendor's own invoice number as printed on their bill.");
      return;
    }

    const items: CreateInvoiceItemInput[] = [];
    for (const item of invoiceableItems) {
      const raw = quantities[item.purchaseOrderItemId];
      if (!raw) continue;
      const quantity = Number(raw);
      if (Number.isNaN(quantity) || quantity <= 0) continue;
      if (quantity > item.invoiceableQuantity) {
        Alert.alert('Invalid quantity', `Cannot invoice more than ${item.invoiceableQuantity} ${item.unit} for ${item.itemName}.`);
        return;
      }
      items.push({ purchaseOrderItem: item.purchaseOrderItemId, quantity });
    }

    if (items.length === 0) {
      Alert.alert('Nothing to invoice', 'Enter a quantity for at least one item.');
      return;
    }

    try {
      const invoice = await createInvoice({
        grnId,
        data: {
          vendorInvoiceNumber: vendorInvoiceNumber.trim(),
          invoiceDate: new Date(invoiceDate).toISOString(),
          dueDate: new Date(dueDate).toISOString(),
          items,
        },
      }).unwrap();
      navigation.replace('InvoiceDetails', { invoiceId: invoice.id });
    } catch (error) {
      Alert.alert('Could not create invoice', describeError(error));
    }
  };

  return (
    <ScreenContainer title="Create Invoice">
      <Card shadow="sm" className="mb-md">
        <Input
          label="Vendor Invoice Number"
          value={vendorInvoiceNumber}
          onChangeText={setVendorInvoiceNumber}
          placeholder="As printed on the vendor's bill"
        />
        <Input label="Invoice Date (YYYY-MM-DD)" value={invoiceDate} onChangeText={setInvoiceDate} />
        <Input label="Due Date (YYYY-MM-DD)" value={dueDate} onChangeText={setDueDate} />
      </Card>

      {invoiceableItems.map((item) => (
        <Card key={item.purchaseOrderItemId} shadow="sm" className="mb-sm">
          <Text className="text-sm font-semibold text-neutral-900">{item.itemName}</Text>
          <Text className="mt-[2px] mb-sm text-xs text-neutral-500">
            Remaining verified quantity: {item.invoiceableQuantity} {item.unit}
          </Text>
          <Input
            label={`Quantity to Invoice (${item.unit})`}
            value={quantities[item.purchaseOrderItemId] ?? ''}
            onChangeText={(v) => setQuantities((prev) => ({ ...prev, [item.purchaseOrderItemId]: v }))}
            keyboardType="numeric"
            placeholder="0"
          />
        </Card>
      ))}

      <Button label="Create Invoice" onPress={() => void handleSubmit()} loading={isSubmitting} fullWidth />
    </ScreenContainer>
  );
}
