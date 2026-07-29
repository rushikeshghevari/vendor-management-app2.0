import { useMemo, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Briefcase, ChevronDown, Mail, Phone, User as UserIcon } from 'lucide-react-native';
import { z } from 'zod';
import { Card, GradientButton, Input, ScreenContainer } from '@components/index';
import { colors } from '@theme/index';
import type { AxiosBaseQueryError } from '@api/index';
import type { MainStackParamList } from '@navigation/types';
import { useGetDepartmentsQuery } from '@modules/departments';
import { FilterPickerModal, type FilterOption } from '../components';
import { useCreateUserMutation, useGetRoleOptionsQuery } from '../services/users.api';

type Props = NativeStackScreenProps<MainStackParamList, 'CreateUser'>;

/** Role codes for which Department is mandatory — mirrors `DEPARTMENT_REQUIRED_ROLE_CODES` in `backend/.../users.constants.ts`. */
const DEPARTMENT_REQUIRED_ROLE_CODES = new Set(['HOD', 'DEPARTMENT_USER']);

const createUserSchema = z.object({
  firstName: z.string().trim().min(2, 'First name must be at least 2 characters').max(50),
  lastName: z.string().trim().min(2, 'Last name must be at least 2 characters').max(50),
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9]{10}$/, 'Mobile number must be 10 digits')
    .optional()
    .or(z.literal('')),
  department: z.string().optional(),
  role: z.string().min(1, 'Role is required'),
  designation: z.string().trim().max(100).optional().or(z.literal('')),
});

type CreateUserValues = z.infer<typeof createUserSchema>;

/** Create screen — Super Admin/CEO only, gated one level up by `useUserPermissions` (the "Add" button on the list is hidden otherwise). No password field: the backend generates a temporary password, shown once on success — there's no email delivery wired up yet to send it automatically. */
export function CreateUserScreen({ navigation }: Props) {
  const [createUser, { isLoading }] = useCreateUserMutation();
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
    setError,
    setValue,
    formState: { errors },
  } = useForm<CreateUserValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      phone: '',
      department: undefined,
      role: '',
      designation: '',
    },
  });

  // `useWatch` (not the destructured `watch()`) so React Compiler can
  // still memoize this component — see the identical note in
  // `EditUserScreen.tsx`.
  const roleValue = useWatch({ control, name: 'role' });
  const departmentValue = useWatch({ control, name: 'department' });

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
      const result = await createUser({
        firstName: values.firstName,
        lastName: values.lastName,
        email: values.email,
        phone: values.phone ? values.phone : null,
        department: values.department ?? null,
        role: values.role,
        designation: values.designation ? values.designation : null,
      }).unwrap();
      Alert.alert(
        'User created',
        `Employee ID: ${result.user.employeeId ?? '—'}\n\nTemporary password: ${result.temporaryPassword}\n\nShare these with ${result.user.firstName} — the password won't be shown again.`,
        [
          {
            text: 'OK',
            onPress: () => navigation.replace('UserDetails', { userId: result.user.id }),
          },
        ],
      );
    } catch (err) {
      const error = err as AxiosBaseQueryError;
      setServerError(error.message || 'Could not create the user. Please try again.');
    }
  });

  return (
    <ScreenContainer title="Create User" showBack>
      <View className="p-lg">
        <Card shadow="sm">
          <Controller
            control={control}
            name="firstName"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input
                label="First Name"
                placeholder="e.g. Riya"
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
                placeholder="e.g. Shah"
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
            name="email"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input
                label="Email"
                placeholder="name@company.com"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.email?.message}
                leftIcon={<Mail size={16} color={colors.primary[600]} strokeWidth={2.25} />}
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
          <Controller
            control={control}
            name="role"
            render={({ field: { value } }) => (
              <Pressable
                onPress={() => setIsRolePickerOpen(true)}
                className={[
                  'flex-row items-center justify-between rounded-md border px-md py-sm',
                  errors.role ? 'border-danger-500' : 'border-neutral-300',
                ].join(' ')}
              >
                <Text
                  className={value ? 'text-base text-neutral-900' : 'text-base text-neutral-400'}
                >
                  {roleOptions?.find((r) => r.id === value)?.name ?? 'Select a role'}
                </Text>
                <ChevronDown size={16} color={colors.neutral[400]} />
              </Pressable>
            )}
          />
          {errors.role ? (
            <Text className="mt-xs text-sm text-danger-600">{errors.role.message}</Text>
          ) : null}

          <View className="h-sm" />

          <Text className="mb-xs text-sm font-medium text-neutral-800">Department</Text>
          <Controller
            control={control}
            name="department"
            render={({ field: { value } }) => (
              <Pressable
                onPress={() => setIsDepartmentPickerOpen(true)}
                className={[
                  'flex-row items-center justify-between rounded-md border px-md py-sm',
                  errors.department ? 'border-danger-500' : 'border-neutral-300',
                ].join(' ')}
              >
                <Text
                  className={value ? 'text-base text-neutral-900' : 'text-base text-neutral-400'}
                >
                  {departmentsData?.items.find((d) => d.id === value)?.name ??
                    'Select a department'}
                </Text>
                <ChevronDown size={16} color={colors.neutral[400]} />
              </Pressable>
            )}
          />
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

          {serverError ? (
            <Text className="mt-sm text-center text-sm text-danger-600">{serverError}</Text>
          ) : null}

          <View className="mt-md">
            <GradientButton
              label="Create User"
              loading={isLoading}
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
        onSelect={(value) => {
          setValue('department', value, { shouldValidate: true });
        }}
        onClose={() => setIsDepartmentPickerOpen(false)}
      />
    </ScreenContainer>
  );
}
