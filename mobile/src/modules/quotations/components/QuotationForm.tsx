import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Plus, Trash2 } from 'lucide-react-native';
import { Button, Card, DatePicker, Input } from '@components/index';
import { colors } from '@theme/index';
import { parseIsoDateLocal } from '@utils/index';
import { ConfidenceBadge } from './ConfidenceBadge';
import { SearchablePickerModal } from './SearchablePickerModal';
import type {
  ExtractedQuotationData,
  Quotation,
  QuotationFieldsInput,
  QuotationItemInput,
  RequirementItemOption,
} from '../types/quotations.types';

interface ItemDraft {
  requirementItem: string;
  itemName: string;
  specification: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  discountPercent: string;
  taxRate: string;
  deliveryDays: string;
}

function emptyItem(): ItemDraft {
  return {
    requirementItem: '',
    itemName: '',
    specification: '',
    quantity: '1',
    unit: '',
    unitPrice: '0',
    discountPercent: '0',
    taxRate: '0',
    deliveryDays: '',
  };
}

/** Seeds the form's initial state from an AI extraction — the review screen's "pre-filled, then the user edits" step. `undefined` (manual entry) starts every field blank instead. */
function draftFromExtraction(data: ExtractedQuotationData | undefined | null): {
  fields: Record<string, string>;
  items: ItemDraft[];
} {
  if (!data) {
    return {
      fields: {
        companyName: '',
        ownerName: '',
        contactPerson: '',
        phone: '',
        email: '',
        gstNumber: '',
        panNumber: '',
        address: '',
        quotationReferenceNumber: '',
        quotationDate: '',
        currency: 'INR',
        totalAmount: '',
        validUntil: '',
        deliveryTimelineDays: '',
        paymentTerms: '',
        warranty: '',
        quotationRemarks: '',
      },
      items: [emptyItem()],
    };
  }

  return {
    fields: {
      companyName: String(data.vendorName.value ?? ''),
      ownerName: String(data.ownerName.value ?? ''),
      contactPerson: String(data.contactPerson.value ?? ''),
      phone: String(data.phone.value ?? ''),
      email: String(data.email.value ?? ''),
      gstNumber: String(data.gstNumber.value ?? ''),
      panNumber: String(data.panNumber.value ?? ''),
      address: String(data.vendorAddress.value ?? ''),
      quotationReferenceNumber: String(data.quotationNumber.value ?? ''),
      quotationDate: String(data.quotationDate.value ?? ''),
      currency: String(data.currency.value || 'INR'),
      totalAmount: '',
      validUntil: '',
      deliveryTimelineDays: String(data.deliveryTime.value ?? '').replace(/\D+/g, '') || '',
      paymentTerms: String(data.paymentTerms.value ?? ''),
      warranty: String(data.warranty.value ?? ''),
      quotationRemarks: String(data.remarks.value ?? ''),
    },
    items:
      data.items.length > 0
        ? data.items.map((item) => ({
            requirementItem: '',
            itemName: String(item.itemName.value ?? ''),
            specification: String(item.specification.value ?? ''),
            quantity: String(item.quantity.value || 1),
            unit: String(item.unit.value ?? ''),
            unitPrice: String(item.unitPrice.value || 0),
            discountPercent: String(item.discount.value || 0),
            taxRate: String(item.gst.value || 0),
            deliveryDays: '',
          }))
        : [emptyItem()],
  };
}

