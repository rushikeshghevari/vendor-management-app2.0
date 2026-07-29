import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { File as FileIcon, Trash2, Upload } from 'lucide-react-native';
import { Button, Card, ScreenContainer } from '@components/index';
import { colors } from '@theme/index';
import type { AxiosBaseQueryError } from '@api/index';
import type { MainStackParamList } from '@navigation/types';
import { SearchablePickerModal } from '../components';
import { useGetRequirementDetailQuery, useGetRequirementOptionsQuery, useUploadQuotationAttachmentMutation } from '../services/quotations.api';
import type { PickedFile } from '../types/quotations.types';

type Props = NativeStackScreenProps<MainStackParamList, 'UploadQuotation'>;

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
 * Step 1 of the AI-assisted path: pick the Requirement, attach one or more
 * documents (PDF/JPG/PNG/XLSX/DOCX), then hand off to `AIReviewScreen` once
 * `uploadQuotationAttachment` returns — that screen is what actually shows
 * AI progress/results, this one only gets the files onto the server.
 * Deliberately no Vendor picker — "DO NOT require selecting an existing
 * Vendor before creating a quotation... Quotation creation must start
 * immediately." Company info is collected later, in the review form.
 */
export function UploadQuotationScreen({ route, navigation }: Props) {
  const lockedRequirementId = route.params?.requirementId;
  const [requirementId, setRequirementId] = useState<string | undefined>(lockedRequirementId);
  const [requirementLabel, setRequirementLabel] = useState<string | undefined>(undefined);
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [isRequirementPickerOpen, setIsRequirementPickerOpen] = useState(false);
  const [requirementSearch, setRequirementSearch] = useState('');

  const { data: requirementOptions, isFetching: isLoadingRequirements } = useGetRequirementOptionsQuery(requirementSearch, {
    skip: Boolean(lockedRequirementId),
  });
  const { data: lockedRequirement } = useGetRequirementDetailQuery(lockedRequirementId ?? '', {
    skip: !lockedRequirementId,
  });
  const [uploadAttachment, { isLoading: isUploading }] = useUploadQuotationAttachmentMutation();

  const handlePickFiles = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ALLOWED_MIME_TYPES,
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
      Alert.alert(
        'Could not add file',
        error instanceof Error ? error.message : 'Something went wrong picking that file. Please try again.',
      );
    }
  };

  const removeFile = (uri: string) => setFiles((prev) => prev.filter((f) => f.uri !== uri));

  const handleUpload = async () => {
    if (!requirementId || files.length === 0) return;
    try {
      const attachment = await uploadAttachment({ requirementId, files }).unwrap();
      navigation.replace('AIReviewQuotation', { attachmentId: attachment.id });
    } catch (err) {
      const error = err as AxiosBaseQueryError;
      Alert.alert('Upload failed', describeValidationError(error) || 'Something went wrong uploading these files. Please try again.');
    }
  };

  const canUpload = Boolean(requirementId && files.length > 0);

  return (
    <ScreenContainer title="Upload quotation" showBack>
      <View className="px-lg pt-md">
        <Text className="mb-xs text-xs font-medium text-neutral-500">Requirement</Text>
        {lockedRequirementId ? (
          <View className="mb-md rounded-md border border-neutral-200 bg-neutral-50 px-sm py-sm">
            <Text className="text-sm text-neutral-800" numberOfLines={1}>
              {lockedRequirement ? `${lockedRequirement.requirementNumber} · ${lockedRequirement.title}` : 'Loading…'}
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

        <Text className="mb-xs mt-sm text-xs font-medium text-neutral-500">
          Documents (PDF, JPG, PNG, XLSX, DOCX)
        </Text>

        {files.map((file) => (
          <Card key={file.uri} shadow="sm" className="mb-xs flex-row items-center">
            <FileIcon size={20} color={colors.neutral[400]} />
            <View className="ml-sm flex-1 pr-sm">
              <Text className="text-sm text-neutral-800" numberOfLines={1}>
                {file.name}
              </Text>
              {file.size ? (
                <Text className="text-xs text-neutral-400">{formatBytes(file.size)}</Text>
              ) : null}
            </View>
            <Pressable onPress={() => removeFile(file.uri)} accessibilityRole="button" hitSlop={8}>
              <Trash2 size={16} color={colors.danger[600]} />
            </Pressable>
          </Card>
        ))}

        <Pressable
          onPress={handlePickFiles}
          accessibilityRole="button"
          className="mb-md mt-xs flex-row items-center justify-center rounded-md border border-dashed border-neutral-300 py-md active:bg-neutral-50"
        >
          <Upload size={16} color={colors.primary[600]} />
          <Text className="ml-xs text-sm font-medium text-primary-600">Add files</Text>
        </Pressable>

        <Button label="Upload & extract" onPress={handleUpload} disabled={!canUpload} loading={isUploading} fullWidth />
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
        onSelect={(value) => {
          setRequirementId(value);
          setRequirementLabel(requirementOptions?.items.find((r) => r.id === value)?.title);
        }}
        onClose={() => setIsRequirementPickerOpen(false)}
      />
    </ScreenContainer>
  );
}
