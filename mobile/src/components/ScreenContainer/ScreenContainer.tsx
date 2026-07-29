import type { ReactElement, ReactNode } from 'react';
import { ScrollView, View, type RefreshControlProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppHeader } from '@components/AppHeader';
import { colors } from '@theme/index';

export interface ScreenContainerProps {
  children: ReactNode;
  title?: string;
  greeting?: boolean;
  showBack?: boolean;
  /** False for screens that need their own `ScrollView` (e.g. pull-to-refresh) — they get a plain flexed `View` instead. */
  scrollable?: boolean;
  refreshControl?: ReactElement<RefreshControlProps>;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
}

/**
 * Authenticated-app screen shell: fixed `AppHeader` + safe-area handling,
 * with only the content below it scrolling (see the Final Navigation
 * Architecture spec — "the header must remain visible on every screen").
 * Deliberately does NOT reserve the `top` edge here — `AppHeader` pads
 * itself by the top inset instead, so its own background paints all the
 * way to y=0 and extends behind the status bar (see AppHeader.tsx) rather
 * than leaving a separate OS-colored strip above a lower, inset-reserved
 * header. Pushed stack screens (`showBack`) have no tab bar reserving the
 * bottom safe area for them, so they're the only ones that opt into the
 * `bottom` edge here — tab roots leave it to `BottomNavigation`.
 */
export function ScreenContainer({
  children,
  title,
  greeting = false,
  showBack = false,
  scrollable = true,
  refreshControl,
  searchValue,
  onSearchChange,
  searchPlaceholder,
}: ScreenContainerProps) {
  return (
    <SafeAreaView
      edges={showBack ? ['bottom', 'left', 'right'] : ['left', 'right']}
      style={{ flex: 1, backgroundColor: colors.white }}
    >
      <AppHeader
        title={title}
        greeting={greeting}
        showBack={showBack}
        searchValue={searchValue}
        onSearchChange={onSearchChange}
        searchPlaceholder={searchPlaceholder}
      />
      {scrollable ? (
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingBottom: 32 }}
          showsVerticalScrollIndicator={false}
          refreshControl={refreshControl}
        >
          {children}
        </ScrollView>
      ) : (
        <View className="flex-1">{children}</View>
      )}
    </SafeAreaView>
  );
}
