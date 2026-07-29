import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { File as FileIcon, Trash2, Upload } from 'lucide-react-native';
import { Button, Card, Input, Loader, ScreenContainer } from '@components/index';
import { colors } from '@theme/index';
import type { AxiosBaseQueryError } from '@api/index';
import type { MainStackParamList } from '@navigation/types';
import { SearchablePickerModal } from '../components';
import {
  useCreateManualQuotationMutation,
  useDeleteQuotationAttachmentFileMutation,
  useGetRequirementDetailQuery,
  useGetRequirementOptionsQuery,
  useUploadManualQuotationAttachmentMutation,
} from '../services/quotations.api';
import type { PickedFile } from '../types/quotations.types';

type Props = NativeStackScreenProps<MainStackParamList, 'ManualQuotationEntry'>;

const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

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
 * The minimal Manual Entry workflow: "Current Manual Entry requires too
 * many fields. This is not user friendly." — Company Name, Total
 * Quotation Amount, and the uploaded document are the ONLY three required
 * inputs; everything else (owner name, contact, GST/PAN, quotation
 * number/date, currency, delivery, warranty, payment terms, remarks,
 * items) is deliberately not collected here. It's saved as a Draft
 * immediately, linked to the Requirement, and can be completed later from
 * the quotation's own detail screen ("Edit details") — see
 * `EditQuotationScreen`.
 *
 * No AI extraction ever runs against the uploaded document — the upload
 * step calls `uploadManualQuotationAttachment` (`sourceMode: MANUAL`), and
 * the resulting attachment id rides along on `createManualQuotation`.
 *
 * Deliberately has no Vendor picker — "DO NOT require selecting an
 * existing Vendor before creating a quotation." If the Company Name later
 * matches an existing Vendor Master record, the backend surfaces that on
 * the saved quotation's detail screen as "Existing Vendor Found" for a
 * one-click link — never forced here.
 */
