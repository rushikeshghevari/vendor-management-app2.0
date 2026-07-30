import { useMemo, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Card, ErrorState, Input, Loader, ScreenContainer } from '@components/index';
import { describeError } from '@utils/index';
import type { MainStackParamList } from '@navigation/types';
import { useCreateGrnMutation, useGetGrnEligibilityQuery } from '../services/grn.api';
import type { CreateGrnItemInput, ItemCondition } from '../types/grn.types';

type Props = NativeStackScreenProps<MainStackParamList, 'RecordGrn'>;

const CONDITIONS: ItemCondition[] = ['GOOD', 'DAMAGED', 'PARTIAL_DAMAGE'];
const CONDITION_LABEL: Record<ItemCondition, string> = {
  GOOD: 'Good',
  DAMAGED: 'Damaged',
  PARTIAL_DAMAGE: 'Partial Damage',
};

interface ItemDraft {
  purchaseOrderItemId: string;
  itemName: string;
  unit: string;
  orderedQuantity: number;
  pendingQuantity: number;
  receivedQuantity: string;
  rejectedQuantity: string;
  condition: ItemCondition;
  rejectionReason: string;
}

/**
 * "Record GRN" — reached only from a SENT_TO_VENDOR purchase order's own
 * details screen. Every item's ordered/pending quantity comes from
 * `GET /grn/eligibility/:purchaseOrderId`; the server re-validates every
 * quantity again at submit time regardless of what this form sends.
 */
export function RecordGrnScreen({ route, navigation }: Props) {
  const { purchaseOrderId } = route.params;
  const { data: eligibility, isFetching, isError, refetch } = useGetGrnEligibilityQuery(purchaseOrderId);
  const [createGrn, { isLoading: isSubmitting }] = useCreateGrnMutation();

  const [drafts, setDrafts] = useState<Record<string, ItemDraft>>({});

  const pendingItems = useMemo(() => eligibility?.pendingItems.filter((item) => item.pendingQuantity > 0) ?? [], [eligibility]);

  const draftFor = (item: (typeof pendingItems)[number]): ItemDraft =>
    drafts[item.purchaseOrderItemId] ?? {
      purchaseOrderItemId: item.purchaseOrderItemId,
      itemName: item.itemName,
      unit: item.unit,
      orderedQuantity: item.orderedQuantity,
      pendingQuantity: item.pendingQuantity,
      receivedQuantity: '',
      rejectedQuantity: '0',
      condition: 'GOOD',
      rejectionReason: '',
    };

  const updateDraft = (purchaseOrderItemId: string, patch: Partial<ItemDraft>) => {
    setDrafts((prev) => {
      const base = prev[purchaseOrderItemId] ?? draftFor(pendingItems.find((i) => i.purchaseOrderItemId === purchaseOrderItemId)!);
      return { ...prev, [purchaseOrderItemId]: { ...base, ...patch } };
    });
  };

  if (isFetching && !eligibility) {
    return (
      <ScreenContainer title="Record GRN" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError || !eligibility) {
    return (
      <ScreenContainer title="Record GRN" showBack scrollable={false}>
        <ErrorState title="Couldn't load this purchase order" onRetry={refetch} />
      </ScreenContainer>
    );
  }

  if (!eligibility.eligible) {
    return (
      <ScreenContainer title="Record GRN" showBack>
        <Card shadow="sm">
          <Text className="text-sm text-neutral-700">{eligibility.reason ?? 'This purchase order is not eligible for a GRN right now.'}</Text>
        </Card>
      </ScreenContainer>
    );
  }

  const handleSubmit = async () => {
    const items: CreateGrnItemInput[] = [];
    for (const item of pendingItems) {
      const draft = draftFor(item);
      const receivedQuantity = Number(draft.receivedQuantity);
      if (!draft.receivedQuantity || Number.isNaN(receivedQuantity) || receivedQuantity <= 0) continue;
      const rejectedQuantity = Number(draft.rejectedQuantity || '0');
      const acceptedQuantity = receivedQuantity - rejectedQuantity;
      if (acceptedQuantity < 0) {
        Alert.alert('Invalid quantities', `Rejected quantity cannot exceed received quantity for ${draft.itemName}.`);
        return;
      }
      if (rejectedQuantity > 0 && !draft.rejectionReason.trim()) {
        Alert.alert('Reason required', `A rejection reason is required for ${draft.itemName}.`);
        return;
      }
      items.push({
        purchaseOrderItem: item.purchaseOrderItemId,
        receivedQuantity,
        acceptedQuantity,
        rejectedQuantity,
        rejectionReason: rejectedQuantity > 0 ? draft.rejectionReason.trim() : null,
        condition: draft.condition,
      });
    }

    if (items.length === 0) {
      Alert.alert('Nothing to record', 'Enter a received quantity for at least one item.');
      return;
    }

    try {
      const grn = await createGrn({ purchaseOrderId, data: { receivedDate: new Date().toISOString(), items } }).unwrap();
      navigation.replace('GrnDetails', { grnId: grn.id });
    } catch (error) {
      Alert.alert('Could not record GRN', describeError(error));
    }
  };

  return (
    <ScreenContainer title="Record GRN">
      {pendingItems.map((item) => {
        const draft = draftFor(item);
        return (
          <Card key={item.purchaseOrderItemId} shadow="sm" className="mb-md">
            <Text className="text-sm font-semibold text-neutral-900">{item.itemName}</Text>
            <Text className="mt-[2px] mb-sm text-xs text-neutral-500">
              Ordered {item.orderedQuantity} {item.unit} · Pending {item.pendingQuantity} {item.unit}
            </Text>
            <Input
              label={`Received Quantity (${item.unit})`}
              value={draft.receivedQuantity}
              onChangeText={(v) => updateDraft(item.purchaseOrderItemId, { receivedQuantity: v })}
              keyboardType="numeric"
              placeholder="0"
            />
            <Input
              label={`Rejected Quantity (${item.unit})`}
              value={draft.rejectedQuantity}
              onChangeText={(v) => updateDraft(item.purchaseOrderItemId, { rejectedQuantity: v })}
              keyboardType="numeric"
              placeholder="0"
            />
            <View className="mb-sm mt-xs flex-row gap-x-xs">
              {CONDITIONS.map((condition) => (
                <Button
                  key={condition}
                  label={CONDITION_LABEL[condition]}
                  variant={draft.condition === condition ? 'primary' : 'outline'}
                  onPress={() => updateDraft(item.purchaseOrderItemId, { condition })}
                />
              ))}
            </View>
            {Number(draft.rejectedQuantity || '0') > 0 ? (
              <Input
                label="Rejection Reason"
                value={draft.rejectionReason}
                onChangeText={(v) => updateDraft(item.purchaseOrderItemId, { rejectionReason: v })}
                placeholder="Why were these units rejected?"
                multiline
              />
            ) : null}
          </Card>
        );
      })}

      <Button label="Submit GRN" onPress={() => void handleSubmit()} loading={isSubmitting} fullWidth />
    </ScreenContainer>
  );
}
