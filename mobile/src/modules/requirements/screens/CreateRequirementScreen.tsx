import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Plus, Trash2 } from 'lucide-react-native';
import { Badge, Button, Card, DatePicker, ErrorState, Input, Loader, ScreenContainer } from '@components/index';
import { colors } from '@theme/index';
import type { AxiosBaseQueryError } from '@api/index';
import type { MainStackParamList } from '@navigation/types';
import { useAppSelector } from '@store/hooks';
import { useGetUserByIdQuery } from '@modules/users';
import { useCreateRequirementMutation } from '../services/requirements.api';
import type { RequirementItemInput, RequirementPriority } from '../types/requirements.types';

type Props = NativeStackScreenProps<MainStackParamList, 'CreateRequirement'>;

interface ItemDraft {
  itemName: string;
  quantity: string;
  unit: string;
  estimatedUnitPrice: string;
}

function emptyItem(): ItemDraft {
  return { itemName: '', quantity: '1', unit: '', estimatedUnitPrice: '' };
}

const PRIORITIES: { label: string; value: RequirementPriority }[] = [
  { label: 'Normal', value: 'NORMAL' },
  { label: 'Low', value: 'LOW' },
  { label: 'High', value: 'HIGH' },
  { label: 'Urgent', value: 'URGENT' },
];

function ReadOnlyRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="mb-xs flex-row items-center justify-between">
      <Text className="text-xs text-neutral-500">{label}</Text>
      <Text className="max-w-[70%] text-right text-xs font-medium text-neutral-800" numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

/**
 * "Smart Requirement Creation": company/branch/department/requester/
 * employee ID/email/role are never entered by the user — they're the
 * signed-in user's own profile (fetched read-only via `GET /users/:id`,
 * the same self-lookup a `users:read` permission already allows), shown
 * here purely for confirmation. The server derives the *actual* values
 * independently from the JWT at save time (`RequirementsService.create`)
 * — this screen never sends them, so there is nothing here for a client
 * to tamper with even in principle.
 */
