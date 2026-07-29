import { useState } from 'react';
import { SafeAreaView, ScrollView, Text, View } from 'react-native';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, ShieldCheck } from 'lucide-react-native';
import { z } from 'zod';
import { Card, GradientButton, PasswordInput } from '@components/index';
import { colors } from '@theme/index';
import type { AxiosBaseQueryError } from '@api/index';
import { useChangePasswordMutation } from '../services/auth.api';

/** Mirrors the backend's `newPasswordSchema` (`auth.validation.ts`) exactly — client-side validation is a UX convenience, the server rule is the real boundary. */
const newPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long')
  .regex(/[A-Z]/, 'Must contain at least one uppercase letter')
  .regex(/[0-9]/, 'Must contain at least one number')
  .regex(/[^A-Za-z0-9]/, 'Must contain at least one special character');

const setNewPasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter the temporary password you were given'),
    newPassword: newPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: 'New password must be different from the temporary one',
    path: ['newPassword'],
  });

type SetNewPasswordValues = z.infer<typeof setNewPasswordSchema>;

const STRENGTH_RULES: { label: string; test: (value: string) => boolean }[] = [
  { label: 'At least 8 characters', test: (value) => value.length >= 8 },
  { label: 'One uppercase letter', test: (value) => /[A-Z]/.test(value) },
  { label: 'One number', test: (value) => /[0-9]/.test(value) },
  { label: 'One special character', test: (value) => /[^A-Za-z0-9]/.test(value) },
];

const STRENGTH_LABELS = ['Very weak', 'Weak', 'Fair', 'Good', 'Strong'];
const STRENGTH_COLORS = [
  colors.danger[600],
  colors.danger[500],
  colors.warning[500],
  colors.success[500],
  colors.success[600],
];

/** Live checklist + segmented bar, driven by the same rules `newPasswordSchema` enforces — informational only, Zod (and the backend) still gate the actual submit. */
function PasswordStrengthMeter({ value }: { value: string }) {
  const passedCount = STRENGTH_RULES.filter((rule) => rule.test(value)).length;
  const color = STRENGTH_COLORS[passedCount] ?? STRENGTH_COLORS[0];

  return (
    <View className="mt-sm" accessibilityRole="text" accessibilityLabel="Password strength">
      <View className="flex-row gap-x-[4px]">
        {STRENGTH_RULES.map((rule, index) => (
          <View
            key={rule.label}
            className="h-1 flex-1 rounded-full"
            style={{
              backgroundColor:
                value.length > 0 && index < passedCount ? color : colors.neutral[200],
            }}
          />
        ))}
      </View>
      {value.length > 0 ? (
        <Text className="mt-xs text-xs font-semibold" style={{ color }}>
          {STRENGTH_LABELS[passedCount]}
        </Text>
      ) : null}
      <View className="mt-xs gap-y-[2px]">
        {STRENGTH_RULES.map((rule) => {
          const passed = rule.test(value);
          return (
            <Text
              key={rule.label}
              className={['text-xs', passed ? 'text-success-600' : 'text-neutral-400'].join(' ')}
            >
              {passed ? '✓' : '•'} {rule.label}
            </Text>
          );
        })}
      </View>
    </View>
  );
}

/**
 * Mandatory gate rendered by `RootNavigator` in place of `Main` whenever
 * `state.auth.user.mustChangePassword` is true (a brand-new account or an
 * admin-triggered password reset) — the only screen reachable until it
 * succeeds, matching the access-token-level block `authMiddleware`
 * enforces on the backend. There is deliberately no back/skip affordance:
 * this is the sole screen in its own root-navigator branch (see
 * `RootNavigator.tsx`), so there's nothing to navigate back to, and no
 * `ScreenContainer`/`AppHeader` here — its avatar menu and bell icon point
 * at screens that don't exist in this branch of the tree.
 *
 * On success, `useChangePasswordMutation`'s `onQueryStarted` dispatches
 * `setCredentials` with the now-unflagged user — `RootNavigator` reacts to
 * that and swaps straight to `MainStack` on its own; this screen doesn't
 * navigate anywhere itself.
 */
export function SetNewPasswordScreen() {
  const [changePassword, { isLoading }] = useChangePasswordMutation();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<SetNewPasswordValues>({
    resolver: zodResolver(setNewPasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const newPasswordValue = useWatch({ control, name: 'newPassword' }) || '';

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      }).unwrap();
    } catch (err) {
      const error = err as AxiosBaseQueryError;
      setServerError(error.message || 'Could not update your password. Please try again.');
    }
  });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.neutral[50] }}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View className="px-lg py-xl">
          <View className="items-center">
            <View className="h-14 w-14 items-center justify-center rounded-full bg-primary-50">
              <ShieldCheck size={26} color={colors.primary[600]} strokeWidth={2.25} />
            </View>
            <Text className="mt-md text-center text-lg font-bold text-neutral-900">
              Set a New Password
            </Text>
            <Text className="mt-xs text-center text-sm text-neutral-500">
              For your security, you must set your own password before you can continue.
            </Text>
          </View>

          <Card shadow="sm" className="mt-lg">
            <Controller
              control={control}
              name="currentPassword"
              render={({ field: { onChange, onBlur, value } }) => (
                <PasswordInput
                  label="Temporary Password"
                  placeholder="The password you were given"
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
                  placeholder="Choose a strong password"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  error={errors.newPassword?.message}
                  leftIcon={<KeyRound size={16} color={colors.primary[600]} strokeWidth={2.25} />}
                />
              )}
            />
            <PasswordStrengthMeter value={newPasswordValue} />

            <View className="h-sm" />

            <Controller
              control={control}
              name="confirmPassword"
              render={({ field: { onChange, onBlur, value } }) => (
                <PasswordInput
                  label="Confirm New Password"
                  placeholder="Re-enter your new password"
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

            <View className="mt-md">
              <GradientButton
                label="Update Password"
                loading={isLoading}
                onPress={() => {
                  void onSubmit();
                }}
              />
            </View>
          </Card>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
