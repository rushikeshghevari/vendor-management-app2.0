import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, FileText } from 'lucide-react-native';
import { z } from 'zod';
import {
  Card,
  ErrorState,
  GradientButton,
  Input,
  Loader,
  ScreenContainer,
} from '@components/index';
import { colors } from '@theme/index';
import type { AxiosBaseQueryError } from '@api/index';
import type { MainStackParamList } from '@navigation/types';
import { DEPARTMENT_STATUSES, DEPARTMENT_STATUS_LABEL } from '../components';
import {
  useGetDepartmentByIdQuery,
  useUpdateDepartmentMutation,
} from '../services/departments.api';

type Props = NativeStackScreenProps<MainStackParamList, 'EditDepartment'>;

const editDepartmentSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Department name must be at least 2 characters')
    .max(100, 'Department name must be at most 100 characters'),
  description: z
    .string()
    .trim()
    .max(500, 'Description must be at most 500 characters')
    .optional()
    .or(z.literal('')),
  status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']),
});

type EditDepartmentValues = z.infer<typeof editDepartmentSchema>;

/** Edit screen — Name, Description, Status only (per spec); `code` is immutable once created, shown read-only instead of as an input. */
export function EditDepartmentScreen({ route, navigation }: Props) {
  const { departmentId } = route.params;
  const { data: department, isLoading, isError, refetch } = useGetDepartmentByIdQuery(departmentId);
  const [updateDepartment, { isLoading: isSaving }] = useUpdateDepartmentMutation();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<EditDepartmentValues>({
    resolver: zodResolver(editDepartmentSchema),
    defaultValues: { name: '', description: '', status: 'ACTIVE' },
  });

  // `reset` isn't a `useState` setter, so seeding the form once the fetch
  // resolves doesn't trip `react-hooks/set-state-in-effect` — this is
  // exactly the "initialize a form from fetched data" case Effects exist
  // for.
  useEffect(() => {
    if (department) {
      reset({
        name: department.name,
        description: department.description ?? '',
        status: department.status,
      });
    }
  }, [department, reset]);

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await updateDepartment({
        id: departmentId,
        data: {
          name: values.name,
          description: values.description ? values.description : null,
          status: values.status,
        },
      }).unwrap();
      navigation.goBack();
    } catch (err) {
      const error = err as AxiosBaseQueryError;
      setServerError(error.message || 'Could not update the department. Please try again.');
    }
  });

  if (isLoading) {
    return (
      <ScreenContainer title="Edit Department" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError || !department) {
    return (
      <ScreenContainer title="Edit Department" showBack scrollable={false}>
        <ErrorState
          title="Couldn't load this department"
          description="Check your connection and try again."
          onRetry={refetch}
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer title="Edit Department" showBack>
      <View className="p-lg">
        <Card shadow="sm">
          <Text className="mb-xs text-sm font-medium text-neutral-800">Department Code</Text>
          <View className="mb-sm flex-row items-center rounded-md border border-neutral-200 bg-neutral-50 px-md py-sm">
            <Text className="text-base text-neutral-500">{department.code}</Text>
          </View>

          <Controller
            control={control}
            name="name"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input
                label="Department Name"
                placeholder="e.g. Purchase"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.name?.message}
                leftIcon={<Building2 size={16} color={colors.primary[600]} strokeWidth={2.25} />}
              />
            )}
          />

          <View className="h-sm" />

          <Controller
            control={control}
            name="description"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input
                label="Description"
                placeholder="What does this department do? (optional)"
                multiline
                numberOfLines={3}
                textAlignVertical="top"
                style={{ minHeight: 84, paddingTop: 14 }}
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.description?.message}
                leftIcon={<FileText size={16} color={colors.primary[600]} strokeWidth={2.25} />}
              />
            )}
          />

          <View className="mt-md">
            <Text className="mb-xs text-sm font-medium text-neutral-800">Status</Text>
            <Controller
              control={control}
              name="status"
              render={({ field: { value, onChange } }) => (
                <View className="flex-row gap-x-xs">
                  {DEPARTMENT_STATUSES.map((option) => {
                    const isSelected = option === value;
                    return (
                      <Pressable
                        key={option}
                        onPress={() => onChange(option)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSelected }}
                        className={[
                          'flex-1 items-center rounded-md border py-sm',
                          isSelected
                            ? 'border-primary-600 bg-primary-50'
                            : 'border-neutral-200 bg-white',
                        ].join(' ')}
                      >
                        <Text
                          className={[
                            'text-sm font-medium',
                            isSelected ? 'text-primary-700' : 'text-neutral-600',
                          ].join(' ')}
                        >
                          {DEPARTMENT_STATUS_LABEL[option]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            />
          </View>

          {serverError ? (
            <Text className="mt-sm text-center text-sm text-danger-600">{serverError}</Text>
          ) : null}

          <View className="mt-md">
            <GradientButton
              label="Save Changes"
              loading={isSaving}
              onPress={() => {
                void onSubmit();
              }}
            />
          </View>
        </Card>
      </View>
    </ScreenContainer>
  );
}
