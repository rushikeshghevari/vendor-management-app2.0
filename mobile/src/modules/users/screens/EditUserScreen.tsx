import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Briefcase, ChevronDown, Phone, User as UserIcon } from 'lucide-react-native';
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
import { useGetDepartmentsQuery } from '@modules/departments';
import { FilterPickerModal, USER_STATUS_LABEL, type FilterOption } from '../components';
import {
  useGetRoleOptionsQuery,
  useGetUserByIdQuery,
  useUpdateUserMutation,
} from '../services/users.api';

type Props = NativeStackScreenProps<MainStackParamList, 'EditUser'>;

/** Role codes for which Department is mandatory — mirrors `DEPARTMENT_REQUIRED_ROLE_CODES` in `backend/.../users.constants.ts`. */
const DEPARTMENT_REQUIRED_ROLE_CODES = new Set(['HOD', 'DEPARTMENT_USER']);

const STATUS_OPTIONS = ['ACTIVE', 'INACTIVE', 'ARCHIVED'] as const;

const editUserSchema = z.object({
  firstName: z.string().trim().min(2, 'First name must be at least 2 characters').max(50),
  lastName: z.string().trim().min(2, 'Last name must be at least 2 characters').max(50),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9]{10}$/, 'Mobile number must be 10 digits')
    .optional()
    .or(z.literal('')),
  department: z.string().optional(),
  role: z.string().min(1, 'Role is required'),
  designation: z.string().trim().max(100).optional().or(z.literal('')),
  status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']),
});

type EditUserValues = z.infer<typeof editUserSchema>;

