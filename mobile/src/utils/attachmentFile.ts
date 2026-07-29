import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { getContentUriAsync } from 'expo-file-system/legacy';
import { ApiEndpoints, axiosInstance } from '@api/index';
import { StorageKeys } from '@constants/index';
import { secureStorage } from '@services/index';

/**
 * Attachment file helpers — shared by `PdfViewerScreen` (in-app render) and
 * "Download Attachment" (persistent copy). Both `QuotationDetailsScreen`
 * and `DirectorRequirementReviewScreen` used to each carry their own
 * copy-pasted version of this download+open logic; consolidated here once
 * a third consumer (the in-app viewer) needed the same thing.
 */
export interface AttachmentFileRef {
  attachmentId: string;
  fileId: string;
  originalName: string;
}

function buildAttachmentUrl(ref: AttachmentFileRef): string {
  return `${axiosInstance.defaults.baseURL}${ApiEndpoints.quotations}/attachments/${ref.attachmentId}/files/${ref.fileId}`;
}

/**
 * `expo-file-system`'s `downloadFileAsync`, given a bare `Directory`
 * destination, names the local file after the URL's own last path segment
 * — here, the attachment's `fileId` (a bare Mongo ObjectId, no extension).
 * Android's FileProvider (and a `WebView`'s own MIME sniffing) infer a
 * `content://` URI's type from that filename's extension, so an
 * extensionless cached copy resolves to no type at all and renders blank
 * instead of the actual document. Building an explicit destination that
 * keeps the original upload's extension is what avoids that.
 */
function destinationFileName(ref: AttachmentFileRef): string {
  const dotIndex = ref.originalName.lastIndexOf('.');
  const extension = dotIndex >= 0 ? ref.originalName.slice(dotIndex) : '';
  return `${ref.fileId}${extension}`;
}

async function authHeaders(): Promise<Record<string, string> | undefined> {
  const token = await secureStorage.getItem(StorageKeys.ACCESS_TOKEN);
  return token ? { Authorization: `Bearer ${token}` } : undefined;
}

/** Downloads into the app's cache (cleared by the OS under storage pressure) — used for viewing, not keeping. */
export async function downloadAttachmentToCache(ref: AttachmentFileRef): Promise<File> {
  const destination = new File(new Directory(Paths.cache), destinationFileName(ref));
  return File.downloadFileAsync(buildAttachmentUrl(ref), destination, {
    headers: await authHeaders(),
    idempotent: true,
  });
}

/** Downloads into the app's own persistent document storage (never cleared by the OS) — "Download Attachment"'s distinct, kept copy. */
export async function downloadAttachmentToDocuments(ref: AttachmentFileRef): Promise<File> {
  const destination = new File(new Directory(Paths.document), destinationFileName(ref));
  return File.downloadFileAsync(buildAttachmentUrl(ref), destination, {
    headers: await authHeaders(),
    idempotent: true,
  });
}

/**
 * Android (targetSdkVersion 24+) throws `FileUriExposedException` when a
 * raw `file://` URI is handed to another app/component (another app via
 * `Linking.openURL`, or a `WebView`'s own renderer process) — a
 * `content://` URI through the app's FileProvider is required instead.
 * `getContentUriAsync` is the one piece of the pre-SDK-54 `FileSystem` API
 * with no equivalent yet on the new `File`/`Directory` classes, so this is
 * the one call site that still imports from `expo-file-system/legacy`.
 * iOS has no such restriction, so the file's own `uri` is used directly.
 */
export async function toOpenableUri(file: File): Promise<string> {
  return Platform.OS === 'android' ? await getContentUriAsync(file.uri) : file.uri;
}

/**
 * Expo's native-module errors (`CodedError`/`UnavailabilityError`, thrown
 * by `getContentUriAsync`/`downloadFileAsync` among others) are `Error`
 * instances but often carry the actually-useful detail on `.code` while
 * `.message` is generic or blank — plain `error.message` alone surfaces an
 * empty alert body for exactly that case.
 */
export function describeError(error: unknown): string {
  if (error instanceof Error) {
    const code = (error as { code?: unknown }).code;
    const codeSuffix = typeof code === 'string' && code ? ` (${code})` : '';
    return `${error.message || error.name || 'Unknown error'}${codeSuffix}`;
  }
  if (typeof error === 'string' && error) return error;
  try {
    return JSON.stringify(error) || 'Unknown error';
  } catch {
    return 'Unknown error';
  }
}