function toNumber(value: string | undefined): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Seeds the form from an already-saved quotation — the "complete the remaining optional information later" edit flow. Unlike `draftFromExtraction`'s blank branch, `items` starts as exactly what the quotation currently has (often `[]`, since the minimal Manual Entry workflow saves none) rather than one forced-blank row. */
function draftFromQuotation(quotation: Quotation): { fields: Record<string, string>; items: ItemDraft[] } {
  return {
    fields: {
      companyName: quotation.companyName ?? '',
      ownerName: quotation.ownerName ?? '',
      contactPerson: quotation.contactPerson ?? '',
      phone: quotation.phone ?? '',
      email: quotation.email ?? '',
      gstNumber: quotation.gstNumber ?? '',
      panNumber: quotation.panNumber ?? '',
      address: quotation.address ?? '',
      quotationReferenceNumber: quotation.quotationReferenceNumber ?? '',
      quotationDate: quotation.quotationDate ?? '',
      currency: quotation.currency || 'INR',
      totalAmount: String(quotation.totalAmount),
      validUntil: quotation.validUntil ?? '',
      deliveryTimelineDays: quotation.deliveryTimelineDays !== null ? String(quotation.deliveryTimelineDays) : '',
      paymentTerms: quotation.paymentTerms ?? '',
      warranty: quotation.warranty ?? '',
      quotationRemarks: quotation.quotationRemarks ?? '',
    },
    items: quotation.items.map((item) => ({
      requirementItem: item.requirementItem,
      itemName: item.itemName,
      specification: item.specification ?? '',
      quantity: String(item.quantity),
      unit: item.unit,
      unitPrice: String(item.unitPrice),
      discountPercent: String(item.discountPercent),
      taxRate: String(item.taxRate),
      deliveryDays: item.deliveryDays !== null ? String(item.deliveryDays) : '',
    })),
  };
}

export interface QuotationFormProps {
  /** Present in AI-review mode (confidence badges shown); absent otherwise. */
  extractedData?: ExtractedQuotationData | null;
  /** Present when editing an already-saved quotation ("Later, from Quotation Details, allow editing and completing the remaining optional information") — seeds every field, including items, from what's already saved rather than starting blank. */
  initialQuotation?: Quotation | null;
  requirementItems: RequirementItemOption[];
  onSubmit: (data: QuotationFieldsInput, editedFieldPaths: string[]) => void;
  isSubmitting: boolean;
  submitLabel: string;
}

/**
 * The editable quotation fields + line-item table shared by
 * `AIReviewScreen` (pre-filled from AI, badges show confidence) and
 * `EditQuotationScreen` (pre-filled from an already-saved quotation) —
 * "User can edit anything before saving." Carries its own Company
 * Name/Owner/GST/Contact fields since no screen requires picking a Vendor
 * first — "a quotation belongs to the Requirement first; Vendor mapping is
 * optional during quotation entry." Company Name is always required; Total
 * Quotation Amount is required too, but only rendered/enforced in edit
 * mode (no `extractedData`) — the AI-review path always has real, priced
 * `items` and computes its own total from them, same as before. The
 * minimal Manual Entry workflow creates a quotation directly (bypassing
 * this form entirely for its own initial Company Name/Total Amount/
 * Document capture), so this form's job is either the AI review step or
 * completing/editing what's already saved, and neither needs to force
 * quotation number/date/items to be present.
 */
