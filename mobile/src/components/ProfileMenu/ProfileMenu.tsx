import { Modal, Pressable, Text, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { SlideInDown } from 'react-native-reanimated';
import {
  ChevronRight,
  CircleHelp,
  CircleUserRound,
  Info,
  KeyRound,
  LogOut,
  Settings as SettingsIcon,
  type LucideIcon,
} from 'lucide-react-native';
import { Avatar } from '@components/Avatar';
import { Badge } from '@components/Badge';
import { colors } from '@theme/index';
import { useAppSelector } from '@store/hooks';
import { useLogoutMutation } from '@modules/auth/services/auth.api';
import { navigateFromHeader, type HeaderNavigationTarget } from '@navigation/navigationRef';

export interface ProfileMenuProps {
  visible: boolean;
  onClose: () => void;
}

const MENU_ITEMS: { label: string; icon: LucideIcon; target: HeaderNavigationTarget }[] = [
  { label: 'My Profile', icon: CircleUserRound, target: 'Profile' },
  { label: 'Change Password', icon: KeyRound, target: 'ChangePassword' },
  { label: 'Settings', icon: SettingsIcon, target: 'Settings' },
  { label: 'Help & Support', icon: CircleHelp, target: 'HelpSupport' },
  { label: 'About Application', icon: Info, target: 'AboutApp' },
];

function stopPropagation(event: GestureResponderEvent): void {
  event.stopPropagation();
}

/**
 * Avatar-triggered bottom sheet: identity block up top, account menu
 * items, then a separated red Logout row. Mounted persistently inside
 * `AppHeader` (every screen) — `visible` just toggles the RN `Modal`, so
 * this stays one instance per header rather than being created/destroyed
 * per tap.
 */
export function ProfileMenu({ visible, onClose }: ProfileMenuProps) {
  const insets = useSafeAreaInsets();
  const user = useAppSelector((state) => state.auth.user);
  const [logout] = useLogoutMutation();

  if (!user) {
    return null;
  }

  const handleNavigate = (target: HeaderNavigationTarget): void => {
    onClose();
    navigateFromHeader(target);
  };

  const handleLogout = (): void => {
    onClose();
    void logout();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' }}
        onPress={onClose}
      >
        <Animated.View entering={SlideInDown.duration(260)}>
          <Pressable
            onPress={stopPropagation}
            style={{ paddingBottom: Math.max(insets.bottom, 16) }}
            className="rounded-t-3xl bg-white"
          >
            <View className="items-center pt-sm">
              <View className="h-1 w-10 rounded-full bg-neutral-200" />
            </View>

            <View className="flex-row items-center border-b border-neutral-100 px-lg py-lg">
              <Avatar firstName={user.firstName} size={56} />
              <View className="ml-md flex-1">
                <Text className="text-base font-bold text-neutral-900" numberOfLines={1}>
                  {user.firstName} {user.lastName}
                </Text>
                <View className="mt-xs">
                  <Badge label={user.roleName} variant="primary" />
                </View>
                <Text className="mt-xs text-xs text-neutral-500" numberOfLines={1}>
                  {user.email}
                </Text>
              </View>
            </View>

            <View className="py-sm">
              {MENU_ITEMS.map((item) => (
                <Pressable
                  key={item.label}
                  onPress={() => handleNavigate(item.target)}
                  accessibilityRole="button"
                  className="flex-row items-center px-lg py-sm active:bg-neutral-50"
                >
                  <View className="h-9 w-9 items-center justify-center rounded-lg bg-neutral-100">
                    <item.icon size={17} color={colors.neutral[700]} />
                  </View>
                  <Text className="ml-md flex-1 text-sm font-medium text-neutral-800">
                    {item.label}
                  </Text>
                  <ChevronRight size={16} color={colors.neutral[300]} />
                </Pressable>
              ))}
            </View>

            <View className="mx-lg h-px bg-neutral-100" />

            <Pressable
              onPress={handleLogout}
              accessibilityRole="button"
              className="flex-row items-center px-lg py-md active:bg-danger-50"
            >
              <View className="h-9 w-9 items-center justify-center rounded-lg bg-danger-50">
                <LogOut size={17} color={colors.danger[600]} />
              </View>
              <Text className="ml-md flex-1 text-sm font-semibold text-danger-600">Logout</Text>
            </Pressable>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}
