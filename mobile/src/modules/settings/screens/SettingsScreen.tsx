import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  ChevronRight,
  CircleHelp,
  Info,
  KeyRound,
  LogOut,
  Settings as SettingsIcon,
} from 'lucide-react-native';
import { ScreenContainer } from '@components/index';
import { colors } from '@theme/index';
import type { MainStackParamList } from '@navigation/types';
import { useLogoutMutation } from '@modules/auth/services/auth.api';

type Props = NativeStackScreenProps<MainStackParamList, 'Settings'>;

function SettingsMenuRow({
  icon,
  label,
  description,
  onPress,
  danger = false,
}: {
  icon: ReactNode;
  label: string;
  description: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="flex-row items-center rounded-lg border border-neutral-100 bg-white px-md py-sm active:bg-neutral-50"
    >
      <View
        className={[
          'h-9 w-9 items-center justify-center rounded-lg',
          danger ? 'bg-danger-50' : 'bg-primary-50',
        ].join(' ')}
      >
        {icon}
      </View>
      <View className="ml-md flex-1">
        <Text
          className={[
            'text-sm font-medium',
            danger ? 'text-danger-600' : 'text-neutral-800',
          ].join(' ')}
        >
          {label}
        </Text>
        <Text className="mt-[2px] text-xs text-neutral-500">{description}</Text>
      </View>
      <ChevronRight size={16} color={colors.neutral[300]} />
    </Pressable>
  );
}

/**
 * App preferences/configuration hub. Master-data management (Departments,
 * Users, and future Vendors) lives on the Dashboard's Super Admin-only
 * Quick Actions instead — this screen only holds account/app-level
 * settings, mirroring the avatar's ProfileMenu shortcuts but as a proper
 * standalone screen.
 */
export function SettingsScreen({ navigation }: Props) {
  const [logout] = useLogoutMutation();

  return (
    <ScreenContainer title="Settings" showBack>
      <View className="px-lg pt-md">
        <Text className="mb-sm text-xs font-semibold uppercase tracking-wide text-neutral-400">
          Account
        </Text>

        <View className="gap-y-sm">
          <SettingsMenuRow
            icon={<KeyRound size={17} color={colors.primary[600]} />}
            label="Change Password"
            description="Update your account password"
            onPress={() => navigation.navigate('ChangePassword')}
          />
          <SettingsMenuRow
            icon={<SettingsIcon size={17} color={colors.primary[600]} />}
            label="App Settings"
            description="Theme, language and notification preferences"
            onPress={() => navigation.navigate('AppSettings')}
          />
          <SettingsMenuRow
            icon={<CircleHelp size={17} color={colors.primary[600]} />}
            label="Help & Support"
            description="Get help or contact the IT helpdesk"
            onPress={() => navigation.navigate('HelpSupport')}
          />
          <SettingsMenuRow
            icon={<Info size={17} color={colors.primary[600]} />}
            label="About"
            description="App version and information"
            onPress={() => navigation.navigate('AboutApp')}
          />
        </View>

        <View className="mt-lg">
          <SettingsMenuRow
            icon={<LogOut size={17} color={colors.danger[600]} />}
            label="Logout"
            description="Sign out of your account"
            onPress={() => void logout()}
            danger
          />
        </View>
      </View>
    </ScreenContainer>
  );
}
