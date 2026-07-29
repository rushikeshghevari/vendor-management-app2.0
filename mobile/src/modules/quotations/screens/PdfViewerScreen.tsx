import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Loader, ScreenContainer } from '@components/index';
import PdfComponent from './PdfComponent';
import { describeError, downloadAttachmentToCache, toOpenableUri } from '@utils/index';
import type { MainStackParamList } from '@navigation/types';

type Props = NativeStackScreenProps<MainStackParamList, 'PdfViewer'>;

/**
 * In-app document viewer — renders a quotation attachment directly inside
 * the app via `react-native-pdf` (native `PdfRenderer`/`PDFKit` rendering,
 * page-paginated so large documents don't need to fit in memory at once)
 * instead of handing the file off to the OS's "Open with" chooser. That
 * chooser is still the fallback here ("Open in another app"), never the
 * primary path — reached only if the in-app render itself fails.
 *
 * `react-native-webview` was tried first (Chrome's own PDF viewer, no
 * extra native dependency) but proved unreliable on-device: the system
 * WebView provider loaded the local file with no error yet rendered
 * nothing — `android.webkit.WebView` isn't guaranteed to embed a PDF
 * renderer the way the standalone Chrome *app* does, unlike a desktop
 * browser. `react-native-pdf` renders via each platform's real PDF engine
 * instead of relying on the WebView provider's own optional support.
 *
 * Reuses the shared download + extension-preserving-filename logic
 * (`downloadAttachmentToCache`, `utils/attachmentFile.ts`) that
 * `QuotationDetailsScreen`/`DirectorRequirementReviewScreen` used to each
 * hand-roll separately for the OS handoff. `toOpenableUri`'s `content://`
 * conversion is only needed for the external-app fallback below — `Pdf`
 * reads the cached file's own `file://` URI directly, same reasoning as
 * the `WebView` attempt (in-process reads never cross the app boundary
 * `FileUriExposedException`/`content://` grants exist for). Back
 * navigation is the header's default `goBack()` — no custom handling
 * needed, so `navigation` itself is never referenced below.
 */
export function PdfViewerScreen({ route }: Props) {
  const { attachmentId, fileId, originalName } = route.params;
  const [localUri, setLocalUri] = useState<string | null>(null);
  const [externalUri, setExternalUri] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [renderFailed, setRenderFailed] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    setDownloadError(null);
    setRenderFailed(false);
    try {
      const file = await downloadAttachmentToCache({ attachmentId, fileId, originalName });
      setLocalUri(file.uri);
      setExternalUri(await toOpenableUri(file));
    } catch (error) {
      setDownloadError(describeError(error));
    } finally {
      setIsLoading(false);
    }
  }, [attachmentId, fileId, originalName]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const openExternally = async () => {
    if (!externalUri) return;
    try {
      await Linking.openURL(externalUri);
    } catch (error) {
      Alert.alert('Could not open file', describeError(error));
    }
  };

  if (isLoading) {
    return (
      <ScreenContainer title={originalName} showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (downloadError) {
    return (
      <ScreenContainer title={originalName} showBack scrollable={false}>
        <View className="flex-1 items-center justify-center px-lg py-2xl">
          <Text className="text-center text-lg font-semibold text-danger-600">Couldn&apos;t load this document</Text>
          <Text className="mt-xs text-center text-sm text-neutral-500">{downloadError}</Text>
          <View className="mt-lg w-full max-w-xs">
            <Button label="Retry" onPress={() => void load()} fullWidth />
          </View>
        </View>
      </ScreenContainer>
    );
  }

  if (renderFailed) {
    return (
      <ScreenContainer title={originalName} showBack scrollable={false}>
        <View className="flex-1 items-center justify-center px-lg py-2xl">
          <Text className="text-center text-sm text-neutral-500">This document couldn&apos;t be previewed in-app.</Text>
          <View className="mt-lg w-full max-w-xs">
            <Button label="Open in another app" onPress={() => void openExternally()} variant="outline" fullWidth />
          </View>
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer title={originalName} showBack scrollable={false}>
      <PdfComponent
        source={{ uri: localUri ?? '', cache: true }}
        style={{ flex: 1 }}
        fitPolicy={0}
        renderActivityIndicator={() => <Loader fullscreen />}
        onError={() => setRenderFailed(true)}
      />
    </ScreenContainer>
  );
}
