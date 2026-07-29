import { memo, useCallback, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { ChevronLeft, Search, X } from 'lucide-react-native';

import { Avatar } from '@components/Avatar';
import { Badge } from '@components/Badge';
import { NotificationBell } from '@components/NotificationBell';
import { ProfileMenu } from '@components/ProfileMenu';
import { navigateFromHeader } from '@navigation/navigationRef';
import { useAppSelector } from '@store/hooks';
import { colors } from '@theme/index';

export interface AppHeaderProps {
  /** Shown in the center slot when `greeting` is false. */
  title?: string;
  /** Home-tab only: replaces `title` with a time-aware greeting + role. */
  greeting?: boolean;
  /** Pushed stack screens only — shows a back chevron. */
  showBack?: boolean;
  /** Controlled search value. */
  searchValue?: string;
  /** Search text change handler. */
  onSearchChange?: (value: string) => void;
  /** Custom placeholder for search input. */
  searchPlaceholder?: string;
}

/** Utility to compute time-aware greetings */
function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/**
 * Universal authenticated-screen header component.
 */
export const AppHeader = memo(function AppHeader({
  title,
  greeting = false,
  showBack = false,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search…',
}: AppHeaderProps) {
  const navigation = useNavigation();
  const user = useAppSelector((state) => state.auth.user);
  const insets = useSafeAreaInsets();

  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [localSearchValue, setLocalSearchValue] = useState('');

  // Controlled vs Uncontrolled Search state handler
  const isSearchControlled = onSearchChange !== undefined;
  const effectiveSearchValue = isSearchControlled ? (searchValue ?? '') : localSearchValue;

  const handleSearchChange = useCallback(
    (text: string) => {
      if (onSearchChange) {
        onSearchChange(text);
      } else {
        setLocalSearchValue(text);
      }
    },
    [onSearchChange]
  );

  const handleCloseSearch = useCallback(() => {
    setIsSearchExpanded(false);
    handleSearchChange('');
  }, [handleSearchChange]);

  const handleOpenSearch = useCallback(() => {
    setIsSearchExpanded(true);
  }, []);

  const handleOpenNotifications = useCallback(() => {
    navigateFromHeader('Notifications');
  }, []);

  return (
    <View
      className="flex-row items-center justify-between border-b border-neutral-100 bg-white px-md"
      // Padding (not a separate top-edge SafeAreaView — see ScreenContainer)
      // so this View's own white background is what extends up behind the
      // status bar, with just the row content pushed down below the
      // status bar icons — the "header blends into the status bar" look.
      style={{ minHeight: 56 + insets.top, paddingTop: insets.top }}
    >
      {/* 1. Left Slot (Back Action) */}
      <View className="w-9 justify-center">
        {showBack && (
          <Pressable
            onPress={() => navigation.goBack()}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            className="h-9 w-9 items-center justify-center rounded-full active:bg-neutral-100"
          >
            <ChevronLeft size={22} color={colors.neutral[800]} />
          </Pressable>
        )}
      </View>

      {/* 2. Center / Search Expanded Bar Slot */}
      {isSearchExpanded ? (
        <View className="mx-xs flex-1 flex-row items-center rounded-xl bg-neutral-100 px-sm">
          <Search size={16} color={colors.neutral[400]} />
          <TextInput
            autoFocus
            value={effectiveSearchValue}
            onChangeText={handleSearchChange}
            placeholder={searchPlaceholder}
            placeholderTextColor={colors.neutral[400]}
            returnKeyType="search"
            accessibilityLabel="Search input"
            className="ml-xs flex-1 py-sm text-sm text-neutral-900"
          />
          <Pressable
            onPress={handleCloseSearch}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Clear and close search"
            className="p-1"
          >
            <X size={16} color={colors.neutral[500]} />
          </Pressable>
        </View>
      ) : (
        <View className="flex-1 justify-center px-xs">
          {greeting ? (
            <View>
              <Text className="text-xs text-neutral-500" numberOfLines={1}>
                {getGreeting()}, {user?.firstName ?? ''} 👋
              </Text>
              {user?.roleName ? (
                <View className="mt-[2px] align-start">
                  <Badge label={user.roleName} variant="primary" />
                </View>
              ) : null}
            </View>
          ) : (
            <Text className="text-base font-semibold text-neutral-900" numberOfLines={1}>
              {title}
            </Text>
          )}
        </View>
      )}

      {/* 3. Right Action Slot */}
      {!isSearchExpanded && (
        <View className="flex-row items-center gap-x-sm">
          <Pressable
            onPress={handleOpenSearch}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Open search"
            className="h-9 w-9 items-center justify-center rounded-full bg-neutral-100 active:bg-neutral-200"
          >
            <Search size={17} color={colors.neutral[700]} />
          </Pressable>

          <NotificationBell onPress={handleOpenNotifications} />

          <Pressable
            onPress={() => setIsProfileMenuOpen(true)}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel="Open profile menu"
          >
            <Avatar firstName={user?.firstName ?? '?'} size={36} />
          </Pressable>
        </View>
      )}

      {/* Profile Overlay Menu */}
      <ProfileMenu visible={isProfileMenuOpen} onClose={() => setIsProfileMenuOpen(false)} />
    </View>
  );
}); 