export function CreateRequirementScreen({ navigation }: Props) {
  const authUser = useAppSelector((state) => state.auth.user);
  const { data: profile, isFetching: isLoadingProfile, isError: isProfileError, refetch: refetchProfile } = useGetUserByIdQuery(
    authUser?.id ?? '',
    { skip: !authUser?.id },
  );

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<RequirementPriority>('NORMAL');
  const [requiredByDate, setRequiredByDate] = useState<string | null>(null);
  const [estimatedBudget, setEstimatedBudget] = useState('');
  const [items, setItems] = useState<ItemDraft[]>([emptyItem()]);

  const [createRequirement, { isLoading }] = useCreateRequirementMutation();

  const setItemField = (index: number, key: keyof ItemDraft, value: string) => {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, [key]: value } : item)));
  };
  const addItem = () => setItems((prev) => [...prev, emptyItem()]);
  const removeItem = (index: number) => setItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));

  const hasDepartment = Boolean(profile?.department);
  // Mirrors the backend's own `createRequirementSchema` minimums
  // (`title.min(3)`, `itemName.min(2)`) — without this, the button looked
  // enabled for a too-short title/item name and only failed after a round
  // trip with a generic "Validation failed" the user had no way to act on.
  const canSubmit =
    Boolean(title.trim().length >= 3 && hasDepartment) &&
    items.every((item) => item.itemName.trim().length >= 2 && item.unit.trim());

  const handleSubmit = async () => {
    const itemInputs: RequirementItemInput[] = items.map((item) => ({
      itemName: item.itemName.trim(),
      quantity: Number(item.quantity) || 1,
      unit: item.unit.trim(),
      estimatedUnitPrice: item.estimatedUnitPrice ? Number(item.estimatedUnitPrice) : null,
    }));

    try {
      const created = await createRequirement({
        title: title.trim(),
        description: description.trim() || null,
        priority,
        requiredByDate,
        estimatedBudget: estimatedBudget ? Number(estimatedBudget) : null,
        items: itemInputs,
      }).unwrap();
      navigation.replace('RequirementDetails', { requirementId: created.id });
    } catch (err) {
      const error = err as AxiosBaseQueryError;
      Alert.alert(
        'Could not create requirement',
        error.message || 'Please check every field and try again.',
      );
    }
  };

  if (isLoadingProfile && !profile) {
    return (
      <ScreenContainer title="Create Requirement" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isProfileError || !profile) {
    return (
      <ScreenContainer title="Create Requirement" showBack scrollable={false}>
        <ErrorState title="Couldn't load your profile" onRetry={refetchProfile} />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer title="Create Requirement" showBack scrollable={false}>
      <ScrollView className="flex-1 px-lg" showsVerticalScrollIndicator={false}>
        <Card className="mt-md">
          <View className="mb-sm flex-row items-center justify-between">
            <Text className="text-sm font-semibold text-neutral-900">Auto-filled from your profile</Text>
            <Badge label="Draft" variant="neutral" />
          </View>
          <ReadOnlyRow label="Company" value={profile.company.name} />
          {profile.branch ? <ReadOnlyRow label="Branch" value={profile.branch.name} /> : null}
          <ReadOnlyRow label="Department" value={profile.department?.name ?? 'Not assigned'} />
          <ReadOnlyRow label="Requested by" value={`${profile.firstName} ${profile.lastName}`} />
          <ReadOnlyRow label="Employee ID" value={profile.employeeId ?? '—'} />
          <ReadOnlyRow label="Email" value={profile.email} />
          <ReadOnlyRow label="Role" value={profile.role.name} />
          {!hasDepartment ? (
            <Text className="mt-sm text-xs text-danger-600">
              Your account has no department assigned — contact an administrator before creating a requirement.
            </Text>
          ) : null}
        </Card>

        <Card className="mt-md">
          <Input
            label="Title"
            placeholder="e.g. Laptops for the new hires"
            value={title}
            onChangeText={setTitle}
            error={title.length > 0 && title.trim().length < 3 ? 'Title must be at least 3 characters' : undefined}
          />

          <Text className="mb-xs mt-md text-xs font-medium text-neutral-500">Description (optional)</Text>
          <Input value={description} onChangeText={setDescription} multiline placeholder="Any extra context for the HOD reviewing this" />

          <Text className="mb-xs mt-md text-xs font-medium text-neutral-500">Priority</Text>
          <View className="flex-row flex-wrap gap-xs">
            {PRIORITIES.map((p) => {
              const isActive = p.value === priority;
              return (
                <Pressable
                  key={p.value}
                  onPress={() => setPriority(p.value)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isActive }}
                  className={['rounded-full px-sm py-[6px]', isActive ? 'bg-primary-600' : 'bg-neutral-100'].join(' ')}
                >
                  <Text className={['text-xs font-medium', isActive ? 'text-white' : 'text-neutral-600'].join(' ')}>
                    {p.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View className="mt-md">
            <DatePicker
              label="Required by (optional)"
              value={requiredByDate}
              onChange={setRequiredByDate}
              minimumDate={new Date()}
              clearable
              helperText="When this requirement needs to be fulfilled by"
            />
          </View>

          <Text className="mb-xs mt-md text-xs font-medium text-neutral-500">Estimated budget (optional)</Text>
          <Input value={estimatedBudget} onChangeText={setEstimatedBudget} keyboardType="decimal-pad" />
        </Card>

        <View className="mb-sm mt-lg flex-row items-center justify-between">
          <Text className="text-base font-semibold text-neutral-900">Items</Text>
          <Pressable onPress={addItem} accessibilityRole="button" className="flex-row items-center">
            <Plus size={16} color={colors.primary[600]} />
            <Text className="ml-[2px] text-sm font-medium text-primary-600">Add item</Text>
          </Pressable>
        </View>

        {items.map((item, index) => (
          <Card key={index} className="mb-sm">
            <View className="mb-sm flex-row items-center justify-between">
              <Text className="text-sm font-semibold text-neutral-800">Item {index + 1}</Text>
              {items.length > 1 ? (
                <Pressable onPress={() => removeItem(index)} accessibilityRole="button" hitSlop={8}>
                  <Trash2 size={16} color={colors.danger[600]} />
                </Pressable>
              ) : null}
            </View>

            <Input
              label="Item name"
              value={item.itemName}
              onChangeText={(v) => setItemField(index, 'itemName', v)}
              error={
                item.itemName.length > 0 && item.itemName.trim().length < 2
                  ? 'Item name must be at least 2 characters'
                  : undefined
              }
            />
            <View className="mt-sm flex-row gap-x-sm">
              <View className="flex-1">
                <Input label="Quantity" value={item.quantity} onChangeText={(v) => setItemField(index, 'quantity', v)} keyboardType="number-pad" />
              </View>
              <View className="flex-1">
                <Input label="Unit" value={item.unit} onChangeText={(v) => setItemField(index, 'unit', v)} placeholder="pcs, kg, box…" />
              </View>
            </View>
            <View className="mt-sm">
              <Input
                label="Est. unit price (optional)"
                value={item.estimatedUnitPrice}
                onChangeText={(v) => setItemField(index, 'estimatedUnitPrice', v)}
                keyboardType="decimal-pad"
              />
            </View>
          </Card>
        ))}

        {!canSubmit && hasDepartment ? (
          <Text className="mb-sm text-center text-xs text-neutral-500">
            Enter a title (3+ characters) and, for every item, a name (2+ characters) and a unit to continue.
          </Text>
        ) : null}
        <Button label="Create Requirement" onPress={() => void handleSubmit()} disabled={!canSubmit} loading={isLoading} fullWidth />
        <View className="h-2xl" />
      </ScrollView>
    </ScreenContainer>
  );
}
