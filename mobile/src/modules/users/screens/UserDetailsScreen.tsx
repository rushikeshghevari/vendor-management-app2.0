import { useState, type ReactNode } from 'react';
import { Alert, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Briefcase, Building2, Mail, Phone, ShieldCheck } from 'lucide-react-native';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ErrorState,
  Loader,
  ScreenContainer,
} from '@components/index';
import { colors } from '@theme/index';
import type { AxiosBaseQueryError } from '@api/index';
import type { MainStackParamList } from '@navigation/types';
import { USER_STATUS_BADGE_VARIANT, USER_STATUS_LABEL } from '../components';
import { useUserPermissions } from '../hooks';
import {
  useGetUserByIdQuery,
  useResetUserPasswordMutation,
  useUpdateUserStatusMutation,
} from '../services/users.api';
import type { UserStatus } from '../types/users.types';

type Props = NativeStackScreenProps<MainStackParamList, 'UserDetails'>;

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

const NEXT_STATUS: Record<UserStatus, UserStatus> = {
  ACTIVE: 'INACTIVE',
  INACTIVE: 'ACTIVE',
  ARCHIVED: 'ACTIVE',
};

function InfoRow({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <View className="mt-md flex-row items-center">
      <View className="h-9 w-9 items-center justify-center rounded-full bg-primary-50">{icon}</View>
      <View className="ml-sm flex-1">
        <Text className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
          {label}
        </Text>
        <Text className="mt-[2px] text-sm text-neutral-700">{value}</Text>
      </View>
    </View>
  );
}

export function UserDetailsScreen({ route, navigation }: Props) {
  const { userId } = route.params;
  const { canEdit } = useUserPermissions();
  const { data: user, isLoading, isError, refetch } = useGetUserByIdQuery(userId);
  const [updateStatus, { isLoading: isUpdatingStatus }] = useUpdateUserStatusMutation();
  const [resetPassword, { isLoading: isResettingPassword }] = useResetUserPasswordMutation();
  const [actionError, setActionError] = useState<string | null>(null);

  const handleToggleStatus = (): void => {
    if (!user) return;
    const nextStatus = NEXT_STATUS[user.status];
    const isActivating = nextStatus === 'ACTIVE';

    Alert.alert(
      isActivating ? 'Activate user?' : 'Deactivate user?',
      isActivating
        ? `${user.firstName} ${user.lastName} will be able to sign in again.`
        : `${user.firstName} ${user.lastName} will no longer be able to sign in. Their account stays in the system.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: isActivating ? 'Activate' : 'Deactivate',
          style: isActivating ? 'default' : 'destructive',
          onPress: () => {
            setActionError(null);
            updateStatus({ id: userId, status: nextStatus })
              .unwrap()
              .catch((err: AxiosBaseQueryError) => {
                setActionError(err.message || 'Could not update the user status.');
              });
          },
        },
      ],
    );
  };

  const handleResetPassword = (): void => {
    if (!user) return;

    Alert.alert(
      'Reset password?',
      `A new temporary password will be generated for ${user.firstName} ${user.lastName}. They'll be signed out everywhere and must use it to sign back in.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset Password',
          style: 'destructive',
          onPress: () => {
            setActionError(null);
            resetPassword(userId)
              .unwrap()
              .then((result) => {
                Alert.alert(
                  'Temporary password',
                  `${result.temporaryPassword}\n\nShare this with the user — it won't be shown again.`,
                );
              })
              .catch((err: AxiosBaseQueryError) => {
                setActionError(err.message || 'Could not reset the password.');
              });
          },
        },
      ],
    );
  };

  if (isLoading) {
    return (
      <ScreenContainer title="User Details" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError || !user) {
    return (
      <ScreenContainer title="User Details" showBack scrollable={false}>
        <ErrorState
          title="Couldn't load this user"
          description="Check your connection and try again."
          onRetry={refetch}
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer title="User Details" showBack>
      <View className="p-lg">
        <Card shadow="sm">
          <View className="items-center">
            <Avatar firstName={user.firstName} size={64} />
            <Text className="mt-sm text-lg font-bold text-neutral-900">
              {user.firstName} {user.lastName}
            </Text>
            <Text className="text-xs text-neutral-500">{user.employeeId ?? 'No employee ID'}</Text>
            <View className="mt-xs">
              <Badge
                label={USER_STATUS_LABEL[user.status]}
                variant={USER_STATUS_BADGE_VARIANT[user.status]}
              />
            </View>
          </View>

          <View className="mt-lg h-px bg-neutral-100" />

          <InfoRow
            icon={<Mail size={16} color={colors.primary[600]} strokeWidth={2.25} />}
            label="Email"
            value={user.email}
          />
          <InfoRow
            icon={<Phone size={16} color={colors.primary[600]} strokeWidth={2.25} />}
            label="Mobile Number"
            value={user.phone ?? 'Not provided'}
          />
          <InfoRow
            icon={<Building2 size={16} color={colors.primary[600]} strokeWidth={2.25} />}
            label="Department"
            value={user.department?.name ?? 'Not assigned'}
          />
          <InfoRow
            icon={<ShieldCheck size={16} color={colors.primary[600]} strokeWidth={2.25} />}
            label="Role"
            value={user.role.name}
          />
          <InfoRow
            icon={<Briefcase size={16} color={colors.primary[600]} strokeWidth={2.25} />}
            label="Designation"
            value={user.designation ?? 'Not specified'}
          />

          <View className="mt-lg flex-row">
            <View className="flex-1">
              <Text className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
                Created
              </Text>
              <Text className="mt-[2px] text-sm text-neutral-700">
                {formatDate(user.createdAt)}
              </Text>
            </View>
            <View className="flex-1">
              <Text className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
                Last Updated
              </Text>
              <Text className="mt-[2px] text-sm text-neutral-700">
                {formatDate(user.updatedAt)}
              </Text>
            </View>
          </View>

          {actionError ? (
            <Text className="mt-md text-center text-sm text-danger-600">{actionError}</Text>
          ) : null}

          {canEdit ? (
            <>
              <View className="mt-lg flex-row gap-x-sm">
                <View className="flex-1">
                  <Button
                    label="Edit"
                    variant="outline"
                    fullWidth
                    onPress={() => navigation.navigate('EditUser', { userId })}
                  />
                </View>
                <View className="flex-1">
                  <Button
                    label={user.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                    variant={user.status === 'ACTIVE' ? 'danger' : 'primary'}
                    fullWidth
                    loading={isUpdatingStatus}
                    onPress={handleToggleStatus}
                  />
                </View>
              </View>

              <View className="mt-sm">
                <Button
                  label="Reset Password"
                  variant="secondary"
                  fullWidth
                  loading={isResettingPassword}
                  onPress={handleResetPassword}
                />
              </View>
            </>
          ) : null}
        </Card>
      </View>
    </ScreenContainer>
  );
}