export function QuotationForm({
  extractedData,
  initialQuotation,
  requirementItems,
  onSubmit,
  isSubmitting,
  submitLabel,
}: QuotationFormProps) {
  const initial = useMemo(
    () => (initialQuotation ? draftFromQuotation(initialQuotation) : draftFromExtraction(extractedData)),
    [extractedData, initialQuotation],
  );
  const [fields, setFields] = useState(initial.fields);
  const [items, setItems] = useState<ItemDraft[]>(initial.items);
  const [itemPickerIndex, setItemPickerIndex] = useState<number | null>(null);
  const [itemSearch, setItemSearch] = useState('');

  const setField = (key: keyof typeof fields, value: string) => {
    setFields((prev) => ({ ...prev, [key]: value }));
  };

  const setItemField = (index: number, key: keyof ItemDraft, value: string) => {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, [key]: value } : item)));
  };

  const addItem = () => setItems((prev) => [...prev, emptyItem()]);
  const removeItem = (index: number) =>
    setItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));

  const quotationDateValue = fields.quotationDate ? parseIsoDateLocal(fields.quotationDate) : null;
  const validUntilValue = fields.validUntil ? parseIsoDateLocal(fields.validUntil) : null;
  const validUntilError =
    quotationDateValue && validUntilValue && validUntilValue < quotationDateValue
      ? 'Valid until must be on or after the quotation date'
      : undefined;

  const requirementItemOptions = requirementItems.map((item) => ({
    label: item.itemName,
    sublabel: `${item.quantity} ${item.unit}`,
    value: item.id,
  }));
  const filteredRequirementItemOptions = itemSearch.trim()
    ? requirementItemOptions.filter((option) =>
        option.label.toLowerCase().includes(itemSearch.trim().toLowerCase()),
      )
    : requirementItemOptions;

  const handleSubmit = () => {
    const editedFieldPaths: string[] = [];
    if (extractedData) {
      if (fields.quotationReferenceNumber !== String(extractedData.quotationNumber.value ?? '')) {
        editedFieldPaths.push('quotationNumber');
      }
      if (fields.currency !== String(extractedData.currency.value ?? '')) {
        editedFieldPaths.push('currency');
      }
      if (fields.paymentTerms !== String(extractedData.paymentTerms.value ?? '')) {
        editedFieldPaths.push('paymentTerms');
      }
      if (fields.warranty !== String(extractedData.warranty.value ?? '')) {
        editedFieldPaths.push('warranty');
      }
      if (fields.quotationRemarks !== String(extractedData.remarks.value ?? '')) {
        editedFieldPaths.push('remarks');
      }
      extractedData.items.forEach((aiItem, index) => {
        const current = items[index];
        if (!current) return;
        if (current.itemName !== String(aiItem.itemName.value ?? '')) {
          editedFieldPaths.push(`items.${index}.itemName`);
        }
        if (current.unitPrice !== String(aiItem.unitPrice.value ?? '')) {
          editedFieldPaths.push(`items.${index}.unitPrice`);
        }
      });
    }

    const itemInputs: QuotationItemInput[] = items.map((item) => ({
      requirementItem: item.requirementItem,
      itemName: item.itemName,
      specification: item.specification || null,
      quantity: toNumber(item.quantity),
      unit: item.unit,
      unitPrice: toNumber(item.unitPrice),
      discountPercent: toNumber(item.discountPercent),
      taxRate: toNumber(item.taxRate),
      deliveryDays: item.deliveryDays ? toNumber(item.deliveryDays) : null,
    }));

    onSubmit(
      {
        companyName: fields.companyName || undefined,
        ownerName: fields.ownerName || null,
        contactPerson: fields.contactPerson || null,
        phone: fields.phone || null,
        email: fields.email || null,
        gstNumber: fields.gstNumber || null,
        panNumber: fields.panNumber || null,
        address: fields.address || null,
        quotationReferenceNumber: fields.quotationReferenceNumber || null,
        quotationDate: fields.quotationDate || null,
        currency: fields.currency || 'INR',
        // Only meaningful in edit mode (no `extractedData`) — the AI-review
        // save path always has real, priced `items` and computes its own
        // total from them server-side; sending this there would be inert.
        ...(!extractedData ? { totalAmount: toNumber(fields.totalAmount) } : {}),
        validUntil: fields.validUntil || null,
        deliveryTimelineDays: fields.deliveryTimelineDays ? toNumber(fields.deliveryTimelineDays) : null,
        paymentTerms: fields.paymentTerms || null,
        warranty: fields.warranty || null,
        quotationRemarks: fields.quotationRemarks || null,
        items: itemInputs,
        editedFields: editedFieldPaths,
      },
      editedFieldPaths,
    );
  };

  const canSubmit =
    Boolean(fields.companyName?.trim()) &&
    (extractedData ? true : toNumber(fields.totalAmount) > 0) &&
    items.every((item) => item.requirementItem && item.itemName && item.unit) &&
    !validUntilError;

  return (
    <ScrollView className="flex-1 px-lg" showsVerticalScrollIndicator={false}>
      <Card className="mt-md">
        <Text className="mb-sm text-base font-semibold text-neutral-900">Company details</Text>

        <View className="mb-sm flex-row items-center justify-between">
          <Text className="text-xs font-medium text-neutral-500">Company name *</Text>
          {extractedData ? <ConfidenceBadge {...extractedData.vendorName} /> : null}
        </View>
        <Input value={fields.companyName} onChangeText={(v) => setField('companyName', v)} placeholder="e.g. Acme Supplies Pvt Ltd" />

        <View className="mb-sm mt-md flex-row items-center justify-between">
          <Text className="text-xs font-medium text-neutral-500">Owner name</Text>
          {extractedData ? <ConfidenceBadge {...extractedData.ownerName} /> : null}
        </View>
        <Input value={fields.ownerName} onChangeText={(v) => setField('ownerName', v)} />

        <View className="mb-sm mt-md flex-row items-center justify-between">
          <Text className="text-xs font-medium text-neutral-500">Contact person</Text>
          {extractedData ? <ConfidenceBadge {...extractedData.contactPerson} /> : null}
        </View>
        <Input value={fields.contactPerson} onChangeText={(v) => setField('contactPerson', v)} />

        <View className="mt-md flex-row gap-x-sm">
          <View className="flex-1">
            <View className="mb-xs flex-row items-center justify-between">
              <Text className="text-xs font-medium text-neutral-500">Phone</Text>
              {extractedData ? <ConfidenceBadge {...extractedData.phone} /> : null}
            </View>
            <Input value={fields.phone} onChangeText={(v) => setField('phone', v)} keyboardType="phone-pad" />
          </View>
          <View className="flex-1">
            <View className="mb-xs flex-row items-center justify-between">
              <Text className="text-xs font-medium text-neutral-500">Email</Text>
              {extractedData ? <ConfidenceBadge {...extractedData.email} /> : null}
            </View>
            <Input value={fields.email} onChangeText={(v) => setField('email', v)} keyboardType="email-address" autoCapitalize="none" />
          </View>
        </View>

        <View className="mt-md flex-row gap-x-sm">
          <View className="flex-1">
            <View className="mb-xs flex-row items-center justify-between">
              <Text className="text-xs font-medium text-neutral-500">GST number</Text>
              {extractedData ? <ConfidenceBadge {...extractedData.gstNumber} /> : null}
            </View>
            <Input value={fields.gstNumber} onChangeText={(v) => setField('gstNumber', v)} autoCapitalize="characters" />
          </View>
          <View className="flex-1">
            <View className="mb-xs flex-row items-center justify-between">
              <Text className="text-xs font-medium text-neutral-500">PAN number</Text>
              {extractedData ? <ConfidenceBadge {...extractedData.panNumber} /> : null}
            </View>
            <Input value={fields.panNumber} onChangeText={(v) => setField('panNumber', v)} autoCapitalize="characters" />
          </View>
        </View>

        <View className="mb-sm mt-md flex-row items-center justify-between">
          <Text className="text-xs font-medium text-neutral-500">Address</Text>
          {extractedData ? <ConfidenceBadge {...extractedData.vendorAddress} /> : null}
        </View>
        <Input value={fields.address} onChangeText={(v) => setField('address', v)} multiline />
      </Card>

      <Card className="mt-md">
        <Text className="mb-sm text-base font-semibold text-neutral-900">Quotation details</Text>

        <View className="mb-sm flex-row items-center justify-between">
          <Text className="text-xs font-medium text-neutral-500">Reference number</Text>
          {extractedData ? <ConfidenceBadge {...extractedData.quotationNumber} /> : null}
        </View>
        <Input
          value={fields.quotationReferenceNumber}
          onChangeText={(v) => setField('quotationReferenceNumber', v)}
          placeholder="e.g. QT-1045"
        />

        <View className="mb-sm mt-md flex-row items-center justify-between">
          <Text className="text-xs font-medium text-neutral-500">Quotation date</Text>
          {extractedData ? <ConfidenceBadge {...extractedData.quotationDate} /> : null}
        </View>
        <DatePicker
          value={fields.quotationDate || null}
          onChange={(v) => setField('quotationDate', v ?? '')}
          maximumDate={new Date()}
          clearable
        />

        <View className="mb-sm mt-md flex-row items-center justify-between">
          <Text className="text-xs font-medium text-neutral-500">Currency</Text>
          {extractedData ? <ConfidenceBadge {...extractedData.currency} /> : null}
        </View>
        <Input value={fields.currency} onChangeText={(v) => setField('currency', v)} placeholder="INR" />

        {!extractedData ? (
          <>
            <Text className="mb-sm mt-md text-xs font-medium text-neutral-500">Total quotation amount *</Text>
            <Input
              value={fields.totalAmount}
              onChangeText={(v) => setField('totalAmount', v)}
              keyboardType="decimal-pad"
              placeholder="0"
            />
          </>
        ) : null}

        <Text className="mb-sm mt-md text-xs font-medium text-neutral-500">Valid until (optional)</Text>
        <DatePicker
          value={fields.validUntil || null}
          onChange={(v) => setField('validUntil', v ?? '')}
          minimumDate={quotationDateValue ?? undefined}
          error={validUntilError}
          clearable
        />

        <Text className="mb-sm mt-md text-xs font-medium text-neutral-500">Delivery timeline (days)</Text>
        <Input
          value={fields.deliveryTimelineDays}
          onChangeText={(v) => setField('deliveryTimelineDays', v)}
          keyboardType="number-pad"
        />

        <View className="mb-sm mt-md flex-row items-center justify-between">
          <Text className="text-xs font-medium text-neutral-500">Payment terms</Text>
          {extractedData ? <ConfidenceBadge {...extractedData.paymentTerms} /> : null}
        </View>
        <Input value={fields.paymentTerms} onChangeText={(v) => setField('paymentTerms', v)} />

        <View className="mb-sm mt-md flex-row items-center justify-between">
          <Text className="text-xs font-medium text-neutral-500">Warranty</Text>
          {extractedData ? <ConfidenceBadge {...extractedData.warranty} /> : null}
        </View>
        <Input value={fields.warranty} onChangeText={(v) => setField('warranty', v)} />

        <View className="mb-sm mt-md flex-row items-center justify-between">
          <Text className="text-xs font-medium text-neutral-500">Remarks</Text>
          {extractedData ? <ConfidenceBadge {...extractedData.remarks} /> : null}
        </View>
        <Input
          value={fields.quotationRemarks}
          onChangeText={(v) => setField('quotationRemarks', v)}
          multiline
          placeholder="Any additional notes from the vendor's quotation"
        />
      </Card>

      <View className="mb-sm mt-lg flex-row items-center justify-between">
        <Text className="text-base font-semibold text-neutral-900">Items</Text>
        <Pressable onPress={addItem} accessibilityRole="button" className="flex-row items-center">
          <Plus size={16} color={colors.primary[600]} />
          <Text className="ml-[2px] text-sm font-medium text-primary-600">Add item</Text>
        </Pressable>
      </View>

      {items.map((item, index) => {
        const extractedItem = extractedData?.items[index];
        const selectedRequirementItem = requirementItemOptions.find((o) => o.value === item.requirementItem);
        return (
          <Card key={index} className="mb-sm">
            <View className="mb-sm flex-row items-center justify-between">
              <Text className="text-sm font-semibold text-neutral-800">Item {index + 1}</Text>
              {items.length > 1 ? (
                <Pressable onPress={() => removeItem(index)} accessibilityRole="button" hitSlop={8}>
                  <Trash2 size={16} color={colors.danger[600]} />
                </Pressable>
              ) : null}
            </View>

            <Text className="mb-xs text-xs font-medium text-neutral-500">Matches requirement item</Text>
            <Pressable
              onPress={() => setItemPickerIndex(index)}
              accessibilityRole="button"
              className={[
                'mb-sm rounded-md border px-sm py-sm',
                item.requirementItem ? 'border-neutral-200 bg-white' : 'border-danger-300 bg-danger-50',
              ].join(' ')}
            >
              <Text className={item.requirementItem ? 'text-sm text-neutral-800' : 'text-sm text-danger-600'}>
                {selectedRequirementItem?.label ?? 'Select a requirement item — required'}
              </Text>
            </Pressable>

            <View className="mb-sm flex-row items-center justify-between">
              <Text className="text-xs font-medium text-neutral-500">Item name</Text>
              {extractedItem ? <ConfidenceBadge {...extractedItem.itemName} /> : null}
            </View>
            <Input value={item.itemName} onChangeText={(v) => setItemField(index, 'itemName', v)} />

            <Text className="mb-sm mt-sm text-xs font-medium text-neutral-500">Specification</Text>
            <Input
              value={item.specification}
              onChangeText={(v) => setItemField(index, 'specification', v)}
              multiline
            />

            <View className="mt-sm flex-row gap-x-sm">
              <View className="flex-1">
                <Text className="mb-xs text-xs font-medium text-neutral-500">Quantity</Text>
                <Input
                  value={item.quantity}
                  onChangeText={(v) => setItemField(index, 'quantity', v)}
                  keyboardType="number-pad"
                />
              </View>
              <View className="flex-1">
                <Text className="mb-xs text-xs font-medium text-neutral-500">Unit</Text>
                <Input value={item.unit} onChangeText={(v) => setItemField(index, 'unit', v)} />
              </View>
            </View>

            <View className="mt-sm flex-row items-center justify-between">
              <Text className="text-xs font-medium text-neutral-500">Unit price</Text>
              {extractedItem ? <ConfidenceBadge {...extractedItem.unitPrice} /> : null}
            </View>
            <Input
              value={item.unitPrice}
              onChangeText={(v) => setItemField(index, 'unitPrice', v)}
              keyboardType="decimal-pad"
            />

            <View className="mt-sm flex-row gap-x-sm">
              <View className="flex-1">
                <View className="mb-xs flex-row items-center justify-between">
                  <Text className="text-xs font-medium text-neutral-500">Discount %</Text>
                  {extractedItem ? <ConfidenceBadge {...extractedItem.discount} /> : null}
                </View>
                <Input
                  value={item.discountPercent}
                  onChangeText={(v) => setItemField(index, 'discountPercent', v)}
                  keyboardType="decimal-pad"
                />
              </View>
              <View className="flex-1">
                <View className="mb-xs flex-row items-center justify-between">
                  <Text className="text-xs font-medium text-neutral-500">GST %</Text>
                  {extractedItem ? <ConfidenceBadge {...extractedItem.gst} /> : null}
                </View>
                <Input
                  value={item.taxRate}
                  onChangeText={(v) => setItemField(index, 'taxRate', v)}
                  keyboardType="decimal-pad"
                />
              </View>
            </View>

            <Text className="mb-xs mt-sm text-xs font-medium text-neutral-500">Delivery days (optional)</Text>
            <Input
              value={item.deliveryDays}
              onChangeText={(v) => setItemField(index, 'deliveryDays', v)}
              keyboardType="number-pad"
            />
          </Card>
        );
      })}

      {!canSubmit ? (
        <Text className="mb-sm text-center text-xs text-danger-600">
          {!fields.companyName?.trim()
            ? 'Company name is required.'
            : !extractedData && toNumber(fields.totalAmount) <= 0
              ? 'Total quotation amount is required.'
              : 'Every item needs a matching requirement item, name, and unit before this can be saved.'}
        </Text>
      ) : null}

      <Button
        label={submitLabel}
        onPress={handleSubmit}
        disabled={!canSubmit}
        loading={isSubmitting}
        fullWidth
      />
      <View className="h-2xl" />

      <SearchablePickerModal
        visible={itemPickerIndex !== null}
        title="Select requirement item"
        options={filteredRequirementItemOptions}
        selectedValue={itemPickerIndex !== null ? items[itemPickerIndex]?.requirementItem : undefined}
        searchValue={itemSearch}
        onSearchChange={setItemSearch}
        onSelect={(value) => {
          if (itemPickerIndex !== null) {
            setItemField(itemPickerIndex, 'requirementItem', value);
          }
        }}
        onClose={() => setItemPickerIndex(null)}
      />
    </ScrollView>
  );
}
