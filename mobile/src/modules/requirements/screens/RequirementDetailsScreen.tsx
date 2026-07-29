import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Badge, Button, Card, ErrorState, Input, Loader, Modal, ScreenContainer } from '@components/index';
import { formatCurrency, formatDate } from '@utils/index';
import type { MainStackParamList } from '@navigation/types';
import { useAppSelector } from '@store/hooks';
import { useGetQuotationsQuery, useSubmitQuotationsToDirectorMutation } from '@modules/quotations';
import { QuotationCard } from '@modules/quotations/components';
import { REQUIREMENT_STATUS_BADGE_VARIANT, REQUIREMENT_STATUS_LABEL } from '../components';
import {
  useApproveRequirementMutation,
  useGetRequirementByIdQuery,
  useRejectRequirementMutation,
  useSubmitRequirementMutation,
} from '../services/requirements.api';

type Props = NativeStackScreenProps<MainStackParamList, 'RequirementDetails'>;

/** Full detail + the submit (requester) / approve-or-return (assigned HOD) actions — the server is still the real gate (`requirements:submit`/`approve`/`reject` permissions plus the "only the requester"/"only the assigned HOD" checks in `RequirementsService`); this only shows the buttons when they'd plausibly work. Also the entry point into the quotation flow for this specific requirement — "Upload Quotation (AI)"/"Manual Entry" both hand off with `requirementId` already fixed, so neither downstream screen needs its own requirement picker. */
export function RequirementDetailsScreen({ route, navigation }: Props) {
  const { requirementId } = route.params;
  const currentUserId = useAppSelector((state) => state.auth.user?.id);
  const permissions = useAppSelector((state) => state.auth.user?.permissions) ?? [];
  const canUploadQuotations = permissions.includes('quotations:upload');
  const canSubmitToDirector = permissions.includes('quotations:submit');
  const { data: requirement, isFetching, isError, refetch } = useGetRequirementByIdQuery(requirementId);
  const { data: quotationsResult, isFetching: isLoadingQuotations } = useGetQuotationsQuery({ requirement: requirementId });
  const [submitRequirement, { isLoading: isSubmitting }] = useSubmitRequirementMutation();
  const [approveRequirement, { isLoading: isApproving }] = useApproveRequirementMutation();
  const [rejectRequirement, { isLoading: isRejecting }] = useRejectRequirementMutation();
  const [submitQuotationsToDirector, { isLoading: isSubmittingQuotations }] = useSubmitQuotationsToDirectorMutation();
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectRemarks, setRejectRemarks] = useState('');

  if (isFetching && !requirement) {
    return (
      <ScreenContainer title="Requirement" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError || !requirement) {
    return (
      <ScreenContainer title="Requirement" showBack scrollable={false}>
        <ErrorState title="Couldn't load this requirement" onRetry={refetch} />
      </ScreenContainer>
    );
  }

  const canSubmit = (requirement.status === 'DRAFT' || requirement.status === 'HOD_REJECTED') && requirement.requestedBy?.id === currentUserId;
  const canDecide = requirement.status === 'PENDING_HOD_APPROVAL' && requirement.hodApproval.user?.id === currentUserId;
  const draftQuotationCount = quotationsResult?.items.filter((quotation) => quotation.status === 'DRAFT').length ?? 0;
  const canSubmitQuotations =
    canSubmitToDirector && requirement.requestedBy?.id === currentUserId && draftQuotationCount > 0;

  const handleSubmit = async () => {
    try {
      await submitRequirement(requirementId).unwrap();
    } catch {
      Alert.alert('Could not submit', 'Please check this requirement has at least one item and try again.');
    }
  };

  const handleApprove = async () => {
    try {
      await approveRequirement(requirementId).unwrap();
    } catch {
      Alert.alert('Could not approve', 'You may not have permission to approve this requirement.');
    }
  };

  const handleSubmitQuotations = async () => {
    try {
      await submitQuotationsToDirector(requirementId).unwrap();
    } catch {
      Alert.alert('Could not submit', 'Something went wrong submitting these quotations to the Director.');
    }
  };

  const handleReject = async () => {
    if (!rejectRemarks.trim()) {
      Alert.alert('Reason required', 'Please explain what needs to change.');
      return;
    }
    try {
      await rejectRequirement({ id: requirementId, data: { remarks: rejectRemarks.trim() } }).unwrap();
      setIsRejectModalOpen(false);
      setRejectRemarks('');
    } catch {
      Alert.alert('Could not return', 'You may not have permission to do this.');
    }
  };

  return (
    <ScreenContainer title="Requirement" showBack>
      <View className="px-lg pt-md">
        <Card>
          <View className="flex-row items-start justify-between">
            <Text className="flex-1 pr-sm text-lg font-bold text-neutral-900">{requirement.title}</Text>
            <Badge label={REQUIREMENT_STATUS_LABEL[requirement.status]} variant={REQUIREMENT_STATUS_BADGE_VARIANT[requirement.status]} />
          </View>
          <Text className="mt-[2px] text-xs text-neutral-500">{requirement.requirementNumber}</Text>
          {requirement.description ? <Text className="mt-sm text-sm text-neutral-700">{requirement.description}</Text> : null}
        </Card>

        <Card className="mt-md">
          <DetailRow label="Department" value={requirement.department?.name ?? '—'} />
          <DetailRow
            label="Requested by"
            value={requirement.requestedBy ? `${requirement.requestedBy.firstName} ${requirement.requestedBy.lastName}` : '—'}
          />
          <DetailRow label="Required by" value={requirement.requiredByDate ? formatDate(requirement.requiredByDate) : '—'} />
          <DetailRow label="Estimated budget" value={requirement.estimatedBudget !== null ? formatCurrency(requirement.estimatedBudget) : '—'} />
          <DetailRow label="Quotation validity" value={`${requirement.quotationValidityDays} days`} />
        </Card>

        {requirement.hodApproval.status !== 'PENDING' || requirement.submittedAt ? (
          <Card className="mt-md">
            <Text className="mb-sm text-sm font-semibold text-neutral-900">HOD decision</Text>
            <DetailRow label="Status" value={requirement.hodApproval.status} />
            {requirement.hodApproval.user ? (
              <DetailRow label="HOD" value={`${requirement.hodApproval.user.firstName} ${requirement.hodApproval.user.lastName}`} />
            ) : null}
            {requirement.hodApproval.remarks ? <DetailRow label="Remarks" value={requirement.hodApproval.remarks} /> : null}
          </Card>
        ) : null}

        <Text className="mb-sm mt-lg text-sm font-semibold text-neutral-900">Items ({requirement.items.length})</Text>
        {requirement.items.map((item) => (
          <Card key={item.id} className="mb-sm">
            <Text className="text-sm font-semibold text-neutral-900">{item.itemName}</Text>
            <Text className="mt-[2px] text-xs text-neutral-500">
              {item.quantity} {item.unit}
              {item.estimatedUnitPrice !== null ? ` · est. ${formatCurrency(item.estimatedUnitPrice)}/unit` : ''}
            </Text>
          </Card>
        ))}

        <Text className="mb-sm mt-lg text-sm font-semibold text-neutral-900">
          Quotations ({quotationsResult?.items.length ?? 0})
        </Text>
        {isLoadingQuotations && !quotationsResult ? (
          <Loader />
        ) : (quotationsResult?.items.length ?? 0) === 0 ? (
          <Text className="mb-sm text-xs text-neutral-400">No quotations received yet.</Text>
        ) : (
          quotationsResult?.items.map((quotation) => (
            <QuotationCard
              key={quotation.id}
              quotation={quotation}
              onPress={() => navigation.navigate('QuotationDetails', { quotationId: quotation.id })}
            />
          ))
        )}

        {(quotationsResult?.items.length ?? 0) >= 2 ? (
          <View className="mb-sm">
            <Button
              label="Compare Quotations"
              variant="outline"
              onPress={() => navigation.navigate('QuotationComparison', { requirementId })}
              fullWidth
            />
          </View>
        ) : null}

        {canSubmitQuotations ? (
          <View className="mb-md">
            <Button
              label="Submit to Director"
              onPress={() => void handleSubmitQuotations()}
              loading={isSubmittingQuotations}
              fullWidth
            />
          </View>
        ) : null}

        {canUploadQuotations ? (
          <>
            <Text className="mb-xs mt-sm text-xs font-medium text-neutral-500">+ Add Quotation</Text>
            <View className="mb-md flex-row gap-x-sm">
              <View className="flex-1">
                <Button
                  label="AI Assisted"
                  variant="secondary"
                  onPress={() => navigation.navigate('UploadQuotation', { requirementId })}
                  fullWidth
                />
              </View>
              <View className="flex-1">
                <Button
                  label="Manual Entry"
                  variant="secondary"
                  onPress={() => navigation.navigate('ManualQuotationEntry', { requirementId })}
                  fullWidth
                />
              </View>
            </View>
          </>
        ) : null}

        {canSubmit ? (
          <View className="mb-2xl mt-md">
            <Button label="Submit for Approval" onPress={() => void handleSubmit()} loading={isSubmitting} fullWidth />
          </View>
        ) : null}

        {canDecide ? (
          <View className="mb-2xl mt-md flex-row gap-x-sm">
            <View className="flex-1">
              <Button label="Return" variant="danger" onPress={() => setIsRejectModalOpen(true)} fullWidth />
            </View>
            <View className="flex-1">
              <Button label="Approve" onPress={() => void handleApprove()} loading={isApproving} fullWidth />
            </View>
          </View>
        ) : (
          <View className="mb-2xl" />
        )}
      </View>

      <Modal visible={isRejectModalOpen} onClose={() => setIsRejectModalOpen(false)} title="Return this requirement">
        <Input label="What needs to change?" value={rejectRemarks} onChangeText={setRejectRemarks} multiline />
        <View className="mt-md">
          <Button label="Confirm" variant="danger" onPress={() => void handleReject()} loading={isRejecting} fullWidth />
        </View>
      </Modal>
    </ScreenContainer>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="mb-xs flex-row items-center justify-between">
      <Text className="text-xs text-neutral-500">{label}</Text>
      <Text className="max-w-[70%] text-right text-xs font-medium text-neutral-800">{value}</Text>
    </View>
  );
}
