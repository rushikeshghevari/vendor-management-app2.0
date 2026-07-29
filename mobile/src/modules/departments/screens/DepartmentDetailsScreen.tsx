import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { User } from 'lucide-react-native';
import { Badge, Button, Card, ErrorState, Loader, ScreenContainer } from '@components/index';
import { colors } from '@theme/index';
import type { AxiosBaseQueryError } from '@api/index';
import type { MainStackParamList } from '@navigation/types';
import { DEPARTMENT_STATUS_BADGE_VARIANT, DEPARTMENT_STATUS_LABEL } from '../components';
import { useDepartmentPermissions } from '../hooks';
import {
  useGetDepartmentByIdQuery,
  useUpdateDepartmentStatusMutation,
} from '../services/departments.api';
import type { DepartmentStatus } from '../types/departments.types';

type Props = NativeStackScreenProps<MainStackParamList, 'DepartmentDetails'>;

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

const NEXT_STATUS: Record<DepartmentStatus, DepartmentStatus> = {
  ACTIVE: 'INACTIVE',
  INACTIVE: 'ACTIVE',
  ARCHIVED: 'ACTIVE',
};

export function DepartmentDetailsScreen({ route, navigation }: Props) {
  const { departmentId } = route.params;
  const { canEdit } = useDepartmentPermissions();
  const { data: department, isLoading, isError, refetch } = useGetDepartmentByIdQuery(departmentId);
  const [updateStatus, { isLoading: isUpdatingStatus }] = useUpdateDepartmentStatusMutation();
  const [statusError, setStatusError] = useState<string | null>(null);

  const handleToggleStatus = (): void => {
    if (!department) return;
    const nextStatus = NEXT_STATUS[department.status];
    const isActivating = nextStatus === 'ACTIVE';

    Alert.alert(
      isActivating ? 'Activate department?' : 'Deactivate department?',
      isActivating
        ? `"${department.name}" will become active again.`
        : `"${department.name}" will be marked inactive. It stays in the system and can be reactivated any time.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: isActivating ? 'Activate' : 'Deactivate',
          style: isActivating ? 'default' : 'destructive',
          onPress: () => {
            setStatusError(null);
            updateStatus({ id: departmentId, status: nextStatus })
              .unwrap()
              .catch((err: AxiosBaseQueryError) => {
                setStatusError(err.message || 'Could not update the department status.');
              });
          },
        },
      ],
    );
  };

  if (isLoading) {
    return (
      <ScreenContainer title="Department Details" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError || !department) {
    return (
      <ScreenContainer title="Department Details" showBack scrollable={false}>
        <ErrorState
          title="Couldn't load this department"
          description="Check your connection and try again."
          onRetry={refetch}
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer title="Department Details" showBack>
      <View className="p-lg">
        <Card shadow="sm">
          <View className="flex-row items-start justify-between">
            <View className="flex-1 pr-sm">
              <Text className="text-xl font-bold text-neutral-900">{department.name}</Text>
              <Text className="mt-xs text-sm font-medium text-neutral-500">{department.code}</Text>
            </View>
            <Badge
              label={DEPARTMENT_STATUS_LABEL[department.status]}
              variant={DEPARTMENT_STATUS_BADGE_VARIANT[department.status]}
            />
          </View>

          <View className="mt-lg h-px bg-neutral-100" />

          <View className="mt-lg">
            <Text className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
              Description
            </Text>
            <Text className="mt-xs text-sm text-neutral-700">
              {department.description ?? 'No description provided.'}
            </Text>
          </View>

          <View className="mt-lg flex-row items-center">
            <View className="h-9 w-9 items-center justify-center rounded-full bg-primary-50">
              <User size={16} color={colors.primary[600]} strokeWidth={2.25} />
            </View>
            <View className="ml-sm">
              <Text className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
                Department Head
              </Text>
              <Text className="mt-[2px] text-sm text-neutral-700">
                {department.hod
                  ? `${department.hod.firstName} ${department.hod.lastName}`
                  : 'Not assigned'}
              </Text>
            </View>
          </View>

          <View className="mt-lg flex-row">
            <View className="flex-1">
              <Text className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
                Created
              </Text>
              <Text className="mt-[2px] text-sm text-neutral-700">
                {formatDate(department.createdAt)}
              </Text>
            </View>
            <View className="flex-1">
              <Text className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
                Last Updated
              </Text>
              <Text className="mt-[2px] text-sm text-neutral-700">
                {formatDate(department.updatedAt)}
              </Text>
            </View>
          </View>

          {statusError ? (
            <Text className="mt-md text-center text-sm text-danger-600">{statusError}</Text>
          ) : null}

          {canEdit ? (
            <View className="mt-lg flex-row gap-x-sm">
              <View className="flex-1">
                <Button
                  label="Edit"
                  variant="outline"
                  fullWidth
                  onPress={() => navigation.navigate('EditDepartment', { departmentId })}
                />
              </View>
              <View className="flex-1">
                <Button
                  label={department.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                  variant={department.status === 'ACTIVE' ? 'danger' : 'primary'}
                  fullWidth
                  loading={isUpdatingStatus}
                  onPress={handleToggleStatus}
                />
              </View>
            </View>
          ) : null}
        </Card>
      </View>
    </ScreenContainer>
  );
}
