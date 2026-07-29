import { Alert, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AlertTriangle, Sparkles } from 'lucide-react-native';
import { Badge, Button, ErrorState, Loader, ScreenContainer } from '@components/index';
import { colors } from '@theme/index';
import type { AxiosBaseQueryError } from '@api/index';
import type { MainStackParamList } from '@navigation/types';
import { QuotationForm } from '../components';
import {
  useGetQuotationAttachmentQuery,
  useGetRequirementDetailQuery,
  useReextractQuotationAttachmentMutation,
  useSaveQuotationFromAttachmentMutation,
} from '../services/quotations.api';

type Props = NativeStackScreenProps<MainStackParamList, 'AIReviewQuotation'>;

const PROCESSING_POLL_MS = 3000;

type ZodIssueLike = { path?: unknown[]; message?: string };

function tryParseIssues(raw: string): ZodIssueLike[] | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ZodIssueLike[]) : null;
  } catch {
    return null;
  }
}

/** `AxiosBaseQueryError.errors` carries the raw serialized Zod error(s) from `validate.middleware.ts` (`ApiError.badRequest('Validation failed', [zodError])`) — the top-level `message` is always the generic "Validation failed". Zod v4 serializes its own `message` as a JSON *string* of the underlying issues array rather than a plain `.issues` property, so this parses that to surface which field(s) actually failed. */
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
 * Step 2 of the AI-assisted path: shows where the extraction landed
 * (processing / done / failed / skipped-because-no-provider-configured)
 * and, whenever there's anything to review, the same editable
 * `QuotationForm` `ManualQuotationEntryScreen` uses — pre-filled from the
 * AI's own values with confidence badges next to each one. A failed or
 * unconfigured extraction still reaches this same form, just empty,
 * satisfying "System must continue working without AI."
 */
export function AIReviewScreen({ route, navigation }: Props) {
  const { attachmentId } = route.params;
  const {
    data: attachment,
    isFetching,
    isError,
    refetch,
  } = useGetQuotationAttachmentQuery(attachmentId, {
    pollingInterval: PROCESSING_POLL_MS,
  });
  const { data: requirementDetail } = useGetRequirementDetailQuery(attachment?.requirement.id ?? '', {
    skip: !attachment,
  });
  const [reextract, { isLoading: isReextracting }] = useReextractQuotationAttachmentMutation();
  const [saveQuotation, { isLoading: isSaving }] = useSaveQuotationFromAttachmentMutation();

  if (isFetching && !attachment) {
    return (
      <ScreenContainer title="Review extraction" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError || !attachment) {
    return (
      <ScreenContainer title="Review extraction" showBack scrollable={false}>
        <ErrorState title="Couldn't load this upload" onRetry={refetch} />
      </ScreenContainer>
    );
  }

  if (attachment.aiExtractionStatus === 'PROCESSING') {
    return (
      <ScreenContainer title="Review extraction" showBack scrollable={false}>
        <View className="flex-1 items-center justify-center px-lg">
          <Sparkles size={40} color={colors.primary[400]} />
          <Text className="mt-md text-center text-base font-semibold text-neutral-900">
            AI is reading your document…
          </Text>
          <Text className="mt-xs text-center text-sm text-neutral-500">
            This usually takes a few seconds. You can wait here or come back to it later from the
            quotations list.
          </Text>
        </View>
      </ScreenContainer>
    );
  }

  if (attachment.aiExtractionStatus === 'FAILED') {
    return (
      <ScreenContainer title="Review extraction" showBack scrollable={false}>
        <View className="flex-1 items-center justify-center px-lg">
          <AlertTriangle size={40} color={colors.danger[500]} />
          <Text className="mt-md text-center text-base font-semibold text-neutral-900">
            AI extraction failed
          </Text>
          <Text className="mt-xs text-center text-sm text-neutral-500">
            {attachment.aiFailureReason ?? 'Something went wrong reading this document.'}
          </Text>
          <View className="mt-lg w-full flex-row gap-x-sm">
            <View className="flex-1">
              <Button label="Try again" variant="outline" onPress={() => void reextract(attachmentId)} loading={isReextracting} fullWidth />
            </View>
            <View className="flex-1">
              <Button
                label="Enter manually"
                onPress={() =>
                  navigation.replace('ManualQuotationEntry', {
                    requirementId: attachment.requirement.id,
                  })
                }
                fullWidth
              />
            </View>
          </View>
        </View>
      </ScreenContainer>
    );
  }

  const isSkipped = attachment.aiExtractionStatus === 'SKIPPED';
  const requirementItems = requirementDetail?.items ?? [];

  return (
    <ScreenContainer title="Review extraction" showBack scrollable={false}>
      {isSkipped ? (
        <View className="mx-lg mb-sm mt-md rounded-md bg-neutral-100 p-sm">
          <Text className="text-xs text-neutral-600">
            AI extraction isn&apos;t available right now — fill in the details below manually.
          </Text>
        </View>
      ) : (
        <View className="mx-lg mb-sm mt-md flex-row items-center justify-between rounded-md bg-primary-50 p-sm">
          <Text className="text-xs font-medium text-primary-700">
            Extracted by {attachment.aiProvider ?? 'AI'}
          </Text>
          {attachment.aiOverallConfidence !== null ? (
            <Badge label={`${attachment.aiOverallConfidence}% overall`} variant="primary" />
          ) : null}
        </View>
      )}

      <QuotationForm
        extractedData={isSkipped ? null : attachment.extractedData}
        requirementItems={requirementItems}
        isSubmitting={isSaving}
        submitLabel="Save quotation"
        onSubmit={async (data) => {
          try {
            const quotation = await saveQuotation({ attachmentId, data }).unwrap();
            navigation.replace('QuotationDetails', { quotationId: quotation.id });
          } catch (err) {
            const error = err as AxiosBaseQueryError;
            Alert.alert(
              'Could not save',
              describeValidationError(error) || 'Please check every item has a matching requirement item and try again.',
            );
          }
        }}
      />
    </ScreenContainer>
  );
}