export function ManualQuotationEntryScreen({ route, navigation }: Props) {
  const [requirementId, setRequirementId] = useState<string | undefined>(route.params?.requirementId);
  const [isRequirementPickerOpen, setIsRequirementPickerOpen] = useState(false);
  const [requirementSearch, setRequirementSearch] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [totalAmount, setTotalAmount] = useState('');

  const [attachment, setAttachment] = useState<{ id: string; files: { id: string; originalName: string; fileSizeBytes: number }[] } | null>(null);

  const { data: requirementOptions, isFetching: isLoadingRequirements } = useGetRequirementOptionsQuery(requirementSearch, {
    skip: Boolean(route.params?.requirementId),
  });
  const { data: requirementDetail } = useGetRequirementDetailQuery(requirementId ?? '', {
    skip: !requirementId,
  });
  const [createManualQuotation, { isLoading: isSaving }] = useCreateManualQuotationMutation();
  const [uploadAttachment, { isLoading: isUploadingAttachment }] = useUploadManualQuotationAttachmentMutation();
  const [deleteAttachmentFile] = useDeleteQuotationAttachmentFileMutation();

  const requirementLabel = requirementOptions?.items.find((r) => r.id === requirementId)?.title ?? requirementDetail?.title;

  const handlePickAndUploadFiles = async () => {
    if (!requirementId) return;

    let files: PickedFile[];
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ALLOWED_MIME_TYPES,
        multiple: true,
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets) return;
      files = result.assets.map((asset) => ({
        uri: asset.uri,
        name: asset.name,
        mimeType: asset.mimeType ?? 'application/octet-stream',
        size: asset.size,
      }));
    } catch (error) {
      Alert.alert(
        'Could not add file',
        error instanceof Error ? error.message : 'Something went wrong picking that file. Please try again.',
      );
      return;
    }

    try {
      const uploaded = await uploadAttachment({ requirementId, files }).unwrap();
      setAttachment({ id: uploaded.id, files: uploaded.files });
    } catch (err) {
      const error = err as AxiosBaseQueryError;
      Alert.alert('Upload failed', describeValidationError(error) || 'Something went wrong uploading these files. Please try again.');
    }
  };

  const handleRemoveFile = async (fileId: string) => {
    if (!attachment) return;
    try {
      const updated = await deleteAttachmentFile({ attachmentId: attachment.id, fileId }).unwrap();
      setAttachment(updated.files.length > 0 ? { id: updated.id, files: updated.files } : null);
    } catch {
      Alert.alert('Could not remove file', 'Please try again.');
    }
  };

  const parsedTotalAmount = Number(totalAmount);
  const isTotalAmountValid = totalAmount.trim().length > 0 && Number.isFinite(parsedTotalAmount) && parsedTotalAmount > 0;

  const handleSave = async () => {
    if (!requirementId || !attachment || !companyName.trim() || !isTotalAmountValid) return;
    try {
      const quotation = await createManualQuotation({
        requirementId,
        companyName: companyName.trim(),
        totalAmount: parsedTotalAmount,
        attachmentId: attachment.id,
      }).unwrap();
      navigation.replace('QuotationDetails', { quotationId: quotation.id });
    } catch (err) {
      const error = err as AxiosBaseQueryError;
      Alert.alert('Could not save', describeValidationError(error) || 'Please check every field and try again.');
    }
  };

  const canSave = Boolean(requirementId && attachment && companyName.trim() && isTotalAmountValid);

  return (
    <ScreenContainer title="Manual quotation entry" showBack>
      <View className="px-lg pt-md">
        <Text className="mb-xs text-xs font-medium text-neutral-500">Requirement</Text>
        {route.params?.requirementId ? (
          <View className="mb-md rounded-md border border-neutral-200 bg-neutral-50 px-sm py-sm">
            <Text className="text-sm text-neutral-800" numberOfLines={1}>
              {requirementLabel ?? 'Loading…'}
            </Text>
          </View>
        ) : (
          <Pressable
            onPress={() => setIsRequirementPickerOpen(true)}
            accessibilityRole="button"
            className="mb-md rounded-md border border-neutral-200 bg-white px-sm py-sm"
          >
            <Text className={requirementId ? 'text-sm text-neutral-800' : 'text-sm text-neutral-400'}>
              {requirementLabel ?? 'Select a requirement'}
            </Text>
          </Pressable>
        )}

        <Text className="mb-xs text-xs font-medium text-neutral-500">Company name *</Text>
        <Input value={companyName} onChangeText={setCompanyName} placeholder="e.g. Acme Supplies Pvt Ltd" />

        <Text className="mb-xs mt-md text-xs font-medium text-neutral-500">Total quotation amount *</Text>
        <Input value={totalAmount} onChangeText={setTotalAmount} placeholder="0" keyboardType="decimal-pad" />

        <Text className="mb-xs mt-md text-xs font-medium text-neutral-500">
          Upload quotation document * (PDF, image, Excel, DOCX)
        </Text>
        {(attachment?.files ?? []).map((file) => (
          <Card key={file.id} shadow="sm" className="mb-xs flex-row items-center">
            <FileIcon size={20} color={colors.neutral[400]} />
            <View className="ml-sm flex-1 pr-sm">
              <Text className="text-sm text-neutral-800" numberOfLines={1}>
                {file.originalName}
              </Text>
              <Text className="text-xs text-neutral-400">{formatBytes(file.fileSizeBytes)}</Text>
            </View>
            <Pressable onPress={() => void handleRemoveFile(file.id)} accessibilityRole="button" hitSlop={8}>
              <Trash2 size={16} color={colors.danger[600]} />
            </Pressable>
          </Card>
        ))}
        <Pressable
          onPress={() => void handlePickAndUploadFiles()}
          accessibilityRole="button"
          disabled={!requirementId}
          className="mb-md mt-xs flex-row items-center justify-center rounded-md border border-dashed border-neutral-300 py-md active:bg-neutral-50"
        >
          {isUploadingAttachment ? (
            <Loader />
          ) : (
            <>
              <Upload size={16} color={colors.primary[600]} />
              <Text className="ml-xs text-sm font-medium text-primary-600">
                {attachment ? 'Replace document' : 'Upload document'}
              </Text>
            </>
          )}
        </Pressable>

        <Text className="mb-lg text-xs text-neutral-400">
          Everything else — GST, contact details, quotation number, items, and more — can be added later from the
          quotation&apos;s own details screen.
        </Text>

        <Button label="Save quotation" onPress={() => void handleSave()} disabled={!canSave} loading={isSaving} fullWidth />
        <View className="h-2xl" />
      </View>

      <SearchablePickerModal
        visible={isRequirementPickerOpen}
        title="Select requirement"
        options={(requirementOptions?.items ?? []).map((r) => ({
          label: r.title,
          sublabel: r.requirementNumber,
          value: r.id,
        }))}
        selectedValue={requirementId}
        isLoading={isLoadingRequirements}
        searchValue={requirementSearch}
        onSearchChange={setRequirementSearch}
        onSelect={setRequirementId}
        onClose={() => setIsRequirementPickerOpen(false)}
      />
    </ScreenContainer>
  );
}
