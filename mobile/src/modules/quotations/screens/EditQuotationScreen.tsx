import { Alert, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ErrorState, Loader, ScreenContainer } from '@components/index';
import type { AxiosBaseQueryError } from '@api/index';
import type { MainStackParamList } from '@navigation/types';
import { QuotationForm } from '../components';
import { useGetQuotationByIdQuery, useGetRequirementDetailQuery, useUpdateQuotationMutation } from '../services/quotations.api';

type Props = NativeStackScreenProps<MainStackParamList, 'EditQuotation'>;

type ZodIssueLike = { path?: unknown[]; message?: string };

function tryParseIssues(raw: string): ZodIssueLike[] | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ZodIssueLike[]) : null;
  } catch {
    return null;
  }
}

/** See `ManualQuotationEntryScreen.tsx`'s identical helper — surfaces the real field-level Zod error instead of the generic "Validation failed" message. */
function describeValidationError(error: AxiosBaseQueryError): string {
  const messages: string[] = [];
  for (const entry of error.errors ?? []) {
    const raw = entry as { issues?: ZodIssueLike[]; message?: string } | undefined;
    const issues = raw?.issues ?? (raw?.message ? tryParseIssues(raw.message) : null);
    if (issues) {
      for (const issue of issues) {
        messages.push(`${(issue.path ?? []).join('.') || 'value'}: ${issue.message ?? 'invalid'}`);
      }
    } else if (raw?.message) {
      messages.push(raw.message);
    }
  }
  return messages.length > 0 ? messages.join('\n') : error.message;
}

/**
 * "Later, from Quotation Details, allow editing and completing the
 * remaining optional information if needed." Reuses `QuotationForm` —
 * pre-filled from the quotation as it currently stands (via
 * `initialQuotation`, including its items, which are often `[]` since the
 * minimal Manual Entry workflow saves none) — and submits through
 * `PATCH /quotations/:id` rather than a create endpoint. The backend only
 * allows this while the quotation is still Draft; `QuotationDetailsScreen`
 * only shows the entry point into this screen in that state, and this
 * screen re-checks it defensively in case of a stale deep link.
 */
export function EditQuotationScreen({ route, navigation }: Props) {
  const { quotationId } = route.params;
  const { data: quotation, isFetching, isError, refetch } = useGetQuotationByIdQuery(quotationId);
  const { data: requirementDetail, isFetching: isLoadingItems } = useGetRequirementDetailQuery(
    quotation?.requirement.id ?? '',
    { skip: !quotation },
  );
  const [updateQuotation, { isLoading: isSaving }] = useUpdateQuotationMutation();

  if (isFetching && !quotation) {
    return (
      <ScreenContainer title="Edit quotation" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError || !quotation) {
    return (
      <ScreenContainer title="Edit quotation" showBack scrollable={false}>
        <ErrorState title="Couldn't load this quotation" onRetry={refetch} />
      </ScreenContainer>
    );
  }

  if (quotation.status !== 'DRAFT') {
    return (
      <ScreenContainer title="Edit quotation" showBack scrollable={false}>
        <View className="flex-1 items-center justify-center px-lg">
          <Text className="text-center text-sm text-neutral-500">
            This quotation is no longer a draft and can&apos;t be edited.
          </Text>
        </View>
      </ScreenContainer>
    );
  }

  if (isLoadingItems) {
    return (
      <ScreenContainer title="Edit quotation" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer title="Edit quotation" showBack scrollable={false}>
      <QuotationForm
        initialQuotation={quotation}
        requirementItems={requirementDetail?.items ?? []}
        isSubmitting={isSaving}
        submitLabel="Save changes"
        onSubmit={async (data) => {
          try {
            await updateQuotation({ id: quotationId, data }).unwrap();
            navigation.replace('QuotationDetails', { quotationId });
          } catch (err) {
            const error = err as AxiosBaseQueryError;
            Alert.alert('Could not save', describeValidationError(error) || 'Please check every field and try again.');
          }
        }}
      />
    </ScreenContainer>
  );
}
