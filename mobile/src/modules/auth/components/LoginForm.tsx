import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, Mail } from 'lucide-react-native';
import { z } from 'zod';
import { Card, Checkbox, GradientButton, Input, PasswordInput } from '@components/index';
import { StorageKeys } from '@constants/index';
import { colors } from '@theme/index';
import type { AxiosBaseQueryError } from '@api/index';
import { useLoginMutation } from '../services/auth.api';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export interface LoginFormProps {
  /** The parent `ScrollView` — used to scroll whichever field gets focused above the keyboard. */
  scrollViewRef: RefObject<ScrollView | null>;
}

/**
 * Breathing room (not a keyboard height — that's measured dynamically by
 * `scrollResponderScrollNativeHandleToKeyboard` itself) between a focused
 * field and the top of the keyboard once scrolled into view.
 */
const FOCUSED_FIELD_KEYBOARD_OFFSET = 24;

/**
 * The login card itself: email/password fields, remember-me + forgot
 * password, submit button, and server-error display. "Remember me"
 * genuinely persists the email (AsyncStorage, non-secret) and prefills
 * it on next launch — not a decorative checkbox.
 */
export function LoginForm({ scrollViewRef }: LoginFormProps) {
  const [login, { isLoading }] = useLoginMutation();
  const [serverError, setServerError] = useState<string | null>(null);
  const [rememberMe, setRememberMe] = useState(false);

  const emailInputRef = useRef<TextInput>(null);
  const passwordInputRef = useRef<TextInput>(null);

  /**
   * Scrolls whichever field just got focused above the keyboard —
   * `adjustResize` (Android) and `KeyboardAvoidingView` (iOS) already
   * shrink the available space, but neither auto-scrolls a specific field
   * into view within it, so this fills that one gap. Deferred a frame so
   * it measures against the keyboard's final, settled frame.
   */
  const scrollFieldAboveKeyboard = useCallback(
    (fieldRef: RefObject<TextInput | null>) => {
      requestAnimationFrame(() => {
        if (fieldRef.current && scrollViewRef.current) {
          scrollViewRef.current.scrollResponderScrollNativeHandleToKeyboard(
            fieldRef.current,
            FOCUSED_FIELD_KEYBOARD_OFFSET,
            true,
          );
        }
      });
    },
    [scrollViewRef],
  );

  const {
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  useEffect(() => {
    let cancelled = false;

    AsyncStorage.getItem(StorageKeys.REMEMBERED_EMAIL)
      .then((savedEmail) => {
        if (!cancelled && savedEmail) {
          setValue('email', savedEmail);
          setRememberMe(true);
        }
      })
      .catch(() => {
        // Non-critical — the field just starts empty.
      });

    return () => {
      cancelled = true;
    };
  }, [setValue]);

  const handleForgotPassword = (): void => {
    Alert.alert(
      'Forgot your password?',
      'Contact your System Administrator or IT Helpdesk to reset your password.',
    );
  };

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await login(values).unwrap();
      if (rememberMe) {
        await AsyncStorage.setItem(StorageKeys.REMEMBERED_EMAIL, values.email);
      } else {
        await AsyncStorage.removeItem(StorageKeys.REMEMBERED_EMAIL);
      }
    } catch (err) {
      const error = err as AxiosBaseQueryError;
      setServerError(error.message || 'Login failed. Please try again.');
    }
  });

  return (
    <Card shadow="xl" padded={false} className="w-full rounded-2xl border-neutral-100 p-md">
      <Controller
        control={control}
        name="email"
        render={({ field: { onChange, onBlur, value } }) => (
          <Input
            ref={emailInputRef}
            label="Email"
            placeholder="you@company.com"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            autoComplete="email"
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => passwordInputRef.current?.focus()}
            value={value}
            onChangeText={onChange}
            onFocus={() => scrollFieldAboveKeyboard(emailInputRef)}
            onBlur={onBlur}
            error={errors.email?.message}
            leftIcon={<Mail size={16} color={colors.primary[600]} strokeWidth={2.25} />}
          />
        )}
      />

      <View className="h-sm" />

      <Controller
        control={control}
        name="password"
        render={({ field: { onChange, onBlur, value } }) => (
          <PasswordInput
            ref={passwordInputRef}
            label="Password"
            placeholder="••••••••"
            autoComplete="password"
            returnKeyType="done"
            onSubmitEditing={() => {
              void onSubmit();
            }}
            value={value}
            onChangeText={onChange}
            onFocus={() => scrollFieldAboveKeyboard(passwordInputRef)}
            onBlur={onBlur}
            error={errors.password?.message}
            leftIcon={<Lock size={16} color={colors.primary[600]} strokeWidth={2.25} />}
          />
        )}
      />

      <View className="mt-sm flex-row items-center justify-between">
        <Checkbox checked={rememberMe} onChange={setRememberMe} label="Remember me" />
        <Pressable onPress={handleForgotPassword} hitSlop={8} accessibilityRole="button">
          <Text className="text-sm font-medium text-primary-600">Forgot Password?</Text>
        </Pressable>
      </View>

      {serverError ? (
        <Text className="mt-sm text-center text-sm text-danger-600">{serverError}</Text>
      ) : null}

      <View className="h-sm" />

      <GradientButton
        label="Sign In"
        loading={isLoading}
        onPress={() => {
          void onSubmit();
        }}
      />
    </Card>
  );
}
