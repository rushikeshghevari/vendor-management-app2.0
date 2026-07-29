import { useState } from 'react';
import { Text, View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound } from 'lucide-react-native';
import { z } from 'zod';
import { Button, Card, PasswordInput, ScreenContainer } from '@components/index';
import { colors } from '@theme/index';
import type { AxiosBaseQueryError } from '@api/index';
import { useChangePasswordMutation } from '@modules/auth/services/auth.api';

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z.string().min(8, 'New password must be at least 8 characters'),
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

/** Reached from the avatar's ProfileMenu — a real form wired to `changePassword`, the one auth mutation that already existed with no screen calling it yet. */
export function ChangePasswordScreen() {
  const [changePassword, { isLoading }] = useChangePasswordMutation();
  const [serverError, setServerError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    setSuccess(false);
    try {
      await changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      }).unwrap();
      setSuccess(true);
      reset();
    } catch (err) {
      const error = err as AxiosBaseQueryError;
      setServerError(error.message || 'Could not change your password. Please try again.');
    }
  });

  return (
    <ScreenContainer title="Change Password" showBack>
      <View className="p-lg">
        <Card shadow="sm">
          <Controller
            control={control}
            name="currentPassword"
            render={({ field: { onChange, onBlur, value } }) => (
              <PasswordInput
                label="Current Password"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.currentPassword?.message}
                leftIcon={<KeyRound size={16} color={colors.primary[600]} strokeWidth={2.25} />}
              />
            )}
          />

          <View className="h-sm" />

          <Controller
            control={control}
            name="newPassword"
            render={({ field: { onChange, onBlur, value } }) => (
              <PasswordInput
                label="New Password"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.newPassword?.message}
                leftIcon={<KeyRound size={16} color={colors.primary[600]} strokeWidth={2.25} />}
              />
            )}
          />

          <View className="h-sm" />

          <Controller
            control={control}
            name="confirmPassword"
            render={({ field: { onChange, onBlur, value } }) => (
              <PasswordInput
                label="Confirm New Password"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.confirmPassword?.message}
                leftIcon={<KeyRound size={16} color={colors.primary[600]} strokeWidth={2.25} />}
              />
            )}
          />

          {serverError ? (
            <Text className="mt-sm text-center text-sm text-danger-600">{serverError}</Text>
          ) : null}
          {success ? (
            <Text className="mt-sm text-center text-sm text-success-600">
              Password changed successfully.
            </Text>
          ) : null}

          <View className="mt-md">
            <Button
              label="Update Password"
              fullWidth
              loading={isLoading}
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
