import { Text, View } from 'react-native';
import { Mail, ShieldCheck } from 'lucide-react-native';
import { useLogoutMutation } from '@modules/auth/services/auth.api';
import { Avatar, Badge, Button, Card, ScreenContainer } from '@components/index';
import { colors } from '@theme/index';
import { useAppSelector } from '@store/hooks';

/** Reached from the AppHeader's avatar -> ProfileMenu ("My Profile") — the one genuinely real destination among the account screens, since the auth state backing it already exists. */
export function ProfileScreen() {
  const user = useAppSelector((state) => state.auth.user);
  const [logout, { isLoading: isLoggingOut }] = useLogoutMutation();

  if (!user) {
    return null;
  }

  return (
    <ScreenContainer title="My Profile" showBack>
      <View className="p-lg">
        <Card shadow="sm" className="items-center py-xl">
          <Avatar firstName={user.firstName} size={72} />
          <Text className="mt-md text-lg font-bold text-neutral-900">
            {user.firstName} {user.lastName}
          </Text>
          <Text className="mt-[2px] text-sm text-neutral-500">{user.email}</Text>
          <View className="mt-sm">
            <Badge label={user.roleName} variant="primary" />
          </View>
        </Card>

        <Card shadow="sm" className="mt-lg" padded={false}>
          <View className="flex-row items-center p-md">
            <View className="h-9 w-9 items-center justify-center rounded-lg bg-primary-50">
              <Mail size={16} color={colors.primary[600]} />
            </View>
            <View className="ml-sm flex-1">
              <Text className="text-xs text-neutral-500">Email</Text>
              <Text className="text-sm font-medium text-neutral-900">{user.email}</Text>
            </View>
          </View>

          <View className="h-px bg-neutral-100" />

          <View className="flex-row items-center p-md">
            <View className="h-9 w-9 items-center justify-center rounded-lg bg-success-50">
              <ShieldCheck size={16} color={colors.success[600]} />
            </View>
            <View className="ml-sm flex-1">
              <Text className="text-xs text-neutral-500">Permissions</Text>
              <Text className="text-sm font-medium text-neutral-900">
                {user.permissions.length} granted
              </Text>
            </View>
          </View>
        </Card>

        <View className="mt-xl">
          <Button
            label="Log out"
            variant="danger"
            fullWidth
            loading={isLoggingOut}
            onPress={() => {
              void logout();
            }}
          />
        </View>
      </View>
    </ScreenContainer>
  );
}