/** Edit screen — Name, Mobile, Department, Role, Designation, Status; `employeeId`/`email` are immutable once created, same reasoning as Department's `code`. */
export function EditUserScreen({ route, navigation }: Props) {
  const { userId } = route.params;
  const { data: user, isLoading, isError, refetch } = useGetUserByIdQuery(userId);
  const [updateUser, { isLoading: isSaving }] = useUpdateUserMutation();
  const [serverError, setServerError] = useState<string | null>(null);
  const [isDepartmentPickerOpen, setIsDepartmentPickerOpen] = useState(false);
  const [isRolePickerOpen, setIsRolePickerOpen] = useState(false);

  const { data: departmentsData } = useGetDepartmentsQuery({ limit: 100 });
  const { data: roleOptions } = useGetRoleOptionsQuery();

  const departmentOptions: FilterOption[] = useMemo(
    () => departmentsData?.items.map((d) => ({ label: d.name, value: d.id })) ?? [],
    [departmentsData],
  );
  const rolePickerOptions: FilterOption[] = useMemo(
    () => roleOptions?.map((r) => ({ label: r.name, value: r.id })) ?? [],
    [roleOptions],
  );

  const {
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    formState: { errors },
  } = useForm<EditUserValues>({
    resolver: zodResolver(editUserSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      phone: '',
      department: undefined,
      role: '',
      designation: '',
      status: 'ACTIVE',
    },
  });

  // `useWatch` (not the destructured `watch()`) so React Compiler can
  // still memoize this component — `watch()` returns a plain function
  // React Compiler can't safely memoize around.
  const roleValue = useWatch({ control, name: 'role' });
  const departmentValue = useWatch({ control, name: 'department' });

  // `reset` isn't a `useState` setter, so seeding the form once the fetch
  // resolves doesn't trip `react-hooks/set-state-in-effect` — see the
  // identical note in `EditDepartmentScreen.tsx`.
  useEffect(() => {
    if (user) {
      reset({
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone ?? '',
        department: user.department?.id,
        role: user.role.id,
        designation: user.designation ?? '',
        status: user.status,
      });
    }
  }, [user, reset]);

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);

    const selectedRole = roleOptions?.find((r) => r.id === values.role);
    if (
      selectedRole &&
      DEPARTMENT_REQUIRED_ROLE_CODES.has(selectedRole.code) &&
      !values.department
    ) {
      setError('department', { message: 'Department is required for this role' });
      return;
    }

    try {
      await updateUser({
        id: userId,
        data: {
          firstName: values.firstName,
          lastName: values.lastName,
          phone: values.phone ? values.phone : null,
          department: values.department ?? null,
          role: values.role,
          designation: values.designation ? values.designation : null,
          status: values.status,
        },
      }).unwrap();
      navigation.goBack();
    } catch (err) {
      const error = err as AxiosBaseQueryError;
      setServerError(error.message || 'Could not update the user. Please try again.');
    }
  });

  if (isLoading) {
    return (
      <ScreenContainer title="Edit User" showBack scrollable={false}>
        <Loader fullscreen />
      </ScreenContainer>
    );
  }

  if (isError || !user) {
    return (
      <ScreenContainer title="Edit User" showBack scrollable={false}>
        <ErrorState
          title="Couldn't load this user"
          description="Check your connection and try again."
          onRetry={refetch}
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer title="Edit User" showBack>
      <View className="p-lg">
        <Card shadow="sm">
          <Text className="mb-xs text-sm font-medium text-neutral-800">Employee ID</Text>
          <View className="mb-sm flex-row items-center rounded-md border border-neutral-200 bg-neutral-50 px-md py-sm">
            <Text className="text-base text-neutral-500">{user.employeeId ?? '—'}</Text>
          </View>

          <Text className="mb-xs text-sm font-medium text-neutral-800">Email</Text>
          <View className="mb-sm flex-row items-center rounded-md border border-neutral-200 bg-neutral-50 px-md py-sm">
            <Text className="text-base text-neutral-500">{user.email}</Text>
          </View>

          <Controller
            control={control}
            name="firstName"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input
                label="First Name"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.firstName?.message}
                leftIcon={<UserIcon size={16} color={colors.primary[600]} strokeWidth={2.25} />}
              />
            )}
          />

          <View className="h-sm" />

          <Controller
            control={control}
            name="lastName"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input
                label="Last Name"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.lastName?.message}
                leftIcon={<UserIcon size={16} color={colors.primary[600]} strokeWidth={2.25} />}
              />
            )}
          />

          <View className="h-sm" />

          <Controller
            control={control}
            name="phone"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input
                label="Mobile Number"
                placeholder="10-digit mobile number (optional)"
                keyboardType="number-pad"
                maxLength={10}
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.phone?.message}
                leftIcon={<Phone size={16} color={colors.primary[600]} strokeWidth={2.25} />}
              />
            )}
          />

          <View className="h-sm" />

          <Text className="mb-xs text-sm font-medium text-neutral-800">Role</Text>
          <Pressable
            onPress={() => setIsRolePickerOpen(true)}
            className={[
              'flex-row items-center justify-between rounded-md border px-md py-sm',
              errors.role ? 'border-danger-500' : 'border-neutral-300',
            ].join(' ')}
          >
            <Text className="text-base text-neutral-900">
              {roleOptions?.find((r) => r.id === roleValue)?.name ?? 'Select a role'}
            </Text>
            <ChevronDown size={16} color={colors.neutral[400]} />
          </Pressable>
          {errors.role ? (
            <Text className="mt-xs text-sm text-danger-600">{errors.role.message}</Text>
          ) : null}

          <View className="h-sm" />

          <Text className="mb-xs text-sm font-medium text-neutral-800">Department</Text>
          <Pressable
            onPress={() => setIsDepartmentPickerOpen(true)}
            className={[
              'flex-row items-center justify-between rounded-md border px-md py-sm',
              errors.department ? 'border-danger-500' : 'border-neutral-300',
            ].join(' ')}
          >
            <Text
              className={
                departmentValue ? 'text-base text-neutral-900' : 'text-base text-neutral-400'
              }
            >
              {departmentsData?.items.find((d) => d.id === departmentValue)?.name ?? 'None'}
            </Text>
            <ChevronDown size={16} color={colors.neutral[400]} />
          </Pressable>
          {errors.department ? (
            <Text className="mt-xs text-sm text-danger-600">{errors.department.message}</Text>
          ) : null}

          <View className="h-sm" />

          <Controller
            control={control}
            name="designation"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input
                label="Designation"
                placeholder="e.g. Senior Executive (optional)"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.designation?.message}
                leftIcon={<Briefcase size={16} color={colors.primary[600]} strokeWidth={2.25} />}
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
                  {STATUS_OPTIONS.map((option) => {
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
                          {USER_STATUS_LABEL[option]}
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

      <FilterPickerModal
        visible={isRolePickerOpen}
        title="Select Role"
        options={rolePickerOptions}
        selectedValue={roleValue}
        onSelect={(value) => setValue('role', value ?? '', { shouldValidate: true })}
        onClose={() => setIsRolePickerOpen(false)}
      />
      <FilterPickerModal
        visible={isDepartmentPickerOpen}
        title="Select Department"
        options={departmentOptions}
        selectedValue={departmentValue}
        onSelect={(value) => setValue('department', value, { shouldValidate: true })}
        onClose={() => setIsDepartmentPickerOpen(false)}
      />
    </ScreenContainer>
  );
}
