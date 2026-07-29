import { View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { ScreenContainer } from '@components/ScreenContainer';
import { EmptyState } from '@components/EmptyState';
import { colors } from '@theme/index';

export interface PlaceholderScreenProps {
  title: string;
  icon: LucideIcon;
  description: string;
  /**
   * Pass `true` only for screens pushed on top of a stack (e.g. Quotations,
   * Purchase Orders). Leave `false` for bottom-tab roots — React
   * Navigation's tab bar keeps its own back-history for the Android
   * hardware back button, so `canGoBack()` can be `true` there too once
   * the user has switched tabs, which would otherwise show a confusing
   * back arrow on what's meant to be a tab root.
   */
  showBack?: boolean;
}

/** Full-screen "this module's real UI isn't built yet" placeholder — every feature module without real screens wraps this with its own icon/copy (see each module's `screens/`) so bottom-tab/quick-action navigation always lands somewhere real instead of crashing. */
export function PlaceholderScreen({
  title,
  icon: Icon,
  description,
  showBack = false,
}: PlaceholderScreenProps) {
  return (
    <ScreenContainer title={title} showBack={showBack}>
      <EmptyState
        icon={
          <View className="h-16 w-16 items-center justify-center rounded-full bg-primary-50">
            <Icon size={28} color={colors.primary[600]} strokeWidth={2} />
          </View>
        }
        title={`${title} is coming soon`}
        description={description}
      />
    </ScreenContainer>
  );
}
